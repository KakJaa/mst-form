# Validation, deployment and release gates v1.0
Baseline v1.4 | no tests executed yet. All statuses NOT RUN until developer records reproducible evidence.

## Acceptance matrix
| Test ID | Action | Pass criterion |
|---|---|---|
| A01 | Open app with account A then B, enter unique records | Different Sheets/Drive, no cross-account IDs or cache/export |
| A02 | Deny consent, remove allowlist, tamper with request | Fail closed, no data; no token/stack leakage |
| A03 | New setup twice/concurrent, migrate populated fixture | No duplicate resources, no overwritten data, versioned migration |
| A04 | Task with date/time/venue, multi-day/all-day/undated | Correct save/reload; exact due logic local timezone |
| A05 | Recurrence weekly/monthly 31st/leap-day, edit this+future, retry | Stable unique slots, explicit skip/clamp, history preserved |
| A06 | Complete/undo/archive/carry-forward, conflict | Correct counts, no duplicate and audit logged |
| A07 | Tags Meeting/meeting/#MEETING, rename alias/archive; 500 tags | One ID, selectable reuse, history intact; Any/All correct |
| A08 | 30 attachments over batches; invalid type, 10MB, retry | Real Drive files private, no duplicates, partial failures shown |
| A09 | Link one doc multiple tasks, unlink, document-only | Unique documents, no fake task, no unauthorized file |
| A10 | Filter date/category/venue/status/tags, chart drill-down | All task charts same deduped cohort, export matches, null actual time excluded |
| A11 | Receipts null/zero, MYR/other currency, claim status | Minor units exact, no mixing currencies, no tag as claim state |
| A12 | iPhone Safari (real device), iPad, desktop | 44px controls, no page overflow, native date/time, camera/Files, progress, readable charts |
| A13 | Offline/network quota/partial write, stale result | Draft preserved, retry safe, no false success, repair report |
| A14 | malicious text/formula/CSV, forged IDs and upload type | literal safe display and exports, deny invalid |
| A15 | Backup restore fixture, revocation, rollback version | Restore scoped data, no loss, clear user instructions |
| C01 | Synthetic sync duplicate/missing/changed source | Stable episode, missing not discharge, stale banner |
| C02 | Exact 24h tests, late/attempted/deferred/discharge/readmission | Distinct scheduling and audit; unknown not pass; correct denominator |
| C03 | Clinical auth and personal access | Separate deployments, personal cannot query clinical, no live source |
| C04 | Institutional pilot | BLOCKED until written approval, local rules, approved storage & test signoff |

## Beginner deployment procedure (developer must verify current tooling)
1. Install Node LTS and Git on laptop; optional `npm install -g @google/clasp`, enable Apps Script API and `clasp login` using intended development account. Do not paste credentials into chats. Alternatively create standalone project at script.google.com and paste full provided .gs/.html and manifest files.
2. Create dev script (not production); set V8/timezone, review minimum scopes, configure server-side allowlist, run local tests and integration fixtures. `clasp create --type webapp` and `clasp push` only after verifying target script ID and working tree (clasp can replace remote files). Keep `.clasp.json` local. Review latest clasp docs https://developers.google.com/apps-script/guides/clasp .
3. Deploy > New deployment > Web app, execute as accessing user, access signed-in Google accounts/domain as allowed. Never anonymous or shared execute-as-owner. Test account A & B in separate browser profiles. Consent and org restrictions may block shared deployment; if so use independent self-only deployments. Keep `/dev` editor test separate from release `/exec`. Verify provisioning, actual Sheets/Drive ACLs, uploads and dashboard. Do not deploy clinical source.
4. Record deploy ID/version, backup, rollback instructions, release notes, test artifacts and known issues. Owner approves release after security and device tests. No actual release assumed. Add home screen via Safari if supported; online required. Trigger opt-in and Calendar/AI remain off by default. Rollback to prior code version only after checking schema compatibility; never blindly roll back data.
5. Clinical demo separate project with synthetic source; institution-approved pilot is separate future gate. Do not enter live data during test.

## Evidence template
Test ID | environment/account/device (pseudonym) | build/version | input fixture | expected | actual | PASS/FAIL/BLOCKED/NOT RUN | artifact path | tester/date. Record unit, contract, browser, real account and restore tests separately. No screenshot may contain sensitive data. Do not mark tests pass without evidence.

## Source acceptance and setup

## L. Acceptance tests / definition of done

- Setup creates missing tabs without overwriting existing records; repeated setup is safe. Unauthenticated or non-allowlisted accounts cannot use protected endpoints. Two allowed Google accounts can use the same link but cannot retrieve one another’s data; each spreadsheet and attachment folder remains private. Test actual accounts after deployment; never switch to anonymous access to solve authorization issues.
- Save a dated event 2027-01-04 09:00–10:00, venue Meeting Room A; refresh and verify persisted values match. Reject end before start unless explicitly valid multi-day date/time range. All-day event has no times.
- Undated task and annual one-off goal are valid. Undated items never counted overdue. Goal not double-counted as task. Duplicate save request creates one record. Stale version returns conflict.
- Daily repeating task, selected weekdays, weekly Monday, monthly 31st default clamp, monthly skip option and yearly leap-day edge cases. Correct behavior in February 2027, leap-year 2028, year boundaries and Monday–Sunday range. Completing one occurrence leaves future occurrences pending. Re-running generation creates no duplicates. Rescheduling keeps original occurrence key. Series split preserves completed history; cancel/skip affects selected instance.
- Dashboard combined date/category/status/venue filters yield identical table and due-cohort chart totals. Verify empty data, cancelled/skipped exclusion from actionable denominator, past completions, completed-in-period distinction and missing actual duration. Completion rate = completed / (pending + in_progress + completed) among eligible filtered task occurrences, excluding cancelled/skipped and archived; zero denominator displays N/A. Upcoming and overdue use current local date/time and intersect active filters; clearly label upcoming seven days window. Actual hours = sum recorded actual minutes / 60 for displayed task/event cohort; label events inclusion. Monthly chart planned denominator includes same eligible due cohort, completed subset. Goals reported separately. No demo values in production.
- Search case-insensitive; malicious formula-like text remains literal; HTML/script injection displays as safe text; CSV safe for spreadsheets. Invalid input never corrupts sheet. Test network failures, retries, conflict handling and log repair. Check no credentials in UI, URL, logs or repository.
- Phone form has date/time/venue visible, keyboard works, controls not clipped, charts readable, no horizontal page overflow. Test iPhone/iPad/desktop and actual authenticated deployment with two-user isolation. Verify all UI actions work and no placeholder features are labeled functional.



## M. Beginner setup and delivery

1. Create a standalone Apps Script project, rather than binding the app to one user's workbook. Add delivered files and set project timezone. Configure invitation allowlist and app-wide non-secret defaults in Script Properties. Do not put personal workbook or folder IDs there.
2. Deploy > New deployment > Web app. Execute as user accessing the web app; access anyone with a Google account (or same domain for eligible Workspace deployments). Never choose anonymous. Review OAuth scopes, consent configuration, domain policies and external user/test-user/verification requirements before sharing. If account restrictions block shared deployment, use separate private deployments as a fallback, not execute-as-owner with open access.
3. Visit /exec as first authorized account, grant permissions, choose display name and preferences, then run idempotent per-user onboarding to create private sheet and Drive folder and initialize tabs. Existing v1.2 data migration must be separately authorized and backed up; do not overwrite it. No user storage ID should be accepted from browser parameters.
4. Add sample task and upload sample PDF, verify private workbook and folder, refresh dashboard. Open using a second invited account and verify independent provisioning and cross-account denial; use real test accounts without real private data.
5. Share the /exec URL only with intended colleagues after testing. They sign in and provision their own workspace. Provide steps for account switching using Google account controls; app logout must not pretend to terminate the entire Google session.
6. Update managed deployment versions, keep source repository and per-user backups, include troubleshooting for missing OAuth grants, domain restrictions, stale deployments, quotas, account selection and migration. Never publish sheets to web or include user data in source.

