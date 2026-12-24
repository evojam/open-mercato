/** @jest-environment node */

import { asValue, createContainer, InjectionMode } from 'awilix'
import { z } from 'zod'
import { CommandInterceptorError } from '@open-mercato/shared/lib/commands/errors'
import { deserializeOperationMetadata } from '@open-mercato/shared/lib/commands/operationMetadata'
import { CrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import type { MutationGuard } from '@open-mercato/shared/lib/crud/mutation-guard-registry'
import { registerMutationGuards } from '@open-mercato/shared/lib/crud/mutation-guard-store'
import { registerSyncSubscribers, type SyncSubscriberEntry } from '@open-mercato/shared/lib/crud/sync-subscriber-store'
import { bookingsSettingsResponseSchema, type BookingsSettingsView } from '../../../data/validators'
import { createBookingsAvailabilityService } from '../../../lib/availability'
import { bookingsError } from '../../../lib/errors'

const TENANT = '7a0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d'
const ORGANIZATION = '3f0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d'
const USER = '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11'
const SETTINGS_ID = '5c0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d'

const mockCreateRequestContainer = jest.fn()
const mockResolveOrganizationScope = jest.fn()
const mockLoadSettings = jest.fn()
const mockLoadSettingsView = jest.fn()
const mockExecute = jest.fn()
const mockGetGrantedFeatures = jest.fn()

jest.mock('@open-mercato/shared/lib/di/container', () => ({
  createRequestContainer: () => mockCreateRequestContainer(),
}))

jest.mock('@open-mercato/core/modules/directory/utils/organizationScope', () => ({
  resolveOrganizationScopeForRequest: (...parameters: unknown[]) => mockResolveOrganizationScope(...parameters),
}))

jest.mock('@open-mercato/shared/lib/i18n/server', () => ({
  resolveTranslations: async () => ({
    translate: (key: string, fallback?: string) => `[${key}] ${fallback ?? ''}`.trim(),
  }),
}))

jest.mock('../../../lib/settings', () => ({
  ...jest.requireActual('../../../lib/settings'),
  loadBookingsSettings: (...parameters: unknown[]) => mockLoadSettings(...parameters),
  loadBookingsSettingsView: (...parameters: unknown[]) => mockLoadSettingsView(...parameters),
}))

import { GET, PUT, metadata, openApi } from '../route'

const auth = { sub: USER, tenantId: TENANT, orgId: ORGANIZATION }

const view: BookingsSettingsView = {
  exists: true,
  id: SETTINGS_ID,
  updatedAt: '2026-12-23T10:00:00.000Z',
  timeZone: 'Europe/Warsaw',
  freeWeekdays: [6, 7],
  warningThresholdDays: 5,
  defaultConflictMode: 'advisory',
  holidays: [],
  conflictPolicyExceptions: [],
  sources: [],
  providers: [],
}

const requestEm = { fork: () => ({ forked: true }) }

function buildContainer() {
  const container = createContainer({ injectionMode: InjectionMode.CLASSIC })
  container.register({
    em: asValue(requestEm),
    commandBus: asValue({ execute: mockExecute }),
    rbacService: asValue({ getGrantedFeatures: mockGetGrantedFeatures }),
    bookingsAvailabilityService: asValue(
      createBookingsAvailabilityService({
        sources: [{ id: 'unavailability', kind: 'unavailability', severity: 'warning' }],
      }),
    ),
  })
  return container
}

function putRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/bookings/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function getRequest(): Request {
  return new Request('http://localhost/api/bookings/settings')
}

function subscriber(handler: SyncSubscriberEntry['handler'], event = 'bookings.settings.updating'): SyncSubscriberEntry {
  return { metadata: { event, sync: true, id: 'test.settings-before' }, handler }
}

function guard(overrides: Partial<MutationGuard>): MutationGuard {
  return {
    id: 'test.settings-guard',
    targetEntity: 'bookings.settings',
    operations: ['update'],
    validate: async () => ({ ok: true }),
    ...overrides,
  }
}

describe('/api/bookings/settings', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    registerSyncSubscribers([])
    registerMutationGuards([])
    mockCreateRequestContainer.mockImplementation(async () => buildContainer())
    mockResolveOrganizationScope.mockResolvedValue({
      selectedId: ORGANIZATION,
      filterIds: [ORGANIZATION],
      allowedIds: [ORGANIZATION],
      tenantId: TENANT,
    })
    mockGetGrantedFeatures.mockResolvedValue(['bookings.manage_settings'])
    mockLoadSettings.mockResolvedValue({ id: SETTINGS_ID })
    mockLoadSettingsView.mockResolvedValue(view)
    mockExecute.mockResolvedValue({
      result: { settingsId: SETTINGS_ID, updatedAt: '2026-12-23T10:00:01.000Z', section: 'threshold', created: false },
      logEntry: {
        id: 'log-1',
        undoToken: 'undo-1',
        commandId: 'bookings.settings.save',
        actionLabel: 'Bookings settings',
        resourceKind: 'bookings.settings',
        resourceId: SETTINGS_ID,
        createdAt: new Date('2026-12-23T10:00:01.500Z'),
      },
    })
  })

  it('needs the settings feature for the read and for the save', () => {
    expect(metadata).toEqual({
      GET: { requireAuth: true, requireFeatures: ['bookings.manage_settings'] },
      PUT: { requireAuth: true, requireFeatures: ['bookings.manage_settings'] },
    })
  })

  it('documents both methods with the schemas the handlers use', () => {
    expect(openApi.methods.GET?.responses?.[0]).toMatchObject({ status: 200, schema: bookingsSettingsResponseSchema })
    expect(openApi.methods.PUT?.requestBody?.schema).toBeInstanceOf(z.ZodType)
    expect(openApi.methods.PUT?.responses?.map((response) => response.status)).toEqual([200, 400, 401, 403, 409, 422, 423])
  })

  describe('GET', () => {
    it('returns the settings of the organization of the request', async () => {
      const response = await GET(getRequest(), { auth })

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual(view)
      expect(mockLoadSettingsView).toHaveBeenCalledWith(
        requestEm,
        { tenantId: TENANT, organizationId: ORGANIZATION },
        { sources: [{ id: 'unavailability', kind: 'unavailability', severity: 'warning' }], providers: [] },
      )
      expect(mockCreateRequestContainer).toHaveBeenCalledTimes(1)
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('answers 401 without an authenticated tenant user, before any container is built', async () => {
      for (const context of [{}, { auth: null }, { auth: { ...auth, tenantId: null } }]) {
        const response = await GET(getRequest(), context)

        expect(response.status).toBe(401)
        expect(await response.json()).toEqual({ error: '[api.errors.unauthorized] api.errors.unauthorized' })
      }
      expect(mockCreateRequestContainer).not.toHaveBeenCalled()
    })

    it('answers 400, never 401, when no organization is selected', async () => {
      mockResolveOrganizationScope.mockResolvedValue({ selectedId: null, filterIds: null, allowedIds: null, tenantId: TENANT })

      const response = await GET(getRequest(), { auth: { ...auth, orgId: null } })

      expect(response.status).toBe(400)
      expect(mockLoadSettingsView).not.toHaveBeenCalled()
    })

    it('answers 403 when the selected organization was rejected', async () => {
      mockResolveOrganizationScope.mockResolvedValue({
        selectedId: null,
        filterIds: [ORGANIZATION],
        allowedIds: [ORGANIZATION],
        tenantId: TENANT,
        selectionRejected: true,
      })

      const response = await GET(getRequest(), { auth })

      expect(response.status).toBe(403)
      expect(mockLoadSettingsView).not.toHaveBeenCalled()
    })

    it('answers 500 with a generic message when the read fails', async () => {
      mockLoadSettingsView.mockRejectedValue(new Error('[internal] connection lost'))

      const response = await GET(getRequest(), { auth })

      expect(response.status).toBe(500)
      expect(JSON.stringify(await response.json())).not.toContain('connection lost')
    })
  })

  describe('PUT', () => {
    it('runs the save command in the scope of the request and returns the settings after it', async () => {
      const request = putRequest({ section: 'threshold', warningThresholdDays: 7 })

      const response = await PUT(request, { auth })

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual(view)
      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [commandId, options] = mockExecute.mock.calls[0]
      expect(commandId).toBe('bookings.settings.save')
      expect(options.input).toEqual({
        tenantId: TENANT,
        organizationId: ORGANIZATION,
        change: { section: 'threshold', warningThresholdDays: 7 },
      })
      expect(options.ctx).toMatchObject({
        auth,
        selectedOrganizationId: ORGANIZATION,
        organizationIds: [ORGANIZATION],
        request,
      })
      expect(mockLoadSettingsView).toHaveBeenCalledWith({ forked: true }, { tenantId: TENANT, organizationId: ORGANIZATION }, expect.anything())
      expect(mockCreateRequestContainer).toHaveBeenCalledTimes(1)
    })

    it('never takes the tenant or the organization from the body', async () => {
      await PUT(
        putRequest({
          section: 'threshold',
          warningThresholdDays: 7,
          tenantId: '11111111-1111-4111-8111-111111111111',
          organizationId: '22222222-2222-4222-8222-222222222222',
        }),
        { auth },
      )

      expect(mockExecute.mock.calls[0][1].input).toEqual({
        tenantId: TENANT,
        organizationId: ORGANIZATION,
        change: { section: 'threshold', warningThresholdDays: 7 },
      })
    })

    it('hands the undo token to the client', async () => {
      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(deserializeOperationMetadata(response.headers.get('x-om-operation'))).toMatchObject({
        id: 'log-1',
        undoToken: 'undo-1',
        commandId: 'bookings.settings.save',
        resourceKind: 'bookings.settings',
        resourceId: SETTINGS_ID,
        executedAt: '2026-12-23T10:00:01.500Z',
      })
    })

    it('offers no undo for the save that created the row', async () => {
      mockExecute.mockResolvedValue({
        result: { settingsId: SETTINGS_ID, updatedAt: '2026-12-23T10:00:01.000Z', section: 'zone', created: true },
        logEntry: { id: 'log-1', undoToken: null, commandId: 'bookings.settings.save' },
      })

      const response = await PUT(putRequest({ section: 'zone', timeZone: 'Europe/Warsaw' }), { auth })

      expect(response.status).toBe(200)
      expect(response.headers.get('x-om-operation')).toBeNull()
    })

    it.each([
      ['an unknown section', { section: 'everything' }],
      ['a threshold out of range', { section: 'threshold', warningThresholdDays: 251 }],
      ['an invalid zone', { section: 'zone', timeZone: 'Mars/Olympus' }],
      ['no working day', { section: 'calendar', freeWeekdays: [1, 2, 3, 4, 5, 6, 7], holidays: [] }],
      ['a body that is not JSON', '{'],
    ])('answers 400 invalid_input with field errors for %s and writes nothing', async (_name, body) => {
      const response = await PUT(putRequest(body), { auth })
      const payload = await response.json()

      expect(response.status).toBe(400)
      expect(payload.code).toBe('invalid_input')
      expect(payload.error).toBe('[errors.invalid_input] Invalid input')
      expect(Array.isArray(payload.details)).toBe(true)
      expect(payload.details.length).toBeGreaterThan(0)
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('translates the message of a field error and keeps its path', async () => {
      const response = await PUT(
        putRequest({
          section: 'conflictPolicy',
          defaultConflictMode: 'advisory',
          exceptions: [],
          sources: [{ sourceId: 'unavailability', inUse: false }],
          providers: [],
        }),
        { auth },
      )
      const payload = await response.json()

      expect(response.status).toBe(400)
      expect(payload.code).toBe('invalid_input')
      expect(payload.details).toEqual([
        expect.objectContaining({
          path: ['sources', 0, 'inUse'],
          message:
            '[bookings.validation.source_always_in_use] Leave, cleaning and breaks are always checked and cannot be switched off.',
        }),
      ])
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it.each([
      ['time_zone_required', 400],
      ['unknown_category', 400],
      ['unknown_source', 400],
      ['unknown_provider', 400],
      ['settings_required', 409],
    ] as const)('passes %s from the command on with its code and a translated message', async (code, status) => {
      mockExecute.mockRejectedValue(bookingsError(code, { details: { ids: ['x'] } }))

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(status)
      expect(await response.json()).toEqual({
        error: `[bookings.errors.${code}] bookings.errors.${code}`,
        code,
        details: { ids: ['x'] },
      })
    })

    it('passes the optimistic-lock conflict of the command on as the canonical 409', async () => {
      const conflictBody = {
        error: 'record_modified',
        code: 'optimistic_lock_conflict',
        currentUpdatedAt: '2026-12-23T10:00:02.000Z',
        expectedUpdatedAt: '2026-12-23T10:00:00.000Z',
      }
      mockExecute.mockRejectedValue(new CrudHttpError(409, conflictBody))

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(409)
      expect(await response.json()).toMatchObject({
        code: 'optimistic_lock_conflict',
        currentUpdatedAt: '2026-12-23T10:00:02.000Z',
        expectedUpdatedAt: '2026-12-23T10:00:00.000Z',
      })
    })

    it('surfaces the refusal of a command interceptor with its status', async () => {
      mockExecute.mockRejectedValue(
        new CommandInterceptorError('Frozen during the audit', { status: 423 }),
      )

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(423)
      expect(JSON.stringify(await response.json())).toContain('Frozen during the audit')
    })

    it('lets a "before" subscriber veto the save with its status and message', async () => {
      const handler = jest.fn(async () => ({ ok: false, status: 422, message: 'Settings are frozen' }))
      registerSyncSubscribers([subscriber(handler)])

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(422)
      expect(await response.json()).toMatchObject({ error: 'Settings are frozen' })
      expect(mockExecute).not.toHaveBeenCalled()
      expect(handler).toHaveBeenCalledWith(
        expect.objectContaining({
          eventId: 'bookings.settings.updating',
          entity: 'bookings.settings',
          operation: 'update',
          timing: 'before',
          resourceId: SETTINGS_ID,
          payload: { section: 'threshold', warningThresholdDays: 7 },
          userId: USER,
          tenantId: TENANT,
          organizationId: ORGANIZATION,
        }),
        expect.anything(),
      )
    })

    it('saves what a "before" subscriber changed, validated again', async () => {
      registerSyncSubscribers([subscriber(async () => ({ modifiedPayload: { warningThresholdDays: 9 } }))])

      await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(mockExecute.mock.calls[0][1].input.change).toEqual({ section: 'threshold', warningThresholdDays: 9 })

      mockExecute.mockClear()
      registerSyncSubscribers([subscriber(async () => ({ modifiedPayload: { warningThresholdDays: 999 } }))])

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(400)
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('does not run a subscriber of another event', async () => {
      const handler = jest.fn(async () => ({ ok: false }))
      registerSyncSubscribers([subscriber(handler, 'bookings.booking.updating')])

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(200)
      expect(handler).not.toHaveBeenCalled()
    })

    it('lets a mutation guard refuse the save', async () => {
      const validate = jest.fn(async () => ({ ok: false, status: 423, body: { error: 'Locked by another user', code: 'record_locked' } }))
      registerMutationGuards([{ moduleId: 'test', guards: [guard({ validate })] }])

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(423)
      expect(await response.json()).toMatchObject({ code: 'record_locked' })
      expect(mockExecute).not.toHaveBeenCalled()
      expect(validate).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT,
          organizationId: ORGANIZATION,
          userId: USER,
          resourceKind: 'bookings.settings',
          resourceId: SETTINGS_ID,
          operation: 'update',
          requestMethod: 'PUT',
          mutationPayload: { section: 'threshold', warningThresholdDays: 7 },
        }),
      )
    })

    it('runs the guard on a first save too, with no record id yet', async () => {
      mockLoadSettings.mockResolvedValue(null)
      const validate = jest.fn(async () => ({ ok: true }))
      registerMutationGuards([{ moduleId: 'test', guards: [guard({ validate })] }])

      await PUT(putRequest({ section: 'zone', timeZone: 'Europe/Warsaw' }), { auth })

      expect(validate).toHaveBeenCalledWith(expect.objectContaining({ resourceId: null }))
      expect(mockExecute).toHaveBeenCalledTimes(1)
    })

    it('runs the guard after-success callback only once the command has committed', async () => {
      const afterSuccess = jest.fn(async () => undefined)
      const guards = [
        guard({ validate: async () => ({ ok: true, shouldRunAfterSuccess: true, metadata: { lock: 'l-1' } }), afterSuccess }),
      ]
      registerMutationGuards([{ moduleId: 'test', guards }])

      await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(afterSuccess).toHaveBeenCalledWith(
        expect.objectContaining({ resourceKind: 'bookings.settings', resourceId: SETTINGS_ID, metadata: { lock: 'l-1' } }),
      )

      afterSuccess.mockClear()
      mockExecute.mockRejectedValue(bookingsError('unknown_source'))

      await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(afterSuccess).not.toHaveBeenCalled()
    })

    it('skips a guard gated on a feature the user does not have', async () => {
      const validate = jest.fn(async () => ({ ok: false }))
      registerMutationGuards([{ moduleId: 'test', guards: [guard({ validate, features: ['record_locks.manage'] })] }])

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(200)
      expect(validate).not.toHaveBeenCalled()
    })

    it('answers 401, 400 and 403 like the read, and writes nothing', async () => {
      const body = { section: 'threshold', warningThresholdDays: 7 }

      expect((await PUT(putRequest(body), {})).status).toBe(401)

      mockResolveOrganizationScope.mockResolvedValue({ selectedId: null, filterIds: null, allowedIds: null, tenantId: TENANT })
      expect((await PUT(putRequest(body), { auth: { ...auth, orgId: null } })).status).toBe(400)

      mockResolveOrganizationScope.mockResolvedValue({ selectedId: null, filterIds: [], allowedIds: [], tenantId: TENANT, selectionRejected: true })
      expect((await PUT(putRequest(body), { auth })).status).toBe(403)

      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('answers 500 with a generic message when the command fails unexpectedly', async () => {
      mockExecute.mockRejectedValue(new Error('[internal] deadlock detected'))

      const response = await PUT(putRequest({ section: 'threshold', warningThresholdDays: 7 }), { auth })

      expect(response.status).toBe(500)
      expect(JSON.stringify(await response.json())).not.toContain('deadlock')
    })
  })
})
