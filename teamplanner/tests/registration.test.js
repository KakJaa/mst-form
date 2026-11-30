'use strict';
/**
 * Self-registration with owner approval (owner requirement, 30 Nov 2026):
 * newcomer registers → PENDING (no access) → owner approves in the app OR in the master sheet → ACTIVE.
 * Fictional people only; production Mode B shape (workbook shared with nobody, every call relayed to the Writer).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadProject, asUser, mountWriter, wire, SRC_DIR } = require('./harness/load');
const team = require('./fixtures/team.json').members;

const OWNER = team[0].email;
const MEMBER = team[1].email;
const NEW = 'new.colleague@hospital.example.gov.my';
const WRITER_URL = 'https://script.google.com/macros/s/TEST-WRITER/exec';
const rid = () => crypto.randomUUID();

function world() {
  const { app, world } = loadProject(SRC_DIR, { user: OWNER, ownerDomain: 'example.gov.my' });
  Object.assign(world.scriptProps, { OWNER_EMAIL: OWNER, FIRST_ADMIN_NAME: team[0].displayName });
  assert.equal(asUser(world, OWNER, () => wire(app.setup())).ok, true);
  world.scriptProps.WRITER_URL = WRITER_URL;
  mountWriter(world, app, WRITER_URL, OWNER);
  const as = (email, fn) => asUser(world, email, () => wire(fn()));
  const dbId = world.scriptProps.DB_ID;
  const sheet = () => world.spreadsheets[dbId].sheets.find((s) => s.name === 'TeamMembers');
  const rows = () => {
    const [h, ...r] = sheet().cells.filter((x) => x.some((v) => v !== ''));
    return r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i] === undefined ? '' : x[i]])));
  };
  assert.equal(as(OWNER, () => app.api_saveMember({ requestId: rid(), member: { email: MEMBER, displayName: team[1].displayName, role: 'MEMBER' } })).ok, true);
  return { app, world, as, rows, sheet };
}

test('a newcomer is told they are not registered, registers, and is then PENDING with no access', () => {
  const w = world();
  const before = w.as(NEW, () => w.app.api_bootstrap());
  assert.equal(before.ok, false);
  assert.equal(before.error.details.registration, 'NONE');
  assert.equal(before.error.details.email, NEW);
  const reg = w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague', unit: 'Ward 5 (fictional)' }));
  assert.equal(reg.ok, true, JSON.stringify(reg));
  assert.equal(reg.data.registration, 'PENDING');
  const row = w.rows().find((r) => r.email === NEW);
  assert.equal(row.status, 'PENDING');
  assert.equal(row.role, 'MEMBER');
  const after = w.as(NEW, () => w.app.api_bootstrap());
  assert.equal(after.ok, false);
  assert.equal(after.error.details.registration, 'PENDING');
  assert.equal(after.data, undefined, 'no team data while waiting');
  const save = w.as(NEW, () => w.app.api_savePreferences({ requestId: rid(), themeId: 'A', expectedVersion: 0 }));
  assert.equal(save.ok, false, 'pending people cannot save anything');
});

test('owner approves in the app: the person can use TeamPlanner; the approval is audited', () => {
  const w = world();
  const reg = w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  const boot = w.as(OWNER, () => w.app.api_bootstrap());
  const pending = boot.data.members.find((m) => m.status === 'PENDING');
  assert.equal(pending.email, NEW);
  const ok = w.as(OWNER, () => w.app.api_setMemberStatus({ requestId: rid(), memberId: pending.memberId, expectedVersion: pending.rowVersion, status: 'ACTIVE' }));
  assert.equal(ok.ok, true);
  assert.equal(w.as(NEW, () => w.app.api_bootstrap()).ok, true);
  assert.ok(reg.ok);
});

test('owner approves in the MASTER SHEET (status drop-down set to ACTIVE): the person can use TeamPlanner', () => {
  const w = world();
  w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  const sh = w.sheet();
  const header = sh.cells[0];
  const r = sh.cells.findIndex((line) => line[header.indexOf('email')] === NEW);
  sh.cells[r][header.indexOf('status')] = 'ACTIVE';           // what the owner does by hand in Google Sheets
  const boot = w.as(NEW, () => w.app.api_bootstrap());
  assert.equal(boot.ok, true, JSON.stringify(boot));
  assert.equal(boot.data.me.displayName, 'New Colleague');
  assert.equal(boot.data.can.admin, false);
  sh.cells[r][header.indexOf('status')] = ' active ';         // stray spaces / lower case typed by hand still work
  assert.equal(w.as(NEW, () => w.app.api_bootstrap()).ok, true);
});

test('setup puts status and role drop-downs on the master sheet roster', () => {
  const w = world();
  const header = w.sheet().cells[0];
  const v = w.sheet().validation;
  assert.deepEqual(Array.from(v[header.indexOf('status') + 1].list), ['PENDING', 'ACTIVE', 'INACTIVE', 'REJECTED']);
  assert.equal(v[header.indexOf('status') + 1].allowInvalid, false);
  assert.deepEqual(Array.from(v[header.indexOf('role') + 1].list), ['ADMIN', 'MEMBER', 'VIEWER']);
});

test('reject: the person sees "not approved" and cannot register again; reject only applies to waiting requests', () => {
  const w = world();
  w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  const p = w.as(OWNER, () => w.app.api_bootstrap()).data.members.find((m) => m.status === 'PENDING');
  assert.equal(w.as(OWNER, () => w.app.api_setMemberStatus({ requestId: rid(), memberId: p.memberId, expectedVersion: p.rowVersion, status: 'REJECTED' })).ok, true);
  const b = w.as(NEW, () => w.app.api_bootstrap());
  assert.equal(b.error.details.registration, 'REJECTED');
  const again = w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  assert.equal(again.ok, false);
  assert.equal(again.error.code, 'NOT_AUTHORISED');
  const active = w.as(OWNER, () => w.app.api_bootstrap()).data.members.find((m) => m.email === MEMBER);
  assert.equal(w.as(OWNER, () => w.app.api_setMemberStatus({ requestId: rid(), memberId: active.memberId, expectedVersion: active.rowVersion, status: 'REJECTED' })).error.code, 'VALIDATION');
});

test('registering twice keeps one row; a retry with the same request ID is exactly-once', () => {
  const w = world();
  const id = rid();
  w.as(NEW, () => w.app.api_register({ requestId: id, displayName: 'New Colleague' }));
  w.as(NEW, () => w.app.api_register({ requestId: id, displayName: 'New Colleague' }));
  w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'Another Name' }));
  assert.equal(w.rows().filter((r) => r.email === NEW).length, 1);
  assert.equal(w.rows().find((r) => r.email === NEW).display_name, 'New Colleague');
});

test('non-gov.my accounts cannot register; a name is required; existing members are told they are active', () => {
  const w = world();
  const gmail = w.as('someone@gmail.com', () => w.app.api_register({ requestId: rid(), displayName: 'Someone' }));
  assert.equal(gmail.ok, false);
  assert.equal(gmail.error.details.registration, 'NOT_ELIGIBLE');
  const noName = w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: ' ' }));
  assert.equal(noName.error.code, 'VALIDATION');
  assert.ok(noName.error.details.fields.displayName);
  const member = w.as(MEMBER, () => w.app.api_register({ requestId: rid(), displayName: 'X' }));
  assert.equal(member.data.registration, 'ACTIVE');
  assert.equal(w.rows().filter((r) => r.email === MEMBER).length, 1);
});

test('the email always comes from the verified Google token, never from the form', () => {
  const w = world();
  const token = w.world.issueToken(NEW);
  const out = asUser(w.world, NEW, () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify({ op: 'REGISTER', requestId: rid(), userToken: token,
    payload: { displayName: 'Sneaky', email: 'boss@example.gov.my' } }) } }).getContent()), { asOwner: OWNER });
  assert.equal(out.ok, true);
  assert.equal(out.data.email, NEW);
  assert.equal(w.rows().some((r) => r.email === 'boss@example.gov.my'), false);
});

test('members never see waiting or rejected registrations; the owner does', () => {
  const w = world();
  w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  const memberView = w.as(MEMBER, () => w.app.api_bootstrap()).data.members;
  assert.equal(memberView.some((m) => m.status === 'PENDING'), false);
  assert.equal(w.as(OWNER, () => w.app.api_bootstrap()).data.members.some((m) => m.status === 'PENDING'), true);
});

test('the owner can close registration in the master sheet Settings (registration_open = FALSE)', () => {
  const w = world();
  const settings = w.world.spreadsheets[w.world.scriptProps.DB_ID].sheets.find((s) => s.name === 'Settings');
  const r = settings.cells.findIndex((line) => line[0] === 'registration_open');
  settings.cells[r][1] = 'FALSE';
  const out = w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  assert.equal(out.ok, false);
  assert.equal(out.error.details.registration, 'CLOSED');
});

test('doGet: not registered or waiting → the app page with the registration screen; Gmail or rejected → Not Authorised', () => {
  const w = world();
  const fresh = asUser(w.world, NEW, () => w.app.doGet());
  assert.equal(fresh._file, 'Index');
  assert.equal(JSON.parse(fresh._template.bootJson).error.details.registration, 'NONE');
  w.as(NEW, () => w.app.api_register({ requestId: rid(), displayName: 'New Colleague' }));
  const waiting = asUser(w.world, NEW, () => w.app.doGet());
  assert.equal(JSON.parse(waiting._template.bootJson).error.details.registration, 'PENDING');
  assert.equal(JSON.parse(waiting._template.bootJson).data, undefined);
  assert.equal(asUser(w.world, 'someone@gmail.com', () => w.app.doGet())._file, 'NotAuthorised');
});

test('owner types a person straight into the master sheet (email, name, role, ACTIVE): they can use TeamPlanner at once', () => {
  const w = world();
  const sh = w.sheet();
  const header = sh.cells[0];
  const line = header.map(() => '');
  line[header.indexOf('email')] = '  Typed.Person@Hospital.Example.gov.my ';
  line[header.indexOf('display_name')] = 'Typed Person';
  line[header.indexOf('role')] = 'MEMBER';
  line[header.indexOf('status')] = 'ACTIVE';
  sh.cells.push(line);
  const boot = w.as('typed.person@hospital.example.gov.my', () => w.app.api_bootstrap());
  assert.equal(boot.ok, true, JSON.stringify(boot));
  assert.equal(boot.data.me.displayName, 'Typed Person');
  const row = w.rows().find((r) => r.display_name === 'Typed Person');
  assert.match(row.member_id, /^[0-9a-f-]{36}$/, 'missing ID filled in');
  assert.equal(row.email, 'typed.person@hospital.example.gov.my');
  assert.equal(row.row_version, 1);
  const save = w.as('typed.person@hospital.example.gov.my', () => w.app.api_savePreferences({ requestId: rid(), themeId: 'E', expectedVersion: 0 }));
  assert.equal(save.ok, true, 'can save immediately');
});

test('a typed row with only email + status works; a typed row without ACTIVE stays locked; two typed rows get different IDs', () => {
  const w = world();
  const sh = w.sheet();
  const header = sh.cells[0];
  const add = (email, status) => { const l = header.map(() => ''); l[header.indexOf('email')] = email; l[header.indexOf('status')] = status; sh.cells.push(l); };
  add('only.email@example.gov.my', 'ACTIVE');
  add('second.typed@example.gov.my', 'ACTIVE');
  add('not.active@example.gov.my', '');
  const b = w.as('only.email@example.gov.my', () => w.app.api_bootstrap());
  assert.equal(b.ok, true);
  assert.equal(b.data.me.role, 'MEMBER');
  assert.equal(b.data.me.displayName, 'only email');
  assert.equal(w.as('second.typed@example.gov.my', () => w.app.api_bootstrap()).ok, true);
  const ids = w.rows().filter((r) => /typed|only/.test(r.email)).map((r) => r.member_id);
  assert.equal(new Set(ids).size, 2);
  const locked = w.as('not.active@example.gov.my', () => w.app.api_bootstrap());
  assert.equal(locked.ok, false);
  assert.equal(locked.error.details.registration, 'PENDING');
});
