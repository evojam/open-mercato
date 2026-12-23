import type { BareDate } from '../time/types'
import { isOpenStatus, type BookingStatus } from './status'
import { countWorkingDays, type WorkingCalendar } from './workingDays'

export type CoverageGap =
  | { state: 'days_left'; daysLeft: number; withinThreshold: boolean }
  | { state: 'overdue'; withinThreshold: true }

export function coverageGapApplies(booking: { status: BookingStatus; isPlaced: boolean }): boolean {
  return isOpenStatus(booking.status) && !booking.isPlaced
}

export function computeCoverageGap(input: {
  expectedStart: BareDate
  today: BareDate
  calendar: WorkingCalendar
  thresholdDays: number
}): CoverageGap {
  if (input.today > input.expectedStart) return { state: 'overdue', withinThreshold: true }
  const daysLeft = countWorkingDays(input.calendar, { from: input.today, to: input.expectedStart })
  const withinThreshold =
    input.thresholdDays === 0 ? input.today === input.expectedStart : daysLeft <= input.thresholdDays
  return { state: 'days_left', daysLeft, withinThreshold }
}

export function workingDaysLate(input: {
  expectedStart: BareDate
  placedStart: BareDate
  calendar: WorkingCalendar
}): number {
  if (input.placedStart <= input.expectedStart) return 0
  return countWorkingDays(input.calendar, { from: input.expectedStart, to: input.placedStart })
}
