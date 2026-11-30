# TeamPlanner OS 2027

A shared departmental work-management web app for planning programmes, assigning and handing over tasks, tracking checklists, meetings, systems links, a dashboard and a calendar. It is built on Google Apps Script with one shared Google Sheet and one shared Drive folder. The interface is in English and designed mobile-first.

> **Status: Sprint 0 (foundation).** There is no working app yet. This folder contains the test tools, design tokens, and a small **Mode B test kit** for the owner to try with real accounts. Sprint 1 starts after that test.

## What is in this folder
| Folder | What it is |
|---|---|
| `src/` | The app's source. Sprint 0: manifest, constants, validation rules, colour tokens (5 themes), and a design-token preview page |
| `spike/mode-b/` | **Throwaway test kit** for the owner. Follow `spike/mode-b/SPIKE_GUIDE.md` |
| `tests/` | Automated tests that run on a computer with fake Google services and made-up people |
| `tools/` | Builds the copy-paste bundle (`deploy/apps-script/`), the DEMO preview, and the browser checks |
| `docs/` | Decisions, progress log, traceability matrix, QA screenshots |

The design documents (PRD, architecture, schema and so on) live in the owner's **private Google Drive**. They are deliberately not stored in this public repository (decision D-T05).

## For the owner: what to do now
1. Open `spike/mode-b/SPIKE_GUIDE.md` on your laptop and follow it with two colleagues: one `moh.gov.my`, one hospital gov.my. It takes about 30 minutes.
2. Fill in the results table and send it back to Claude Code.
3. Decide on D-T05 (public repository). See `docs/DECISIONS.md`.

## For developers
Requires Node 18 or later. There are no npm dependencies.
```bash
npm test          # unit, security, contrast and spike-logic tests
npm run preview   # builds dist/preview/index.html (DEMO banner, fake data)
npm run qa        # preview + browser checks at 7 widths x 5 themes (needs Playwright/Chromium)
npm run bundle    # builds deploy/apps-script/ (files to paste into Apps Script)
```
Rules for contributors are in `CLAUDE.md`. Never deploy, change sharing or use real data. The owner deploys, after approving a release.
