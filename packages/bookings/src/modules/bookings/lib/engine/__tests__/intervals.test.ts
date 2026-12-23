import {
  dateRangeIncludes,
  dateRangesOverlap,
  instantRangesOverlap,
  intersectDateRanges,
  isValidDateRange,
  isValidInstantRange,
  widenForCandidateQuery,
} from '../intervals'

const days = (from: string, to: string) => ({ from, to })
const instants = (from: string, to: string) => ({ from: new Date(from), to: new Date(to) })

describe('interval bounds', () => {
  it('does not conflict touching intervals: closed on the left, open on the right', () => {
    expect(dateRangesOverlap(days('2027-01-11', '2027-01-14'), days('2027-01-14', '2027-01-16'))).toBe(false)
    expect(dateRangesOverlap(days('2027-01-14', '2027-01-16'), days('2027-01-11', '2027-01-14'))).toBe(false)
    expect(
      instantRangesOverlap(
        instants('2027-01-11T07:00:00Z', '2027-01-11T08:00:00Z'),
        instants('2027-01-11T08:00:00Z', '2027-01-11T09:00:00Z'),
      ),
    ).toBe(false)
  })

  it('does not conflict instants that only touch, whichever is given first', () => {
    const earlier = instants('2027-01-11T07:00:00.000Z', '2027-01-11T08:00:00.000Z')
    const later = instants('2027-01-11T08:00:00.000Z', '2027-01-11T09:00:00.000Z')
    const oneMillisecondIn = instants('2027-01-11T07:59:59.999Z', '2027-01-11T09:00:00.000Z')

    expect(instantRangesOverlap(earlier, later)).toBe(false)
    expect(instantRangesOverlap(later, earlier)).toBe(false)
    expect(instantRangesOverlap(earlier, oneMillisecondIn)).toBe(true)
    expect(instantRangesOverlap(oneMillisecondIn, earlier)).toBe(true)
  })

  it('gives no shared days for date ranges that only touch, whichever is given first', () => {
    const earlier = days('2027-01-11', '2027-01-14')
    const later = days('2027-01-14', '2027-01-16')

    expect(intersectDateRanges(earlier, later)).toBeNull()
    expect(intersectDateRanges(later, earlier)).toBeNull()
    expect(intersectDateRanges(earlier, days('2027-01-13', '2027-01-16'))).toEqual(days('2027-01-13', '2027-01-14'))
  })

  it('conflicts intervals that share one day, whichever is given first', () => {
    const first = days('2027-01-11', '2027-01-14')
    const second = days('2027-01-13', '2027-01-16')

    expect(dateRangesOverlap(first, second)).toBe(true)
    expect(dateRangesOverlap(second, first)).toBe(true)
    expect(intersectDateRanges(first, second)).toEqual(days('2027-01-13', '2027-01-14'))
    expect(intersectDateRanges(second, first)).toEqual(days('2027-01-13', '2027-01-14'))
  })

  it('conflicts an interval with one it contains and with itself', () => {
    const outer = days('2027-01-11', '2027-01-20')
    const inner = days('2027-01-13', '2027-01-14')

    expect(dateRangesOverlap(outer, inner)).toBe(true)
    expect(intersectDateRanges(outer, inner)).toEqual(inner)
    expect(dateRangesOverlap(outer, outer)).toBe(true)
  })

  it('gives no intersection for separate intervals', () => {
    expect(intersectDateRanges(days('2027-01-11', '2027-01-12'), days('2027-01-13', '2027-01-14'))).toBeNull()
  })

  it('compares instants by time, across a year boundary too', () => {
    expect(
      instantRangesOverlap(
        instants('2026-12-31T23:00:00Z', '2027-01-01T01:00:00Z'),
        instants('2027-01-01T00:30:00Z', '2027-01-01T02:00:00Z'),
      ),
    ).toBe(true)
  })

  it('includes its first day and not the day it ends on', () => {
    const range = days('2027-01-11', '2027-01-14')

    expect(dateRangeIncludes(range, '2027-01-11')).toBe(true)
    expect(dateRangeIncludes(range, '2027-01-13')).toBe(true)
    expect(dateRangeIncludes(range, '2027-01-14')).toBe(false)
    expect(dateRangeIncludes(range, '2027-01-10')).toBe(false)
  })

  it('calls an interval valid only when it ends after it starts', () => {
    expect(isValidDateRange(days('2027-01-11', '2027-01-12'))).toBe(true)
    expect(isValidDateRange(days('2027-01-11', '2027-01-11'))).toBe(false)
    expect(isValidDateRange(days('2027-01-12', '2027-01-11'))).toBe(false)
    expect(isValidInstantRange(instants('2027-01-11T07:00:00Z', '2027-01-11T07:00:01Z'))).toBe(true)
    expect(isValidInstantRange(instants('2027-01-11T07:00:00Z', '2027-01-11T07:00:00Z'))).toBe(false)
  })

  it('widens a candidate query by twenty-six hours on each side without changing its input', () => {
    const range = instants('2027-06-02T00:00:00Z', '2027-06-03T00:00:00Z')
    const widened = widenForCandidateQuery(range)

    expect(widened.from.toISOString()).toBe('2027-05-31T22:00:00.000Z')
    expect(widened.to.toISOString()).toBe('2027-06-04T02:00:00.000Z')
    expect(range.from.toISOString()).toBe('2027-06-02T00:00:00.000Z')
  })
})
