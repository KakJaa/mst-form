# Requirements traceability: LifePlanner OS
Baseline: Master Handover v1.4 (`docs/source/LifePlanner_OS_2027_Development_Handover_v1.4.md`) and package v1.0.
Status values follow the Playbook: **planned · coded · tested locally · verified deployed · deferred · blocked**.
Updated: 29 Nov 2026 (Sprint 2).

| ID | Source | Requirement (short) | Sprint | Status | Evidence / artifact |
|---|---|---|---|---|---|
| NFR-01a | D, R1 | Execute as the accessing user, signed-in only, never anonymous | 1 | tested locally | `personal/appsscript.json`; `tests/static-security.test.js` (manifest) |
| NFR-01b | R1 | Invite allowlist in Script Properties, fail closed, defaults to invite_only | 1 | tested locally | `Auth.gs`; `tests/auth.test.js` |
| NFR-01c | R1 | Detect execute-as-owner misdeployment | 1 | tested locally | `requireIdentity_`; auth test "execute-as-owner" |
| NFR-01d | R1 | Per-user workbook + Drive folder, IDs only in User Properties, never sent to the client | 1 | **verified on real account (owner, 29 Nov 2026)** | `Workspace.gs`; workspace tests "no storage IDs" |
| NFR-01e | R1 | Idempotent, checkpointed, locked provisioning; no duplicate resources; seed once | 1 | tested locally | workspace tests: repeat, interrupted, partial seed, BUSY |
| NFR-01f | R4 | Two-account isolation; forged or shared workbook refused (ownership check); guessed activity IDs return NOT_FOUND | 1 / 2 / 6 | tested locally (fakes) · **real accounts NOT RUN** | workspace test "TWO-ACCOUNT ISOLATION"; README M4 |
| NFR-01g | R1 | Onboarding: display name, default year, theme, optional starter tags | 1 | tested locally + browser preview | `Onboarding.html`; `tools/screenshots.js` |
| NFR-01h | R1 | Profile drawer: signed-in email, preferences, account-switch guidance, no fake logout | 1 | tested locally + browser preview | `Settings.html` |
| NFR-03a | E, schema doc | Schema v1, header-name mapping, additive migration, never clears rows, keeps unknown columns, fails closed | 1 | tested locally | `Schema.gs`; `tests/schema.test.js` (incl. legacy fixture) |
| NFR-03b | schema doc | Operations journal: request IDs, replay, reject reuse, failed state, status lookup | 1 | tested locally | `Operations.gs`; `tests/settings-operations.test.js` |
| NFR-03c | F | Optimistic concurrency (version) and CONFLICT instead of last-write-wins | 1 (settings) / 2 (tasks) | tested locally (settings) | settings test "stale expectedVersion" |
| NFR-03d | E, L | Literal Sheets text (formula injection), CSV escaping helper | 1 | tested locally | `toSheetValue_`, `csvField_`; validation and schema tests |
| NFR-03e | F | Standard response shape; no stacks, secrets or personal data in errors or logs | 1 | tested locally | `respond_`; auth tests |
| NFR-02a | R2, H | Mobile-first layout, bottom nav, 44px targets, no horizontal overflow at 320–1440px | 1 | tested in local Chromium · **real iPhone NOT RUN** | `docs/qa/sprint1/browser-qa-results.json` |
| NFR-02b | R2 | Sage/cream tokens, light/dark, four accent presets, WCAG AA | 1 | tested locally | `tests/contrast.test.js` |
| NFR-02c | R2 | Personalized greeting, date, planning-year switch | 1 | tested in browser preview | screenshots |
| FR-01a | B | Two main pages (Planner, Dashboard); settings in a drawer | 1 | coded + browser preview | `Index.html` |
| FR-01b | B | Quick entry: title, horizon (default Daily), type, native date/time, all-day, unscheduled, multi-day, venue (+suggestions), meeting URL, category, priority, estimate, notes | 2 | tested locally + browser | `Tasks.gs` `validateTaskInput_`; `tests/tasks.test.js`; browser QA |
| FR-01c | B | KPI cards due today / completed today / overdue / next 7 days from real data | 1 | tested locally | `Tasks.gs` `summarizeTasks_`; `tests/tasks-summary.test.js` |
| FR-01d | B | Default categories (10) seeded once | 1 | tested locally | `DEFAULT_CATEGORIES`, seed tests |
| FR-01e | B, C | CRUD, Save & add another, edit, duplicate, complete (actual minutes)/undo, reschedule/carry forward, cancel, archive/restore, activity log, Day/Week/Month/Year lists, overdue, backlog | 2 | tested locally + browser · **real account NOT RUN** | `Tasks.gs`; `tests/tasks.test.js`; `docs/qa/sprint2/` |
| FR-02 | B | Recurrence, goals, reviews, top 3, carry forward | 3 | planned | — |
| FR-03 | P, Q | Attachments (30 across batches), document-only entry, receipts, claims | 4–5 | planned (Documents folder already provisioned) | — |
| FR-04 | R3 | Tag library: normalization, immutable IDs, aliases, rename, archive, Any/All | 4 | normalization coded + tested; library planned | `normalizeTagName_` tests |
| FR-05 | B, P, R3 | Dashboard filters, charts, cohort, export | 5 | planned (Sprint 1 shows real workspace facts only) | — |
| CL-01 | S | NutriFollow separate project, synthetic only | 7 | planned; live connection **blocked** | `clinical-demo/README.md`; static test "clinical boundary" |
| OPT-01 | G, I, K | Optional AI, reminders, Calendar, monetization | after core | deferred | `docs/DECISIONS.md` |
