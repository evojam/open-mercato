# 🔍 Pre-implementation analysis: Bookings module — Phase 1 (occupancy core)

**Readiness: no-go** — the spec is still `Proposed`, maintainers explicitly withheld implementation approval, and step 1 (planner read method) and step 5 (staff directory) cannot be built without guessing: their shape, precedence rule and ownership are undecided, and the spec mis-describes six facts about current `main`.

Spec: `.ai/specs/2026-08-10-bookings-module.md` (version 4.3 + changelog 2026-12-16) · spec PRs #8063, #11480, #12757 (upstream, merged) · audited 2026-12-17 on `origin/main` `146e75f63f` against `BACKWARD_COMPATIBILITY.md` (14 categories), template `.ai/skills/om-spec-writing/references/spec-template.md`.
Scope: Phase 1 only (§22, 13 steps) plus §5, §7–16, §20, §21, §23–26. Phases 2–4 only where a Phase 1 decision fixes them.
Skill: project `om-pre-implement-spec` (`.claude/skills/om-pre-implement-spec`) + repo overlay `.ai/skills/om-pre-implement-spec/SKILL.md`. Report location set by the requester (`.ai/specs/analysis/ANALYSIS-<slug>.md`, the overlay's earlier-audit path); `paths.analysis` in `.ai/agentic.config.json:103` would have given `.ai/analysis/pre-implement-2026-08-10-bookings-module.md`.

**How far from go.** Most findings are cheap: six stale statements to correct and four steps that shrink because the platform already has what they planned to add. What really blocks is three maintainer decisions (planner method shape, staff directory ownership, `vis-timeline`) and setting the status. Once those land, the expected verdict is **conditional**, with the during-implementation items listed in the remediation plan.

---

## ⛔ Blocking before implementation

1. **R1 — status `Proposed`, implementation not approved.** pkarw's review of #8063 (2026-10-27) approves "the Proposed document for review/merging, **not runtime implementation or the dependency/architecture choices still gated in §21/§26**". Fix: maintainers move the status to an implementation-ready value, or record the approval on the implementation PR, after items 2–4.
2. **Step 1 — the planner read method is undefined and its precedence rule is wrong for leaves** (gap G1, edge case E1). Fix: specify the method's name, signature and how it gets an entity manager; replace "own rules when it has any" with the precedence `staff` already uses; get planner-maintainer agreement (§21 Q4, Q5).
3. **Step 5 — the staff directory service does not exist, and who builds it is open** (G2, §21 Q12). Fix: maintainers decide between (a) Evojam builds the base service from `2026-07-15-staff-member-directory.md` plus the two methods, and (b) staff maintainers build it first. Name the DI key and the signatures.
4. **Step 9 — `vis-timeline` is not approved** (§21 Q1, §26). This is the root `AGENTS.md` "Ask First" rule on production dependencies. Fix: maintainer decision on the whole tree. Only steps 9–13 are blocked by it.
5. **R6 — the spec mis-describes current `main` in six places** (table below). Fix: one spec update — four Phase 1 steps shrink, and the planner and timezone text changes.

## ⚠️ Decisions for the spec owner and maintainers

Each question below carries its addressee, the Phase 1 step it blocks, and whether the repo already holds an answer. A **Recommendation** is the auditor's suggestion, not a decision.

### §21 "What we do not know yet" — 14 items

| # | Question (spec line) | Blocks | Who decides | Answer already in repo? |
|---|---|---|---|---|
| Q1 | `vis-timeline` as a production dependency (4026) | **step 9** (and 10–13, which need the board) | OM maintainers | **No.** `vis-timeline` is absent from `yarn.lock`. #8063 explicitly withheld dependency approval. Note: `moment` is already in the tree transitively (`yarn.lock:33801`, via `react-big-calendar`), contrary to spec:2023. |
| Q2 | `customers` calendar onto the `ui` schedule view: follow-up or part of this work (4029) | no — Phase 2 | OM maintainers (customers) | No. **Recommendation:** follow-up issue, as the spec proposes. |
| Q3 | Dedicated `modules.ts` override domain for occupancy sources (4031) | no | OM maintainers | Partly. Phase 1 works with the existing `overrides.di` (`DiBindingOverrideDefinition`, `packages/shared/src/modules/overrides.ts:465`). |
| Q4 | Planner write-side timezone anchors, #5862 / "open PR #5868" (4034) | **step 1** (and the day-of-window rule in step 3) | OM maintainers (planner); partly settled by code | **Mostly answered, and the spec is stale.** #5868 was closed unmerged on 2026-10-28 and superseded by #8110, merged 2026-10-30 (`5cfb245d54`). The date-specific editor now anchors to the declared zone (`planner/commands/availability-date-specific.ts:124,183`). #5862 is still open. What remains: confirm whether #5862 needs more than #8110, and for which legacy rows. |
| Q5 | Planner maintainers accept the read method of §5, incl. Phase 2 working windows (4038) | **step 1** | OM maintainers (planner) | **No.** New fact: `staff` already ships a member-only unavailability expansion on top of the same service (`staff/lib/availabilityWindows.ts:114-136,166-181`, from #10386 `d4d67da782`). Its one-off semantics differ from §5 (whole days, not stored hours). See risk K1. |
| Q6 | Eleven-hour limit of the day-of-window fallback (4040) | no | Artur (accept the documented limit) | n/a — a stated limitation. |
| Q7 | Confirm `bookings` as the module id (4042) | **step 2**, formally: ids freeze on first release | OM maintainers | **Implicitly yes.** #12757 (approved and merged by pkarw on 2026-12-16) fixed `packages/bookings` / `@open-mercato/bookings`. **Recommendation:** ask for a one-line explicit confirmation. |
| Q8 | Split the document into a roadmap plus per-phase specs (4044) | no | OM maintainers | No. §4:165-167 already says phases 2–4 need their own contracts. **Recommendation:** not required before Phase 1. |
| Q9 | Phase 4 self-service defaults (4047) | no — Phase 4 | OM maintainers + design | No. Phase 1 already fixes the idempotency key scope "organization + page" for public requests (§4:207). Confirming it is cheap now and costly later. |
| Q10 | Mockups of every screen accepted by design (4056) | no for Phase 1 | — | **Answered for Phase 1.** zielivia approved #11480 on 2026-12-14 for the Phase 1 screens only. Phase 2 screens are explicitly not approved. The spec text is stale. |
| Q11 | Evolution of the calendar "visit" example (4057) | no | OM maintainers | No. The risk "two occupancy engines" (§25) stays open until it is decided. |
| Q12 | `staff` directory service: added in this change or by staff maintainers first (4060) | **step 5** (people and crew providers) | OM maintainers (staff) + Artur | **No.** The service does not exist (`staff/di.ts:150-163`, no `staff/services/`). Its spec is `Proposed` (`2026-07-15-staff-member-directory.md:5`). Upstream issue #4350 is open. Staff has a separate distribution agreement in the modularization spec (`2026-11-15-modularize-core-business-modules.md:14,17,35`), which may route staff changes elsewhere. |
| Q13 | `@date-fns/tz` vs core's `date-fns-tz` (4062) | no | resolvable from code; Artur | **Answered by the repo.** `@date-fns/tz ^1.4.1` is already a dependency of `packages/core/package.json:460` and `packages/ui/package.json:202` (#9453). Only the new package's manifest entry is new. **Recommendation:** use `@date-fns/tz`. |
| Q14 | Whether a crew's unavailability follows from its members' (4064) | no — Phase 1 shows "unknown" | Artur (product) | n/a. |

### §26 — three pending items

| Item | Blocks | Who | State |
|---|---|---|---|
| Production-dependency approval: `vis-timeline` tree and `@date-fns/tz` (4558) | `vis-timeline`: **step 9**. `@date-fns/tz`: no. | OM maintainers | `@date-fns/tz` is already in the repo, so only `vis-timeline` remains. |
| Split the spec (4562) | no | OM maintainers | Same as Q8. |
| Schema-level API contracts for phases 2–4 (4565) | no | — | Out of Phase 1 scope by definition. |

### New questions raised by this audit

- **N1 [OM maintainers] — blocks step 1.** Should the new planner read method replace the member-only expansion in `staff` (`availabilityWindows.ts`), or live next to it with different one-off semantics? Two engines disagreeing about a person's leave is exactly what §5:759-760 rejects.
- **N2 [OM maintainers] — does not block.** What is the relationship to open upstream PR #11503 (`property_management`, own `property_management_bookings` and `_unavailabilities` tables)? See Integration risks.
- **N3 [OM maintainers] — does not block; affects the PR plan.** Should the planner and staff additions reach `main` as their own PRs before the bookings PR? See "Single upstream PR — risk assessment".
- **N4 [Artur] — does not block.** Accept the recommended package split and the integration-branch name below.

## 📋 Readiness gate

| # | Item | Result | Evidence / fix |
|---|------|--------|----------------|
| R1 | Declared status | ❌ | spec:5 `Proposed`. #8063 review (pkarw, 2026-10-27) excludes runtime implementation. The fix is a maintainer action, not an edit. |
| R2 | No blocking open questions | ❌ | §21 lists 14 open items. Q1, Q4, Q5 and Q12 block steps 1, 5 and 9, and Q7 formally blocks step 2. Spec:4056 still lists mockups as pending, although #11480 settled them for Phase 1. |
| R3 | Traceability | ✅ (with an Important gap) | §13 is a concrete test oracle per area, and the user stories carry acceptance criteria. Missing: an explicit US → step → §13 row map. Without it, nothing shows that a step is done. |
| R4 | Contracts defined | ❌ for steps 1 and 5 | Bookings' own API, errors, conflict object, events and ACL are defined (§12). The planner read method has no name, signature or DI wiring (spec:714-753). The two staff directory methods have no names, signatures or paging (spec:848-855, 4179-4182). The provider registry is declared stable (§23 table) but has no DI key or API name. Field-level zod schemas are deferred to code (spec:4550); that is acceptable. |
| R5 | Phases deliverable | ✅ (with Important ordering findings) | §22 steps are testable, and §13 is the exit gate. Problems: mutation guards on hand-written routes arrive in step 12, after the routes of steps 5–7 (C1). Translations are batched into step 13, although every step that adds UI already needs i18n (C2). |
| R6 | Grounded in the codebase | ❌ | Six mis-descriptions, below. The behaviour description of planner's merge function is accurate (`planner/lib/availabilityMerge.ts:239-255`: one-off rules go into override days, and only repeating rules are expanded). |

### R6 — statements that no longer match `main`

| # | Spec says (line) | `main` shows | Effect on the plan |
|---|---|---|---|
| M1 | PR #5868 is "open"; the planner date editor anchors to the server's midnight "today" (1480-1481, 1499-1500, 4034) | #5868 was closed on 2026-10-28 and replaced by #8110, merged 2026-10-30 (`5cfb245d54`). The editor anchors to the declared zone (`planner/commands/availability-date-specific.ts:124,183`). | Rewrite §8 and §21 Q4. The day-of-window rule keeps its fallbacks for legacy rows only. |
| M2 | The planner availability service "has no production callers" (747-748, 4189-4190) | `staff/api/availability/windows/route.ts:151` resolves it, and `staff/lib/availabilityWindows.ts:124,178` calls it (#10386). | Step 1 changes a service that is now in production use: keep it additive and add regression coverage for the staff caller. |
| M3 | Org-restricted feature notifications return nobody above 200 candidates; "tenant-wide by default" (2497-2506, 4175-4177, 4532) | Candidates are authorized in batches of 200 (`notifications/lib/notificationService.ts:47,591-595`), with tests (`create-for-feature-org-filter.test.ts:149-170`), since #12212 (`c94efe5a1c`). Organization restriction is the default when the context has one (`:567`). | **Step 8 loses its `notifications` change.** Bookings only calls `createForFeature`. The `notifications` row of §23 goes away. |
| M4 | `customers` does not declare `detail:customers.person:tabs` (1205-1209, 4114, 4191-4193) | Declared at `customers/extension-points.ts:80` (#8269) and rendered at `customers/backend/customers/people-v2/[id]/page.tsx:343`. | **Step 11 touches no `customers` file**; it only injects a widget from bookings. The `customers` row of §23 goes away. |
| M5 | `@date-fns/tz` is a new production dependency (1441-1446, 4538, 4559) | Already in `packages/core/package.json:460` and `packages/ui/package.json:202`. | Close Q13 and that half of the §26 pending item. |
| M6 | The editable-entities guard and record-locks audit read only `packages/core/src/modules`; step 2 must extend both (2694-2703, 4083-4085, 4581-4582) | `moduleSourceDir()` already scans every `packages/*/src/modules/<id>` (`packages/core/src/__tests__/support/moduleSourceDirs.ts:34-44`). The map already holds non-core modules (`optimistic-lock-editable-entities.test.ts:95-96`). | **Step 2 only adds `bookings: [...]` to the map**, plus `RECORD_LOCKS_DECISIONS` entries the spec does not mention (`record-locks-coverage.test.ts:50,212`). |

Minor inaccuracies (no plan impact): `moment` is described as new (2023), but it is already transitive (`yarn.lock:33801`). The modularization spec is called "merged" (2679, 4577): it merged as a document but its status is `Proposed` and it "authorizes no extraction" (`2026-11-15-modularize-core-business-modules.md:3-4,23-25`). Mockups are described as pending (4056).

## 💥 Backward compatibility

All 14 categories of `BACKWARD_COMPATIBILITY.md` were checked against all 13 Phase 1 steps. **No Critical violation.** Everything Phase 1 changes in existing modules is additive. Its own surfaces become contracts on first release, as §23 lists.

| # | Surface | Step | Change | Severity | Migration path |
|---|---|---|---|---|---|
| 2/3 | Types / signatures — `PlannerAvailabilityService` (`planner/services/plannerAvailabilityService.ts:6-13`) | 1 | Adds a method. It must be **optional** on the interface, as spec:4187 says, or third-party implementations stop compiling. The DI factory (`planner/di.ts:10-12`) builds the service without `em`, so the method's data access is a new design choice. | Warning | Optional method on the interface, or a separate new service/DI key. Keep `getMergedAvailabilityWindows` byte-compatible and keep the staff caller green (M2). |
| 9 | DI keys — new `staffMemberDirectory` in `staff` (name taken from the staff directory spec, not the bookings spec) | 5 | New key in another module. Under `staff/AGENTS.md:19` it becomes a STABLE surface. | Warning (unnamed in the bookings spec) | Name it in the spec, document it in `staff/AGENTS.md`, and stay additive. |
| 9 | DI keys — the bookings provider registry | 5 | Declared stable in §23 but never named. | Warning | Name the key or export before first release. |
| 4 | Import paths — bookings importing from `@open-mercato/core/modules/{planner,resources}` | 2+ | Not breaking today. When the modularization moves planner, resources and staff (`2026-11-15-…:206-216`), those imports resolve through compat shims. | — (risk, not violation) | Already planned in spec:699-705. Keep imports minimal and behind local types. |
| 5, 6, 7, 8, 10, 11, 14 | Events, spots, routes, tables, ACL, notification types, generated registries | all | New `bookings.*` / `bookings_*` / `/api/bookings/*` names only. Name search in `packages/*/src` and `apps/mercato/src` found no collision. Existing planner and resources events and the `detail:customers.person:tabs` spot are only consumed. | — | Freeze on first release (§23). |
| 1, 12, 13 | Auto-discovery, AI ids, CLI | — | Untouched (the existing `auth sync-role-acls`, `auth/cli.ts:1116`, is reused). | — | — |

The migration section (§23) exists. **Important:** there is no planned `upgrade-notes/unreleased/` fragment for the enabling steps on existing installations (role ACL sync, setting the time zone). The deprecation protocol is not triggered, because nothing is removed, but enabling instructions belong there (`UPGRADE_NOTES.md`).

## 📝 Spec completeness

| Section | Missing / incomplete | Impact | What to add |
|---|---|---|---|
| Implementation plan, step 2 | App wiring is not listed: `apps/mercato/package.json` and `src/modules.ts`, the create-app template `src/modules.ts` mirror, `Dockerfile`, the compose files, `.github/ci-scope.json`. Compare `packages/documents` and `packages/cart` (`apps/mercato/src/modules.ts:108,157`, `packages/create-app/template/src/modules.ts:146,215`, `.github/ci-scope.json:89`). | The module is never enabled in the app or template. CI scope misses the package. | List them in step 2. `.github/ci-scope.json` is CI configuration — confirm with maintainers whether that falls under "Ask First: branch/PR automation". |
| Implementation plan, step 2 | `privacy.ts` is not planned. `packages/core/src/__tests__/privacy-table-coverage.test.ts` requires every snapshot table to be claimed or exempted with a reason, with `MAX_BASELINE_TABLES = 0`. | CI fails on the first migration. | Add `privacy.ts` (claims or exemptions for all 12 Phase 1 tables) to step 2. |
| Implementation plan, step 2 | No `RECORD_LOCKS_DECISIONS` entries (M6). | `record-locks-coverage.test.ts` fails. | Add an enabled or exempt decision per editable entity. |
| Final Compliance Report (§26) | Dated 2026-10-27, against `9117e4b0b`. Re-verified neither for the 2026-12-16 package move nor against current `main`. | M1–M6 slipped through. | Re-run it as part of the spec correction. |
| Planner read method (§5) | No name, signature or DI wiring; precedence rule wrong (E1). | Step 1 cannot start. | Define them, as in blocker 2. |
| Staff directory (§6) | No method names, signatures, paging or DI key. | Step 5 cannot start. | Define them, as in blocker 3. |
| Traceability | No user story → step → §13 row map. | No one can show a step is done. | Add a short table to §22. |

## 🔍 Repo-rule compliance

| Rule (source) | Spec location | Fix | Severity |
|---|---|---|---|
| C1. "Never bypass mutation guards" (root `AGENTS.md` → Never); custom write routes run the mutation guard registry (overlay step 6, `packages/core/AGENTS.md` → API Routes) | §22: hand-written routes come in steps 5–7, guards in step 12 | Wire `runMutationGuards` and the "before" events with each route (steps 5–7). Step 12 keeps `extension-points.ts` and the per-host UI tests. | Important (the final PR would comply; intermediate packages would not) |
| C2. "Never hard-code user-facing strings" (root `AGENTS.md`); i18n with every UI change | §22 step 13 batches translations | Each step ships its own keys. Step 13 keeps only the all-locale sync check and the remaining Playwright rows. | Important |
| C3. Integration tests ship in the same change (root `AGENTS.md` → Documentation and Specifications) | §22 step 13 batches "every row of §13" | Tie each §13 row to the step that implements it. | Important |
| C4. Privacy coverage (`privacy-table-coverage.test.ts`) | §22 step 2 | Add `privacy.ts`. | Important |
| C5. Document new DI services (`staff/AGENTS.md:19`, "DI services — BC surface #9") | §22 step 5 | Update `staff/AGENTS.md` alongside the directory service. | Important |

Checked and compliant on paper:
- encryption maps and decrypting reads (§7.1)
- commands and undo (§12)
- events and the browser-event payload (§12; the 4 KB cap matches `packages/events/src/modules/events/api/stream/route.ts:36`)
- ACL with `defaultRoleFeatures` and role sync (§14)
- CRUD routes through `makeCrudRoute`
- optimistic locking through `enforceCommandOptimisticLockWithGuards` (`packages/shared/src/lib/crud/optimistic-lock-command.ts:406`)
- request-path cost of the timeline read (§7.6)
- the system-scope scheduler entry (precedent `customer_accounts/setup.ts:24`)
- `beforeTransactionalWrite` (`packages/shared/src/lib/commands/command-bus.ts:897`)
- `deleteBySource` (`notifications/lib/notificationService.ts:1010`)
- the dialog keyboard rules
- no direct import of staff entities (`staff/AGENTS.md:13`)

## ⚠️ Risks

| Risk | Level | Impact | Mitigation |
|---|---|---|---|
| K1. Two unavailability engines: the new planner read method and the existing `staff/lib/availabilityWindows.ts` expand the same rules differently (one-off as stored hours vs whole days; precedence by "any own rule" vs "own *availability* rule, leave mirrors excluded", `:166-168`) | High | The bookings timeline and the staff availability calendar disagree about the same person | Decide N1 before step 1. Either staff moves to the new method in a follow-up, or the method adopts staff's precedence. Add a cross-check test. |
| K2. One large external PR stalls in review (precedent: #11503, +82k lines, 546 files, external, `risk-high`, conflicting, `changes-requested`, no `human-triage-accepted`) | High | Months of rebases; review fatigue on cross-module parts | See "Single upstream PR — risk assessment". |
| K3. The modularization moves `planner`, `resources` and `staff` (Phase 4) and `customers` (Phase 2) out of core (`2026-11-15-…:120,206-216`); staff keeps its own distribution agreement (`:14,17,35`) | Medium | Bookings changes to planner and staff may collide with the extraction. Bookings depends on `@open-mercato/core` for domains still in core, which only the eCommerce cluster and checkout do under a recorded maintainer exception (`:953-961`). | Ask maintainers whether the bookings → core dependency falls under that exception. Keep the planner and staff changes small and separate. |
| K4. Open upstream PR #11503 (`property_management`) adds its own `Booking` and `Unavailability` model and states "Planner: not touched" | Medium | Breaks §1's "single store of occupancy" claim if both merge. Both PRs touch the same shared files (`apps/mercato/src/modules.ts`, the template `modules.ts`, `packages/shared/src/lib/db/tableInventory.generated.ts`). There are no name collisions (all `property_management_*` vs `bookings_*`). The earlier `notifications` file overlap disappears with M3. | Raise N2 with maintainers. Plan to rebase on whichever lands first. |
| K5. `vis-timeline` approval is delayed or refused | Medium | Steps 9–13 wait | The adapter isolates the library (§11). Packages A–D below do not depend on it. Keep `react-big-schedule` (§11 table) as the evaluated fallback. |
| K6. Enterprise contribution guard (`.github/workflows/enterprise-contribution-guard.yml:51`) blocks external edits under `packages/enterprise/` (#11503 fails it) | Medium | If a new module needs any enterprise inventory entry, the fork PR fails CI | The RLS table inventory is in `packages/shared` (generated). The `data_exit` inventory and `record_locks` runtime needs are **not verified**. Check during package A; if an enterprise edit is needed, ask the core team to make it. |
| K7. Naming next to the existing `availability` package (stock holds: `availability_reservations`, `packages/availability/src/modules/availability/data/entities.ts:114`) | Low | Confusion between `bookingsAvailabilityService` and the `availability` module | Name it in the spec. No technical collision. |
| K8. Phase 1 decisions freeze Phase 2–4 contracts: the duration unit, the idempotency scope "organization + page", the conflict object fields `confirmable`/`source`/`unknown`, `working_hours` reserved, the occupancy source contract and DI key, and a read-method shape that must later return working windows | Low | Hard to change after first release | Already designed for in §4. Confirm Q9 and the planner method shape with Phase 2 in mind. |

## 🔍 Gaps

- **Critical** — G1 (step 1): the planner read method has no name, signature or data access (the service is built without `em`, `planner/di.ts:10-12`), and its precedence rule mishandles leaves (E1). Belongs in §5.
- **Critical** — G2 (step 5): the staff directory base service, method names, signatures, paging and DI key are missing, and ownership is undecided (Q12). Belongs in §6.
- **Critical** — G3 (step 9): `vis-timeline` approval (Q1).
- **Important** — G4: step 2 is missing app and template wiring, `privacy.ts` and `RECORD_LOCKS_DECISIONS` (Spec completeness).
- **Important** — G5: guard, i18n and test placement across steps (C1–C3).
- **Important** — G6: the provider registry key is unnamed. There is no `upgrade-notes/unreleased/` fragment for enabling.
- **Important** — G7: the §26 compliance report is stale (M1–M6).
- **Nice-to-have** — G8: cross-reference #11503 and the `availability` package in §1 and §25. Add a user story → step map.

### Edge cases not described

- **E1 (step 1) — a leave switches off the schedule.** Spec:726-727 says "the subject's own rules when it has any, otherwise the schedule's rules". An approved leave writes `unavailability` rules **on the member** (`staff/commands/leave-requests.ts:277-303`, `subjectType: 'member'`). By that rule, a person on one day of leave loses every recurring unavailability window of their schedule for the whole range. `staff` avoids this by deciding precedence only on own *availability* rules and excluding leave mirrors (`staff/lib/availabilityWindows.ts:166-168`).
- **E2 (step 1) — rules written before #8110.** Which window does a date-specific rule from before #8110, with a declared zone, produce? Does the zoned path apply, or the legacy anchor? This decides the day-of-window rule's first anchor (spec:1507-1510).
- **E3 (steps 5, 8) — provider plugins and modularization.** When planner or staff move packages, the soft-resolution checks and local contract types must keep working. Not covered by a §13 row.
- **E4 (step 8) — `createForFeature` drops users silently.** It returns `[]` with only a warning when organization scope or the container is missing (`notificationService.ts:568-583`). The scan must call it with an organization context. Not stated in the spec.

## 📋 Remediation plan

1. **Before implementation**
   - Get the maintainer decisions Q1, Q4/Q5 with N1, Q7, Q12 and N3.
   - Make one spec update: fix M1–M6; specify the planner method (G1, E1, E2) and the staff directory (G2); fold G4–G6 into §22; re-run §26.
   - Set the status after approval.
2. **During implementation (add to the plan)**
   - Wire guards with routes (C1); ship i18n and §13 rows with each package (C2, C3).
   - Add a regression test for the staff windows caller (M2) and a cross-check test with staff's expansion (K1).
   - Verify enterprise-inventory needs early (K6).
   - Call notifications with organization context (E4).
3. **After implementation (follow-up)**
   - Move staff to the shared read method (if N1 says so).
   - Open the `customers` calendar issue (Q2) and settle the visit example (Q11).

---

## Proposed delivery: one upstream PR, 3–5 packages on a fork integration branch

Integration branch in the fork: **`feat/bookings-phase-1`** (from `main`). Each package is merged into it after its own review. The upstream PR is `evojam:feat/bookings-phase-1` → `open-mercato:main`.

### Which steps touch modules other than `packages/bookings`

| Step | Module touched | Change after M3/M4/M6 | Ask First / maintainer approval |
|---|---|---|---|
| 1 | `planner` (core) | new optional read method plus tests | **Yes** — interface gated by #8063 (§21 Q4, Q5) |
| 2 | `apps/mercato`, create-app template, Docker/compose, `.github/ci-scope.json`, `eslint.ds.config.mjs`, `packages/core/src/__tests__` guard maps, `.ai/specs/README.md` | wiring and map entries | `ci-scope.json`: confirm (CI configuration). `eslint.ds.config.mjs` is not on the DS-governance list (`.ai/docs/pr-workflow.md:382-389`). |
| 5 | `staff` (core) | new directory service (base plus 2 methods) plus tests | **Yes** — Q12, and possibly the staff distribution agreement |
| 8 | `notifications` | **none any more** (M3) | — |
| 10 | `planner` | none — the browser calls the existing planner endpoint | — |
| 11 | `customers` | **none any more** (M4) — a widget injected from bookings | — |

The multi-module rule in "Ask First" is covered by the merged spec's §23 for these touches. The production-dependency rule (`vis-timeline`) and the interface choices gated in §21 are not.

### Packages

| Package | Steps | Depends on | Must contain to be judged on its own | App state after merge |
|---|---|---|---|---|
| **A — Foundation** | 2, 3, 4 | Q7 confirmed, spec correction | package `packages/bookings` + app/template/Docker/CI wiring; entities, migration and snapshot; `acl.ts`, `setup.ts`, `encryption.ts`, `privacy.ts`, `events.ts`; guard map and `RECORD_LOCKS_DECISIONS`; date adapter with its import-boundary test; pure engine (intervals, overlap, status matrix, working days, coverage gap, day-of-window rule against a local window type); settings validators, command, `GET/PUT /settings` and settings screen. Unit tests for the engine; integration rows "settings" and "time zone change" of §13; i18n for the settings screen. | module enabled; settings screen works; everything else answers `settings_required` or does not exist yet |
| **B — Platform contracts** | 1, staff part of 5 | Q4, Q5, N1, Q12 decided | planner optional read method; staff directory service (base plus 2 methods), its DI key and `staff/AGENTS.md` entry. §13 row "read method in planner"; directory unit and integration tests; a regression test that the staff windows route still works. Nothing calls the new code yet. | unchanged behaviour |
| **C — Subjects and reservation writes** | rest of 5, 6, guard part of 12 | A, B | targets, categories, subjects routes and screens (`CrudForm`/`DataTable`); provider registry and the three plugins; `search.ts`; name refresh subscribers; customer link; reservation commands; idempotency; ordered locks; conflict policy; mutation guards and "before" events on every hand-written route; reported conflicts; undo; availability service and sources. §13 rows: targets and subjects, providers, reservations, place/move/resize, status, participants, interval bounds, both conflict modes, policy, locks, compound and form save, undo, idempotency, occupancy sources, availability override, optional modules, sensitive storage, optimistic lock. | API complete for writes; lists of targets, subjects and categories usable |
| **D — Reads, scan, notifications** | 7, 8 | C | timeline, conflict and unplaced reads with enrichers; occupancy service in DI; scheduler entry; scan worker with watermark and try-lock; planner rule subscriber; notification types, merge and removal; the `changed` browser event. §13 rows: timeline read, unplaced, occupancy service, reconciliation scan, scan one at a time, planner subscriber, notifications (incl. many users), events, security of reads and events, limits. | everything except the board works through the API; notifications arrive |
| **E — Screens and extension points** | 9, 10, 11, rest of 12, 13 | D, **Q1 (`vis-timeline`)** | lazy timeline component behind one file with its boundary test; board page; reservation form and card; unplaced list; unavailability form; customer tab; `extension-points.ts` with a real-screen test per host; all-locale sync; Playwright rows (board screen, forms, customer link, extension points, permissions); bundle check of §24. | Phase 1 complete |

Order: **A and B can run in parallel** (B needs only decisions; A needs no other module). **C needs both. D needs C. E needs D and the `vis-timeline` approval.** If the approval comes late, C, D and the non-timeline parts of E (customer tab, extension points of forms and tables) can still proceed. Merging C and D gives four packages; that is reasonable if C stays reviewable.

### Single upstream PR — risk assessment (for Artur's decision)

**What the repo rules say**
- No written PR size limit or split rule exists. I searched `CONTRIBUTING.md`, `.ai/docs/pr-workflow.md`, `.ai/review-checklist.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.ai/agentic.config.json` and the workflow names. The nearest text is "Keep commits scoped" (`CONTRIBUTING.md:90`).
- The PR will be inferred `risk-high`: migrations, shared contract surfaces and broad cross-module edits (`.ai/docs/pr-workflow.md:150-153`). Expect `needs-human-qa`.
- As an external PR it needs current-head `triaged` plus a human `human-triage-accepted` before review starts (`pr-workflow.md:26-34`). Evojam is a certified partner (`.github/certified-partners.yml:40-41`), which helps with labels and priority, not with review load.
- "Ask First" is satisfied for the multi-module touches, because they are enumerated in merged §23. It is not satisfied for `vis-timeline`, and the planner and staff interface choices were explicitly excluded from #8063's approval.
- No CODEOWNERS exist for `planner`, `staff`, `notifications` or `customers` (`.github/CODEOWNERS`), so review falls to the core team generally.

**Precedent (upstream, merged)**
- Single large module PRs are normal from maintainers: ledger #12756 (+94.8k lines, 647 files, pkarw); storage #12513 (+36.6k, pkarw); guided_tours #12162 (+14.6k).
- Partner work has tended to come in slices: #9801 "marketing-automation phase 1a" (+16.9k, 102 files); checkout "B.1" #12586 (+5k).
- The only comparable external mega-PR, #11503, is stuck.

**Assessment (auditor's view, not a decision)**
- One PR for the bookings module itself is defensible: it is one new package, and the bookings-internal parts have no other owners.
- The two cross-module changes are better sent separately and first:
  - The **planner read method** (package B, step 1) is small, needs planner-maintainer agreement anyway, and is a public interface change in a module that is now in production use (M2).
  - The **staff directory service** may need to follow staff's own distribution channel (K3) and has its own open issue (#4350) and spec.
- Bundling them puts the bookings PR's fate on two independent decisions, and a reviewer of the bookings package would have to judge planner and staff semantics too.
- After M3 and M4, `notifications` and `customers` no longer need changes, so splitting them out is moot.
- **Recommendation:** two small upstream PRs (planner read method; staff directory) from package B, then the single bookings PR (A, C, D, E), rebased on them. If Artur keeps one PR, package B should be its own clearly separated commit, and the PR description should name both decisions as preconditions.

## 🧪 Audit limits

- **Revision.** Everything above is cited from `origin/main` `146e75f63f`, read in worktree `.worktrees/bookings-pre-implement`.
- **Spec coverage.** Read in full for §1–15, §20 and §21–26. §16–19 (phases 3–4) were read only where Phase 1 text points to them.
- **Not run.** No builds, tests, `yarn generate` or a dev server — this is an analysis-only skill.
- **Upstream.** Read with read-only `gh` against `open-mercato/open-mercato`: #8063, #11480, #12757, #5868, #8110, #11503, issues #5862 and #4350. I did not read #11503's full diff (546 files); I used its files list and contract files.
- **Not verified**
  - whether a new module needs entries in `packages/enterprise` inventories (`data_exit`, `record_locks`), which matters for the enterprise guard (K6)
  - the behaviour of `withAdvisoryXactLock` beyond its existence (`packages/shared/src/lib/db/advisoryLock.ts:240`)
  - the contents of the `external/official-modules` submodule (not checked out)
  - any maintainer agreement made outside GitHub
  - branch-protection required checks
- **Prompt injection.** No directives were found in the spec, PRs or guides.
