# Changelog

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
