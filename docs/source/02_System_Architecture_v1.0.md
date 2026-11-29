# System architecture & API contracts v1.0
Baseline v1.4 | proposed, not built.

## Deployment topology
Browser (HTML Service, native inputs, CSS, JS, SVG/Chart.js) → google.script.run RPC → Auth/Workspace → Validation/Service → Repository → personal private Sheets and Drive. No public CSV or JSON, anonymous endpoint or shared owner execution. Separate clinical app, separate source adapter, restricted datastore; no shared endpoints or client bundles with patient fields. Optional generic reminder only in personal workspace. Per-user trigger execution optional; do not assume triggers are installed. Start with vanilla JS, no React build required. Use V8, Apps Script manifest, HTML partials. Apps Script quotas vary; batch reads/writes and bound query windows. References: https://developers.google.com/apps-script/guides/web ; https://developers.google.com/apps-script/guides/html/reference/run ; https://developers.google.com/apps-script/guides/properties ; https://developers.google.com/apps-script/guides/services/quotas .

## Source tree (local Git repository)
```text
CLAUDE.md
README.md
package.json
.gitignore
docs/ (master + this package)
personal/ (.clasp.json local-only)
  appsscript.json
  Code.gs Auth.gs Workspace.gs Config.gs Profile.gs
  Repository.gs Schema.gs Validation.gs Operations.gs Audit.gs
  Tasks.gs Recurrence.gs Goals.gs Tags.gs Categories.gs
  Documents.gs Receipts.gs Dashboard.gs Settings.gs Reviews.gs Reminders.gs
  Index.html Styles.html Client.html Planner.html Dashboard.html Charts.html
  Documents.html Tags.html Settings.html Login.html
  Tests.gs
clinical-demo/ (separate script and deployment, synthetic only)
  appsscript.json Code.gs ClinicalAuth.gs ClinicalConfig.gs ClinicalSource.gs
  ClinicalSync.gs ClinicalEpisodes.gs FollowUpRules.gs FollowUpEvents.gs
  ClinicalDashboard.gs ClinicalAudit.gs Index.html Styles.html Client.html Tests.gs
  fixtures/synthetic_cases.json
 tests/ (pure logic, fake repository contract, security tests, browser tests)
```
Actual clasp layout may be flat; configure project roots independently. Never push clinical code to personal script. Local tests use isolated adapters; production real Google storage. Keep .clasprc.json, OAuth credentials, script IDs and live exports out of Git.

## Runtime and data flow
1. doGet serves shell only after server identity allowlist check (deny unavailable identity). bootstrap returns own profile, locale, categories, tag choices, planning date; provisioning is explicit idempotent under lock.
2. Client sends a whitelisted DTO and opaque request UUID, expected version for edits. Server reauthenticates, resolves own storage properties, checks IDs, validates inputs, locks, checks request journal/record, commits, logs, returns normalized result. Refresh relevant view only on confirmed success. On timeout retry same request ID and query operation status. Conflict returns current version and user resolves, no last-write-wins.
3. Recurrence generates overdue through today and 90 days forward plus bounded view range, unique series+original local date/time slot. Cursor persists; show incomplete expansion warning. Use calendar arithmetic not milliseconds; editing future splits series, never rewrites history.
4. Documents: task saved independently; queue one native form/Blob per RPC, metadata + link, upload idempotency and recoverable pending state; no client Drive IDs. UI indicates partial failure, allows retry. A receipt is a document with optional amount in minor units; a document linked to multiple items counted once per selected cohort. No mixed currency sums.
5. Dashboard query builds task cohort first (due date/task, overlap event, goal target), effective tags from direct/linked document once; use a set keyed by ID. Goals/document-only entries excluded from task denominator. Return count, totals, time missing, series, chart bins, paginated rows and applied filters. Document cohort separate; date type selector explicit. Recompute on server, not chart sample.

## API contract conventions
All methods exposed require auth, except shell may display safe denial. All helpers end `_`. JSON-serializable return `{ok:true,data:...,requestId}` or `{ok:false,error:{code,message,retryable},requestId}`. Never return stack or secrets. Errors AUTH_REQUIRED, ACCESS_DENIED, VALIDATION, NOT_FOUND, CONFLICT, BUSY, QUOTA, STORAGE_ERROR, PARTIAL_WRITE, STALE. Missing/foreign ID returns same generic NOT_FOUND. Lists pageSize default 30 max 100, stable sort and cursor or bounded offset, response total + next cursor; reset on filter change. All input maps whitelist keys; limit lengths, arrays, dates, numbers. No arbitrary spreadsheet/folder ID arguments. Request IDs namespaced per user and operation. `getOperationStatus(requestId)` returns own result only. Private repository adapters expose `findById`, `list`, `insert`, `update(expectedVersion)`, never raw ranges to clients.

| Method | Input | Response / invariant |
|---|---|---|
| getBootstrap / provisionWorkspace | profile/display name on explicit setup only | isolated IDs remain server-side, safe status |
| listTasks / getTask | filters + page / UUID | scoped sanitized rows |
| saveTask / setTaskStatus / rescheduleTask / archiveTask | DTO, expectedVersion, requestId | one record, journal, history; no false success |
| saveSeries / updateSeries / previewSeries | rule, scope, original slot, version | preview local dates, unique occurrence keys |
| saveGoal / listGoals / saveReview / saveCategory / saveSettings | DTO and versions | linked IDs, validation, scoped |
| listTags / createTag / renameTag / archiveTag / reactivateTag | search or ID/version/name | canonical ID on exact normalized match; aliases validated |
| uploadDocument(form) | single Blob + hidden metadata/requestId fields | metadata ID and link status; retry safe |
| linkDocument / unlinkDocument / updateDocument / archiveDocument | own IDs + version | never accept raw file ID or delete shared link target |
| listDocuments / getDocument / getDocumentOpenUrl | filters or document ID | authorized own file only |
| saveReceipt / setClaimStatus | document ID + minor amount/currency/category/status | null vs zero preserved |
| getDashboard / exportFilteredCsv | canonical filter DTO | same cohort, safe CSV, no binary or clinical data |
| clinical endpoints (separate app) | sync, listEpisode, recordFollowUp, reschedule, audit config | synthetic only until approved; roles and direct ACL enforced |

## Failure & repair
Use per-user lock in personal web requests; shared clinical writes need script-level lock or approved transactional storage. Lock timeout returns BUSY; never swallow failures. Journal pending → committed or repair-needed; reconciliation verifies row version, expected operation and audit existence before completing. On upload create unique request identifier in file metadata/name and staged row; repair orphan safely only after ownership check. Apps Script + Sheets not atomic; never imply atomic commits. Revoke/restore from documented backup. A failed sync retains last known clinical queue with stale warning, not empty success. No cache of clinical content in personal app.

## Normative source extracts

## D. Architecture and tech stack

Single Apps Script web app using HTML Service, semantic HTML, CSS, vanilla JavaScript (or lightweight compiled components if justified), Google Sheets SpreadsheetApp, google.script.run with success/failure callbacks (Promise wrapper optional), Google Charts or pinned Chart.js dependency over HTTPS with accessible fallback. Prefer local SVG icons or a bundled icon set. No external hosting required. Avoid React build complexity for MVP. Use server-side business logic for validation, recurrence and authoritative aggregation. Chart rendering and responsive UI live in browser. Google Sheets and dedicated Google Drive attachment folders are private. No public CSV, public JSON, direct anonymous sheet access or third-party analytics. Deployment: standalone Apps Script web app, execute as user accessing (USER_ACCESSING), access ANYONE (signed-in Google users only) or DOMAIN if all users belong to the same Workspace domain. An optional administrator-managed email allowlist restricts onboarding to invited users. Never use ANYONE_ANONYMOUS. Store each user's SPREADSHEET_ID and DOCUMENTS_FOLDER_ID in User Properties, never shared Script Properties. Resolve those IDs on the server on every call; do not accept client-supplied storage IDs. See section R for mandatory access controls, provisioning and migration. Script and spreadsheet timezone Asia/Kuala_Lumpur. Google Sheet can be existing or created via setup; never overwrite existing data. Use versioned schema migrations, headers by name and stable UUIDs, not row indexes.

Files to deliver: appsscript.json, Code.gs, Config.gs, Repository.gs, Validation.gs, Tasks.gs, Recurrence.gs, Dashboard.gs, Settings.gs, optional Reminders.gs, Documents.gs, Tags.gs, Index.html, Styles.html, Client.html, Charts.html, Tests.gs, README.md. Use conventional Apps Script HTML partial includes. Internal helpers use trailing underscore to prevent google.script.run exposure. Provide full files (not isolated snippets). Use a local repository and clasp-compatible layout optionally; provide manual paste and deploy path for beginners. Deployment requires Google OAuth consent and successful per-user workspace provisioning. The web app link is shareable; it does not grant access to anyone else’s data.



## F. Server API contracts

Implement callable endpoints: getBootstrap(), listTasks(filters,page), getTask(id), saveTask(payload,requestId,expectedVersion), setTaskStatus(id,status,actualMinutes,expectedVersion,requestId), rescheduleTask(...), archiveTask(...), saveSeries(payload,...), updateSeries(...,scope), getDashboard(filters), saveCategory(...), saveGoal(...), listGoals(filters), exportFilteredCsv(filters), getSettings(), saveSettings(...). Private helpers: validation, ISO parsing, timezone-aware recurrence expansion, per-call authorization and workspace isolation, data repository, aggregation, log and ID generation. Return serializable objects only (no Apps Script Date objects); standard response shape with ok/data/error code/message; surface error via failure handler as appropriate. Never trust client-derived counts or request payloads. Validate dates, time ranges, categories, URLs (https/http only if required; prefer https), text limits, recurrence cap, allowed field names, IDs and edit versions. Use textContent or safe DOM rendering; never interpolate arbitrary text into HTML. No external transmission of private notes by default.



## I. Automation

On first open and on daily installable trigger, run bounded idempotent recurrence expansion. The trigger is optional and must be explicitly installed by each user under their own account; ensure duplicate setup does not install duplicate triggers. On completion update record + activity log, refresh affected analytics. Overdue state derived at read. Optional daily email agenda/weekly review and reminder digest via MailApp, with opt-in, deduplication, delivery log, quota/error handling. Clock triggers are approximate; do not promise exact-to-minute notifications or background push. For precise calendar events, optional later Google Calendar integration with consent; store external event IDs, one-way sync first, avoid duplication. No email or calendar actions enabled by default.

