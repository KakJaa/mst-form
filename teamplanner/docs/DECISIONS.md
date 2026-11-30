# Decision log — TeamPlanner OS 2027
Newest first. Seeded from the package Decision Register (TP_00 v1.1 §4). Nothing here changes confirmed scope without the owner.

| ID | Date | Decision | Why | Approved by | Status |
|---|---|---|---|---|---|
| D-T08 | 2026-11-30 | Sprint 0 uses system font stacks only. The UI fonts Plus Jakarta Sans and Fraunces (P13) are not loaded yet, and static tests forbid external stylesheets. | Avoid an external dependency before ICT confirms Google Fonts is allowed. | Proposed (dev) | Revisit in Sprint 1 with the owner |
| D-T07 | 2026-11-30 | Development branch is `claude/modest-lamport-5awahn` (this session's assigned branch), with all code under `teamplanner/`. The prompt suggested a new branch "for example `claude/teamplanner-os-2027`"; this session may only push to its assigned branch. The WorkPlanner branch was only read. | Session git rules | Owner prompt allows any TeamPlanner branch | Active |
| D-T06 | 2026-11-30 | The Mode B spike is a separate throwaway Apps Script project (`spike/mode-b/`), restricted to `TESTER_EMAILS` and one test Sheet. Its `Validation.gs` is an exact copy of `src/Validation.gs` (tested). | Prove Google's real behaviour before app code depends on it (TP_07 S0-3) | Owner prompt §5 | Waiting for the owner's spike run |
| D-T05 | 2026-11-30 | **The GitHub repository `KakJaa/mst-form` is public.** Package documents and the two handover originals contain private Drive links and internal design detail, so they are kept **locally only** (`docs/source/`, `docs/package/` are git-ignored). `CLAUDE.md` is committed **without** Drive links. A static test fails if a Drive folder link or a Drive-ID-like string is committed. | Prevent leaking private links and internal information to the public internet. An earlier attempt to commit the package was blocked for this reason. | **Pending owner decision**: (a) keep as is, (b) make the repository private, or (c) commit the documents anyway | Active until the owner decides |
| D-T04 | 2026-11-30 | Edit rule: everyone views; a record is edited only by its PIC, its responsible person, or the owner (sole Admin/Leader). Only the owner creates programmes and tasks. Members create meetings, systems entries and events and become their PIC. | Owner decision | **Owner** | Binding |
| D-T03 | 2026-11-30 | Members get Viewer access on the workbook and attachments folder; nobody but the owner is Editor. | Owner decision after the risk was explained | **Owner** | Binding |
| D-T02 | 2026-11-30 | The app is deployed from the owner's MOH account. | Owner decision | **Owner** | Binding |
| D-T01 | 2026-11-30 | Access Mode B: Front executes as the user and reads with Viewer access; writes are relayed to an owner-run Writer that verifies the user's Google token. Mode A is not used; Mode C is not approved. | Some members use hospital gov.my domains | **Owner** | Binding; to be proven by spike S0-3 |
| P0 | 2026-11-30 | WorkPlanner v2.1 is the technical reference. Patterns copied (not linked) into `teamplanner/`: Google fakes harness, static-security and contrast tests, bundle and DEMO preview tools. The WorkPlanner branch is never modified. | Owner instruction | **Owner** | Active |

## Open items (from TP_00 v1.1 §4.4)
- U3 ICT approval, including whether hospital Workspace admins allow the consent screen (S0-3 will show this).
- U5 Trash retention period (proposed 90 days; purge is owner-only).
- U6 Repository: public repo concern (D-T05).
- U7 Upload size limit (proposed 10 MB, to be measured on iPhone).
- U8 BSKB is kept as an acronym and is never expanded.
- **S0-3 Mode B spike result** — blocks Sprint 1.
