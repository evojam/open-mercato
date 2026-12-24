import type { EntityManager } from '@mikro-orm/postgresql'
import { z } from 'zod'
import { resolveOrganizationScopeForRequest } from '@open-mercato/core/modules/directory/utils/organizationScope'
import { resolveSingleOrganizationIdOrDeny } from '@open-mercato/shared/lib/auth/organizationScope'
import type { AuthContext } from '@open-mercato/shared/lib/auth/server'
import type { CommandBus, CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { getCommandInterceptorHttpRejection } from '@open-mercato/shared/lib/commands/errors'
import { serializeOperationMetadata } from '@open-mercato/shared/lib/commands/operationMetadata'
import { CrudHttpError, isCrudHttpError, translateCrudErrorBody } from '@open-mercato/shared/lib/crud/errors'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { readJsonSafe } from '@open-mercato/shared/lib/http/readJsonSafe'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { getZodIssueTranslation } from '@open-mercato/shared/lib/i18n/translate'
import { createLogger } from '@open-mercato/shared/lib/logger'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { getTelemetryRuntime } from '@open-mercato/shared/lib/telemetry/runtime'
import {
  BOOKINGS_MANAGE_SETTINGS_FEATURE,
  BOOKINGS_SETTINGS_SAVE_COMMAND_ID,
  resolveBookingsSettingsRegistries,
  type BookingsSettingsSaveResult,
} from '../../commands/settings'
import {
  bookingsSettingsResponseSchema,
  bookingsSettingsSaveSchema,
  type BookingsSettingsSaveCommandInput,
} from '../../data/validators'
import { INVALID_INPUT_CODE } from '../../lib/errors'
import {
  BOOKINGS_SETTINGS_RESOURCE_KIND,
  loadBookingsSettings,
  loadBookingsSettingsView,
  type BookingsScope,
} from '../../lib/settings'
import { runBookingsWriteGuards } from '../../lib/writePath'

const logger = createLogger('bookings').child({ component: 'settings-route' })

export const metadata = {
  GET: { requireAuth: true, requireFeatures: [BOOKINGS_MANAGE_SETTINGS_FEATURE] },
  PUT: { requireAuth: true, requireFeatures: [BOOKINGS_MANAGE_SETTINGS_FEATURE] },
}

type RouteContext = { auth?: AuthContext }

type SettingsRequestContext = {
  commandContext: CommandRuntimeContext
  scope: BookingsScope
  userId: string
  em: EntityManager
}

async function resolveRequestContext(request: Request, auth: AuthContext | undefined): Promise<SettingsRequestContext> {
  if (!auth?.tenantId || !auth.sub) throw new CrudHttpError(401, { error: 'api.errors.unauthorized' })
  const container = await createRequestContainer()
  const organizationScope = await resolveOrganizationScopeForRequest({ container, auth, request })
  if (organizationScope.selectionRejected) throw new CrudHttpError(403, { error: 'api.errors.forbidden' })
  const organizationId = resolveSingleOrganizationIdOrDeny(organizationScope, auth)
  if (!organizationId) throw new CrudHttpError(400, { error: 'api.errors.organizationRequired' })
  return {
    commandContext: {
      container,
      auth,
      organizationScope,
      selectedOrganizationId: organizationId,
      organizationIds: organizationScope.filterIds ?? [organizationId],
      request,
    },
    scope: { tenantId: auth.tenantId, organizationId },
    userId: auth.sub,
    em: container.resolve('em') as EntityManager,
  }
}

async function errorResponse(error: unknown): Promise<Response> {
  const { translate } = await resolveTranslations()
  if (isCrudHttpError(error)) {
    return Response.json(translateCrudErrorBody(error.body, translate), {
      status: error.status,
      ...(error.headers ? { headers: error.headers } : {}),
    })
  }
  const rejection = getCommandInterceptorHttpRejection(error)
  if (rejection) return Response.json(rejection.body, { status: rejection.status })
  if (error instanceof z.ZodError) {
    const details = error.issues.map((issue) => {
      const message = getZodIssueTranslation(issue)
      return message ? { ...issue, message: translate(message.key, message.fallback) } : issue
    })
    return Response.json(
      { error: translate('errors.invalid_input', 'Invalid input'), code: INVALID_INPUT_CODE, details },
      { status: 400 },
    )
  }
  logger.error('bookings settings request failed', { err: error })
  getTelemetryRuntime()?.reportError(error, { module: 'bookings', code: 'bookings.settings_failed' })
  return Response.json({ error: translate('api.errors.internal', 'Internal server error') }, { status: 500 })
}

export async function GET(request: Request, context: RouteContext = {}): Promise<Response> {
  try {
    const { commandContext, scope, em } = await resolveRequestContext(request, context.auth)
    const registries = resolveBookingsSettingsRegistries(commandContext.container)
    return Response.json(await loadBookingsSettingsView(em, scope, registries))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request, context: RouteContext = {}): Promise<Response> {
  try {
    const { commandContext, scope, userId, em } = await resolveRequestContext(request, context.auth)
    const change = bookingsSettingsSaveSchema.parse(await readJsonSafe(request, {}))
    const stored = await loadBookingsSettings(em, scope)
    const guards = await runBookingsWriteGuards({
      container: commandContext.container,
      request,
      em,
      auth: { ...scope, userId },
      beforeEventId: 'bookings.settings.updating',
      entity: BOOKINGS_SETTINGS_RESOURCE_KIND,
      operation: 'update',
      resourceKind: BOOKINGS_SETTINGS_RESOURCE_KIND,
      resourceId: stored?.id ?? null,
      payload: change,
    })
    if (!guards.ok) return guards.response
    const guardedChange = bookingsSettingsSaveSchema.parse(guards.payload)
    const commandBus = commandContext.container.resolve('commandBus') as CommandBus
    const { result, logEntry } = await commandBus.execute<BookingsSettingsSaveCommandInput, BookingsSettingsSaveResult>(
      BOOKINGS_SETTINGS_SAVE_COMMAND_ID,
      { input: { ...scope, change: guardedChange }, ctx: commandContext },
    )
    await guards.runAfterSuccess(result.settingsId)
    const registries = resolveBookingsSettingsRegistries(commandContext.container)
    const response = Response.json(await loadBookingsSettingsView(em.fork(), scope, registries))
    if (logEntry?.undoToken && logEntry.id && logEntry.commandId) {
      response.headers.set(
        'x-om-operation',
        serializeOperationMetadata({
          id: logEntry.id,
          undoToken: logEntry.undoToken,
          commandId: logEntry.commandId,
          actionLabel: logEntry.actionLabel ?? null,
          resourceKind: logEntry.resourceKind ?? null,
          resourceId: logEntry.resourceId ?? null,
          executedAt: logEntry.createdAt instanceof Date ? logEntry.createdAt.toISOString() : result.updatedAt,
        }),
      )
    }
    return response
  } catch (error) {
    return errorResponse(error)
  }
}

const errorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
})

const commonErrors = [
  { status: 400, description: 'Invalid input, or no organization selected', schema: errorSchema },
  { status: 401, description: 'Unauthorized', schema: errorSchema },
  { status: 403, description: 'Forbidden', schema: errorSchema },
]

export const openApi: OpenApiRouteDoc = {
  tag: 'Bookings',
  summary: 'Bookings settings of the organization',
  methods: {
    GET: {
      summary: 'Read the settings; the built-in defaults when nothing was saved yet',
      description:
        'Returns the stored settings, or the defaults with `exists: false` and no time zone. A read never creates the row.',
      responses: [{ status: 200, description: 'The settings', schema: bookingsSettingsResponseSchema }, ...commonErrors],
    },
    PUT: {
      summary: 'Save one section of the settings',
      description:
        'One section per request: `zone`, `calendar`, `threshold` or `conflictPolicy`. Lists are sent whole and replace the stored ones. The first save must be the `zone` section (400 `time_zone_required`). Send the `updatedAt` of the last read as the optimistic-lock header.',
      requestBody: { contentType: 'application/json', schema: bookingsSettingsSaveSchema },
      responses: [
        { status: 200, description: 'The settings after the save', schema: bookingsSettingsResponseSchema },
        ...commonErrors,
        { status: 409, description: 'The settings were changed by someone else in the meantime', schema: errorSchema },
        { status: 422, description: 'Refused by a product rule', schema: errorSchema },
        { status: 423, description: 'Record locked', schema: errorSchema },
      ],
    },
  },
}
