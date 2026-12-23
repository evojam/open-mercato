import { OptionalProps } from '@mikro-orm/core'
import { Check, Entity, Index, ManyToOne, PrimaryKey, Property, Unique } from '@mikro-orm/decorators/legacy'
import { ExactDecimalType } from '@open-mercato/shared/lib/db/exactDecimalType'
import type { ConflictMode } from '../lib/engine/conflictPolicy'
import type { BookingStatus } from '../lib/engine/status'
import type { IdempotencyScope } from '../lib/idempotencyScope'

export type { BookingStatus }
export type BookingDurationUnit = 'working_days' | 'minutes'
export type BookingWarningState = 'days_left' | 'overdue'
export type BookingParticipantRole = 'performer' | 'place' | 'supporting_equipment'
export type BookingConflictMode = ConflictMode
export type BookingSourceSeverityLevel = 'warning' | 'blocking'

@Entity({ tableName: 'bookings_subject_categories' })
@Index({
  name: 'bookings_subject_categories_name_unique',
  expression:
    'create unique index "bookings_subject_categories_name_unique" on "bookings_subject_categories" ("tenant_id", "organization_id", lower("name")) where "deleted_at" is null',
})
export class BookingSubjectCategory {
  [OptionalProps]?: 'icon' | 'color' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ type: 'text', nullable: true })
  icon?: string | null

  @Property({ type: 'text', nullable: true })
  color?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'bookings_subjects' })
@Unique({
  name: 'bookings_subjects_provider_record_unique',
  properties: ['tenantId', 'organizationId', 'providerKey', 'providerRecordId'],
  where: 'deleted_at is null',
})
@Index({
  name: 'bookings_subjects_scope_category_idx',
  properties: ['tenantId', 'organizationId', 'categoryId', 'id'],
  where: 'deleted_at is null',
})
export class BookingSubject {
  [OptionalProps]?: 'categoryId' | 'inUse' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'provider_key', type: 'text' })
  providerKey!: string

  @Property({ name: 'provider_record_id', type: 'text' })
  providerRecordId!: string

  @Property({ type: 'text' })
  name!: string

  @ManyToOne(() => BookingSubjectCategory, { fieldName: 'category_id', mapToPk: true, nullable: true })
  categoryId?: string | null

  @Property({ type: 'text' })
  kind!: string

  @Property({ name: 'time_zone', type: 'text' })
  timeZone!: string

  @Property({ name: 'in_use', type: 'boolean', default: true })
  inUse: boolean = true

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'bookings_targets' })
@Index({
  name: 'bookings_targets_scope_idx',
  properties: ['tenantId', 'organizationId'],
  where: 'deleted_at is null',
})
@Index({
  name: 'bookings_targets_customer_idx',
  properties: ['tenantId', 'organizationId', 'customerKind', 'customerId'],
  where: 'deleted_at is null',
})
export class BookingTarget {
  [OptionalProps]?: 'customerKind' | 'customerId' | 'color' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ name: 'customer_kind', type: 'text', nullable: true })
  customerKind?: string | null

  @Property({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId?: string | null

  @Property({ type: 'text', nullable: true })
  color?: string | null

  @Property({ name: 'time_zone', type: 'text' })
  timeZone!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'bookings_bookings' })
@Index({
  name: 'bookings_bookings_window_idx',
  properties: ['tenantId', 'organizationId', 'startsAt', 'endsAt'],
  where: "status in ('planned', 'active') and deleted_at is null",
})
@Index({
  name: 'bookings_bookings_unplaced_idx',
  properties: ['tenantId', 'organizationId', 'expectedStartAt'],
  where: "status in ('planned', 'active') and starts_at is null and deleted_at is null",
})
@Index({
  name: 'bookings_bookings_target_idx',
  properties: ['targetId'],
  where: 'deleted_at is null',
})
@Check({
  name: 'bookings_bookings_window_pair_chk',
  expression: '("starts_at" is null) = ("ends_at" is null)',
})
@Check({
  name: 'bookings_bookings_window_order_chk',
  expression: '"ends_at" > "starts_at"',
})
@Check({
  name: 'bookings_bookings_duration_positive_chk',
  expression: '"duration_value" > 0',
})
@Check({
  name: 'bookings_bookings_duration_half_day_chk',
  expression: '"duration_unit" <> \'working_days\' or ("duration_value" * 2) = floor("duration_value" * 2)',
})
@Check({
  name: 'bookings_bookings_reported_warning_chk',
  expression:
    '("last_reported_days_left" is null and ("last_reported_warning" is null or "last_reported_warning" = \'overdue\')) or ("last_reported_days_left" is not null and "last_reported_warning" is not distinct from \'days_left\')',
})
export class Booking {
  [OptionalProps]?:
    | 'startsAt'
    | 'endsAt'
    | 'status'
    | 'durationUnit'
    | 'lastReportedWarning'
    | 'lastReportedDaysLeft'
    | 'note'
    | 'createdAt'
    | 'updatedAt'
    | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => BookingTarget, { fieldName: 'target_id', mapToPk: true })
  targetId!: string

  @Property({ name: 'starts_at', type: Date, nullable: true })
  startsAt?: Date | null

  @Property({ name: 'ends_at', type: Date, nullable: true })
  endsAt?: Date | null

  @Property({ type: 'text', default: 'planned' })
  status: BookingStatus = 'planned'

  @Property({ name: 'duration_value', type: ExactDecimalType, columnType: 'numeric(7,1)' })
  durationValue!: string

  @Property({ name: 'duration_unit', type: 'text', default: 'working_days' })
  durationUnit: BookingDurationUnit = 'working_days'

  @Property({ name: 'expected_start_at', type: Date })
  expectedStartAt!: Date

  @Property({ name: 'last_reported_warning', type: 'text', nullable: true })
  lastReportedWarning?: BookingWarningState | null

  @Property({ name: 'last_reported_days_left', type: 'integer', nullable: true })
  lastReportedDaysLeft?: number | null

  @Property({ type: 'text', nullable: true })
  note?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'bookings_participants' })
@Unique({
  name: 'bookings_participants_subject_booking_unique',
  properties: ['subjectId', 'bookingId'],
  where: 'deleted_at is null',
})
@Index({ name: 'bookings_participants_booking_idx', properties: ['bookingId'] })
export class BookingParticipant {
  [OptionalProps]?: 'role' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => Booking, { fieldName: 'booking_id', mapToPk: true })
  bookingId!: string

  @ManyToOne(() => BookingSubject, { fieldName: 'subject_id', mapToPk: true })
  subjectId!: string

  @Property({ type: 'text', default: 'performer' })
  role: BookingParticipantRole = 'performer'

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'bookings_settings' })
@Unique({ name: 'bookings_settings_scope_unique', properties: ['tenantId', 'organizationId'] })
@Check({
  name: 'bookings_settings_warning_threshold_chk',
  expression: '"warning_threshold_days" between 0 and 250',
})
@Check({
  name: 'bookings_settings_working_day_chk',
  expression:
    'not ("free_monday" and "free_tuesday" and "free_wednesday" and "free_thursday" and "free_friday" and "free_saturday" and "free_sunday")',
})
export class BookingSettings {
  [OptionalProps]?:
    | 'freeMonday'
    | 'freeTuesday'
    | 'freeWednesday'
    | 'freeThursday'
    | 'freeFriday'
    | 'freeSaturday'
    | 'freeSunday'
    | 'warningThresholdDays'
    | 'defaultConflictMode'
    | 'createdAt'
    | 'updatedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'free_monday', type: 'boolean', default: false })
  freeMonday: boolean = false

  @Property({ name: 'free_tuesday', type: 'boolean', default: false })
  freeTuesday: boolean = false

  @Property({ name: 'free_wednesday', type: 'boolean', default: false })
  freeWednesday: boolean = false

  @Property({ name: 'free_thursday', type: 'boolean', default: false })
  freeThursday: boolean = false

  @Property({ name: 'free_friday', type: 'boolean', default: false })
  freeFriday: boolean = false

  @Property({ name: 'free_saturday', type: 'boolean', default: true })
  freeSaturday: boolean = true

  @Property({ name: 'free_sunday', type: 'boolean', default: true })
  freeSunday: boolean = true

  @Property({ name: 'warning_threshold_days', type: 'integer', default: 5 })
  warningThresholdDays: number = 5

  @Property({ name: 'time_zone', type: 'text' })
  timeZone!: string

  @Property({ name: 'default_conflict_mode', type: 'text', default: 'advisory' })
  defaultConflictMode: BookingConflictMode = 'advisory'

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date() })
  updatedAt: Date = new Date()
}

@Entity({ tableName: 'bookings_holidays' })
@Unique({
  name: 'bookings_holidays_scope_date_unique',
  properties: ['tenantId', 'organizationId', 'holidayDate'],
})
export class BookingHoliday {
  [OptionalProps]?: 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'holiday_date', type: 'date' })
  holidayDate!: string

  @Property({ type: 'text' })
  label!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'bookings_conflict_policy_exceptions' })
@Unique({
  name: 'bookings_conflict_policy_exceptions_scope_category_unique',
  properties: ['tenantId', 'organizationId', 'categoryId'],
})
export class BookingConflictPolicyException {
  [OptionalProps]?: 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => BookingSubjectCategory, { fieldName: 'category_id', mapToPk: true })
  categoryId!: string

  @Property({ type: 'text' })
  mode!: BookingConflictMode

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'bookings_source_severities' })
@Unique({
  name: 'bookings_source_severities_scope_source_unique',
  properties: ['tenantId', 'organizationId', 'sourceId'],
})
export class BookingSourceSeverity {
  [OptionalProps]?: 'inUse' | 'severity' | 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'source_id', type: 'text' })
  sourceId!: string

  @Property({ name: 'in_use', type: 'boolean', default: true })
  inUse: boolean = true

  @Property({ type: 'text', nullable: true })
  severity?: BookingSourceSeverityLevel | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'bookings_provider_settings' })
@Unique({
  name: 'bookings_provider_settings_scope_provider_unique',
  properties: ['tenantId', 'organizationId', 'providerKey'],
})
export class BookingProviderSetting {
  [OptionalProps]?: 'inUse' | 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'provider_key', type: 'text' })
  providerKey!: string

  @Property({ name: 'in_use', type: 'boolean', default: true })
  inUse: boolean = true

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'bookings_scan_state' })
@Unique({
  name: 'bookings_scan_state_scope_zone_unique',
  properties: ['tenantId', 'organizationId', 'timeZone'],
})
export class BookingScanState {
  [OptionalProps]?: 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'time_zone', type: 'text' })
  timeZone!: string

  @Property({ name: 'last_processed_date', type: 'date' })
  lastProcessedDate!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'bookings_reported_conflicts' })
@Index({
  name: 'bookings_reported_conflicts_pair_unique',
  expression:
    'create unique index "bookings_reported_conflicts_pair_unique" on "bookings_reported_conflicts" ("participant_id", "other_booking_id", "other_rule_id", "other_window_starts_at") nulls not distinct',
})
@Index({
  name: 'bookings_reported_conflicts_scope_idx',
  properties: ['tenantId', 'organizationId'],
})
@Check({
  name: 'bookings_reported_conflicts_other_side_chk',
  expression:
    '("other_booking_id" is not null and "other_rule_id" is null and "other_window_starts_at" is null) or ("other_booking_id" is null and "other_rule_id" is not null and "other_window_starts_at" is not null)',
})
export class BookingReportedConflict {
  [OptionalProps]?: 'otherBookingId' | 'otherRuleId' | 'otherWindowStartsAt' | 'reportedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => BookingParticipant, { fieldName: 'participant_id', mapToPk: true, deleteRule: 'cascade' })
  participantId!: string

  @Property({ name: 'other_booking_id', type: 'uuid', nullable: true })
  otherBookingId?: string | null

  @Property({ name: 'other_rule_id', type: 'uuid', nullable: true })
  otherRuleId?: string | null

  @Property({ name: 'other_window_starts_at', type: Date, nullable: true })
  otherWindowStartsAt?: Date | null

  @Property({ name: 'reported_at', type: Date, onCreate: () => new Date() })
  reportedAt: Date = new Date()
}

@Entity({ tableName: 'bookings_idempotency_keys' })
@Unique({
  name: 'bookings_idempotency_keys_scope_key_unique',
  properties: ['tenantId', 'organizationId', 'scope', 'idempotencyKey'],
})
@Check({
  name: 'bookings_idempotency_keys_scope_chk',
  expression: '"scope" like \'user:_%\' or "scope" like \'page:_%\'',
})
@Index({
  name: 'bookings_idempotency_keys_created_idx',
  properties: ['tenantId', 'organizationId', 'createdAt'],
})
export class BookingIdempotencyKey {
  [OptionalProps]?: 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  scope!: IdempotencyScope

  @Property({ name: 'idempotency_key', type: 'text' })
  idempotencyKey!: string

  @Property({ name: 'request_hash', type: 'text' })
  requestHash!: string

  @Property({ name: 'booking_id', type: 'uuid' })
  bookingId!: string

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}
