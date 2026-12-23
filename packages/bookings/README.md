# `@open-mercato/bookings`

Occupancy planning for Open Mercato: reservations of subjects (people from `staff`, things from `resources`) for targets (a site, a customer), with conflicts, unavailability read from `planner`, and a timeline.

Specification: `.ai/specs/2026-08-10-bookings-module.md` (the approved spec) and `.ai/specs/2026-12-18-bookings-mvp.md` (the first release).

## Included Modules

- `bookings` — phase 1 is being built step by step (section 22 of the approved spec). This release ships the module skeleton and the pure occupancy engine: tables, permissions, events, privacy and data-exit declarations. It has no screens and no API routes yet.

## Usage

Install the package and enable the module in `src/modules.ts`. `resources` and `planner` are required; `staff`, `customers`, `notifications` and `scheduler` are optional.

```ts
export const enabledModules = [
  { id: 'planner', from: '@open-mercato/core' },
  { id: 'resources', from: '@open-mercato/core' },
  { id: 'bookings', from: '@open-mercato/bookings' },
]
```

Then apply the module's migration, and on an existing installation run `yarn mercato auth sync-role-acls` so the default roles receive the `bookings.*` features.
