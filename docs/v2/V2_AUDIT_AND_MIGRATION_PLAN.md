# LifePlanner OS v2.0, Work Management Edition: Phase 0 audit and migration plan
Date: 29 Nov 2026 · Base: v1.0.0-rc5 (schema v2) · Target: v2.0.0 (schema v3)
The v2.0 prompt supersedes conflicting earlier requirements. Earlier handovers stay unchanged in Drive and `docs/source/`.

## 1. Existing application (code audit)
| Area | Existing | v2 decision |
|---|---|---|
| Auth, gov.my allowlist, run-as-user, private workspace, `drive.file` | Working, verified on the real account | **Keep unchanged** |
| Infrastructure: schema/migration engine, repository, Operations journal, locks, validation, backup | Working, tested | **Keep**; extend the schema to v3 |
| Tasks tab (`item_type` task/event, horizon, start/due/time, venue, `meeting_url`, tags JSON) | Working | My Tasks keeps `item_type=task` rows; `event` rows move to the new **Activities** tab (by user-approved migration) |
| Recurrence engine (series + slot keys) | Working | **Keep** for My Tasks |
| Documents + DocumentLinks (Drive uploads, links, receipts) | Working | **Keep**; links extended to `task`, `activity`, `project`, `project_task` |
| Tags library (normalized, aliases, archive) | Working | **Keep**; add **merge**; new users start with an **empty** library |
| Categories (10 lifestyle defaults) | Working | Replaced by the **14 official work categories**; add Category Manager (rename, colour, icon, reorder, archive, merge) |
| Goals, Reviews, Top 3, planning horizon, Today/Week/Month/Year tabs | Working | **Retired from the active UI**; data and columns kept (not deleted) |
| Dashboard (task cohort) and Documents explorer | Working | Replaced by an **activity-based** Dashboard; attachments shown inside each record |
| NutriFollow (`clinical-demo/`) | Synthetic demo | **Out of active scope**; folder kept for history, not deployed |
| Colours & theme, settings, backup, archive/delete | Working | **Keep** |

## 2. Live workbook audit (read-only via the Drive connector, 29 Nov 2026)
- Tasks: **2 rows**.
  - `d7706728…` "Daftar aktiviti kualiti setup": `item_type=task`, link to a Google Sheet. Proposed module: **My Tasks**.
  - `76714bcb…` "meeting Dietetik": `item_type=event`, category "Work", 2 tags, link to a Google Doc, 1 attached JPEG. Proposed module: **Activities**.
- Categories: 10 old defaults. Only "Work" is referenced (by the event).
- Tags: 11 (10 starter tags + 1 user-created). All are kept.
- Documents: 1 file (`ready`), linked to the event.
- Goals, Reviews, Reminders and Recurrence: empty.

## 3. Schema v3 (additive only)
New tabs:
- **Activities**
- **Projects**
- **ProjectTasks**
- **Contacts**
- **ReferenceLinks**
- **EmailLog**
- **MigrationLog**

New columns:
- **Tasks**: `description`, `due_time`, `project_id`, `project_task_id`, `activity_id`, `migrated_to`, `deleted_at`
- **Categories**: `merged_into_category_id`, `archived_at`
- **Documents**: `description`

Logical mapping to the prompt's tables:
| Prompt table | Implementation |
|---|---|
| UserProfile, Settings, SchemaVersion | Settings tab |
| RecordTags | `tag_ids_json` on each record (indexed in memory per call) |
| Attachments | Documents + DocumentLinks |
| ProjectTaskAssignees | `assignee_contact_ids_json` on ProjectTasks |
| AuditLog | ActivityLog tab, which now records every module |
| RecurrenceRules | Recurrence tab |

## 4. Migration procedure (repeatable, non-destructive, needs approval)
1. On first open after the update, the **schema** step runs automatically. It only adds tabs and columns, seeds the 14 official categories (de-duplicated by name), and takes an **automatic backup** first (Backups folder).
2. **Record classification needs the user's approval.** Settings → *Migration review* lists each legacy Tasks row with a proposed module:
   - `task` rows go to My Tasks;
   - `event` rows go to Activities.

   The user can change any proposal, then presses **Migrate**.
3. For each row approved as **Activity**:
   - copy it into Activities with the **same ID**;
   - map `status` to completion status;
   - set attendance (future dates: scheduled; past and completed: attended; otherwise not set, never "not attended");
   - turn `meeting_url` into a ReferenceLinks row;
   - add an `activity` DocumentLink for each existing attachment, keeping the original link;
   - set `migrated_to=activity` on the legacy row, which hides it from My Tasks.
4. For each row approved as **Task**: turn `meeting_url` into a ReferenceLinks row, and set `due_date` from `start_date` if it is missing.
5. Old default categories with **no references** are archived (reversible). Referenced ones stay active and can be merged in Category Manager.
6. Every step is logged in MigrationLog. Re-running skips records already migrated, so there are no duplicates. Nothing is deleted.

## 5. Phases
- 0 Audit (this document)
- 1 Navigation + My Tasks
- 2 Activities
- 3 Categories, tags, documents, links
- 4 Projects, contacts, Gantt, email
- 5 Calendar
- 6 Dashboard + exports
- 7 Integration tests

Each phase is tested locally (Node fakes and browser preview) before moving on. The owner tests on the real account. No deploy, real email, destructive change or sharing change happens without the owner.

## 6. New permissions (owner will see a new consent screen)
| Scope | Purpose |
|---|---|
| `https://www.googleapis.com/auth/script.send_mail` | Send project emails, only after an explicit **Send** confirmation |
| `https://www.googleapis.com/auth/script.external_request` | Convert exports to genuine XLSX via Google's export endpoint, and attach the user's own Drive files to emails using the user's own token |

Sharing permissions are never changed.
