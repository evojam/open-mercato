import { createLogger } from '@open-mercato/shared/lib/logger'

const logger = createLogger('bookings').child({ component: 'availability' })

export const OCCUPANCY_SOURCE_SEVERITIES = ['warning', 'blocking'] as const

export type BookingsOccupancySourceSeverity = (typeof OCCUPANCY_SOURCE_SEVERITIES)[number]

export type BookingsOccupancySource = {
  id: string
  kind: string
  severity: BookingsOccupancySourceSeverity
}

export const UNAVAILABILITY_SOURCE_ID = 'unavailability'
export const WORKING_HOURS_SOURCE_ID = 'working_hours'

const BUILT_IN_SOURCE_IDS: ReadonlySet<string> = new Set([UNAVAILABILITY_SOURCE_ID, WORKING_HOURS_SOURCE_ID])

const ALWAYS_IN_USE_SOURCE_IDS: ReadonlySet<string> = new Set([UNAVAILABILITY_SOURCE_ID])

const BUILT_IN_SOURCES: ReadonlyArray<BookingsOccupancySource> = [
  { id: UNAVAILABILITY_SOURCE_ID, kind: 'unavailability', severity: 'warning' },
]

const REGISTRY_KEY = Symbol.for('open-mercato.bookings.occupancy-sources')

type SourceRegistryState = {
  sources: Map<string, BookingsOccupancySource>
  reportedBuiltInIds: Set<string>
}

type SourceRegistryHolder = typeof globalThis & {
  [REGISTRY_KEY]?: SourceRegistryState
}

function sourceRegistry(): SourceRegistryState {
  const holder = globalThis as SourceRegistryHolder
  if (!holder[REGISTRY_KEY]) holder[REGISTRY_KEY] = { sources: new Map(), reportedBuiltInIds: new Set() }
  return holder[REGISTRY_KEY]
}

export function isBuiltInBookingsOccupancySource(sourceId: string): boolean {
  return BUILT_IN_SOURCE_IDS.has(sourceId)
}

export function canSwitchOffBookingsOccupancySource(sourceId: string): boolean {
  return !ALWAYS_IN_USE_SOURCE_IDS.has(sourceId)
}

export function registerBookingsOccupancySource(source: BookingsOccupancySource): void {
  const registry = sourceRegistry()
  if (typeof source?.id !== 'string' || source.id.trim() === '') return
  if (isBuiltInBookingsOccupancySource(source.id)) {
    if (!registry.reportedBuiltInIds.has(source.id)) {
      registry.reportedBuiltInIds.add(source.id)
      logger.error('An occupancy source cannot be registered under a built-in id', { sourceId: source.id })
    }
    return
  }
  if (registry.sources.has(source.id)) return
  registry.sources.set(source.id, source)
}

export function listBookingsOccupancySources(): BookingsOccupancySource[] {
  return [...BUILT_IN_SOURCES, ...sourceRegistry().sources.values()]
}

export function resetBookingsOccupancySourcesForTests(): void {
  const registry = sourceRegistry()
  registry.sources.clear()
  registry.reportedBuiltInIds.clear()
}
