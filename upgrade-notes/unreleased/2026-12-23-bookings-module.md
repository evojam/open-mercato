---
spec: .ai/specs/2026-08-10-bookings-module.md
---

## Bookings module: new optional package `@open-mercato/bookings`

New optional module `bookings` in its own package. Nothing is renamed or removed, and its migration only creates new `bookings_*` tables, so enabling it on a running installation touches no existing data.

This release ships the module skeleton: tables, permissions, events, privacy and data-exit declarations, and the retention schedule. Its first API route is `GET`/`PUT /api/bookings/settings` (feature `bookings.manage_settings`); it adds no screen yet, and the remaining routes arrive with the following steps of the spec.

Enabling it on an existing installation, in order:

1. Register the module in `src/modules.ts` (`{ id: 'bookings', from: '@open-mercato/bookings' }`; a standalone app first runs `yarn add @open-mercato/bookings`). It requires `planner` and `resources`; `customers`, `notifications`, `scheduler` and `staff` are optional.
2. Run `yarn db:migrate`.
3. Run `yarn mercato seed:defaults --module bookings` and `yarn mercato auth sync-role-acls`. The first registers the `bookings:retention-prune` schedule, which deletes idempotency keys older than 24 hours on the shared `retention-prune` queue; the second grants `bookings.*` to the default admin role and `bookings.view` to the default employee role. New tenants get both from tenant setup.
4. Set the organization's time zone before anything else, with `PUT /api/bookings/settings` and the `zone` section until the settings screen ships. Until it is set, creating a target or a subject, every reservation write and the timeline read answer 409 `settings_required`.
5. A custom dispatcher role needs `audit_logs.undo_self` next to `bookings.manage_bookings`, or its users get no "Undo". The default roles have it.

New ACL features: `bookings.view`, `bookings.manage_bookings`, `bookings.manage_settings`.
