import {
  addDaysToDate,
  canResolveTimeZone,
  dateAt,
  daysBetween,
  isBareDate,
  isStartOfDate,
  isTimeZoneName,
  isoWeekdayOf,
  resolveWallTime,
  startOfDate,
  wallTimeAt,
} from '../zoneAdapter'

const iso = (instant: Date) => instant.toISOString()

describe('bare dates', () => {
  it('accepts real calendar dates only', () => {
    expect(isBareDate('2027-02-28')).toBe(true)
    expect(isBareDate('2028-02-29')).toBe(true)
    expect(isBareDate('2027-02-29')).toBe(false)
    expect(isBareDate('2027-13-01')).toBe(false)
    expect(isBareDate('2027-1-1')).toBe(false)
    expect(isBareDate('2027-01-01T00:00:00Z')).toBe(false)
    expect(isBareDate(20270101)).toBe(false)
  })

  it('adds and counts calendar days across months, years and clock changes', () => {
    expect(addDaysToDate('2027-01-31', 1)).toBe('2027-02-01')
    expect(addDaysToDate('2027-12-31', 1)).toBe('2028-01-01')
    expect(addDaysToDate('2027-03-27', 2)).toBe('2027-03-29')
    expect(addDaysToDate('2027-10-30', 2)).toBe('2027-11-01')
    expect(addDaysToDate('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2027-01-01', '2028-01-01')).toBe(365)
    expect(daysBetween('2027-01-02', '2027-01-01')).toBe(-1)
  })

  it('names the ISO weekday, Monday first', () => {
    expect(isoWeekdayOf('2027-01-11')).toBe(1)
    expect(isoWeekdayOf('2027-01-16')).toBe(6)
    expect(isoWeekdayOf('2027-01-17')).toBe(7)
  })

  it('refuses arithmetic on something that is not a date', () => {
    expect(() => addDaysToDate('2027-02-30', 1)).toThrow(/Not a calendar date/)
  })
})

describe('time zone names', () => {
  it('accepts names from the standard list', () => {
    expect(isTimeZoneName('Europe/Warsaw')).toBe(true)
    expect(isTimeZoneName('America/Argentina/Buenos_Aires')).toBe(true)
    expect(isTimeZoneName('Pacific/Kiritimati')).toBe(true)
    expect(isTimeZoneName('UTC')).toBe(true)
  })

  it('refuses bare offsets, abbreviations, unknown names and non-strings', () => {
    expect(isTimeZoneName('GMT+3')).toBe(false)
    expect(isTimeZoneName('+03:00')).toBe(false)
    expect(isTimeZoneName('UTC+2')).toBe(false)
    expect(isTimeZoneName('Etc/GMT+3')).toBe(false)
    expect(isTimeZoneName('CET')).toBe(false)
    expect(isTimeZoneName('Europe/Atlantis')).toBe(false)
    expect(isTimeZoneName('')).toBe(false)
    expect(isTimeZoneName(null)).toBe(false)
  })

  it('tells whether a stored zone can be resolved at all', () => {
    expect(canResolveTimeZone('Europe/Warsaw')).toBe(true)
    expect(canResolveTimeZone('UTC')).toBe(true)
    expect(canResolveTimeZone('')).toBe(false)
    expect(canResolveTimeZone('Europe/Atlantis')).toBe(false)
    expect(canResolveTimeZone(undefined)).toBe(false)
  })
})

describe('instants and wall time', () => {
  it('reads an instant as the wall time of a zone', () => {
    const instant = new Date('2027-06-01T22:30:15.000Z')

    expect(wallTimeAt('Europe/Warsaw', instant)).toEqual({ date: '2027-06-02', hour: 0, minute: 30, second: 15 })
    expect(wallTimeAt('UTC', instant)).toEqual({ date: '2027-06-01', hour: 22, minute: 30, second: 15 })
    expect(dateAt('Pacific/Kiritimati', instant)).toBe('2027-06-02')
    expect(dateAt('Pacific/Honolulu', instant)).toBe('2027-06-01')
  })

  it('starts a day at local midnight, one or two hours off UTC by the time of year', () => {
    expect(iso(startOfDate('Europe/Warsaw', '2027-01-11'))).toBe('2027-01-10T23:00:00.000Z')
    expect(iso(startOfDate('Europe/Warsaw', '2027-06-01'))).toBe('2027-05-31T22:00:00.000Z')
    expect(iso(startOfDate('UTC', '2027-06-01'))).toBe('2027-06-01T00:00:00.000Z')
  })

  it('makes a day 23 or 25 hours long when the clock changes', () => {
    const hoursOf = (date: string) =>
      (startOfDate('Europe/Warsaw', addDaysToDate(date, 1)).getTime() - startOfDate('Europe/Warsaw', date).getTime()) /
      3_600_000

    expect(hoursOf('2027-03-28')).toBe(23)
    expect(hoursOf('2027-10-31')).toBe(25)
    expect(hoursOf('2027-06-01')).toBe(24)
  })

  it('moves a wall time that does not exist in spring forward', () => {
    const resolved = resolveWallTime('Europe/Warsaw', { date: '2027-03-28', hour: 2, minute: 30, second: 0 })

    expect(resolved.resolution).toBe('skipped')
    expect(iso(resolved.instant)).toBe('2027-03-28T01:30:00.000Z')
    expect(wallTimeAt('Europe/Warsaw', resolved.instant)).toEqual({
      date: '2027-03-28',
      hour: 3,
      minute: 30,
      second: 0,
    })
  })

  it('takes the first of a wall time that happens twice in autumn', () => {
    const resolved = resolveWallTime('Europe/Warsaw', { date: '2027-10-31', hour: 2, minute: 30, second: 0 })

    expect(resolved.resolution).toBe('repeated')
    expect(iso(resolved.instant)).toBe('2027-10-31T00:30:00.000Z')
  })

  it('resolves an ordinary wall time exactly, also on the day of a clock change', () => {
    expect(resolveWallTime('Europe/Warsaw', { date: '2027-06-01', hour: 13, minute: 0, second: 0 })).toEqual({
      instant: new Date('2027-06-01T11:00:00.000Z'),
      resolution: 'exact',
    })
    expect(resolveWallTime('Europe/Warsaw', { date: '2027-03-28', hour: 12, minute: 0, second: 0 })).toEqual({
      instant: new Date('2027-03-28T10:00:00.000Z'),
      resolution: 'exact',
    })
    expect(resolveWallTime('Europe/Warsaw', { date: '2027-10-31', hour: 12, minute: 0, second: 0 })).toEqual({
      instant: new Date('2027-10-31T11:00:00.000Z'),
      resolution: 'exact',
    })
  })

  it('starts the day at one o clock where the clock skips midnight', () => {
    const start = startOfDate('America/Havana', '2027-03-14')

    expect(wallTimeAt('America/Havana', start)).toEqual({ date: '2027-03-14', hour: 1, minute: 0, second: 0 })
    expect(isStartOfDate('America/Havana', start)).toBe(true)
  })

  it('recognises the start of a day in one zone and not in another', () => {
    const warsawMidnight = new Date('2027-05-31T22:00:00.000Z')

    expect(isStartOfDate('Europe/Warsaw', warsawMidnight)).toBe(true)
    expect(isStartOfDate('UTC', warsawMidnight)).toBe(false)
    expect(isStartOfDate('Europe/Warsaw', new Date('2027-05-31T22:00:00.001Z'))).toBe(false)
  })

  it('gives the same answers whatever zone the host runs in', () => {
    const previous = process.env.TZ
    try {
      for (const hostZone of ['UTC', 'America/New_York', 'Pacific/Auckland']) {
        process.env.TZ = hostZone
        expect(iso(startOfDate('Europe/Warsaw', '2027-03-28'))).toBe('2027-03-27T23:00:00.000Z')
        expect(addDaysToDate('2027-03-13', 1)).toBe('2027-03-14')
        expect(isoWeekdayOf('2027-03-14')).toBe(7)
        expect(iso(resolveWallTime('Europe/Warsaw', { date: '2027-10-31', hour: 2, minute: 30, second: 0 }).instant)).toBe(
          '2027-10-31T00:30:00.000Z',
        )
      }
    } finally {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    }
  })

  it('fails on a zone it cannot resolve instead of falling back', () => {
    expect(() => startOfDate('Europe/Atlantis', '2027-01-01')).toThrow(/Unresolvable time zone/)
  })
})
