# CLAUDE.md — TeamPlanner OS 2027

Installed at `teamplanner/CLAUDE.md` (Sprint 0). If TeamPlanner gets its own repository, place it at the repository root. Package v1.1, 30 Nov 2026 (owner decisions D-T01…D-T04).

## What this is
A collaborative departmental work-management web app: Google Apps Script (HTMLService, vanilla JS, V8). It has one shared Google Sheets workbook and one shared Drive attachments folder. The UI is in English. It is a separate product from the owner's personal WorkPlanner (formerly LifePlanner).

## Sources of truth (read before coding, in this precedence)
1. `docs/source/` — read-only copies of TeamPlanner_Master_LATEST.md (v1.0) and TeamPlanner_Theme_Amendment_v1.1.md. The Amendment overrides visual guidance.
2. `docs/package/` — TP_00 … TP_09 (use the highest version of each file; v1.1 supersedes v1.0) (decision register, PRD, architecture & security, schema, engines, UI/UX & tokens, API contracts, roadmap, testing, deployment).
3. `docs/DECISIONS.md` (new decisions on top) and `docs/PROGRESS_LOG.md` (real evidence only).
If documents conflict: report the conflict, keep user-confirmed requirements, choose the safer option, and log it in DECISIONS.md.

Drive: the package and all project folders live in the owner's private Google Drive ("TeamPlanner OS 2027" project folder: 01 Master Handover, 02 Product Development OS, 03 Claude Code, 04 Testing & Deployment, 05 Version History). **This repository is public**: never commit Drive links, file IDs, emails or the package documents (D-T05). The owner supplies the links in the session prompt; local copies sit in the git-ignored `docs/source/` and `docs/package/`.

## Non-negotiable rules
- **Never modify WorkPlanner/LifePlanner**: not its code, its branch `claude/lifeplanner-os-2027-g49n2o`, its deployment, its workbook or its Drive folders. You may read it and *copy* patterns or harness files into `teamplanner/`.
- **Seven primary modules, exact order:** Quality Activities, Census & Returns, Quality Indicators, Meetings, Systems, Dashboard, Calendar. The first three share **one** programme engine, each with Programmes and Checklist.
- **One task = one checklist entry = one Tasks row (same task_id).** Status is written only by `api_updateTaskStatus` (and the bulk variant). The Programme form never accepts or shows an editable status. Dashboard and Calendar are derived queries; never store copies of tasks or meetings.
- Overdue is derived (open status + deadline < today in Asia/Kuala_Lumpur). Never stored.
- Handover keeps the same task_id, status, files, links and tags. It writes TaskHistory. It never duplicates.
- Meeting status and action-item status are independent. Meeting actions never count in task totals.
- **Security:** identity is resolved on the server only; the domain must be allowed (exact or true subdomain of an allowed domain, and `.gov.my`), **and** the person must be on the ACTIVE roster. A gov.my suffix alone never authorizes. Every `api_*` function goes through `respond_` (authenticate → authorize → validate → lock → journal → version → write → audit). No anonymous endpoints, no publish-to-web, no "anyone with link". Never call any sharing/permission API. Fail closed.
- **Access mode B is decided (D-T01).** Front deployment executes as the user and never opens the workbook. Every read and write goes to the Writer deployment, which executes as the owner, verifies the user's Google token (tokeninfo: expiry, `email_verified`, same-project client ID), then checks domain + roster. The workbook is shared with **nobody** (owner decision D-T14; one optional backup Editor chosen by the owner, D-T16). Implementation: `Relay.gs` (frontCall_, doPost, verifyUserToken_) and `Gateway.gs` (executeOp_). No new OAuth scope without the owner's approval (D-T15). Never switch to Mode A or C without the owner's written approval; if the Mode B spike fails, stop and report.
- **Edit rule (D-T04):** everyone views everything; a record is edited only by its **PIC**, its **responsible person**, or the **owner (sole Admin/Leader)**. Only the owner creates programmes, adds tasks, changes any PIC, archives/deletes programmes/tasks, and uses the Category/Tag Manager, Team, Settings and Trash. Members may create meetings, systems entries and calendar events and become their PIC. A responsible person cannot reassign (Hand over is for the programme PIC/owner). Implement once in `can_()`; test as a table.
- Drive via the **Drive advanced service v3** under `drive.file` (DriveApp needs the full Drive scope — WorkPlanner D-013). Scopes exactly as TP_02 §7; any new scope needs owner approval.
- Stable UUIDs; `row_version` optimistic concurrency; `requestId` idempotency journal; ScriptLock; one read per tab per request; clear the request cache when the lock is taken; formula-injection guard; whitelist inputs; http/https URLs only.
- Client: render text with `textContent` only. No `innerHTML`/`insertAdjacentHTML`/`eval`/`new Function`/`document.write`/`localStorage`/`sessionStorage`. Colours only via CSS tokens in `Tokens.html`. Five themes A–E exactly as TP_05 §7; default C; use `--tp-accent-strong` for text and buttons; status colours fixed and always paired with icon + label.
- Themes are per user (UserPreferences keyed by the server-verified member_id), injected at page load, never written to team data, never in browser storage.
- Mobile first: iPhone Safari, iPad, desktop; ≥ 44 px targets; 16 px inputs; native date/time pickers; no horizontal page scroll (use `minmax(0,1fr)`).
- **Data:** synthetic data only (`@example.test` people, fictional names). Never use patient data, IC/MRN numbers, real colleagues' details, credentials or secrets in code, fixtures, logs, screenshots or prompts.
- **Never deploy, `clasp push`, install triggers on a real account, change sharing, send email, or create live Sheets/Drive files.** The owner does this after approving a release. Ask the owner before any final deployment.
- **Never invent test results.** Report failures honestly, with command output.
- Leave the repo file `Index HTML.txt` untouched (WorkPlanner D-010).

## Repository layout (under `teamplanner/`)
```
CLAUDE.md  README.md  package.json
src/            appsscript.json, *.gs, *.html (one file per module; Tokens.html holds all colours)
spike/mode-b/   Sprint 0 throwaway Mode B test kit (owner deploys it; never part of the app)
tests/          *.test.js, harness/gas-fakes.js, harness/load.js, fixtures/
tools/          build-preview.js (DEMO banner, mock google.script.run), bundle.js, qa-*.js
deploy/apps-script/   generated 4-file bundle (never hand-edited)
docs/source/    read-only originals      docs/package/   TP_00…TP_09 (all versions)
docs/DECISIONS.md  docs/PROGRESS_LOG.md  docs/TRACEABILITY.md  docs/qa/
```

## Commands
`npm test` (node --test, no runtime deps) · `npm run preview` (DEMO build at dist/preview/) · `npm run qa` (preview + Playwright browser QA, screenshots in docs/qa/) · `npm run bundle` (deploy/apps-script/). The Mode B spike kit is in `spike/mode-b/` with SPIKE_GUIDE.md.

## Work process
Inspect first → update the traceability matrix → implement one sprint increment (TP_07) → write and run tests → screenshots at 320/375/390/430/768/1024/1440 px in all five themes → update PROGRESS_LOG with real results → report changed files, commands and results, plus open items → stop at the sprint gate for the owner's decision. Provide complete files, not snippets. Keep a beginner-friendly README. Commit to the TeamPlanner branch only, and push when a sprint is done. Save sprint reports as new versioned files in the Drive "03 — Claude Code" folder (never overwrite originals) when the Drive connector is available. End every sprint with a classification: Ready / Ready with open items / Not ready.
