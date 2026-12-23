import type { BareDate, DateRange, InstantRange } from '../time/types'

export const CANDIDATE_QUERY_WIDENING_HOURS = 26

const HOUR_MS = 60 * 60 * 1000

export function isValidDateRange(range: DateRange): boolean {
  return range.from < range.to
}

export function isValidInstantRange(range: InstantRange): boolean {
  return range.from.getTime() < range.to.getTime()
}

export function dateRangesOverlap(first: DateRange, second: DateRange): boolean {
  return first.from < second.to && first.to > second.from
}

export function instantRangesOverlap(first: InstantRange, second: InstantRange): boolean {
  return first.from.getTime() < second.to.getTime() && first.to.getTime() > second.from.getTime()
}

export function intersectDateRanges(first: DateRange, second: DateRange): DateRange | null {
  if (!dateRangesOverlap(first, second)) return null
  return {
    from: first.from > second.from ? first.from : second.from,
    to: first.to < second.to ? first.to : second.to,
  }
}

export function dateRangeIncludes(range: DateRange, date: BareDate): boolean {
  return range.from <= date && date < range.to
}

export function widenForCandidateQuery(range: InstantRange): InstantRange {
  const wideningMs = CANDIDATE_QUERY_WIDENING_HOURS * HOUR_MS
  return {
    from: new Date(range.from.getTime() - wideningMs),
    to: new Date(range.to.getTime() + wideningMs),
  }
}
