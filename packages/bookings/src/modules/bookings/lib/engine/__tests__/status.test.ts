import {
  BOOKING_STATUSES,
  allowedStatusTransitions,
  canChangeStatus,
  countsForOccupancy,
  isBookingStatus,
  isOpenStatus,
  statusTransitionEffect,
  type BookingStatus,
} from '../status'

const ALLOWED: ReadonlyArray<readonly [BookingStatus, BookingStatus]> = [
  ['planned', 'active'],
  ['planned', 'completed'],
  ['planned', 'cancelled'],
  ['planned', 'no_show'],
  ['active', 'completed'],
  ['active', 'cancelled'],
  ['active', 'no_show'],
  ['completed', 'planned'],
  ['completed', 'active'],
  ['no_show', 'planned'],
  ['no_show', 'active'],
]

const isAllowed = (from: BookingStatus, to: BookingStatus) =>
  ALLOWED.some(([allowedFrom, allowedTo]) => allowedFrom === from && allowedTo === to)

describe('booking status matrix', () => {
  const pairs = BOOKING_STATUSES.flatMap((from) => BOOKING_STATUSES.map((to) => [from, to] as const))

  it.each(pairs)('%s → %s', (from, to) => {
    expect(canChangeStatus(from, to)).toBe(isAllowed(from, to))
  })

  it('covers every pair of the five statuses', () => {
    expect(pairs).toHaveLength(25)
    expect(pairs.filter(([from, to]) => canChangeStatus(from, to))).toHaveLength(ALLOWED.length)
  })

  it('makes cancelled terminal and refuses a change to the same status', () => {
    expect(allowedStatusTransitions('cancelled')).toEqual([])
    for (const status of BOOKING_STATUSES) expect(canChangeStatus(status, status)).toBe(false)
  })

  it('does not let an active reservation go back to planned', () => {
    expect(canChangeStatus('active', 'planned')).toBe(false)
  })

  it('counts only planned and active reservations for occupancy', () => {
    expect(BOOKING_STATUSES.filter(isOpenStatus)).toEqual(['planned', 'active'])
    expect(BOOKING_STATUSES.filter(countsForOccupancy)).toEqual(['planned', 'active'])
  })

  it('says whether a change frees the slot, takes it again or leaves it', () => {
    expect(statusTransitionEffect('planned', 'active')).toBe('stays_open')
    expect(statusTransitionEffect('planned', 'completed')).toBe('closes')
    expect(statusTransitionEffect('active', 'cancelled')).toBe('closes')
    expect(statusTransitionEffect('active', 'no_show')).toBe('closes')
    expect(statusTransitionEffect('completed', 'planned')).toBe('reopens')
    expect(statusTransitionEffect('no_show', 'active')).toBe('reopens')
    expect(statusTransitionEffect('cancelled', 'planned')).toBeNull()
    expect(statusTransitionEffect('completed', 'no_show')).toBeNull()
  })

  it('recognises a status value', () => {
    expect(isBookingStatus('no_show')).toBe(true)
    expect(isBookingStatus('done')).toBe(false)
    expect(isBookingStatus(null)).toBe(false)
  })
})
