# LifePlanner OS: implementation handover and release report (Sprints 0–7)
**Date:** 29 Nov 2026 · **App version:** 1.0.0-rc1 · **Schema:** v2 · **Branch:** `claude/lifeplanner-os-2027-g49n2o`
**Baseline:** Master Handover v1.4 (unchanged) and package v1.0.

## Release classification: **READY WITH OPEN ITEMS**
Everything in Sprints 0–7 is built, and the deterministic tests pass (evidence below). The owner has verified on a real account that login, the gov.my allowlist and workspace setup work (M1). The remaining real-account and iPhone checks (M2–M10) must be run before this is treated as a release. **Sprint 8 (live clinical pilot) is BLOCKED** by design.

## Sprint status
| Sprint | Scope | Status |
|---|---|---|
| 0 | Repo, docs, harness, preview, trace matrix | Done |
| 1 | Auth, gov.my allowlist, private workspace, settings, shell | Done; **verified on the real MOH account** (setup) |
| 2 | Activities: create, edit, status, reschedule, archive, lists, log | Tested locally and in the browser |
| 3 | Repeats (series + occurrences), goals, reviews, top 3, carry forward | Tested locally and in the browser |
| 4 | Tag library, uploads, links, document-only entries, receipt fields | Tested locally and in the browser |
| 5 | Dashboard cohort, cards, SVG charts, documents/receipts explorer, CSV | Tested locally and in the browser |
| 6 | Backup, schema v2 migration, link re-validation, version-mismatch banner, docs | Tested locally |
| 7 | NutriFollow synthetic demo (separate project) | Tested locally (63 tests); **browser not yet run** |
| 8 | Clinical pilot | **BLOCKED** until institutional approval (see clinical README) |

## Evidence (commands run in this environment)
| Suite | Command | Result |
|---|---|---|
| Personal unit, contract and security tests, against fake Google services | `npm test` | **141/141 pass** |
| NutriFollow tests | `npm run test:clinical` | **63/63 pass** |
| Browser QA (Chromium) on a preview that runs the real server code against fakes | `npm run screenshots` | **71/71 pass**; screenshots in `docs/qa/sprint2/` |
| Real MOH account: setup (M1) | owner | **PASS** (29 Nov 2026) |
| M2–M10 real account and iPhone | owner | **NOT RUN** |

## Key design points
- **Identity.** The app runs as the visiting user, with server-side allowlists `ALLOWED_DOMAINS=gov.my` and `ALLOWED_EMAILS` that fail closed. A deployment set to run as the owner is detected and refused.
- **Storage.** Each person gets one workbook and a folder tree in their own Drive, created through the Drive API advanced service under the narrow `drive.file` permission, so the app sees only files it created. IDs are kept in User Properties only, and ownership is checked on every call.
- **Reliability.**
  - A per-user lock covers every write, and there is a version check on every mutable record.
  - The Operations journal makes retries return the original result instead of writing twice.
  - An interrupted create is recovered without duplicates.
  - An interrupted upload is reconciled through a marker stored on the Drive file.
- **Schema.** Version 2. Migration only adds columns and runs automatically on next use, so existing data is kept.
- **Repeats.** Each occurrence has a stable slot key (series ID plus original date). Occurrences are generated for today+90 days, plus any requested view (capped at 400 days), at most 500 per call, resumable, and never duplicated.
- **Analytics.** All dashboard numbers come from one server-computed cohort. Tags count when present on the task itself or on an attached document (one level only). Unknown actual time is counted separately, goals are kept separate, and receipt totals are per currency.

## Open items / risks
1. Real-account checks M2–M10, including iPhone upload of HEIC photos and the camera.
2. The `spreadsheets` permission technically covers all Sheets. The code opens only its own workbook, and only after an ownership check through `drive.file`. Hardening option: switch to the Sheets API under `drive.file`.
3. Uploads send the file as base64 inside the call. 10 MB works within Apps Script limits locally; this needs a real check on a slow mobile connection.
4. NutriFollow: browser check not yet run. The live connection stays BLOCKED, and access is controlled by the admin sharing the clinical workbook in Drive.
5. Charts are hand-drawn SVG rather than a pie/donut library. Status is shown as labelled horizontal bars for accessibility. Recorded as D-016.
6. `Index HTML.txt` (an iframe of an "MST form" Sheet) still needs the owner's review (D-010).

## Rollback
To roll back, paste the previous `deploy/apps-script` files from git history, or use Apps Script **Manage deployments → previous version**. The schema v2 columns are additive, so older code ignores them. Back up before any manual data change.

## Next step
The owner pastes the latest `deploy/apps-script` files (README → "Deploy or update") and runs checks M2–M10. Then either approve the release (**Deploy → New deployment**) or report issues.
