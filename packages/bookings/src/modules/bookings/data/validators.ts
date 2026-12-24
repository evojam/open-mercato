import { z } from 'zod'
import { OCCUPANCY_SOURCE_SEVERITIES, UNAVAILABILITY_SOURCE_ID } from '../lib/availability/sources'
import { CONFLICT_MODES } from '../lib/engine/conflictPolicy'
import { compareText } from '../lib/engine/order'
import { canonicalTimeZoneName, isBareDate } from '../lib/time/zoneAdapter'

export const SETTINGS_SECTIONS = ['zone', 'calendar', 'threshold', 'conflictPolicy'] as const
export type BookingsSettingsSection = (typeof SETTINGS_SECTIONS)[number]

export const MAX_HOLIDAYS = 1000
export const MAX_HOLIDAY_LABEL_LENGTH = 120
export const MAX_POLICY_EXCEPTIONS = 200
export const MAX_SOURCE_SETTINGS = 100
export const MAX_PROVIDER_SETTINGS = 100
export const MIN_WARNING_THRESHOLD_DAYS = 0
export const MAX_WARNING_THRESHOLD_DAYS = 250
const MAX_KEY_LENGTH = 200
const MAX_ZONE_NAME_LENGTH = 100
const WEEKDAY_COUNT = 7

function translated(key: string, fallback: string) {
  return { message: fallback, params: { i18nKey: `bookings.validation.${key}`, i18nFallback: fallback } }
}

function hasNoDuplicates(values: ReadonlyArray<string | number>): boolean {
  return new Set(values).size === values.length
}

const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_ZONE_NAME_LENGTH)
  .transform((value, context) => {
    const canonical = canonicalTimeZoneName(value)
    if (canonical !== null) return canonical
    context.addIssue({
      code: 'custom',
      ...translated('time_zone_invalid', 'Choose a time zone from the standard list, for example Europe/Warsaw.'),
    })
    return z.NEVER
  })

const isoWeekdaySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
])

const freeWeekdaysSchema = z
  .array(isoWeekdaySchema)
  .max(WEEKDAY_COUNT)
  .refine(hasNoDuplicates, translated('weekday_duplicate', 'A weekday can be listed only once.'))
  .refine(
    (weekdays) => new Set(weekdays).size < WEEKDAY_COUNT,
    translated('working_day_required', 'At least one weekday must stay a working day.'),
  )
  .transform((weekdays) => [...weekdays].sort((first, second) => first - second))

const holidaySchema = z.object({
  date: z.string().refine(isBareDate, translated('holiday_date_invalid', 'Enter the holiday date as YYYY-MM-DD.')),
  label: z.string().trim().min(1).max(MAX_HOLIDAY_LABEL_LENGTH),
})

const holidaysSchema = z
  .array(holidaySchema)
  .refine(
    (holidays) => holidays.length <= MAX_HOLIDAYS,
    translated('holidays_too_many', 'A calendar holds at most 1000 holidays.'),
  )
  .refine(
    (holidays) => hasNoDuplicates(holidays.map((holiday) => holiday.date)),
    translated('holiday_duplicate', 'A date can be a holiday only once.'),
  )
  .transform((holidays) => [...holidays].sort((first, second) => compareText(first.date, second.date)))

const conflictModeSchema = z.enum(CONFLICT_MODES)

const policyExceptionSchema = z.object({
  categoryId: z.uuid(),
  mode: conflictModeSchema,
})

const policyExceptionsSchema = z
  .array(policyExceptionSchema)
  .refine(
    (exceptions) => exceptions.length <= MAX_POLICY_EXCEPTIONS,
    translated('exceptions_too_many', 'At most 200 categories can have their own conflict mode.'),
  )
  .refine(
    (exceptions) => hasNoDuplicates(exceptions.map((exception) => exception.categoryId)),
    translated('exception_duplicate', 'A category can have only one conflict mode.'),
  )
  .transform((exceptions) =>
    [...exceptions].sort((first, second) => compareText(first.categoryId, second.categoryId)),
  )

const sourceSettingSchema = z
  .object({
    sourceId: z.string().trim().min(1).max(MAX_KEY_LENGTH),
    inUse: z.boolean(),
    severity: z.enum(OCCUPANCY_SOURCE_SEVERITIES).nullish().transform((severity) => severity ?? null),
  })
  .superRefine((setting, context) => {
    if (setting.sourceId !== UNAVAILABILITY_SOURCE_ID || setting.inUse) return
    context.addIssue({
      code: 'custom',
      path: ['inUse'],
      ...translated('source_always_in_use', 'Leave, cleaning and breaks are always checked and cannot be switched off.'),
    })
  })

const sourceSettingsSchema = z
  .array(sourceSettingSchema)
  .refine(
    (settings) => settings.length <= MAX_SOURCE_SETTINGS,
    translated('sources_too_many', 'At most 100 occupancy sources can be configured.'),
  )
  .refine(
    (settings) => hasNoDuplicates(settings.map((setting) => setting.sourceId)),
    translated('source_duplicate', 'An occupancy source can be listed only once.'),
  )
  .transform((settings) => [...settings].sort((first, second) => compareText(first.sourceId, second.sourceId)))

const providerSettingSchema = z.object({
  providerKey: z.string().trim().min(1).max(MAX_KEY_LENGTH),
  inUse: z.boolean(),
})

const providerSettingsSchema = z
  .array(providerSettingSchema)
  .refine(
    (settings) => settings.length <= MAX_PROVIDER_SETTINGS,
    translated('providers_too_many', 'At most 100 subject providers can be configured.'),
  )
  .refine(
    (settings) => hasNoDuplicates(settings.map((setting) => setting.providerKey)),
    translated('provider_duplicate', 'A subject provider can be listed only once.'),
  )
  .transform((settings) =>
    [...settings].sort((first, second) => compareText(first.providerKey, second.providerKey)),
  )

const warningThresholdSchema = z
  .number()
  .refine(
    (days) => Number.isInteger(days) && days >= MIN_WARNING_THRESHOLD_DAYS && days <= MAX_WARNING_THRESHOLD_DAYS,
    translated('threshold_range', 'Enter a whole number of working days from 0 to 250.'),
  )

export const bookingsSettingsZoneSectionSchema = z.object({
  section: z.literal('zone'),
  timeZone: timeZoneSchema,
})

export const bookingsSettingsCalendarSectionSchema = z.object({
  section: z.literal('calendar'),
  freeWeekdays: freeWeekdaysSchema,
  holidays: holidaysSchema,
})

export const bookingsSettingsThresholdSectionSchema = z.object({
  section: z.literal('threshold'),
  warningThresholdDays: warningThresholdSchema,
})

export const bookingsSettingsConflictPolicySectionSchema = z.object({
  section: z.literal('conflictPolicy'),
  defaultConflictMode: conflictModeSchema,
  exceptions: policyExceptionsSchema,
  sources: sourceSettingsSchema,
  providers: providerSettingsSchema,
})

export const bookingsSettingsSaveSchema = z.discriminatedUnion('section', [
  bookingsSettingsZoneSectionSchema,
  bookingsSettingsCalendarSectionSchema,
  bookingsSettingsThresholdSectionSchema,
  bookingsSettingsConflictPolicySectionSchema,
])

export type BookingsSettingsSaveInput = z.infer<typeof bookingsSettingsSaveSchema>

export const bookingsSettingsSaveCommandSchema = z.object({
  tenantId: z.uuid(),
  organizationId: z.uuid(),
  change: bookingsSettingsSaveSchema,
})

export type BookingsSettingsSaveCommandInput = z.infer<typeof bookingsSettingsSaveCommandSchema>

export const bookingsSettingsSnapshotSchema = z.object({
  id: z.uuid(),
  updatedAt: z.string(),
  change: bookingsSettingsSaveSchema,
})

export type BookingsSettingsSnapshot = z.infer<typeof bookingsSettingsSnapshotSchema>

export const bookingsSettingsResponseSchema = z.object({
  exists: z.boolean(),
  id: z.uuid().nullable(),
  updatedAt: z.string().nullable(),
  timeZone: z.string().nullable(),
  freeWeekdays: z.array(isoWeekdaySchema),
  warningThresholdDays: z.number().int(),
  defaultConflictMode: conflictModeSchema,
  holidays: z.array(z.object({ date: z.string(), label: z.string() })),
  conflictPolicyExceptions: z.array(policyExceptionSchema),
  sources: z.array(
    z.object({
      sourceId: z.string(),
      kind: z.string(),
      builtIn: z.boolean(),
      canSwitchOff: z.boolean(),
      inUse: z.boolean(),
      severity: z.enum(OCCUPANCY_SOURCE_SEVERITIES).nullable(),
      defaultSeverity: z.enum(OCCUPANCY_SOURCE_SEVERITIES).nullable(),
    }),
  ),
  providers: z.array(z.object({ providerKey: z.string(), inUse: z.boolean() })),
})

export type BookingsSettingsView = z.infer<typeof bookingsSettingsResponseSchema>
