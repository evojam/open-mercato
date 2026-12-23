import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals'
import { randomUUID } from 'node:crypto'
import { Client } from 'pg'
import type { StartedTestContainer } from 'testcontainers'
import { pageIdempotencyScope, userIdempotencyScope } from '../../lib/idempotencyScope'
import { Migration20261223161428_bookings } from '../Migration20261223161428_bookings'

const externalDatabaseUrl = process.env.OM_BOOKINGS_PG_URL
const describeWithPostgres = externalDatabaseUrl || process.env.OM_PG_INTEGRATION === '1' ? describe : describe.skip

const EXPECTED_TABLES = [
  'bookings_bookings',
  'bookings_conflict_policy_exceptions',
  'bookings_holidays',
  'bookings_idempotency_keys',
  'bookings_participants',
  'bookings_provider_settings',
  'bookings_reported_conflicts',
  'bookings_scan_state',
  'bookings_settings',
  'bookings_source_severities',
  'bookings_subject_categories',
  'bookings_subjects',
  'bookings_targets',
]

type MigrationClass = { prototype: { up(): void | Promise<void>; down(): void | Promise<void> } }

type Scope = { tenantId: string; organizationId: string }

type BookingOverrides = {
  startsAt?: string | null
  endsAt?: string | null
  durationValue?: string
  durationUnit?: string
  lastReportedWarning?: string | null
  lastReportedDaysLeft?: number | null
}

describeWithPostgres('Bookings tables migration against PostgreSQL', () => {
  let postgres: StartedTestContainer | undefined
  let client: Client | undefined
  let schema: string

  function database(): Client {
    if (!client) throw new Error('[internal] bookings migration test database is not connected')
    return client
  }

  function newScope(): Scope {
    return { tenantId: randomUUID(), organizationId: randomUUID() }
  }

  async function migrate(migrationClass: MigrationClass, direction: 'up' | 'down'): Promise<void> {
    const migration = Object.create(migrationClass.prototype) as MigrationClass['prototype']
    const statements: string[] = []
    Object.defineProperty(migration, 'addSql', { value: (sql: string) => statements.push(sql) })
    await migration[direction]()
    await database().query('begin')
    try {
      for (const statement of statements) await database().query(statement)
      await database().query('commit')
    } catch (error) {
      await database().query('rollback')
      throw error
    }
  }

  async function insertCategory(scope: Scope, name: string): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into bookings_subject_categories (tenant_id, organization_id, name, created_at, updated_at)
       values ($1, $2, $3, now(), now()) returning id`,
      [scope.tenantId, scope.organizationId, name],
    )
    return result.rows[0].id
  }

  async function insertSubject(scope: Scope, providerRecordId: string): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into bookings_subjects
         (tenant_id, organization_id, provider_key, provider_record_id, name, kind, time_zone, created_at, updated_at)
       values ($1, $2, 'resources', $3, 'Van', 'resource', 'Europe/Warsaw', now(), now()) returning id`,
      [scope.tenantId, scope.organizationId, providerRecordId],
    )
    return result.rows[0].id
  }

  async function insertTarget(scope: Scope): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into bookings_targets (tenant_id, organization_id, name, time_zone, created_at, updated_at)
       values ($1, $2, 'Renovation', 'Europe/Warsaw', now(), now()) returning id`,
      [scope.tenantId, scope.organizationId],
    )
    return result.rows[0].id
  }

  async function insertBooking(scope: Scope, targetId: string, overrides: BookingOverrides = {}): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into bookings_bookings
         (tenant_id, organization_id, target_id, starts_at, ends_at, duration_value, duration_unit,
          last_reported_warning, last_reported_days_left, expected_start_at, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, '2027-01-11T07:00:00Z', now(), now()) returning id`,
      [
        scope.tenantId,
        scope.organizationId,
        targetId,
        overrides.startsAt === undefined ? '2027-01-11T07:00:00Z' : overrides.startsAt,
        overrides.endsAt === undefined ? '2027-01-14T07:00:00Z' : overrides.endsAt,
        overrides.durationValue ?? '3.0',
        overrides.durationUnit ?? 'working_days',
        overrides.lastReportedWarning ?? null,
        overrides.lastReportedDaysLeft ?? null,
      ],
    )
    return result.rows[0].id
  }

  async function insertParticipant(scope: Scope, bookingId: string, subjectId: string): Promise<string> {
    const result = await database().query<{ id: string }>(
      `insert into bookings_participants (tenant_id, organization_id, booking_id, subject_id, created_at, updated_at)
       values ($1, $2, $3, $4, now(), now()) returning id`,
      [scope.tenantId, scope.organizationId, bookingId, subjectId],
    )
    return result.rows[0].id
  }

  async function insertSettings(scope: Scope, columns: Record<string, boolean | number> = {}): Promise<void> {
    const names = Object.keys(columns)
    const extraColumns = names.map((name) => `, ${name}`).join('')
    const extraValues = names.map((_, index) => `, $${index + 3}`).join('')
    await database().query(
      `insert into bookings_settings (tenant_id, organization_id, time_zone, created_at, updated_at${extraColumns})
       values ($1, $2, 'Europe/Warsaw', now(), now()${extraValues})`,
      [scope.tenantId, scope.organizationId, ...names.map((name) => columns[name])],
    )
  }

  beforeAll(async () => {
    if (externalDatabaseUrl) {
      client = new Client({ connectionString: externalDatabaseUrl })
    } else {
      const { GenericContainer, Wait } = await import('testcontainers')
      postgres = await new GenericContainer('postgres:16-alpine')
        .withEnvironment({
          POSTGRES_DB: 'bookings_migration_test',
          POSTGRES_USER: 'bookings_test',
          POSTGRES_PASSWORD: 'bookings_test',
        })
        .withExposedPorts(5432)
        .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
        .start()
      client = new Client({
        host: postgres.getHost(),
        port: postgres.getMappedPort(5432),
        database: 'bookings_migration_test',
        user: 'bookings_test',
        password: 'bookings_test',
      })
    }
    await client.connect()
  }, 120_000)

  beforeEach(async () => {
    schema = `bookings_migration_${randomUUID().replaceAll('-', '')}`
    await database().query(`create schema "${schema}"`)
    await database().query(`set search_path to "${schema}"`)
    await migrate(Migration20261223161428_bookings, 'up')
  })

  afterEach(async () => {
    await database().query('set search_path to public')
    await database().query(`drop schema if exists "${schema}" cascade`)
  })

  afterAll(async () => {
    try {
      await client?.end()
    } finally {
      await postgres?.stop()
    }
  })

  it('creates the thirteen tables, each scoped by a required tenant and organization', async () => {
    const tables = await database().query<{ table_name: string }>(
      `select table_name from information_schema.tables where table_schema = $1 order by table_name`,
      [schema],
    )
    expect(tables.rows.map((row) => row.table_name)).toEqual(EXPECTED_TABLES)

    const scopeColumns = await database().query<{ table_name: string; column_name: string; is_nullable: string }>(
      `select table_name, column_name, is_nullable from information_schema.columns
       where table_schema = $1 and column_name in ('tenant_id', 'organization_id')`,
      [schema],
    )
    expect(scopeColumns.rows).toHaveLength(EXPECTED_TABLES.length * 2)
    expect(scopeColumns.rows.every((row) => row.is_nullable === 'NO')).toBe(true)
  })

  it('gives a target no kind column and an optional customer link', async () => {
    const columns = await database().query<{ column_name: string; is_nullable: string }>(
      `select column_name, is_nullable from information_schema.columns
       where table_schema = $1 and table_name = 'bookings_targets'`,
      [schema],
    )
    const nullability = Object.fromEntries(columns.rows.map((row) => [row.column_name, row.is_nullable]))

    expect(Object.keys(nullability)).not.toContain('kind')
    expect(nullability.customer_id).toBe('YES')
    expect(nullability.customer_kind).toBe('YES')
    await expect(insertTarget(newScope())).resolves.toEqual(expect.any(String))
  })

  it('accepts a placed and an unplaced booking and refuses a half-set window', async () => {
    const scope = newScope()
    const targetId = await insertTarget(scope)

    await expect(insertBooking(scope, targetId)).resolves.toEqual(expect.any(String))
    await expect(insertBooking(scope, targetId, { startsAt: null, endsAt: null })).resolves.toEqual(expect.any(String))
    await expect(insertBooking(scope, targetId, { endsAt: null })).rejects.toThrow(/bookings_bookings_window_pair_chk/)
    await expect(insertBooking(scope, targetId, { startsAt: null })).rejects.toThrow(/bookings_bookings_window_pair_chk/)
  })

  it('refuses a window that ends at or before its start', async () => {
    const scope = newScope()
    const targetId = await insertTarget(scope)

    await expect(
      insertBooking(scope, targetId, { startsAt: '2027-01-11T07:00:00Z', endsAt: '2027-01-11T07:00:00Z' }),
    ).rejects.toThrow(/bookings_bookings_window_order_chk/)
    await expect(
      insertBooking(scope, targetId, { startsAt: '2027-01-12T07:00:00Z', endsAt: '2027-01-11T07:00:00Z' }),
    ).rejects.toThrow(/bookings_bookings_window_order_chk/)
  })

  it('accepts durations in half working days and refuses zero, negative and finer steps', async () => {
    const scope = newScope()
    const targetId = await insertTarget(scope)

    await expect(insertBooking(scope, targetId, { durationValue: '0.5' })).resolves.toEqual(expect.any(String))
    await expect(insertBooking(scope, targetId, { durationValue: '2.5' })).resolves.toEqual(expect.any(String))
    await expect(insertBooking(scope, targetId, { durationValue: '0' })).rejects.toThrow(
      /bookings_bookings_duration_positive_chk/,
    )
    await expect(insertBooking(scope, targetId, { durationValue: '-1' })).rejects.toThrow(
      /bookings_bookings_duration_positive_chk/,
    )
    await expect(insertBooking(scope, targetId, { durationValue: '1.3' })).rejects.toThrow(
      /bookings_bookings_duration_half_day_chk/,
    )
  })

  it('keeps category names unique per organization without regard to case, among live rows only', async () => {
    const scope = newScope()
    const categoryId = await insertCategory(scope, 'Vehicles')

    await expect(insertCategory(scope, 'vehicles')).rejects.toThrow(/bookings_subject_categories_name_unique/)
    await expect(insertCategory(newScope(), 'Vehicles')).resolves.toEqual(expect.any(String))

    await database().query(`update bookings_subject_categories set deleted_at = now() where id = $1`, [categoryId])
    await expect(insertCategory(scope, 'VEHICLES')).resolves.toEqual(expect.any(String))
  })

  it('keeps one live subject per provider record in an organization and clears a deleted category', async () => {
    const scope = newScope()
    const providerRecordId = randomUUID()
    const subjectId = await insertSubject(scope, providerRecordId)

    await expect(insertSubject(scope, providerRecordId)).rejects.toThrow(/bookings_subjects_provider_record_unique/)
    await expect(insertSubject(newScope(), providerRecordId)).resolves.toEqual(expect.any(String))

    const categoryId = await insertCategory(scope, 'Vehicles')
    await database().query(`update bookings_subjects set category_id = $1 where id = $2`, [categoryId, subjectId])
    await database().query(`delete from bookings_subject_categories where id = $1`, [categoryId])
    const subject = await database().query<{ category_id: string | null }>(
      `select category_id from bookings_subjects where id = $1`,
      [subjectId],
    )
    expect(subject.rows[0].category_id).toBeNull()
  })

  it('lets a subject take part in a booking once, and again after the first participation is removed', async () => {
    const scope = newScope()
    const bookingId = await insertBooking(scope, await insertTarget(scope))
    const subjectId = await insertSubject(scope, randomUUID())
    const participantId = await insertParticipant(scope, bookingId, subjectId)

    await expect(insertParticipant(scope, bookingId, subjectId)).rejects.toThrow(
      /bookings_participants_subject_booking_unique/,
    )
    await database().query(`update bookings_participants set deleted_at = now() where id = $1`, [participantId])
    await expect(insertParticipant(scope, bookingId, subjectId)).resolves.toEqual(expect.any(String))
  })

  it('holds one settings row per organization with weekends free, a five-day threshold and advisory conflicts', async () => {
    const scope = newScope()
    await insertSettings(scope)

    const settings = await database().query(
      `select free_monday, free_friday, free_saturday, free_sunday, warning_threshold_days, default_conflict_mode
       from bookings_settings where organization_id = $1`,
      [scope.organizationId],
    )
    expect(settings.rows[0]).toEqual({
      free_monday: false,
      free_friday: false,
      free_saturday: true,
      free_sunday: true,
      warning_threshold_days: 5,
      default_conflict_mode: 'advisory',
    })
    await expect(insertSettings(scope)).rejects.toThrow(/bookings_settings_scope_unique/)
  })

  it('refuses settings without a working day or with a threshold out of range', async () => {
    await expect(
      insertSettings(newScope(), {
        free_monday: true,
        free_tuesday: true,
        free_wednesday: true,
        free_thursday: true,
        free_friday: true,
      }),
    ).rejects.toThrow(/bookings_settings_working_day_chk/)
    await expect(insertSettings(newScope(), { warning_threshold_days: -1 })).rejects.toThrow(
      /bookings_settings_warning_threshold_chk/,
    )
    await expect(insertSettings(newScope(), { warning_threshold_days: 251 })).rejects.toThrow(
      /bookings_settings_warning_threshold_chk/,
    )
    await expect(insertSettings(newScope(), { warning_threshold_days: 0 })).resolves.toBeUndefined()
  })

  it('records a reported conflict once per other side and drops it with its participation', async () => {
    const scope = newScope()
    const targetId = await insertTarget(scope)
    const bookingId = await insertBooking(scope, targetId)
    const otherBookingId = await insertBooking(scope, targetId)
    const participantId = await insertParticipant(scope, bookingId, await insertSubject(scope, randomUUID()))
    const ruleId = randomUUID()
    const insertReported = (otherBooking: string | null, otherRule: string | null, windowStart: string | null) =>
      database().query(
        `insert into bookings_reported_conflicts
           (tenant_id, organization_id, participant_id, other_booking_id, other_rule_id, other_window_starts_at, reported_at)
         values ($1, $2, $3, $4, $5, $6, now())`,
        [scope.tenantId, scope.organizationId, participantId, otherBooking, otherRule, windowStart],
      )

    await insertReported(otherBookingId, null, null)
    await expect(insertReported(otherBookingId, null, null)).rejects.toThrow(/bookings_reported_conflicts_pair_unique/)
    await insertReported(null, ruleId, '2027-01-11T07:00:00Z')
    await insertReported(null, ruleId, '2027-01-18T07:00:00Z')
    await expect(insertReported(null, ruleId, '2027-01-11T07:00:00Z')).rejects.toThrow(
      /bookings_reported_conflicts_pair_unique/,
    )
    await expect(insertReported(null, null, null)).rejects.toThrow(/bookings_reported_conflicts_other_side_chk/)
    await expect(insertReported(otherBookingId, ruleId, '2027-01-11T07:00:00Z')).rejects.toThrow(
      /bookings_reported_conflicts_other_side_chk/,
    )
    await expect(insertReported(null, ruleId, null)).rejects.toThrow(/bookings_reported_conflicts_other_side_chk/)

    await database().query(`delete from bookings_participants where id = $1`, [participantId])
    const remaining = await database().query(`select id from bookings_reported_conflicts`)
    expect(remaining.rows).toHaveLength(0)
  })

  it('accepts an idempotency key once per organization and writing user', async () => {
    const scope = newScope()
    const user = userIdempotencyScope(randomUUID())
    const insertKey = (keyScope: Scope, writerScope: string) =>
      database().query(
        `insert into bookings_idempotency_keys
           (tenant_id, organization_id, scope, idempotency_key, request_hash, booking_id, created_at)
         values ($1, $2, $3, 'key-1', 'fingerprint', $4, now())`,
        [keyScope.tenantId, keyScope.organizationId, writerScope, randomUUID()],
      )

    await insertKey(scope, user)
    await expect(insertKey(scope, user)).rejects.toThrow(/bookings_idempotency_keys_scope_key_unique/)
    await expect(insertKey(scope, userIdempotencyScope(randomUUID()))).resolves.toBeDefined()
    await expect(insertKey(scope, userIdempotencyScope(`api_key:${randomUUID()}`))).resolves.toBeDefined()
    await expect(insertKey(scope, pageIdempotencyScope(randomUUID()))).resolves.toBeDefined()
    await expect(insertKey(newScope(), user)).resolves.toBeDefined()
  })

  it('refuses an idempotency key whose scope names no user or page', async () => {
    const scope = newScope()
    const insertKey = (writerScope: string) =>
      database().query(
        `insert into bookings_idempotency_keys
           (tenant_id, organization_id, scope, idempotency_key, request_hash, booking_id, created_at)
         values ($1, $2, $3, 'key-1', 'fingerprint', $4, now())`,
        [scope.tenantId, scope.organizationId, writerScope, randomUUID()],
      )

    for (const writerScope of ['bookings.create', 'user:', 'page:', 'user', `organization:${scope.organizationId}`, '']) {
      await expect(insertKey(writerScope)).rejects.toThrow(/bookings_idempotency_keys_scope_chk/)
    }
  })

  it('ties the last reported warning to its day count', async () => {
    const scope = newScope()
    const targetId = await insertTarget(scope)
    const reported = (lastReportedWarning: string | null, lastReportedDaysLeft: number | null) =>
      insertBooking(scope, targetId, { lastReportedWarning, lastReportedDaysLeft })

    await expect(reported(null, null)).resolves.toEqual(expect.any(String))
    await expect(reported('days_left', 3)).resolves.toEqual(expect.any(String))
    await expect(reported('days_left', 0)).resolves.toEqual(expect.any(String))
    await expect(reported('overdue', null)).resolves.toEqual(expect.any(String))
    await expect(reported('overdue', 0)).rejects.toThrow(/bookings_bookings_reported_warning_chk/)
    await expect(reported('days_left', null)).rejects.toThrow(/bookings_bookings_reported_warning_chk/)
    await expect(reported(null, 2)).rejects.toThrow(/bookings_bookings_reported_warning_chk/)
    await expect(reported('soon', 2)).rejects.toThrow(/bookings_bookings_reported_warning_chk/)
    await expect(reported('soon', null)).rejects.toThrow(/bookings_bookings_reported_warning_chk/)
  })

  it('holds one holiday per organization and date', async () => {
    const scope = newScope()
    const insertHoliday = (holidayScope: Scope, date: string) =>
      database().query(
        `insert into bookings_holidays (tenant_id, organization_id, holiday_date, label, created_at)
         values ($1, $2, $3, 'Day off', now())`,
        [holidayScope.tenantId, holidayScope.organizationId, date],
      )

    await insertHoliday(scope, '2027-05-03')
    await expect(insertHoliday(scope, '2027-05-03')).rejects.toThrow(/bookings_holidays_scope_date_unique/)
    await expect(insertHoliday(scope, '2027-05-04')).resolves.toBeDefined()
    await expect(insertHoliday(newScope(), '2027-05-03')).resolves.toBeDefined()
  })

  it('holds one conflict policy exception per organization and category', async () => {
    const scope = newScope()
    const otherScope = newScope()
    const categoryId = await insertCategory(scope, 'Vehicles')
    const insertException = (exceptionScope: Scope, exceptionCategoryId: string) =>
      database().query(
        `insert into bookings_conflict_policy_exceptions (tenant_id, organization_id, category_id, mode, created_at)
         values ($1, $2, $3, 'reject', now())`,
        [exceptionScope.tenantId, exceptionScope.organizationId, exceptionCategoryId],
      )

    await insertException(scope, categoryId)
    await expect(insertException(scope, categoryId)).rejects.toThrow(
      /bookings_conflict_policy_exceptions_scope_category_unique/,
    )
    await expect(insertException(scope, await insertCategory(scope, 'Rooms'))).resolves.toBeDefined()
    await expect(insertException(otherScope, await insertCategory(otherScope, 'Vehicles'))).resolves.toBeDefined()
  })

  it('holds one severity setting per organization and source', async () => {
    const scope = newScope()
    const insertSeverity = (severityScope: Scope, sourceId: string) =>
      database().query(
        `insert into bookings_source_severities (tenant_id, organization_id, source_id, created_at)
         values ($1, $2, $3, now())`,
        [severityScope.tenantId, severityScope.organizationId, sourceId],
      )

    await insertSeverity(scope, 'unavailability')
    await expect(insertSeverity(scope, 'unavailability')).rejects.toThrow(
      /bookings_source_severities_scope_source_unique/,
    )
    await expect(insertSeverity(scope, 'maintenance')).resolves.toBeDefined()
    await expect(insertSeverity(newScope(), 'unavailability')).resolves.toBeDefined()
  })

  it('holds one setting per organization and provider', async () => {
    const scope = newScope()
    const insertProvider = (providerScope: Scope, providerKey: string) =>
      database().query(
        `insert into bookings_provider_settings (tenant_id, organization_id, provider_key, created_at)
         values ($1, $2, $3, now())`,
        [providerScope.tenantId, providerScope.organizationId, providerKey],
      )

    await insertProvider(scope, 'resources')
    await expect(insertProvider(scope, 'resources')).rejects.toThrow(
      /bookings_provider_settings_scope_provider_unique/,
    )
    await expect(insertProvider(scope, 'staff')).resolves.toBeDefined()
    await expect(insertProvider(newScope(), 'resources')).resolves.toBeDefined()
  })

  it('holds one scan watermark per organization and time zone', async () => {
    const scope = newScope()
    const insertScanState = (scanScope: Scope, timeZone: string) =>
      database().query(
        `insert into bookings_scan_state (tenant_id, organization_id, time_zone, last_processed_date, created_at)
         values ($1, $2, $3, '2027-01-11', now())`,
        [scanScope.tenantId, scanScope.organizationId, timeZone],
      )

    await insertScanState(scope, 'Europe/Warsaw')
    await expect(insertScanState(scope, 'Europe/Warsaw')).rejects.toThrow(/bookings_scan_state_scope_zone_unique/)
    await expect(insertScanState(scope, 'Asia/Tokyo')).resolves.toBeDefined()
    await expect(insertScanState(newScope(), 'Europe/Warsaw')).resolves.toBeDefined()
  })

  it('builds the indexes that serve the lists of targets and subjects, over live rows only', async () => {
    const indexes = await database().query<{ indexname: string; indexdef: string }>(
      `select indexname, indexdef from pg_indexes
       where schemaname = $1 and tablename in ('bookings_targets', 'bookings_subjects', 'bookings_participants')`,
      [schema],
    )
    const definitions = new Map(indexes.rows.map((row) => [row.indexname, row.indexdef]))

    expect(definitions.get('bookings_targets_scope_idx')).toContain('(tenant_id, organization_id)')
    expect(definitions.get('bookings_targets_scope_idx')).toContain('deleted_at IS NULL')
    expect(definitions.get('bookings_targets_customer_idx')).toContain(
      '(tenant_id, organization_id, customer_kind, customer_id)',
    )
    expect(definitions.get('bookings_targets_customer_idx')).toContain('deleted_at IS NULL')
    expect(definitions.get('bookings_subjects_scope_category_idx')).toContain(
      '(tenant_id, organization_id, category_id, id)',
    )
    expect(definitions.get('bookings_subjects_scope_category_idx')).toContain('deleted_at IS NULL')
    expect(definitions.get('bookings_subjects_provider_record_unique')).toContain(
      '(tenant_id, organization_id, provider_key, provider_record_id)',
    )
    expect(definitions.get('bookings_subjects_provider_record_unique')).toContain('UNIQUE')
    expect(definitions.get('bookings_subjects_provider_record_unique')).toContain('deleted_at IS NULL')
    expect(definitions.get('bookings_participants_booking_idx')).toContain('(booking_id)')
  })

  it('removes every table on the way down and comes back up', async () => {
    const scope = newScope()
    const bookingId = await insertBooking(scope, await insertTarget(scope))
    await insertParticipant(scope, bookingId, await insertSubject(scope, randomUUID()))
    const tableCount = async () => {
      const tables = await database().query(`select table_name from information_schema.tables where table_schema = $1`, [
        schema,
      ])
      return tables.rows.length
    }

    await migrate(Migration20261223161428_bookings, 'down')
    expect(await tableCount()).toBe(0)

    await migrate(Migration20261223161428_bookings, 'up')
    expect(await tableCount()).toBe(EXPECTED_TABLES.length)
    await expect(insertTarget(scope)).resolves.toEqual(expect.any(String))
  })

  it('builds the partial indexes that serve the timeline and the unplaced list', async () => {
    const indexes = await database().query<{ indexname: string; indexdef: string }>(
      `select indexname, indexdef from pg_indexes where schemaname = $1 and tablename = 'bookings_bookings'`,
      [schema],
    )
    const definitions = new Map(indexes.rows.map((row) => [row.indexname, row.indexdef]))

    expect(definitions.get('bookings_bookings_window_idx')).toContain('(tenant_id, organization_id, starts_at, ends_at)')
    expect(definitions.get('bookings_bookings_window_idx')).toContain('deleted_at IS NULL')
    expect(definitions.get('bookings_bookings_unplaced_idx')).toContain('starts_at IS NULL')
    expect(definitions.get('bookings_bookings_unplaced_idx')).toContain('(tenant_id, organization_id, expected_start_at)')
    expect(definitions.get('bookings_bookings_target_idx')).toContain('(target_id)')
  })
})
