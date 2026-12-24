/** @jest-environment node */

import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { randomUUID } from 'node:crypto'
import { MikroORM, PostgreSqlDriver, type EntityManager } from '@mikro-orm/postgresql'
import { asValue, createContainer, InjectionMode } from 'awilix'
import { Client } from 'pg'
import type { StartedTestContainer } from 'testcontainers'
import {
  commandRegistry,
  type CommandHandler,
  type CommandRuntimeContext,
  type CommandUndoLogEntry,
} from '@open-mercato/shared/lib/commands'
import { OPTIMISTIC_LOCK_HEADER_NAME } from '@open-mercato/shared/lib/crud/optimistic-lock-headers'
import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import { setGlobalEventBus } from '@open-mercato/shared/modules/events'
import {
  Booking,
  BookingConflictPolicyException,
  BookingHoliday,
  BookingIdempotencyKey,
  BookingParticipant,
  BookingProviderSetting,
  BookingReportedConflict,
  BookingScanState,
  BookingSettings,
  BookingSourceSeverity,
  BookingSubject,
  BookingSubjectCategory,
  BookingTarget,
} from '../../data/entities'
import {
  bookingsSettingsSaveSchema,
  type BookingsSettingsSaveCommandInput,
  type BookingsSettingsSaveInput,
} from '../../data/validators'
import { createBookingsAvailabilityService } from '../../lib/availability'
import {
  listBookingsOccupancySources,
  registerBookingsOccupancySource,
  resetBookingsOccupancySourcesForTests,
} from '../../lib/availability/sources'
import { registerBookingsSubjectProvider, resetBookingsSubjectProvidersForTests } from '../../lib/providers'
import { loadBookingsSettingsView, requireBookingsSettings, type BookingsScope } from '../../lib/settings'
import { Migration20261223170557_bookings } from '../../migrations/Migration20261223170557_bookings'
import {
  BOOKINGS_SETTINGS_SAVE_COMMAND_ID,
  resolveBookingsSettingsRegistries,
  type BookingsSettingsSaveResult,
} from '../settings'

const externalDatabaseUrl = process.env.OM_BOOKINGS_PG_URL
const describeWithPostgres = externalDatabaseUrl || process.env.OM_PG_INTEGRATION === '1' ? describe : describe.skip

const ENTITIES = [
  Booking,
  BookingConflictPolicyException,
  BookingHoliday,
  BookingIdempotencyKey,
  BookingParticipant,
  BookingProviderSetting,
  BookingReportedConflict,
  BookingScanState,
  BookingSettings,
  BookingSourceSeverity,
  BookingSubject,
  BookingSubjectCategory,
  BookingTarget,
]

type SaveHandler = CommandHandler<BookingsSettingsSaveCommandInput, BookingsSettingsSaveResult>

type EmittedEvent = { event: string; payload: unknown; options: unknown }

describeWithPostgres('bookings.settings.save against PostgreSQL', () => {
  let postgres: StartedTestContainer | undefined
  let client: Client | undefined
  let orm: MikroORM<PostgreSqlDriver, EntityManager<PostgreSqlDriver>> | undefined
  const schema = `bookings_settings_${randomUUID().replaceAll('-', '')}`
  const emitted: EmittedEvent[] = []
  const grantedFeatures = new Set<string>(['bookings.manage_settings'])

  function database(): Client {
    if (!client) throw new Error('[internal] bookings settings test database is not connected')
    return client
  }

  function entityManager(): EntityManager<PostgreSqlDriver> {
    if (!orm) throw new Error('[internal] bookings settings test ORM is not initialised')
    return orm.em.fork()
  }

  function handler(): SaveHandler {
    const registered = commandRegistry.get(BOOKINGS_SETTINGS_SAVE_COMMAND_ID)
    if (!registered) throw new Error('[internal] bookings.settings.save is not registered')
    return registered as SaveHandler
  }

  function newScope(): BookingsScope {
    return { tenantId: randomUUID(), organizationId: randomUUID() }
  }

  function buildContainer(): AppContainer {
    const container = createContainer({ injectionMode: InjectionMode.CLASSIC })
    container.register({
      em: asValue(entityManager()),
      bookingsAvailabilityService: asValue(
        createBookingsAvailabilityService({ sources: listBookingsOccupancySources() }),
      ),
      rbacService: asValue({
        userHasAllFeatures: async (_userId: string, features: string[]) =>
          features.every((feature) => grantedFeatures.has(feature)),
      }),
    })
    return container as unknown as AppContainer
  }

  function buildContext(scope: BookingsScope, extra: Partial<CommandRuntimeContext> = {}): CommandRuntimeContext {
    return {
      container: buildContainer(),
      auth: { sub: randomUUID(), tenantId: scope.tenantId, orgId: scope.organizationId },
      organizationScope: null,
      selectedOrganizationId: scope.organizationId,
      organizationIds: [scope.organizationId],
      ...extra,
    }
  }

  function requestWithVersion(version: string): Request {
    return new Request('http://localhost/api/bookings/settings', {
      method: 'PUT',
      headers: { [OPTIMISTIC_LOCK_HEADER_NAME]: version },
    })
  }

  async function save(
    scope: BookingsScope,
    change: unknown,
    extra: Partial<CommandRuntimeContext> = {},
  ): Promise<BookingsSettingsSaveResult> {
    return handler().execute({ ...scope, change: bookingsSettingsSaveSchema.parse(change) }, buildContext(scope, extra))
  }

  async function saveZone(scope: BookingsScope, timeZone = 'Europe/Warsaw'): Promise<BookingsSettingsSaveResult> {
    return save(scope, { section: 'zone', timeZone })
  }

  async function view(scope: BookingsScope) {
    const container = buildContainer()
    return loadBookingsSettingsView(entityManager(), scope, resolveBookingsSettingsRegistries(container))
  }

  async function count(table: string, scope: BookingsScope): Promise<number> {
    const result = await database().query<{ total: string }>(
      `select count(*) as total from "${schema}"."${table}" where tenant_id = $1 and organization_id = $2`,
      [scope.tenantId, scope.organizationId],
    )
    return Number(result.rows[0].total)
  }

  async function insertCategory(scope: BookingsScope, name: string, deleted = false): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into "${schema}".bookings_subject_categories (tenant_id, organization_id, name, created_at, updated_at, deleted_at)
       values ($1, $2, $3, now(), now(), $4) returning id`,
      [scope.tenantId, scope.organizationId, name, deleted ? new Date() : null],
    )
    return result.rows[0].id
  }

  function logEntryOf(scope: BookingsScope, result: BookingsSettingsSaveResult): CommandUndoLogEntry {
    return {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      snapshotBefore: result.before,
      snapshotAfter: result.after,
    } as unknown as CommandUndoLogEntry
  }

  async function replay(
    scope: BookingsScope,
    result: BookingsSettingsSaveResult,
    direction: 'undo' | 'redo',
  ): Promise<void> {
    const em = entityManager()
    await em.transactional(async (transactionalEm) => {
      const ctx = buildContext(scope, { transactionalEm } as Partial<CommandRuntimeContext>)
      const replayHandler = handler()[direction]
      if (!replayHandler) throw new Error(`[internal] bookings.settings.save has no ${direction}`)
      await replayHandler({ input: undefined, ctx, logEntry: logEntryOf(scope, result) } as never)
    })
  }

  beforeAll(async () => {
    let connectionString = externalDatabaseUrl
    if (!connectionString) {
      const { GenericContainer, Wait } = await import('testcontainers')
      postgres = await new GenericContainer('postgres:16-alpine')
        .withEnvironment({
          POSTGRES_DB: 'bookings_settings_test',
          POSTGRES_USER: 'bookings_test',
          POSTGRES_PASSWORD: 'bookings_test',
        })
        .withExposedPorts(5432)
        .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
        .start()
      connectionString = `postgres://bookings_test:bookings_test@${postgres.getHost()}:${postgres.getMappedPort(5432)}/bookings_settings_test`
    }
    client = new Client({ connectionString })
    await client.connect()
    await client.query(`create schema "${schema}"`)
    await client.query(`set search_path to "${schema}"`)
    const migration = Object.create(Migration20261223170557_bookings.prototype) as Migration20261223170557_bookings
    const statements: string[] = []
    Object.defineProperty(migration, 'addSql', { value: (sql: string) => statements.push(sql) })
    await migration.up()
    for (const statement of statements) await client.query(statement)
    orm = await MikroORM.init<PostgreSqlDriver, EntityManager<PostgreSqlDriver>>({
      driver: PostgreSqlDriver,
      clientUrl: connectionString,
      schema,
      entities: ENTITIES,
      debug: false,
      pool: { min: 0, max: 6 },
    })
    setGlobalEventBus({
      emit: async (event: string, payload: unknown, options?: unknown) => {
        emitted.push({ event, payload, options })
      },
    })
  }, 120_000)

  beforeEach(() => {
    emitted.length = 0
    grantedFeatures.clear()
    grantedFeatures.add('bookings.manage_settings')
    resetBookingsOccupancySourcesForTests()
    resetBookingsSubjectProvidersForTests()
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    try {
      await orm?.close(true)
      await client?.query(`drop schema if exists "${schema}" cascade`)
      await client?.end()
    } finally {
      await postgres?.stop()
    }
  })

  it('reads the defaults without creating a row', async () => {
    const scope = newScope()

    const settings = await view(scope)

    expect(settings).toMatchObject({
      exists: false,
      id: null,
      updatedAt: null,
      timeZone: null,
      freeWeekdays: [6, 7],
      warningThresholdDays: 5,
      defaultConflictMode: 'advisory',
      holidays: [],
      conflictPolicyExceptions: [],
      providers: [],
    })
    expect(settings.sources).toEqual([
      {
        sourceId: 'unavailability',
        kind: 'unavailability',
        builtIn: true,
        canSwitchOff: false,
        inUse: true,
        severity: null,
        defaultSeverity: null,
      },
    ])
    expect(await count('bookings_settings', scope)).toBe(0)
  })

  it('answers settings_required to code that needs settings before the zone is chosen', async () => {
    const scope = newScope()

    await expect(requireBookingsSettings(entityManager(), scope)).rejects.toMatchObject({
      status: 409,
      body: { code: 'settings_required' },
    })

    await saveZone(scope)

    await expect(requireBookingsSettings(entityManager(), scope)).resolves.toMatchObject({ timeZone: 'Europe/Warsaw' })
  })

  it.each([
    ['calendar', { section: 'calendar', freeWeekdays: [6, 7], holidays: [] }],
    ['threshold', { section: 'threshold', warningThresholdDays: 3 }],
    ['conflictPolicy', { section: 'conflictPolicy', defaultConflictMode: 'reject', exceptions: [], sources: [], providers: [] }],
  ])('refuses a first save of the %s section with time_zone_required and creates nothing', async (_name, change) => {
    const scope = newScope()

    await expect(save(scope, change)).rejects.toMatchObject({ status: 400, body: { code: 'time_zone_required' } })

    expect(await count('bookings_settings', scope)).toBe(0)
    expect(emitted).toEqual([])
  })

  it('creates the row on the first save, in the canonical spelling of the zone, with the defaults', async () => {
    const scope = newScope()

    const result = await save(scope, { section: 'zone', timeZone: 'europe/warsaw' })

    expect(result).toMatchObject({ created: true, before: null, section: 'zone' })
    const settings = await view(scope)
    expect(settings).toMatchObject({
      exists: true,
      id: result.settingsId,
      updatedAt: result.updatedAt,
      timeZone: 'Europe/Warsaw',
      freeWeekdays: [6, 7],
      warningThresholdDays: 5,
      defaultConflictMode: 'advisory',
    })
    expect(emitted).toEqual([
      {
        event: 'bookings.settings.updated',
        payload: { id: result.settingsId, section: 'zone', ...scope },
        options: { persistent: true, ...scope },
      },
    ])
  })

  it('keeps the first save out of undo, because nothing deletes a settings row', async () => {
    const scope = newScope()
    const first = await saveZone(scope)
    const second = await save(scope, { section: 'threshold', warningThresholdDays: 9 })
    const buildLog = handler().buildLog
    if (!buildLog) throw new Error('[internal] bookings.settings.save has no buildLog')
    const logArguments = (result: BookingsSettingsSaveResult) =>
      ({ input: { ...scope, change: result.after.change }, result, ctx: buildContext(scope) }) as never

    expect(await buildLog(logArguments(first))).toMatchObject({
      resourceKind: 'bookings.settings',
      resourceId: first.settingsId,
      replayable: false,
      snapshotBefore: null,
      ...scope,
    })
    expect(await buildLog(logArguments(second))).not.toHaveProperty('replayable')
  })

  it('saves section by section and leaves the other sections as they were', async () => {
    const scope = newScope()
    await saveZone(scope)

    await save(scope, {
      section: 'calendar',
      freeWeekdays: [7, 5],
      holidays: [
        { date: '2027-05-03', label: ' Constitution Day ' },
        { date: '2027-01-01', label: 'New Year' },
      ],
    })
    await save(scope, { section: 'threshold', warningThresholdDays: 0 })
    await save(scope, { section: 'zone', timeZone: 'America/New_York' })

    expect(await view(scope)).toMatchObject({
      timeZone: 'America/New_York',
      freeWeekdays: [5, 7],
      warningThresholdDays: 0,
      defaultConflictMode: 'advisory',
      holidays: [
        { date: '2027-01-01', label: 'New Year' },
        { date: '2027-05-03', label: 'Constitution Day' },
      ],
    })
    expect(emitted.map((entry) => (entry.payload as { section: string }).section)).toEqual([
      'zone',
      'calendar',
      'threshold',
      'zone',
    ])
  })

  it('replaces the stored holidays with the list sent', async () => {
    const scope = newScope()
    await saveZone(scope)
    await save(scope, {
      section: 'calendar',
      freeWeekdays: [6, 7],
      holidays: [
        { date: '2027-01-01', label: 'New Year' },
        { date: '2027-01-06', label: 'Epiphany' },
      ],
    })

    await save(scope, {
      section: 'calendar',
      freeWeekdays: [6, 7],
      holidays: [
        { date: '2027-01-06', label: 'Three Kings' },
        { date: '2027-11-11', label: 'Independence Day' },
      ],
    })

    expect((await view(scope)).holidays).toEqual([
      { date: '2027-01-06', label: 'Three Kings' },
      { date: '2027-11-11', label: 'Independence Day' },
    ])
    expect(await count('bookings_holidays', scope)).toBe(2)
  })

  it('stores a full calendar of 1000 holidays', async () => {
    const scope = newScope()
    await saveZone(scope)
    const firstDay = Date.UTC(2027, 0, 1)
    const holidays = Array.from({ length: 1000 }, (_, index) => ({
      date: new Date(firstDay + index * 86_400_000).toISOString().slice(0, 10),
      label: `Day ${index + 1}`,
    }))

    await save(scope, { section: 'calendar', freeWeekdays: [], holidays })

    expect(await count('bookings_holidays', scope)).toBe(1000)
    expect((await view(scope)).freeWeekdays).toEqual([])
  })

  it('saves a policy exception per category and refuses one for a category that does not exist', async () => {
    const scope = newScope()
    const otherScope = newScope()
    await saveZone(scope)
    const doctors = await insertCategory(scope, 'Doctors')
    const rooms = await insertCategory(scope, 'Rooms')
    const deleted = await insertCategory(scope, 'Old', true)
    const foreign = await insertCategory(otherScope, 'Foreign')
    const policy = (exceptions: Array<{ categoryId: string; mode: string }>) => ({
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions,
      sources: [],
      providers: [],
    })

    await save(scope, policy([{ categoryId: doctors, mode: 'reject' }]))

    expect((await view(scope)).conflictPolicyExceptions).toEqual([{ categoryId: doctors, mode: 'reject' }])

    for (const unknownCategory of [randomUUID(), deleted, foreign]) {
      await expect(
        save(scope, policy([{ categoryId: rooms, mode: 'reject' }, { categoryId: unknownCategory, mode: 'reject' }])),
      ).rejects.toMatchObject({
        status: 400,
        body: { code: 'unknown_category', details: { categoryIds: [unknownCategory] } },
      })
    }
    expect((await view(scope)).conflictPolicyExceptions).toEqual([{ categoryId: doctors, mode: 'reject' }])

    await save(scope, { ...policy([]), defaultConflictMode: 'reject' })

    expect(await view(scope)).toMatchObject({ defaultConflictMode: 'reject', conflictPolicyExceptions: [] })
  })

  it('saves the severity and the switch of a product source, and refuses an unknown or a built-in one', async () => {
    const scope = newScope()
    await saveZone(scope)
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'maintenance', severity: 'warning' })
    const policy = (sources: Array<Record<string, unknown>>) => ({
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources,
      providers: [],
    })

    expect((await view(scope)).sources).toContainEqual({
      sourceId: 'maintenance',
      kind: 'maintenance',
      builtIn: false,
      canSwitchOff: true,
      inUse: true,
      severity: 'warning',
      defaultSeverity: 'warning',
    })

    await save(scope, policy([{ sourceId: 'maintenance', inUse: false, severity: 'blocking' }]))

    expect((await view(scope)).sources).toContainEqual({
      sourceId: 'maintenance',
      kind: 'maintenance',
      builtIn: false,
      canSwitchOff: true,
      inUse: false,
      severity: 'blocking',
      defaultSeverity: 'warning',
    })

    await expect(save(scope, policy([{ sourceId: 'external_calendar', inUse: true }]))).rejects.toMatchObject({
      status: 400,
      body: { code: 'unknown_source', details: { sourceIds: ['external_calendar'] } },
    })
    await expect(
      save(scope, policy([{ sourceId: 'unavailability', inUse: true, severity: 'blocking' }])),
    ).rejects.toMatchObject({ status: 400, body: { code: 'unknown_source' } })
    await expect(save(scope, policy([{ sourceId: 'working_hours', inUse: true }]))).rejects.toMatchObject({
      status: 400,
      body: { code: 'unknown_source' },
    })

    await save(scope, policy([{ sourceId: 'unavailability', inUse: true }]))

    expect(await count('bookings_source_severities', scope)).toBe(1)
    expect((await view(scope)).sources).toContainEqual(
      expect.objectContaining({ sourceId: 'maintenance', inUse: true, severity: 'warning' }),
    )
  })

  it('lists only the sources of the service in use and lets a stale row do nothing until the next save', async () => {
    const scope = newScope()
    await saveZone(scope)
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'maintenance', severity: 'blocking' })
    await save(scope, {
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources: [{ sourceId: 'maintenance', inUse: false }],
      providers: [],
    })
    resetBookingsOccupancySourcesForTests()

    expect((await view(scope)).sources.map((source) => source.sourceId)).toEqual(['unavailability'])
    expect(await count('bookings_source_severities', scope)).toBe(1)

    await save(scope, {
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources: [],
      providers: [],
    })

    expect(await count('bookings_source_severities', scope)).toBe(0)
  })

  it('switches a provider off for one organization only and refuses an unregistered key', async () => {
    const scope = newScope()
    const otherScope = newScope()
    await saveZone(scope)
    await saveZone(otherScope)
    registerBookingsSubjectProvider({ key: 'resources' })
    registerBookingsSubjectProvider({ key: 'staff' })
    const policy = (providers: Array<{ providerKey: string; inUse: boolean }>) => ({
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources: [],
      providers,
    })

    await save(scope, policy([{ providerKey: 'staff', inUse: false }]))

    expect((await view(scope)).providers).toEqual([
      { providerKey: 'resources', inUse: true },
      { providerKey: 'staff', inUse: false },
    ])
    expect((await view(otherScope)).providers).toEqual([
      { providerKey: 'resources', inUse: true },
      { providerKey: 'staff', inUse: true },
    ])
    await expect(save(scope, policy([{ providerKey: 'staff_teams', inUse: true }]))).rejects.toMatchObject({
      status: 400,
      body: { code: 'unknown_provider', details: { providerKeys: ['staff_teams'] } },
    })
    expect((await view(scope)).providers).toContainEqual({ providerKey: 'staff', inUse: false })
  })

  it('keeps the settings of another organization out of sight and out of reach', async () => {
    const scope = newScope()
    const otherScope = newScope()
    await saveZone(scope, 'Europe/Warsaw')
    await save(scope, { section: 'calendar', freeWeekdays: [7], holidays: [{ date: '2027-01-01', label: 'New Year' }] })
    await saveZone(otherScope, 'Asia/Tokyo')

    await save(otherScope, { section: 'calendar', freeWeekdays: [1], holidays: [] })

    expect(await view(scope)).toMatchObject({
      timeZone: 'Europe/Warsaw',
      freeWeekdays: [7],
      holidays: [{ date: '2027-01-01', label: 'New Year' }],
    })
    expect(await view(otherScope)).toMatchObject({ timeZone: 'Asia/Tokyo', freeWeekdays: [1], holidays: [] })
    await expect(
      handler().execute(
        { ...otherScope, change: bookingsSettingsSaveSchema.parse({ section: 'threshold', warningThresholdDays: 1 }) },
        buildContext(scope),
      ),
    ).rejects.toMatchObject({ status: 403 })
  })

  it('keeps the lists of a sibling organization of the same tenant', async () => {
    const scope = newScope()
    const sibling = { tenantId: scope.tenantId, organizationId: randomUUID() }
    registerBookingsSubjectProvider({ key: 'staff' })
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'maintenance', severity: 'warning' })
    const category = await insertCategory(sibling, 'Doctors')
    await saveZone(scope)
    await saveZone(sibling)
    await save(sibling, { section: 'calendar', freeWeekdays: [7], holidays: [{ date: '2027-01-01', label: 'New Year' }] })
    await save(sibling, {
      section: 'conflictPolicy',
      defaultConflictMode: 'reject',
      exceptions: [{ categoryId: category, mode: 'advisory' }],
      sources: [{ sourceId: 'maintenance', inUse: false }],
      providers: [{ providerKey: 'staff', inUse: false }],
    })
    const siblingBefore = await view(sibling)

    await save(scope, { section: 'calendar', freeWeekdays: [6, 7], holidays: [] })
    await save(scope, {
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources: [],
      providers: [],
    })

    expect(await view(sibling)).toEqual(siblingBefore)
    expect(siblingBefore).toMatchObject({
      holidays: [{ date: '2027-01-01', label: 'New Year' }],
      conflictPolicyExceptions: [{ categoryId: category, mode: 'advisory' }],
      providers: [{ providerKey: 'staff', inUse: false }],
    })
    await expect(
      save(scope, {
        section: 'conflictPolicy',
        defaultConflictMode: 'advisory',
        exceptions: [{ categoryId: category, mode: 'reject' }],
        sources: [],
        providers: [],
      }),
    ).rejects.toMatchObject({ status: 400, body: { code: 'unknown_category' } })
  })

  it('moves the version of the row when only a list changed', async () => {
    const scope = newScope()
    registerBookingsSubjectProvider({ key: 'staff' })
    const zone = await saveZone(scope)

    const holidays = await save(scope, {
      section: 'calendar',
      freeWeekdays: [6, 7],
      holidays: [{ date: '2027-01-01', label: 'New Year' }],
    })
    const providers = await save(scope, {
      section: 'conflictPolicy',
      defaultConflictMode: 'advisory',
      exceptions: [],
      sources: [],
      providers: [{ providerKey: 'staff', inUse: false }],
    })
    const unchanged = await save(scope, { section: 'threshold', warningThresholdDays: 5 })

    expect(Date.parse(holidays.updatedAt)).toBeGreaterThan(Date.parse(zone.updatedAt))
    expect(Date.parse(providers.updatedAt)).toBeGreaterThan(Date.parse(holidays.updatedAt))
    expect(Date.parse(unchanged.updatedAt)).toBeGreaterThan(Date.parse(providers.updatedAt))
    expect((await view(scope)).updatedAt).toBe(unchanged.updatedAt)
  })

  it('refuses a save made on a stale version and accepts one made on the current version', async () => {
    const scope = newScope()
    const first = await saveZone(scope)
    const second = await save(
      scope,
      { section: 'threshold', warningThresholdDays: 7 },
      { request: requestWithVersion(first.updatedAt) },
    )

    expect(Date.parse(second.updatedAt)).toBeGreaterThan(Date.parse(first.updatedAt))
    await expect(
      save(
        scope,
        { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year' }] },
        { request: requestWithVersion(first.updatedAt) },
      ),
    ).rejects.toMatchObject({
      status: 409,
      body: {
        code: 'optimistic_lock_conflict',
        currentUpdatedAt: second.updatedAt,
        expectedUpdatedAt: first.updatedAt,
      },
    })
    expect((await view(scope)).holidays).toEqual([])
    expect((await view(scope)).updatedAt).toBe(second.updatedAt)

    await expect(
      save(
        scope,
        { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year' }] },
        { request: requestWithVersion(second.updatedAt) },
      ),
    ).resolves.toMatchObject({ created: false })
  })

  it('changes only the default for new rows when the zone of the organization changes', async () => {
    const scope = newScope()
    await saveZone(scope, 'Europe/Warsaw')
    await database().query(
      `insert into "${schema}".bookings_targets (tenant_id, organization_id, name, time_zone, created_at, updated_at)
       values ($1, $2, 'Renovation', 'Europe/Warsaw', now(), now())`,
      [scope.tenantId, scope.organizationId],
    )
    await database().query(
      `insert into "${schema}".bookings_subjects
         (tenant_id, organization_id, provider_key, provider_record_id, name, kind, time_zone, created_at, updated_at)
       values ($1, $2, 'resources', $3, 'Van', 'resource', 'Europe/Lisbon', now(), now())`,
      [scope.tenantId, scope.organizationId, randomUUID()],
    )
    const zonesOf = async (table: string) =>
      (
        await database().query<{ time_zone: string; updated_at: Date }>(
          `select time_zone, updated_at from "${schema}"."${table}" where tenant_id = $1 and organization_id = $2`,
          [scope.tenantId, scope.organizationId],
        )
      ).rows
    const targetsBefore = await zonesOf('bookings_targets')
    const subjectsBefore = await zonesOf('bookings_subjects')

    await saveZone(scope, 'America/New_York')

    expect((await view(scope)).timeZone).toBe('America/New_York')
    expect(await zonesOf('bookings_targets')).toEqual(targetsBefore)
    expect(await zonesOf('bookings_subjects')).toEqual(subjectsBefore)
    expect(targetsBefore[0].time_zone).toBe('Europe/Warsaw')
    expect(subjectsBefore[0].time_zone).toBe('Europe/Lisbon')
  })

  it('undoes and redoes a saved section, lists included, as one write each', async () => {
    const scope = newScope()
    await saveZone(scope)
    await save(scope, {
      section: 'calendar',
      freeWeekdays: [6, 7],
      holidays: [{ date: '2027-01-01', label: 'New Year' }],
    })
    const change: BookingsSettingsSaveInput = bookingsSettingsSaveSchema.parse({
      section: 'calendar',
      freeWeekdays: [7],
      holidays: [
        { date: '2027-05-01', label: 'Labour Day' },
        { date: '2027-05-03', label: 'Constitution Day' },
      ],
    })
    const saved = await save(scope, change)
    emitted.length = 0

    await replay(scope, saved, 'undo')

    const undone = await view(scope)
    expect(undone).toMatchObject({ freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year' }] })
    expect(Date.parse(undone.updatedAt ?? '')).toBeGreaterThan(Date.parse(saved.updatedAt))
    expect(emitted.map((entry) => entry.event)).toEqual(['bookings.settings.updated'])

    await replay(scope, saved, 'redo')

    expect(await view(scope)).toMatchObject({
      freeWeekdays: [7],
      holidays: [
        { date: '2027-05-01', label: 'Labour Day' },
        { date: '2027-05-03', label: 'Constitution Day' },
      ],
    })
  })

  it('refuses an undo once the section or the row has changed since', async () => {
    const scope = newScope()
    await saveZone(scope)
    const saved = await save(scope, { section: 'threshold', warningThresholdDays: 9 })
    await save(scope, { section: 'calendar', freeWeekdays: [7], holidays: [] })

    await expect(replay(scope, saved, 'undo')).rejects.toMatchObject({
      status: 409,
      body: { code: 'optimistic_lock_conflict' },
    })
    expect((await view(scope)).warningThresholdDays).toBe(9)
  })

  it('lets only a user who may manage the settings replay a save', async () => {
    const scope = newScope()
    await saveZone(scope)
    const saved = await save(scope, { section: 'threshold', warningThresholdDays: 9 })
    const authorizeReplay = handler().authorizeReplay
    if (!authorizeReplay) throw new Error('[internal] bookings.settings.save has no authorizeReplay')
    const replayArguments = { ctx: buildContext(scope), logEntry: logEntryOf(scope, saved) } as never

    await expect(authorizeReplay(replayArguments)).resolves.toBeUndefined()

    grantedFeatures.clear()

    await expect(authorizeReplay(replayArguments)).rejects.toMatchObject({ status: 403 })
  })

  it('keeps one row when two first saves race', async () => {
    const scope = newScope()

    const results = await Promise.all([saveZone(scope, 'Europe/Warsaw'), saveZone(scope, 'Europe/Berlin')])

    expect(await count('bookings_settings', scope)).toBe(1)
    expect(new Set(results.map((result) => result.settingsId)).size).toBe(1)
    expect(['Europe/Warsaw', 'Europe/Berlin']).toContain((await view(scope)).timeZone)
  })
})
