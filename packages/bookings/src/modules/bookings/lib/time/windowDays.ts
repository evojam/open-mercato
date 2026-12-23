import type { DateRange, InstantRange } from './types'
import { addDaysToDate, canResolveTimeZone, dateAt, isStartOfDate } from './zoneAdapter'

export type WindowDayAnchor = 'rule_zone' | 'subject_zone' | 'utc' | 'organization_zone' | 'day_middle' | 'touched_days'

export type WindowDays = {
  dates: DateRange
  anchor: WindowDayAnchor
}

export type ResolveWindowDaysInput = {
  window: InstantRange
  ruleZone: string | null | undefined
  subjectZone: string
  organizationZone: string | null | undefined
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

type AnchorCandidate = { zone: string; anchor: WindowDayAnchor }

function anchorCandidates(input: ResolveWindowDaysInput): AnchorCandidate[] {
  const ordered: Array<{ zone: string | null | undefined; anchor: WindowDayAnchor }> = [
    { zone: input.ruleZone, anchor: 'rule_zone' },
    { zone: input.subjectZone, anchor: 'subject_zone' },
    { zone: 'UTC', anchor: 'utc' },
    { zone: input.organizationZone, anchor: 'organization_zone' },
  ]
  const seen = new Set<string>()
  const candidates: AnchorCandidate[] = []
  for (const entry of ordered) {
    if (!canResolveTimeZone(entry.zone) || seen.has(entry.zone)) continue
    seen.add(entry.zone)
    candidates.push({ zone: entry.zone, anchor: entry.anchor })
  }
  return candidates
}

export function resolveWindowDays(input: ResolveWindowDaysInput): WindowDays | null {
  const fromMs = input.window.from.getTime()
  const toMs = input.window.to.getTime()
  if (!(toMs > fromMs)) return null
  if (!canResolveTimeZone(input.subjectZone)) {
    throw new Error(`[internal] Unresolvable subject time zone: ${input.subjectZone}`)
  }

  for (const candidate of anchorCandidates(input)) {
    if (isStartOfDate(candidate.zone, input.window.from) && isStartOfDate(candidate.zone, input.window.to)) {
      return {
        dates: { from: dateAt(candidate.zone, input.window.from), to: dateAt(candidate.zone, input.window.to) },
        anchor: candidate.anchor,
      }
    }
  }

  const lengthMs = toMs - fromMs
  if (lengthMs % DAY_MS === 0) {
    const pieceCount = lengthMs / DAY_MS
    const firstDay = dateAt(input.subjectZone, new Date(fromMs + DAY_MS / 2))
    const lastDay = dateAt(input.subjectZone, new Date(fromMs + (pieceCount - 1) * DAY_MS + DAY_MS / 2))
    return { dates: { from: firstDay, to: addDaysToDate(lastDay, 1) }, anchor: 'day_middle' }
  }

  const firstTouchedDay = dateAt(input.subjectZone, input.window.from)
  const lastTouchedDay = dateAt(input.subjectZone, new Date(toMs - 1))
  return { dates: { from: firstTouchedDay, to: addDaysToDate(lastTouchedDay, 1) }, anchor: 'touched_days' }
}
