import type { EntityManager } from '@mikro-orm/postgresql'
import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import { asScopedService, defineProcessDiRegistrar } from '@open-mercato/shared/lib/di/process-registrar'
import { createBookingsAvailabilityService, listBookingsOccupancySources } from './lib/availability'
import { createBookingsPrivacyHandler } from './lib/privacy'

export function register(container: AppContainer): void {
  container.register({
    bookingsPrivacyHandler: asScopedService((scope) =>
      createBookingsPrivacyHandler({ em: scope.resolve<EntityManager>('em') }),
    ),
    bookingsAvailabilityService: asScopedService(() =>
      createBookingsAvailabilityService({ sources: listBookingsOccupancySources() }),
    ),
  })
}

export default { register }

defineProcessDiRegistrar(register)
