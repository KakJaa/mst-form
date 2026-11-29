# LifePlanner OS 2027

*Make time for what matters.*

LifePlanner OS is a mobile-first personal planner that runs as a **Google Apps Script web app**. Everyone who signs in gets their **own private Google Sheet and private Google Drive folder** in their own Google account, and nobody can see anyone else's data.

**Version 1.0.0-rc1 (release candidate): Sprints 0–6 are built and tested locally.** The live-account checks at the end of this file are still needed before release.
**NutriFollow** (the clinical follow-up companion) is a **separate project** in [`clinical-demo/`](clinical-demo/README.md). It uses synthetic data only, and connecting it to live patient data is **blocked** until your institution formally approves it.

## What you can do

| Area | Features |
|---|---|
| **My Planner** | <ul><li>Quick add with native date and time pickers, venue (suggested from your own history), any web link, category, priority, notes, estimate, tags and goal link.</li><li>Daily, weekly, monthly or annual planning horizon, kept separate from repeats.</li><li>All-day, multi-day ("until") and unscheduled items.</li><li>Save, and Save & add another.</li><li>Today / Week / Month / Year lists with ◀ ▶ navigation, an Overdue section with "Move all to today", a "No date yet" backlog, and today's Top 3.</li></ul> |
| **Repeats** | <ul><li>Daily, weekly (chosen weekdays), monthly (a day number or e.g. "2nd Tuesday" / "last Friday") and yearly, every N days/weeks/months/years.</li><li>End on a date or after N times.</li><li>A 31st or 29 February that doesn't exist uses the last valid day, or is skipped if you choose.</li><li>Preview of the next dates.</li><li>Each occurrence is checked off separately; you can skip one, or edit "only this one" or "this and following". Your history is kept.</li></ul> |
| **Activity details** | Complete (with actual minutes and a note), undo, in progress, move to a new date (the same item, not a copy), edit, duplicate, cancel, archive or restore. Every change is recorded in the ActivityLog. |
| **Files & links** | <ul><li>Attach PDF, JPG, PNG, HEIC, DOCX or XLSX files (10 MB each, 10 per batch, 100 per activity), from Files, Photos or the camera.</li><li>Add any web link.</li><li>Attach an existing document to another activity without making a copy.</li><li>Uploads go one at a time, with retry for any that fail.</li><li>Files stay private in your Drive under "LifePlanner OS (private)/Documents/YYYY-MM".</li></ul> |
| **Receipts & claims** | Amount, currency, vendor, category and claim status. Totals are kept per currency and never added across currencies. A blank amount means unknown, not zero. Claim status is only what you record. |
| **Tags** | <ul><li>One reusable personal tag library. Meeting, meeting and #MEETING are the same tag.</li><li>Similar names (e.g. Meetings) ask before creating a new tag.</li><li>Renaming keeps the old name as an alias; archiving keeps history.</li></ul> |
| **Goals & reviews** | <ul><li>Annual goals track progress either by linked tasks done or by numbers you record, and never count as tasks.</li><li>Weekly, monthly and year-end reviews with automatic stats.</li></ul> |
| **My Dashboard** | <ul><li>Filters: date presets, search, category, status, type, horizon, priority, venue, tags (Any/All, including tags inherited from attached documents), attachments, and undated items.</li><li>Cards: actionable, completed, pending, overdue, next 7 days, completion rate with its denominator, recorded hours, goals.</li><li>Charts: planned vs completed by month, status, time by category, weekly completions, activity calendar, goal progress. Each chart has a table view, and tapping it applies a filter.</li><li>Matching-activities table, Documents & receipts explorer, and CSV export (saved privately to your Drive).</li></ul> |
| **Settings** | Display name, light/dark/device theme, four accent colours, planning year, tag library manager, **Back up now** (with a list of recent backups), and help with switching accounts. |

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
- `drive.file`, which means only files this app created.

The app **cannot** see your other Drive files, including any patient sheets. Never type patient names, IC/MRN numbers or clinical details into the personal planner.

## Backup & restore
- **Back up:** Settings → **Back up now** saves a dated copy of your workbook in "LifePlanner OS (private)/Backups". Attachments already live in "Documents".
- **Restore (manual, so nothing is overwritten by accident):**
  1. Open the backup copy in Drive.
  2. Check it's the one you want.
  3. In the live workbook, copy back only the rows you need. To restore a whole tab, replace its contents with the backup tab's contents.
  4. Never delete the live workbook; LifePlanner only uses the workbook it created.
  5. If you need a full restore, ask your developer for an "adopt existing workbook" step.

## Real-account and device checks (please record results)
| ID | Check |
|---|---|
| M1 ✔ | **Done 29 Nov 2026:** setup created the private workspace in the MOH account. |
| M2 | Reload: your name shows in the greeting. Change the theme in Settings, reload, and the theme is kept. |
| M3 | Add a task with a date, time, venue and link, then reload: it's still there. Open the Sheet → **Tasks** tab: the row is there. |
| M4 | A second gov.my colleague opens the link and gets an empty workspace, with none of your data. |
| M5 | A Gmail account sees "LifePlanner is private". |
| M6 | iPhone Safari: no sideways scrolling, native date/time pickers, upload a PDF and a photo, open them again, the charts are readable, dark mode works. |
| M7 | Repeat weekly, complete one occurrence: the others stay pending. Edit "this and following". |
| M8 | Upload 30 files to one trip across several batches, reload, and all are still attached. Receipts in MYR and SGD show separate totals. |
| M9 | Dashboard filters (date + category + tag) match the table count. Export CSV opens in your Drive. |
| M10 | Back up now: a copy appears in the Backups folder. |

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
