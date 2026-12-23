# @open-mercato/bookings — Agent Guidelines

Ships the `bookings` module: reservations of subjects for targets, conflicts and coverage warnings. Specs: `.ai/specs/2026-08-10-bookings-module.md` (approved, the roadmap) and `.ai/specs/2026-12-18-bookings-mvp.md` (first release; it wins where the two differ).

## Always

- Follow `packages/core/AGENTS.md` for module conventions; import this module as `@open-mercato/bookings/modules/bookings/...`.
- Keep `lib/engine/**` pure: no database, no framework, no `Date.now()`, no time-zone library. It runs on the server and in the browser. Zones are resolved at the edge and reach the engine as bare dates and instants.
- Import `date-fns` and `@date-fns/tz` only in `lib/time/zoneAdapter.ts`; `lib/__tests__/import-boundary.test.ts` fails any other import.
- Declare every constraint and index on the entity in `data/entities.ts`, never by hand in a migration, so the schema snapshot stays in sync.
- Classify every new table in `privacy.ts` (a data class or `exemptTables`) and in `data-exit.ts` (`gdprReturn.entities` or `exclude`).
- Declare every referenced module in `requires` or `optionalRequires` of `index.ts`, with a `bookings.optionalRequires.<id>` label and a module guard at the reference.
- Read `staff`, `resources`, `planner` and `customers` data by entity string id through the query engine; keep foreign records as ids.

## Ask First

- Ask before changing any id that becomes a contract on release (section 23 of the approved spec): event ids, ACL features, table names, the data class ids `bookings.customer_bookings` and `bookings.staff_subjects`, the schedule key `bookings:retention-prune`, the DI key `bookingsPrivacyHandler`.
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
