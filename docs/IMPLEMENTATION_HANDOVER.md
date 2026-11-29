# LifePlanner OS: implementation handover and Sprint 0+1 gate report
**Date:** 29 Nov 2026 · **App version:** 0.1.0-sprint1 · **Schema:** v1 · **Branch:** `claude/lifeplanner-os-2027-g49n2o`
**Baseline:** Master Handover v1.4 (unchanged) and package v1.0.

## Gate classification: **READY WITH OPEN ITEMS**
The code exists and the deterministic local tests pass. There were no unauthorized side effects: nothing was deployed, and no real Sheets, Drive files or clinical data were touched. The gate cannot be fully closed until the owner runs the real-account and real-device checks M1–M7 and V-01. Sprint 2 waits for the owner's gate review.

## What works now
| Area | Implemented |
|---|---|
| Identity | Google identity of the accessing user. Invite allowlist in Script Properties (defaults to invite_only, fails closed). Detects a deployment that runs as the owner instead of the user. Safe denial page with no data. |
| Workspace | Explicit onboarding creates **one** private folder "LifePlanner OS (private)", a `Documents` subfolder and a workbook in the user's own Drive. IDs are kept only in that user's User Properties. Setup is checkpointed, resumable, protected by a user lock, and checks that the caller owns the files. Ten categories and optional starter tags are seeded once. The workbook timezone is set to Asia/Kuala_Lumpur. |
| Schema v1 | Tabs: Tasks, Categories, Tags (with R3 columns), Goals, Recurrence, Documents, DocumentLinks, Reviews, Reminders, ActivityLog, Operations, Settings. Text columns are plain-text formatted. Migration only adds columns, keeps unknown columns and fails closed on a bad header. |
| Reliability | Operations journal: retrying a request ID replays the stored result, reusing an ID for a different change is rejected, failures are recorded, and `getOperationStatus` reports state. Settings use a version number and return CONFLICT when stale. |
| UI | Mobile-first sage/cream design with light/dark mode and four accent presets (WCAG AA checked). Bottom navigation on phones and a sidebar on desktop. Greeting by name, local date, planning-year switch banner, Today/Week/Month/Year tabs. KPI cards come from real data. Quick-entry form uses native date/time inputs, all-day and unscheduled toggles, venue and category. Today's agenda, dashboard workspace facts and privacy check, settings drawer. |
| Endpoints | `getBootstrap`, `provisionWorkspace`, `saveSettings`, `getOperationStatus` (and `doGet`). These are the only functions the browser can call; a test enforces this. |

## Deliberately not yet functional (labeled in the UI)
- **Save** on Quick add (Sprint 2). The button is disabled and a note says nothing is saved.
- Week/Month/Year lists (Sprint 2–3), tags library management and attachments (Sprint 4), dashboard charts, filters and receipts (Sprint 5).

## Evidence
| Test | Environment | Result | Artifact |
|---|---|---|---|
| Unit/contract/security (77) | Node 22, in-memory Google fakes | **PASS 77/77** | `npm test` |
| WCAG AA tokens (light, dark, all accents) | Node | **PASS** (included in the 77) | `tests/contrast.test.js` |
| Browser QA (36): overflow at 7 widths, 44px targets, onboarding with BUSY retry, toggles, settings and theme, denial page | Local Chromium, synthetic preview | **PASS 36/36** | `docs/qa/sprint1/browser-qa-results.json`, `*.png` |
| M1–M7 real deployment, two accounts, iPhone Safari | Owner's accounts and devices | **NOT RUN** | README "Manual checks" |
| V-01 `drive.file` scope covers DriveApp createFolder and moveTo | Real Apps Script runtime | **NOT RUN** | — |

## Commands
```bash
npm test
npm run screenshots
```

## Remaining risks
1. **Account and policy:** if the app is deployed from an institutional (moh.gov.my) Workspace account, admin policy may block it, and personal data would sit in the employer's tenant. Recommendation: deploy from a personal Google account.
2. **V-01 scope:** if `drive.file` is insufficient, use the full `drive` scope (broader consent screen). This needs owner approval.
3. **Unverified-app warning** for external colleagues. Fallback: a separate self-only deployment per person.
4. Apps Script + Sheets are not transactional. The journal and checkpoints make partial failures visible and safe to retry; they do not make writes atomic.

## Rollback
Nothing is deployed, so there is nothing to roll back. After deployment, use Apps Script **Manage deployments** to point `/exec` at the previous version. Schema v1 changes are additive only. A user's workspace can be removed by that user deleting "LifePlanner OS (private)" in their Drive and clearing the app's access in their Google Account. The app never deletes data itself.

## Exact next step
1. Owner decides which account deploys the app (Decision log, open item 1).
2. Owner follows README Option A, adds their email to `ALLOWED_EMAILS`, opens `/dev` and runs M1–M7 and V-01.
3. Owner reports the results, and on approval **Sprint 2** begins: task CRUD, quick add save, Save & add another, edit/duplicate/complete/undo/reschedule/archive, activity log, real Week/Month lists and date-boundary tests.
