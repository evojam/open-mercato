import type { BareDate, DateRange, InstantRange } from './types'
import { addDaysToDate, dateAt, isStartOfDate, startOfDate } from './zoneAdapter'

export function bookingDatesToInstants(targetZone: string, dates: DateRange): InstantRange {
  return {
    from: startOfDate(targetZone, dates.from),
    to: startOfDate(targetZone, dates.to),
  }
}

export function bookingInstantsToDates(targetZone: string, window: InstantRange): DateRange {
  const lastTouchedDate = isStartOfDate(targetZone, window.to)
    ? dateAt(targetZone, window.to)
    : addDaysToDate(dateAt(targetZone, window.to), 1)
  return {
    from: dateAt(targetZone, window.from),
    to: lastTouchedDate,
  }
}

export function todayInZone(zone: string, now: Date): BareDate {
  return dateAt(zone, now)
}
