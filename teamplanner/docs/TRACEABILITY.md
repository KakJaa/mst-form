# Traceability matrix — TeamPlanner OS 2027
Status: ✅ done with test evidence · 🟡 partial / foundation only · ⏳ planned (sprint) · 👤 needs the owner's real-account check.
Requirement IDs come from TP_01 PRD v1.1 and TP_08 v1.1.

| Requirement | Sprint | Implementation | Tests / evidence | Status |
|---|---|---|---|---|
| C1 seven primary modules, exact order | S0 → S1 | `src/Config.gs` MODULES; preview nav | validation.test.js "config: seven primary modules…" | 🟡 constant only; navigation in S1 |
| C12 / THM-1…3 five themes, tokens, fixed status colours | S0 → S1 | `src/Tokens.html`; preview theme cards | contrast.test.js (9 tests); qa-sprint0.js 350 checks | 🟡 tokens done; per-user save in S1 |
| NFR-3 WCAG AA contrast | S0 | Tokens incl. measured `--tp-accent-strong` | contrast.test.js | ✅ (tokens) |
| NFR-1/2 no horizontal scroll, 44 px targets | S0 (preview) | Preview layout `minmax(0,1fr)` | qa-sprint0.js at 7 widths × 5 themes | 🟡 preview only |
| AUTH-3 / C13 gov.my domain rule (suffix alone insufficient) | S0 → S1 | `emailDomainAllowed_` | validation.test.js T-AUTH-02 (3 tests) | 🟡 rule done; roster check S1 |
| D-T01 Mode B identity + relay | S0 spike → S1 | `spike/mode-b/Code.gs` | spike-mode-b.test.js (9 tests) | 🟡 logic tested · 👤 S0-3 real run |
| D-T03 Viewer cannot write directly | S0 spike | spike_tryDirectWrite | spike-mode-b.test.js; fake models Viewer | 🟡 · 👤 |
| T-AUTH-08 Writer rejects bad tokens | S0 spike | verifyUserToken_ | spike-mode-b.test.js (6 token cases) | ✅ logic · 👤 |
| S0-4 Drive advanced service under drive.file | S0 spike | spike_driveCheck | spike-mode-b.test.js · 👤 real run | 🟡 |
| TP_02 §7 scopes exact, no DriveApp, no sharing calls | S0 | manifests | static-security.test.js | ✅ |
| T-SEC-01 public endpoint snapshot | S0 | — | static-security.test.js | ✅ (src: none yet) |
| T-SEC-02 no innerHTML/eval/browser storage | S0 | all HTML | static-security.test.js | ✅ |
| T-SEC-04 formula-injection guard | S0 | `sheetSafe_` | validation.test.js; spike relay test | ✅ |
| T-SEC-05 colours only in Tokens, no secrets/IDs/Drive links, synthetic data | S0 | — | static-security.test.js | ✅ |
| SYS-1 safe URLs (http/https only) | S0 → S4 | `isSafeHttpUrl_` | validation.test.js T-SYS-01 | 🟡 helper only |
| Deploy bundle + DEMO preview | S0 | tools/bundle.js, tools/build-preview.js | tools.test.js (3 tests) | ✅ |
| AUTH-1…6, roster, Not Authorised page, setup(), schema v1, Settings, bootstrap, navigation, theme persistence, Team Management | S1 | — | TP_08 T-AUTH-*, T-THM-* | ⏳ |
| PRG / CHK / CAT / TAG, D-T04 permission matrix | S2 | — | T-PRG-*, T-CHK-*, T-AUTH-06a–e | ⏳ |
| HND, references, files | S3 | — | T-HND-*, T-FIL-* | ⏳ |
| MTG, SYS | S4 | — | T-MTG-*, T-SYS-* | ⏳ |
| DSH, CAL | S5 | — | T-DSH-*, T-CAL-* | ⏳ |
| REC, audit, backup, jobs, performance | S6 | — | T-REC-*, V1–V14 | ⏳ |
