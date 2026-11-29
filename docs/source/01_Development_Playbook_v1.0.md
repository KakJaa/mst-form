# LifePlanner OS — Development Playbook v1.0
29 November 2026 | source baseline: Master Handover v1.4 | status: READY WITH OPEN ITEMS (personal development), clinical synthetic-only.

## Product development decision
Full track for clinical boundary; incremental standard track for personal planner. The user wants a real, online, aesthetic, mobile-first web app, not a static dashboard. Primary audience: individual user and invited colleagues with separate workspaces. Clinical companion is a separate project and is never a prerequisite to personal release. Preserve all source requirements; excerpts below are normative unless a later section of v1.4 overrides them. No source files or archive are overwritten. Optional features stay optional. No actual clinical data in development.

## Delivery sequence and exit gates
| Sprint | Deliverable | Dependencies / acceptance gate |
|---|---|---|
| 0 | Repo, fixtures, manifest, UI shell, local pure-function test harness, decision log | Source read and trace matrix; no secrets; separate personal and clinical directories; demo explicitly labeled |
| 1 | Auth + provisioning, responsive planner skeleton | Signed-in accessing-user execution, allowlist, two-account isolation before shared release; repeat provisioning safe; genuine storage |
| 2 | Core tasks, categories, dates/time/venue, CRUD, quick-add, activity log | Save & reload, editing, archive, date boundaries and status test, mobile Safari |
| 3 | Recurrence, goals, reviews, top 3, carry forward | Deterministic generation with stable original slots, weekly/monthly/year views; history preserved; no duplicate after retries |
| 4 | Controlled tag library, document-only entry, attachments | Tag normalization and stable IDs; real Drive upload, 30 files over batches; tag rename/search; no public links |
| 5 | Dashboard, document explorer, receipts and claims | Single filtered cohort, correct counts/money, search/Any-All, export safe; iPhone chart readability |
| 6 | Personal release hardening | OAuth consent, two accounts, accessibility, restore and quota tests; release report, user accepts deployment |
| 7 | NutriFollow synthetic companion | Separate manifest/deployment/workbook; synthetic source map, reconciliation, manual follow-up queue, audit, synthetic KPIs, no live adapter enabled |
| 8 | Clinical pilot (BLOCKED until approval) | Institutional ICT/governance approval, source headers/episode key, clinical rule sign-off, approved devices & storage, two clinician tests and unauthorized denial; independent release |

At each sprint implement complete files, run tests and report evidence, failures, assumptions and next step. Do not automatically deploy, activate triggers, or start live clinical work. Keep source requirements through all phases. Plan optional reminders, Calendar, AI/OCR, tag merge and commerce only after baseline; no paid API is necessary. UI may be prototyped with mock fixtures but production cannot rely on fixtures or fake auth. Record feature status: planned, coded, tested locally, verified deployed, deferred or blocked. No fabricated success.

## Requirements traceability
| ID | Source | Owner artifact / gate |
|---|---|---|
| FR-01 | A–C daily/weekly/monthly/annual, quick entry, date/time/venue | UI, Architecture; sprint 2 |
| FR-02 | B recurrence, goals, carry forward, reviews | Schema & Architecture; sprint 3 |
| FR-03 | P/Q multiple attachments, doc-only, receipts, claims | Schema & Architecture; sprint 4–5 |
| FR-04 | R3 reusable normalized tags, aliases, archive | Schema; sprint 4 |
| FR-05 | B/P/R3 dashboard, cohort, filters, graphs, export | Architecture/UI; sprint 5 |
| NFR-01 | R1/R4 Google identity, workspace isolation | Security; sprint 1/6 |
| NFR-02 | H/R2 responsive and accessibility | UI; all sprints |
| NFR-03 | D/L/P/Q reliability, concurrency, recovery, privacy | Architecture/Security/Validation; all sprints |
| CL-01 | S1–S7 clinical isolation, source sync, rules, events, KPI | Clinical spec; sprint 7/8 |
| OPT-01 | G/I/K optional automation, AI, monetization | Future backlog; not mandatory paid service |

## Open decisions and conflicts
Sharing means independent personal planners (not collaborative lists); default invite-only until owner explicitly changes. Proposed sage/cream theme and display name configurable. Confirm Google account type and external OAuth permission in deployment, not by creating insecure password fallback. Separate personal and institutional account resources; existing sheet adoption only after explicit approval/backups. No actual sheet ID supplied. No live clinical integration, source mapping or audit rules confirmed. 24h qualification is not a due deadline. Follow source Section S over generic planner assumptions. HEIC, file sizes, browser shortcut and upload capabilities require device tests. No offline guarantee. Version 1.4 remains canonical; this package operationalizes it, not a new product scope.

## Source baseline excerpts (retain full master alongside package)

## A. System overview

Build a personal life management system that reduces manual planning and makes completed and outstanding commitments visible. Each signed-in user has a separate private Google Sheets metadata workbook and Google Drive attachment folder; the shared web app is the common interface. The application has two main pages: My Planner (default data-entry page) and My Dashboard (activity review and analytics). Settings and details are dialogs or drawers, not additional primary pages. The optional NutriFollow clinical companion in Section S may appear as a third navigation destination for authorized users, but remains a separate restricted deployment and data boundary. Allow the user to manage all routine operations without opening the spreadsheet. Optimize for iPhone, iPad and desktop. No AI subscription, custom domain or separate database is needed for the core MVP.

### Goals and measures
- Quick entry of a dated or undated task, appointment, activity or goal.
- Reliable daily, weekly, monthly and annual planning, with optional recurrence and reminders.
- One source of truth for completion, time spent, overdue work and activity history.
- Actionable insights (what to do next, what is overdue, and what categories receive time), not a judgmental productivity score.



## B. Core features and page layout

### Page 1 — My Planner
Header: today's local date, selected planning date, two-page navigation, quick add. Default date today; when outside the selected planning year, clearly show the selected year and let user switch to today's date or prepare future tasks. Tabs: Today, Week, Month, Year. Optional compact calendar/list toggle. Top summary: due today, completed today, overdue, upcoming. Form remains the main landing feature; show today's activities beneath it. On phones use a single-column form, sticky Save, large touch targets and bottom navigation; desktop use form and agenda side by side.

Quick entry required fields: title and planning horizon (Daily/Weekly/Monthly/Annual; default Daily). For a scheduled task, default date to the selected date; allow explicit unscheduled state. All other fields optional unless required by selected mode. Expand advanced details on demand.

Fields: task title, item type (task/event/goal), category, optional project, planning horizon, start date, due/end date, all-day flag, start/end time, venue (free text), priority (low/normal/high), status, estimated minutes, notes, reusable tags, document attachments, optional parent goal, recurrence settings, optional reminder, actual minutes and completion notes. Provide native date and time controls; date range for multi-day items; time picker hidden for all-day items. Include optional online meeting URL as separate field. Venue suggestions from private saved history. Provide editable custom categories with icon and color, including Work, Personal, Family, Learning, Health & Fitness, Finance, Spiritual, Creative Projects, Travel and Home. No patient-identifiable records should be stored here.

Actions: Save, Save & add another, edit, duplicate, complete, undo completion, reschedule, skip a repeating occurrence, cancel, archive; search and quick filters. Provide confirmation for destructive changes. Unscheduled backlog is visible. Goal items may have a target value, unit, target date, and linked actionable tasks. Keep automatic goal progress based on child tasks distinct from manually recorded numeric target progress; avoid double-counting parent goals in task completion metrics.

### Planning horizon versus recurrence
Horizon is a classification: daily, weekly, monthly or annual. Recurrence is a separate optional rule, never inferred without an explicit selection. A yearly goal may be a one-off goal; a daily task may occur once. An annual repeating task can repeat on a specific month/day. Users can plan 2028 without rebuilding the app.

Recurrence choices: none, daily (interval days), weekly (interval weeks and weekdays), monthly (interval months and day number or ordinal weekday), yearly (interval years, month/day); start date; optional end date or count. Week starts Monday. For missing days (e.g. 31 February or 29 Feb in non-leap year), default to last valid day and show preview; support explicit skip policy. Date arithmetic must use local calendar dates, not fixed millisecond increments. For recurring tasks, keep a series definition and separate occurrences; completing one must not complete the series. Generate within a rolling 90-day future window, plus requested view windows (bounded by selected year or a configured maximum). Generate all needed occurrences through the current date on opening/refresh; missed occurrences must not silently disappear. Cap batch work and resume safely. For annual view, expand requested dates as needed. Unique occurrence key = series ID plus original local scheduled date/time slot. Preserve original key on reschedule; track actual scheduled date separately. Edit scopes: this occurrence or this and future (split series effective from original slot); preserve completed history, exceptions and IDs; no bulk overwrite of historical completions. Explicitly preview changes. Default overdue = active incomplete task with due time before now, or all-day due date before today; unscheduled items never overdue. Past events can be marked completed/attended; do not assume attendance.

### Page 2 — My Dashboard
Date presets: today, this week, this month, quarter, this year, custom date range; default selected planning year (2027). Global text search across title, project, category, venue, notes, tag names, attachment titles and filenames. Include Activities / Documents subviews within the same dashboard. Filter by horizon, category, type, status, priority, venue, date range, tags (Any/All), attachment presence, document type and optionally project. Filters combine with AND between groups; multi-select within a group uses OR. Show active filter chips, clear all, result count and a separate undated-items option. Search is case-insensitive. Date filters use due date for tasks, start date for events, target date for goals; multi-day events match when overlapping range. Completion analytics use due-cohort semantics by default; separately label completed-in-period metrics based on completion timestamp. All filtered charts and task table share the same cohort. Charts may be clicked to apply filters; provide accessible list/table alternative. Sort, paginate and open row details to edit without losing filters.

Cards: total actionable scheduled tasks, completed, pending, overdue, upcoming seven days, completion rate, recorded actual hours (exclude unrecorded), and goal progress (separate). Use icons for each card and category. Include graphs: monthly planned vs completed tasks (same due cohort), status donut, category time distribution, weekly completion trend, calendar activity heatmap, and annual goal progress bars. Avoid pie chart for overlapping categories; assign each task one primary category. Show exact count/denominator, period labels, zero/empty states and missing actual time count. Do not portray estimated time as actual time. Dashboard data is real sheet data only; separate clearly labeled demo mode if desired.

Additional helpful features: daily top-three priorities (user selected), weekly review (completed, carried forward, next priorities), monthly reflection, year-end review, CSV export of filtered results. Carry forward reschedules the same task, not a duplicate. Goal progress is a separate view within dashboard. Optional future focus sessions, calendar sync and AI summaries.



## C. User journeys
1. Open private web app with authorized Google account. Land on My Planner.
2. Enter title, date picker, time picker, venue, category and optional recurrence/priority. Save; show confirmation only after server success. Display newly saved item.
3. Open a scheduled item, mark complete and optionally enter actual duration; update dashboard and record completion history.
4. For a recurring activity, choose rule (e.g. Monday weekly), preview next dates, save. Each week has its own check-off.
5. Open Dashboard, filter November 2027 + Learning or search venue, inspect charts and matching activity rows; export if needed.
6. Review weekly outstanding tasks, reschedule or skip deliberately. Review year-end goal progress and time allocation.



## J. Development roadmap
1. Foundation: create schema and migration, config, secure authenticated web app with isolated per-user provisioning, responsive two-page shell.
2. Core planner: entry controls, date/time/venue, CRUD, status, archive, categories, reusable tags, private document upload/linking, basic daily/week/month/year list, search.
3. Recurrence and goals: rule editor and preview, exception handling, goal links, reschedule, tests.
4. Dashboard: shared filters including tags and attachments, counts, charts, activity and document subviews, CSV export, real data only.
5. Quality: mobile UX, permissions, batch performance, data integrity tests, setup and backup/restore documentation, staging sheet test, account authorization and two-user isolation checklist.
6. Optional upgrades: reviews, email reminders, Google Calendar, natural-language AI, theme customization. No feature should block the initial working planner.



## K. Cost, scalability and monetization

Core is designed to run within normal free Google account Apps Script/Sheets quotas for modest personal use; not an unlimited service. No separate hosting or AI costs in MVP. Google account storage/quota limits apply; optional AI usage, custom domain and external services may cost money. Verify applicable account quotas. Limited colleague sharing uses private per-user workspaces from day one. Shared collaborative data, heavy analytics or public sales would require separate access-control design, quota and OAuth verification review, and possibly a database such as Supabase. If commercialization is desired later, sell a clean copyable template + installation guide or premium review/automation pack; exclude owner's real data and credentials. No monetization requirement for private MVP.



## O. Open decisions and references

Proposed assumptions: colleague sharing means access to the same app design with private independent data, not shared personal records; online web app; Google sign-in rather than a custom password; year 2027 default, reusable thereafter; Monday week start; separate recurrence; premium sage/cream theme with light/dark and accent choices; categories editable; no reminders or external integration enabled by default. Owner can change these before implementation. Existing Google Sheet ID/schema, final preferred palette, colleague email addresses and reminder preferences are not supplied. A new schema is proposed rather than modifying any existing sheet. No actual app or deployment is included in this handover. Document uploads, reusable tags, multiple-attachment travel folders and receipt metadata are mandatory MVP features in v1.2; OCR and official claim generation remain optional. Receipt amounts and claim status are optional fields, not mandatory to upload. Proposed upload limits and document types are adjustable.

Official references (verified during planning):
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/manifest/web-app-api-executable
- https://developers.google.com/apps-script/guides/html/reference/run
- https://developers.google.com/apps-script/guides/services/quotas
- https://developers.google.com/apps-script/reference/lock/

- https://developers.google.com/apps-script/guides/html/communication
- https://developers.google.com/apps-script/reference/drive/folder

