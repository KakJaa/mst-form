# LifePlanner OS v2.0 — Work Management Edition: master requirements, architecture and schema

| Item | Value |
|---|---|
| Version | 2.0.0 (schema v3) |
| Date | 29 Nov 2026 |
| Supersedes | The "active UI" parts of Handover v1.4 and Package v1.0 (both kept unchanged in `docs/source/` and Drive) |
| Status | Built and tested locally (Node fakes + browser preview). Not yet deployed to the owner's account. |

Earlier documents remain the historical record. Where they conflict with this document, the v2.0 prompt (29 Nov 2026) wins. Rules carried over unchanged include: per-user private workspace, run as the accessing user, no fake success, journaled retries, and no patient data.

## 1. Product scope

### Primary modules (navigation order)
1. **My Tasks** (default landing page)
   - Shows the greeting, today's date and five counters (Overdue, Today, Upcoming, Unscheduled, Completed), plus a progress bar.
   - Each section is collapsible and lists tasks.
   - One tap completes a task; tapping again undoes it.
   - Quick Add opens in a drawer.
   - Search and filters: category, tags (Any/All), priority, status.
   - The detail drawer shows files and reference links, and offers reschedule (Today / Tomorrow / Next week / Unscheduled / pick a date), edit, duplicate, start, cancel/reopen, archive and delete.
   - Project tasks assigned to me appear as **linked records** (not copies). Completing one updates the project.
   - **Progress** = completed eligible tasks due today ÷ eligible tasks due today. Cancelled, archived and deleted tasks are not eligible. With nothing due today, the page shows "No tasks due today" instead of 0%.
   - My Tasks has no export.
2. **Activities**: a logbook of meetings, talks, ward rounds, workshops, audits, leave and similar.
   - **Attendance status** (scheduled, attended, not attended, cancelled, not applicable) and **completion status** (not started, in progress, completed, cancelled, not applicable) are separate. Both can be changed inline.
   - The **On Leave** category defaults both statuses to Not applicable.
   - The form opens in a drawer. It holds title, category, date / end date (multi-day), all-day or start/end time, venue (with suggestions), organiser, my role, statuses, tags, linked project, notes and reference links.
   - The list has a card or table view, search, combined filters (period, category, tags Any/All, attendance, completion, files, links, project), seven sort orders and 25-per-page pagination.
   - Each record can be expanded, edited, duplicated, archived or deleted.
   - Export to CSV, genuine XLSX or a private Google Sheet.
3. **Project Planner**: projects, project tasks with assignees from Contacts, milestones and dependencies, an interactive Gantt chart, and project email. Email shows a reviewed send plan; nothing is sent until the user presses Send, and every send is written to EmailLog. Exports work as above.
4. **Calendar**: a month grid of 6 Monday-start weeks with category colours.
   - Multi-day activities are drawn across every day they cover.
   - Toggles show task deadlines, project deadlines and milestones.
   - Tapping a day shows its agenda.
   - Desktop shows chips; mobile shows dots.
5. **Dashboard**: activity-based KPIs and charts.
   - Charts: by category, by tag, by month, attendance, completion, trend, and hours by category.
   - Clicking a KPI or a bar drills down to the matching rows (the counts always match).
   - Filters come from the shared activity cohort. Export as above.

### Secondary menu
Reached from the sidebar on desktop, or **⋯ More** and the avatar on mobile:
- Colours & theme
- Category Manager
- Tag Manager
- Contact Manager
- Archive & deleted
- Settings & profile (profile, appearance, planning year, managers, migration review, backups, account)

### Removed from the active UI
The data is kept; nothing is deleted.
- Today/Week/Month/Year planner tabs
- The planning-horizon field
- Goals, reviews and Top 3
- Lifestyle categories (archived only if unused)
- NutriFollow, which was never connected to live data and stays out of scope

## 2. Categories and tags

### The 14 official categories
| # | Category | Colour | # | Category | Colour |
|---|---|---|---|---|---|
| 1 | Meeting | #597DBA | 8 | Conference | #8E548D |
| 2 | Talk | #9575CD | 9 | Food Tasting | #E58B49 |
| 3 | Briefing | #00897B | 10 | Pantry Audit | #78909C |
| 4 | Ward Round | #E57373 | 11 | Enteral Nutrition Audit | #558B2F |
| 5 | Workshop | #D99342 | 12 | Hospital Coverage | #C75B7A |
| 6 | Online CME | #5C6BC0 | 13 | On Leave | #90A4AE |
| 7 | Online Class | #26A69A | 14 | Catering | #A1887F |

**Category Manager**
- Create, rename, recolour, change icon, reorder, archive, reactivate and merge.
- Records store the category **ID**, so renaming or recolouring updates everything at once.
- Merging re-points every task, activity and project to the target. The source is kept as an archived redirect.
- Archived categories are hidden from new entries but kept on old records.

**Tags**
- New users start with an **empty** personal library.
- Tags are created from any form or from Tag Manager and are reused, never duplicated. Matching ignores case and spacing, and near matches ask first.
- Renaming keeps the old name as an alias. Archiving is reversible. **Merging** rewrites every record and adds an alias.
- Tag Manager shows usage counts for tasks, activities, projects, project tasks and documents.

## 3. Records: files, links, lifecycle

**Files**
- Every record type (task, activity, project, project task) has **Files & attachments**.
- Uploads: PDF, JPG, PNG, HEIC, DOCX, XLSX; up to 10 MB each; 10 per selection; 30 per record.
- Uploads run one at a time, with per-file retry and idempotent request IDs.
- Files are stored privately in the user's Drive under `LifePlanner OS (private)/Documents/YYYY-MM`.
- Other options:
  - take a photo
  - add a link as a document
  - attach an existing document without copying it
  - edit document details, including receipt fields
  - unlink a document (the file is kept)

**Reference links**
- Every record can have multiple labelled http(s) URLs (up to 30).
- URLs are validated when written and again when read. `javascript:` and other schemes are refused.

**Lifecycle**
- Every record can be archived, restored, deleted (soft, restorable from Archive & deleted) and permanently deleted.
- Permanent delete is only possible after archiving or deleting, and needs a confirmation.
- Drive files are never deleted by the app.

**Exports**
- Exports are saved privately in `LifePlanner OS (private)/Exports`. Sharing is never changed.
- XLSX files are genuine (built from Google's export of a temporary private Sheet).

## 4. Architecture

Unchanged from v1:
- Apps Script HTML Service web app that **runs as the user accessing it** (`USER_ACCESSING`), signed-in Google accounts only.
- Server allowlist: `ACCESS_MODE=invite_only`, `ALLOWED_DOMAINS=gov.my`.
- Each user gets one private Sheet and private Drive folders. Their IDs are kept in UserProperties and never sent to the browser.
- Drive advanced service v3 under `drive.file`. DriveApp is never used.

### Server
Files in `personal/*.gs`:

| File | Responsibility |
|---|---|
| `Code.gs` | doGet, bootstrap, settings, shared endpoints |
| `Tasks.gs` | My Tasks |
| `Activities.gs` | Activities |
| `Categories.gs` | Categories |
| `Tags.gs` | Tags |
| `References.gs` | Reference links |
| `Documents.gs` | Documents |
| `Projects.gs` | Projects |
| `Contacts.gs` | Contacts |
| `Email.gs` | Project email |
| `Calendar.gs` | Calendar |
| `Dashboard.gs` | Dashboard |
| `Export.gs` | Exports |
| `Migration.gs` | v1 → v2 migration |
| `Recurrence.gs` | Repeating tasks |
| `Backup.gs` | Backups |
| `Schema.gs` | Sheet schema |
| `Workspace.gs` | Workspace provisioning |
| `Operations.gs` | Journal and audit log |
| `Validation.gs` | Input validation |
| `Auth.gs` | Identity and allowlist |

### Patterns
- **Every public endpoint** goes through `respond_` and authenticates with `requireWorkspace_()` or `requireIdentity_()`. A static test enforces this for every non-underscore function.
- Every write runs under `withUserLock_` plus `runJournaled_` (Operations journal, keyed by the client's request ID), so a retry never duplicates.
- Optimistic concurrency uses `version`, and a mismatch returns `CONFLICT`. Every module writes to the audit log (`ActivityLog`).
- Values written to Sheets are neutralised against formula injection.

### Client
`personal/*.html`:
- `Client.html` is the core: helpers, module registry, navigation, theme, settings and the drawer factory.
- `ClientShared.html` holds the shared components and managers.
- Each of the five modules has its own file.
- All rendering uses `textContent`; there is no `innerHTML`.
- The contract is in `docs/v2/CLIENT_API.md`.

### Shared activity cohort
Activities, Calendar, Dashboard and Export use the same filter function, so the same filters always give the same records.

### Counting policy (Dashboard)
- An activity counts **once** if its [start, end] range overlaps the window.
- Monthly buckets use the **start month**.
- Tag charts can overlap, because one activity may carry several tags; this is labelled in the UI.
- "Needs update" means scheduled but already ended. It is shown as information, never counted as "not attended".

## 5. Database (Google Sheet, schema v3, 19 tabs)
Additive only; no tab or column is removed. Header-mapped: columns are found by header name, so their order can change. Ten tabs are new in v3:

| Tab | Key columns |
|---|---|
| Activities | activity_id, title, category_id, tag_ids_json, start_date, end_date, all_day, start_time, end_time, venue, organizer, role, attendance_status, completion_status, notes, project_id, legacy_task_id, created_at, updated_at, archived_at, deleted_at, version |
| Projects | project_id, name, description, category_id, tag_ids_json, owner, start_date, target_date, actual_completion_date, status, priority, notes, timestamps, archived_at, deleted_at, version |
| ProjectTasks | project_task_id, project_id, title, description, assignee_contact_ids_json, assigned_to_me, start_date, deadline, actual_completion_date, priority, status, progress, is_milestone, depends_on_json, notes, tag_ids_json, sort_order, timestamps, archived_at, deleted_at, version |
| Contacts | contact_id, name, email, normalized_email, organization, department, role, phone, notes, is_me, timestamps, archived_at, version |
| ReferenceLinks | reference_id, parent_type, parent_id, label, url, description, created_at, updated_at, archived_at, version |
| EmailLog | email_log_id, project_id, project_task_id, purpose, to_json, cc_json, bcc_json, subject, attachment_refs_json, link_refs_json, status, error, sent_at, request_id |
| MigrationLog | migration_id, step, record_id, from_module, to_module, detail_json, at |
| Tasks (new columns) | description, due_time, project_id, project_task_id, activity_id, migrated_to, deleted_at |
| Categories (new columns) | merged_into_category_id, archived_at |
| Documents (new column) | description |

The other tabs are unchanged: Settings, Tasks, Recurrence, Categories, Tags, Goals, Reviews, Documents, DocumentLinks, ActivityLog, Operations and Reminders.

## 6. Security and privacy
- **Scopes**:
  - `userinfo.email`
  - `spreadsheets`
  - `drive.file`
  - `script.send_mail` (new): project email, only after the user confirms the send plan
  - `script.external_request` (new): XLSX conversion of the user's own temporary Sheet, and attaching the user's own Drive files to emails, using the user's own token
- No Gmail, Calendar or full-Drive scope.
- The app never changes sharing permissions and never makes a document public. Backups and exports are private copies.
- **Patient data**: keep identifiable patient data **outside** this application. There are no patient fields. NutriFollow is not implemented, and no clinical system is connected.
- The browser never sees storage IDs. Each user's data is isolated by Google identity, and tests cover two accounts.

## 7. UI/UX
- Mobile-first. Bottom navigation with 5 items on phones; a sidebar with a secondary section on desktop (1024px and wider).
- Drawers for every form. Native date and time inputs. Sage/cream design tokens. Light, dark and system themes with four accents.
- Dates are shown as DD/MM/YYYY, and Monday is the first day of the week.
- Touch targets are at least 40–44px. Content never scrolls sideways at 390px or 1280px (checked by `tools/qa-v2-core.js` and `tools/qa-calendar-dashboard.js`).
- Toasts confirm success only after the server confirms the save. A confirm dialog guards destructive actions. Esc closes the top drawer.
