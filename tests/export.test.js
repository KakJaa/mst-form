'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(120)]);
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function ready(user) {
  const ctx = loadApp(user ? { user } : {});
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const cats = wire(ctx.app.listCategories({})).data;
  const cat = (n) => cats.find((c) => c.name === n).id;
  const act = (p) => {
    const res = wire(ctx.app.saveActivity(wire(p), rid()));
    assert.equal(res.ok, true, JSON.stringify(res.error));
    return res.data.activity;
  };
  const tag = (name) => wire(ctx.app.createTag(wire({ name }), rid())).data.tag.id;
  return Object.assign(ctx, { cat, act, tag });
}

function seed(ctx) {
  const t1 = ctx.tag('Alpha'), t2 = ctx.tag('Bravo');
  const evil = ctx.act({ title: '=HYPERLINK("http://evil.example","x")', categoryId: ctx.cat('Meeting'), startDate: '2027-02-03',
    startTime: '09:00', endTime: '10:00', tagIds: [t1, t2], venue: 'Bilik Mesyuarat, Aras 3', notes: '+SUM(A1)\nline two',
    references: [{ label: 'Agenda', url: 'https://example.org/agenda' }, { label: 'Minutes', url: 'https://example.org/minutes' }],
    attendanceStatus: 'attended', completionStatus: 'completed' });
  const up = wire(ctx.app.uploadDocument(wire({ filename: 'Surat_Jemputan.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'activity', linkId: evil.id }),
    PDF.toString('base64'), rid()));
  assert.equal(up.ok, true, JSON.stringify(up.error));
  const leave = ctx.act({ title: 'Annual leave', categoryId: ctx.cat('On Leave'), startDate: '2027-02-27', endDate: '2027-03-02', allDay: true });
  ctx.act({ title: 'Other month', categoryId: ctx.cat('Talk'), startDate: '2027-05-01' });
  return { evil, leave, t1, t2 };
}

const exportsOf = (world, user) => Object.values(world.files).filter((f) => f.owner === user && /export/i.test(f.name) && !/\(temporary\)/.test(f.name) && f.kind === 'file');
const run = (app, kind, filters, format, id) => wire(app.exportData(kind, wire(filters || {}), format, id || rid()));

test('CSV: formula-safe, UTF-8 BOM, includes reference URLs and attachment filenames; saved privately in Exports', () => {
  const ctx = ready();
  const { evil } = seed(ctx);
  const r = run(ctx.app, 'activities', { month: '2027-02' }, 'csv');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.format, 'csv');
  assert.equal(r.data.rows, 2, 'evil + leave overlap February');
  assert.match(r.data.name, /\.csv$/);
  assert.match(r.data.url, /^https:\/\//);
  const files = exportsOf(ctx.world, 'alice@example.com');
  assert.equal(files.length, 1);
  const f = files[0];
  assert.equal(f.mimeType, 'text/csv');
  assert.equal(f.sharing, 'PRIVATE');
  const folder = ctx.world.files[f.parentId];
  assert.equal(folder.name, 'Exports');
  assert.equal(folder.parentId, ctx.world.userProps['alice@example.com'].LP_ROOT_FOLDER_ID);
  const csv = String(f.blob.bytes);
  assert.equal(csv.charCodeAt(0), 0xFEFF, 'UTF-8 BOM');
  const lines = csv.slice(1).split('\r\n');
  assert.match(lines[0], /^ID,Title,Start date,End date/);
  const evilLine = lines.find((l) => l.startsWith(evil.id));
  assert.ok(evilLine.includes(`"'=HYPERLINK(""http://evil.example"",""x"")"`), 'formula neutralised and quoted: ' + evilLine);
  assert.ok(!/,=|,\+|,-|,@/.test(csv.replace(/"[^"]*"/g, '')), 'no unquoted field starts with a formula trigger');
  assert.ok(csv.includes('"\'+SUM(A1)\nline two"'), 'multi-line notes quoted and neutralised');
  assert.ok(evilLine.includes('https://example.org/agenda | https://example.org/minutes'));
  assert.ok(evilLine.includes('Surat_Jemputan.pdf'));
  assert.ok(evilLine.includes('Alpha; Bravo'));
  assert.ok(evilLine.includes('03/02/2027'), 'DD/MM/YYYY');
  assert.ok(!csv.includes('Other month'));
  // the workspace Settings caches the Exports folder (created once)
  const r2 = run(ctx.app, 'activities', {}, 'csv');
  assert.equal(r2.ok, true);
  assert.equal(Object.values(ctx.world.files).filter((x) => x.name === 'Exports' && x.kind === 'folder').length, 1);
});

test('XLSX: Google export endpoint fetched with the user\'s Bearer token; genuine PK zip saved with xlsx mime', () => {
  const ctx = ready();
  seed(ctx);
  const r = run(ctx.app, 'calendar', { month: '2027-02' }, 'xlsx');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.format, 'xlsx');
  assert.match(r.data.name, /\.xlsx$/);
  const fetch = ctx.world.fetches.find((x) => /\/export\?format=xlsx$/.test(x.url));
  assert.ok(fetch, 'export endpoint fetched');
  assert.match(fetch.url, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[^/]+\/export\?format=xlsx$/);
  assert.equal(fetch.headers.Authorization, 'Bearer fake-oauth-token-for-tests');
  const x = exportsOf(ctx.world, 'alice@example.com').find((f) => f.mimeType === XLSX_MIME);
  assert.ok(x, 'xlsx file saved');
  assert.deepEqual(Array.from(x.blob.bytes).slice(0, 4), [80, 75, 3, 4]);
  assert.equal(x.sharing, 'PRIVATE');
  assert.equal(ctx.world.files[x.parentId].name, 'Exports');
  // the temporary sheet had the real tables
  const tmpId = /\/d\/([^/]+)\/export/.exec(fetch.url)[1];
  const tabs = ctx.world.spreadsheets[tmpId].sheets.map((s) => s.name);
  assert.deepEqual(tabs, ['Activities', 'Attachments', 'Reference links']);
});

test('XLSX: a failed conversion is reported (no fake success, no file)', () => {
  const ctx = ready();
  seed(ctx);
  ctx.world.failNext.fetch = true;
  const r = run(ctx.app, 'activities', {}, 'xlsx');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'STORAGE_ERROR');
  assert.equal(r.error.retryable, true);
  assert.equal(exportsOf(ctx.world, 'alice@example.com').filter((f) => f.mimeType === XLSX_MIME).length, 0);
});

test('Google Sheets: private sheet in Exports with one literal tab per table', () => {
  const ctx = ready();
  const { evil } = seed(ctx);
  const r = run(ctx.app, 'activities', {}, 'sheets');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.format, 'sheets');
  assert.equal(r.data.rows, 3);
  const sheetFile = Object.values(ctx.world.files).find((f) => f.name === r.data.name);
  assert.equal(sheetFile.sharing, 'PRIVATE');
  assert.equal(ctx.world.files[sheetFile.parentId].name, 'Exports');
  const book = ctx.world.spreadsheets[sheetFile.id];
  assert.deepEqual(book.sheets.map((s) => s.name), ['Activities', 'Attachments', 'Reference links']);
  const act = book.sheets[0];
  const row = act.cells.find((c) => c[0] === evil.id);
  assert.equal(typeof row[1], 'string', 'title stored as literal text, not a formula');
  assert.equal(row[1], '=HYPERLINK("http://evil.example","x")');
  assert.equal(book.sheets[1].cells.length, 2, 'header + one attachment');
  assert.equal(book.sheets[1].cells[1][3], 'Surat_Jemputan.pdf');
  assert.deepEqual(book.sheets[2].cells.slice(1).map((c) => c[3]), ['https://example.org/agenda', 'https://example.org/minutes']);
});

test('dashboard export: Summary, By category, By tag, By month, Attendance, Completion + matching records', () => {
  const ctx = ready();
  seed(ctx);
  const r = run(ctx.app, 'dashboard', { year: 2027 }, 'sheets');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const file = Object.values(ctx.world.files).find((f) => f.name === r.data.name);
  const book = ctx.world.spreadsheets[file.id];
  assert.deepEqual(book.sheets.map((s) => s.name), ['Summary', 'By category', 'By tag', 'By month', 'Attendance', 'Completion', 'Time by category', 'Time log', 'Activities', 'Attachments', 'Reference links']);
  const summary = Object.fromEntries(book.sheets[0].cells.slice(1).map((c) => [c[0], c[1]]));
  assert.equal(summary['Total records'], 3);
  assert.equal(summary['Activities'], 3);
  assert.equal(summary['Not attended'], 0, 'leave is not "not attended"');
  assert.equal(summary['Not applicable (attendance)'], 1);
  const byTag = book.sheets[2].cells.slice(1);
  assert.deepEqual(byTag.map((c) => [c[0], c[1]]).sort(), [['Alpha', 1], ['Bravo', 1]]);
  assert.equal(book.sheets.find((x) => x.name === 'Activities').cells.length, 4, 'header + 3 activity records');
  const tables = ctx.app.dashboardExportTables_(ctx.app.computeDashboard_(ctx.app.requireWorkspace_().ss, { year: 2027 }, null));
  const month = tables.find((t) => t.name === 'By month');
  assert.equal(month.rows.length, 12);
  assert.deepEqual(wire(month.rows.filter((x) => x[1]).map((x) => x[0])), ['2027-02', '2027-05']);
});

test('projects export: VALIDATION when projectExportTables_ is missing; used when present', () => {
  const ctx = ready();
  const realHook = ctx.app.projectExportTables_;
  ctx.app.projectExportTables_ = undefined; // simulate a build without the Projects module
  const r = run(ctx.app, 'projects', {}, 'csv');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'VALIDATION');
  assert.equal(r.error.message, 'Projects export is not available yet.');
  ctx.app.projectExportTables_ = () => ({ tables: [{ name: 'Projects', headers: ['ID', 'Name'], rows: [['p1', '@risky']] }], main: 'Projects' });
  const ok = run(ctx.app, 'projects', {}, 'csv');
  assert.equal(ok.ok, true, JSON.stringify(ok.error));
  const f = exportsOf(ctx.world, 'alice@example.com').find((x) => x.name === ok.data.name);
  assert.ok(String(f.blob.bytes).includes("p1,'@risky"));
  if (typeof realHook === 'function') {
    ctx.app.projectExportTables_ = realHook;
    const real = run(ctx.app, 'projects', {}, 'sheets');
    assert.equal(real.ok, true, JSON.stringify(real.error));
    const file = Object.values(ctx.world.files).find((x) => x.name === real.data.name);
    assert.deepEqual(ctx.world.spreadsheets[file.id].sheets.map((s) => s.name), ['Projects', 'Project tasks']);
  }
});

test('retry with the same request ID creates one file; bad input rejected', () => {
  const ctx = ready();
  seed(ctx);
  for (const format of ['csv', 'xlsx', 'sheets']) {
    const id = rid();
    const a = run(ctx.app, 'activities', { month: '2027-02' }, format, id);
    const b = run(ctx.app, 'activities', { month: '2027-02' }, format, id);
    assert.equal(a.ok, true, JSON.stringify(a.error));
    assert.deepEqual(b.data, a.data, 'retry replays the first result');
  }
  const all = exportsOf(ctx.world, 'alice@example.com');
  assert.equal(all.length, 3, 'one file per format: ' + all.map((f) => f.name).join(', '));
  assert.equal(run(ctx.app, 'secrets', {}, 'csv').error.code, 'VALIDATION');
  assert.equal(run(ctx.app, 'activities', {}, 'pdf').error.code, 'VALIDATION');
  assert.equal(run(ctx.app, 'activities', { spreadsheetId: 'x' }, 'csv').error.code, 'VALIDATION');
  assert.equal(wire(ctx.app.exportData('activities', {}, 'csv', 'bad')).error.code, 'VALIDATION');
});

test('isolation: account B exports none of account A\'s data and writes into its own folder', () => {
  const ctx = ready();
  seed(ctx);
  assert.equal(run(ctx.app, 'activities', {}, 'csv').ok, true);
  ctx.world.currentUser = 'bob@example.com';
  assert.equal(wire(ctx.app.provisionWorkspace(wire({ displayName: 'Bob' }), rid())).ok, true);
  wire(ctx.app.saveActivity(wire({ title: 'Bob meeting', startDate: '2027-02-10' }), rid()));
  for (const format of ['csv', 'sheets']) {
    const r = run(ctx.app, 'activities', {}, format);
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.equal(r.data.rows, 1);
  }
  const bobFiles = exportsOf(ctx.world, 'bob@example.com');
  const csv = String(bobFiles.find((f) => f.mimeType === 'text/csv').blob.bytes);
  assert.ok(csv.includes('Bob meeting'));
  assert.ok(!/HYPERLINK|Annual leave|Surat_Jemputan/.test(csv));
  const bobSheet = Object.values(ctx.world.spreadsheets).find((s) => s.item.owner === 'bob@example.com' && /export/.test(s.item.name));
  assert.ok(!JSON.stringify(bobSheet.sheets).includes('Annual leave'));
  for (const f of bobFiles) {
    const folder = ctx.world.files[f.parentId];
    assert.equal(folder.owner, 'bob@example.com');
    assert.equal(folder.parentId, ctx.world.userProps['bob@example.com'].LP_ROOT_FOLDER_ID);
  }
});
