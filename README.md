# WorkPlanner — Work Management Edition (v2.1)

*(Formerly LifePlanner OS. Existing workspaces keep working; your Drive folder may still be called "LifePlanner OS (private)" and can be renamed in Drive safely — the app finds it by ID, not by name.)*

*Make time for what matters.*

WorkPlanner is a mobile-first **work management** app that runs as a **Google Apps Script web app**. Everyone who signs in gets their **own private Google Sheet and private Google Drive folder**, and nobody can see anyone else's data.

**Version 2.1.0: built and tested locally.** It is not yet deployed to your account; deploy it only when you're ready, using the steps below. Your existing v1 data is upgraded **without deleting anything**, and moving old records needs your approval (see [`docs/v2/MIGRATION_GUIDE_v2.0.md`](docs/v2/MIGRATION_GUIDE_v2.0.md)).
**Patient data:** keep identifiable patient data **outside** this app. NutriFollow is not part of v2. The old synthetic demo stays in [`clinical-demo/`](clinical-demo/README.md) for history only.

## The five modules

| Module | What it does |
|---|---|
| **My Tasks** (home) | <ul><li>Greeting, today's date and counters for Overdue / Today / Upcoming / Unscheduled / Completed.</li><li>**Today's progress** = tasks due today that are done ÷ tasks due today (cancelled tasks don't count).</li><li>One tap to complete or undo. Quick Add opens in a drawer.</li><li>Search and filters (category, tags Any/All, priority, status).</li><li>Reschedule, edit, duplicate, archive and delete.</li><li>Files and links on every task.</li><li>Project tasks assigned to you appear here as linked items.</li></ul> |
| **Activities** | <ul><li>A logbook of meetings, talks, ward rounds, workshops, CME, audits, coverage, leave and similar.</li><li>**Attendance** (scheduled / attended / not attended / cancelled / not applicable) and **completion** (not started / in progress / completed / cancelled / not applicable) are kept separate. On Leave defaults both to Not applicable.</li><li>Multi-day activities and all-day or timed entries, with venue, organiser and your role.</li><li>Search, combined filters and sorting, in card or table view.</li><li>Export to CSV, Excel (.xlsx) or a private Google Sheet.</li></ul> |
| **Project Planner** | <ul><li>Projects with tasks, assignees from your contacts, milestones and dependencies, and an interactive **Gantt** chart.</li><li>Project email: you review a send plan first, and nothing is sent until you press Send. Every send is logged.</li><li>Exports.</li></ul> |
| **Calendar** | <ul><li>Month grid in category colours.</li><li>Multi-day activities shown across every day they cover.</li><li>Optional task deadlines, project deadlines and milestones.</li><li>Tap a day to see its agenda.</li></ul> |
| **Dashboard** | <ul><li>Activity KPIs and charts: by category, tag, month, attendance, completion, trend and hours.</li><li>Click any number to see exactly those records.</li><li>Exports.</li></ul> |

**Manage** (sidebar on a computer; **⋯** on a phone):
- Colours & theme
- **Category Manager**: the 14 official work categories, listed A–Z. You can rename, recolour, change the icon, archive, reactivate, merge, and **delete** a category that no record uses (e.g. added by mistake).
- **Tag Manager**: your own reusable tags, empty at the start. Duplicates are prevented; you can rename, archive and merge; usage counts are shown.
- Contact Manager
- Archive & deleted: restore records, or delete them permanently.
- Settings & profile: backups and migration review.

**Files & links on every record:**
- PDF, JPG, PNG, HEIC, DOCX or XLSX, up to 10 MB each and 30 per record. You can take a photo, attach an existing document without copying it, and record receipt and claim details.
- Several labelled web links per record.
- Everything stays private in your Drive. The app never changes sharing.

## Repository layout

```text
personal/            Apps Script source (one .gs file per area; HTML partials)
deploy/apps-script/  The SAME app combined into 4 files for copy-paste deployment (generated: npm run bundle)
clinical-demo/       NutriFollow — separate Apps Script project, synthetic data only
tests/               Node test suites + in-memory fakes of Google services (local only)
tools/               bundle.js, build-preview.js (local demo), screenshots.js (browser QA)
docs/                Handover, decisions, progress log, traceability, QA screenshots; docs/source = read-only specs
```
`Index HTML.txt` is an older file that predates this project. It is left unchanged.

## Run the tests (laptop, Node 18+)

```bash
npm test               # personal planner: unit, contract, security and contrast tests
npm run test:clinical  # NutriFollow synthetic demo tests
npm run screenshots    # builds the local DEMO preview and runs browser checks (Playwright + Chromium)
node tools/build-preview.js && node tools/qa-v2-core.js            # v2 My Tasks / Activities / managers browser QA
node tools/qa-calendar-dashboard.js                                 # v2 Calendar / Dashboard browser QA
```
The browser checks run the **real server code** against simulated Google services, with fictional data and a "DEMO PREVIEW" banner. They don't replace the real-account checks below.

## Deploy or update (copy-paste, about 10 minutes, laptop)

**First time:**
1. Sign in to Chrome with your **MOH** account only. A separate Chrome profile helps. Go to <https://script.google.com> → **New project** → name it `LifePlanner OS`.
2. Open ⚙ **Project Settings**:
   - Tick **Show "appsscript.json"**.
   - Set the time zone to Kuala Lumpur (or Kuching; the manifest sets it anyway).
   - Under **Script Properties**, add `ACCESS_MODE` = `invite_only` and `ALLOWED_DOMAINS` = `gov.my`.
   - Optionally add `ALLOWED_EMAILS` for individual exceptions.
3. Copy the 4 files from [`deploy/apps-script/`](deploy/apps-script/):
   - `appsscript.json` and `Code.gs`: replace the existing contents.
   - `Index` and `Login`: create each with **+ → HTML**, delete the sample text, then paste.
   - Click **Save**.
4. **Deploy → Test deployments → Web app**, open the link, click **Allow**, enter your name, then press **Create my private workspace**.
5. When you're happy, publish the release: **Deploy → New deployment → Web app**, with **Execute as: User accessing the web app** and **Who has access: Anyone with a Google account**. Never choose "Anyone" (anonymous) or "Execute as: Me".

**To update later:** paste the new `Code.gs` and `Index.html` (and `appsscript.json` if it changed) and click **Save**, then reload the app. Your Sheet upgrades itself automatically: new columns are added, and nothing is removed or cleared. If the app shows "Update incomplete", the two files come from different versions; paste both again.

**Access:** any signed-in Google account whose email ends in `gov.my` (moh.gov.my, hkl.gov.my, …) can open the link and gets its **own blank workspace**. Sharing the link never shares data.

**Permissions the app asks for:**
- your email address (to know who you are);
- Google Sheets (to use its own workbook);
- `drive.file`, which means only files this app created;
- **new in v2:** *send email as you*, used only when you press Send on a reviewed project email;
- **new in v2:** *connect to an external service*, used only to convert your own export into a real Excel file and to attach your own files to a project email.

After the v2 update, Google shows the consent screen again; click **Allow**.

The app **cannot** see your other Drive files, including any patient sheets. Never type patient names, IC/MRN numbers or clinical details into the personal planner.

## Backup & restore
- **Back up:** Settings → **Back up now** saves a dated copy of your workbook in "LifePlanner OS (private)/Backups". Attachments already live in "Documents".
- **Restore (manual, so nothing is overwritten by accident):**
  1. Open the backup copy in Drive.
  2. Check it's the one you want.
  3. In the live workbook, copy back only the rows you need. To restore a whole tab, replace its contents with the backup tab's contents.
  4. Never delete the live workbook; LifePlanner only uses the workbook it created.
  5. If you need a full restore, ask your developer for an "adopt existing workbook" step.

## Real-account and device checks for v2 (please record results)
| ID | Check |
|---|---|
| V1 | Paste the v2 files and **Allow** the new consent screen. The app opens on **My Tasks** with your name. |
| V2 | The yellow migration banner lists 2 records. Review: "Daftar aktiviti kualiti setup" → My Task, "meeting Dietetik" → Activity. Press **Back up and apply**. A backup appears in Backups. The meeting shows under **Activities** with its JPEG and Google Doc link. |
| V3 | Add a task due today, then tick it: the progress bar moves. Untick it: it moves back. |
| V4 | Add an **On Leave** activity: both statuses show *Not applicable*. Change a meeting to *Attended*, reload: it's kept. |
| V5 | Category Manager: rename "Talk" to "Talk / Lecture" and reload. Then rename it back. |
| V6 | Tag Manager: create "Quality", add it to a task and an activity, and check the usage count shows both. |
| V7 | Calendar: a 3-day conference shows on all 3 days. Dashboard: tapping a category bar shows the same number of rows. |
| V8 | Export Activities as **Excel**: the file opens in Excel or Sheets and sits in "LifePlanner OS (private)/Exports". Sharing is still *Restricted*. |
| V9 | Project: add a task assigned to **Me**: it shows in My Tasks. Email preview: **check the recipients before pressing Send** (send only to yourself for the first test). |
| V10 | iPhone Safari: no sideways scrolling on all 5 modules, the bottom bar is usable, upload a photo to an activity, dark mode works. |
| V11 | A second gov.my colleague gets an empty workspace. A Gmail account is refused. |

## Troubleshooting
- **"LifePlanner is private / not invited":** sign in with your gov.my Google account. With several accounts in one browser, use a separate Chrome profile.
- **"You need access" on the script editor:** Chrome opened it with another account. Add `?authuser=your.email@moh.gov.my` to the address.
- **"Update incomplete":** paste both `Code.gs` and `Index.html` from the same update.
- **Upload failed:** use a supported file type under 10 MB, and keep the page open while uploading. Press **Retry**; retries never create duplicates.
- **"Workspace … in the trash":** restore "LifePlanner OS (private)" from the Drive trash. The app never silently makes a new workspace.
- **Busy / please retry:** another action was still running. Retrying is safe.

## Security model (summary)
- The app runs as the visiting user and accepts only signed-in accounts on the gov.my allowlist, checked on every call.
- Storage IDs stay on the server, and the app checks that you own your workbook before using it.
- Every call checks its inputs and uses a version check, so a stale window can't overwrite newer changes.
- Text is saved to the Sheet so it can't run as a formula, and is shown on screen as plain text only.
- Uploads are checked by type and by the file's actual content.
- The app has no passwords, external scripts, trackers or paid AI. The personal planner contains no clinical data.
