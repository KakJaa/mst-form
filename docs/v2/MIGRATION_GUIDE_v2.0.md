# LifePlanner OS v2.0 — Migration guide (v1 → v2, schema v2 → v3)

**Safety rules:**
- Nothing is deleted.
- A backup copy of your workbook is saved first.
- Records move between modules only after **you approve** them.
- The migration can be repeated without making duplicates.

## What happens automatically (first time you open v2)
This step runs once, under your user lock:
1. It backs up your workbook if it already has data. The copy is named "LifePlanner backup YYYY-MM-DD HHMM (before v2.0 upgrade)" and goes to `LifePlanner OS (private)/Backups`.
2. It adds the new tabs and columns (additive only).
3. It adds the 14 official work categories, skipping any name you already have.
4. It archives old lifestyle categories that **no record uses**. Archiving is reversible in Category Manager. Categories that are in use stay active. Example: your "Work" category is used by "meeting Dietetik".
5. It writes these steps to the **MigrationLog** tab.

None of your tasks, documents, tags or links change in this step.

## What you approve (Migration review)
A yellow banner says "N records from the previous version need your review". Tap **Review now**, or go to Settings → Managers & migration → **Review**.

Each old record is listed with:
- its date, category, venue
- how many files, links and tags it has
- what it was in v1 (task or event)
- a choice between **My Task** and **Activity**

The suggestion is *event → Activity* and *task → My Task*. You can change any of them.

For your current workbook, the review should show:
| Record | v1 type | Suggested |
|---|---|---|
| Daftar aktiviti kualiti setup | task | My Task |
| meeting Dietetik | event | Activity |

Press **Back up and apply**. The app then does the following:
- **Saves another backup** first ("before record migration").
- For each **Activity**:
  - copies the record into the Activities tab with the **same ID**
  - maps the status:
    - completed → attended + completed
    - cancelled → cancelled
    - otherwise → scheduled + not started
    - never "not attended" automatically
  - links the same attached files (no copy)
  - turns the old "online meeting link" into a reference link
  - marks the old row `migrated_to = activity`, which hides it from My Tasks
- For each **My Task**:
  - turns the old link into a reference link
  - fills the due date from the start date if it was missing
  - marks the row `migrated_to = task`

Tags, notes and category are kept. Every record is logged in MigrationLog.

**Repeatable:** if the review opens again, it lists only records not yet migrated. Applying again skips records already done.

## Undo
Every change is preceded by a backup. To return to v1 completely:
1. Open the backup sheet from Settings → Backups.
2. Keep using that copy with the v1 code.

Contact the maintainer before mixing versions.

## Tested
`tests/v2-core.test.js` covers the migration:
- a fixture of the two real rows
- review → approve → backup → IDs, files and links kept
- re-run skips completed records
- invalid module refused
- unused lifestyle categories archived while categories in use stay active

`tests/workspace.test.js` covers the schema upgrade.
