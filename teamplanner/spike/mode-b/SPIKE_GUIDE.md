# TeamPlanner Sprint 0 — Mode B spike (S0-3) and Drive check (S0-4)

> **Beginner version:** the owner has a step-by-step Google Doc, "TP_ModeB_Test_Guide_v1.0", and a results sheet, "TP_ModeB_Test_Results_v1.0", in the private Drive folder "04 — Testing & Deployment". Use those. This file is the short technical version.
> **Paste only three files**, from `spike/mode-b/paste/` (built by `npm run spike`): `appsscript.json`, `Code.gs` (all-in-one) and `Index.html`.

**Purpose:** prove, with real accounts, that Mode B works before any app code depends on it. Mode B means the app runs as each person, they read with **Viewer** access, and writes go through an owner-run "Writer" that checks their Google token. Owner decision D-T01.

**What you need:** about 30 minutes on your laptop. Two colleagues who agree to help:
- **Tester M**, on a `moh.gov.my` account;
- **Tester H**, on a hospital gov.my account (for example `…@hkl.gov.my`).

Each tester uses an iPhone (Safari) or a laptop.

**Safety:** this is a throwaway project with one throwaway Sheet. Type only made-up words. Nothing here touches WorkPlanner or any real data. You can delete everything afterwards (step 9).

---

## 1. Create the throwaway test Sheet (laptop, your MOH account)
1. In Google Drive, choose New → Google Sheets and name it `TeamPlanner spike — test only`.
2. In cell A1 type `time`, B1 `email`, C1 `text`, D1 `requestId`.
3. Click **Share** and add Tester M and Tester H as **Viewer**. Untick "Notify" if you like. **Do not** choose "Anyone with the link".
4. Copy the Sheet ID from the address bar: the long part between `/d/` and `/edit`.

## 2. Create the Apps Script project
1. Go to https://script.google.com → **New project** and rename it `TeamPlanner spike S0-3`.
2. ⚙ **Project Settings** → tick **Show "appsscript.json" manifest file in editor**.
3. Back in the **Editor**, paste in the three files from `teamplanner/spike/mode-b/paste/` on GitHub. Use "Raw", then select all and copy:
   - `appsscript.json`: replace its contents.
   - `Code.gs`: replace its contents. It already includes the validation rules.
   - Choose **+** → HTML, name it `Index`, and paste `Index.html`.
4. Click **Save** (💾).

## 3. Script Properties (⚙ Project Settings → Script Properties → Add)
| Property | Value |
|---|---|
| `OWNER_EMAIL` | your MOH email |
| `ALLOWED_DOMAINS` | `gov.my` |
| `TESTER_EMAILS` | your email, Tester M's email, Tester H's email (comma separated) |
| (note) | Hospital-domain testers may see "Google hasn't verified this app". They choose Advanced → Go to … (unsafe). If they see "Access blocked", record it: that is an ICT finding. |
| `TEST_SHEET_ID` | the ID from step 1.4 |
| `WRITER_URL` | leave empty for now (step 5) |

## 4. S0-4 Drive check (you, in the editor)
1. In the function menu, choose **`spike_driveCheck`** → **Run**.
2. Google shows a consent screen. Review the permissions, then click **Allow**.
3. **Pass** = the Execution log shows `{"folderId": …, "fileId": …, "readBack": true}`, and a folder `TeamPlanner_Spike_S0-4` appears in your Drive.
4. Write the result in the table below.

## 5. Deploy the WRITER (runs as you)
1. Choose **Deploy → New deployment** → ⚙ → **Web app**.
2. Description: `Writer`. Execute as: **Me**. Who has access: **Anyone with a Google account**. Click **Deploy**.
3. Copy the **Web app URL**, which ends in `/exec`. Paste it into Script Property `WRITER_URL` and save.

## 6. Deploy the FRONT (runs as each visitor)
1. Choose **Deploy → New deployment** → **Web app** again.
2. Description: `Front`. Execute as: **User accessing the web app**. Who has access: **Anyone with a Google account**. Click **Deploy**.
3. Copy this second `/exec` URL. It is the **Front link**.
   - If the dialog does not let the two deployments have different "Execute as" settings, record that in the table. It is an important result; see "If something fails".

## 7. Run the four buttons (you first, then Tester M, then Tester H)
Open the **Front link**. Each person sees a consent screen the first time and clicks **Allow**. Then press the buttons in order:
| Button | Pass looks like |
|---|---|
| 1. Who am I? | `activeUser` = your own email, `runsAsVisitor: true`, `domainAllowed: true`, `onTesterList: true` |
| 2. Read the test sheet | `ok: true` with `rowCount` |
| 3. Try to write directly | `REFUSED as expected` for Testers M and H. You are the Sheet owner, so for you it says SUCCEEDED, which is fine. |
| 4. Write through the Writer | `httpStatus: 200`, `writer.ok: true`, `verifiedEmail` = that person's email, `wroteAs` = **your** email. A new row appears in the Sheet showing their email. |
Copy each result box (a screenshot is fine) into the table.

## 8. Results table (fill in; send it back to Claude Code)
| Check | You (owner, laptop) | Tester M (moh.gov.my, iPhone/laptop) | Tester H (hospital gov.my, iPhone/laptop) |
|---|---|---|---|
| S0-4 Drive check passed | | — | — |
| Two deployments with different "Execute as" allowed | | — | — |
| Consent screen allowed (not blocked by their IT) | | | |
| 1. Who am I — email shown correctly | | | |
| 2. Read as Viewer | | | |
| 3. Direct write refused | n/a | | |
| 4. Write via Writer — verified email + row added | | | |
| Device / browser used | | | |
| Any error text (copy exactly) | | | |

## 9. Clean up (after you have the results)
1. Choose Deploy → Manage deployments → **Archive** both deployments.
2. Trash the test Sheet and the `TeamPlanner_Spike_S0-4` folder.
3. Optional: delete the spike project.

## If something fails (do not change mode yourself — tell Claude Code)
| Symptom | Likely meaning | Next option to evaluate (TP_02 §4.2) |
|---|---|---|
| Button 4 shows `httpStatus` 401/403, or `rawStart` contains an HTML sign-in page | Google requires an extra scope on the token to call a web app | Add `https://www.googleapis.com/auth/drive.readonly` to the manifest. This needs your approval, because users then see a "view your Drive files" consent line. Then re-test. |
| Tester H cannot get past the consent screen | The hospital's Workspace admin blocks third-party Apps Script | Ask that hospital's IT to allow the app, or evaluate the ID-token option or an ICT-approved backend |
| Button 1 shows an empty `activeUser` for Tester H on the Front | The Front is not running as the visitor | Check that the Front deployment is "User accessing the web app" |
| Writer says "not running as the owner" | The Writer deployment was set to "User accessing" | Redeploy the Writer with "Execute as: Me" |
| Only one "Execute as" setting possible for the project | Deployments share the manifest setting | Fallback B2: two separate projects (Front and Writer) with an expected-client-ID property. This needs a code change, so report it. |

No real data, sharing changes or production deployment are involved in this spike.
