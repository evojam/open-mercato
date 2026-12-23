import {
  detectConflicts,
  overlapLabel,
  refusesWrite,
  type BookingUnderCheck,
  type DetectConflictsInput,
  type SubjectOccupancy,
  type SubjectUnavailability,
} from '../conflicts'

const EXCAVATOR = 'subject-excavator'
const DRIVER = 'subject-driver'

const booking: BookingUnderCheck = {
  bookingId: 'booking-new',
  targetId: 'target-site-a',
  dates: { from: '2027-01-11', to: '2027-01-14' },
  subjectIds: [EXCAVATOR, DRIVER],
}

function occupancy(overrides: Partial<SubjectOccupancy> = {}): SubjectOccupancy {
  return {
    bookingId: 'booking-other',
    targetId: 'target-site-b',
    subjectId: EXCAVATOR,
    dates: { from: '2027-01-13', to: '2027-01-16' },
    ...overrides,
  }
}

function leave(overrides: Partial<SubjectUnavailability> = {}): SubjectUnavailability {
  return {
    subjectId: DRIVER,
    ruleId: 'rule-leave',
    dates: { from: '2027-01-12', to: '2027-01-13' },
    instants: { from: new Date('2027-01-12T00:00:00Z'), to: new Date('2027-01-13T00:00:00Z') },
    ...overrides,
  }
}

function detect(overrides: Partial<DetectConflictsInput> = {}) {
  return detectConflicts({
    booking,
    occupancies: [],
    unavailability: [],
    unreadableSubjectIds: [],
    mode: 'advisory',
    ...overrides,
  })
}

describe('overlap of two reservations', () => {
  it('reports the shared days, the subject and the other reservation with its target', () => {
    expect(detect({ occupancies: [occupancy()] })).toEqual([
      {
        kind: 'overlap',
        subjectId: EXCAVATOR,
        window: { from: '2027-01-13', to: '2027-01-14' },
        other: { type: 'booking', bookingId: 'booking-other', targetId: 'target-site-b', sameTarget: false },
        severity: 'warning',
      },
    ])
  })

  it('does not conflict touching reservations', () => {
    expect(detect({ occupancies: [occupancy({ dates: { from: '2027-01-14', to: '2027-01-16' } })] })).toEqual([])
    expect(detect({ occupancies: [occupancy({ dates: { from: '2027-01-08', to: '2027-01-11' } })] })).toEqual([])
  })

  it('conflicts on an overlap of one day', () => {
    expect(detect({ occupancies: [occupancy({ dates: { from: '2027-01-08', to: '2027-01-12' } })] })).toHaveLength(1)
  })

  it('is symmetric: either reservation finds the other with the same shared days', () => {
    const first = { ...booking, bookingId: 'booking-first', subjectIds: [EXCAVATOR] }
    const second = { ...booking, bookingId: 'booking-second', subjectIds: [EXCAVATOR], dates: occupancy().dates }
    const asOccupancy = (source: BookingUnderCheck): SubjectOccupancy => ({
      bookingId: source.bookingId ?? '',
      targetId: source.targetId,
      subjectId: EXCAVATOR,
      dates: source.dates,
    })

    const fromFirst = detect({ booking: first, occupancies: [asOccupancy(second)] })
    const fromSecond = detect({ booking: second, occupancies: [asOccupancy(first)] })

    expect(fromFirst).toHaveLength(1)
    expect(fromSecond).toHaveLength(1)
    expect(fromFirst[0].window).toEqual(fromSecond[0].window)
  })

  it('ignores the reservation itself and reservations of other subjects', () => {
    expect(
      detect({
        occupancies: [
          occupancy({ bookingId: 'booking-new' }),
          occupancy({ subjectId: 'subject-someone-else' }),
        ],
      }),
    ).toEqual([])
  })

  it('checks a reservation that is not saved yet against every other one', () => {
    expect(detect({ booking: { ...booking, bookingId: null }, occupancies: [occupancy()] })).toHaveLength(1)
  })

  it('reports each participant that is double booked', () => {
    const conflicts = detect({ occupancies: [occupancy(), occupancy({ subjectId: DRIVER, bookingId: 'booking-third' })] })

    expect(conflicts.map((conflict) => conflict.subjectId).sort()).toEqual([DRIVER, EXCAVATOR].sort())
  })

  it('labels a subject needed at several targets apart from one booked twice for the same target', () => {
    const elsewhere = detect({ occupancies: [occupancy()] })[0]
    const sameTarget = detect({ occupancies: [occupancy({ targetId: booking.targetId })] })[0]

    expect(elsewhere.kind).toBe('overlap')
    expect(sameTarget.kind).toBe('overlap')
    expect(overlapLabel(elsewhere)).toBe('needed_at_several_targets')
    expect(overlapLabel(sameTarget)).toBe('booked_twice_for_target')
  })
})

describe('a reservation in an unavailability window', () => {
  it('reports the shared days and the window, with no reason', () => {
    const conflicts = detect({ unavailability: [leave()] })

    expect(conflicts).toEqual([
      {
        kind: 'unavailability',
        subjectId: DRIVER,
        window: { from: '2027-01-12', to: '2027-01-13' },
        other: {
          type: 'window',
          ruleId: 'rule-leave',
          dates: { from: '2027-01-12', to: '2027-01-13' },
          instants: { from: new Date('2027-01-12T00:00:00Z'), to: new Date('2027-01-13T00:00:00Z') },
        },
        severity: 'warning',
      },
    ])
    expect(overlapLabel(conflicts[0])).toBeNull()
  })

  it('does not conflict with a window on the day before or on the day the reservation ends', () => {
    expect(detect({ unavailability: [leave({ dates: { from: '2027-01-10', to: '2027-01-11' } })] })).toEqual([])
    expect(detect({ unavailability: [leave({ dates: { from: '2027-01-14', to: '2027-01-15' } })] })).toEqual([])
  })

  it('ignores a window of a subject that does not take part', () => {
    expect(detect({ unavailability: [leave({ subjectId: 'subject-someone-else' })] })).toEqual([])
  })

  it('carries the source of a window that names one', () => {
    expect(detect({ unavailability: [leave({ source: 'unavailability' })] })[0].source).toBe('unavailability')
  })

  it('marks a participant whose windows cannot be read as unknown over the range asked', () => {
    expect(detect({ unreadableSubjectIds: [DRIVER] })).toEqual([
      {
        kind: 'unavailability',
        subjectId: DRIVER,
        window: booking.dates,
        other: null,
        severity: 'warning',
        unknown: true,
      },
    ])
  })

  it('reports unknown once and drops stale windows of a subject that cannot be read', () => {
    const conflicts = detect({ unavailability: [leave()], unreadableSubjectIds: [DRIVER, 'subject-someone-else'] })

    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].unknown).toBe(true)
  })

  it('reports unknown once for a participant listed twice', () => {
    const conflicts = detect({
      booking: { ...booking, subjectIds: [DRIVER, EXCAVATOR, DRIVER, DRIVER] },
      unreadableSubjectIds: [DRIVER, DRIVER],
    })

    expect(conflicts).toEqual([
      { kind: 'unavailability', subjectId: DRIVER, window: booking.dates, other: null, severity: 'warning', unknown: true },
    ])
  })
})

describe('reservations and windows that only touch', () => {
  it('reports nothing for a reservation that ends on the day this one starts, or starts on the day it ends', () => {
    expect(
      detect({
        occupancies: [
          occupancy({ bookingId: 'booking-before', dates: { from: '2027-01-08', to: '2027-01-11' } }),
          occupancy({ bookingId: 'booking-after', dates: { from: '2027-01-14', to: '2027-01-16' } }),
        ],
      }),
    ).toEqual([])
  })

  it('reports nothing for a window that ends on the day this one starts, or starts on the day it ends', () => {
    expect(
      detect({
        unavailability: [
          leave({ ruleId: 'rule-before', dates: { from: '2027-01-08', to: '2027-01-11' } }),
          leave({ ruleId: 'rule-after', dates: { from: '2027-01-14', to: '2027-01-16' } }),
        ],
      }),
    ).toEqual([])
  })

  it('reports one shared day as soon as the ranges meet by a day', () => {
    const conflicts = detect({
      occupancies: [occupancy({ dates: { from: '2027-01-08', to: '2027-01-12' } })],
      unavailability: [leave({ dates: { from: '2027-01-13', to: '2027-01-16' } })],
    })

    expect(conflicts.map((conflict) => conflict.window)).toEqual([
      { from: '2027-01-11', to: '2027-01-12' },
      { from: '2027-01-13', to: '2027-01-14' },
    ])
  })
})

describe('warn or reject', () => {
  it('lets every conflict through under advisory', () => {
    const conflicts = detect({
      occupancies: [occupancy()],
      unavailability: [leave()],
      unreadableSubjectIds: [EXCAVATOR],
    })

    expect(conflicts).toHaveLength(3)
    expect(conflicts.every((conflict) => conflict.severity === 'warning')).toBe(true)
    expect(refusesWrite(conflicts)).toBe(false)
  })

  it('refuses an overlap under reject', () => {
    const conflicts = detect({ occupancies: [occupancy()], mode: 'reject' })

    expect(conflicts[0].severity).toBe('blocking')
    expect(refusesWrite(conflicts)).toBe(true)
  })

  it('only warns for an unavailability under reject', () => {
    const conflicts = detect({ unavailability: [leave()], mode: 'reject' })

    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].severity).toBe('warning')
    expect(refusesWrite(conflicts)).toBe(false)
  })

  it('only warns under reject when the windows cannot be read', () => {
    const conflicts = detect({ unreadableSubjectIds: [DRIVER], mode: 'reject' })

    expect(conflicts[0]).toMatchObject({ kind: 'unavailability', unknown: true, severity: 'warning' })
    expect(refusesWrite(conflicts)).toBe(false)
  })

  it('refuses for the overlap alone when a reservation meets an overlap and a window under reject', () => {
    const conflicts = detect({ occupancies: [occupancy()], unavailability: [leave()], mode: 'reject' })

    expect(conflicts.filter((conflict) => conflict.severity === 'blocking').map((conflict) => conflict.kind)).toEqual([
      'overlap',
    ])
    expect(refusesWrite(conflicts)).toBe(true)
  })

  it('does not refuse a write without conflicts', () => {
    expect(refusesWrite(detect({ mode: 'reject' }))).toBe(false)
  })
})

describe('order of conflicts', () => {
  it('shows several targets first, then the same target, then unavailability', () => {
    const conflicts = detect({
      unavailability: [leave({ subjectId: EXCAVATOR })],
      occupancies: [
        occupancy({ bookingId: 'booking-duplicate', targetId: booking.targetId }),
        occupancy({ bookingId: 'booking-elsewhere' }),
      ],
    })

    expect(conflicts.map((conflict) => overlapLabel(conflict) ?? conflict.kind)).toEqual([
      'needed_at_several_targets',
      'booked_twice_for_target',
      'unavailability',
    ])
  })

  it('orders subjects and days by plain code-unit comparison, the same on every installation', () => {
    const subjectIds = ['subject-a', 'subject-B', 'subject-ä', 'subject-Z']
    const conflicts = detect({
      booking: { ...booking, subjectIds },
      unreadableSubjectIds: subjectIds,
      unavailability: [],
    })

    expect(conflicts.map((conflict) => conflict.subjectId)).toEqual(['subject-B', 'subject-Z', 'subject-a', 'subject-ä'])

    const sameSubject = detect({
      occupancies: [
        occupancy({ bookingId: 'booking-late', dates: { from: '2027-01-13', to: '2027-01-14' } }),
        occupancy({ bookingId: 'booking-early', dates: { from: '2027-01-10', to: '2027-01-12' } }),
      ],
    })

    expect(sameSubject.map((conflict) => conflict.window.from)).toEqual(['2027-01-11', '2027-01-13'])
  })
})
