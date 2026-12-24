import type { BookingsOccupancySource } from './sources'

export type BookingsAvailabilityService = {
  listSources(): BookingsOccupancySource[]
}

export type BookingsAvailabilityServiceOptions = {
  sources: ReadonlyArray<BookingsOccupancySource>
  disabledSourceIds?: ReadonlyArray<string>
}

export function createBookingsAvailabilityService(
  options: BookingsAvailabilityServiceOptions,
): BookingsAvailabilityService {
  const disabledSourceIds = new Set(options.disabledSourceIds ?? [])
  const sources = options.sources.filter(
    (source, index, all) =>
      !disabledSourceIds.has(source.id) && all.findIndex((candidate) => candidate.id === source.id) === index,
  )
  return {
    listSources: () => [...sources],
  }
}
