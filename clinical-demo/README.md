# NutriFollow (clinical companion) — separate project

**Status: not started. Scheduled for Sprint 7. The live connection is BLOCKED.**

- This is a separate Apps Script project with its own manifest, deployment, workbook and access controls. It is **not** a hidden tab of the personal planner, and it shares no code, sessions, storage or endpoints with `personal/`.
- Sprint 7 builds a demo that uses **synthetic fixtures only** (`fixtures/synthetic_cases.json`) and has no live adapter enabled.
- Sprint 8 (pilot) stays BLOCKED until all of the following exist:
  - written institutional ICT and data-governance approval
  - approved storage, roles and devices
  - source headers and a stable encounter key
  - signed-off clinical rules
  - tests by two clinicians, including a check that unauthorized users are denied
- The ≥24 h rule after the first assessment is the earliest point a case qualifies for audit. It is **not** a due deadline; clinicians enter the due time themselves.
- Never put real patient data in this repository, in prompts, logs, tests or screenshots.

Specification: `docs/source/06_NutriFollow_Clinical_Companion_v1.0.md` (Section S of master v1.4).
