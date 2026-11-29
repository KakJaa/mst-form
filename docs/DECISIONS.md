# Decision log: LifePlanner OS
New decisions are added at the top. The baseline requirements (v1.4) are unchanged; nothing here alters master scope.

| ID | Date | Decision | Why | Approved by | Impact / status |
|---|---|---|---|---|---|
| D-011 | 2026-11-29 | **Owner decision:** deploy and run LifePlanner from the owner's institutional (MOH) Google Workspace account, the same account that holds patient data. Safeguards kept: the `drive.file` scope (D-007) means the app can only open files it created itself, so it cannot list, search or read the existing patient sheets. The app never searches Drive and only uses its own "LifePlanner OS (private)" folder. The personal schema has no patient fields, and a test enforces this. Owner rule: **never type patient names, IC/MRN numbers or clinical details into the personal planner.** | Owner's choice; the owner has created earlier versions in this account. | **User (29 Nov 2026)** | Supersedes open item 1. New open items: (a) whether to adopt an earlier LifePlanner workbook (needs a backup and explicit approval) or start fresh; (b) whether all users are moh.gov.my (if so, use web app access `DOMAIN` instead of `ANYONE`); (c) MOH Workspace admin policy may block Apps Script web apps or the consent screen, which is a real-account check. |
| D-010 | 2026-11-29 | The existing repo file `Index HTML.txt` (an iframe of a Google Sheet titled "MST form") is left untouched and its sheet was **not** opened. | It predates this project. "MST" may mean Malnutrition Screening Tool, which could involve patient data. | Pending owner review | Owner should confirm the sheet holds no patient data. Embedding a sheet in an iframe needs that sheet to be shared, which conflicts with the privacy rules if it contains clinical data. |
| D-009 | 2026-11-29 | Sprint 1 Save button is visibly **disabled** and labeled "saving arrives in Sprint 2". | Rule: no placeholder may be presented as working; no fake success. | Proposed (dev) | Removed in Sprint 2. |
| D-008 | 2026-11-29 | The local preview and browser QA use a mock `google.script.run` with synthetic data and a mandatory "DEMO PREVIEW" banner. It lives in `tools/` and is never copied to Apps Script. | Lets UI QA and screenshots run without accounts. | Proposed (dev) | `tools/fixtures/demo-workspace.js` |
| D-007 | 2026-11-29 | OAuth scopes are `userinfo.email`, `spreadsheets` and `drive.file` (not full `drive`). | Least privilege: the app can only reach Drive files it created. | Proposed; **needs real-account verification** | If DriveApp folder or `moveTo` calls fail under `drive.file`, fall back to the `drive` scope with owner approval (open item V-01). |
| D-006 | 2026-11-29 | `Categories` gains `normalized_name, created_at, updated_at, version` (additive). | Case-insensitive uniqueness, idempotent seeding, and safe rename in Sprint 2. | Proposed (dev) | The schema document allows additive migration columns. |
| D-005 | 2026-11-29 | Default `ACCESS_MODE` is `invite_only`. A missing or unknown value is treated as invite_only, and an empty allowlist denies everyone. | Fail closed (R1). | Matches playbook default | The owner must set `ALLOWED_EMAILS` before first use. |
| D-004 | 2026-11-29 | No admin endpoint. The allowlist is edited only in the Apps Script Project Settings → Script Properties UI. | Any non-underscore function would be callable from the browser. | Proposed (dev) | — |
| D-003 | 2026-11-29 | Workspace files must be **owned** by the caller and not trashed, or the app fails closed. A missing or trashed workspace is never silently recreated. | Prevents a tampered pointer reaching a shared foreign sheet and prevents data forks. | Proposed (dev) | Recovery steps are in README Troubleshooting. |
| D-002 | 2026-11-29 | Vanilla HTML Service, no build step, Node built-in test runner with in-memory Google fakes. | Matches the architecture doc, keeps things beginner-maintainable, and adds no dependencies. | Matches package v1.0 | — |
| D-001 | 2026-11-29 | Development happens in GitHub repo `KakJaa/mst-form`, branch `claude/lifeplanner-os-2027-g49n2o`. Drive remains the documentation source of truth: new docs are added as new versioned files and originals are never overwritten. | User instruction §6. | User | — |

## Open decisions for the owner
1. ~~Which Google account deploys the app?~~ Decided in D-011: the MOH account.
1a. Adopt an earlier LifePlanner workbook or start fresh? (Default: start fresh, so the old data is left untouched.)
1b. Are all users moh.gov.my? If so, switch web app access to `DOMAIN`.
2. Confirm the invite list (`ALLOWED_EMAILS`) for colleague testing.
3. Confirm that `drive.file` is acceptable, or approve the full `drive` scope if V-01 fails.
4. Confirm whether an existing personal workbook needs to be adopted. None was supplied, so the default is a new blank workspace.
5. Review `Index HTML.txt` (see D-010).
