import type { ModuleInfo } from '@open-mercato/shared/modules/registry'

export const metadata: ModuleInfo = {
  name: 'bookings',
  title: 'Bookings',
  version: '0.1.0',
  description: 'Occupancy planning: reservations of people and things for targets, with conflicts and coverage warnings.',
  author: 'Open Mercato Team',
  license: 'MIT',
  ejectable: true,
  requires: ['planner', 'resources'],
  optionalRequires: ['customers', 'notifications', 'scheduler', 'staff'],
}

export { features } from './acl'
