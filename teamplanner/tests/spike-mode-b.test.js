'use strict';
/**
 * Spike S0-3 (Mode B relay) against the fakes. Requirement refs: D-T01, D-T03, T-AUTH-08, AUTH-2/3/5.
 * These tests prove the spike LOGIC; only the owner's real-account run proves Google's behaviour (TP_08 V1).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadProject, asUser, mountWriter, wire, SPIKE_DIR } = require('./harness/load');

const OWNER = 'owner@example.gov.my';
const M = 'tester.m@example.gov.my';
const H = 'tester.h@hospital.example.gov.my';
const WRITER_URL = 'https://script.google.com/macros/s/WRITER/exec';

function world0() {
  const { app, world } = loadProject(SPIKE_DIR, { user: OWNER, ownerDomain: 'example.gov.my' });
  const ss = asUser(world, OWNER, () => app.SpreadsheetApp.create('spike'));
  const id = ss.getId();
  ss.getSheets()[0].appendRow(['time', 'email', 'text', 'requestId']);
  world.share(id, M, 'viewer');
  world.share(id, H, 'viewer');
  Object.assign(world.scriptProps, {
    OWNER_EMAIL: OWNER, ALLOWED_DOMAINS: 'gov.my', TESTER_EMAILS: [OWNER, M, H].join(', '),
    TEST_SHEET_ID: id, WRITER_URL
  });
  mountWriter(world, app, WRITER_URL, OWNER);
  const rows = () => world.spreadsheets[id].sheets[0].cells.map((r) => r.slice());
  return { app, world, id, rows };
}
/** Front deployment = Execute as user accessing (effectiveUser null). */
const front = (w, who, fn) => asUser(w.world, who, () => wire(fn()));

test('whoami on the Front: each tester sees their own email, running as themselves', () => {
  const w = world0();
  for (const who of [M, H]) {
    const r = front(w, who, () => w.app.spike_whoami());
    assert.equal(r.ok, true);
    assert.equal(r.data.activeUser, who);
    assert.equal(r.data.runsAsVisitor, true);
    assert.equal(r.data.domainAllowed, true);
    assert.equal(r.data.onTesterList, true);
  }
});

test('Viewer can read on the Front but a direct write is refused (D-T03)', () => {
  const w = world0();
  const read = front(w, H, () => w.app.spike_readSheet());
  assert.equal(read.ok, true);
  assert.equal(read.data.rowCount, 1);
  const direct = front(w, H, () => w.app.spike_tryDirectWrite());
  assert.equal(direct.data.directWrite, 'REFUSED as expected');
  assert.equal(w.rows().length, 1);
});

test('relayed write: Writer verifies the hospital-domain token and appends AS THE OWNER', () => {
  const w = world0();
  const r = front(w, H, () => w.app.spike_writeViaWriter('=HYPERLINK("x") hello'));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.httpStatus, 200);
  assert.equal(r.data.writer.ok, true, JSON.stringify(r.data.writer));
  assert.equal(r.data.writer.data.verifiedEmail, H);
  assert.equal(r.data.writer.data.wroteAs, OWNER);
  // Google hides a cross-domain visitor's email from an owner-run deployment — that is why tokens are verified.
  assert.equal(r.data.writer.data.activeUserSeenByWriter, '');
  const last = w.rows()[1];
  assert.equal(last[1], H);
  assert.equal(last[2], '=HYPERLINK("x") hello', 'stored as literal text, not a formula');
  assert.equal(w.world.files[w.id].owner, OWNER);
});

test('Writer rejects a missing, unknown, expired, unverified or foreign-app token', () => {
  const w = world0();
  const post = (body, who) => asUser(w.world, who || H, () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()), { asOwner: OWNER });
  const cases = [
    [{ op: 'append', text: 'x' }, /Missing token/],
    [{ op: 'append', text: 'x', userToken: 'made-up' }, /rejected by Google/],
    [{ op: 'append', text: 'x', userToken: w.world.issueToken(H, { expires_in: '0' }) }, /rejected by Google|expired/],
    [{ op: 'append', text: 'x', userToken: w.world.issueToken(H, { email_verified: 'false' }) }, /not verified/],
    [{ op: 'append', text: 'x', userToken: w.world.issueToken(H, { azp: 'other-app', aud: 'other-app' }) }, /different app/],
    [{ op: 'append', text: 'x', userToken: w.world.issueToken(H, { email: '' }) }, /no email/]
  ];
  for (const [body, msg] of cases) {
    const out = post(body);
    assert.equal(out.ok, false, JSON.stringify(body));
    assert.equal(out.error.code, 'AUTH_REQUIRED');
    assert.match(out.error.message, msg);
  }
  assert.equal(w.rows().length, 1, 'nothing written');
});

test('Writer refuses non-gov.my, non-tester and unknown operations even with a valid token', () => {
  const w = world0();
  const post = (body) => asUser(w.world, 'x', () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()), { asOwner: OWNER });
  assert.equal(post({ op: 'append', userToken: w.world.issueToken('someone@gmail.com') }).error.code, 'NOT_AUTHORISED');
  assert.equal(post({ op: 'append', userToken: w.world.issueToken('evil@evilgov.my') }).error.code, 'NOT_AUTHORISED');
  assert.equal(post({ op: 'append', userToken: w.world.issueToken('other@hospital.example.gov.my') }).error.code, 'NOT_AUTHORISED');
  assert.equal(post({ op: 'delete', userToken: w.world.issueToken(H) }).error.code, 'FORBIDDEN');
  assert.equal(post('not json').ok, false);
  assert.equal(w.rows().length, 1);
});

test('Writer refuses to write when it is not running as OWNER_EMAIL (misconfigured deployment)', () => {
  const w = world0();
  const out = asUser(w.world, H, () => JSON.parse(w.app.doPost({ postData: { contents: JSON.stringify({ op: 'append', text: 'x', userToken: w.world.issueToken(H) }) } }).getContent()));
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'FORBIDDEN');
  assert.match(out.error.message, /not running as the owner/);
});

test('Front refuses callers not on TESTER_EMAILS and never forwards their token', () => {
  const w = world0();
  w.world.share(w.id, 'outsider@hospital.example.gov.my', 'viewer');
  const r = front(w, 'outsider@hospital.example.gov.my', () => w.app.spike_writeViaWriter('x'));
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_AUTHORISED');
  assert.equal(w.world.calls.writer, 0);
});

test('S0-4 Drive check uses the Drive advanced service and only runs as the owner', () => {
  const w = world0();
  const res = asUser(w.world, OWNER, () => wire(w.app.spike_driveCheck()));
  assert.equal(res.readBack, true);
  assert.ok(w.world.files[res.folderId] && w.world.files[res.fileId]);
  assert.throws(() => asUser(w.world, H, () => w.app.spike_driveCheck()), /OWNER_EMAIL/);
});

test('error messages never echo tokens', () => {
  const w = world0();
  assert.equal(w.app.redact_(new Error('bad ' + 'ya' + '29.A0abcdefghijklmnopqrstuvwxyz0123456789 token')).includes('ya29.A0'), false);
});
