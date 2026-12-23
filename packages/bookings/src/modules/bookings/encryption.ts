import type { ModuleEncryptionMap } from '@open-mercato/shared/modules/encryption'

export const defaultEncryptionMaps: ModuleEncryptionMap[] = [
  {
    entityId: 'bookings:booking_target',
    fields: [{ field: 'name' }],
  },
  {
    entityId: 'bookings:booking_subject',
    fields: [{ field: 'name' }],
  },
  {
    entityId: 'bookings:booking',
    fields: [{ field: 'note' }],
  },
]

export default defaultEncryptionMaps
