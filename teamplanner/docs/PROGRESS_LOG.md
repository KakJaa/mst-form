# Development progress log — TeamPlanner OS 2027
Newest entry first. Only real evidence; never invented results.

## 2026-11-30 — v0.3.0: self-registration with owner approval (D-T17)
- **Server:**
  - `api_register` → REGISTER operation in the Writer (gov.my check, idempotent, one row per email, pending cap 200, audit);
  - registration-aware refusals (NONE / PENDING / REJECTED / INACTIVE / NOT_ELIGIBLE / CLOSED);
  - approve and reject in SET_MEMBER_STATUS;
  - status and role drop-downs on the master sheet (setup);
  - members never see pending or rejected people;
  - the request cache is cleared at the start of every request. A test caught that a hand edit in the master sheet was not seen within the same test world.
- **Client:**
  - `Register.html`: Request access form, then a Waiting for approval screen;
  - Team Management: "Waiting for approval (N)" list with Approve and Reject;
  - display-font card titles.
- **Evidence:**
  - `npm test` → **84 / 84 pass**, including 11 registration tests (approval in the app and **in the sheet**, reject, duplicates, Gmail refused, forged email ignored, closed registration, doGet routing).
  - Browser QA → **1118 passed, 0 failed**, including the newcomer flow and the owner approving in the demo.

## 2026-11-30 — v0.2.0: simplified path (owner decisions D-T13…D-T16)
- **The Mode B relay is built for every call** (`Relay.gs`: frontCall_, relay_, doPost, verifyUserToken_; `Gateway.gs`: executeOp_ with read and write operations). The Front never opens the workbook, and the workbook is shared with nobody. `doGet` makes one relay call and embeds the boot data (own theme, no flash, no second round trip).
- The DEMO preview now runs the real relay over the fakes. The D-T11 Editor stand-in is removed.
- **Tests:** `npm test` → **73 / 73 pass** (run 3 times; serial runs fix a bundle read/write race between test files).
  - New tests: workbook shared with nobody; fails closed without WRITER_URL or with a wrong ACCESS_MODE; Writer rejects bad tokens and non-owner execution; a forged email in the payload is ignored; a 401 HTML answer gives a clear message.
- **Browser QA:** `npm run qa` → **1108 passed, 0 failed**.
- **Fixed:** the preview runtime deleted its private Writer handle after seeding, so every later call failed ("could not reach its data service"). Caught by QA and fixed.
- **Not tested:** real Google accounts, real iPhone/iPad. These are covered by the owner's single final check in the setup guide.

## 2026-11-30 — Sprint 1, part 1 (independent of the Mode B result), version 0.1.0-sprint1a
**Owner decisions applied:**
- **D-T05 = option (a):** private documents stay in Drive, and the repository blocks Drive links.
- **D-T08:** use system fonts and keep all five palettes.
- **D-T10:** build only the work that does not depend on S0-3. No change to the access mode, authentication or permissions.

### Mode B test support
- **Beginner paste kit:** `spike/mode-b/paste/` holds exactly 3 files (built by `tools/build-spike.js`, tested).
- **In the owner's Drive ("04 — Testing & Deployment"):**
  - beginner Google Doc "TP_ModeB_Test_Guide_v1.0";
  - results Google Sheet "TP_ModeB_Test_Results_v1.0" (18 checks with expected results).
  - These are documentation; no app data. Direct file links are pinned to commit 18ceed2.
- The testing URL itself cannot exist until the owner deploys the Front in their own account.

### Built
**Server:**
- `Schema.gs`: all 16 tabs from TP_03 v1.1, additive migrations.
- `Repo.gs`: one read per tab, whole-row writes, request cache.
- `Respond.gs`: response envelope, typed errors, lock, journal, audit, version check.
- `Auth.gs`: Front identity plus gov.my rule plus ACTIVE roster.
- `Permissions.gs`: the D-T04 `can_()` table.
- `Gateway.gs`: in-process write pipeline. It fails closed when `WRITER_URL` is set, because the relay is not built.
- `Prefs.gs`: per-person theme, density and landing page. Does not touch team data.
- `Team.gs`: add, edit, deactivate and reactivate, with a last-Admin guard, audit and data_version.
- `Api.gs`: 5 endpoints.
- `Setup.gs`: idempotent setup via the Drive API; fails closed.
- `Code.gs`: `doGet` with theme injection and the Not Authorised page.

**Client:**
- `Client.html`: TP core with api, request IDs, toast, drawer with focus trap, confirm, form field errors.
- `Shell.html`: sidebar at ≥ 1024 px; top bar, bottom bar and All-sections drawer below that; honest "Arrives in Sprint N" placeholders.
- `ModTheme.html`: Colours & Theme with live previews, save, revert on failure, reset.
- `ModTeam.html`: Team Management.
- `Icons.html`, `Styles.html`, `Index.html`, `NotAuthorised.html`.

**Preview:** the DEMO preview runs setup and seeds the fictional team. `?as=daniel|siti|kumar|farah|mei` shows the app as that person (D-T11).

### Evidence (this container: Node v22.23.5, Chromium via preinstalled Playwright; fictional data)
- `npm test` → **71 / 71 pass**. New: sprint1-server.test.js with 22 tests, plus static tests for the endpoint snapshot, respond_/authentication and gateway-only writes.
- `npm run qa` → **Browser QA (Sprint 1): 1108 passed, 0 failed**.
  - Layout: 5 routes × 7 widths × 5 themes, with each theme chosen through the UI.
  - Flows: theme save and reset; Team Management validation, adding a member and the last-Admin guard; member and viewer views; inactive member refused; More drawer keyboard and focus; Not Authorised page.
  - Screenshots: `docs/qa/sprint1/` (15).
- **Mutation checks:** letting any member edit task files, and removing the last-Admin guard, each made the matching test fail. Both were restored.

### Fixed during the sprint
- A load-order risk: Apps Script runs files in editor order. Write operations are now plain definitions looked up at call time.
- The fictional test people's domain clashed with the gov.my rule → switched to `example.gov.my` (D-T09).
- The preview exposed no `api_` functions (its name pattern excluded underscores) → fixed and tested.
- A comment in Client.html tripped the static security scan → reworded.
- QA script selector and timing problems (2) → fixed.
- The `qa-sprint0.js` script was retired, because the token preview page it tested was replaced by the real shell. Its screenshots remain in `docs/qa/sprint0/`.

### Not done (waiting for the owner's Mode B test, or later sprints)
- The Mode B relay: Writer `doPost` in the app, Front → Writer forwarding, and token verification inside the app.
- Real-account checks: setup on the owner's account, iPhone Safari, iPad.

### Classification: **Ready with open items** — blocked on S0-3 for real saving.

## 2026-11-30 — Sprint 0: foundation and Mode B spike kit (version 0.0.1-sprint0)
**Branch:** `claude/modest-lamport-5awahn` (D-T07) · **Package:** v1.1 (owner decisions D-T01…D-T04)

### Done
- Read from Google Drive through the connector:
  - Master Handover v1.0 and Theme Amendment v1.1, copied unchanged to the git-ignored `docs/source/`. Byte sizes match Drive (27,040 and 2,627).
  - Package TP_00…TP_09, v1.0 and v1.1, available locally in the git-ignored `docs/package/`.
- Read the WorkPlanner v2.1 source read-only, from branch `claude/lifeplanner-os-2027-g49n2o`, commit `7eda4cd`.
- Created the `teamplanner/` layout:
  - `package.json` (no runtime dependencies) and `.gitignore` (excludes clasp/credentials files and the private documents).
  - `CLAUDE.md`, installed without Drive links (D-T05).
- Foundation `src/`:
  - `appsscript.json` (Mode B Front manifest, exact scopes, Drive advanced service v3).
  - `Config.gs` (modules, themes, statuses, categories, error codes).
  - `Validation.gs` (gov.my domain rule, safe URLs, formula guard, text cleaning).
  - `Tokens.html` (all five themes + fixed status colours).
  - `Index.html` (Sprint 0 design-token preview page, labelled as such).
- Test harness, copied and extended from WorkPlanner:
  - multiple users and owner-effective execution;
  - Viewer vs Editor sharing;
  - Google hiding cross-domain emails under owner execution;
  - fake OAuth tokens, tokeninfo and a mounted Writer web app;
  - ScriptLock, script cache and ContentService.
- Tests: static security, contrast, validation, harness behaviour, spike logic, bundle/preview.
- Tools:
  - `bundle.js` (deploy/apps-script);
  - `build-preview.js` + `fixtures/demo-runtime.js` (DEMO banner, mock `google.script.run` running the real bundled code over the fakes);
  - `qa-sprint0.js` (Playwright).
- Mode B spike kit `spike/mode-b/` (`Code.gs`, `Validation.gs`, `Index.html`, `appsscript.json`, `SPIKE_GUIDE.md`, with a results table).

### Evidence (local, this container: Node v22.23.5, Chromium via preinstalled Playwright)
- `npm test` → **46 / 46 pass** (6 suites).
- `node tools/build-preview.js && node tools/qa-sprint0.js` → **Browser QA: 350 passed, 0 failed**.
  - 7 widths (320/375/390/430/768/1024/1440) × 5 themes.
  - Checks: no overflow, DEMO banner, sidebar/page/button colour per theme, 44 px controls, status colours unchanged, no page errors, theme click.
  - Screenshots: `docs/qa/sprint0/` (A–E at 390 and 1440).
- Mutation check: disabling the Writer's client-ID check and tester check made 2 spike tests fail, as intended. The code was restored and all tests re-ran green.

### Bugs found and fixed during the sprint
- Contrast test parsed `--tp-` prefixed variables incorrectly (test bug) — fixed.
- A test string looked like a real OAuth token and tripped the secret scanner — now built at runtime.
- Spike page text contained a clinical word flagged by the synthetic-data guard — reworded.
- QA selector picked the theme-A preview "Save" chip instead of the real primary button (QA bug) — fixed.

### Not run (needs the owner's real accounts and devices)
- S0-3 Mode B spike with one moh.gov.my and one hospital gov.my colleague (TP_08 V1), and S0-4 Drive check.
- Real iPhone Safari rendering (the preview was checked in desktop Chromium at phone widths only).

### Classification: **Ready with open items**
Open: S0-3/S0-4 real-account results (blocks Sprint 1); D-T05 public-repository decision; D-T08 fonts.
