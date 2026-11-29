# Development progress log: LifePlanner OS
Newest entry first. Record only real evidence and never invent results.

## 2026-11-29: Sprints 3–7, release candidate 1.0.0-rc1 (schema v2)
**Owner request:** "complete all sprint". Sprint 8 stays BLOCKED (clinical approval gate).

- **Sprint 3:**
  - repeat engine (daily, weekly, monthly day-number or ordinal, yearly; clamp or skip; end date or count) with stable slot keys and bounded generation;
  - edit "this occurrence" or "this and following" (history kept), skip an occurrence;
  - goals (manual or linked-task progress), reviews (week, month, year), Top 3, Move all to today;
  - the **+** button now starts a new entry; the link field accepts any web address.
- **Sprint 4:** tag library (normalized names, aliases, rename, archive, similar-name check, picker and manager); private Drive uploads (type and signature checks, 10 MB, retry and orphan reconciliation); links; one document attached to many activities; unlink; archive; receipts in minor units per currency.
- **Sprint 5:** dashboard on one filtered cohort with tags inherited from documents; cards, SVG charts with table views and drill-down; Documents & receipts explorer; formula-safe CSV export saved privately.
- **Sprint 6:** Back up now; automatic schema v2 migration; links re-checked on open; version-mismatch banner; README and handover rewritten.
- **Sprint 7:** NutriFollow synthetic demo, built as a separate project by a delegated agent; its tests were re-run independently here.
- **Bugs caught by tests and fixed:**
  - the tag suggestion list could cover the Save button;
  - repeat-preview answers could arrive out of order;
  - a stacked drawer sat underneath its own backdrop;
  - charts were sized too small on desktop;
  - the today list showed overdue items twice.
- **Evidence:**
  - `npm test` 141/141;
  - `npm run test:clinical` 63/63;
  - `npm run screenshots` 71/71.
- **Not run:** owner checks M2–M10 and a NutriFollow browser check.

## 2026-11-29: Sprint 2 (core activities), app version 0.2.0-sprint2, schema v1 unchanged
**Sprint 1 gate (real account, owner):** M1 passed: the private workspace was created in the owner's MOH Drive through the Drive API under `drive.file`. Login, the gov.my allowlist and onboarding work in production.

### Done
- Activities are tasks and events. New endpoints: `listTasks`, `getTask`, `saveTask` (create and edit), `setTaskStatus` (complete with actual minutes and note, undo, in progress, cancel), `rescheduleTask` (moves the same activity and keeps the length of multi-day items), `archiveTask` and `restoreTask`.
- Validation: dates, end time after start time, overnight items via the "until" date, all-day, unscheduled, https meeting links only, category belongs to the user, blank minutes stay unknown (not zero).
- Version check on every change (CONFLICT instead of overwrite), retry protection through the journal, recovery of an interrupted create with no duplicate, and an activity log with old and new values for each change.
- UI:
  - Save and Save & add another, with an inline server error message; typed text is kept.
  - Online meeting link field and venue suggestions from the user's own history.
  - Today/Week/Month/Year lists with previous/next/Today navigation, an Overdue section (earlier days) and a "No date yet" backlog.
  - Details drawer: complete, undo, start, reschedule (tomorrow or next week), edit, duplicate, cancel and archive (with confirmation), restore.
  - Goals are disabled with the label "Sprint 3".
- The preview now runs the real server code against simulated Google services in the browser.

### Evidence (local)
- `npm test`: 98/98.
- `npm run screenshots`: 48/48 in Chromium. Covers save, server validation, complete/undo, reschedule, week view, edit, archive, no duplicate rows and 7 widths. Screenshots are in `docs/qa/sprint2/`.

### Not run yet (owner)
- Real-account checks of Sprint 2 flows on laptop and iPhone Safari.

## 2026-11-29 (later): first real-account trial by the owner
- Real test (owner, MOH account): the app loaded and the gov.my domain allowlist admitted the owner, so **the identity and allowlist work in production**.
- Setup failed at step `create_folder`: DriveApp requires the full Drive scope (V-01 failed). Fixed by switching to the Drive API advanced service under `drive.file` (D-013). Setup errors now name the failing step and give a redacted Google reason.
- Added `ALLOWED_DOMAINS` (gov.my, D-012) and a 4-file copy-paste bundle in `deploy/apps-script/`.
- Local evidence: `npm test` 84/84 and browser QA 36/36. Real-account retry is pending.

## 2026-11-29: Sprint 0 + Sprint 1 (foundation)
**Branch:** `claude/lifeplanner-os-2027-g49n2o` · **App version:** `0.1.0-sprint1` · **Schema:** v1

### Done
- Read the full documentation package from Google Drive through the connector: ZIP `LifePlanner_Claude_Code_Package_v1.0.zip` (11 documents). `LifePlanner_Master_LATEST.md` matches Handover v1.4 (72,053 bytes).
- Sprint 0: repo structure, `CLAUDE.md`, `.gitignore` (excludes clasp and credentials), read-only `docs/source/`, traceability matrix, decision log, test harness with Google service fakes, separate `clinical-demo/` directory, local preview and browser QA tooling.
- Sprint 1:
  - manifest (runs as the accessing user, signed-in accounts only, KL timezone, minimal scopes)
  - identity and invite allowlist that fail closed
  - per-user private workspace provisioning (idempotent, checkpointed, locked, ownership-verified)
  - schema v1 (12 tabs) with additive migration
  - Operations idempotency journal
  - profile and settings with optimistic concurrency
  - onboarding
  - responsive planner shell: greeting, year banner, horizon tabs, KPI cards from real data, quick-entry UI, today's agenda
  - dashboard showing real workspace facts
  - settings drawer, light/dark mode and four accent presets

### Test evidence (local)
- `npm test`: **77/77 pass** (unit, contract, security/static, WCAG contrast). Run with the in-memory fakes in `tests/harness/gas-fakes.js`.
- `npm run screenshots`: **36/36 pass** in local Chromium against the synthetic preview, at widths 320/375/390/430/768/1024/1440. Results and screenshots are in `docs/qa/sprint1/`.

### Not run (needs owner's Google accounts or devices)
- Real deployment, OAuth consent, real Sheets/Drive provisioning and ACL check, two real accounts, real iPhone Safari (README checks M1–M7).
- V-01: confirm the `drive.file` scope works for folder creation and `moveTo` in the real runtime.

### Bugs found and fixed during this sprint
- A comment in `Login.html` contained a literal `<?= ?>`, which Apps Script would have tried to evaluate as a scriptlet. The preview build caught it and the comment was fixed.
- On mobile, the sticky "in development" note covered form fields while scrolling. The note moved to the top of the form, and only Save stays sticky.

### Outstanding
- Sprint 2 (task CRUD, quick add saving, activity log) starts only after the gate review.

## 29 Nov 2026 — v2.0.0 Work Management Edition

### Done
- Phase 0 audit and migration plan (`docs/v2/V2_AUDIT_AND_MIGRATION_PLAN.md`).
- Schema v3, additive: 19 tabs. User-approved, backup-first, repeatable migration.
- Five modules:
  - My Tasks (home)
  - Activities
  - Project Planner, with Contacts, Gantt and reviewed email + EmailLog
  - Calendar
  - Dashboard, with drill-down
- Category Manager (the 14 official categories) and Tag Manager (merge, usage counts).
- Reference links and files on every record type.
- Archive & deleted view.
- CSV, XLSX and private Google Sheets exports.
- Documentation in `docs/v2/`: master requirements, client API, migration guide, testing & deployment, changelog.

### Test evidence (local, synthetic data)
- `npm test`: **154/154 pass**.
- Browser QA:
  - qa-v2-core: **44/44 pass**
  - qa-projects: **61/61 pass**
  - qa-calendar-dashboard: **26/26 pass**
  - Widths checked: 390px and 1280px.

### Bugs found and fixed
- Removing `migrated_to='task'` rows from My Tasks by mistake.
- A Buffer used in the browser fakes.
- Desktop page scrolling sideways because of a wide dashboard chart (now `minmax(0, 1fr)`).
- A duplicate helper name between Email.gs and Export.gs.
- A demo seed task that turned overdue in the evening.

### Outstanding (needs the owner)
- Approve and paste the deployment.
- Real consent screen.
- Migration review of the 2 live records.
- Checks V1–V11, including iPhone Safari.
- Confirm that a real XLSX export works and that a test email reaches only yourself.
