# Changelog

## 2.5.0 (17 Dec 2026)
### Added
- **Move to Activities** button in a task's panel. It turns a task into an activity, which then shows in **Activities, the Calendar and the Dashboard** and leaves My Tasks.
  - You choose the date and time, or all day.
  - The activity keeps the **same ID**. Title, category, tags, description and notes, reference links, attached files and recorded time move with it.
  - Status maps: completed → attended + completed; cancelled → cancelled; otherwise scheduled.
  - The original task row stays in the Sheet (`migrated_to = activity`) and the move is written to the audit log and MigrationLog.

## 2.4.0 (4 Dec 2026): Time motion study
### Added
- **Timer on every task, activity and project task:** ▶ Start / ⏸ Pause / ⏹ Stop, with several sessions per record.
  - Times come from the **server clock** in Asia/Kuala_Lumpur, not the user's device.
  - Only **one timer runs at a time**: starting another pauses the running one.
  - A **running-timer bar** with a live clock and Pause/Stop shows on every page.
- **Manual time** (date + start + end + note) for people who forgot the timer. Always labelled **Manual**.
- **Adjust total** (+/− minutes) needs a **reason** and is labelled **Adjusted**.
  - Recorded timer sessions can never be edited or deleted, so the true record is kept.
  - Manual entries and adjustments can be removed; they stay in the Sheet and the audit log.
- **My Tasks list** shows ⏱ time per task, marked "manual" or "adjusted" when applicable.
- **Dashboard:** new **Time recorded (time motion)** chart by category, with a table of Timer / Manual / Adjusted / Total / records / average per record. It follows the same filters.
- **Dashboard export:** new sheets **Time by category** and **Time log**, which lists every session with type (Timer / Manual / Adjusted), date, start, end, minutes and the reason.
- New **TimeLogs** tab (schema v4). Existing workbooks get it automatically the next time they open the app; it is additive only.
### Changed
- The task button "Start" (set status to In progress) is renamed **Mark in progress**, so it isn't confused with the timer's Start.

## 2.3.0 (2 Dec 2026)
### Added
- **Layout colours** in Colours & theme: **Classic** (current look), **Blocks** (deep-colour sidebar; counters and sections each in their own soft tint) and **Bold header** (coloured page header band, coloured top and bottom bars on phones). All three use the chosen accent and support light and dark mode. Saved per user.

## 2.2.3 (1 Dec 2026)
### Fixed
- Reference links: the button is now a clear **Save link**, and **Enter** also saves. A link left typed in the box is **saved automatically when the panel closes**. If that save fails, the panel stays open and shows the error.
- **Edit task / Edit activity** now include **Reference links** and **Files & attachments**, so links and files can be managed while editing.
- Lists refresh after closing an Edit panel.

## 2.2.2 (1 Dec 2026)
### Fixed
- My Tasks and Activities lists: 🔗 now counts **all web links**: reference links plus links saved with "Add link as document". 📄 counts uploaded files only. Before, a link saved as a document showed as a file.
- The My Tasks list refreshes when you close a task's panel, so new files and links show up straight away.

## 2.2.1 (1 Dec 2026)
### Fixed (Project Planner, task list)
- The project's **Tasks / Completed / Open / Overdue** numbers are now buttons. Tapping one lists exactly those tasks. "Pending" was renamed **Open (pending + in progress)**, matching how the number is counted.
- The **Show** filter gains "Open (pending + in progress)". Previously, choosing "Pending" hid in-progress tasks even though the number counted them.
- When a search or filter hides tasks, a line shows "X of Y tasks (…)" with a **Show all tasks** button.
- Search also matches a person's email and the task's tags. The label and placeholder now explain what you can type; the × in the box clears it.
- The Task column no longer squeezes titles to one letter per line.

## 2.2.0 (1 Dec 2026)
### Changed (owner request)
- **The Dashboard now counts My Tasks as well as Activities**, using the same filters: category, tags (Any/All), search, period and project.
  - New **Show** filter: Activities + tasks (default) / Activities only / Tasks only.
  - New cards: Activities, Tasks, Overdue tasks. "Total" means all records.
  - Tasks are dated by their due date. Unscheduled tasks have no date, so they count only when Year is "All years"; the page says how many were left out.
  - Attendance stays activities-only (a task has no attendance). Task status maps to completion: pending → not started, in progress, completed, cancelled.
  - The detail table shows task rows; tap one to open the task.
  - Dashboard export includes task rows, with a new "Type" column.

## 2.1.1 (1 Dec 2026)
### Fixed
- Edit panels (task, activity, document, category, tag, link): **Cancel / Save stay visible at the bottom** of the panel.
- The tag suggestion list no longer floats over the panel with its own scroll area, which trapped the mouse wheel so users could not scroll down to Save. Suggestions are now part of the normal page; at most 6 are shown until you type.

## 2.1.0 — WorkPlanner (30 Nov 2026)

### Changed
- **Renamed to WorkPlanner** everywhere in the app (title, onboarding, messages, backup and export file names).
  - New workspaces are created as "WorkPlanner (private)".
  - Existing workspaces keep their Drive folder name. The app finds folders by ID, so renaming them in Drive is safe.
- **Categories are always listed A–Z.** The manual up/down ordering was removed.
- **Faster:**
  - Each Sheet tab is read in **one** Google call (headers + rows), and the result is reused within the same request.
  - Edits write a whole changed row in one call instead of one call per column.
  - Measured with the test fakes: opening the app went from 2 server round trips, 76 Sheets calls and 4 Drive calls to 1 round trip, 12 Sheets calls and 1 Drive call. A task save went from 46 to 17 Sheets calls; ticking a task from 34 to 15.
  - The Drive ownership check runs once when the app opens and is then reused for 10 minutes. A failed check is never reused.
  - The sharing check moved from startup to Settings, where it shows as a "Privacy check".
  - Opening the app loads My Tasks in the same round trip.
  - Ticking a task shows instantly, then confirms with the server. If the server refuses, the list reloads to the saved state.
  - Category Manager opens instantly.
  - The cache is cleared whenever the user lock is taken, so a write never relies on data read before the lock.

### Added
- **Delete category permanently**, only when no task, activity or project uses it, including archived or deleted records. A category in use must be merged (or archived) instead.


## 2.0.0 — Work Management Edition (29 Nov 2026)

### Added
- **Five modules**, with My Tasks as the home page: My Tasks, Activities, Project Planner, Calendar and Dashboard. A secondary menu holds Colours & theme, Category Manager, Tag Manager, Contact Manager, Archive & deleted, and Settings & profile.
- **My Tasks**:
  - sections Overdue / Today / Upcoming / Unscheduled / Completed, with counters
  - today's progress (completed due today ÷ due today)
  - one-tap complete and undo; Quick Add drawer
  - reschedule shortcuts
  - search and filters; filter chips
  - project tasks assigned to me appear as linked records
- **Activities** (new Activities tab):
  - separate attendance and completion statuses; On Leave defaults to not applicable
  - multi-day, all-day or timed entries, with venue suggestions, organiser and role
  - card and table views, search, combined filters, seven sort orders, pagination
  - inline status changes; edit, duplicate, archive, delete
- **Category Manager** with the 14 official categories: create, rename, recolour, icon, reorder, archive, reactivate, merge.
- **Tag Manager**: merge (rewrites records and adds an alias) and usage counts across all record types. New users start with an empty library.
- **Reference links** (new ReferenceLinks tab): multiple labelled http(s) URLs on tasks, activities, projects and project tasks.
- **Files on every record type**: up to 30 per record; attach existing documents; document description field.
- **Projects, Contacts, Gantt, project email with EmailLog**, Calendar, activity Dashboard with drill-down, and **CSV / genuine XLSX / private Google Sheets** exports.
- **Migration** (`Migration.gs`): automatic additive schema v3 upgrade with a backup first, and a user-approved review that moves legacy records to My Tasks or Activities. It keeps IDs, is logged in MigrationLog and can be repeated safely.
- Archive & deleted view (tasks, activities, projects) with restore and permanent delete.
- Static test: **every** public server function must authenticate and use the response envelope.

### Changed
- Schema v3: 19 tabs. All changes are additive; nothing is removed.
- `appsscript.json` gains two scopes: `script.send_mail` and `script.external_request` (justified in the master requirements, §6).
- Client split into `Client.html` (core), `ClientShared.html` and one file per module (see `docs/v2/CLIENT_API.md`).
- Dates are displayed as DD/MM/YYYY.

### Removed from the active UI (data kept)
- Today/Week/Month/Year tabs, the planning-horizon field, goals, reviews, Top 3, lifestyle categories (archived only if unused), the v1 document explorer and dashboard, and NutriFollow.

### Fixed during v2 QA
- Desktop layout: a wide chart could make the whole page scroll sideways. The grid column now uses `minmax(0, 1fr)`.
