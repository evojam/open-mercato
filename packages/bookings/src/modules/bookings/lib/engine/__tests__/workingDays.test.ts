import {
  MAX_WORKING_DAY_DURATION,
  buildWorkingCalendar,
  checkWorkingDayDuration,
  countWorkingDays,
  hasWorkingWeekday,
  isWorkingDay,
  nextWorkingDay,
  occupiedWorkingDays,
  resolveWorkingDayWindow,
  type WorkingCalendar,
} from '../workingDays'
import type { DateRange, IsoWeekday } from '../../time/types'
import { addDaysToDate } from '../../time/zoneAdapter'

const ALL_WEEKDAYS: ReadonlyArray<IsoWeekday> = [1, 2, 3, 4, 5, 6, 7]

function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function countDayByDay(calendar: WorkingCalendar, range: DateRange): number {
  let count = 0
  for (let date = range.from; date < range.to; date = addDaysToDate(date, 1)) {
    if (isWorkingDay(calendar, date)) count += 1
  }
  return count
}

const weekendsFree = buildWorkingCalendar({ freeWeekdays: [6, 7], holidays: [] })
const withHoliday = buildWorkingCalendar({ freeWeekdays: [6, 7], holidays: ['2027-01-13'] })

describe('working calendar', () => {
  it('treats free weekdays and holidays as free days', () => {
    expect(isWorkingDay(weekendsFree, '2027-01-15')).toBe(true)
    expect(isWorkingDay(weekendsFree, '2027-01-16')).toBe(false)
    expect(isWorkingDay(weekendsFree, '2027-01-17')).toBe(false)
    expect(isWorkingDay(withHoliday, '2027-01-13')).toBe(false)
    expect(isWorkingDay(withHoliday, '2027-01-14')).toBe(true)
  })

  it('finds the next working day over a weekend and a holiday', () => {
    expect(nextWorkingDay(weekendsFree, '2027-01-15')).toBe('2027-01-18')
    expect(nextWorkingDay(withHoliday, '2027-01-12')).toBe('2027-01-14')
  })

  it('refuses a calendar with no working weekday instead of searching forever', () => {
    const noWorkingDay = buildWorkingCalendar({ freeWeekdays: [1, 2, 3, 4, 5, 6, 7], holidays: [] })

    expect(hasWorkingWeekday(noWorkingDay)).toBe(false)
    expect(() => nextWorkingDay(noWorkingDay, '2027-01-11')).toThrow(/at least one working weekday/)
  })

  it('counts working days of a range without its last date', () => {
    expect(countWorkingDays(weekendsFree, { from: '2027-01-11', to: '2027-01-18' })).toBe(5)
    expect(countWorkingDays(withHoliday, { from: '2027-01-11', to: '2027-01-18' })).toBe(4)
    expect(countWorkingDays(weekendsFree, { from: '2027-01-16', to: '2027-01-18' })).toBe(0)
    expect(countWorkingDays(weekendsFree, { from: '2027-01-11', to: '2027-01-11' })).toBe(0)
  })

  it('counts nothing for a range that ends before it starts', () => {
    expect(countWorkingDays(weekendsFree, { from: '2027-01-18', to: '2027-01-11' })).toBe(0)
  })

  it('does not count a holiday twice, nor one that falls on a free weekday or is not a date', () => {
    const calendar = buildWorkingCalendar({
      freeWeekdays: [6, 7],
      holidays: ['2027-01-13', '2027-01-13', '2027-01-16', '2027-02-30', 'soon'],
    })

    expect(countWorkingDays(calendar, { from: '2027-01-11', to: '2027-01-18' })).toBe(4)
    expect(countWorkingDays(calendar, { from: '2027-01-13', to: '2027-01-14' })).toBe(0)
    expect(countWorkingDays(calendar, { from: '2027-01-14', to: '2027-01-18' })).toBe(2)
  })

  it('agrees with counting day by day on random calendars and ranges', () => {
    const random = seededRandom(20261223)
    const pick = (limit: number) => Math.floor(random() * limit)
    const randomDate = () => addDaysToDate('2026-01-01', pick(1500))

    for (let round = 0; round < 1500; round += 1) {
      const freeWeekdays = ALL_WEEKDAYS.filter(() => random() < 0.35)
      const holidays = Array.from({ length: pick(40) }, randomDate)
      const calendar = buildWorkingCalendar({ freeWeekdays, holidays })
      const from = randomDate()
      const range = { from, to: addDaysToDate(from, pick(900) - 30) }

      expect({ range, freeWeekdays, holidays, count: countWorkingDays(calendar, range) }).toEqual({
        range,
        freeWeekdays,
        holidays,
        count: countDayByDay(calendar, range),
      })
    }
  })

  it('counts up to the last date the calendar knows without walking the days', () => {
    const calendar = buildWorkingCalendar({ freeWeekdays: [6, 7], holidays: ['2027-01-13', '9999-12-30'] })
    const startedAt = performance.now()
    const count = countWorkingDays(calendar, { from: '2027-01-11', to: '9999-12-31' })

    expect(count).toBe(2080047)
    expect(countWorkingDays(calendar, { from: '9999-12-27', to: '9999-12-31' })).toBe(3)
    expect(performance.now() - startedAt).toBeLessThan(250)
  })
})

describe('working-day duration', () => {
  it('goes in steps of half a day, above zero and up to 365', () => {
    expect(checkWorkingDayDuration(0.5)).toBeNull()
    expect(checkWorkingDayDuration(2.5)).toBeNull()
    expect(checkWorkingDayDuration(MAX_WORKING_DAY_DURATION)).toBeNull()
    expect(checkWorkingDayDuration(0)).toBe('not_positive')
    expect(checkWorkingDayDuration(-1)).toBe('not_positive')
    expect(checkWorkingDayDuration(Number.NaN)).toBe('not_positive')
    expect(checkWorkingDayDuration(1.3)).toBe('not_half_day_step')
    expect(checkWorkingDayDuration(1 / 3)).toBe('not_half_day_step')
    expect(checkWorkingDayDuration(365.5)).toBe('too_long')
  })

  it('lets a half extend the occupied days by a full day', () => {
    expect(occupiedWorkingDays(0.5)).toBe(1)
    expect(occupiedWorkingDays(2)).toBe(2)
    expect(occupiedWorkingDays(2.5)).toBe(3)
  })
})

describe('the window of a reservation in working days', () => {
  it('ends at the start of the day after the last working day', () => {
    expect(resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 3, calendar: weekendsFree })).toEqual({
      dates: { from: '2027-01-11', to: '2027-01-14' },
      workingDates: ['2027-01-11', '2027-01-12', '2027-01-13'],
      startsOnFreeDay: false,
      lastDayIsHalf: false,
    })
  })

  it('takes three working days for two and a half, the last one a half day', () => {
    const window = resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 2.5, calendar: weekendsFree })

    expect(window.dates).toEqual({ from: '2027-01-11', to: '2027-01-14' })
    expect(window.lastDayIsHalf).toBe(true)
  })

  it('takes one day for half a day', () => {
    expect(resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 0.5, calendar: weekendsFree }).dates).toEqual({
      from: '2027-01-11',
      to: '2027-01-12',
    })
  })

  it('skips the weekend inside the window', () => {
    const window = resolveWorkingDayWindow({ start: '2027-01-14', durationValue: 3, calendar: weekendsFree })

    expect(window.workingDates).toEqual(['2027-01-14', '2027-01-15', '2027-01-18'])
    expect(window.dates).toEqual({ from: '2027-01-14', to: '2027-01-19' })
  })

  it('skips a holiday inside the window', () => {
    const window = resolveWorkingDayWindow({ start: '2027-01-12', durationValue: 2, calendar: withHoliday })

    expect(window.workingDates).toEqual(['2027-01-12', '2027-01-14'])
    expect(window.dates).toEqual({ from: '2027-01-12', to: '2027-01-15' })
  })

  it('counts a start on a free day as the first working day and flags it', () => {
    const window = resolveWorkingDayWindow({ start: '2027-01-16', durationValue: 3, calendar: weekendsFree })

    expect(window.workingDates).toEqual(['2027-01-16', '2027-01-18', '2027-01-19'])
    expect(window.dates).toEqual({ from: '2027-01-16', to: '2027-01-20' })
    expect(window.startsOnFreeDay).toBe(true)
  })

  it('flags a start on a holiday too, and gives one day for one day', () => {
    const window = resolveWorkingDayWindow({ start: '2027-01-13', durationValue: 1, calendar: withHoliday })

    expect(window.dates).toEqual({ from: '2027-01-13', to: '2027-01-14' })
    expect(window.startsOnFreeDay).toBe(true)
  })

  it('counts calendar dates across a clock change, not twenty-four hours', () => {
    const window = resolveWorkingDayWindow({ start: '2027-03-26', durationValue: 3, calendar: weekendsFree })

    expect(window.workingDates).toEqual(['2027-03-26', '2027-03-29', '2027-03-30'])
    expect(window.dates.to).toBe('2027-03-31')
  })

  it('handles the longest allowed duration', () => {
    const window = resolveWorkingDayWindow({
      start: '2027-01-04',
      durationValue: MAX_WORKING_DAY_DURATION,
      calendar: weekendsFree,
    })

    expect(window.workingDates).toHaveLength(365)
    expect(window.dates.to).toBe('2028-05-27')
  })

  it('refuses an invalid duration', () => {
    expect(() => resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 0, calendar: weekendsFree })).toThrow(
      /not_positive/,
    )
    expect(() => resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 1.3, calendar: weekendsFree })).toThrow(
      /not_half_day_step/,
    )
    expect(() => resolveWorkingDayWindow({ start: '2027-01-11', durationValue: 366, calendar: weekendsFree })).toThrow(
      /too_long/,
    )
  })
})
