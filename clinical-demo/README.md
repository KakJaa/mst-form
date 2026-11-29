# NutriFollow — SYNTHETIC clinical companion demo (Sprint 7)

> **SYNTHETIC DEMO — not for clinical use.** Every case, ward, clinician and time in this project is fictional.
> **The live connection is BLOCKED** (Sprint 8 gate closed). Never put real patient data in this repository,
> its workbook, prompts, logs, tests or screenshots.

## What this is

A mobile-first follow-up **workflow tracker** demo for high-risk malnutrition inpatient follow-up, built from
Section S of the master spec (`docs/source/06_NutriFollow_Clinical_Companion_v1.0.md`). It is **not** a diagnosis,
scheduling or clinical-decision system, and it does not replace the official clinical record.

It is a **completely separate Google Apps Script project**: its own manifest, deployment, workbook, Script Properties
and access list. It shares **no** code, sessions, storage, endpoints or bundles with the personal planner in `personal/`
(checked by `tests/static.test.js` in both directions). The personal planner does not link to it.

What the demo does:

- Reads **only** the bundled synthetic fixture (`fixtures/synthetic_cases.json`, embedded in `ClinicalFixture.gs`).
  Two snapshots (A and B) let an admin simulate source changes: duplicates, missing first assessment, invalid values,
  ward transfer, discharge, a row that disappears, readmission (new key and re-used key), a corrected first-assessment
  time, and exact 24 h boundary pairs.
- Validates a **versioned header mapping** (source header -> canonical field) and refuses to sync if it is invalid.
- Reconciles episodes by the **stable source case key** (never the row number). Repeated syncs change nothing.
  - Duplicate keys -> one episode (conflicting duplicates -> review queue).
  - Row missing from the source -> *Missing data / reconciliation*, **never** an automatic discharge or deletion.
  - Readmission -> a **new** episode, with no carry-forward of follow-up completion.
  - Missing/invalid first assessment -> manual-review flag; nothing is fabricated.
- Queue views: **Due today, Overdue, Upcoming, Completed, Discharge review, Missing data / sync issues**, filters by
  ward and risk, sort "overdue first, then nearest due". An episode can be in more than one view so nothing is hidden.
- **Due times are entered by clinicians** (with a reason and an explicit confirmation). A suggestion (tomorrow 09:00)
  can be filled in but is never applied without the clinician ticking "I confirm". Original due times are kept.
- Follow-up events are **append-only**: actual contact time, outcome (`performed`, `attempted_not_seen`, `deferred`,
  `not_applicable` with reason), author and a separate entered-at time. Attempted/deferred keep the follow-up
  outstanding. Corrections and voids add a new linked row with a reason; the original row is never edited.
- Source-confirmed discharge stops future scheduling; outstanding history is kept and shown in Discharge review.
- Synthetic KPIs with explicit numerators, denominators, date range and as-of time. **Unknown is a separate bucket and
  never counts as a pass.** Episode counts are labelled separately from task and event counts.
- Stale/failed sync banner, last successful sync time and a manual **Refresh** button. A failed sync never means
  "no outstanding cases".
- A visible lavender banner and a diagonal watermark "SYNTHETIC DEMO — not for clinical use" on every screen.

### The 24 h rule is NOT a due date

`first_assessment_at + 24 h` is only the **earliest time a performed follow-up can qualify for the demo audit
measure** (exactly +24 h 00 m qualifies; +23 h 59 m does not). It never creates, moves or defines a due time.
"Overdue" is computed **only** from the clinician-entered due time. The rule is a demo setting, not an approved clinical
rule, and can be switched off in Setup. The pre-discharge measure uses the window [discharge − 24 h, discharge],
inclusive at both ends — a **demo assumption** pending an approved policy.

## Files

| File | Purpose |
|---|---|
| `appsscript.json` | Execute as **user accessing**, access **ANYONE** (signed-in Google accounts only, never anonymous), `Asia/Kuala_Lumpur`, V8, scopes `userinfo.email` + `spreadsheets` only |
| `Code.gs` | `doGet` + the only public endpoints; every one calls `requireClinicalRole_` first |
| `ClinicalConfig.gs` | Constants, schema, roles/permissions, `LIVE_SOURCE_ENABLED = false` |
| `ClinicalValidation.gs` | Pure validation, literal-cell escaping, strict timestamps, fixed UTC+8 helpers |
| `ClinicalAuth.gs` | `CLINICAL_ROLES` allowlist, fail closed, execute-as check |
| `ClinicalStore.gs` | One clinical workbook, idempotent provisioning, tables, script lock, settings, operation journal |
| `ClinicalSource.gs` | Synthetic adapter, mapping validation, live-source gate (refused / BLOCKED) |
| `ClinicalFixture.gs` | GENERATED copy of `fixtures/synthetic_cases.json` (`node clinical-demo/tools/build-fixture.js`) |
| `ClinicalSync.gs` | Reconciliation plan (pure) + write, preview, sync log |
| `ClinicalEpisodes.gs` | Queue, episode detail, clinician due times, review acknowledgement |
| `FollowUpRules.gs` | Pure rules: audit qualification, pre-discharge measure, status classification, freshness |
| `FollowUpEvents.gs` | Append-only events, corrections/voids, partial-write recovery |
| `ClinicalDashboard.gs` | Synthetic KPIs with denominators and unknown bucket |
| `ClinicalAudit.gs` | Append-only audit trail (no raw source rows) |
| `Index.html`, `Styles.html`, `Client.html` | Mobile-first sage/cream UI, `textContent`-only rendering, native inputs, light/dark |
| `tests/` | `node:test` suites + a **copy** of the fake Google services (`tests/harness/`) |
| `tools/build-fixture.js`, `tools/bundle.js` | Regenerate the embedded fixture; bundle for paste deployment |

Workbook tabs (created by Setup): `Episodes`, `FollowUpTasks`, `FollowUpEvents`, `SyncLog`, `SourceMapping`,
`Settings`, `Operations`, `AuditLog`. All columns are formatted as plain text.

## Run the tests (no Google account needed)

```bash
npm run test:clinical
# same as: node --test clinical-demo/tests/*.test.js
```

Tests use a fixed clock (29 Nov 2026 10:00, Asia/Kuala_Lumpur) and in-memory fakes. Production always calls the
real Google services.

## Deploy as its OWN project (beginner steps)

Only do this with explicit approval from the project owner. **Do not** reuse the personal planner's Apps Script
project, deployment, Script Properties or workbook. **Do not** run `clasp push` unless you have verified the target
`scriptId` is the new NutriFollow demo project.

1. Build the paste bundle: `node clinical-demo/tools/bundle.js` -> `clinical-demo/dist/` (git-ignored).
2. Go to <https://script.google.com> -> **New project**. Name it `NutriFollow SYNTHETIC DEMO`.
3. Project Settings (gear) -> tick **Show "appsscript.json" manifest file**. Replace its contents with
   `dist/appsscript.json`.
4. Replace the default `Code.gs` with `dist/Code.gs`. Add HTML files named exactly `Index`, `Styles`, `Client` and paste
   the matching `dist/*.html` contents. Save.
5. Project Settings -> **Script Properties** -> add `CLINICAL_ROLES` with JSON, e.g.
   `{"demo.admin@yourdomain.example":"admin","demo.clinician1@yourdomain.example":"clinician"}`.
   Unknown accounts, invalid JSON or unknown roles are denied. Do **not** set `CLINICAL_WORKBOOK_ID` by hand.
6. **Deploy -> New deployment -> Web app**: *Execute as*: **User accessing the web app**; *Who has access*: **Anyone with a
   Google account** (or your domain). Never "Anyone" anonymous or "Execute as me".
7. Open the `/exec` URL as the **admin** account, approve the consent screen, go to **Setup** and press
   **Create demo workbook** (optionally with the synthetic clinician entries). This creates ONE private spreadsheet in
   the admin's Drive and stores its ID in Script Properties (never sent to the browser).
8. In Google Drive, share that workbook (Editor) **only** with the allowlisted demo clinician accounts. The app runs as
   each user, so the sheet ACL is the real data boundary: anyone with direct sheet access can see all rows; the demo does
   not claim row-level security.
9. Test with two clinician accounts and one account that is **not** on the allowlist (must see the denial page).
   Test on iPhone Safari: banner visible, inputs do not zoom, dialogs scroll.

## Live source gate — BLOCKED (Section S7)

`saveSourceConfig` refuses any non-synthetic adapter. Without an `approval` block
(`institution_approval_ref` + `approved_source_id`) it returns `LIVE_SOURCE_REFUSED`; with one it still returns
`LIVE_SOURCE_BLOCKED`. Refused/blocked values are never stored or logged, and no live adapter code exists
(`LIVE_SOURCE_ENABLED = false`). Sprint 8 stays blocked until **all** of the following exist:

- [ ] Written institutional ICT and data-governance approval for the storage and deployment
- [ ] Approved clinical deployment, storage location, roles and devices
- [ ] Source sheet entered directly in approved setup; tab name and column headers confirmed
- [ ] Stable admission/episode key confirmed (no names or row positions)
- [ ] Risk inclusion, ward, initial assessment, last follow-up and discharge fields confirmed
- [ ] Policy-defined due interval/eligibility and responsible-clinician assignment signed off by the clinical lead
- [ ] Read-only access confirmed, or write-back separately authorized
- [ ] Refresh cadence, approved identifiers and retention agreed
- [ ] Tests by two clinicians plus an unauthorized-account denial check
- [ ] Direct sheet ACLs reviewed (least privilege), backups and rollback plan agreed

Request only headers or fully synthetic samples for planning. No source has been inspected, no automatic sync is set
up and no clinical rule has been validated.

## Known limits (demo)

- No scheduled sync trigger (manual Refresh, plus an automatic refresh on load when the last sync is stale/failed).
- No clinical tags, export or optional supervisor role yet; Follow-Up History is inside the per-case History dialog.
- A correction does not remove a next follow-up that the corrected event created; adjust it with "Change / add due".
- Apps Script + Sheets is not transactional; the Operations journal and request-ID recovery make partial writes
  visible and repairable. Move to an approved database if scale or access needs exceed Sheets.
