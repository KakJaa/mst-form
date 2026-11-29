# v2 client contract (window.LP), for module authors
All UI is vanilla JS inside Apps Script HTML partials (`<script>…</script>`).
- Render text only with `textContent` (via `LP.el`). Never use innerHTML, insertAdjacentHTML, eval, new Function or localStorage.
- Each module lives in its own partial and registers itself:

```js
LP.registerModule('projects', {
  init: function (sectionEl) { /* build static UI once */ },
  show: function () { /* called each time the module becomes visible: (re)load data */ }
});
```
Module names: `tasks`, `activities`, `projects`, `calendar`, `dashboard`. The section elements are `#view-<name>`. They already exist in Index.html and are shown and hidden by the core.

## Core helpers (provided by Client.html)
| Helper | Purpose |
|---|---|
| `LP.api(method, ...args)` | Promise. Resolves with `data`, or rejects with `{code, message, retryable}` (codes include NETWORK and TIMEOUT). |
| `LP.uuid()`, `LP.requestIdFor(key)`, `LP.settle(key)` | Retry-safe request IDs: the same key gives the same ID until `settle`. |
| `LP.el(tag, attrs, children)` | Builds an element. `attrs.text` sets textContent and `attrs.className` sets the class. |
| `LP.icon(name, cls)` | SVG `<use href="#i-name">`. |
| `LP.$(sel)`, `LP.$all(sel)`, `LP.clear(node)`, `LP.setText(sel, v)` | DOM helpers. |
| `LP.toast(msg, isError)` | Toast message. |
| `LP.confirm(text, opts)` | Promise\<boolean\>, accessible confirm dialog. `opts.danger` gives a red button. |
| `LP.drawer(id, title)` | `{root, body, open(title?), close()}`, a right/bottom drawer with Esc and backdrop. |
| `LP.fmtDate(iso)` | `DD/MM/YYYY` |
| `LP.shortDate(iso)` | e.g. "Mon 4 Jan" |
| `LP.longDate(iso)` | Long date |
| `LP.addDays(iso, n)`, `LP.addMonths(iso, n)`, `LP.parseIso(iso)`, `LP.toIso(date)`, `LP.MONTHS` | Date helpers. |
| `LP.state.boot` | Bootstrap: `today`, `profile`, `categories[]` `{id,name,icon,color,archived}`, `tags[]` `{id,name,aliases}`, `venues[]`, `migration`. |
| `LP.category(id)`, `LP.tagName(id)` | Lookup helpers. |
| `LP.categoryChip(id)` | Element: coloured dot, icon and name. |
| `LP.statusChip(kind, value)` | kind: `task`, `attendance`, `completion`, `project`, `ptask`. |
| `LP.navigate(name)` | Switch module. |
| `LP.reloadBoot()` | Promise; refreshes categories and tags. |

## Shared components (provided by ClientShared.html)
| Component | Purpose |
|---|---|
| `LP.tagPicker({selected:[ids]})` | `{node, ids(), set(ids)}`. Searchable, create-from-form, chips. |
| `LP.categoryPicker({value, allowEmpty})` | `{node, value(), set(id)}`. Searchable. |
| `LP.referencesEditor(list)` | `{node, value()}`. Editable list of `{label,url}` for forms. |
| `LP.recordFiles(parentType, parentId)` | Element: attachments list, multi-upload queue with retry, add link, attach existing. Use it in detail drawers. parentType is `task`, `activity`, `project` or `project_task`. |
| `LP.recordLinks(parentType, parentId, refs)` | Element: clickable reference links with add and remove. |
| `LP.exportMenu(kind, getFilters)` | Element: a button with CSV / Excel / Google Sheets choices. Provided by the **Export** module; check `if (LP.exportMenu)`. |

## Server conventions (see personal/Activities.gs and personal/Tasks.gs as examples)
- Public endpoint: `function name(...) { return respond_(rid, function () { var ctx = requireWorkspace_(); … }); }`.
- Writes use `withUserLock_` and `runJournaled_(ctx.ss, requestId, op, payload, fn, {entityId, recover})`. Versioned edits use `checkVersion_(row, expectedVersion)`.
- Pure validation uses `whitelist_`, `cleanText_`, `oneOf_`, `intInRange_`, `optionalDate_`, `optionalTime_` and `validateTagIdList_(ids, activeTagIds_(ss))`.
- Activity cohort (shared by Activities, Calendar, Dashboard and Export):
  - `validateActivityFilters_(input)` → `f`
  - `activityIndex_(ss)` → `idx`
  - `filterActivities_(rows, f, idx)`
  - `sortActivities_(rows, sort, idx)`
  - `toClientActivity_(row, idx)`
  - `loadActivities_(ss).rows`
- Attachments come from `docsFor_(ss, type, id)`; reference links from `refsFor_(ss, type, id)` or `refsIndex_(ss)`.
- Audit with `auditLog_(ss, entityType, id, action, oldV, newV, rid)`.
- Tests use `tests/harness/load.js` (`loadApp()`, `wire()`) and fakes in `tests/harness/gas-fakes.js`.
