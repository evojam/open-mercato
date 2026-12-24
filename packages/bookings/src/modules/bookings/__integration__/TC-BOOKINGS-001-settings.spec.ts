import { expect, request as playwrightRequest, test, type APIRequestContext, type APIResponse } from '@playwright/test'
import { apiRequest } from '@open-mercato/core/helpers/integration/api'
import { withClient } from '@open-mercato/core/helpers/integration/dbFixtures'
import { readJsonSafe } from '@open-mercato/core/helpers/integration/generalFixtures'
import { createMinimalRoleUser, type ScopedActor } from '@open-mercato/core/helpers/integration/scopedActorFixtures'
import { expectOperation, extractOperation, skipIfUndoTestsDisabled } from '@open-mercato/core/helpers/integration/undoHarness'
import type { BookingsSettingsView } from '../data/validators'

const settingsPath = '/api/bookings/settings'
const undoPath = '/api/audit_logs/audit-logs/actions/undo'
const versionHeader = 'x-om-ext-optimistic-lock-expected-updated-at'
const BASE_URL = process.env.BASE_URL?.trim() || 'http://localhost:3000'

const SETTINGS_TABLES = [
  'bookings_holidays',
  'bookings_conflict_policy_exceptions',
  'bookings_source_severities',
  'bookings_provider_settings',
  'bookings_settings',
]

type ErrorBody = { error?: string; code?: string; details?: unknown }

type SettingsActors = { administrator: ScopedActor; organizationId: string; viewer: ScopedActor }

async function deleteSettingsOf(organizationId: string): Promise<void> {
  await withClient(async (client) => {
    for (const table of SETTINGS_TABLES) {
      await client.query(`delete from ${table} where organization_id = $1`, [organizationId])
    }
  })
}

async function countSettingsRows(organizationId: string): Promise<number> {
  return withClient(async (client) => {
    const result = await client.query<{ total: string }>(
      'select count(*) as total from bookings_settings where organization_id = $1',
      [organizationId],
    )
    return Number(result.rows[0].total)
  })
}

const settingsTest = test.extend<{ actors: SettingsActors }>({
  actors: async ({ request }, provideFixture) => {
    const administrator = await createMinimalRoleUser(request, {
      features: ['bookings.manage_settings', 'audit_logs.undo_self'],
      label: 'bookings-settings',
      organizations: 'home+other',
    })
    let viewer: ScopedActor | null = null
    try {
      viewer = await createMinimalRoleUser(request, { features: ['bookings.view'], label: 'bookings-viewer' })
      if (!administrator.otherOrgId) throw new Error('[internal] The settings fixture needs its own organization')
      await provideFixture({ administrator, organizationId: administrator.otherOrgId, viewer })
    } finally {
      if (administrator.otherOrgId) await deleteSettingsOf(administrator.otherOrgId)
      await viewer?.cleanup()
      await administrator.cleanup()
    }
  },
})

function client(request: APIRequestContext, actor: ScopedActor) {
  const send = (method: 'GET' | 'PUT', data?: unknown, headers: Record<string, string> = {}): Promise<APIResponse> =>
    apiRequest(request, method, settingsPath, {
      token: actor.token,
      data,
      headers: { ...actor.selectedOrgHeaders, ...headers },
    })
  return {
    async read(): Promise<BookingsSettingsView> {
      const response = await send('GET')
      expect(response.status(), 'GET /api/bookings/settings').toBe(200)
      const settings = await readJsonSafe<BookingsSettingsView>(response)
      if (!settings) throw new Error('[internal] Missing bookings settings response')
      return settings
    },
    save: (data: unknown, headers?: Record<string, string>) => send('PUT', data, headers),
    async saved(data: unknown, headers?: Record<string, string>): Promise<BookingsSettingsView> {
      const response = await send('PUT', data, headers)
      const settings = await readJsonSafe<BookingsSettingsView>(response)
      expect(response.status(), `PUT /api/bookings/settings ${JSON.stringify(settings)}`).toBe(200)
      if (!settings) throw new Error('[internal] Missing bookings settings response')
      return settings
    },
    async refused(data: unknown, status: number, code: string, headers?: Record<string, string>): Promise<ErrorBody> {
      const response = await send('PUT', data, headers)
      const body = (await readJsonSafe<ErrorBody>(response)) ?? {}
      expect(response.status(), `PUT ${JSON.stringify(data).slice(0, 200)} -> ${JSON.stringify(body).slice(0, 300)}`).toBe(status)
      expect(body.code).toBe(code)
      expect(typeof body.error).toBe('string')
      expect(body.error).not.toMatch(/^bookings\./)
      return body
    },
  }
}

const emptyPolicy = { section: 'conflictPolicy', defaultConflictMode: 'advisory', exceptions: [], sources: [], providers: [] }

settingsTest.describe('TC-BOOKINGS-001: bookings settings API', () => {
  settingsTest('reads the defaults without creating a row, then saves section by section', async ({ request, actors }) => {
    const settings = client(request, actors.administrator)

    const defaults = await settings.read()
    expect(defaults).toMatchObject({
      exists: false,
      id: null,
      updatedAt: null,
      timeZone: null,
      freeWeekdays: [6, 7],
      warningThresholdDays: 5,
      defaultConflictMode: 'advisory',
      holidays: [],
      conflictPolicyExceptions: [],
    })
    expect(defaults.sources.find((source) => source.sourceId === 'unavailability')).toMatchObject({
      builtIn: true,
      canSwitchOff: false,
      inUse: true,
      severity: null,
    })
    await settings.read()
    expect(await countSettingsRows(actors.organizationId)).toBe(0)

    await settings.refused({ section: 'threshold', warningThresholdDays: 3 }, 400, 'time_zone_required')
    await settings.refused({ section: 'calendar', freeWeekdays: [6, 7], holidays: [] }, 400, 'time_zone_required')
    await settings.refused(emptyPolicy, 400, 'time_zone_required')
    const invalidZone = await settings.refused({ section: 'zone', timeZone: 'Mars/Olympus' }, 400, 'invalid_input')
    expect(Array.isArray(invalidZone.details)).toBe(true)
    await settings.refused({ section: 'zone' }, 400, 'invalid_input')
    expect(await countSettingsRows(actors.organizationId)).toBe(0)

    const firstSave = await settings.save({ section: 'zone', timeZone: 'europe/warsaw' })
    expect(firstSave.status()).toBe(200)
    expect(extractOperation(firstSave), 'the save that creates the row offers no undo').toBeNull()
    const created = await readJsonSafe<BookingsSettingsView>(firstSave)
    expect(created).toMatchObject({
      exists: true,
      timeZone: 'Europe/Warsaw',
      freeWeekdays: [6, 7],
      warningThresholdDays: 5,
      defaultConflictMode: 'advisory',
    })
    expect(created?.id).toBeTruthy()
    expect(created?.updatedAt).toBeTruthy()
    expect(await countSettingsRows(actors.organizationId)).toBe(1)

    await settings.saved({
      section: 'calendar',
      freeWeekdays: [7, 5],
      holidays: [
        { date: '2027-05-03', label: 'Constitution Day' },
        { date: '2027-01-01', label: 'New Year' },
      ],
    })
    await settings.saved({ section: 'threshold', warningThresholdDays: 0 })
    await settings.saved({ ...emptyPolicy, defaultConflictMode: 'reject' })
    const replaced = await settings.saved({
      section: 'calendar',
      freeWeekdays: [7, 5],
      holidays: [{ date: '2027-11-11', label: 'Independence Day' }],
    })
    expect(replaced.holidays).toEqual([{ date: '2027-11-11', label: 'Independence Day' }])

    const stored = await settings.read()
    expect(stored).toMatchObject({
      exists: true,
      id: created?.id,
      timeZone: 'Europe/Warsaw',
      freeWeekdays: [5, 7],
      warningThresholdDays: 0,
      defaultConflictMode: 'reject',
      holidays: [{ date: '2027-11-11', label: 'Independence Day' }],
    })
    expect(stored.updatedAt).toBe(replaced.updatedAt)
    expect(await countSettingsRows(actors.organizationId)).toBe(1)
  })

  settingsTest('refuses invalid values with their codes and keeps what was stored', async ({ request, actors }) => {
    const settings = client(request, actors.administrator)
    await settings.saved({ section: 'zone', timeZone: 'Europe/Warsaw' })
    const before = await settings.read()
    const firstDay = Date.UTC(2027, 0, 1)
    const tooManyHolidays = Array.from({ length: 1001 }, (_, index) => ({
      date: new Date(firstDay + index * 86_400_000).toISOString().slice(0, 10),
      label: 'Holiday',
    }))
    const tooManyExceptions = Array.from({ length: 201 }, (_, index) => ({
      categoryId: `0b6f1f0e-52a1-4d38-9a6e-${index.toString(16).padStart(12, '0')}`,
      mode: 'reject',
    }))

    for (const invalid of [
      { section: 'everything' },
      { section: 'zone', timeZone: 'Etc/GMT+2' },
      { section: 'threshold', warningThresholdDays: -1 },
      { section: 'threshold', warningThresholdDays: 251 },
      { section: 'threshold', warningThresholdDays: 2.5 },
      { section: 'calendar', freeWeekdays: [1, 2, 3, 4, 5, 6, 7], holidays: [] },
      { section: 'calendar', freeWeekdays: [6, 7], holidays: tooManyHolidays },
      {
        section: 'calendar',
        freeWeekdays: [6, 7],
        holidays: [
          { date: '2027-01-01', label: 'New Year' },
          { date: '2027-01-01', label: 'Again' },
        ],
      },
      { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-02-30', label: 'Never' }] },
      { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'x'.repeat(121) }] },
      { ...emptyPolicy, defaultConflictMode: 'confirm' },
      { ...emptyPolicy, exceptions: tooManyExceptions },
      { ...emptyPolicy, sources: Array.from({ length: 101 }, (_, index) => ({ sourceId: `source_${index}`, inUse: true })) },
      { ...emptyPolicy, providers: Array.from({ length: 101 }, (_, index) => ({ providerKey: `provider_${index}`, inUse: true })) },
      { ...emptyPolicy, sources: [{ sourceId: 'unavailability', inUse: false }] },
    ]) {
      const refusal = await settings.refused(invalid, 400, 'invalid_input')
      expect(Array.isArray(refusal.details)).toBe(true)
    }

    await settings.refused(
      { ...emptyPolicy, exceptions: [{ categoryId: '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11', mode: 'reject' }] },
      400,
      'unknown_category',
    )
    await settings.refused({ ...emptyPolicy, sources: [{ sourceId: 'qa_no_such_source', inUse: true }] }, 400, 'unknown_source')
    await settings.refused(
      { ...emptyPolicy, sources: [{ sourceId: 'unavailability', inUse: true, severity: 'blocking' }] },
      400,
      'unknown_source',
    )
    await settings.refused({ ...emptyPolicy, providers: [{ providerKey: 'qa_no_such_provider', inUse: false }] }, 400, 'unknown_provider')

    expect(await settings.read()).toEqual(before)
  })

  settingsTest('refuses a save made on a stale version', async ({ request, actors }) => {
    const settings = client(request, actors.administrator)
    const first = await settings.saved({ section: 'zone', timeZone: 'Europe/Warsaw' })
    const second = await settings.saved(
      { section: 'threshold', warningThresholdDays: 7 },
      { [versionHeader]: first.updatedAt ?? '' },
    )
    expect(second.updatedAt).not.toBe(first.updatedAt)

    const stale = await settings.refused(
      { section: 'calendar', freeWeekdays: [7], holidays: [{ date: '2027-01-01', label: 'New Year' }] },
      409,
      'optimistic_lock_conflict',
      { [versionHeader]: first.updatedAt ?? '' },
    )
    expect(stale).toMatchObject({ currentUpdatedAt: second.updatedAt, expectedUpdatedAt: first.updatedAt })
    expect(await settings.read()).toMatchObject({ freeWeekdays: [6, 7], holidays: [], updatedAt: second.updatedAt })

    await settings.saved(
      { section: 'calendar', freeWeekdays: [7], holidays: [{ date: '2027-01-01', label: 'New Year' }] },
      { [versionHeader]: second.updatedAt ?? '' },
    )
  })

  settingsTest('undoes a saved section', async ({ request, actors }) => {
    skipIfUndoTestsDisabled()
    const settings = client(request, actors.administrator)
    await settings.saved({ section: 'zone', timeZone: 'Europe/Warsaw' })
    await settings.saved({ section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year' }] })

    const response = await settings.save({
      section: 'calendar',
      freeWeekdays: [7],
      holidays: [
        { date: '2027-05-01', label: 'Labour Day' },
        { date: '2027-05-03', label: 'Constitution Day' },
      ],
    })
    expect(response.status()).toBe(200)
    const operation = expectOperation(response, 'bookings settings calendar save')
    expect(operation.commandId).toBe('bookings.settings.save')

    const outsideOrganization = await apiRequest(request, 'POST', undoPath, {
      token: actors.administrator.token,
      headers: { Cookie: `om_selected_org=${actors.administrator.homeOrgId}` },
      data: { undoToken: operation.undoToken },
    })
    expect(outsideOrganization.status(), 'an undo from another organization is refused').toBe(400)
    expect((await settings.read()).freeWeekdays).toEqual([7])

    const undone = await apiRequest(request, 'POST', undoPath, {
      token: actors.administrator.token,
      headers: actors.administrator.selectedOrgHeaders,
      data: { undoToken: operation.undoToken },
    })
    expect(undone.status(), `undo ${JSON.stringify(await readJsonSafe(undone))}`).toBe(200)

    expect(await settings.read()).toMatchObject({
      freeWeekdays: [6, 7],
      holidays: [{ date: '2027-01-01', label: 'New Year' }],
    })
  })

  settingsTest('keeps the settings of one organization away from another', async ({ request, actors }) => {
    const settings = client(request, actors.administrator)
    const saved = await settings.saved({ section: 'zone', timeZone: 'Asia/Tokyo' })
    const homeOrganization = { Cookie: `om_selected_org=${actors.administrator.homeOrgId}` }

    const response = await apiRequest(request, 'GET', settingsPath, {
      token: actors.administrator.token,
      headers: homeOrganization,
    })
    expect(response.status()).toBe(200)
    const home = await readJsonSafe<BookingsSettingsView>(response)

    expect(home?.id ?? null).not.toBe(saved.id)
    expect((await settings.read()).id).toBe(saved.id)
  })

  settingsTest('needs the settings feature for the read and for the save', async ({ request, actors, baseURL }) => {
    const viewer = { token: actors.viewer.token, headers: actors.viewer.selectedOrgHeaders }

    const read = await apiRequest(request, 'GET', settingsPath, viewer)
    const save = await apiRequest(request, 'PUT', settingsPath, {
      ...viewer,
      data: { section: 'zone', timeZone: 'Europe/Warsaw' },
    })
    expect(read.status()).toBe(403)
    expect(save.status()).toBe(403)

    const anonymous = await playwrightRequest.newContext({ baseURL: baseURL ?? BASE_URL })
    try {
      expect((await anonymous.fetch(settingsPath, { method: 'GET' })).status()).toBe(401)
      const anonymousSave = await anonymous.fetch(settingsPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        data: { section: 'zone', timeZone: 'Europe/Warsaw' },
      })
      expect(anonymousSave.status()).toBe(401)
    } finally {
      await anonymous.dispose()
    }
    expect(await countSettingsRows(actors.organizationId)).toBe(0)
  })
})
