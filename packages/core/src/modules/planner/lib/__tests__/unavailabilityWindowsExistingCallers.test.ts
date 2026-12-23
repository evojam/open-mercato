import { getMergedAvailabilityWindows, type AvailabilityRuleLike } from '../availabilityMerge'
import { DefaultPlannerAvailabilityService } from '../../services/plannerAvailabilityService'

const timezone = 'Europe/Warsaw'
const range = { start: new Date('2026-03-27T00:00:00Z'), end: new Date('2026-03-31T00:00:00Z') }
const rules: AvailabilityRuleLike[] = [
  { id: 'hours', rrule: 'DTSTART:20260302T080000Z\nDURATION:PT8H\nRRULE:FREQ=DAILY', timezone, exdates: ['2026-03-28'] },
  { id: 'lunch', rrule: 'DTSTART:20260302T110000Z\nDURATION:PT1H\nRRULE:FREQ=DAILY', timezone, kind: 'unavailability' },
  { id: 'closed', rrule: 'DTSTART:20260329T230000Z\nDURATION:PT24H\nRRULE:FREQ=DAILY;COUNT=1', timezone, kind: 'unavailability' },
  { id: 'extra', rrule: 'DTSTART:20260327T180000Z\nDURATION:PT2H\nRRULE:FREQ=WEEKLY;COUNT=1', timezone },
  { id: 'unreadable', rrule: 'DTSTART:20260327T180000Z\nDURATION:PT2H\nRRULE:FREQ=MONTHLY', timezone },
]

function brief(window: { start: Date; end: Date; ruleId?: string }) {
  return `${window.ruleId} ${window.start.toISOString()} ${window.end.toISOString()}`
}

describe('existing callers of the planner availability merge', () => {
  it('returns the same windows as before without respectTimezone', () => {
    expect(getMergedAvailabilityWindows({ rules, range }).map(brief)).toEqual([
      'hours 2026-03-27T08:00:00.000Z 2026-03-27T11:00:00.000Z',
      'hours 2026-03-27T12:00:00.000Z 2026-03-27T16:00:00.000Z',
      'extra 2026-03-27T18:00:00.000Z 2026-03-27T20:00:00.000Z',
      'hours 2026-03-30T08:00:00.000Z 2026-03-30T11:00:00.000Z',
      'hours 2026-03-30T12:00:00.000Z 2026-03-30T16:00:00.000Z',
    ])
  })

  it('returns the same windows as before with respectTimezone', () => {
    expect(getMergedAvailabilityWindows({ rules, range, respectTimezone: true }).map(brief)).toEqual([
      'hours 2026-03-27T08:00:00.000Z 2026-03-27T11:00:00.000Z',
      'hours 2026-03-27T12:00:00.000Z 2026-03-27T16:00:00.000Z',
      'extra 2026-03-27T18:00:00.000Z 2026-03-27T20:00:00.000Z',
      'hours 2026-03-29T07:00:00.000Z 2026-03-29T10:00:00.000Z',
      'hours 2026-03-29T11:00:00.000Z 2026-03-29T15:00:00.000Z',
    ])
  })

  it('keeps the availability service to its one method, delegating to the merge', () => {
    expect(Object.getOwnPropertyNames(DefaultPlannerAvailabilityService.prototype).sort())
      .toEqual(['constructor', 'getMergedAvailabilityWindows'])
    const service = new DefaultPlannerAvailabilityService()
    expect(Object.keys(service)).toEqual([])
    for (const respectTimezone of [undefined, false, true]) {
      expect(service.getMergedAvailabilityWindows({ rules, range, respectTimezone }).map(brief))
        .toEqual(getMergedAvailabilityWindows({ rules, range, respectTimezone }).map(brief))
    }
  })
})
