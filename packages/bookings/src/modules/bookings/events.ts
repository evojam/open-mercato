import { createModuleEvents } from '@open-mercato/shared/modules/events'

const events = [
  { id: 'bookings.booking.created', label: 'Booking Created', entity: 'booking', category: 'crud' },
  { id: 'bookings.booking.updated', label: 'Booking Updated', entity: 'booking', category: 'crud' },
  { id: 'bookings.booking.deleted', label: 'Booking Deleted', entity: 'booking', category: 'crud' },
  { id: 'bookings.booking.placed', label: 'Booking Placed', entity: 'booking', category: 'lifecycle' },
  { id: 'bookings.booking.unplaced', label: 'Booking Unplaced', entity: 'booking', category: 'lifecycle' },
  { id: 'bookings.booking.moved', label: 'Booking Moved', entity: 'booking', category: 'lifecycle' },
  { id: 'bookings.booking.resized', label: 'Booking Resized', entity: 'booking', category: 'lifecycle' },
  { id: 'bookings.booking.cancelled', label: 'Booking Cancelled', entity: 'booking', category: 'lifecycle' },
  { id: 'bookings.booking.creating', label: 'Booking Creating', entity: 'booking', category: 'lifecycle', excludeFromTriggers: true },
  { id: 'bookings.booking.updating', label: 'Booking Updating', entity: 'booking', category: 'lifecycle', excludeFromTriggers: true },
  { id: 'bookings.booking.changed', label: 'Bookings Changed', entity: 'booking', category: 'lifecycle', clientBroadcast: true, excludeFromTriggers: true },
  { id: 'bookings.conflict.detected', label: 'Booking Conflict Detected', entity: 'conflict', category: 'lifecycle' },
  { id: 'bookings.coverage_gap.detected', label: 'Booking Coverage Gap Detected', entity: 'coverage_gap', category: 'lifecycle' },
  { id: 'bookings.target.created', label: 'Booking Target Created', entity: 'target', category: 'crud' },
  { id: 'bookings.target.updated', label: 'Booking Target Updated', entity: 'target', category: 'crud' },
  { id: 'bookings.target.deleted', label: 'Booking Target Deleted', entity: 'target', category: 'crud' },
  { id: 'bookings.subject.created', label: 'Booking Subject Created', entity: 'subject', category: 'crud' },
  { id: 'bookings.subject.updated', label: 'Booking Subject Updated', entity: 'subject', category: 'crud' },
  { id: 'bookings.subject.deleted', label: 'Booking Subject Deleted', entity: 'subject', category: 'crud' },
  { id: 'bookings.subject_category.created', label: 'Booking Subject Category Created', entity: 'subject_category', category: 'crud' },
  { id: 'bookings.subject_category.updated', label: 'Booking Subject Category Updated', entity: 'subject_category', category: 'crud' },
  { id: 'bookings.subject_category.deleted', label: 'Booking Subject Category Deleted', entity: 'subject_category', category: 'crud' },
  { id: 'bookings.settings.updating', label: 'Bookings Settings Updating', entity: 'settings', category: 'lifecycle', excludeFromTriggers: true },
  { id: 'bookings.settings.updated', label: 'Bookings Settings Updated', entity: 'settings', category: 'lifecycle' },
] as const

export const eventsConfig = createModuleEvents({
  moduleId: 'bookings',
  events,
})

export const emitBookingsEvent = eventsConfig.emit
export type BookingsEventId = typeof events[number]['id']

export default eventsConfig
