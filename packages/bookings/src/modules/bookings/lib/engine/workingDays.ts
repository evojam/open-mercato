import type { BareDate, DateRange, IsoWeekday } from '../time/types'
import { addDaysToDate, isoWeekdayOf } from '../time/zoneAdapter'

export const MAX_WORKING_DAY_DURATION = 365
export const WORKING_DAY_DURATION_STEP = 0.5

const ISO_WEEKDAY_COUNT = 7
const MAX_FREE_DAY_RUN = 3660

export type WorkingCalendar = {
  freeWeekdays: ReadonlySet<IsoWeekday>
  holidays: ReadonlySet<BareDate>
}

export type WorkingCalendarInput = {
  freeWeekdays: ReadonlyArray<IsoWeekday>
  holidays: ReadonlyArray<BareDate>
}

export type WorkingDayDurationIssue = 'not_positive' | 'not_half_day_step' | 'too_long'

export type WorkingDayWindow = {
  dates: DateRange
  workingDates: BareDate[]
  startsOnFreeDay: boolean
  lastDayIsHalf: boolean
}

export function buildWorkingCalendar(input: WorkingCalendarInput): WorkingCalendar {
  return {
    freeWeekdays: new Set(input.freeWeekdays),
    holidays: new Set(input.holidays),
  }
}

export function hasWorkingWeekday(calendar: WorkingCalendar): boolean {
  return calendar.freeWeekdays.size < ISO_WEEKDAY_COUNT
}

export function isWorkingDay(calendar: WorkingCalendar, date: BareDate): boolean {
  return !calendar.freeWeekdays.has(isoWeekdayOf(date)) && !calendar.holidays.has(date)
}

export function checkWorkingDayDuration(durationValue: number): WorkingDayDurationIssue | null {
  if (!Number.isFinite(durationValue) || durationValue <= 0) return 'not_positive'
  if (!Number.isInteger(durationValue / WORKING_DAY_DURATION_STEP)) return 'not_half_day_step'
  if (durationValue > MAX_WORKING_DAY_DURATION) return 'too_long'
  return null
}

export function occupiedWorkingDays(durationValue: number): number {
  return Math.ceil(durationValue)
}

export function nextWorkingDay(calendar: WorkingCalendar, after: BareDate): BareDate {
  if (!hasWorkingWeekday(calendar)) {
    throw new Error('[internal] A working calendar needs at least one working weekday')
  }
  let candidate = addDaysToDate(after, 1)
  for (let scanned = 0; scanned < MAX_FREE_DAY_RUN; scanned += 1) {
    if (isWorkingDay(calendar, candidate)) return candidate
    candidate = addDaysToDate(candidate, 1)
  }
  throw new Error('[internal] No working day found within ten years of the given date')
}

export function resolveWorkingDayWindow(input: {
  start: BareDate
  durationValue: number
  calendar: WorkingCalendar
}): WorkingDayWindow {
  const issue = checkWorkingDayDuration(input.durationValue)
  if (issue) throw new Error(`[internal] Invalid working-day duration (${issue}): ${input.durationValue}`)

  const dayCount = occupiedWorkingDays(input.durationValue)
  const workingDates: BareDate[] = [input.start]
  while (workingDates.length < dayCount) {
    workingDates.push(nextWorkingDay(input.calendar, workingDates[workingDates.length - 1]))
  }

  return {
    dates: { from: input.start, to: addDaysToDate(workingDates[workingDates.length - 1], 1) },
    workingDates,
    startsOnFreeDay: !isWorkingDay(input.calendar, input.start),
    lastDayIsHalf: !Number.isInteger(input.durationValue),
  }
}

export function countWorkingDays(calendar: WorkingCalendar, range: DateRange): number {
  let count = 0
  for (let date = range.from; date < range.to; date = addDaysToDate(date, 1)) {
    if (isWorkingDay(calendar, date)) count += 1
  }
  return count
}
