# LifePlanner OS v2.0 — Testing checklist and deployment guide

## 1. Automated results

Run on 29 Nov 2026 in the development container: Node 22, Chromium (Playwright), in-memory Google fakes, synthetic data only.

| Command | Result |
|---|---|
| `npm test` (20 suites, server + static security + contrast) | **154 / 154 pass** |
| `node tools/build-preview.js && node tools/qa-v2-core.js` (My Tasks, Activities, managers; 390px and 1280px) | **44 / 44 pass** |
| `node tools/qa-projects.js` (projects, Gantt, email flow, contacts) | **61 / 61 pass** |
| `node tools/qa-calendar-dashboard.js` (calendar grid, multi-day, dashboard drill-down) | **26 / 26 pass** |

### Key test files
| File | Covers |
|---|---|
| `tests/v2-core.test.js` | 14 official categories and the empty tag library; Category Manager (dedupe, rename, CONFLICT, reorder, merge, archive). My Tasks sections and the progress formula (cancelled tasks excluded); idempotent save; reschedule; archive/delete/restore/permanent delete; reference links (dedupe, `javascript:` refused). Filters (tags Any/All). Activities (separate statuses, On Leave default, overlap window, combined filters, sort, pagination, lifecycle). Tag merge with aliases. Two-account isolation. **Migration** using a fixture of the two real v1 rows. Schema v2 → v3 category handling. |
| `tests/projects.test.js`, `contacts.test.js`, `email.test.js` | Project progress rules and dependency cycles. Assigned-to-me linking into My Tasks. Permanent delete cascade. Contact dedupe. Email: send needs `confirm`, a recipient cap, an attachment ownership check, exactly-once send on retry, and EmailLog. |
| `tests/calendar.test.js`, `dashboard.test.js`, `export.test.js` | 42-day grid, multi-day items, overlays; KPI and drill-down counts match; counting policy; CSV/XLSX/Sheets exports are private and idempotent. |
| `tests/static-security.test.js` | Exact manifest scopes; the **public endpoint list is a reviewed snapshot**; every public function authenticates and uses `respond_`; no innerHTML, eval or browser storage; no secrets; no clinical identifiers. |

### Not tested here (needs your real account and devices)
- Real OAuth consent.
- Real Sheets and Drive.
- A real email send.
- Genuine XLSX conversion through Google's export endpoint.
- iPhone Safari.

The README lists these as checks V1–V11.

## 2. Deployment (copy-paste, about 10 minutes, laptop)
**Only after you approve.** Nothing has been deployed by the developer.

1. **Back up first:** open the current app → Settings → **Back up now**. Wait for "Backup saved".
2. Open your Apps Script project (script.google.com, signed in with your MOH account).
3. Replace these 4 files with the files from `deploy/apps-script/`, using the GitHub links pinned to the release commit:
   - `appsscript.json`: **changed** (two new scopes)
   - `Code.gs`
   - `Index.html`
   - `Login.html`
4. Click **Save**.
5. **Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy.** Keep *Execute as: User accessing the web app* and *Who has access: Anyone with a Google account*.
6. Open the web app link. Google shows a **new consent screen** (send email as you; connect to an external service). Review it, then click **Allow**.
7. The app upgrades your Sheet automatically (backup first, additive only). Then the **migration banner** appears: review your 2 records and press **Back up and apply** (see `MIGRATION_GUIDE_v2.0.md`).
8. Work through checks V1–V11 in the README.

**Rollback:**
1. Paste back the previous version's 4 files (git tag / commit `db7adcf`, v1.0.0-rc5).
2. Open the pre-upgrade backup sheet if needed.

The v2 columns and tabs added to your Sheet are harmless to v1, which ignores them.
