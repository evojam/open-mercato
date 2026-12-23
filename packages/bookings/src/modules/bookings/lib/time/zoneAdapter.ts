import { tz, tzOffset } from '@date-fns/tz'
import { addDays, differenceInCalendarDays, getISODay } from 'date-fns'
import type { BareDate, IsoWeekday, WallTime } from './types'

export type WallTimeResolution = 'exact' | 'skipped' | 'repeated'

export type ResolvedWallTime = {
  instant: Date
  resolution: WallTimeResolution
}

const UTC_ZONE = 'UTC'
const UTC_CONTEXT = tz(UTC_ZONE)
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS
const BARE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ZONE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+$/
const FIXED_OFFSET_AREA_PATTERN = /^etc\//i
const ZONE_WORD_PATTERN = /[A-Za-z0-9+]+/g

let listedZoneSpellings: ReadonlyMap<string, string> | null = null

function listedZoneSpelling(zone: string): string | undefined {
  if (!listedZoneSpellings) {
    listedZoneSpellings = new Map(Intl.supportedValuesOf('timeZone').map((listed) => [listed.toLowerCase(), listed]))
  }
  return listedZoneSpellings.get(zone.toLowerCase())
}

function capitaliseZoneWords(zone: string): string {
  return zone.replace(ZONE_WORD_PATTERN, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
}

function parseBareDate(value: string): Date | null {
  const match = BARE_DATE_PATTERN.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return null
  }
  return parsed
}

function bareDateToUtcMidnight(date: BareDate): Date {
  const parsed = parseBareDate(date)
  if (!parsed) throw new Error(`[internal] Not a calendar date: ${date}`)
  return parsed
}

function utcMidnightToBareDate(value: Date): BareDate {
  return new Date(value.getTime()).toISOString().slice(0, 10)
}

function zoneOffsetMs(zone: string, epochMs: number): number {
  const offsetMinutes = tzOffset(zone, new Date(epochMs))
  if (Number.isNaN(offsetMinutes)) throw new Error(`[internal] Unresolvable time zone: ${zone}`)
  return Math.round(offsetMinutes * MINUTE_MS)
}

export function isBareDate(value: unknown): value is BareDate {
  return typeof value === 'string' && parseBareDate(value) !== null
}

export function addDaysToDate(date: BareDate, days: number): BareDate {
  return utcMidnightToBareDate(addDays(bareDateToUtcMidnight(date), days, { in: UTC_CONTEXT }))
}

export function daysBetween(from: BareDate, to: BareDate): number {
  return differenceInCalendarDays(bareDateToUtcMidnight(to), bareDateToUtcMidnight(from), { in: UTC_CONTEXT })
}

export function isoWeekdayOf(date: BareDate): IsoWeekday {
  return getISODay(bareDateToUtcMidnight(date), { in: UTC_CONTEXT }) as IsoWeekday
}

export function canResolveTimeZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.trim() === '') return false
  return !Number.isNaN(tzOffset(zone, new Date(0)))
}

export function canonicalTimeZoneName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (value.toUpperCase() === UTC_ZONE) return UTC_ZONE
  if (!ZONE_NAME_PATTERN.test(value) || FIXED_OFFSET_AREA_PATTERN.test(value)) return null
  if (!canResolveTimeZone(value)) return null
  const listed = listedZoneSpelling(value)
  if (listed) return listed
  const hasOneLetterCase = value === value.toLowerCase() || value === value.toUpperCase()
  const startsEveryWordUpperCase = (value.match(ZONE_WORD_PATTERN) ?? []).every((word) => /^[A-Z0-9+]/.test(word))
  return hasOneLetterCase || !startsEveryWordUpperCase ? capitaliseZoneWords(value) : value
}

export function isTimeZoneName(value: unknown): value is string {
  return typeof value === 'string' && canonicalTimeZoneName(value) === value
}

export function wallTimeAt(zone: string, instant: Date): WallTime {
  const epochMs = instant.getTime()
  const shifted = new Date(epochMs + zoneOffsetMs(zone, epochMs))
  return {
    date: shifted.toISOString().slice(0, 10),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  }
}

export function dateAt(zone: string, instant: Date): BareDate {
  return wallTimeAt(zone, instant).date
}

export function resolveWallTime(zone: string, wallTime: WallTime): ResolvedWallTime {
  const naiveMs =
    bareDateToUtcMidnight(wallTime.date).getTime() +
    ((wallTime.hour * 60 + wallTime.minute) * 60 + wallTime.second) * 1000
  const offsetBefore = zoneOffsetMs(zone, naiveMs - DAY_MS)
  const offsetAfter = zoneOffsetMs(zone, naiveMs + DAY_MS)
  const candidates = [...new Set([offsetBefore, offsetAfter])]
    .map((offset) => ({ epochMs: naiveMs - offset, offset }))
    .filter((candidate) => zoneOffsetMs(zone, candidate.epochMs) === candidate.offset)
    .map((candidate) => candidate.epochMs)

  if (candidates.length === 0) {
    return { instant: new Date(naiveMs - offsetBefore), resolution: 'skipped' }
  }
  if (candidates.length === 1) {
    return { instant: new Date(candidates[0]), resolution: 'exact' }
  }
  return { instant: new Date(Math.min(...candidates)), resolution: 'repeated' }
}

export function startOfDate(zone: string, date: BareDate): Date {
  return resolveWallTime(zone, { date, hour: 0, minute: 0, second: 0 }).instant
}

export function isStartOfDate(zone: string, instant: Date): boolean {
  return startOfDate(zone, dateAt(zone, instant)).getTime() === instant.getTime()
}
