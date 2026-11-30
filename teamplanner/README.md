# TeamPlanner OS 2027

A shared departmental work-management web app for planning programmes, assigning and handing over tasks, tracking checklists, meetings, systems links, a dashboard and a calendar. It is built on Google Apps Script with one shared Google Sheet and one shared Drive folder. The interface is in English and designed mobile-first.

> **Status: Sprint 1, part 1.** Navigation, Colours & Theme, Team Management, setup and sign-in checks are built and tested with fictional people. **Saving from the real app is switched on only after the owner's Mode B sign-in test** (the "Writer" connection). Programmes, Checklist, Meetings, Systems, Dashboard and Calendar follow in Sprints 2–5.

## What is in this folder
| Folder | What it is |
|---|---|
| `src/` | The app's source: server (`*.gs`) and screens (`*.html`). Colours live only in `Tokens.html` |
| `spike/mode-b/` | **Throwaway test kit** for the owner. Paste the three files in `spike/mode-b/paste/` |
| `tests/` | Automated tests that run on a computer with fake Google services and made-up people |
| `tools/` | Builds the copy-paste bundle (`deploy/apps-script/`), the DEMO preview, and the browser checks |
| `docs/` | Decisions, progress log, traceability matrix, QA screenshots |

The design documents (PRD, architecture, schema and so on) live in the owner's **private Google Drive**. They are deliberately not stored in this public repository (decision D-T05).

## For the owner: what to do now
1. Follow the beginner guide "TP_ModeB_Test_Guide_v1.0" in your Google Drive folder "04 — Testing & Deployment", with two colleagues: one `moh.gov.my`, one hospital gov.my.
2. Record the results in "TP_ModeB_Test_Results_v1.0" in the same folder, then tell Claude Code.

## For developers
Requires Node 18 or later. There are no npm dependencies.
```bash
npm test          # unit, security, contrast and spike-logic tests
npm run preview   # builds dist/preview/index.html (DEMO banner, fake data)
npm run qa        # preview + Sprint 1 browser checks (7 widths x 5 themes, flows)
npm run spike     # rebuilds the 3-file Mode B test kit in spike/mode-b/paste/
npm run bundle    # builds deploy/apps-script/ (files to paste into Apps Script)
```
Rules for contributors are in `CLAUDE.md`. Never deploy, change sharing or use real data. The owner deploys, after approving a release.

## Try the DEMO preview (fictional people)
Run `npm run preview`, then open `dist/preview/index.html` in a browser. Add `?as=daniel`, `?as=kumar`, `?as=farah` or `?as=mei` to the address to see the app as a member, a viewer, or a deactivated person.
