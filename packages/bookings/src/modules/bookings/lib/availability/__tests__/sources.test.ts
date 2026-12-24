import { createBookingsAvailabilityService } from '../service'
import {
  canSwitchOffBookingsOccupancySource,
  isBuiltInBookingsOccupancySource,
  listBookingsOccupancySources,
  registerBookingsOccupancySource,
  resetBookingsOccupancySourcesForTests,
} from '../sources'

describe('bookings occupancy sources', () => {
  beforeEach(() => {
    resetBookingsOccupancySourcesForTests()
  })

  it('always has the unavailability source, which warns and cannot be switched off', () => {
    expect(listBookingsOccupancySources()).toEqual([{ id: 'unavailability', kind: 'unavailability', severity: 'warning' }])
    expect(isBuiltInBookingsOccupancySource('unavailability')).toBe(true)
    expect(canSwitchOffBookingsOccupancySource('unavailability')).toBe(false)
  })

  it('lists a product source after the built-in ones and lets it be switched off', () => {
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'maintenance', severity: 'blocking' })

    expect(listBookingsOccupancySources().map((source) => source.id)).toEqual(['unavailability', 'maintenance'])
    expect(isBuiltInBookingsOccupancySource('maintenance')).toBe(false)
    expect(canSwitchOffBookingsOccupancySource('maintenance')).toBe(true)
  })

  it('keeps the first source registered under an id', () => {
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'maintenance', severity: 'blocking' })
    registerBookingsOccupancySource({ id: 'maintenance', kind: 'other', severity: 'warning' })

    expect(listBookingsOccupancySources()).toContainEqual({ id: 'maintenance', kind: 'maintenance', severity: 'blocking' })
    expect(listBookingsOccupancySources()).toHaveLength(2)
  })

  it.each(['unavailability', 'working_hours'])('never lets a product take the built-in id %s', (id) => {
    registerBookingsOccupancySource({ id, kind: 'product', severity: 'blocking' })
    registerBookingsOccupancySource({ id, kind: 'product', severity: 'blocking' })

    expect(listBookingsOccupancySources()).toEqual([{ id: 'unavailability', kind: 'unavailability', severity: 'warning' }])
  })

  it('ignores a source without an id', () => {
    registerBookingsOccupancySource({ id: '  ', kind: 'product', severity: 'warning' })

    expect(listBookingsOccupancySources()).toHaveLength(1)
  })
})

describe('bookings availability service', () => {
  const sources = [
    { id: 'unavailability', kind: 'unavailability', severity: 'warning' as const },
    { id: 'maintenance', kind: 'maintenance', severity: 'blocking' as const },
    { id: 'maintenance', kind: 'duplicate', severity: 'warning' as const },
  ]

  it('runs each source of its set once', () => {
    expect(createBookingsAvailabilityService({ sources }).listSources()).toEqual(sources.slice(0, 2))
  })

  it('leaves out the sources the application disabled', () => {
    const service = createBookingsAvailabilityService({ sources, disabledSourceIds: ['maintenance'] })

    expect(service.listSources().map((source) => source.id)).toEqual(['unavailability'])
  })

  it('hands out a copy, so a caller cannot change the set', () => {
    const service = createBookingsAvailabilityService({ sources })
    service.listSources().pop()

    expect(service.listSources()).toHaveLength(2)
  })
})
