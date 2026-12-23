import { Migration } from '@mikro-orm/migrations';

export class Migration20261223161428_bookings extends Migration {

  override name = 'Migration20261223161428';

  override up(): void | Promise<void> {
    this.addSql(`create table "bookings_holidays" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "holiday_date" date not null, "label" text not null, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_holidays" add constraint "bookings_holidays_scope_date_unique" unique ("tenant_id", "organization_id", "holiday_date");`);

    this.addSql(`create table "bookings_idempotency_keys" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "scope" text not null, "idempotency_key" text not null, "request_hash" text not null, "booking_id" uuid not null, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`create index "bookings_idempotency_keys_created_idx" on "bookings_idempotency_keys" ("tenant_id", "organization_id", "created_at");`);
    this.addSql(`alter table "bookings_idempotency_keys" add constraint "bookings_idempotency_keys_scope_key_unique" unique ("tenant_id", "organization_id", "scope", "idempotency_key");`);
    this.addSql(`alter table "bookings_idempotency_keys" add constraint "bookings_idempotency_keys_scope_chk" check ("scope" like 'user:_%' or "scope" like 'page:_%');`);

    this.addSql(`create table "bookings_provider_settings" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "provider_key" text not null, "in_use" boolean not null default true, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_provider_settings" add constraint "bookings_provider_settings_scope_provider_unique" unique ("tenant_id", "organization_id", "provider_key");`);

    this.addSql(`create table "bookings_scan_state" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "time_zone" text not null, "last_processed_date" date not null, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_scan_state" add constraint "bookings_scan_state_scope_zone_unique" unique ("tenant_id", "organization_id", "time_zone");`);

    this.addSql(`create table "bookings_settings" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "free_monday" boolean not null default false, "free_tuesday" boolean not null default false, "free_wednesday" boolean not null default false, "free_thursday" boolean not null default false, "free_friday" boolean not null default false, "free_saturday" boolean not null default true, "free_sunday" boolean not null default true, "warning_threshold_days" int not null default 5, "time_zone" text not null, "default_conflict_mode" text not null default 'advisory', "created_at" timestamptz not null, "updated_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_settings" add constraint "bookings_settings_scope_unique" unique ("tenant_id", "organization_id");`);
    this.addSql(`alter table "bookings_settings" add constraint "bookings_settings_working_day_chk" check (not ("free_monday" and "free_tuesday" and "free_wednesday" and "free_thursday" and "free_friday" and "free_saturday" and "free_sunday"));`);
    this.addSql(`alter table "bookings_settings" add constraint "bookings_settings_warning_threshold_chk" check ("warning_threshold_days" between 0 and 250);`);

    this.addSql(`create table "bookings_source_severities" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "source_id" text not null, "in_use" boolean not null default true, "severity" text null, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_source_severities" add constraint "bookings_source_severities_scope_source_unique" unique ("tenant_id", "organization_id", "source_id");`);

    this.addSql(`create table "bookings_subject_categories" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "name" text not null, "icon" text null, "color" text null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create unique index "bookings_subject_categories_name_unique" on "bookings_subject_categories" ("tenant_id", "organization_id", lower("name")) where "deleted_at" is null;`);

    this.addSql(`create table "bookings_subjects" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "provider_key" text not null, "provider_record_id" text not null, "name" text not null, "category_id" uuid null, "kind" text not null, "time_zone" text not null, "in_use" boolean not null default true, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create index "bookings_subjects_scope_category_idx" on "bookings_subjects" ("tenant_id", "organization_id", "category_id", "id") where deleted_at is null;`);
    this.addSql(`create unique index "bookings_subjects_provider_record_unique" on "bookings_subjects" ("tenant_id", "organization_id", "provider_key", "provider_record_id") where deleted_at is null;`);

    this.addSql(`create table "bookings_conflict_policy_exceptions" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "category_id" uuid not null, "mode" text not null, "created_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`alter table "bookings_conflict_policy_exceptions" add constraint "bookings_conflict_policy_exceptions_scope_category_unique" unique ("tenant_id", "organization_id", "category_id");`);

    this.addSql(`create table "bookings_targets" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "name" text not null, "customer_kind" text null, "customer_id" uuid null, "color" text null, "time_zone" text not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create index "bookings_targets_customer_idx" on "bookings_targets" ("tenant_id", "organization_id", "customer_kind", "customer_id") where deleted_at is null;`);
    this.addSql(`create index "bookings_targets_scope_idx" on "bookings_targets" ("tenant_id", "organization_id") where deleted_at is null;`);

    this.addSql(`create table "bookings_bookings" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "target_id" uuid not null, "starts_at" timestamptz null, "ends_at" timestamptz null, "status" text not null default 'planned', "duration_value" numeric(7,1) not null, "duration_unit" text not null default 'working_days', "expected_start_at" timestamptz not null, "last_reported_warning" text null, "last_reported_days_left" int null, "note" text null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create index "bookings_bookings_target_idx" on "bookings_bookings" ("target_id") where deleted_at is null;`);
    this.addSql(`create index "bookings_bookings_unplaced_idx" on "bookings_bookings" ("tenant_id", "organization_id", "expected_start_at") where status in ('planned', 'active') and starts_at is null and deleted_at is null;`);
    this.addSql(`create index "bookings_bookings_window_idx" on "bookings_bookings" ("tenant_id", "organization_id", "starts_at", "ends_at") where status in ('planned', 'active') and deleted_at is null;`);
    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_reported_warning_chk" check (("last_reported_days_left" is null and ("last_reported_warning" is null or "last_reported_warning" = 'overdue')) or ("last_reported_days_left" is not null and "last_reported_warning" is not distinct from 'days_left'));`);
    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_duration_half_day_chk" check ("duration_unit" <> 'working_days' or ("duration_value" * 2) = floor("duration_value" * 2));`);
    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_duration_positive_chk" check ("duration_value" > 0);`);
    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_window_order_chk" check ("ends_at" > "starts_at");`);
    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_window_pair_chk" check (("starts_at" is null) = ("ends_at" is null));`);

    this.addSql(`create table "bookings_participants" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "booking_id" uuid not null, "subject_id" uuid not null, "role" text not null default 'performer', "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, primary key ("id"));`);
    this.addSql(`create index "bookings_participants_booking_idx" on "bookings_participants" ("booking_id");`);
    this.addSql(`create unique index "bookings_participants_subject_booking_unique" on "bookings_participants" ("subject_id", "booking_id") where deleted_at is null;`);

    this.addSql(`create table "bookings_reported_conflicts" ("id" uuid not null default gen_random_uuid(), "tenant_id" uuid not null, "organization_id" uuid not null, "participant_id" uuid not null, "other_booking_id" uuid null, "other_rule_id" uuid null, "other_window_starts_at" timestamptz null, "reported_at" timestamptz not null, primary key ("id"));`);
    this.addSql(`create index "bookings_reported_conflicts_scope_idx" on "bookings_reported_conflicts" ("tenant_id", "organization_id");`);
    this.addSql(`create unique index "bookings_reported_conflicts_pair_unique" on "bookings_reported_conflicts" ("participant_id", "other_booking_id", "other_rule_id", "other_window_starts_at") nulls not distinct;`);
    this.addSql(`alter table "bookings_reported_conflicts" add constraint "bookings_reported_conflicts_other_side_chk" check (("other_booking_id" is not null and "other_rule_id" is null and "other_window_starts_at" is null) or ("other_booking_id" is null and "other_rule_id" is not null and "other_window_starts_at" is not null));`);

    this.addSql(`alter table "bookings_subjects" add constraint "bookings_subjects_category_id_foreign" foreign key ("category_id") references "bookings_subject_categories" ("id") on delete set null;`);

    this.addSql(`alter table "bookings_conflict_policy_exceptions" add constraint "bookings_conflict_policy_exceptions_category_id_foreign" foreign key ("category_id") references "bookings_subject_categories" ("id");`);

    this.addSql(`alter table "bookings_bookings" add constraint "bookings_bookings_target_id_foreign" foreign key ("target_id") references "bookings_targets" ("id");`);

    this.addSql(`alter table "bookings_participants" add constraint "bookings_participants_booking_id_foreign" foreign key ("booking_id") references "bookings_bookings" ("id");`);
    this.addSql(`alter table "bookings_participants" add constraint "bookings_participants_subject_id_foreign" foreign key ("subject_id") references "bookings_subjects" ("id");`);

    this.addSql(`alter table "bookings_reported_conflicts" add constraint "bookings_reported_conflicts_participant_id_foreign" foreign key ("participant_id") references "bookings_participants" ("id") on delete cascade;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "bookings_reported_conflicts" cascade;`);
    this.addSql(`drop table if exists "bookings_participants" cascade;`);
    this.addSql(`drop table if exists "bookings_bookings" cascade;`);
    this.addSql(`drop table if exists "bookings_targets" cascade;`);
    this.addSql(`drop table if exists "bookings_conflict_policy_exceptions" cascade;`);
    this.addSql(`drop table if exists "bookings_subjects" cascade;`);
    this.addSql(`drop table if exists "bookings_subject_categories" cascade;`);
    this.addSql(`drop table if exists "bookings_source_severities" cascade;`);
    this.addSql(`drop table if exists "bookings_settings" cascade;`);
    this.addSql(`drop table if exists "bookings_scan_state" cascade;`);
    this.addSql(`drop table if exists "bookings_provider_settings" cascade;`);
    this.addSql(`drop table if exists "bookings_idempotency_keys" cascade;`);
    this.addSql(`drop table if exists "bookings_holidays" cascade;`);
  }

}
