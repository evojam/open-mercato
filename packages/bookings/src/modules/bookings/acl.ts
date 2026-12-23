export const features = [
  { id: 'bookings.view', title: 'View bookings', module: 'bookings' },
  {
    id: 'bookings.manage_bookings',
    title: 'Manage bookings',
    module: 'bookings',
    dependsOn: ['bookings.view'],
  },
  {
    id: 'bookings.manage_settings',
    title: 'Manage bookings settings',
    module: 'bookings',
    dependsOn: ['bookings.view'],
  },
]

export default features
