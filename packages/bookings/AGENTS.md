# @open-mercato/bookings — Agent Guidelines

Ships the `bookings` module: reservations of subjects for targets, conflicts and coverage warnings. Specs: `.ai/specs/2026-08-10-bookings-module.md` (approved, the roadmap) and `.ai/specs/2026-12-18-bookings-mvp.md` (first release; it wins where the two differ).

## Always

- Follow `packages/core/AGENTS.md` for module conventions; import this module as `@open-mercato/bookings/modules/bookings/...`.
- Keep `lib/engine/**` pure: no database, no framework, no `Date.now()`, no time-zone library. It runs on the server and in the browser. Zones are resolved at the edge and reach the engine as bare dates and instants.
- Import `date-fns` and `@date-fns/tz` only in `lib/time/zoneAdapter.ts`; `lib/__tests__/import-boundary.test.ts` fails any other import.
- Declare every constraint and index on the entity in `data/entities.ts`, never by hand in a migration, so the schema snapshot stays in sync.
- Give a new migration a `down()`; it is the one part of a migration written by hand.
- Store a time zone as `canonicalTimeZoneName(input)` returns it and refuse the input when it returns `null`; `isTimeZoneName` is true only for a spelling already fit to store.
- Build the `scope` of an idempotency key with `userIdempotencyScope` from `lib/idempotencyScope.ts`; the organization is the row's own column, the scope names the user who writes. A `page:` scope arrives with the public pages of phase 4, together with its CHECK.
- Take the status and conflict-mode types from `lib/engine/status.ts` and `lib/engine/conflictPolicy.ts`; the entities re-export them.
- Run every hand-written write route through `runBookingsWriteGuards` (`lib/writePath.ts`): the before-event first, then the mutation guards, then the command; call the returned `runAfterSuccess` after the command. `api/settings/route.ts` is the reference.
- Refuse a business rule with `bookingsError(code, extra)` from `lib/errors.ts` and add the `bookings.errors.<code>` text in all five locales; a malformed body is `invalid_input` with zod `details`.
- Save settings one section at a time through the `bookings.settings.save` command; a list is sent whole. Read them with `loadBookingsSettingsView`, and require the row with `requireBookingsSettings` in a write that needs a zone.
- Register an occupancy source with `registerBookingsOccupancySource` and a subject provider with `registerBookingsSubjectProvider`; the `unavailability` source is built in and cannot be switched off.
- Classify every new table in `privacy.ts` (a data class or `exemptTables`) and in `data-exit.ts` (`gdprReturn.entities` or `exclude`).
- Declare every referenced module in `requires` or `optionalRequires` of `index.ts`, with a `bookings.optionalRequires.<id>` label and a module guard at the reference.
- Read `staff`, `resources`, `planner` and `customers` data by entity string id through the query engine; keep foreign records as ids.

## Ask First

- Ask before changing any id that becomes a contract on release (section 23 of the approved spec): event ids, ACL features, table names, the data class ids `bookings.customer_bookings` and `bookings.staff_subjects`, the schedule key `bookings:retention-prune`, the DI keys `bookingsPrivacyHandler` and `bookingsAvailabilityService`.
- Ask before adding a column whose name contains `password`, `secret`, `token`, `hash`, `private_key` or `credential` (only `request_hash` is on the enterprise allow-list), or a table without `tenant_id`.

## Never

- Never import from `@open-mercato/enterprise`, or an entity class from `staff`, `resources`, `planner` or `customers`.
- Never add a `kind` column to targets, the `confirm` conflict mode or `bookings_unavailability_labels`: they belong to later phases.
- Never mark a `bookings.booking.*` event other than `bookings.booking.changed` for the browser, and never put a target or subject name in an event payload.

## Validation Commands

```bash
yarn workspace @open-mercato/bookings typecheck
yarn workspace @open-mercato/bookings test
yarn workspace @open-mercato/bookings test:pg-integration
```
