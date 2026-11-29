'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(64)]);

function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah', selectedYear: 2027 }), rid()));
  const cat = (n) => r.data.categories.find((c) => c.name === n).id;
  const tag = (n) => r.data.tags.find((t) => t.name === n).id;
  const save = (x) => wire(ctx.app.saveTask(wire(Object.assign({ title: 'T' }, x)), rid())).data.task;
  const done = (t, mins) => wire(ctx.app.setTaskStatus(t.id, 'completed', wire({ actualMinutes: mins === undefined ? null : mins }), t.version, rid())).data.task;
  const upload = (name, extra) => wire(ctx.app.uploadDocument(wire(Object.assign({ filename: name, mimeType: 'application/pdf', size: PDF.length }, extra)), PDF.toString('base64'), rid())).data.document;
  return Object.assign(ctx, { cat, tag, save, done, upload });
}
const dash = (app, f) => { const r = wire(app.getDashboard(wire(f || {}))); assert.equal(r.ok, true, JSON.stringify(r.error)); return r.data; };

test('presets resolve correctly (pure)', () => {
  const { app } = loadApp();
  const p = (x) => JSON.parse(JSON.stringify(app.presetRange_(x, '2027-05-14', 2027)));
  assert.deepEqual(p('quarter'), { from: '2027-04-01', to: '2027-06-30' });
  assert.deepEqual(p('week'), { from: '2027-05-10', to: '2027-05-16' });
  assert.deepEqual(p('year'), { from: '2027-01-01', to: '2027-12-31' });
});

test('L acceptance: table total equals chart totals; cancelled/skipped excluded; completion rate; actual hours', () => {
  const { app, save, done, cat } = ready();
  const w = cat('Work'), l = cat('Learning');
  const a = save({ title: 'A', startDate: '2027-01-04', categoryId: w, venue: 'Meeting Room A' });
  const b = save({ title: 'B', startDate: '2027-01-05', categoryId: w });
  save({ title: 'C', startDate: '2027-02-10', categoryId: l });
  const d = save({ title: 'D', startDate: '2027-02-11', categoryId: l });
  const e = save({ title: 'E', startDate: '2027-03-01', categoryId: l });
  save({ title: 'Undated', unscheduled: true, categoryId: w });
  done(a, 90); done(b); // b completed with unknown time
  wire(app.setTaskStatus(d.id, 'cancelled', null, 1, rid()));
  wire(app.setTaskStatus(e.id, 'skipped', null, 1, rid()));
  const r = dash(app, { preset: 'year' });
  assert.equal(r.total, 5, 'cohort rows (undated excluded by default)');
  assert.equal(r.cards.total, 3, 'actionable excludes cancelled/skipped');
  assert.equal(r.cards.completed, 2);
  assert.equal(r.cards.pending, 1);
  assert.equal(r.cards.completionRate, 66.7);
  assert.equal(r.cards.denominator, 3);
  assert.equal(r.cards.actualHours, 1.5);
  assert.equal(r.cards.missingActual, 1, 'unknown time counted separately, not as zero');
  const plannedSum = r.charts.monthly.reduce((s, m) => s + m.planned, 0);
  assert.equal(plannedSum, r.cards.total, 'monthly planned == actionable cohort');
  assert.equal(r.charts.monthly.reduce((s, m) => s + m.completed, 0), r.cards.completed);
  assert.equal(r.charts.monthly.length, 12);
  assert.equal(r.charts.status.cancelled, 1);
  assert.equal(r.charts.categories.find((c) => c.name === 'Work').actualMinutes, 90);
  // Combined filters: November-style month + category + venue + status
  const f = dash(app, { preset: 'custom', from: '2027-01-01', to: '2027-01-31', categories: [w], venue: 'room a', statuses: ['completed'] });
  assert.deepEqual(f.rows.map((x) => x.title), ['A']);
  assert.equal(f.cards.total, 1);
  const und = dash(app, { includeUndated: true });
  assert.equal(und.total, 6);
  assert.equal(und.cards.undated, 1);
  const empty = dash(app, { preset: 'custom', from: '2030-01-01', to: '2030-01-31' });
  assert.equal(empty.cards.completionRate, null, 'zero denominator shows N/A');
});

test('events filter by overlap; tasks by due date', () => {
  const { app, save } = ready();
  save({ title: 'Trip', itemType: 'event', startDate: '2027-01-30', endDate: '2027-02-02', allDay: true });
  save({ title: 'Task Feb 1', startDate: '2027-02-01' });
  const feb = dash(app, { preset: 'custom', from: '2027-02-01', to: '2027-02-28' });
  assert.deepEqual(feb.rows.map((x) => x.title).sort(), ['Task Feb 1', 'Trip']);
});

test('tags Any/All with effective (inherited from documents) tags; no double count with many files', () => {
  const { app, save, tag, upload } = ready();
  const meet = tag('Meeting'), travel = tag('Official Travel'), receipt = tag('Receipt');
  const t1 = save({ title: 'Dept meeting', startDate: '2027-01-15', tagIds: [meet] });
  const t2 = save({ title: 'Penang trip', startDate: '2027-02-15', tagIds: [travel] });
  save({ title: 'Untagged', startDate: '2027-03-01' });
  for (let i = 0; i < 3; i++) upload('grab' + i + '.pdf', { linkType: 'task', linkId: t2.id, tagIds: [receipt], documentType: 'Receipt' });
  const any = dash(app, { tagIds: [meet, receipt], tagMode: 'any' });
  assert.deepEqual(any.rows.map((x) => x.title).sort(), ['Dept meeting', 'Penang trip']);
  assert.equal(any.total, 2, 'task with 3 matching files counted once');
  const all = dash(app, { tagIds: [travel, receipt], tagMode: 'all' });
  assert.deepEqual(all.rows.map((x) => x.title), ['Penang trip']);
  assert.equal(all.rows[0].effectiveTags.find((t) => t.id === receipt).via, 'inherited');
  assert.equal(dash(app, { tagIds: [meet, receipt], tagMode: 'all' }).total, 0);
  assert.equal(dash(app, { attachment: 'with' }).total, 1);
  assert.equal(dash(app, { attachment: 'without' }).total, 2);
  assert.deepEqual(dash(app, { search: 'GRAB1' }).rows.map((x) => x.title), ['Penang trip'], 'search covers attachment filenames, case-insensitive');
  assert.deepEqual(dash(app, { search: 'meeting' }).rows.map((x) => x.title), ['Dept meeting'], 'search covers tag names');
  void t1;
});

test('goals reported separately and never in the task denominator', () => {
  const { app, save } = ready();
  save({ title: 'Real task', startDate: '2027-04-01' });
  wire(app.saveGoal(wire({ title: 'Annual goal', targetDate: '2027-12-31' }), rid()));
  const r = dash(app, {});
  assert.equal(r.cards.total, 1);
  assert.equal(r.goals.length, 1);
});

test('documents explorer: receipts by currency, missing amounts, doc linked twice counted once, filters', () => {
  const { app, save, upload, tag } = ready();
  const trip = save({ title: 'Penang trip', startDate: '2027-02-15', tagIds: [tag('Official Travel')] });
  const claim = save({ title: 'Claim', startDate: '2027-03-01' });
  const r1 = upload('hotel.pdf', { linkType: 'task', linkId: trip.id, documentType: 'Receipt', receiptAmount: '250.00', documentDate: '2027-02-16' });
  wire(app.linkDocument(r1.id, 'task', claim.id, rid()));
  upload('grab.pdf', { linkType: 'task', linkId: trip.id, documentType: 'Receipt', receiptAmount: '12.30', documentDate: '2027-02-15' });
  upload('sg-taxi.pdf', { documentType: 'Receipt', receiptAmount: '20.00', receiptCurrency: 'SGD', documentDate: '2027-02-17' });
  upload('lost.pdf', { documentType: 'Receipt' });
  upload('letter.pdf', { documentType: 'Meeting letter', referenceNo: 'KKM.600-1/2/3' });
  const all = wire(app.listDocuments(wire({}))).data;
  assert.equal(all.total, 5);
  assert.equal(all.receipts.receipts, 4);
  assert.equal(all.receipts.missingAmount, 1);
  assert.deepEqual(all.receipts.byCurrency.map((r) => [r.currency, r.text, r.count]), [['MYR', '262.30', 2], ['SGD', '20.00', 1]], 'hotel linked twice counted once; no cross-currency sum');
  const rec = wire(app.listDocuments(wire({ types: ['Receipt'], tagIds: [tag('Official Travel')] }))).data;
  assert.equal(rec.total, 2, 'Receipt + #OfficialTravel via inherited activity tags');
  assert.equal(wire(app.listDocuments(wire({ search: 'kkm.600' }))).data.total, 1, 'search by reference number');
  const dated = wire(app.listDocuments(wire({ from: '2027-02-16', to: '2027-02-28', includeUndated: false }))).data;
  assert.equal(dated.total, 2);
  assert.equal(wire(app.listDocuments(wire({ linked: 'unlinked' }))).data.total, 3);
  assert.equal(dash(app, {}).cards.total, 2, 'documents are not tasks');
});

test('CSV export: formula-safe, metadata only, saved privately', () => {
  const { app, world, save } = ready();
  save({ title: '=HYPERLINK("http://evil","x")', startDate: '2027-01-10', notes: 'line1\nline2, "quoted"' });
  const r = wire(app.exportFilteredCsv('activities', wire({}), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.rows, 1);
  const f = Object.values(world.files).find((x) => x.name === r.data.name);
  assert.equal(f.sharing, 'PRIVATE');
  assert.equal(f.parentId, world.userProps['alice@example.com'].LP_ROOT_FOLDER_ID);
  const csv = String(f.blob.bytes);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"",""x"")"`), 'formula neutralized and quoted');
  assert.ok(csv.includes('"line1\nline2, ""quoted"""'));
  assert.equal(wire(app.exportFilteredCsv('everything', wire({}), rid())).error.code, 'VALIDATION');
  const d = wire(app.exportFilteredCsv('documents', wire({}), rid()));
  assert.equal(d.ok, true, JSON.stringify(d.error));
});

test('dashboard filter validation and isolation', () => {
  const { app, world, save } = ready();
  save({ title: 'Mine', startDate: '2027-01-10' });
  for (const bad of [{ preset: 'forever' }, { preset: 'custom', from: '2027-02-01', to: '2027-01-01' }, { statuses: ['done'] }, { pageSize: 1000 }, { spreadsheetId: 'x' }]) {
    assert.equal(wire(app.getDashboard(wire(bad))).error.code, 'VALIDATION', JSON.stringify(bad));
  }
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(dash(app, {}).total, 0);
  assert.equal(wire(app.listDocuments(wire({}))).data.total, 0);
});

test('links typed in an activity Link field appear in the Documents view (not counted as documents)', () => {
  const { app, save } = ready();
  save({ title: 'Webinar', startDate: '2027-03-03', meetingUrl: 'https://zoom.us/j/123' });
  save({ title: 'No link', startDate: '2027-03-04' });
  const r = wire(app.listDocuments(wire({}))).data;
  assert.equal(r.total, 0, 'not counted as documents');
  assert.deepEqual(r.activityLinks.map((l) => [l.title, l.url]), [['Webinar', 'https://zoom.us/j/123']]);
  assert.equal(wire(app.listDocuments(wire({ search: 'zoom' }))).data.activityLinks.length, 1);
  assert.equal(wire(app.listDocuments(wire({ search: 'nothing' }))).data.activityLinks.length, 0);
  assert.equal(wire(app.listDocuments(wire({ types: ['Receipt'] }))).data.activityLinks.length, 0);
});
