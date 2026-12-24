import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { z } from 'zod'
import type { RbacService } from '@open-mercato/core/modules/auth/services/rbacService'
import {
  getTransactionLifetime,
  onTransactionLifetimeComplete,
  registerCommand,
  type CommandHandler,
  type CommandRuntimeContext,
  type CommandUndoLogEntry,
} from '@open-mercato/shared/lib/commands'
import { ensureOrganizationScope, ensureTenantScope } from '@open-mercato/shared/lib/commands/scope'
import { CrudHttpError, forbidden } from '@open-mercato/shared/lib/crud/errors'
import {
  buildOptimisticLockConflictBody,
  enforceCommandOptimisticLockWithGuards,
} from '@open-mercato/shared/lib/crud/optimistic-lock-command'
import { findWithDecryption } from '@open-mercato/shared/lib/encryption/find'
import { organizationEventScope } from '@open-mercato/shared/lib/events/organization-scope'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import {
  BookingConflictPolicyException,
  BookingHoliday,
  BookingProviderSetting,
  BookingSettings,
  BookingSourceSeverity,
  BookingSubjectCategory,
} from '../data/entities'
import {
  bookingsSettingsSaveCommandSchema,
  bookingsSettingsSnapshotSchema,
  type BookingsSettingsSaveCommandInput,
  type BookingsSettingsSaveInput,
  type BookingsSettingsSection,
  type BookingsSettingsSnapshot,
} from '../data/validators'
import { emitBookingsEvent } from '../events'
import type { BookingsAvailabilityService } from '../lib/availability'
import { isBuiltInBookingsOccupancySource } from '../lib/availability/sources'
import { bookingsError } from '../lib/errors'
import { listBookingsSubjectProviders } from '../lib/providers'
import {
  BOOKINGS_SETTINGS_RESOURCE_KIND,
  loadBookingsSettings,
  readSettingsSection,
  setFreeWeekdays,
  settingsSectionFingerprint,
  type BookingsScope,
  type BookingsSettingsRegistries,
} from '../lib/settings'

export const BOOKINGS_SETTINGS_SAVE_COMMAND_ID = 'bookings.settings.save'
export const BOOKINGS_MANAGE_SETTINGS_FEATURE = 'bookings.manage_settings'

export type BookingsSettingsSaveResult = {
  settingsId: string
  updatedAt: string
  section: BookingsSettingsSection
  created: boolean
  before: BookingsSettingsSnapshot | null
  after: BookingsSettingsSnapshot
}

const replayScopeSchema = z.object({ tenantId: z.uuid(), organizationId: z.uuid() })

export function resolveBookingsSettingsRegistries(container: CommandRuntimeContext['container']): BookingsSettingsRegistries {
  const availability = container.resolve('bookingsAvailabilityService') as BookingsAvailabilityService
  return { sources: availability.listSources(), providers: listBookingsSubjectProviders() }
}

function assertKnownSources(change: BookingsSettingsSaveInput, registries: BookingsSettingsRegistries): void {
  if (change.section !== 'conflictPolicy') return
  const known = new Set(registries.sources.map((source) => source.id))
  const refused = change.sources
    .filter(
      (setting) =>
        !known.has(setting.sourceId) ||
        (setting.severity !== null && isBuiltInBookingsOccupancySource(setting.sourceId)),
    )
    .map((setting) => setting.sourceId)
  if (refused.length > 0) throw bookingsError('unknown_source', { details: { sourceIds: refused } })
}

function assertKnownProviders(change: BookingsSettingsSaveInput, registries: BookingsSettingsRegistries): void {
  if (change.section !== 'conflictPolicy') return
  const known = new Set(registries.providers.map((provider) => provider.key))
  const refused = change.providers
    .filter((setting) => !known.has(setting.providerKey))
    .map((setting) => setting.providerKey)
  if (refused.length > 0) throw bookingsError('unknown_provider', { details: { providerKeys: refused } })
}

async function assertKnownCategories(
  em: EntityManager,
  scope: BookingsScope,
  change: BookingsSettingsSaveInput,
): Promise<void> {
  if (change.section !== 'conflictPolicy' || change.exceptions.length === 0) return
  const categoryIds = change.exceptions.map((exception) => exception.categoryId)
  const categories = await findWithDecryption(
    em,
    BookingSubjectCategory,
    { id: { $in: categoryIds }, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { fields: ['id'] },
    scope,
  )
  const known = new Set(categories.map((category) => category.id))
  const refused = categoryIds.filter((categoryId) => !known.has(categoryId))
  if (refused.length > 0) throw bookingsError('unknown_category', { details: { categoryIds: refused } })
}

async function writeSettingsSection(
  em: EntityManager,
  settings: BookingSettings,
  change: BookingsSettingsSaveInput,
  registries: BookingsSettingsRegistries,
): Promise<void> {
  const scope = { tenantId: settings.tenantId, organizationId: settings.organizationId }
  assertKnownSources(change, registries)
  assertKnownProviders(change, registries)
  await assertKnownCategories(em, scope, change)
  const createdAt = new Date()
  if (change.section === 'calendar') {
    await em.nativeDelete(BookingHoliday, scope)
    for (const holiday of change.holidays) {
      em.persist(em.create(BookingHoliday, { ...scope, holidayDate: holiday.date, label: holiday.label, createdAt }))
    }
    setFreeWeekdays(settings, change.freeWeekdays)
  }
  if (change.section === 'conflictPolicy') {
    await em.nativeDelete(BookingConflictPolicyException, scope)
    await em.nativeDelete(BookingSourceSeverity, scope)
    await em.nativeDelete(BookingProviderSetting, scope)
    for (const exception of change.exceptions) {
      em.persist(
        em.create(BookingConflictPolicyException, {
          ...scope,
          categoryId: exception.categoryId,
          mode: exception.mode,
          createdAt,
        }),
      )
    }
    for (const source of change.sources) {
      em.persist(
        em.create(BookingSourceSeverity, {
          ...scope,
          sourceId: source.sourceId,
          inUse: source.inUse,
          severity: source.severity,
          createdAt,
        }),
      )
    }
    for (const provider of change.providers) {
      em.persist(
        em.create(BookingProviderSetting, {
          ...scope,
          providerKey: provider.providerKey,
          inUse: provider.inUse,
          createdAt,
        }),
      )
    }
    settings.defaultConflictMode = change.defaultConflictMode
  }
  if (change.section === 'zone') settings.timeZone = change.timeZone
  if (change.section === 'threshold') settings.warningThresholdDays = change.warningThresholdDays
  settings.updatedAt = new Date(Math.max(Date.now(), settings.updatedAt.getTime() + 1))
  await em.flush()
}

async function emitSettingsUpdated(result: BookingsSettingsSaveResult, scope: BookingsScope): Promise<void> {
  await emitBookingsEvent(
    'bookings.settings.updated',
    { id: result.settingsId, section: result.section, tenantId: scope.tenantId, organizationId: scope.organizationId },
    { persistent: true, ...organizationEventScope(scope) },
  )
}

async function createSettingsRow(
  em: EntityManager,
  scope: BookingsScope,
  change: BookingsSettingsSaveInput,
): Promise<BookingSettings> {
  if (change.section !== 'zone') throw bookingsError('time_zone_required')
  const now = new Date()
  await em.upsert(
    BookingSettings,
    { ...scope, timeZone: change.timeZone, createdAt: now, updatedAt: now },
    { onConflictFields: ['tenantId', 'organizationId'], onConflictAction: 'ignore' },
  )
  const settings = await loadBookingsSettings(em, scope, { lockMode: LockMode.PESSIMISTIC_WRITE })
  if (!settings) throw new Error('[internal] Bookings settings initialization failed')
  return settings
}

function snapshotOf(settings: BookingSettings, change: BookingsSettingsSaveInput): BookingsSettingsSnapshot {
  return { id: settings.id, updatedAt: settings.updatedAt.toISOString(), change }
}

async function replaySettingsSave(
  ctx: CommandRuntimeContext,
  logEntry: CommandUndoLogEntry,
  undo: boolean,
): Promise<BookingsSettingsSaveResult> {
  const scope = replayScopeSchema.parse(logEntry)
  ensureTenantScope(ctx, scope.tenantId)
  ensureOrganizationScope(ctx, scope.organizationId)
  const expected = bookingsSettingsSnapshotSchema.parse(undo ? logEntry.snapshotAfter : logEntry.snapshotBefore)
  const target = bookingsSettingsSnapshotSchema.parse(undo ? logEntry.snapshotBefore : logEntry.snapshotAfter)
  const em = ctx.transactionalEm
  if (!em) throw new Error('[internal] Bookings settings replay requires a transaction')
  const settings = await loadBookingsSettings(em, scope, { lockMode: LockMode.PESSIMISTIC_WRITE })
  if (!settings || settings.id !== expected.id) throw bookingsError('settings_required')
  const actualVersion = settings.updatedAt.toISOString()
  const current = await readSettingsSection(em, settings, expected.change.section)
  const drifted = settingsSectionFingerprint(current) !== settingsSectionFingerprint(expected.change)
  if (drifted || (undo && actualVersion !== expected.updatedAt)) {
    throw new CrudHttpError(409, buildOptimisticLockConflictBody(actualVersion, expected.updatedAt))
  }
  await enforceCommandOptimisticLockWithGuards(ctx.container, {
    resourceKind: BOOKINGS_SETTINGS_RESOURCE_KIND,
    resourceId: settings.id,
    current: settings.updatedAt,
    request: ctx.request,
  })
  const before = snapshotOf(settings, current)
  await writeSettingsSection(em, settings, target.change, resolveBookingsSettingsRegistries(ctx.container))
  const result: BookingsSettingsSaveResult = {
    settingsId: settings.id,
    updatedAt: settings.updatedAt.toISOString(),
    section: target.change.section,
    created: false,
    before,
    after: snapshotOf(settings, target.change),
  }
  if (getTransactionLifetime(em)) {
    onTransactionLifetimeComplete(em, async (outcome) => {
      if (outcome === 'committed') await emitSettingsUpdated(result, scope)
    })
  } else {
    await emitSettingsUpdated(result, scope)
  }
  return result
}

const saveBookingsSettingsCommand: CommandHandler<BookingsSettingsSaveCommandInput, BookingsSettingsSaveResult> = {
  id: BOOKINGS_SETTINGS_SAVE_COMMAND_ID,
  atomicReplay: true,
  async authorizeReplay({ logEntry, ctx }) {
    const scope = replayScopeSchema.parse(logEntry)
    ensureTenantScope(ctx, scope.tenantId)
    ensureOrganizationScope(ctx, scope.organizationId)
    const rbac = ctx.container.resolve('rbacService') as RbacService
    const allowed =
      !!ctx.auth?.sub && (await rbac.userHasAllFeatures(ctx.auth.sub, [BOOKINGS_MANAGE_SETTINGS_FEATURE], scope))
    if (!allowed) throw forbidden()
  },
  async execute(rawInput, ctx) {
    const input = bookingsSettingsSaveCommandSchema.parse(rawInput)
    ensureTenantScope(ctx, input.tenantId)
    ensureOrganizationScope(ctx, input.organizationId)
    const scope = { tenantId: input.tenantId, organizationId: input.organizationId }
    const registries = resolveBookingsSettingsRegistries(ctx.container)
    const em = (ctx.container.resolve('em') as EntityManager).fork()
    const result = await em.transactional(async (transactionEm): Promise<BookingsSettingsSaveResult> => {
      const stored = await loadBookingsSettings(transactionEm, scope, { lockMode: LockMode.PESSIMISTIC_WRITE })
      const settings = stored ?? (await createSettingsRow(transactionEm, scope, input.change))
      let before: BookingsSettingsSnapshot | null = null
      if (stored) {
        await enforceCommandOptimisticLockWithGuards(ctx.container, {
          resourceKind: BOOKINGS_SETTINGS_RESOURCE_KIND,
          resourceId: stored.id,
          current: stored.updatedAt,
          request: ctx.request,
        })
        before = snapshotOf(stored, await readSettingsSection(transactionEm, stored, input.change.section))
      }
      await writeSettingsSection(transactionEm, settings, input.change, registries)
      return {
        settingsId: settings.id,
        updatedAt: settings.updatedAt.toISOString(),
        section: input.change.section,
        created: stored === null,
        before,
        after: snapshotOf(settings, input.change),
      }
    })
    await emitSettingsUpdated(result, scope)
    return result
  },
  async buildLog({ input, result }) {
    const { translate } = await resolveTranslations()
    return {
      actionLabel: translate('bookings.settings.audit.save', 'Bookings settings'),
      resourceKind: BOOKINGS_SETTINGS_RESOURCE_KIND,
      resourceId: result.settingsId,
      tenantId: input.tenantId,
      organizationId: input.organizationId,
      snapshotBefore: result.before,
      snapshotAfter: result.after,
      ...(result.created ? { replayable: false } : {}),
    }
  },
  async undo({ ctx, logEntry }) {
    await replaySettingsSave(ctx, logEntry, true)
  },
  async redo({ ctx, logEntry }) {
    return replaySettingsSave(ctx, logEntry, false)
  },
}

registerCommand(saveBookingsSettingsCommand)
