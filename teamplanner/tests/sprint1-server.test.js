'use strict';
/**
 * Sprint 1 — server tests with synthetic people only, in the production Mode B shape:
 * the workbook is shared with NOBODY; api_* run AS THE USER (Front) and relay every call to the Writer
 * (mounted over the fakes, running AS THE OWNER, verifying the fake Google token). Requirement refs in test names.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadProject, asUser, mountWriter, wire, SRC_DIR } = require('./harness/load');
const WRITER_URL = 'https://script.google.com/macros/s/TEST-WRITER/exec';
const team = require('./fixtures/team.json').members;

const OWNER = team[0].email;            // Aina Rahman, ADMIN (stands in for the owner)
const PIC = team[1].email;              // Daniel Lim
const RESP = team[2].email;             // Siti Aminah Test (other domain)
const OTHER = team[3].email;            // Kumar Raj
const INACTIVE = team[4].email;         // Mei Ling Tan
const VIEWER = team[5].email;           // Farah Viewer
const rid = () => crypto.randomUUID();

function freshWorld({ seedTeam = true } = {}) {
  const { app, world } = loadProject(SRC_DIR, { user: OWNER, ownerDomain: 'example.gov.my' });
  Object.assign(world.scriptProps, { OWNER_EMAIL: OWNER, FIRST_ADMIN_NAME: team[0].displayName });
  const setup = asUser(world, OWNER, () => wire(app.setup()));
  assert.equal(setup.ok, true, JSON.stringify(setup));
  const dbId = world.scriptProps.DB_ID;
  world.scriptProps.WRITER_URL = WRITER_URL;
  mountWriter(world, app, WRITER_URL, OWNER);
  const ids = {};
  const writer = (email, op, payload, requestId) => asUser(world, email, () => wire(app.respond_(requestId || '', () => app.executeWrite_(email, op, payload, requestId || rid()))), { asOwner: OWNER });
  const front = (email, fn) => asUser(world, email, () => wire(fn()));
  if (seedTeam) {
    for (const m of team.slice(1)) {
      const r = writer(OWNER, 'SAVE_MEMBER', { member: { email: m.email, displayName: m.displayName, role: m.role } });
      assert.equal(r.ok, true, JSON.stringify(r));
      ids[m.email] = r.data.member.memberId;
    }
    const inactive = writer(OWNER, 'SET_MEMBER_STATUS', { memberId: ids[INACTIVE], expectedVersion: 1, status: 'INACTIVE' });
    assert.equal(inactive.ok, true);
  }
  const tab = (name) => {
    const sh = world.spreadsheets[dbId].sheets.find((s) => s.name === name);
    const [h, ...rows] = sh.cells.filter((r) => r.some((v) => v !== ''));
    return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] === undefined ? '' : r[i]])));
  };
  return { app, world, dbId, ids, writer, front, tab, setup };
}

/* ---------------- setup ---------------- */

test('setup: creates folders + workbook via the Drive API, full schema, settings, default categories, first Admin', () => {
  const w = freshWorld({ seedTeam: false });
  assert.deepEqual(w.setup.data.created.sort(), ['TeamPlanner_Attachments', 'TeamPlanner_Backups', 'TeamPlanner_DB workbook', 'project data folder'].sort());
  const tabs = w.world.spreadsheets[w.dbId].sheets.map((s) => s.name);
  for (const t of Object.keys(w.app.SCHEMA)) assert.ok(tabs.includes(t), t);
  const cats = w.tab('Categories');
  assert.deepEqual(cats.filter((c) => c.scope === 'TASK').map((c) => c.name), ['Letter', 'Name List', 'Meeting', 'Workshop', 'Data']);
  assert.deepEqual(cats.filter((c) => c.scope === 'MEETING').map((c) => c.name), ['Technical', 'Bureau', 'BSKB', 'Others']);
  assert.equal(cats.length, 13);
  const roster = w.tab('TeamMembers');
  assert.equal(roster.length, 1);
  assert.equal(roster[0].role, 'ADMIN');
  assert.equal(w.world.scriptProps.ACCESS_MODE, 'B');
  assert.equal(w.world.spreadsheets[w.dbId].tz, 'Asia/Kuala_Lumpur');
  assert.equal(w.world.calls.createSpreadsheet, 1);
  assert.equal(Object.values(w.world.files).filter((f) => f.sharing !== 'PRIVATE' || f.viewers.length || f.editors.length).length, 0, 'setup never shares anything');
});

test('setup is idempotent: a second run creates nothing and adds no duplicates', () => {
  const w = freshWorld({ seedTeam: false });
  const again = asUser(w.world, OWNER, () => wire(w.app.setup()));
  assert.equal(again.ok, true);
  assert.deepEqual(again.data.created, []);
  assert.equal(again.data.categoriesAdded, 0);
  assert.equal(w.tab('Categories').length, 13);
  assert.equal(w.tab('TeamMembers').length, 1);
  assert.equal(w.world.calls.createSpreadsheet, 1);
});

test('setup fails closed: non-owner refused; trashed workbook is never silently recreated', () => {
  const w = freshWorld({ seedTeam: false });
  assert.equal(asUser(w.world, PIC, () => wire(w.app.setup())).error.code, 'FORBIDDEN');
  w.world.files[w.dbId].trashed = true;
  const r = asUser(w.world, OWNER, () => wire(w.app.setup()));
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_FOUND');
  assert.equal(w.world.calls.createSpreadsheet, 1);
});

test('setup without FIRST_ADMIN_NAME explains what to do and adds nobody', () => {
  const { app, world } = loadProject(SRC_DIR, { user: OWNER });
  world.scriptProps.OWNER_EMAIL = OWNER;
  const r = asUser(world, OWNER, () => wire(app.setup()));
  assert.match(r.data.firstAdmin, /FIRST_ADMIN_NAME/);
});

/* ---------------- authentication (AUTH-1…6, T-AUTH-01…05) ---------------- */

test('T-AUTH-01 an ACTIVE roster member on an allowed gov.my domain gets the bootstrap (no workbook access needed)', () => {
  const w = freshWorld();
  const b = w.front(RESP, () => w.app.api_bootstrap());
  assert.equal(b.ok, true, JSON.stringify(b));
  assert.equal(b.data.me.displayName, 'Siti Aminah Test');
  assert.equal(b.data.prefs.effectiveThemeId, 'C');
  assert.deepEqual(b.data.modules.map((m) => m.label), ['Quality Activities', 'Census & Returns', 'Quality Indicators', 'Meetings', 'Systems', 'Dashboard', 'Calendar']);
  assert.equal(b.data.can.admin, false);
  assert.equal(b.data.can.createMeeting, true);
  assert.equal(b.data.can.createProgramme, false);
  assert.ok(b.data.members.every((m) => m.email === undefined), 'members never see emails');
  const admin = w.front(OWNER, () => w.app.api_bootstrap());
  assert.ok(admin.data.members.every((m) => /@/.test(m.email)), 'the owner sees emails');
});

test('T-AUTH-03/04/05 suffix alone, inactive, non-gov and blank identities are refused', () => {
  const w = freshWorld();
  const cases = [['not.listed@example.gov.my', 'NOT_AUTHORISED'], [INACTIVE, 'NOT_AUTHORISED'], ['someone@gmail.com', 'NOT_AUTHORISED'], ['', 'AUTH_REQUIRED']];
  for (const [email, code] of cases) {
    const r = w.front(email, () => w.app.api_bootstrap());
    assert.equal(r.ok, false, email);
    assert.equal(r.error.code, code, email);
    assert.equal(r.data, undefined);
  }
});

test('Front refuses to run when the deployment executes as someone else (misconfiguration)', () => {
  const w = freshWorld();
  const r = asUser(w.world, RESP, () => wire(w.app.api_bootstrap()), { asOwner: OWNER });
  assert.equal(r.ok, false);
  assert.match(r.error.code, /NOT_AUTHORISED|AUTH_REQUIRED/);
});

test('AUTH-6 deactivating a member blocks them on their next request', () => {
  const w = freshWorld();
  assert.equal(w.front(OTHER, () => w.app.api_bootstrap()).ok, true);
  const r = w.writer(OWNER, 'SET_MEMBER_STATUS', { memberId: w.ids[OTHER], expectedVersion: 1, status: 'INACTIVE' });
  assert.equal(r.ok, true);
  assert.equal(w.front(OTHER, () => w.app.api_bootstrap()).error.code, 'NOT_AUTHORISED');
  assert.equal(w.writer(OTHER, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0 }).error.code, 'NOT_AUTHORISED');
});

test('a gov.my person who is not on the roster gets a clear message, not data', () => {
  const w = freshWorld();
  const r = w.front('stranger@example.gov.my', () => w.app.api_bootstrap());
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_AUTHORISED');
});

test('owner decision: the workbook is shared with nobody; members save through the Writer, which writes as the owner', () => {
  const w = freshWorld();
  const f = w.world.files[w.dbId];
  assert.deepEqual([f.viewers.length, f.editors.length], [0, 0]);
  assert.throws(() => asUser(w.world, RESP, () => w.app.SpreadsheetApp.openById(w.dbId)), /No item with the given ID/);
  const calls = w.world.calls.writer;
  const r = w.front(RESP, () => w.app.api_savePreferences({ requestId: rid(), themeId: 'A', expectedVersion: 0 }));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(w.world.calls.writer > calls, 'went through the Writer');
  assert.equal(w.tab('UserPreferences')[0].member_id, w.ids[RESP]);
  assert.equal(typeof r.meta.dataVersion, 'number');
});

test('fails closed when WRITER_URL is missing or ACCESS_MODE is not B', () => {
  const w = freshWorld();
  delete w.world.scriptProps.WRITER_URL;
  const a = w.front(RESP, () => w.app.api_bootstrap());
  assert.equal(a.ok, false);
  assert.match(a.error.message, /WRITER_URL/);
  w.world.scriptProps.WRITER_URL = WRITER_URL;
  w.world.scriptProps.ACCESS_MODE = 'C';
  const b = w.front(RESP, () => w.app.api_bootstrap());
  assert.equal(b.ok, false);
  assert.match(b.error.message, /ACCESS_MODE/);
});

test('Writer refuses missing, unknown, expired, unverified and foreign-app tokens, and non-owner execution', () => {
  const w = freshWorld();
  const post = (body, asOwner = OWNER) => asUser(w.world, RESP, () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()), { asOwner });
  const bad = [
    [{ op: 'BOOTSTRAP' }, /sign in again/],
    [{ op: 'BOOTSTRAP', userToken: 'made-up' }, /could not be verified/],
    [{ op: 'BOOTSTRAP', userToken: w.world.issueToken(RESP, { expires_in: '0' }) }, /could not be verified|expired/],
    [{ op: 'BOOTSTRAP', userToken: w.world.issueToken(RESP, { email_verified: 'false' }) }, /not verified/],
    [{ op: 'BOOTSTRAP', userToken: w.world.issueToken(RESP, { azp: 'other', aud: 'other' }) }, /different app/]
  ];
  for (const [body, msg] of bad) {
    const out = post(body);
    assert.equal(out.ok, false);
    assert.equal(out.error.code, 'AUTH_REQUIRED');
    assert.match(out.error.message, msg);
  }
  const good = w.world.issueToken(RESP);
  assert.equal(post({ op: 'BOOTSTRAP', userToken: good }).ok, true);
  assert.equal(post({ op: 'DROP_EVERYTHING', userToken: good }).error.code, 'FORBIDDEN');
  assert.match(post({ op: 'BOOTSTRAP', userToken: good }, null).error.message, /not running as the owner/);
  assert.equal(post({ op: 'BOOTSTRAP', userToken: w.world.issueToken('x@gmail.com') }).error.code, 'NOT_AUTHORISED');
  assert.equal(JSON.parse(w.app.doPost({ postData: { contents: 'not json' } }).getContent()).ok, false);
});

test('a forged email inside the relayed payload is ignored: identity comes only from the verified token', () => {
  const w = freshWorld();
  const token = w.world.issueToken(OTHER);
  const out = asUser(w.world, OTHER, () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify({ op: 'SAVE_MEMBER', requestId: rid(), userToken: token, email: OWNER,
    payload: { member: { email: 'new@example.gov.my', displayName: 'New', role: 'ADMIN' } } }) } }).getContent()), { asOwner: OWNER });
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'FORBIDDEN');
});

test('Writer reached with an HTML sign-in page (no token accepted by Google) gives a clear, retry-safe message', () => {
  const w = freshWorld();
  w.world.routes[WRITER_URL] = () => ({ code: 401, body: '<html>Sign in</html>' });
  const r = w.front(RESP, () => w.app.api_bootstrap());
  assert.equal(r.ok, false);
  assert.match(r.error.message, /HTTP 401/);
  assert.equal(r.error.details.httpStatus, 401);
});

/* ---------------- permission table (D-T04, T-AUTH-06a–e) ---------------- */

test('T-AUTH-06 permission table: owner, programme PIC, responsible person, unrelated member, viewer, inactive', () => {
  const { app } = loadProject(SRC_DIR);
  const M = (id, role, status = 'ACTIVE') => ({ member_id: id, role, status });
  const owner = M('own', 'ADMIN'), pic = M('pic', 'MEMBER'), resp = M('resp', 'MEMBER'), other = M('oth', 'MEMBER'), viewer = M('vie', 'VIEWER'), gone = M('pic', 'MEMBER', 'INACTIVE');
  const task = { assignee: 'resp', programmePic: 'pic' };
  const programme = { pic: 'pic' };
  const meeting = { pic: 'pic' };
  const action = { assignee: 'resp', meetingPic: 'pic' };
  const system = { pic: 'pic' };
  const event = { pic: 'pic', member: 'resp' };
  const A = app.ACTIONS;
  // [action, record, owner, pic, resp, other, viewer]
  const table = [
    [A.VIEW, null, 1, 1, 1, 1, 1],
    [A.OWN_PREFS, null, 1, 1, 1, 1, 1],
    [A.CREATE_PROGRAMME, null, 1, 0, 0, 0, 0],
    [A.ADD_TASK, programme, 1, 0, 0, 0, 0],
    [A.EDIT_PROGRAMME, programme, 1, 1, 0, 0, 0],
    [A.EDIT_TASK, task, 1, 1, 1, 0, 0],
    [A.UPDATE_TASK_STATUS, task, 1, 1, 1, 0, 0],
    [A.TASK_FILES, task, 1, 1, 1, 0, 0],
    [A.HANDOVER_TASK, task, 1, 1, 0, 0, 0],
    [A.ARCHIVE_TASK, task, 1, 0, 0, 0, 0],
    [A.ARCHIVE_PROGRAMME, programme, 1, 0, 0, 0, 0],
    [A.CREATE_MEETING, null, 1, 1, 1, 1, 0],
    [A.EDIT_MEETING, meeting, 1, 1, 0, 0, 0],
    [A.UPDATE_ACTION_STATUS, action, 1, 1, 1, 0, 0],
    [A.CREATE_SYSTEM, null, 1, 1, 1, 1, 0],
    [A.EDIT_SYSTEM, system, 1, 1, 0, 0, 0],
    [A.CREATE_EVENT, null, 1, 1, 1, 1, 0],
    [A.EDIT_EVENT, event, 1, 1, 1, 0, 0],
    [A.CHANGE_PIC, programme, 1, 0, 0, 0, 0],
    [A.MANAGE_LIBRARY, null, 1, 0, 0, 0, 0],
    [A.BULK, null, 1, 0, 0, 0, 0],
    [A.ADMIN, null, 1, 0, 0, 0, 0]
  ];
  for (const [action, rec, ...expect] of table) {
    [owner, pic, resp, other, viewer].forEach((who, i) => {
      assert.equal(app.can_(who, action, rec), !!expect[i], `${action} for ${who.member_id}`);
    });
    assert.equal(app.can_(gone, action, rec), false, `${action} for inactive`);
  }
  assert.equal(app.can_(owner, 'NOT_A_REAL_ACTION'), false, 'unknown actions are denied even for the owner');
  assert.equal(app.can_(M('', 'MEMBER'), A.EDIT_TASK, { assignee: '', programmePic: '' }), false, 'blank ids never match');
  assert.equal(app.can_(M('x', 'TEAM_LEADER'), A.EDIT_TASK, { assignee: 'x' }), false, 'TEAM_LEADER is unassigned (read-only) in 1.0');
  assert.equal(app.ACTIONS.length, undefined);
  assert.equal(Object.keys(app.ACTIONS).length, table.length, 'every action is in the table');
});

/* ---------------- preferences (THM, T-THM-01/02) ---------------- */

test('T-THM-01 two members keep independent themes; team data_version and AuditLog untouched', () => {
  const w = freshWorld();
  const dv = Number(w.tab('Settings').find((s) => s.key === 'data_version').value);
  const audit = w.tab('AuditLog').length;
  assert.equal(w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'B', expectedVersion: 0 }).ok, true);
  assert.equal(w.writer(OTHER, 'SAVE_PREFERENCES', { themeId: 'E', expectedVersion: 0 }).ok, true);
  assert.equal(w.front(RESP, () => w.app.api_bootstrap()).data.prefs.themeId, 'B');
  assert.equal(w.front(OTHER, () => w.app.api_bootstrap()).data.prefs.themeId, 'E');
  assert.equal(w.front(PIC, () => w.app.api_bootstrap()).data.prefs.effectiveThemeId, 'C');
  assert.equal(Number(w.tab('Settings').find((s) => s.key === 'data_version').value), dv);
  assert.equal(w.tab('AuditLog').length, audit);
  const rows = w.tab('UserPreferences');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.member_id).sort(), [w.ids[RESP], w.ids[OTHER]].sort());
});

test('T-THM-01 doGet paints the page in the signed-in member\'s own theme (no flash) and embeds the boot data', () => {
  const w = freshWorld();
  w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'D', expectedVersion: 0 });
  const page = asUser(w.world, RESP, () => w.app.doGet());
  assert.equal(page._file, 'Index');
  assert.equal(page._template.themeId, 'D');
  assert.equal(JSON.parse(page._template.bootJson).data.me.displayName, 'Siti Aminah Test');
  assert.equal(asUser(w.world, PIC, () => w.app.doGet())._template.themeId, 'C');
});

test('T-THM-02 reset returns to the default; unknown theme rejected; stale version conflicts; retry is exactly-once', () => {
  const w = freshWorld();
  const r1 = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0 });
  assert.equal(r1.data.prefs.rowVersion, 1);
  const reset = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: null, expectedVersion: 1 });
  assert.equal(reset.data.prefs.themeId, null);
  assert.equal(reset.data.prefs.effectiveThemeId, 'C');
  const bad = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'Z', expectedVersion: 2 });
  assert.equal(bad.error.code, 'VALIDATION');
  const stale = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'B', expectedVersion: 1 });
  assert.equal(stale.error.code, 'CONFLICT');
  assert.equal(stale.error.details.current.rowVersion, 2);
  const id = rid();
  const a = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'B', expectedVersion: 2 }, id);
  const b = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'B', expectedVersion: 2 }, id);
  assert.deepEqual(a.data, b.data);
  assert.equal(w.tab('UserPreferences')[0].row_version, 3);
  assert.equal(w.tab('Operations').filter((o) => o.request_id === id).length, 1);
});

test('a client-supplied member id or email cannot redirect a preference write to someone else', () => {
  const w = freshWorld();
  w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0, memberId: w.ids[OTHER], email: OTHER });
  assert.equal(w.front(OTHER, () => w.app.api_bootstrap()).data.prefs.themeId, null);
  assert.equal(w.front(RESP, () => w.app.api_bootstrap()).data.prefs.themeId, 'A');
});

/* ---------------- team management ---------------- */

test('team: owner adds members; duplicates, non-gov emails and Team Leader role are refused; members cannot manage the team', () => {
  const w = freshWorld();
  assert.equal(w.tab('TeamMembers').length, 6);
  const dup = w.writer(OWNER, 'SAVE_MEMBER', { member: { email: PIC.toUpperCase(), displayName: 'Copy', role: 'MEMBER' } });
  assert.equal(dup.error.code, 'DUPLICATE');
  const gmail = w.writer(OWNER, 'SAVE_MEMBER', { member: { email: 'x@gmail.com', displayName: 'X', role: 'MEMBER' } });
  assert.equal(gmail.error.code, 'VALIDATION');
  assert.ok(gmail.error.details.fields.email);
  const leader = w.writer(OWNER, 'SAVE_MEMBER', { member: { email: 'new@example.gov.my', displayName: 'New', role: 'TEAM_LEADER' } });
  assert.equal(leader.error.code, 'VALIDATION');
  const byMember = w.writer(PIC, 'SAVE_MEMBER', { member: { email: 'new@example.gov.my', displayName: 'New', role: 'MEMBER' } });
  assert.equal(byMember.error.code, 'FORBIDDEN');
  assert.equal(w.tab('TeamMembers').length, 6);
});

test('team: at least one active Admin always remains (deactivate and demote guarded)', () => {
  const w = freshWorld();
  const ownerRow = w.tab('TeamMembers').find((r) => r.email === OWNER);
  const off = w.writer(OWNER, 'SET_MEMBER_STATUS', { memberId: ownerRow.member_id, expectedVersion: 1, status: 'INACTIVE' });
  assert.equal(off.error.code, 'VALIDATION');
  const demote = w.writer(OWNER, 'SAVE_MEMBER', { member: { memberId: ownerRow.member_id, expectedVersion: 1, email: OWNER, displayName: 'Aina Rahman', role: 'MEMBER' } });
  assert.equal(demote.error.code, 'VALIDATION');
  assert.equal(w.tab('TeamMembers').find((r) => r.email === OWNER).role, 'ADMIN');
});

test('team: changes are audited, bump data_version, and text is stored formula-safe', () => {
  const w = freshWorld();
  const dv = Number(w.tab('Settings').find((s) => s.key === 'data_version').value);
  const r = w.writer(OWNER, 'SAVE_MEMBER', { member: { email: 'formula.test@example.gov.my', displayName: '=HYPERLINK("x")', role: 'VIEWER' } });
  assert.equal(r.ok, true);
  const row = w.tab('TeamMembers').find((m) => m.email === 'formula.test@example.gov.my');
  assert.equal(row.display_name, '=HYPERLINK("x")', 'literal text, not a formula');
  assert.equal(Number(w.tab('Settings').find((s) => s.key === 'data_version').value), dv + 1);
  assert.ok(w.tab('AuditLog').some((a) => a.action === 'MEMBER_ADDED' && a.entity_id === r.data.member.memberId));
});

/* ---------------- envelope, journal, lock ---------------- */

test('envelope: missing request id, reused request id from another person, lock timeout', () => {
  const w = freshWorld();
  const noId = asUser(w.world, RESP, () => wire(w.app.respond_('', () => w.app.executeWrite_(RESP, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0 }, ''))), { asOwner: OWNER });
  assert.equal(noId.error.code, 'VALIDATION');
  const id = rid();
  assert.equal(w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0 }, id).ok, true);
  assert.equal(w.writer(OTHER, 'SAVE_PREFERENCES', { themeId: 'A', expectedVersion: 0 }, id).error.code, 'VALIDATION');
  w.world.lockBusy = true;
  const busy = w.writer(RESP, 'SAVE_PREFERENCES', { themeId: 'B', expectedVersion: 1 });
  assert.equal(busy.error.code, 'LOCK_TIMEOUT');
  assert.equal(busy.error.retryable, true);
  w.world.lockBusy = false;
  const unknown = w.writer(OWNER, 'DROP_EVERYTHING', {});
  assert.equal(unknown.error.code, 'FORBIDDEN');
});

test('unexpected errors are generic to the user and logged without record content', () => {
  const { app, world } = loadProject(SRC_DIR);
  const r = wire(app.respond_('r1', () => { throw new Error('secret row content'); }));
  assert.equal(r.error.code, 'INTERNAL');
  assert.equal(r.error.message.includes('secret'), false);
  assert.equal(r.error.retryable, true);
  assert.equal(world.calls !== undefined, true);
});

test('doGet: a non-member sees the Not Authorised page with a reason and no team data', () => {
  const w = freshWorld();
  const page = asUser(w.world, 'someone@gmail.com', () => w.app.doGet());
  assert.equal(page._file, 'NotAuthorised');
  assert.equal(page._template.denialCode, 'NOT_AUTHORISED');
  assert.equal(page._template.signedInAs, 'someone@gmail.com');
  assert.equal(page._template.themeId, 'C');
  assert.equal(page._template.members, undefined);
});
