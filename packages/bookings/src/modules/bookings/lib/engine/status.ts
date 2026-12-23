export const BOOKING_STATUSES = ['planned', 'active', 'completed', 'cancelled', 'no_show'] as const

export type BookingStatus = (typeof BOOKING_STATUSES)[number]

export const OPEN_BOOKING_STATUSES: ReadonlyArray<BookingStatus> = ['planned', 'active']

export type StatusTransitionEffect = 'stays_open' | 'closes' | 'reopens'

const ALLOWED_TRANSITIONS: Record<BookingStatus, ReadonlyArray<BookingStatus>> = {
  planned: ['active', 'completed', 'cancelled', 'no_show'],
  active: ['completed', 'cancelled', 'no_show'],
  completed: ['planned', 'active'],
  no_show: ['planned', 'active'],
  cancelled: [],
}

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === 'string' && (BOOKING_STATUSES as ReadonlyArray<string>).includes(value)
}

export function isOpenStatus(status: BookingStatus): boolean {
  return OPEN_BOOKING_STATUSES.includes(status)
}

export function countsForOccupancy(status: BookingStatus): boolean {
  return isOpenStatus(status)
}

export function allowedStatusTransitions(from: BookingStatus): ReadonlyArray<BookingStatus> {
  return ALLOWED_TRANSITIONS[from]
}

export function canChangeStatus(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

export function statusTransitionEffect(from: BookingStatus, to: BookingStatus): StatusTransitionEffect | null {
  if (!canChangeStatus(from, to)) return null
  if (isOpenStatus(from)) return isOpenStatus(to) ? 'stays_open' : 'closes'
  return 'reopens'
}
