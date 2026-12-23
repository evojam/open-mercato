import type { PrivacyModuleDeclaration } from '@open-mercato/shared/modules/privacy'

export const BOOKINGS_RETENTION_SCHEDULE_KEY = 'bookings:retention-prune'
export const BOOKINGS_PRIVACY_HANDLER_KEY = 'bookingsPrivacyHandler'

export const privacy: PrivacyModuleDeclaration = {
  operationalRetention: [
    {
      key: BOOKINGS_RETENTION_SCHEDULE_KEY,
      name: 'Bookings operational retention prune',
      description:
        'Deletes expired booking idempotency keys on an installation-wide daily schedule, for organizations that no longer write.',
      tables: ['bookings_idempotency_keys'],
    },
  ],
  dataClasses: [
    {
      id: 'bookings.customer_bookings',
      subjectKinds: ['customers:person'],
      identifierKinds: ['person_id'],
      tables: ['bookings_targets', 'bookings_bookings'],
      handler: BOOKINGS_PRIVACY_HANDLER_KEY,
      eraseMode: 'anonymize',
      erasePhase: 'dependant',
      supportedEraseModes: ['anonymize'],
      capabilities: ['export', 'erase'],
      labelKey: 'bookings.privacy.classes.customerBookings',
      retentionPolicy: {
        mode: 'controller_managed',
        reason:
          'No booking is deleted by age: the controller decides how long bookings are kept for its planning, reporting and legal needs. Erasure of a person anonymizes the target and empties the notes.',
      },
    },
    {
      id: 'bookings.staff_subjects',
      subjectKinds: ['staff:team_member'],
      identifierKinds: ['team_member_id'],
      tables: ['bookings_subjects', 'bookings_participants'],
      handler: BOOKINGS_PRIVACY_HANDLER_KEY,
      eraseMode: 'anonymize',
      erasePhase: 'dependant',
      supportedEraseModes: ['anonymize'],
      capabilities: ['export', 'erase'],
      labelKey: 'bookings.privacy.classes.staffSubjects',
      retentionPolicy: {
        mode: 'controller_managed',
        reason:
          'No subject or participation is deleted by age: the controller decides how long occupancy history is kept. Erasure of a team member anonymizes the copied name and takes the subject out of use.',
      },
    },
  ],
  exemptTables: {
    bookings_settings: {
      reason: 'Per-organization configuration: free weekdays, warning threshold, time zone and conflict mode; no personal data.',
    },
    bookings_subject_categories: {
      reason: 'Dictionary of subject categories (name, icon, colour); no personal data.',
    },
    bookings_holidays: {
      reason: 'Working calendar of the organization: a date and a label; no personal data.',
    },
    bookings_conflict_policy_exceptions: {
      reason: 'Conflict mode per subject category; configuration, no personal data.',
    },
    bookings_source_severities: {
      reason: 'Occupancy source switches and severities per organization; configuration, no personal data.',
    },
    bookings_provider_settings: {
      reason: 'Subject provider switches per organization; configuration, no personal data.',
    },
    bookings_scan_state: {
      reason: 'Scan bookkeeping: the last local date processed per organization and time zone; identifiers only.',
    },
    bookings_reported_conflicts: {
      reason: 'Notification bookkeeping: participant, booking and rule identifiers with the instant reported; no names or free text.',
    },
    bookings_idempotency_keys: {
      reason: 'Double-submit keys: a key, a payload fingerprint, a booking id and the id of the user or page that wrote, aged out after twenty-four hours by the bookings:retention-prune schedule; identifiers only, no names or free text.',
    },
  },
}

export default privacy
