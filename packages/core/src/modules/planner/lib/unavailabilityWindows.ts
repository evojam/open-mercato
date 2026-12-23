import {
  getMergedAvailabilityWindows,
  parseRrule,
  shouldExcludeOccurrence,
  type AvailabilityRange,
} from './availabilityMerge'
import { resolveTimeZone } from './availabilityTimezone'

export type PlannerUnavailabilityRule = {
  id: string
  subjectType: string
  subjectId: string
  kind: 'availability' | 'unavailability'
  rrule: string
  exdates: string[]
  timezone: string
}

export type PlannerUnavailabilitySubject = {
  subjectType: string
  subjectId: string
  ruleSetId?: string | null
}

export type PlannerUnavailabilityWindow = {
  subjectType: string
  subjectId: string
  start: Date
  end: Date
  timezone: string
  ruleId: string
  source: 'subject' | 'ruleset'
}

type Occurrence = { start: Date; end: Date }

const RULE_SET_SUBJECT_TYPE = 'ruleset'
const MINUTE_MS = 60 * 1000

function ownerKey(subjectType: string, subjectId: string): string {
  return JSON.stringify([subjectType, subjectId])
}

function groupRulesByOwner(rules: readonly PlannerUnavailabilityRule[]): Map<string, PlannerUnavailabilityRule[]> {
  const groups = new Map<string, PlannerUnavailabilityRule[]>()
  for (const rule of rules) {
    const key = ownerKey(rule.subjectType, rule.subjectId)
    const group = groups.get(key)
    if (group) group.push(rule)
    else groups.set(key, [rule])
  }
  return groups
}

function expandRuleOccurrences(
  rule: PlannerUnavailabilityRule,
  range: AvailabilityRange,
  weeklyScheduleTemplate: boolean,
): Occurrence[] {
  const parsed = parseRrule(rule.rrule)
  if (!parsed) return []
  if (parsed.repeat === 'once') {
    if (shouldExcludeOccurrence(parsed.startAt, rule.exdates, resolveTimeZone(rule.timezone))) return []
    const end = new Date(parsed.startAt.getTime() + parsed.durationMinutes * MINUTE_MS)
    if (end <= range.start || parsed.startAt >= range.end) return []
    return [{ start: parsed.startAt, end }]
  }
  return getMergedAvailabilityWindows({
    rules: [{
      id: rule.id,
      rrule: rule.rrule,
      timezone: rule.timezone,
      exdates: rule.exdates,
      kind: 'availability',
    }],
    range,
    respectTimezone: true,
    weeklyScheduleTemplate,
  })
}

function compareText(left: string, right: string): number {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function compareWindows(left: PlannerUnavailabilityWindow, right: PlannerUnavailabilityWindow): number {
  return compareText(left.subjectType, right.subjectType)
    || compareText(left.subjectId, right.subjectId)
    || left.start.getTime() - right.start.getTime()
    || left.end.getTime() - right.end.getTime()
    || compareText(left.ruleId, right.ruleId)
}

export function expandUnavailabilityWindows(params: {
  range: AvailabilityRange
  subjects: PlannerUnavailabilitySubject[]
  rules: PlannerUnavailabilityRule[]
}): PlannerUnavailabilityWindow[] {
  const { range } = params
  if (!(range.start < range.end)) return []
  const rulesByOwner = groupRulesByOwner(params.rules)
  const windows = new Map<string, PlannerUnavailabilityWindow>()
  const occurrencesBySource: Record<PlannerUnavailabilityWindow['source'], Map<PlannerUnavailabilityRule, Occurrence[]>> = {
    subject: new Map(),
    ruleset: new Map(),
  }

  const occurrencesOf = (rule: PlannerUnavailabilityRule, source: PlannerUnavailabilityWindow['source']): Occurrence[] => {
    const cached = occurrencesBySource[source].get(rule)
    if (cached) return cached
    const occurrences = expandRuleOccurrences(rule, range, source === 'ruleset')
    occurrencesBySource[source].set(rule, occurrences)
    return occurrences
  }

  const collect = (
    subject: PlannerUnavailabilitySubject,
    rules: readonly PlannerUnavailabilityRule[],
    source: PlannerUnavailabilityWindow['source'],
  ) => {
    for (const rule of rules) {
      if (rule.kind !== 'unavailability') continue
      for (const occurrence of occurrencesOf(rule, source)) {
        const key = JSON.stringify([subject.subjectType, subject.subjectId, source, rule.id, occurrence.start.getTime()])
        windows.set(key, {
          subjectType: subject.subjectType,
          subjectId: subject.subjectId,
          start: new Date(occurrence.start),
          end: new Date(occurrence.end),
          timezone: rule.timezone,
          ruleId: rule.id,
          source,
        })
      }
    }
  }

  for (const subject of params.subjects) {
    const ownRules = rulesByOwner.get(ownerKey(subject.subjectType, subject.subjectId)) ?? []
    collect(subject, ownRules, 'subject')
    if (!subject.ruleSetId || ownRules.some((rule) => rule.kind === 'availability')) continue
    collect(subject, rulesByOwner.get(ownerKey(RULE_SET_SUBJECT_TYPE, subject.ruleSetId)) ?? [], 'ruleset')
  }

  return Array.from(windows.values()).sort(compareWindows)
}
