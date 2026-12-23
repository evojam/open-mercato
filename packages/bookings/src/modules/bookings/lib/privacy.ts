import type { EntityManager } from '@mikro-orm/postgresql'
import type {
  PrivacyCountResult,
  PrivacyEraseResult,
  PrivacyExportResult,
  PrivacyHandler,
} from '@open-mercato/shared/modules/privacy'

export type BookingsPrivacyHandlerDeps = {
  em: EntityManager
}

export function createBookingsPrivacyHandler(_deps: BookingsPrivacyHandlerDeps): PrivacyHandler {
  return {
    async countSubject(): Promise<PrivacyCountResult> {
      return { sections: [], files: 0 }
    },

    async exportSubject(): Promise<PrivacyExportResult> {
      return { sections: [] }
    },

    async eraseSubject(): Promise<PrivacyEraseResult> {
      return {
        deleted: 0,
        anonymized: 0,
        retained: [],
        touched: [],
        deletedRefs: [],
        anonymizedRefs: [],
        filesToDelete: [],
        blockers: [],
        tableBreakdown: [],
      }
    },
  }
}
