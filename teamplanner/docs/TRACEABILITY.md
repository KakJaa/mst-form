# Traceability matrix — TeamPlanner OS 2027
Status: ✅ done with test evidence · 🟡 partial / foundation only · ⏳ planned (sprint) · 👤 needs the owner's real-account check.
Requirement IDs come from TP_01 PRD v1.1 and TP_08 v1.1.

| Requirement | Sprint | Implementation | Tests / evidence | Status |
|---|---|---|---|---|
| C1 seven primary modules, exact order; secondary menu | S1 | `Shell.html` sidebar / bottom bar / More drawer; `Config.gs` MODULES | qa-sprint1.js nav order (desktop + drawer); validation.test.js | ✅ navigation (module contents in S2–S5) |
| C12 / THM-1…3 five themes, per-user save, reset, fixed status colours | S1 | `Tokens.html`, `ModTheme.html`, `Prefs.gs`, theme injected by `doGet` | sprint1-server T-THM-01/02 (4 tests); contrast.test.js; qa-sprint1.js theme via UI at 7 widths × 5 themes | ✅ (in-process) · 👤 real save needs the Mode B relay |
| NFR-3 WCAG AA contrast | S0 | measured `--tp-accent-strong` | contrast.test.js | ✅ |
| NFR-1/2 no horizontal scroll, 44 px targets, mobile nav | S1 | `Styles.html` (`minmax(0,1fr)`, safe-area insets) | qa-sprint1.js 5 routes × 7 widths × 5 themes | ✅ Chromium · 👤 real iPhone/iPad |
| AUTH-1…5 identity on server, gov.my rule + ACTIVE roster, no anonymous endpoints | S1 | `Auth.gs` frontIdentity_, memberForEmail_; `Api.gs` | sprint1-server T-AUTH-01/03/04/05; static-security endpoint snapshot | ✅ Front side · 👤 Writer side after S0-3 |
| AUTH-4 Not Authorised page | S1 | `Code.gs` doGet, `NotAuthorised.html` | sprint1-server doGet test; qa-sprint1.js denied page | ✅ |
| AUTH-6 deactivation blocks the next request | S1 | `Team.gs` SET_MEMBER_STATUS | sprint1-server AUTH-6; qa-sprint1.js inactive member | ✅ |
| D-T04 permission rule (PIC / responsible / owner) | S1 | `Permissions.gs` can_ | sprint1-server T-AUTH-06 table (22 actions × 6 people) + mutation check | ✅ rule · applied per module in S2–S5 |
| Team Management (add/edit/deactivate, last Admin, emails owner-only) | S1 | `Team.gs`, `ModTeam.html` | sprint1-server (3 tests); qa-sprint1.js flows | ✅ |
| setup(): workbook, folders, schema v1, settings, categories, first Admin; idempotent; fail closed | S1 | `Setup.gs`, `Schema.gs` | sprint1-server (4 tests) | ✅ fakes · 👤 real run at deployment |
| REC-1/3/4 UUIDs, row_version conflicts, request-ID journal (exactly once), ScriptLock | S1 | `Respond.gs`, `Gateway.gs`, `Repo.gs` | sprint1-server envelope/journal/lock tests | ✅ |
| REC-5 audit log | S1 | `auditLog_` | sprint1-server team audit test | 🟡 team events only (others per module) |
| D-T01 Mode B identity + relay | S0 spike → after approval | `spike/mode-b/` (paste kit) | spike-mode-b.test.js (9 tests) | 🟡 · 👤 S0-3 (blocks the relay) |
| D-T03 Viewer cannot write directly | S0/S1 | fakes model Viewer; Front writes fail closed | spike + sprint1-server tests | ✅ fakes · 👤 |
| T-AUTH-08 Writer rejects bad tokens | S0 spike | verifyUserToken_ | spike-mode-b.test.js | ✅ logic · 👤 |
| S0-4 Drive advanced service under drive.file | S0 spike / S1 setup | spike_driveCheck, setup() | tests · 👤 real run | 🟡 |
| TP_02 §7 scopes exact, no DriveApp, no sharing calls | S0 | manifests | static-security.test.js | ✅ |
| T-SEC-01/02/04/05 endpoint snapshot, no innerHTML/eval/storage, formula guard, colours only in tokens, no secrets/Drive links, synthetic data | S0–S1 | — | static-security.test.js; validation.test.js | ✅ |
| Deploy bundle + DEMO preview | S0–S1 | tools/bundle.js, build-preview.js (as=person) | tools.test.js (4 tests) | ✅ |
| PRG / CHK / CAT / TAG | S2 | — | T-PRG-*, T-CHK-* | ⏳ |
| HND, references, files | S3 | — | T-HND-*, T-FIL-* | ⏳ |
| MTG, SYS | S4 | — | T-MTG-*, T-SYS-* | ⏳ |
| DSH, CAL | S5 | — | T-DSH-*, T-CAL-* | ⏳ |
| REC archive/trash/purge, backups, jobs, performance | S6 | — | T-REC-*, V1–V14 | ⏳ |
