# CLAUDE.md — LifePlanner OS project instructions (package v1.0)
Copy this file to repository root as `CLAUDE.md`. Source of truth: original LifePlanner master v1.4 and development package v1.0; Section S overrides any conflict on clinical isolation. Read all docs before coding. Follow Master Implementation Prompt, sprint gates and trace matrix. If documents conflict, report conflict, preserve user-confirmed requirements, choose safer option pending decision.

## Non-negotiable rules
- Real mobile-first web app, Google Sheets backend per user, private Drive attachments, Google identity executing as accessing user; no anonymous/public sheet, owner-executing shared app, fake auth, shared data or paid AI requirement.
- Two personal pages Planner and Dashboard; document/receipt views within Dashboard; settings drawers; horizon separate from recurrence. Date/time/venue, all-day and unscheduled, goals, tags, repeat slots, real graphs and search. Preserve all source features, optional items remain optional.
- Use native inputs, sage/cream design, accessible mobile touch controls and iPhone Safari QA. User display name after Google login. No unapproved external data sharing.
- Tags immutable IDs, normalized reusable selection, aliases/rename/archive, Any/All effective tags, no duplicate graph rows. Files multiple (30 across batches), Drive private, metadata, receipts and claim tracking, upload retry/idempotency.
- Server validation/authorization on every endpoint, stable IDs, per-user lock, versions, operation journal, no secret/client storage IDs, literal Sheets text, safe DOM, no logs of personal data. No fake success. Tests before each gate.
- NutriFollow separate project, synthetic only, manual next due; never request or read real clinical data/credentials. No patient fields in personal planner. Live activation requires formal authorization and source/rule/ACL validation. Do not conflate audit windows with due dates.
- Keep project versioned. Do not edit archived docs. Never run `clasp push` against unverified target; do not deploy, authorize accounts, activate triggers or alter permissions without explicit user approval. No secrets in Git. No direct overwrite of existing Sheets. Never invent test results.

## Work process
Inspect repository first, create missing structure only; prepare traceability + plan, implement one increment, run local tests (deterministic fixtures), report changed files and commands/results with failures and remaining work. Provide full source files not snippets, beginner README, exact deployment instructions. Preserve prior code and data; migration explicit and backed up. Use local adapters for tests only; production must call Google APIs. Stop after sprint gate and user decision; if blocked, produce precise next action. Output completion report with ready/ready-with-open-items/not-ready classification.

