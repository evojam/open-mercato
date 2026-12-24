export type BookingsSubjectProvider = {
  key: string
}

const REGISTRY_KEY = Symbol.for('open-mercato.bookings.subject-providers')

type ProviderRegistryHolder = typeof globalThis & {
  [REGISTRY_KEY]?: Map<string, BookingsSubjectProvider>
}

function providerRegistry(): Map<string, BookingsSubjectProvider> {
  const holder = globalThis as ProviderRegistryHolder
  if (!holder[REGISTRY_KEY]) holder[REGISTRY_KEY] = new Map()
  return holder[REGISTRY_KEY]
}

export function registerBookingsSubjectProvider(provider: BookingsSubjectProvider): void {
  const registry = providerRegistry()
  if (typeof provider?.key !== 'string' || provider.key.trim() === '' || registry.has(provider.key)) return
  registry.set(provider.key, provider)
}

export function getBookingsSubjectProvider(key: string): BookingsSubjectProvider | undefined {
  return providerRegistry().get(key)
}

export function listBookingsSubjectProviders(): BookingsSubjectProvider[] {
  return [...providerRegistry().values()]
}

export function resetBookingsSubjectProvidersForTests(): void {
  providerRegistry().clear()
}
