import type { DataExitModuleDeclaration } from '@open-mercato/shared/modules/data-exit'

export const dataExit: DataExitModuleDeclaration = {
  gdprReturn: {
    entities: {
      'bookings:booking': {
        allowFields: [
          'id',
          'organization_id',
          'target_id',
          'starts_at',
          'ends_at',
          'status',
          'duration_value',
          'duration_unit',
          'expected_start_at',
          'note',
          'created_at',
          'updated_at',
          'deleted_at',
        ],
      },
      'bookings:booking_participant': {
        allowFields: ['id', 'organization_id', 'booking_id', 'subject_id', 'role', 'created_at', 'updated_at', 'deleted_at'],
      },
      'bookings:booking_target': {
        allowFields: [
          'id',
          'organization_id',
          'name',
          'customer_kind',
          'customer_id',
          'color',
          'time_zone',
          'created_at',
          'updated_at',
          'deleted_at',
        ],
      },
      'bookings:booking_subject': {
        allowFields: [
          'id',
          'organization_id',
          'provider_key',
          'provider_record_id',
          'name',
          'category_id',
          'kind',
          'time_zone',
          'in_use',
          'created_at',
          'updated_at',
          'deleted_at',
        ],
      },
      'bookings:booking_subject_category': {
        allowFields: ['id', 'organization_id', 'name', 'icon', 'color', 'created_at', 'updated_at', 'deleted_at'],
      },
      'bookings:booking_settings': {
        allowFields: [
          'id',
          'organization_id',
          'free_monday',
          'free_tuesday',
          'free_wednesday',
          'free_thursday',
          'free_friday',
          'free_saturday',
          'free_sunday',
          'warning_threshold_days',
          'time_zone',
          'default_conflict_mode',
          'created_at',
          'updated_at',
        ],
      },
      'bookings:booking_holiday': {
        allowFields: ['id', 'organization_id', 'holiday_date', 'label', 'created_at'],
      },
      'bookings:booking_conflict_policy_exception': {
        allowFields: ['id', 'organization_id', 'category_id', 'mode', 'created_at'],
      },
      'bookings:booking_source_severity': {
        allowFields: ['id', 'organization_id', 'source_id', 'in_use', 'severity', 'created_at'],
      },
      'bookings:booking_provider_setting': {
        allowFields: ['id', 'organization_id', 'provider_key', 'in_use', 'created_at'],
      },
    },
  },
  exclude: {
    'bookings:booking_idempotency_key': {
      reason: 'Short-lived double-submit keys with a payload fingerprint and the id of the user or page that wrote; they expire after twenty-four hours and mean nothing outside the installation.',
    },
    'bookings:booking_scan_state': {
      reason: 'Scan watermark per organization and time zone; derived bookkeeping that the next scan rebuilds.',
    },
    'bookings:booking_reported_conflict': {
      reason: 'Record of which conflicts were already notified; derived bookkeeping that means nothing outside the installation.',
    },
  },
}

export default dataExit
