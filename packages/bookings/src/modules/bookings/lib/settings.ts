import type { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { findOneWithDecryption, findWithDecryption } from '@open-mercato/shared/lib/encryption/find'
import {
  BookingConflictPolicyException,
  BookingHoliday,
  BookingProviderSetting,
  BookingSettings,
  BookingSourceSeverity,
} from '../data/entities'
import type {
  BookingsSettingsSaveInput,
  BookingsSettingsSection,
  BookingsSettingsView,
} from '../data/validators'
import {
  canSwitchOffBookingsOccupancySource,
  isBuiltInBookingsOccupancySource,
  type BookingsOccupancySource,
  type BookingsOccupancySourceSeverity,
} from './availability/sources'
import type { ConflictMode } from './engine/conflictPolicy'
import { compareText } from './engine/order'
import { bookingsError } from './errors'
import type { BookingsSubjectProvider } from './providers'
import type { IsoWeekday } from './time/types'

export const BOOKINGS_SETTINGS_RESOURCE_KIND = 'bookings.settings'

export type BookingsScope = { tenantId: string; organizationId: string }

export type BookingsSettingsRegistries = {
  sources: ReadonlyArray<BookingsOccupancySource>
  providers: ReadonlyArray<BookingsSubjectProvider>
}

type WeekdayColumn =
  | 'freeMonday'
  | 'freeTuesday'
  | 'freeWednesday'
  | 'freeThursday'
  | 'freeFriday'
  | 'freeSaturday'
  | 'freeSunday'

const WEEKDAY_COLUMNS: ReadonlyArray<readonly [IsoWeekday, WeekdayColumn]> = [
  [1, 'freeMonday'],
  [2, 'freeTuesday'],
  [3, 'freeWednesday'],
  [4, 'freeThursday'],
  [5, 'freeFriday'],
  [6, 'freeSaturday'],
  [7, 'freeSunday'],
]

export const DEFAULT_FREE_WEEKDAYS: ReadonlyArray<IsoWeekday> = [6, 7]
export const DEFAULT_WARNING_THRESHOLD_DAYS = 5
export const DEFAULT_CONFLICT_MODE: ConflictMode = 'advisory'

export type HolidayState = { date: string; label: string }
export type PolicyExceptionState = { categoryId: string; mode: ConflictMode }
export type SourceSettingState = {
  sourceId: string
  inUse: boolean
  severity: BookingsOccupancySourceSeverity | null
}
export type ProviderSettingState = { providerKey: string; inUse: boolean }

export type BookingsSettingsLists = {
  holidays: HolidayState[]
  exceptions: PolicyExceptionState[]
  sources: SourceSettingState[]
  providers: ProviderSettingState[]
}

const EMPTY_LISTS: BookingsSettingsLists = { holidays: [], exceptions: [], sources: [], providers: [] }

export function freeWeekdaysOf(settings: Pick<BookingSettings, WeekdayColumn>): IsoWeekday[] {
  return WEEKDAY_COLUMNS.filter(([, column]) => settings[column]).map(([weekday]) => weekday)
}

export function setFreeWeekdays(settings: BookingSettings, freeWeekdays: ReadonlyArray<IsoWeekday>): void {
  const free = new Set<IsoWeekday>(freeWeekdays)
  for (const [weekday, column] of WEEKDAY_COLUMNS) settings[column] = free.has(weekday)
}

export async function loadBookingsSettings(
  em: EntityManager,
  scope: BookingsScope,
  options: { lockMode?: LockMode } = {},
): Promise<BookingSettings | null> {
  return findOneWithDecryption(
    em,
    BookingSettings,
    { tenantId: scope.tenantId, organizationId: scope.organizationId },
    options,
    scope,
  )
}

export async function requireBookingsSettings(
  em: EntityManager,
  scope: BookingsScope,
  options: { lockMode?: LockMode } = {},
): Promise<BookingSettings> {
  const settings = await loadBookingsSettings(em, scope, options)
  if (!settings) throw bookingsError('settings_required')
  return settings
}

export async function loadHolidays(em: EntityManager, scope: BookingsScope): Promise<HolidayState[]> {
  const rows = await findWithDecryption(
    em,
    BookingHoliday,
    { tenantId: scope.tenantId, organizationId: scope.organizationId },
    { orderBy: { holidayDate: 'asc' } },
    scope,
  )
  return rows.map((row) => ({ date: row.holidayDate, label: row.label }))
}

export async function loadPolicyExceptions(em: EntityManager, scope: BookingsScope): Promise<PolicyExceptionState[]> {
  const rows = await findWithDecryption(
    em,
    BookingConflictPolicyException,
    { tenantId: scope.tenantId, organizationId: scope.organizationId },
    {},
    scope,
  )
  return rows
    .map((row) => ({ categoryId: row.categoryId, mode: row.mode }))
    .sort((first, second) => compareText(first.categoryId, second.categoryId))
}

export async function loadSourceSettings(em: EntityManager, scope: BookingsScope): Promise<SourceSettingState[]> {
  const rows = await findWithDecryption(
    em,
    BookingSourceSeverity,
    { tenantId: scope.tenantId, organizationId: scope.organizationId },
    {},
    scope,
  )
  return rows
    .map((row) => ({ sourceId: row.sourceId, inUse: row.inUse, severity: row.severity ?? null }))
    .sort((first, second) => compareText(first.sourceId, second.sourceId))
}

export async function loadProviderSettings(em: EntityManager, scope: BookingsScope): Promise<ProviderSettingState[]> {
  const rows = await findWithDecryption(
    em,
    BookingProviderSetting,
    { tenantId: scope.tenantId, organizationId: scope.organizationId },
    {},
    scope,
  )
  return rows
    .map((row) => ({ providerKey: row.providerKey, inUse: row.inUse }))
    .sort((first, second) => compareText(first.providerKey, second.providerKey))
}

export async function readSettingsSection(
  em: EntityManager,
  settings: BookingSettings,
  section: BookingsSettingsSection,
): Promise<BookingsSettingsSaveInput> {
  const scope = { tenantId: settings.tenantId, organizationId: settings.organizationId }
  if (section === 'zone') return { section, timeZone: settings.timeZone }
  if (section === 'threshold') return { section, warningThresholdDays: settings.warningThresholdDays }
  if (section === 'calendar') {
    return { section, freeWeekdays: freeWeekdaysOf(settings), holidays: await loadHolidays(em, scope) }
  }
  return {
    section,
    defaultConflictMode: settings.defaultConflictMode,
    exceptions: await loadPolicyExceptions(em, scope),
    sources: await loadSourceSettings(em, scope),
    providers: await loadProviderSettings(em, scope),
  }
}

export function settingsSectionFingerprint(change: BookingsSettingsSaveInput): string {
  if (change.section === 'zone') return JSON.stringify([change.section, change.timeZone])
  if (change.section === 'threshold') return JSON.stringify([change.section, change.warningThresholdDays])
  if (change.section === 'calendar') {
    return JSON.stringify([
      change.section,
      change.freeWeekdays,
      change.holidays.map((holiday) => [holiday.date, holiday.label]),
    ])
  }
  return JSON.stringify([
    change.section,
    change.defaultConflictMode,
    change.exceptions.map((exception) => [exception.categoryId, exception.mode]),
    change.sources.map((source) => [source.sourceId, source.inUse, source.severity ?? null]),
    change.providers.map((provider) => [provider.providerKey, provider.inUse]),
  ])
}

export function composeBookingsSettingsView(input: {
  settings: BookingSettings | null
  lists: BookingsSettingsLists
  registries: BookingsSettingsRegistries
}): BookingsSettingsView {
  const { settings, lists, registries } = input
  const sourceRows = new Map(lists.sources.map((row) => [row.sourceId, row]))
  const providerRows = new Map(lists.providers.map((row) => [row.providerKey, row]))
  return {
    exists: settings !== null,
    id: settings?.id ?? null,
    updatedAt: settings?.updatedAt.toISOString() ?? null,
    timeZone: settings?.timeZone ?? null,
    freeWeekdays: settings ? freeWeekdaysOf(settings) : [...DEFAULT_FREE_WEEKDAYS],
    warningThresholdDays: settings?.warningThresholdDays ?? DEFAULT_WARNING_THRESHOLD_DAYS,
    defaultConflictMode: settings?.defaultConflictMode ?? DEFAULT_CONFLICT_MODE,
    holidays: lists.holidays,
    conflictPolicyExceptions: lists.exceptions,
    sources: registries.sources.map((source) => {
      const row = sourceRows.get(source.id)
      const builtIn = isBuiltInBookingsOccupancySource(source.id)
      const canSwitchOff = canSwitchOffBookingsOccupancySource(source.id)
      return {
        sourceId: source.id,
        kind: source.kind,
        builtIn,
        canSwitchOff,
        inUse: canSwitchOff ? row?.inUse ?? true : true,
        severity: builtIn ? null : row?.severity ?? source.severity,
        defaultSeverity: builtIn ? null : source.severity,
      }
    }),
    providers: registries.providers.map((provider) => ({
      providerKey: provider.key,
      inUse: providerRows.get(provider.key)?.inUse ?? true,
    })),
  }
}

export async function loadBookingsSettingsView(
  em: EntityManager,
  scope: BookingsScope,
  registries: BookingsSettingsRegistries,
): Promise<BookingsSettingsView> {
  const settings = await loadBookingsSettings(em, scope)
  if (!settings) return composeBookingsSettingsView({ settings, lists: EMPTY_LISTS, registries })
  const lists = {
    holidays: await loadHolidays(em, scope),
    exceptions: await loadPolicyExceptions(em, scope),
    sources: await loadSourceSettings(em, scope),
    providers: await loadProviderSettings(em, scope),
  }
  return composeBookingsSettingsView({ settings, lists, registries })
}
