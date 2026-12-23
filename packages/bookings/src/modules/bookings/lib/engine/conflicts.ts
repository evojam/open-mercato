import type { DateRange, InstantRange } from '../time/types'
import type { ConflictMode } from './conflictPolicy'
import { intersectDateRanges } from './intervals'
import { compareText } from './order'

export type ConflictKind = 'overlap' | 'unavailability'

export type ConflictSeverity = 'warning' | 'blocking'

export type OverlapOther = {
  type: 'booking'
  bookingId: string
  targetId: string
  sameTarget: boolean
}

export type UnavailabilityOther = {
  type: 'window'
  ruleId: string
  dates: DateRange
  instants: InstantRange
}

export type Conflict = {
  kind: ConflictKind
  subjectId: string
  window: DateRange
  other: OverlapOther | UnavailabilityOther | null
  severity: ConflictSeverity
  source?: string
  unknown?: true
}

export type OverlapLabel = 'needed_at_several_targets' | 'booked_twice_for_target'

export type BookingUnderCheck = {
  bookingId: string | null
  targetId: string
  dates: DateRange
  subjectIds: ReadonlyArray<string>
}

export type SubjectOccupancy = {
  bookingId: string
  targetId: string
  subjectId: string
  dates: DateRange
}

export type SubjectUnavailability = {
  subjectId: string
  ruleId: string
  dates: DateRange
  instants: InstantRange
  source?: string
}

export type DetectConflictsInput = {
  booking: BookingUnderCheck
  occupancies: ReadonlyArray<SubjectOccupancy>
  unavailability: ReadonlyArray<SubjectUnavailability>
  unreadableSubjectIds: ReadonlyArray<string>
  mode: ConflictMode
}

const CONFLICT_RANK: Record<OverlapLabel | 'unavailability', number> = {
  needed_at_several_targets: 0,
  booked_twice_for_target: 1,
  unavailability: 2,
}

export function overlapSeverity(mode: ConflictMode): ConflictSeverity {
  return mode === 'reject' ? 'blocking' : 'warning'
}

export function overlapLabel(conflict: Conflict): OverlapLabel | null {
  if (conflict.kind !== 'overlap' || conflict.other?.type !== 'booking') return null
  return conflict.other.sameTarget ? 'booked_twice_for_target' : 'needed_at_several_targets'
}

function conflictRank(conflict: Conflict): number {
  return CONFLICT_RANK[overlapLabel(conflict) ?? 'unavailability']
}

function compareConflicts(first: Conflict, second: Conflict): number {
  return (
    conflictRank(first) - conflictRank(second) ||
    compareText(first.subjectId, second.subjectId) ||
    compareText(first.window.from, second.window.from)
  )
}

function detectOverlaps(input: DetectConflictsInput, subjectIds: ReadonlySet<string>): Conflict[] {
  const conflicts: Conflict[] = []
  for (const occupancy of input.occupancies) {
    if (!subjectIds.has(occupancy.subjectId)) continue
    if (input.booking.bookingId !== null && occupancy.bookingId === input.booking.bookingId) continue
    const shared = intersectDateRanges(input.booking.dates, occupancy.dates)
    if (!shared) continue
    conflicts.push({
      kind: 'overlap',
      subjectId: occupancy.subjectId,
      window: shared,
      other: {
        type: 'booking',
        bookingId: occupancy.bookingId,
        targetId: occupancy.targetId,
        sameTarget: occupancy.targetId === input.booking.targetId,
      },
      severity: overlapSeverity(input.mode),
    })
  }
  return conflicts
}

function detectUnavailability(input: DetectConflictsInput, subjectIds: ReadonlySet<string>): Conflict[] {
  const unreadable = new Set(input.unreadableSubjectIds)
  const conflicts: Conflict[] = []
  for (const window of input.unavailability) {
    if (!subjectIds.has(window.subjectId) || unreadable.has(window.subjectId)) continue
    const shared = intersectDateRanges(input.booking.dates, window.dates)
    if (!shared) continue
    conflicts.push({
      kind: 'unavailability',
      subjectId: window.subjectId,
      window: shared,
      other: { type: 'window', ruleId: window.ruleId, dates: window.dates, instants: window.instants },
      severity: 'warning',
      ...(window.source ? { source: window.source } : {}),
    })
  }
  for (const subjectId of subjectIds) {
    if (!unreadable.has(subjectId)) continue
    conflicts.push({
      kind: 'unavailability',
      subjectId,
      window: input.booking.dates,
      other: null,
      severity: 'warning',
      unknown: true,
    })
  }
  return conflicts
}

export function detectConflicts(input: DetectConflictsInput): Conflict[] {
  const subjectIds = new Set(input.booking.subjectIds)
  return [...detectOverlaps(input, subjectIds), ...detectUnavailability(input, subjectIds)].sort(compareConflicts)
}

export function refusesWrite(conflicts: ReadonlyArray<Conflict>): boolean {
  return conflicts.some((conflict) => conflict.severity === 'blocking')
}
