import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { reportTelemetryError } from '@open-mercato/shared/lib/telemetry/runtime'
import { BOOKINGS_MODULE_ID, registerBookingsRetentionSchedule } from './lib/retention'

const logger = createLogger(BOOKINGS_MODULE_ID)

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    admin: ['bookings.*'],
    employee: ['bookings.view'],
  },

  async seedDefaults({ container, tenantId }) {
    try {
      await registerBookingsRetentionSchedule(container)
    } catch (error) {
      logger.warn('Failed to register the bookings retention schedule', { tenantId, err: error })
      reportTelemetryError(error, { module: BOOKINGS_MODULE_ID, code: 'bookings.schedules.register_failed' })
    }
  },
}

export default setup
