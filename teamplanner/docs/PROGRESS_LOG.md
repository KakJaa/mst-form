# Development progress log — TeamPlanner OS 2027
Newest entry first. Only real evidence; never invented results.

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
