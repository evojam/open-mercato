import { getMergedAvailabilityWindows, parseRrule, shouldExcludeOccurrence } from '../availabilityMerge'
import {
  expandUnavailabilityWindows,
  type PlannerUnavailabilityRule,
  type PlannerUnavailabilitySubject,
  type PlannerUnavailabilityWindow,
} from '../unavailabilityWindows'

const utc = (value: string) => new Date(value)
const june = { start: utc('2026-06-01T00:00:00Z'), end: utc('2026-06-08T00:00:00Z') }
const excavator: PlannerUnavailabilitySubject = { subjectType: 'resource', subjectId: 'excavator', ruleSetId: 'yard' }

function rule(input: Partial<PlannerUnavailabilityRule> & Pick<PlannerUnavailabilityRule, 'id' | 'rrule'>): PlannerUnavailabilityRule {
  return {
    subjectType: 'resource',
    subjectId: 'excavator',
    kind: 'unavailability',
    exdates: [],
    timezone: 'UTC',
    ...input,
  }
}

function oneOff(dtStart: string, duration: string): string {
  return `DTSTART:${dtStart}\nDURATION:${duration}\nRRULE:FREQ=DAILY;COUNT=1`
}

function brief(window: PlannerUnavailabilityWindow) {
  return {
    subject: `${window.subjectType}:${window.subjectId}`,
    start: window.start.toISOString(),
    end: window.end.toISOString(),
    ruleId: window.ruleId,
    source: window.source,
  }
}

function expand(
  rules: PlannerUnavailabilityRule[],
  subjects: PlannerUnavailabilitySubject[] = [excavator],
  range = june,
) {
  return expandUnavailabilityWindows({ range, subjects, rules }).map(brief)
}

const ownInspection = rule({ id: 'inspection', rrule: oneOff('20260602T080000Z', 'PT2H') })
const yardMaintenance = rule({
  id: 'yard-maintenance',
  subjectType: 'ruleset',
  subjectId: 'yard',
  rrule: 'DTSTART:20260504T060000Z\nDURATION:PT4H\nRRULE:FREQ=WEEKLY',
})
const inspectionWindow = {
  subject: 'resource:excavator',
  start: '2026-06-02T08:00:00.000Z',
  end: '2026-06-02T10:00:00.000Z',
  ruleId: 'inspection',
  source: 'subject',
}
const maintenanceWindow = {
  subject: 'resource:excavator',
  start: '2026-06-01T06:00:00.000Z',
  end: '2026-06-01T10:00:00.000Z',
  ruleId: 'yard-maintenance',
  source: 'ruleset',
}

describe('expandUnavailabilityWindows precedence', () => {
  it('returns windows from the own unavailability rules of a subject', () => {
    expect(expand([ownInspection], [{ subjectType: 'resource', subjectId: 'excavator' }])).toEqual([inspectionWindow])
  })

  it('returns the windows of the schedule when the subject has no rule of its own', () => {
    expect(expand([yardMaintenance])).toEqual([maintenanceWindow])
  })

  it('keeps the windows of the schedule for a subject with only own unavailability rules', () => {
    expect(expand([ownInspection, yardMaintenance])).toEqual([maintenanceWindow, inspectionWindow])
  })

  it('switches the schedule off when the subject has an own availability rule', () => {
    const ownHours = rule({
      id: 'own-hours',
      kind: 'availability',
      rrule: 'DTSTART:20260504T070000Z\nDURATION:PT8H\nRRULE:FREQ=WEEKLY',
    })
    expect(expand([ownInspection, ownHours, yardMaintenance])).toEqual([inspectionWindow])
  })

  it('switches the schedule off even when the own availability rule cannot be parsed', () => {
    const brokenHours = rule({ id: 'broken-hours', kind: 'availability', rrule: 'not a rule' })
    expect(expand([brokenHours, yardMaintenance])).toEqual([])
  })

  it('never turns an availability rule into a window', () => {
    const scheduleHours = rule({
      id: 'yard-hours',
      subjectType: 'ruleset',
      subjectId: 'yard',
      kind: 'availability',
      rrule: 'DTSTART:20260504T070000Z\nDURATION:PT8H\nRRULE:FREQ=WEEKLY',
    })
    expect(expand([scheduleHours])).toEqual([])
  })

  it('ignores the schedule of a subject that passes none', () => {
    expect(expand([ownInspection, yardMaintenance], [{ subjectType: 'resource', subjectId: 'excavator', ruleSetId: null }]))
      .toEqual([inspectionWindow])
  })

  it('gives no window for a subject with no schedule and no rules', () => {
    expect(expand([], [{ subjectType: 'resource', subjectId: 'excavator' }])).toEqual([])
    expect(expand([yardMaintenance], [{ subjectType: 'resource', subjectId: 'crane' }])).toEqual([])
  })

  it('ignores a rule of a subject that was not asked about', () => {
    const foreign = [
      rule({ id: 'other-resource', subjectId: 'crane', rrule: oneOff('20260602T080000Z', 'PT2H') }),
      rule({ id: 'other-type', subjectType: 'member', rrule: oneOff('20260602T080000Z', 'PT2H') }),
      rule({ id: 'other-schedule', subjectType: 'ruleset', subjectId: 'depot', rrule: oneOff('20260602T080000Z', 'PT2H') }),
    ]
    expect(expand(foreign)).toEqual([])
  })

  it('expands a subject type other than member and resource like any other', () => {
    const vehicle: PlannerUnavailabilitySubject = { subjectType: 'vehicle', subjectId: 'van', ruleSetId: 'yard' }
    const service = rule({ id: 'service', subjectType: 'vehicle', subjectId: 'van', rrule: oneOff('20260603T000000Z', 'PT24H') })
    expect(expand([service, yardMaintenance], [vehicle])).toEqual([
      { ...maintenanceWindow, subject: 'vehicle:van' },
      { subject: 'vehicle:van', start: '2026-06-03T00:00:00.000Z', end: '2026-06-04T00:00:00.000Z', ruleId: 'service', source: 'subject' },
    ])
  })

  it('gives every subject of one schedule its own windows', () => {
    const crane: PlannerUnavailabilitySubject = { subjectType: 'resource', subjectId: 'crane', ruleSetId: 'yard' }
    expect(expand([yardMaintenance], [excavator, crane])).toEqual([
      { ...maintenanceWindow, subject: 'resource:crane' },
      maintenanceWindow,
    ])
  })
})

describe('expandUnavailabilityWindows one-off rules', () => {
  it('keeps the stored start and duration of a leave day instead of snapping it to a calendar day', () => {
    const leave = rule({
      id: 'leave',
      subjectType: 'member',
      subjectId: 'anna',
      timezone: 'Europe/Warsaw',
      rrule: oneOff('20260602T000000Z', 'PT24H'),
    })
    const formEntry = rule({
      id: 'form-entry',
      subjectType: 'member',
      subjectId: 'anna',
      timezone: 'Europe/Warsaw',
      rrule: oneOff('20260603T220000Z', 'PT24H'),
    })
    const dentist = rule({
      id: 'dentist',
      subjectType: 'member',
      subjectId: 'anna',
      timezone: 'Europe/Warsaw',
      rrule: oneOff('20260605T213000Z', 'PT1H30M'),
    })
    expect(expand([leave, formEntry, dentist], [{ subjectType: 'member', subjectId: 'anna' }])).toEqual([
      { subject: 'member:anna', start: '2026-06-02T00:00:00.000Z', end: '2026-06-03T00:00:00.000Z', ruleId: 'leave', source: 'subject' },
      { subject: 'member:anna', start: '2026-06-03T22:00:00.000Z', end: '2026-06-04T22:00:00.000Z', ruleId: 'form-entry', source: 'subject' },
      { subject: 'member:anna', start: '2026-06-05T21:30:00.000Z', end: '2026-06-05T23:00:00.000Z', ruleId: 'dentist', source: 'subject' },
    ])
  })

  it('gives one three-day window for a three-day one-off rule', () => {
    const overhaul = rule({ id: 'overhaul', timezone: 'Europe/Warsaw', rrule: oneOff('20260601T220000Z', 'PT72H') })
    expect(expand([overhaul])).toEqual([
      { subject: 'resource:excavator', start: '2026-06-01T22:00:00.000Z', end: '2026-06-04T22:00:00.000Z', ruleId: 'overhaul', source: 'subject' },
    ])
  })

  it('returns a rule anchored the pre-#8110 way exactly as it is stored', () => {
    const serverMidnight = rule({ id: 'legacy', timezone: 'Europe/Warsaw', rrule: oneOff('20260602T040000Z', 'PT24H') })
    const [window] = expandUnavailabilityWindows({ range: june, subjects: [excavator], rules: [serverMidnight] })
    expect(brief(window)).toEqual({
      subject: 'resource:excavator',
      start: '2026-06-02T04:00:00.000Z',
      end: '2026-06-03T04:00:00.000Z',
      ruleId: 'legacy',
      source: 'subject',
    })
    expect(window.timezone).toBe('Europe/Warsaw')
  })

  it('expands a one-off rule of a schedule too', () => {
    const closure = rule({ id: 'closure', subjectType: 'ruleset', subjectId: 'yard', rrule: oneOff('20260604T000000Z', 'PT24H') })
    expect(expand([closure])).toEqual([
      { subject: 'resource:excavator', start: '2026-06-04T00:00:00.000Z', end: '2026-06-05T00:00:00.000Z', ruleId: 'closure', source: 'ruleset' },
    ])
  })

  it('returns a window that overlaps the range unclipped and treats the range as half-open', () => {
    const range = { start: utc('2026-06-02T00:00:00Z'), end: utc('2026-06-03T00:00:00Z') }
    const rules = [
      rule({ id: 'ends-at-range-start', rrule: oneOff('20260601T000000Z', 'PT24H') }),
      rule({ id: 'starts-at-range-end', rrule: oneOff('20260603T000000Z', 'PT24H') }),
      rule({ id: 'straddles', rrule: oneOff('20260601T120000Z', 'PT72H') }),
    ]
    expect(expand(rules, [excavator], range)).toEqual([
      { subject: 'resource:excavator', start: '2026-06-01T12:00:00.000Z', end: '2026-06-04T12:00:00.000Z', ruleId: 'straddles', source: 'subject' },
    ])
  })

  it('honours an excluded instant of a one-off rule', () => {
    const cancelled = rule({ id: 'cancelled', rrule: oneOff('20260602T080000Z', 'PT2H'), exdates: ['2026-06-02T08:00:00.000Z'] })
    expect(expand([cancelled])).toEqual([])
  })
})

describe('expandUnavailabilityWindows time zones', () => {
  const auckland = 'Pacific/Auckland'
  const christmas = { start: utc('2026-12-22T11:00:00Z'), end: utc('2026-12-25T11:00:00Z') }

  it('matches a date-only excluded date of a one-off rule on the day of the zone of the rule', () => {
    const morning = (exdates: string[], timezone = auckland) =>
      rule({ id: 'morning', timezone, exdates, rrule: oneOff('20261223T200000Z', 'PT3H') })
    const window = { subject: 'resource:excavator', start: '2026-12-23T20:00:00.000Z', end: '2026-12-23T23:00:00.000Z', ruleId: 'morning', source: 'subject' }
    expect(expand([morning(['2026-12-24'])], [excavator], christmas)).toEqual([])
    expect(expand([morning(['2026-12-23'])], [excavator], christmas)).toEqual([window])
    expect(expand([morning(['2026-12-23'], 'UTC')], [excavator], christmas)).toEqual([])
    expect(expand([morning(['2026-12-24'], 'UTC')], [excavator], christmas)).toEqual([window])
  })

  it('matches a date-only excluded date of a repeating rule on the day of the zone of the rule', () => {
    const daily = rule({
      id: 'daily',
      timezone: auckland,
      exdates: ['2026-12-24'],
      rrule: 'DTSTART:20261220T200000Z\nDURATION:PT1H\nRRULE:FREQ=DAILY',
    })
    expect(expand([daily], [excavator], christmas)).toEqual([
      { subject: 'resource:excavator', start: '2026-12-22T20:00:00.000Z', end: '2026-12-22T21:00:00.000Z', ruleId: 'daily', source: 'subject' },
      { subject: 'resource:excavator', start: '2026-12-24T20:00:00.000Z', end: '2026-12-24T21:00:00.000Z', ruleId: 'daily', source: 'subject' },
    ])
  })

  it('keeps the local start of a declared-zone recurrence when daylight saving begins', () => {
    const weekly = rule({ id: 'weekly', timezone: 'Europe/Warsaw', rrule: 'DTSTART:20260322T080000Z\nDURATION:PT2H\nRRULE:FREQ=WEEKLY' })
    const range = { start: utc('2026-03-22T00:00:00Z'), end: utc('2026-03-30T00:00:00Z') }
    expect(expand([weekly], [excavator], range)).toEqual([
      { subject: 'resource:excavator', start: '2026-03-22T08:00:00.000Z', end: '2026-03-22T10:00:00.000Z', ruleId: 'weekly', source: 'subject' },
      { subject: 'resource:excavator', start: '2026-03-29T07:00:00.000Z', end: '2026-03-29T09:00:00.000Z', ruleId: 'weekly', source: 'subject' },
    ])
  })

  it('keeps the local start of a declared-zone recurrence when daylight saving ends', () => {
    const weekly = rule({ id: 'weekly', timezone: 'Europe/Warsaw', rrule: 'DTSTART:20261018T070000Z\nDURATION:PT2H\nRRULE:FREQ=WEEKLY' })
    const range = { start: utc('2026-10-18T00:00:00Z'), end: utc('2026-10-26T00:00:00Z') }
    expect(expand([weekly], [excavator], range)).toEqual([
      { subject: 'resource:excavator', start: '2026-10-18T07:00:00.000Z', end: '2026-10-18T09:00:00.000Z', ruleId: 'weekly', source: 'subject' },
      { subject: 'resource:excavator', start: '2026-10-25T08:00:00.000Z', end: '2026-10-25T10:00:00.000Z', ruleId: 'weekly', source: 'subject' },
    ])
  })

  it('expands a full-day declared-zone recurrence to the 23 and 25 hour days of a clock change', () => {
    const closedSundays = (dtStart: string) =>
      rule({ id: 'sundays', timezone: 'Europe/Warsaw', rrule: `DTSTART:${dtStart}\nDURATION:PT24H\nRRULE:FREQ=WEEKLY` })
    expect(expand([closedSundays('20260321T230000Z')], [excavator], { start: utc('2026-03-28T23:00:00Z'), end: utc('2026-03-29T22:00:00Z') }))
      .toEqual([{ subject: 'resource:excavator', start: '2026-03-28T23:00:00.000Z', end: '2026-03-29T22:00:00.000Z', ruleId: 'sundays', source: 'subject' }])
    expect(expand([closedSundays('20261017T220000Z')], [excavator], { start: utc('2026-10-24T22:00:00Z'), end: utc('2026-10-25T23:00:00Z') }))
      .toEqual([{ subject: 'resource:excavator', start: '2026-10-24T22:00:00.000Z', end: '2026-10-25T23:00:00.000Z', ruleId: 'sundays', source: 'subject' }])
  })

  it('reads the weekly rule of a schedule as a template and the own rule of a subject from its anchor', () => {
    const rrule = 'DTSTART:20261006T070000Z\nDURATION:PT4H\nRRULE:FREQ=WEEKLY;BYDAY=TU'
    const range = { start: utc('2026-09-29T07:15:00Z'), end: utc('2026-09-29T10:00:00Z') }
    const onSchedule = rule({ id: 'tuesdays', subjectType: 'ruleset', subjectId: 'yard', timezone: 'Europe/Warsaw', rrule })
    const onSubject = rule({ id: 'tuesdays', timezone: 'Europe/Warsaw', rrule })
    expect(expand([onSchedule], [excavator], range)).toEqual([
      { subject: 'resource:excavator', start: '2026-09-29T07:00:00.000Z', end: '2026-09-29T11:00:00.000Z', ruleId: 'tuesdays', source: 'ruleset' },
    ])
    expect(expand([onSubject], [excavator], range)).toEqual([])
  })

  it.each([
    ['an empty zone', ''],
    ['an unresolvable zone', 'Europe/Warszawa'],
  ])('expands a rule with %s in UTC and returns the zone as stored', (_label, timezone) => {
    const weekly = rule({ id: 'weekly', timezone, rrule: 'DTSTART:20261018T003000Z\nDURATION:PT1H\nRRULE:FREQ=WEEKLY' })
    const once = rule({ id: 'once', timezone, exdates: ['2026-10-26'], rrule: oneOff('20261025T230000Z', 'PT2H') })
    const windows = expandUnavailabilityWindows({
      range: { start: utc('2026-10-25T00:00:00Z'), end: utc('2026-10-26T03:00:00Z') },
      subjects: [excavator],
      rules: [weekly, once],
    })
    expect(windows.map(brief)).toEqual([
      { subject: 'resource:excavator', start: '2026-10-25T00:30:00.000Z', end: '2026-10-25T01:30:00.000Z', ruleId: 'weekly', source: 'subject' },
      { subject: 'resource:excavator', start: '2026-10-25T23:00:00.000Z', end: '2026-10-26T01:00:00.000Z', ruleId: 'once', source: 'subject' },
    ])
    expect(windows.map((window) => window.timezone)).toEqual([timezone, timezone])
  })
})

describe('expandUnavailabilityWindows parser parity', () => {
  it('expands FREQ=WEEKLY;COUNT=1 by the repeating path and gives its single occurrence', () => {
    const single = rule({ id: 'single', rrule: 'DTSTART:20260602T080000Z\nDURATION:PT2H\nRRULE:FREQ=WEEKLY;COUNT=1' })
    expect(parseRrule(single.rrule)?.repeat).toBe('weekly')
    expect(expand([single])).toEqual([
      { subject: 'resource:excavator', start: '2026-06-02T08:00:00.000Z', end: '2026-06-02T10:00:00.000Z', ruleId: 'single', source: 'subject' },
    ])
    expect(expand([single], [excavator], { start: utc('2026-06-09T00:00:00Z'), end: utc('2026-06-16T00:00:00Z') })).toEqual([])
    expect(expand([{ ...single, subjectType: 'ruleset', subjectId: 'yard' }])).toEqual([
      { subject: 'resource:excavator', start: '2026-06-02T08:00:00.000Z', end: '2026-06-02T10:00:00.000Z', ruleId: 'single', source: 'ruleset' },
    ])
  })

  it('resolves FREQ=WEEKLY;COUNT=1 through the zoned recurrence of planner, unlike a one-off rule', () => {
    const range = { start: utc('2026-10-24T22:00:00Z'), end: utc('2026-10-25T04:00:00Z') }
    const repeatedHour = 'DTSTART:20261025T013000Z\nDURATION:PT1H\nRRULE:FREQ='
    const weeklyOnce = rule({ id: 'weekly-once', timezone: 'Europe/Warsaw', rrule: `${repeatedHour}WEEKLY;COUNT=1` })
    const dailyOnce = rule({ id: 'daily-once', timezone: 'Europe/Warsaw', rrule: `${repeatedHour}DAILY;COUNT=1` })
    const viaPlanner = getMergedAvailabilityWindows({
      rules: [{ id: weeklyOnce.id, rrule: weeklyOnce.rrule, timezone: weeklyOnce.timezone, kind: 'availability' }],
      range,
      respectTimezone: true,
    })
    expect(viaPlanner.map(({ start, end }) => [start.toISOString(), end.toISOString()]))
      .toEqual([['2026-10-25T00:30:00.000Z', '2026-10-25T02:30:00.000Z']])
    expect(expand([weeklyOnce, dailyOnce], [excavator], range)).toEqual([
      { subject: 'resource:excavator', start: '2026-10-25T00:30:00.000Z', end: '2026-10-25T02:30:00.000Z', ruleId: 'weekly-once', source: 'subject' },
      { subject: 'resource:excavator', start: '2026-10-25T01:30:00.000Z', end: '2026-10-25T02:30:00.000Z', ruleId: 'daily-once', source: 'subject' },
    ])
  })

  it.each([
    ['no DTSTART', 'DURATION:PT2H\nRRULE:FREQ=DAILY;COUNT=1'],
    ['no DURATION', 'DTSTART:20260602T080000Z\nRRULE:FREQ=DAILY;COUNT=1'],
    ['no frequency', 'DTSTART:20260602T080000Z\nDURATION:PT2H'],
    ['another frequency', 'DTSTART:20260602T080000Z\nDURATION:PT2H\nRRULE:FREQ=MONTHLY'],
    ['an impossible date', 'DTSTART:20261340T080000Z\nDURATION:PT2H\nRRULE:FREQ=DAILY;COUNT=1'],
    ['an empty string', ''],
  ])('gives no window and no error for a rule with %s', (_label, rrule) => {
    expect(parseRrule(rrule)).toBeNull()
    expect(expand([rule({ id: 'unreadable', rrule }), ownInspection])).toEqual([inspectionWindow])
  })

  it('reads DTSTART as UTC with or without Z and applies the one-minute minimum duration', () => {
    const withoutZ = rule({ id: 'without-z', rrule: 'DTSTART:20260602T080000\nDURATION:PT0M\nRRULE:FREQ=DAILY;COUNT=1' })
    expect(expand([withoutZ])).toEqual([
      { subject: 'resource:excavator', start: '2026-06-02T08:00:00.000Z', end: '2026-06-02T08:01:00.000Z', ruleId: 'without-z', source: 'subject' },
    ])
  })

  it('exports the exclusion helper of planner with its zone-aware day match', () => {
    const start = utc('2026-12-23T20:00:00Z')
    expect(shouldExcludeOccurrence(start, ['2026-12-24'], 'Pacific/Auckland')).toBe(true)
    expect(shouldExcludeOccurrence(start, ['2026-12-24'])).toBe(false)
    expect(shouldExcludeOccurrence(start, ['2026-12-23T20:00:00Z'], 'Pacific/Auckland')).toBe(true)
  })
})

describe('expandUnavailabilityWindows result shape', () => {
  it('carries the zone of the rule as stored, the rule, the source and no reason', () => {
    const stored = {
      ...rule({ id: 'leave', subjectType: 'member', subjectId: 'anna', timezone: 'Europe/Warsaw', rrule: oneOff('20260602T000000Z', 'PT24H') }),
      note: 'private',
      unavailabilityReasonValue: 'sick leave',
    }
    const windows = expandUnavailabilityWindows({
      range: june,
      subjects: [{ subjectType: 'member', subjectId: 'anna' }],
      rules: [stored],
    })
    expect(windows).toEqual([{
      subjectType: 'member',
      subjectId: 'anna',
      start: utc('2026-06-02T00:00:00Z'),
      end: utc('2026-06-03T00:00:00Z'),
      timezone: 'Europe/Warsaw',
      ruleId: 'leave',
      source: 'subject',
    }])
    expect(Object.keys(windows[0]).sort()).toEqual(['end', 'ruleId', 'source', 'start', 'subjectId', 'subjectType', 'timezone'])
  })

  it('returns flat, unmerged windows sorted by subject and then by start', () => {
    const rules = [
      rule({ id: 'late', subjectType: 'member', subjectId: 'zoe', rrule: oneOff('20260603T080000Z', 'PT4H') }),
      rule({ id: 'overlapping', subjectType: 'member', subjectId: 'zoe', rrule: oneOff('20260603T090000Z', 'PT1H') }),
      rule({ id: 'early', subjectType: 'member', subjectId: 'zoe', rrule: oneOff('20260601T080000Z', 'PT1H') }),
      rule({ id: 'adam', subjectType: 'member', subjectId: 'adam', rrule: oneOff('20260605T080000Z', 'PT1H') }),
      ownInspection,
    ]
    const subjects = [
      excavator,
      { subjectType: 'member', subjectId: 'zoe' },
      { subjectType: 'member', subjectId: 'adam' },
    ]
    expect(expand(rules, subjects).map(({ subject, ruleId }) => `${subject}/${ruleId}`)).toEqual([
      'member:adam/adam',
      'member:zoe/early',
      'member:zoe/late',
      'member:zoe/overlapping',
      'resource:excavator/inspection',
    ])
  })

  it('gives one window per occurrence when a subject or a rule is passed twice', () => {
    expect(expand([ownInspection, ownInspection, yardMaintenance, yardMaintenance], [excavator, { ...excavator }]))
      .toEqual([maintenanceWindow, inspectionWindow])
  })

  it('is pure: the same input gives the same windows and nothing passed in is changed', () => {
    const rules = [ownInspection, yardMaintenance].map((entry) => Object.freeze({ ...entry, exdates: Object.freeze([...entry.exdates]) as string[] }))
    const subjects = [Object.freeze({ ...excavator })]
    const range = Object.freeze({ start: utc('2026-06-01T00:00:00Z'), end: utc('2026-06-08T00:00:00Z') })
    const first = expandUnavailabilityWindows({ range, subjects, rules })
    const second = expandUnavailabilityWindows({ range, subjects, rules })
    expect(second).toEqual(first)
    expect(first.map(brief)).toEqual([maintenanceWindow, inspectionWindow])
    expect(range.start.toISOString()).toBe('2026-06-01T00:00:00.000Z')
  })

  it('returns no window for no subjects', () => {
    expect(expand([ownInspection, yardMaintenance], [])).toEqual([])
  })

  it.each([
    ['an empty range at a point inside a window', '2026-06-02T09:00:00Z', '2026-06-02T09:00:00Z'],
    ['a reversed range around a window', '2026-06-02T09:30:00Z', '2026-06-02T08:30:00Z'],
    ['a reversed range of whole weeks', '2026-06-08T00:00:00Z', '2026-06-01T00:00:00Z'],
    ['an invalid start', 'not a date', '2026-06-08T00:00:00Z'],
    ['an invalid end', '2026-06-01T00:00:00Z', 'not a date'],
    ['two invalid dates', 'not a date', 'not a date'],
  ])('returns no window for %s, for one-off and repeating rules alike', (_label, start, end) => {
    const range = { start: utc(start), end: utc(end) }
    const daily = (input: Partial<PlannerUnavailabilityRule>) =>
      rule({ id: 'daily', rrule: 'DTSTART:20260501T080000Z\nDURATION:PT2H\nRRULE:FREQ=DAILY', ...input })
    const repeating = [
      daily({ id: 'own-utc' }),
      daily({ id: 'own-zoned', timezone: 'Europe/Warsaw' }),
      daily({ id: 'yard-utc', subjectType: 'ruleset', subjectId: 'yard' }),
      daily({ id: 'yard-zoned', subjectType: 'ruleset', subjectId: 'yard', timezone: 'Europe/Warsaw' }),
    ]
    expect(expand([ownInspection], [excavator], range)).toEqual([])
    expect(expand(repeating, [excavator], range)).toEqual([])
    expect(expand([ownInspection, ...repeating], [excavator], range)).toEqual([])
  })

  it('still returns the windows around a point once the range has a length', () => {
    const range = { start: utc('2026-06-02T09:00:00Z'), end: utc('2026-06-02T09:00:00.001Z') }
    const daily = rule({ id: 'daily', rrule: 'DTSTART:20260501T080000Z\nDURATION:PT2H\nRRULE:FREQ=DAILY' })
    expect(expand([ownInspection, daily], [excavator], range).map(({ ruleId }) => ruleId)).toEqual(['daily', 'inspection'])
  })

  it('gives every subject of one schedule windows with dates of their own', () => {
    const crane: PlannerUnavailabilitySubject = { subjectType: 'resource', subjectId: 'crane', ruleSetId: 'yard' }
    const [first, second] = expandUnavailabilityWindows({ range: june, subjects: [excavator, crane], rules: [yardMaintenance] })
    expect(first.start).toEqual(second.start)
    expect(first.start).not.toBe(second.start)
    expect(first.end).not.toBe(second.end)
    first.start.setUTCFullYear(2000)
    expect(second.start.toISOString()).toBe('2026-06-01T06:00:00.000Z')
  })

  it('reads one rule as a template on a schedule and from its anchor on a subject within one call', () => {
    const rrule = 'DTSTART:20261006T070000Z\nDURATION:PT4H\nRRULE:FREQ=WEEKLY;BYDAY=TU'
    const range = { start: utc('2026-09-29T07:15:00Z'), end: utc('2026-09-29T10:00:00Z') }
    const tuesdays = rule({ id: 'tuesdays', subjectType: 'ruleset', subjectId: 'yard', timezone: 'Europe/Warsaw', rrule })
    const subjects = [
      { subjectType: 'ruleset', subjectId: 'yard' },
      excavator,
      { subjectType: 'resource', subjectId: 'crane', ruleSetId: 'yard' },
    ]
    expect(expand([tuesdays], subjects, range).map(({ subject, source }) => `${subject}/${source}`)).toEqual([
      'resource:crane/ruleset',
      'resource:excavator/ruleset',
    ])
  })
})
