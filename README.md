# LifePlanner OS 2027

*Make time for what matters.*

LifePlanner OS is a mobile-first personal planner built as a **Google Apps Script web app**. Each person who signs in gets their **own private Google Sheet and private Google Drive folder** in their own Google account. The planner and dashboard read and write those files; nobody else's data is visible to them.

**NutriFollow** (the clinical follow-up companion) is a **separate project** in `clinical-demo/`. It is scheduled for Sprint 7, uses synthetic data only, and stays blocked from live patient data until the institution authorizes it.

> **Status: Sprint 0 + Sprint 1 (foundation).** Sign-in, the invite allowlist, private workspace setup, the profile and settings, and the responsive planner shell all work. Saving activities comes in Sprint 2. See [`docs/IMPLEMENTATION_HANDOVER.md`](docs/IMPLEMENTATION_HANDOVER.md).
> **Nothing has been deployed yet.** Deployment needs your Google account and your approval.

---

## Repository layout

```text
CLAUDE.md                 Project rules for Claude Code (from package v1.0)
README.md                 This file
package.json              Local test commands (no runtime npm dependencies)
personal/                 The Apps Script project — copy these files to script.google.com
  appsscript.json         Manifest: runs as the signed-in user, signed-in access only, Asia/Kuala_Lumpur
  Code.gs                 doGet + the ONLY browser-callable endpoints
  Config.gs               Non-secret constants (no storage IDs)
  Auth.gs                 Google identity + invite allowlist (fails closed)
  Workspace.gs            Per-user private workbook/folder provisioning (idempotent, checkpointed, locked)
  Schema.gs               Workbook schema v1 + additive migration (never clears data)
  Repository.gs           Header-mapped reads/writes; formula-injection-safe text
  Operations.gs           Idempotency journal (safe retries, no double writes)
  Profile.gs              Bootstrap payload, profile & settings (optimistic concurrency)
  Tasks.gs                Planner summary (Sprint 1 is read-only; CRUD arrives in Sprint 2)
  Validation.gs           Pure validation/normalization helpers
  Index.html Styles.html Icons.html Client.html Onboarding.html Planner.html Dashboard.html Settings.html Login.html
clinical-demo/            Separate NutriFollow project (Sprint 7, synthetic only) — no code yet
tests/                    Local Node test suite + in-memory fakes of Google services
tools/                    Local UI preview + browser QA (SYNTHETIC demo mock; never deployed)
docs/                     Traceability, decisions, progress log, handover, QA evidence
docs/source/              Read-only copy of the v1.4 master + package v1.0 specifications
```

`Index HTML.txt` at the repo root is an older file from this repository. It is kept unchanged and is **not** part of LifePlanner.

---

## Run the tests (laptop)

You need Node.js 18 or newer. The suite has no other dependencies.

```bash
npm test              # 77 unit/contract/security tests against in-memory Google fakes
npm run screenshots   # builds the local preview and runs 36 browser checks (needs Playwright + Chromium)
```

The browser checks run against `dist/preview/index.html`. That page uses a **synthetic demo mock** (it shows a purple "DEMO PREVIEW" banner) and never contacts Google. Passing the tests is **not** evidence that the app works with real Google accounts. That evidence comes from the manual checks below.

---

## Deploy (beginner steps). Do this only when you are ready, and from the right account

**Choose the Google account first.** The project documents are stored in an institutional (MOH) Google Workspace account. The personal planner is intended for a personal Google account. Institutional Workspace policies can block web apps or external sign-in. Deploy with the account you want to own the app.

### Option A: copy and paste (no tools needed)
1. Go to <https://script.google.com>, choose **New project**, and rename it `LifePlanner OS`.
2. Open **Project Settings** (gear icon):
   - Tick **Show "appsscript.json" manifest file in editor**.
   - Set **Time zone** to `(GMT+08:00) Kuala Lumpur`.
   - Under **Script Properties**, add:
     - `ACCESS_MODE` = `invite_only`
     - `ALLOWED_DOMAINS` = `gov.my` (lets in **any** `…gov.my` Google account: moh.gov.my, hkl.gov.my and so on; everyone else is refused)
     - `ALLOWED_EMAILS` = (optional) extra individual emails outside gov.my, separated by commas
3. In the editor, create every file in `personal/` with the **same name**: `.gs` files as **Script** and `.html` files as **HTML**, without the extension (for example `Styles`). Paste in each file's full contents. Replace the default `Code.gs` and `appsscript.json` contents.
4. Choose **Deploy → Test deployments → Web app**, open the `/dev` URL and approve the Google permission screen. Google will list three permissions:
   - see your email address
   - Google Sheets
   - Drive files that this app creates (`drive.file`: the app cannot see your other Drive files)
5. Complete the welcome screen. In Google Drive, check that a folder called **"LifePlanner OS (private)"** appeared and contains the workbook and a `Documents` folder. Both should show **"Restricted / only you"**.
6. When the checks below pass, publish a release: **Deploy → New deployment → Web app**, set **Execute as: User accessing the web app** and **Who has access: Anyone with a Google account**. **Never choose "Anyone" (anonymous) or "Execute as: Me".**

### Option B: clasp (command line)
```bash
npm install -g @google/clasp
clasp login                                   # sign in with the intended account
cd personal
clasp create --type webapp --title "LifePlanner OS" --rootDir .   # creates .clasp.json (git-ignored)
clasp push                                    # ONLY after confirming .clasp.json points at the new project
```
Then follow steps 2 and 4–6 above. Never run `clasp push` against a script ID you have not checked yourself.

### Sharing with colleagues
- Anyone signed in with a `…gov.my` Google account (or listed in `ALLOWED_EMAILS`) can open the `/exec` link. **Sharing the link does not share any data.** Each colleague gets their own blank workspace in their own Drive.
- Colleagues must sign in with a **Google account** that uses their gov.my email. Their hospital may use Google Workspace, or they can create a free Google account with their existing gov.my email. To revoke access, remove the email from `ALLOWED_EMAILS` (or narrow `ALLOWED_DOMAINS`). Revoking stops app access but does not delete that person's own files.
- If Google shows "This app isn't verified", or the organization blocks the app, see Troubleshooting.

---

## Manual checks that need your real accounts (Sprint 1 gate)
Record each result in `docs/IMPLEMENTATION_HANDOVER.md` (Evidence table).

| ID | Check |
|---|---|
| M1 | Account A opens `/dev`, approves the permissions and finishes setup. Exactly one folder and one workbook appear in A's Drive, both private. |
| M2 | Reload. The greeting shows the display name you entered. Change the theme or name in Settings, reload, and the change is still there. |
| M3 | Run setup again by reopening the app. No second workbook or folder is created. |
| M4 | Account B (also invited) opens the same link in another browser profile and gets its own blank workspace. B cannot see anything of A's. |
| M5 | An uninvited account C sees "LifePlanner is private" and no data. |
| M6 | On a real iPhone in Safari: the layout fits with no sideways scrolling, the date and time pickers are native, the bottom navigation is usable, and the dark theme is readable. |
| M7 | In Drive, the workbook timezone is Asia/Kuala_Lumpur and the tabs `Tasks, Categories, Tags, …, Settings` are present. |

## Troubleshooting
- **"LifePlanner is private / not invited"**: add the exact Google email to `ALLOWED_EMAILS`. If you use several Google accounts, open the link in a private window.
- **"deployment is not configured to run as the signed-in user"**: redeploy with *Execute as: User accessing the web app*.
- **Workspace in trash / could not be opened**: restore "LifePlanner OS (private)" from the Drive trash, then reload. The app never silently creates a replacement.
- **Unverified app warning**: this is normal for a private Apps Script project. Organization accounts may block it entirely. The fallback is a separate self-only deployment per person. Never switch to anonymous access.
- **Busy / please retry**: another action was in progress. Retrying is safe because setup and settings saves are idempotent.

## Security model (summary)
- The app runs **as the visiting user** and accepts only signed-in Google accounts. The invite allowlist is checked on every call.
- Storage IDs live only in that user's **User Properties**. The browser never sends or receives them. The app also checks that each workspace file is owned by the caller and refuses it otherwise.
- Every endpoint validates an allowlist of input fields. Text is written to Sheets literally, so formulas cannot be injected. The UI renders text only through `textContent`.
- The app has no passwords, does not handle tokens, does not use `localStorage` as a backend, and loads no external scripts or trackers.
- The personal planner contains no clinical fields or data.
