import { dateRangesOverlap } from '../../engine/intervals'
import { bookingDatesToInstants, bookingInstantsToDates } from '../bookingDays'
import { resolveWindowDays } from '../windowDays'

const WARSAW = 'Europe/Warsaw'

function windowOf(from: string, to: string) {
  return { from: new Date(from), to: new Date(to) }
}

function resolve(
  from: string,
  to: string,
  zones: { ruleZone?: string | null; subjectZone?: string; organizationZone?: string | null } = {},
) {
  return resolveWindowDays({
    window: windowOf(from, to),
    ruleZone: zones.ruleZone ?? null,
    subjectZone: zones.subjectZone ?? WARSAW,
    organizationZone: zones.organizationZone === undefined ? WARSAW : zones.organizationZone,
  })
}

describe('the day of a planner window', () => {
  it('puts a Monday leave stored at UTC midnight on Monday in a UTC+2 zone', () => {
    expect(resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z')).toEqual({
      dates: { from: '2027-06-07', to: '2027-06-08' },
      anchor: 'utc',
    })
  })

  it('puts an all-day inspection stored at Warsaw midnight on its own day, not the day before', () => {
    expect(resolve('2027-05-31T22:00:00Z', '2027-06-01T22:00:00Z')).toEqual({
      dates: { from: '2027-06-01', to: '2027-06-02' },
      anchor: 'subject_zone',
    })
  })

  it('blocks both days for a window from 23:00 to 01:00', () => {
    expect(resolve('2027-06-01T21:00:00Z', '2027-06-01T23:00:00Z')).toEqual({
      dates: { from: '2027-06-01', to: '2027-06-03' },
      anchor: 'touched_days',
    })
  })

  it('blocks one day for a window of real hours that ends at local midnight', () => {
    expect(resolve('2027-06-01T12:00:00Z', '2027-06-01T22:00:00Z')?.dates).toEqual({
      from: '2027-06-01',
      to: '2027-06-02',
    })
  })

  it('blocks Monday and Tuesday, not Wednesday, for a two-day window at UTC midnights', () => {
    expect(resolve('2027-06-07T00:00:00Z', '2027-06-09T00:00:00Z')?.dates).toEqual({
      from: '2027-06-07',
      to: '2027-06-09',
    })
  })

  it('recognises midnights of the subject zone, of UTC and of the organization zone', () => {
    const lisbonMidnights = ['2027-06-06T23:00:00Z', '2027-06-07T23:00:00Z'] as const

    expect(resolve(...lisbonMidnights, { subjectZone: 'Europe/Lisbon', organizationZone: WARSAW })?.anchor).toBe(
      'subject_zone',
    )
    expect(resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z', { organizationZone: 'Europe/Lisbon' })?.anchor).toBe(
      'utc',
    )
    expect(resolve(...lisbonMidnights, { subjectZone: 'Asia/Tokyo', organizationZone: 'Europe/Lisbon' })).toEqual({
      dates: { from: '2027-06-07', to: '2027-06-08' },
      anchor: 'organization_zone',
    })
  })

  it('takes the declared zone of the rule first, also for a subject and a server elsewhere', () => {
    expect(
      resolve('2027-05-31T22:00:00Z', '2027-06-01T22:00:00Z', {
        ruleZone: WARSAW,
        subjectZone: 'Asia/Tokyo',
        organizationZone: 'UTC',
      }),
    ).toEqual({ dates: { from: '2027-06-01', to: '2027-06-02' }, anchor: 'rule_zone' })
  })

  it('skips a declared zone that does not resolve and tries the next anchor', () => {
    expect(resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z', { ruleZone: 'Mars/Olympus' })?.anchor).toBe('utc')
    expect(resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z', { ruleZone: '' })?.anchor).toBe('utc')
  })

  it('falls back to the middle of each day for whole days anchored to no known zone', () => {
    expect(resolve('2027-06-01T04:00:00Z', '2027-06-02T04:00:00Z')).toEqual({
      dates: { from: '2027-06-01', to: '2027-06-02' },
      anchor: 'day_middle',
    })
    expect(resolve('2027-06-01T04:00:00Z', '2027-06-04T04:00:00Z')?.dates).toEqual({
      from: '2027-06-01',
      to: '2027-06-04',
    })
  })

  it('covers the dates between its midnights across a clock change', () => {
    expect(resolve('2027-03-27T23:00:00Z', '2027-03-28T22:00:00Z')).toEqual({
      dates: { from: '2027-03-28', to: '2027-03-29' },
      anchor: 'subject_zone',
    })
    expect(resolve('2027-10-30T22:00:00Z', '2027-10-31T23:00:00Z')?.dates).toEqual({
      from: '2027-10-31',
      to: '2027-11-01',
    })
  })

  it('puts a Monday HR leave on Monday for a subject in Auckland', () => {
    expect(
      resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z', {
        subjectZone: 'Pacific/Auckland',
        organizationZone: 'Pacific/Auckland',
      }),
    ).toEqual({ dates: { from: '2027-06-07', to: '2027-06-08' }, anchor: 'utc' })
  })

  it('lands on the neighbouring day when a foreign server is twelve hours or more behind the subject', () => {
    expect(
      resolve('2027-06-01T10:00:00Z', '2027-06-02T10:00:00Z', {
        subjectZone: 'Pacific/Auckland',
        organizationZone: 'Pacific/Auckland',
      }),
    ).toEqual({ dates: { from: '2027-06-02', to: '2027-06-03' }, anchor: 'day_middle' })
  })

  it('gives no days for an empty or inverted window', () => {
    expect(resolve('2027-06-01T10:00:00Z', '2027-06-01T10:00:00Z')).toBeNull()
    expect(resolve('2027-06-02T10:00:00Z', '2027-06-01T10:00:00Z')).toBeNull()
  })

  it('fails when the subject zone itself cannot be resolved', () => {
    expect(() => resolve('2027-06-01T04:00:00Z', '2027-06-02T04:00:00Z', { subjectZone: 'Mars/Olympus' })).toThrow(
      /Unresolvable subject time zone/,
    )
  })
})

describe('a reservation against a window, compared as dates', () => {
  it('does not conflict a Tuesday reservation with a Monday leave', () => {
    const leave = resolve('2027-06-07T00:00:00Z', '2027-06-08T00:00:00Z')
    const tuesday = { from: '2027-06-08', to: '2027-06-09' }

    expect(leave && dateRangesOverlap(tuesday, leave.dates)).toBe(false)
    expect(leave && dateRangesOverlap({ from: '2027-06-07', to: '2027-06-08' }, leave.dates)).toBe(true)
  })

  it('does not conflict a Monday leave in Lisbon with a Tuesday visit in Warsaw, although their instants overlap', () => {
    const leaveWindow = windowOf('2027-06-06T23:00:00Z', '2027-06-07T23:00:00Z')
    const leave = resolveWindowDays({
      window: leaveWindow,
      ruleZone: 'Europe/Lisbon',
      subjectZone: 'Europe/Lisbon',
      organizationZone: WARSAW,
    })
    const visit = bookingDatesToInstants(WARSAW, { from: '2027-06-08', to: '2027-06-09' })

    expect(visit.from.getTime()).toBeLessThan(leaveWindow.to.getTime())
    expect(leave?.dates).toEqual({ from: '2027-06-07', to: '2027-06-08' })
    expect(leave && dateRangesOverlap(bookingInstantsToDates(WARSAW, visit), leave.dates)).toBe(false)
  })
})
