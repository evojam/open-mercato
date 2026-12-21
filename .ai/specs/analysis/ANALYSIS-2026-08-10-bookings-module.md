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

---

## Second pass — 2026-12-17: the updated spec before the upstream PR

**Input.** `origin/docs/bookings-phase-1-readiness` (8 commits on `146e75f63f`, `2d5fdcd1cc..a48b9f1d44`, spec version 4.4). Code was checked on `origin/main` `146e75f63f`. The changes were written by another session and are reviewed here as a third party. Spec line numbers below refer to that branch's version.
**Skill.** `om-pre-implement-spec` (`.claude/skills`) with the overlay `.ai/skills/om-pre-implement-spec`. The overlay says to read the earlier report and mark which findings are resolved, so this section is appended here instead of written as a new file.

### Verdict

- **(a) Sending the spec PR upstream as it stands: conditional.** None of the errors below is a mis-description of the code in the new text. Three pieces of old wording remain stale, and the cross-check test proposed in §5 cannot be built where the spec puts it. All are text fixes the author can make in one round.
- **(b) Starting Phase 1 once maintainers accept the PR: conditional.** Implementation can start only when decisions 1–10 of §21 have answers. Decision 1 actually bundles three answers, and decision 9 must include `ci.yml`. The status stays `Proposed` until maintainers change it.

### Checklist against the first pass

| ID | Status | Evidence |
|---|---|---|
| R1 status | not addressed (correctly: maintainers' action) | spec:5 `Proposed`; §26:5145 says decisions 1–10 are pending |
| R2 open questions | addressed | §21:4391-4529 turns the questions into 16 decisions, each with an addressee and the step it holds up |
| R4 contracts for steps 1 and 5 | addressed (proposal level) | §5:747-760, §6:1099-1178 |
| R6 / M1 #5868 "open" | addressed | §8:1761-1844 describes #8110 and the upgrade note; `upgrade-notes/versions/0.8.0-to-0.9.0.md:679` matches |
| M2 "no production callers" | addressed | §5 names the staff caller; `staff/api/availability/windows/route.ts:151` |
| M3 notifications | addressed | §12:2846-2872 matches `notificationService.ts:47,567,591-595` |
| M4 `detail:customers.person:tabs` | addressed | `customers/extension-points.ts:80` |
| M5 `@date-fns/tz` | addressed | §26:5120 says it is no longer pending; `core/package.json:460`, `ui/package.json:202` |
| M6 guard scope | addressed | §22 step 2 table; `moduleSourceDirs.ts:34-44` |
| G1 planner method | addressed, with defect 2 below | §5 |
| G2 staff directory | addressed | §6, option A |
| G3 `vis-timeline` | partial | the request is stated, but its sizes have no source (defect 4) |
| G4 step-2 wiring | partial | the table omits `ci.yml` and conditional files (defect 5) |
| G5 guards, i18n, tests per step | addressed | §22 sets three rules: guards ship with routes, translations with screens, tests with behaviour |
| G6 registry key and upgrade fragment | partial | the upgrade fragment is in the step-2 table; I found no explicit name for the provider-registry DI key by searching for "registry key" |
| G7 stale §26 | addressed | §26 is re-run against `146e75f63f` |
| G8 #11503 and `availability` | partial | decision 16 covers #11503, but §1 is not edited (defect 3); the user story → step map is still missing (a step → §13 table exists) |
| C1–C3 | addressed | §22's three rules |
| C4 privacy | addressed | §22:4569 |
| C5 `staff/AGENTS.md` | addressed (§26 staff row) | spec:5111 |
| E1 precedence | addressed | §5 rule = `staff/lib/availabilityWindows.ts:167-169` and the editor's `AvailabilityRulesEditor.tsx:528` |
| E2 rules from before #8110 | addressed as decision 4 | §21 |
| E3 modularization | partial | decision 8 asks how the method reaches main; nothing on moves |
| E4 silent `[]` | addressed | §12: empty result is logged and reported |
| K1 two engines | addressed by option A plus a cross-check test, but the test cannot be placed (defect 2) | |
| K2 one big PR | addressed | §22: one PR, with planner/staff as front commits or separate PRs (decision 8) |
| K4 #11503 | partial | defect 3 |
| K5 `vis-timeline` delay | addressed | adapter isolation is unchanged |
| K6 enterprise guard | addressed | "Nothing under packages/enterprise changes" checks out: `data_exit/lib/secretsDenylist.ts:1,99`; `secrets-and-scope-guard.test.ts:22-29,103` |
| K7 naming next to `availability` | partial | wiring is compared; naming is not discussed |
| K3, K8 | not addressed (low; later phases) | |

**The 13 questions from the first pass** (Q1–Q14 without Q10, which was already answered):

| ID | Status | Where |
|---|---|---|
| Q1 | addressed | decision 6 |
| Q2 | addressed | decision 11 |
| Q3 | addressed | decision 12 |
| Q4 | addressed | decision 4, §8 |
| Q5 | addressed | decisions 1–3 |
| Q6 | addressed | owner question |
| Q7 | addressed | decision 7 |
| Q8 | addressed | decision 13 |
| Q9 | addressed | decision 14 |
| Q11 | partial | decision 15 is too general (defect 6) |
| Q12 | addressed | decision 5, with an incomplete quote (defect 7) |
| Q13 | addressed | answered by the repo |
| Q14 | addressed | owner question |

The first pass's own new questions: N1 is addressed (decision 3, A/B); N2 is partial (decision 16); N3 is addressed (decision 8).

**The author's four questions to Artur.** Is the current wording safe to send before Artur answers?

1. **The 11-hour limit: safe.** It is stated neutrally as "accept the documented limit or require a remedy".
2. **Crew unavailability: safe.** Phase 1 shows "unknown", and nothing is decided for Artur.
3. **Phase 1 vs zielivia's MVP: safe.** It reads "noted, not adopted, open between the owner and the maintainers".
4. **Reason visible only to `planner.view`: not neutral yet.** Decision 1 (4425-4428) offers it with an alternative. However, §12 (2600, 2615, 2689), §13 (2947) and the §26 security line (5207-5209) apply the gating as settled. Mark those places as "pending decision 1 / owner question 4", or move the rule into the decision only. Background for Artur, from the code: planner's own GET already returns the reason to `planner.view` (`planner/api/availability.ts:35,88-90`). Staff is stricter: a leave's reason needs `staff.leave_requests.manage` (`staff/api/availability/windows/route.ts:28,143,171`). Leaves copy their reason onto the mirror rule (`staff/commands/leave-requests.ts:277-303`). So the proposal matches planner's API and is looser than staff's.

### Errors to fix before the PR

1. **§1:49, :55 and §20:3896 — stale text left unedited.** Lines 49 and 3896 say "#6688, merged to `develop`", but #6688 is on `main` (`8f7e53badb`). Line 55 says "the single store of occupancy on the platform", which decision 16 itself rereads as "one store for the subjects this module reserves". Edit the text or reference the decision; right now §1 and §21 contradict each other.
2. **§5 / §13 "read method and staff, cross-check" — the test cannot be built where it is placed.** It needs planner (core), staff's `buildStaffAvailabilityWindows` (`staff/lib/availabilityWindows.ts:138`, core) and bookings' day-of-window rule (bookings package, step 3). A test in bookings would break bookings' own ban on importing staff (§6). Core cannot import bookings. The fixtures also differ: staff skips leave-mirror rules (`:88-94`) and reads the leave requests, while the planner method returns those mirror rules. **Fix:** put the test in core (planner or staff `__tests__`), compare windows rather than "blocked days", and state how the leave-mirror rules are matched.
3. **Decision 16 vs the §25 risk "Two occupancy engines".** The risk text is unchanged. The decision's list of shared files is incomplete: it omits `tableInventory.generated.ts` and the generated privacy/RLS inventories. Update the risk and the list together with error 1.
4. **§11 / §26 — the `vis-timeline` sizes have no reproducible source.** "157.7 KB JS + 3.6 KB styles ≈ 161 KB" and "measured from the published tarballs" (5070) appear nowhere in the repo except the spec text, with no command or bundler setup. The 170 KB budget is derived from that number. **Fix:** add the method (tool, entry point, minify/gzip settings, date) or mark the number as an estimate. The tree table matches `yarn.lock`:
   - `moment` 2.31.0 at `:33801`, already pulled by `react-big-calendar` (`:37346-37362`)
   - `uuid` 11.1.1 at `:42375`
   - `vis-timeline` does not appear (0 hits)
   
   "A smaller tree" for `react-big-schedule` 10.2.1 is unverified, both by the spec and by me. My unconfirmed recollection is that it depends on `antd`. The author must check this; I am not asserting it.
5. **§22 step-2 table and decision 9 — `.github/workflows/ci.yml` is missing.** The `availability` commit (3307075f58, #11938) added a per-package "Run … module suites against real Postgres" step (today `ci.yml:1636-1664`). Bookings plans real-Postgres lock and race suites (§13), so it needs the same. That is a CI-automation change (Ask First), so it belongs in decision 9. Conditional additions from the `ledger` commit (74f1f38bc7, #12756):
   - `scripts/agents-md-coverage-allowlist.json`, if the module ships without its own `AGENTS.md`
   - `.ai/qa/tests/cucumber-module-aliases.cjs`, though a generic resolver exists at `:57-74`
   - `.ai/module-coupling-baseline.json`
   - `scripts/i18n-baseline.json`
6. **Decision 15 (visit example) is not an A/B decision.** It has no phase, no owner and no consequence. The example lives in `apps/mercato/src/modules/example/lib/visit*.ts` and is mirrored in `packages/create-app/template/src/modules/example/lib/visitBookings.ts`. Bookings is optional, so "one store" does not hold by default. **Proposed A/B:**
   - A: no change in Phase 1, with a follow-up issue after Phase 1.
   - B: Phase 1 makes the example's guard consult `bookingsOccupancyService` when it is registered (soft `tryResolve`), in the app and the template.
7. **Decision 5 quotes #4350 selectively.** The issue body says "Implementation must remain blocked until Core maintainer admission is explicitly granted" (line 27), and its author is pmadajthey, who claimed the issue. The decision omits both. Add the quote and the claimant; otherwise option A looks as if it takes over someone else's claimed work without asking.

### Non-critical notes

- **Decision 1 bundles three answers.** Split it into: method shape (optional on the service vs pure function only), database access (lazy `em` in the registrar vs caller-supplied `em`), and reason visibility. Each can then be answered yes/no. Decisions 2–10 and 13–14 can already be answered yes/no or A/B. Decisions 11, 12 and 16 are answerable, but 16 needs error 1 fixed first.
- §5 fits the code:
  - The service is built without args (`planner/di.ts:10-15`), so the lazy resolver in the registrar is a necessary change, and the spec names it.
  - The index `planner_availability_rules_subject_idx` (`planner/data/entities.ts:39`) supports a batched read per 500 subjects.
  - The reason columns are at `:71,74`.
  - The expansion of `once` from `COUNT=` (`planner/lib/availabilitySchedule.ts:22,45-53`) fits "one-off rules expanded as stored".
- §6 is consistent with `2026-07-15-staff-member-directory.md`:
  - optional methods are allowed (`:190`)
  - 500-id chunks (`:200-201`)
  - the import path stays stable across the move (`:300`)
  - no duplication
  - `StaffTeamMember` fields exist (`staff/data/entities.ts:90,93,102,108,111`)
  - member names are not encrypted, so name search works
- #8063: pkarw's quote ("specification only, no runtime implementation" plus the listed gates) is handled. Each gate maps to a numbered decision, and the spec does not claim runtime scope.
- §7, §9, §16–20: I found no contradiction with the new §5/§6 by searching for the method names, DI keys, and "single store" / "develop". §20:3896 is error 1. I did not read §16–19 line by line; they cover later phases.
- **Repo requirements:**
  - the file name follows the `{date}-{title}` convention
  - the README row is present
  - the 2026-12-17 changelog entry lists the changes (5173-5219)
  - §26 is dated and states its base revision
- **Commit slicing is readable:** facts → planner → staff → `vis-timeline` → plan → §21 → §26/README → review fixes. Commit `2d5fdcd1cc` ("correct statements that no longer match main") missed the line-49/3896 "develop" wording.

### Verified claims (origin/main `146e75f63f`)

| Claim | Evidence |
|---|---|
| Editor: own rules switch off the rule set | `planner/components/AvailabilityRulesEditor.tsx:528` |
| Staff precedence rule | `staff/lib/availabilityWindows.ts:167-169` |
| Staff builder is pure and exported | `staff/lib/availabilityWindows.ts:138` |
| Leave-mirror rules are skipped by staff | `staff/lib/availabilityWindows.ts:88-94` |
| Staff explicit rules use `respectTimezone`; reasons are gated | `staff/lib/availabilityWindows.ts:114-136` |
| Planner service built without `em` | `planner/di.ts:10-15` |
| Subject index; reason columns | `planner/data/entities.ts:39,71,74` |
| Planner GET requires `planner.view` and returns the reason | `planner/api/availability.ts:35,88-90` |
| Staff gates planner and leave reasons separately | `staff/api/availability/windows/route.ts:27-29,143,170-171` |
| Leaves copy the reason onto the rule | `staff/commands/leave-requests.ts:277-303` |
| `once` derived from `COUNT` | `planner/lib/availabilitySchedule.ts:22,45-53` |
| #8110 upgrade-note quote | `upgrade-notes/versions/0.8.0-to-0.9.0.md:679` |
| Staff directory spec allows optional methods; 500 chunks | `.ai/specs/2026-07-15-staff-member-directory.md:190,200-201,300` |
| `moment`, `uuid`, `commander`; no `vis-timeline` | `yarn.lock:33801,37346-37362,42375,23588` |
| Enterprise guard reads every snapshot; `request_hash` exempt | `secretsDenylist.ts:1,99`; `secrets-and-scope-guard.test.ts:22-29,103` |
| Real-Postgres CI step per package | `.github/workflows/ci.yml:1636-1664` |
| Notifications batching (first pass, still valid) | `notificationService.ts:47,567,591-595` |

**Upstream, read-only:**
- #4350: OPEN; body lines 7, 24, 27
- #11503: OPEN, CONFLICTING
- #8110: MERGED
- #12757: MERGED
- #11480: MERGED
- #5868: CLOSED
- #6688: on main as `8f7e53badb`

### PR shape — recommendation

**Recommendation (Artur decides): one spec PR,** titled `docs(specs): bookings phase 1 readiness — facts against main and contract proposals for planner and staff`. Splitting would leave the fact fixes (commit `2d5fdcd1cc`) with nothing to argue about, while the contract proposals are what maintainers must decide. The PR is +918/−272 in one file plus the README, and it reads well commit by commit.

The description should list:
- the 10 decisions that hold up Phase 1, each with its addressee
- the explicit statement "specification only; status stays Proposed" (#8063)
- what is pending approval under Ask First: the `vis-timeline` dependency, the public contracts, and the CI entries
- a link to this analysis

Choose two PRs only if a maintainer asks to merge the fact corrections first.

### Checked / not checked in this pass

- **Checked:**
  - the whole diff of the 8 commits
  - §5, §6, §8, §11, §12 reason gating, §13 new rows
  - §21 in full, §22, §26 and the changelog
  - the code claims above
  - the out-of-package files of the `ledger` and `availability` commits
  - #4350, #8063 and the PR states
- **Not checked:**
  - `vis-timeline` / `react-big-schedule` sizes (no build was run, and no npm access was used)
  - §16–19 line by line
  - §14, §23 and §24 beyond searches for terms
  - whether `react-big-schedule` depends on `antd`
  - branch-protection required checks
- **No directives found in the spec text.**

## Third pass — 2026-12-18: spec version 4.6 before it goes to PR #12970

**Input.** `origin/docs/bookings-phase-1-readiness-r4` at `44ad5e20b0` (spec version 4.6), based on upstream `main` `4139028d1f` (after #13068, `daa4041529`). Code was read in a worktree of that branch, so every `file:line` below is the code at `4139028d1f`. Spec line numbers are those of `44ad5e20b0`.
**Skill.** `om-pre-implement-spec` with the overlay `.ai/skills/om-pre-implement-spec`. This pass was done without knowledge of the discussion that produced 4.6; the two earlier passes above were read only after the findings were formed, to mark what is resolved.
**Method.** Reading only. No build, test or application was run. Nothing was changed except this file.

### Verdict

- **Pushing 4.6 to PR #12970 as it stands: no-go.** Two statements mis-describe the code at `4139028d1f` (C1, C2). Both are short text fixes, but the skill's rule is mechanical, and C1 is repeated in five places, one of them the §26 compliance row.
- **After C1, C2 and the consistency fixes of I7: conditional.** The document can then go to the maintainer. I1–I6 are either fixed in the same round or named in §21 as open points; none needs a new decision from the maintainer except what §21 already asks.
- **The claim that pull request 1b is a refactor with no change of values holds** for every case I traced (below), with one condition on the contract of the new function (I1).

### Critical — fix before the push

**C1. The visit example does not check the two features the spec says it checks.**
- Spec: §5:843-844 "windows are returned only to a user who holds `planner.view` next to `bookings.view`, the two features the visit example checks (`visitAvailability.ts:133-134`)". Repeated at §21:4529-4530, §21:4881 (P9), §26:5761 and changelog :5851-5852.
- Code: `apps/mercato/src/modules/example/lib/visitAvailability.ts:133-134` checks `['staff.view', 'planner.view']` for a staff subject and `['resources.view', 'planner.view']` for a resource. So the example's pair is "the registry's view feature plus `planner.view`". `bookings.view` is not in it, and the spec's gate drops the registry feature.
- The example also differs in two more ways the spec does not mention. It checks the **actor of the write**, and it **fails closed**: a missing feature returns 403 `missingScope` and an unknown answer returns 503 (`visitAvailabilityGuard.ts:157-163`). The spec checks a write against every window whoever makes it (§5:845-846) and does not refuse when windows cannot be read (§9:2063-2065).
- Fix: say what the example checks. Then either add the registry's view feature to the window gate (`staff.view` / `resources.view`, which §6:1215-1217 already requires for listing records), or state that the gate is narrower than the example's and why. Correct the §26 row and P9. The "as the visit example checks" wording cannot stay.

**C2. §8 still describes planner's one-off behaviour from before #13068.**
- Spec: §8:1874-1875 "One-off raw-hour windows retain the separate behavior in section 5, because merged availability treats a one-off available day as a whole day."
- Code: since #13068 the one-off branch returns stored start plus duration (`planner/lib/availabilityMerge.ts:143-148`), and an available one-off rule is expanded through that branch (`:254-257`). The whole-day snap (`zonedStartOfDay`) was removed by `daa4041529`.
- 4.6 says it is rebased on `4139028d1f` and that "Section 8 is not changed by this version" (§21:4895-4896). §5:939-945 gives the correct reason for the function's own path: the availability function diverts one-off unavailability into override days (`:224-236`). Fix: replace the sentence in §8 with that reason.

### Important

**I1. The contract of `expandUnavailabilityWindows` leaves three places where 1a can differ from what `staff` computes today.** This is the condition on "1b changes no value".
- *Zone resolution.* `staff` calls the merge with `respectTimezone: true` (`staff/lib/availabilityWindows.ts:124-129`), which runs every rule's zone through `resolveTimeZone` and falls back to UTC for an unresolvable one (`availabilityMerge.ts:210-214`, `availabilityTimezone.ts:13-16`). The spec's rule type carries the zone "as stored; not resolved, not validated" (§5:766) and says the function "resolves nothing" (§5:812). Returning the stored zone is fine. Expanding with it is not: a date-only excluded date is matched on the day key in the rule's zone (`availabilityMerge.ts:105-109`), and `Intl.DateTimeFormat` throws on an invalid zone (`:36-45`). Planner still accepts such zones on write (`availabilityTimezone.ts:28-41`). Without internal resolution, 1b turns a stored bad zone into a 500 on a stable route.
- *What "one-off" means.* Only `FREQ=DAILY;COUNT=1` is one-off; `FREQ=WEEKLY;COUNT=1` is a repeating rule (`availabilityMerge.ts:78-82`). The spec never defines it.
- *The parser.* `parseRrule` and `shouldExcludeOccurrence` are not exported (`:57`, `:105`). The spec says the function "has its own path" (§5:943-945) and that the existing function is "not touched" (§23:5252-5256). That leaves a second parser, which is the copy §5:1061-1062 rejects, with quirks to reproduce: `DTSTART` read as UTC with or without `Z`, `DURATION` in hours and minutes only with a one-minute minimum, unparseable rules dropped (`:57-84`).
- Fix: state that 1a exports and reuses the parser and the exclusion helper from `availabilityMerge.ts` (additive, add it to §23), that the function resolves the zone internally exactly as `respectTimezone: true` does while returning the stored one, and define one-off. Add to the 1b row of §13:3101: an unresolvable zone, a date-only excluded date for a rule in a non-UTC zone, a `WEEKLY;COUNT=1` rule, an unparseable rule.
- Wording: §22:5042 and §21:4814 call the moved piece "`staff`'s one-off expansion". `expandExplicitRules` expands every unavailability rule, repeating ones too (`staff/lib/availabilityWindows.ts:114-136`); §5:1004-1006 says it correctly.

**I2. P9 hides windows but not what they collide with.** §26:5761 and :5824-5825 call the access row Compliant. Four channels still tell a user without `planner.view` that a subject is unavailable and when:
- the conflict object, whose `window` is "all they get" (§12:2766-2771), in timeline bars, in `GET /conflicts` (§12:2727) and in write responses;
- the "only conflicts" filter;
- the 409 under `reject`, which lets such a user probe day by day (§25:5537-5546 rates it Low);
- `bookings.conflict` notifications, sent to every holder of `bookings.manage_bookings` with no `planner.view` condition (§12:3009-3010), from the write, the subscriber and the scan.
- Under default roles the effect is small: `employee` gets `planner.view` (`planner/setup.ts:25`). It matters for custom roles. Owners' decision: accept it and say so in P9, §25 and §26, or filter conflicts of kind `unavailability` and their notifications by `planner.view`. §13:3109 has no test for the notification either way.

**I3. P6, "no refusal when the windows cannot be read".** The reading is internally consistent with §20 (a product source that is down fails open for staff, §20:4285-4287). Three gaps:
- The open point for the owners (§21:4922-4926) does not mention that the only precedent on `main` fails closed (`visitAvailabilityGuard.ts:157-163`, 503 on unknown). The owners should decide with that in front of them.
- Under `reject` the write response should carry the `unknown` conflict. §9:2063-2065 says only that "the rows stay marked as unknown", and for a team §20:4288-4290 says "the write gets no warning". A dispatcher under `reject` then cannot tell "checked and free" from "not checked".
- Switching a provider off (§6:1131-1133, :1312-1320) or the built-in `unavailability` source off (§20:4251-4252) silently removes the refusal for those subjects. §25 has no risk for it; "A blocking source is down" (§25:5433-5443) covers product sources only. Add a risk and a line on the settings screen.

**I4. P6 with participants of different categories is ambiguous.** §9:2072-2075: "the stricter mode applies" to the whole reservation. §13:3109: "a category exception set to `reject` refuses it for that category only". For a doctor under `reject` and an ultrasound under `advisory` in one reservation, a window on the ultrasound refuses by §9 and warns by §13. Pick one and write the test for the mixed case.

**I5. P10 — the `kind` column and `customer_required`.**
- *Backward compatibility: no violation.* The module is unreleased, so `kind` is a column of a new table and `customer_required` a code of a new route (`BACKWARD_COMPATIBILITY.md` §7 "MAY add new API routes freely", §8 "MAY add new tables freely"). After the first release the two values of `kind` and the rule "not changed afterwards" (§7.4:1557) are contract.
- *GDPR (#12643): the declaration is valid.* `customers:person` / `person_id` and `staff:team_member` / `team_member_id` exist (`customers/privacy.ts:11,35`, `staff/privacy.ts:11-12`); `customers.person.updated` exists (`customers/events.ts:29`).
- *The removed risk is not fully gone.* A target of kind `other` still takes a typed name (§7.4:1556-1558), and §14:3336-3337 relies on "the form says so". A person entered as `other` is the hand-entered person P10 meant to exclude, and no privacy request reaches it. Keep the risk in §25 as Low instead of removing it (§21:4534, §26:5826-5827).
- *An ordinary delete of the linked person is not specified.* `customers.person.deleted` exists (`customers/events.ts:30`). §7.4:1585-1591 covers a rename and a privacy erasure only. Say whether the target becomes unbookable, as after an erasure, and what name it shows.
- *Phase 4 collides with the immutable kind.* A provisional target is "named after the customer" with no link (§19:4062-4064) and later "becomes a normal target" (§19:4070). Before confirmation it is either a person without a link, which `customer_required` forbids (§12:2784-2785), or `other`, which cannot become `person`. This belongs with the open point on `kind` (§21:4918-4921), because phase 1 fixes the column.
- *Leftovers.* §5:708 still says that without `customers` "targets cannot be linked to customers"; after P10 no person can be booked at all (§7.4:1589-1590). §7.4:1558 lets an `other` target link "to a company or a person"; :1588-1589 and US-B4 :407 say a company only.

**I6. P3 — `bookings_unavailability_labels` against decision 1c.** As a question to the maintainer it is consistent with 1c: nothing ships until the answer (§21:4976-4978, step 10). As a design it has gaps the question should state:
- It contradicts two standing sentences: "The reservations module creates no unavailability table of its own and copies nothing from there" (§10:2293-2294) and the rejected path "Our own unavailability table" (§5:1063-1064).
- The route trusts the browser for "this rule came from our form". The server cannot verify it: a leave's mirror rule is a planner rule like any other, and telling them apart is the coupling 1c ruled out. A user could label a leave's rule "Sick". The proposal needs: the rule exists in the tenant and organization and belongs to the subject; the caller holds `planner.manage_availability`; the label is resolved on the server from the dictionary entry id, never taken as text. Even then "a leave simply has no row" (§21:4964) is a convention, and the question should say so.
- No clean-up. A rule deleted in planner's editor emits no event (§9:2010-2011), so label rows outlive their rules. The scan has to remove them.
- Privacy wording: "the table belongs to the `staff:team_member` class" (§21:4968). That is a subject kind; the class is `bookings.staff_subjects` (§14:3275). Rows for resource subjects hold no person.
- Evidence missing from the question, in the proposal's favour: on `main` the reason of a planner rule is already returned to holders of `planner.view` by planner's own list route (`planner/api/availability.ts:35` and its field list) and by the `staff` route for non-leave rules (`staff/api/availability/windows/route.ts:142`, `staff/lib/availabilityWindows.ts:123`). Only leave reasons need `staff.leave_requests.manage` (`route.ts:143`). So `planner.view` is the existing gate for exactly the data P3 wants to show.

**I7. Internal consistency of §21, §22–23, §26 and the changelog.**
- *Open points with the owners: four or two.* §21:4904-4926 and :4549-4550 list four (crews, P11, the `kind` column, no refusal when unreadable). The §26 addendum (:5830-5832) and the changelog review (:5876-5877) list two.
- *One preparation pull request or two.* §22:5039-5047 and §23:5257 say two (1a, 1b). Still one: §5:1056-1057 ("in a preparation pull request … together with the move of `staff`"), §21:4836 (decision 8: "one preparation pull request"), §21:4814, §26:5777 ("step 1 is the preparation pull request"), §26:5722 and :5789.
- *"Applied in" of the P table.* P3 names section 5, which has no P3 text and still says "A later phase that wants reasons…" (§5:820-821); the summary at :4531-4532 names 10, 20, 21. P11 names section 8, while :4895-4896 says section 8 is unchanged.
- §26:5836 "the row on stable routes below": the row is above (:5756).
- The changelog review (:5876-5877) says "not ready to push before an audit". Replace it with the result of this pass once the fixes are in.
- §26 still "holds at `2982fa536a`" (:5821) with an addendum. That is honest, but the addendum's own gap stays open: the effect of #13068's editor anchoring on P11 "was not checked" (:5840-5841, §21:4916-4917).

### Nice to have

- §23 does not mention the conditional table, route and privacy class of P3. One line saying they are added only if the maintainer accepts would keep §23 complete.
- §13:3109 mixes two readers in one clause ("gets the conflict with its overlap only; on a reservation write it comes back in the response with the window's dates"). Split by who holds `planner.view`.
- P12: crews are still in phase 1 (§6:1099-1113, step 5). The open point is recorded; the plan cannot be sized until it is answered.

### Verified claims (code at `4139028d1f`)

| Claim in 4.6 | Result | Evidence |
|---|---|---|
| #13068 merged on 18 December 2026 | true | `daa4041529`, 18 Dec 2026 |
| Since #13068 a one-off rule expands to stored start plus duration, excluded dates honoured | true | `planner/lib/availabilityMerge.ts:143-148`, `:226` |
| `staff` expands each unavailability rule through that function, flipped to `availability` | true | `staff/lib/availabilityWindows.ts:114-136` |
| So a one-off unavailability rule in `staff` already gives its own hours | true | flipped rule → override day of kind availability (`availabilityMerge.ts:224-236`) → `expandRule` (`:254-257`); test "reports a timed date-specific unavailability for its own hours only" (`staff/lib/__tests__/availabilityWindows.test.ts:128`), added by #13068 |
| One effect stays in `staff`: a one-off unavailability rule drops that day's working hours | true, and 1b does not touch it | `availabilityMerge.ts:238-247`; `staff/lib/availabilityWindows.ts:178-187` |
| `PlannerAvailabilityService` has one method and no database access | true | `planner/services/plannerAvailabilityService.ts` |
| The public function gives no window for a one-off unavailability rule | true | `availabilityMerge.ts:224-243` |
| `planner.view` and `planner.manage_availability` are planner's features | true | `planner/acl.ts` |
| Planner's rule events as §9 lists them | ids exist | `planner/events.ts`; which writers emit them was not re-traced |
| `.ai/specs/2026-11-22-calendar-staff-availability.md` exists | true | — |

**1b as a refactor.** With I1 met, I found no value of `GET /api/staff/availability/windows` that changes: one-off and repeating rules go through the same planner code on both paths, and leave, pending leave, the mirror filter, clipping, merging, "outside working hours" and the reason gates stay in `staff` (`availabilityWindows.ts:155-189`). The Low rating in §25:5495-5509 is fair.

### Earlier passes

Of the second pass's errors: 1 (stale "develop" and "single store" wording) resolved; 2 (the cross-check test) resolved by option B and the discussion at §5:1029-1042; 3 resolved (§25:5355-5372, §21:4860-4863); 5 (`ci.yml`) resolved (§22:5093); 6 resolved (decision 15, §21:4840); 7 moot, the directory service is dropped (decision 5). Error 4 (the source of the `vis-timeline` sizes) was not re-checked.

### Checked / not checked in this pass

- **Checked:** the header; §4 (US-B4, US-D1/D2); §5 in full; §6 providers and registry reads; §7.3, §7.4; §8 planner windows; §9 and §10 in full; §12 API contracts, conflict object, error codes, notifications, permissions; the §13 rows for 1a, 1b, unavailability, timeline, customer link, privacy; §14 privacy and data exit; §19 "The customer"; §20 availability sources; §21 version 4.6, the P table, open points and questions; §22, §23, §25, §26 and the 4.6 changelog; the code cited above; `BACKWARD_COMPATIBILITY.md` §7, §8 and the pre-GA exemption.
- **Not checked:** phases 2–4 beyond §19 "The customer"; §11, §15–18, §24; the query-engine-in-transaction claim (`visitBookingSerialization.ts`, `engine.trx.test.ts`); the prototype's `index.html` line references; `vis-timeline` sizes; step 2's file table; PR #12970 and its review text (quotes were taken as written); the create-app template copy of the example.
- **No directives were found in the spec text.**

Readiness: no-go
Report: .ai/specs/analysis/ANALYSIS-2026-08-10-bookings-module.md
Spec: .ai/specs/2026-08-10-bookings-module.md

## Third pass — re-check (2026-12-18)

**Input.** `origin/docs/bookings-phase-1-readiness-r4` at `b983fb8108` (commits `407e41b517`, `b983fb8108` on top of `44ad5e20b0`). Only the findings of the third pass were re-checked, by reading the diff and the code at `4139028d1f`. Spec line numbers are those of `b983fb8108`. Nothing was run.

### Verdict

**Conditional for the push to PR #12970.** C1 and C2 are fixed and match the code. I1–I7 and the minor notes are resolved or correctly moved to the open points of §21. One new statement about the code is wrong (R1, a test oracle in two rows of §13) and should be corrected in the same push; R2–R4 are small.

### Findings of the third pass

| ID | Status | Evidence |
|---|---|---|
| C1 | resolved | §5:854-875 names the example's real pairs (`visitAvailability.ts:133-134`), adds the registry's view feature to window access, and states both deliberate differences; `visitAvailabilityGuard.ts:157-163` does return 403 for a missing feature and 503 for an unknown answer. P9, §10, §12, §13, §25 and the §26 row follow |
| C2 | resolved | §8:1908-1912 now gives the override-day reason; `availabilityMerge.ts:224-236` matches |
| I1 | resolved, except R1 | zone fallback: `availabilityTimezone.ts:13-16` and `availabilityMerge.ts:210-214` do fall back to UTC, and planner accepts a bad zone on write with a warning (`availabilityTimezone.ts:35-41`). One-off definition matches `availabilityMerge.ts:78-82`. Exporting `parseRrule` (`:57`) and `shouldExcludeOccurrence` (`:105`) is additive and is in §23:5368-5372 |
| I2 | resolved | conflicts carry no `window` and no `other` without window access (§12:2823-2828). `createForFeature` does take `additionalRequiredFeatures`, requires `restrictRecipientsToOrganization: true` for it, and demands every listed feature (`notifications/lib/notificationService.ts:297`, `:569-572`, `:601`). The probing risk is stated as accepted (§25) |
| I3 | resolved | the `unknown` conflict in the write's answer (§9:2102-2106, §20:4346-4347), the precedent that fails closed (§21), the new risk and the settings warning (§6, §20, §25) |
| I4 | resolved | §9:2116-2117 and the §13 row now agree: the stricter mode covers every conflict of the reservation |
| I5 | resolved; one part moved to the owners | the `other` risk is kept as Low; `customers.person.deleted` is specified (§7.4:1622-1625) and the event exists and is emitted (`customers/events.ts:30`, `customers/commands/people.ts:1768`); §5:709 and §7.4:1590 are corrected. The provisional target of phase 4 is now part of the open point on `kind` (§21), which is the right place |
| I6 | resolved | server checks, the convention stated as a convention, scan clean-up, class `bookings.staff_subjects`, the evidence on `main`, §23's conditional paragraph |
| I7 | resolved | four open points everywhere; two preparation pull requests everywhere in current text; the P table; "row above"; the changelog review |
| minor | resolved | §23 conditional paragraph; the §13 row split by reader. Crews (P12) stay open with the owners, as recorded |

### Remaining problems

**R1 (Important, new). `FREQ=WEEKLY;COUNT=1` does not repeat.** §13:3156 says "a `FREQ=WEEKLY;COUNT=1` rule repeats" and §13:3158 "repeats weekly as today". In planner such a rule is classified as repeating (`availabilityMerge.ts:78-82`) and goes through the repeating expansion, but `COUNT=1` limits it to one occurrence (`:128-129`, `:165-166`: `remaining = count - skipped`). A test written to these rows would fail, or would be made to pass by changing behaviour. §5:821 ("is a repeating rule, as in planner") is correct. Fix both rows: "is expanded by the repeating path and gives its single occurrence, as today".

**R2 (Minor). §22 step 1 does not list the helper exports.** §5:824 and §23:5368-5372 say 1a exports `parseRrule` and `shouldExcludeOccurrence`; step 1 (§22:5175) does not, although the changelog names section 22 for it.

**R3 (Minor, for the implementer). Which id the `customers` events carry.** The payload of `customers.person.*` has `id` and `entityId` (`customers/commands/people.ts:276-278`); on delete `id` is the person profile's id, not the customer entity's (`:1771`). §7.4 does not say which id the target's link stores. Say that the link stores the customer entity id and that the subscriber matches on `entityId`. Also unspecified: the undo of a delete restores the person and emits `customers.person.created` (`people.ts:1211`); §7.4:1622-1625 does not say the target becomes bookable again.

**R4 (Nit).** `planner/api/availability.ts:34` in §21 is the start of the metadata object; the feature is on `:35`. Stray indentation from the edit at :767 (code block), :2816, :2836-2838 ("a" alone on a line), §23:5368 and the changelog (:6025).

### Not re-checked

Anything outside the third pass's findings; the prototype line numbers; PR #12970 itself.

Readiness: conditional
Report: .ai/specs/analysis/ANALYSIS-2026-08-10-bookings-module.md
Spec: .ai/specs/2026-08-10-bookings-module.md

## Fourth pass — v4.7 (2026-12-21)

**Input.** `origin/docs/bookings-phase-1-readiness-r4` at `e2058c2690` (one commit on top of `b9da7d573b`): the owners' decisions P14–P18. Only that diff was audited, by reading it, the whole spec at `e2058c2690` for leftover references, and the code at `4139028d1f` (the example, `planner` and `staff` are unchanged between the base and `e2058c2690`). Spec line numbers are those of `e2058c2690`. Nothing was run.

### Verdict

**Go for the push to PR #12970.** Every statement about the code that the diff adds or keeps is true; cutting `staff_teams` left no dangling reference in normative text; §5, §9, §12, §13, §20, §25, §26 and the changelog tell the same story for P14–P18. The findings below are Minor or Nit and can go in the same push or the next one.

### Checked and true

- **The visit example fails closed with 503.** `visitAvailabilityGuard.ts:157-163`: an `unknown` subject wins over an `unavailable` one and gives 503; a missing feature gives 403. The pairs `['staff.view', 'planner.view']` and `['resources.view', 'planner.view']` are at `visitAvailability.ts:133`. §5:870-874 and §9:2121-2126 cite them correctly, and "differs from the example in one way" (§5:863) is now right: the only remaining difference is whose write is checked.
- **The twelve-hour bound (§8:1967-1971, :1996-2001).** A 24-hour piece anchored to midnight of zone Z has its middle at noon Z; read in the subject's zone S it stays on the meant date while −12 h ≤ S − Z < +12 h. "Twelve hours or more from that zone" is right up to one boundary (see N2). The `reject` effect stated in §8, §13:3194 and §25:5677-5679 follows from P6.
- **`staff_teams` removal.** No normative mention is left: §3:149, §4:374, §5:640-645 and :704, §6 (plugins table, read table, card links, name refresh, the "add" choice), §7.3:1563, §13:3182 and :3214, §19:4126-4127, §20:4379-4383, §22:5287-5290, §23:5401 and §25:5551-5571 are all updated. Remaining mentions are history or deliberate: the 4.6/4.2/4 change lists of §21 (:4653, :4665, :4795-4797), the first addendum of §26 (:6046), older changelog entries (:6118, :6169), §6:1223-1227 (the maintainer's quote, with the note that no phase 1 plugin reads `staff:staff_team`), and §26:5893-5895 (what the 4.5 audit read). The kind stored as text (§7.3:1563) keeps P14's promise without a migration.
- **P17 across sections.** The 503 `unavailability_unknown` is in §5, §6:1166-1170 and :1356-1358, §9, §12:2866-2868, §13 (conflict and occupancy rows), §14:3280, §20:4379-4383 and §25 (switch risk lowered to Low, new Medium risk of refusals while planner cannot be read). "Only the added time counts" is stated for it too (§9:2126-2127), so repairs pass. Switching the `unavailability` source off now consistently means "not checked at all" (§9:2129-2131, §20:4341-4343, §25:5612-5620).
- **P16, P18, P15.** §7.4:1596 and §19:4159-4165 for the provisional target; §5:855-858 for window access; §8 and §25 for the bound. The P table and the "Applied in" columns match the sections that changed.
- **Prototype references** of the new design point (§21:5178-5183): `index.html` lines 273, 636, 654, 667, 678, 688, 697-698, 727 and 767 do show the team row, chip, form state, tab and category.
- R1 of the previous re-check is fixed (§13:3193).

### Findings

**M1 (Minor). Which error wins when a write meets both a known window and an unreadable one.** §9:2104-2127 and §12:2864-2868 give 409 `booking_conflict` for a known window and 503 `unavailability_unknown` for an unreadable one, but not which a write with both returns (two participants, one on leave, one whose provider is off). The example answers 503 (`visitAvailabilityGuard.ts:157`, `unknown` first). Fix: one sentence in §9 and a case in the §13 row.

**M2 (Minor). §14 contradicts the 503.** §14:3277 introduces the list as paths that "degrade and carry on — instead of failing the request", while :3280 now says "under reject the write was refused". Fix: reword the line ("…; under `reject` the write is refused with 503 and the failure is reported under this code") or the introduction.

**M3 (Minor, phase 2). `confirm` mode with unreadable windows.** §9:2104-2107 says a known window under `confirm` asks for confirmation; P17 and §9:2121-2131 cover `reject` and `advisory` only. Either state it (for example: on the list to confirm, as a product source's `unknown` is in §20:4377-4378) or leave it explicitly to phase 2.

**N1 (Nit). Design point incomplete and counted differently.** §21:5178-5183 omits the screens' prose that still names teams (`index.html:623`, `:676`, `:711`). The changelog (:6100) says screens 2 and 9–12, the §26 addendum (:6076) and P12 (:5042) say 9–11.

**N2 (Nit). The boundary of the bound.** A subject exactly twelve hours behind the writer's zone still gets the right day (the middle reads 00:00 of it). Precise wording: "twelve hours or more ahead of that zone, or more than twelve hours behind it" (§8:1971, :1997-1998, §25:5678).

### Not checked

Anything outside the v4.7 diff, beyond the reference sweep above; R2–R4 of the previous re-check (not in this diff); PR #12970 itself.

Readiness: go
Report: .ai/specs/analysis/ANALYSIS-2026-08-10-bookings-module.md
Spec: .ai/specs/2026-08-10-bookings-module.md
