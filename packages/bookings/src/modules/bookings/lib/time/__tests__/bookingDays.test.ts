import { CANDIDATE_QUERY_WIDENING_HOURS, dateRangesOverlap, instantRangesOverlap, widenForCandidateQuery } from '../../engine/intervals'
import { bookingDatesToInstants, bookingInstantsToDates, todayInZone } from '../bookingDays'

describe('a reservation and its days', () => {
  it('stores days as instants of the target zone and reads them back', () => {
    const dates = { from: '2027-08-03', to: '2027-08-06' }
    const instants = bookingDatesToInstants('Europe/Warsaw', dates)

    expect(instants.from.toISOString()).toBe('2027-08-02T22:00:00.000Z')
    expect(instants.to.toISOString()).toBe('2027-08-05T22:00:00.000Z')
    expect(bookingInstantsToDates('Europe/Warsaw', instants)).toEqual(dates)
  })

  it('reads the days in the target zone, not in UTC', () => {
    const instants = bookingDatesToInstants('Europe/Warsaw', { from: '2027-08-03', to: '2027-08-06' })

    expect(bookingInstantsToDates('UTC', instants)).toEqual({ from: '2027-08-02', to: '2027-08-06' })
  })

  it('keeps the days across both clock changes', () => {
    const spring = { from: '2027-03-27', to: '2027-03-30' }
    const autumn = { from: '2027-10-30', to: '2027-11-02' }

    expect(bookingInstantsToDates('Europe/Warsaw', bookingDatesToInstants('Europe/Warsaw', spring))).toEqual(spring)
    expect(bookingInstantsToDates('Europe/Warsaw', bookingDatesToInstants('Europe/Warsaw', autumn))).toEqual(autumn)
  })

  it('counts a day that a window only reaches into', () => {
    const window = { from: new Date('2027-08-02T22:00:00.000Z'), to: new Date('2027-08-04T09:00:00.000Z') }

    expect(bookingInstantsToDates('Europe/Warsaw', window)).toEqual({ from: '2027-08-03', to: '2027-08-05' })
  })

  it('takes today from the zone asked about', () => {
    const now = new Date('2027-06-01T22:30:00.000Z')

    expect(todayInZone('Europe/Warsaw', now)).toBe('2027-06-02')
    expect(todayInZone('America/New_York', now)).toBe('2027-06-01')
  })

  it('finds two visits on one date in Kiritimati and Honolulu only through the widened query', () => {
    const sameDate = { from: '2027-06-02', to: '2027-06-03' }
    const kiritimati = bookingDatesToInstants('Pacific/Kiritimati', sameDate)
    const honolulu = bookingDatesToInstants('Pacific/Honolulu', sameDate)

    expect(instantRangesOverlap(kiritimati, honolulu)).toBe(false)
    expect(CANDIDATE_QUERY_WIDENING_HOURS).toBe(26)
    expect(instantRangesOverlap(widenForCandidateQuery(kiritimati), honolulu)).toBe(true)
    expect(instantRangesOverlap(widenForCandidateQuery(honolulu), kiritimati)).toBe(true)
    expect(
      dateRangesOverlap(
        bookingInstantsToDates('Pacific/Kiritimati', kiritimati),
        bookingInstantsToDates('Pacific/Honolulu', honolulu),
      ),
    ).toBe(true)
  })
})
