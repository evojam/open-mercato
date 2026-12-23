import { todayInZone } from '../../time/bookingDays'
import { computeCoverageGap, coverageGapApplies, workingDaysLate } from '../coverageGap'
import { buildWorkingCalendar } from '../workingDays'

const calendar = buildWorkingCalendar({ freeWeekdays: [6, 7], holidays: [] })
const calendarWithHoliday = buildWorkingCalendar({ freeWeekdays: [6, 7], holidays: ['2027-01-13'] })

const gap = (today: string, expectedStart: string, thresholdDays = 5, usedCalendar = calendar) =>
  computeCoverageGap({ today, expectedStart, thresholdDays, calendar: usedCalendar })

describe('coverage gap', () => {
  it('counts today as a day left when it is a working day', () => {
    expect(gap('2027-01-11', '2027-01-19')).toEqual({ state: 'days_left', daysLeft: 6, withinThreshold: false })
    expect(gap('2027-01-12', '2027-01-19')).toEqual({ state: 'days_left', daysLeft: 5, withinThreshold: true })
  })

  it('does not count today when it is a free day', () => {
    expect(gap('2027-01-16', '2027-01-19').state === 'days_left' && gap('2027-01-16', '2027-01-19')).toMatchObject({
      daysLeft: 1,
    })
    expect(gap('2027-01-17', '2027-01-19')).toMatchObject({ daysLeft: 1 })
    expect(gap('2027-01-18', '2027-01-19')).toMatchObject({ daysLeft: 1 })
  })

  it('skips holidays between today and the expected start', () => {
    expect(gap('2027-01-11', '2027-01-15', 5, calendarWithHoliday)).toMatchObject({ daysLeft: 3 })
    expect(gap('2027-01-11', '2027-01-15')).toMatchObject({ daysLeft: 4 })
  })

  it('gives 0 days on the expected start day itself, not overdue', () => {
    expect(gap('2027-01-19', '2027-01-19')).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: true })
  })

  it('becomes overdue the day after, also when that day is free', () => {
    expect(gap('2027-01-20', '2027-01-19')).toEqual({ state: 'overdue', withinThreshold: true })
    expect(gap('2027-01-16', '2027-01-15')).toEqual({ state: 'overdue', withinThreshold: true })
  })

  it('warns from the threshold down, and at a threshold of zero only on the day itself', () => {
    expect(gap('2027-01-11', '2027-01-19', 6).withinThreshold).toBe(true)
    expect(gap('2027-01-18', '2027-01-19', 0).withinThreshold).toBe(false)
    expect(gap('2027-01-19', '2027-01-19', 0).withinThreshold).toBe(true)
  })

  it('at a threshold of zero stays silent on the free days before a Monday start', () => {
    expect(gap('2027-01-15', '2027-01-18', 0)).toEqual({ state: 'days_left', daysLeft: 1, withinThreshold: false })
    expect(gap('2027-01-16', '2027-01-18', 0)).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: false })
    expect(gap('2027-01-17', '2027-01-18', 0)).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: false })
    expect(gap('2027-01-18', '2027-01-18', 0)).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: true })
    expect(gap('2027-01-19', '2027-01-18', 0)).toEqual({ state: 'overdue', withinThreshold: true })
  })

  it('at a threshold above zero still warns on the free days before the start', () => {
    expect(gap('2027-01-16', '2027-01-18', 1)).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: true })
    expect(gap('2027-01-17', '2027-01-18', 1)).toEqual({ state: 'days_left', daysLeft: 0, withinThreshold: true })
    expect(gap('2027-01-15', '2027-01-18', 1)).toEqual({ state: 'days_left', daysLeft: 1, withinThreshold: true })
    expect(gap('2027-01-14', '2027-01-18', 1)).toEqual({ state: 'days_left', daysLeft: 2, withinThreshold: false })
  })

  it('answers at once for an expected start in the year 9999', () => {
    const startedAt = performance.now()

    expect(gap('2027-01-11', '9999-12-31')).toEqual({ state: 'days_left', daysLeft: 2080049, withinThreshold: false })
    expect(performance.now() - startedAt).toBeLessThan(250)
  })

  it('judges today in the zone of the target', () => {
    const now = new Date('2027-01-19T23:30:00.000Z')

    expect(gap(todayInZone('Europe/Warsaw', now), '2027-01-19')).toEqual({ state: 'overdue', withinThreshold: true })
    expect(gap(todayInZone('America/New_York', now), '2027-01-19')).toMatchObject({ state: 'days_left', daysLeft: 0 })
  })

  it('applies only to open reservations without dates', () => {
    expect(coverageGapApplies({ status: 'planned', isPlaced: false })).toBe(true)
    expect(coverageGapApplies({ status: 'active', isPlaced: false })).toBe(true)
    expect(coverageGapApplies({ status: 'planned', isPlaced: true })).toBe(false)
    expect(coverageGapApplies({ status: 'completed', isPlaced: false })).toBe(false)
    expect(coverageGapApplies({ status: 'cancelled', isPlaced: false })).toBe(false)
    expect(coverageGapApplies({ status: 'no_show', isPlaced: false })).toBe(false)
  })
})

describe('a reservation placed after its expected start', () => {
  it('starts N working days late', () => {
    expect(workingDaysLate({ expectedStart: '2027-01-15', placedStart: '2027-01-18', calendar })).toBe(1)
    expect(workingDaysLate({ expectedStart: '2027-01-11', placedStart: '2027-01-14', calendar })).toBe(3)
    expect(
      workingDaysLate({ expectedStart: '2027-01-12', placedStart: '2027-01-14', calendar: calendarWithHoliday }),
    ).toBe(1)
  })

  it('is not late when placed on or before its expected start', () => {
    expect(workingDaysLate({ expectedStart: '2027-01-15', placedStart: '2027-01-15', calendar })).toBe(0)
    expect(workingDaysLate({ expectedStart: '2027-01-15', placedStart: '2027-01-11', calendar })).toBe(0)
  })
})
