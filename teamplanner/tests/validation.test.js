'use strict';
/** Pure validation helpers (src/Validation.gs). Requirement refs: AUTH-3, C13, SYS-1, REC formula guard. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadProject, SRC_DIR } = require('./harness/load');

const { app } = loadProject(SRC_DIR);
const GOV = ['gov.my'];

test('T-AUTH-02 gov.my domain rule: exact, subdomain, case/space normalised', () => {
  for (const ok of ['a@moh.gov.my', 'a@hkl.gov.my', 'A.B@Sub.Hospital.GOV.MY', '  x@jknj.moh.gov.my  ', 'x@gov.my']) {
    assert.equal(app.emailDomainAllowed_(ok, GOV), true, ok);
  }
});

test('T-AUTH-02 suffix tricks and non-government accounts are refused', () => {
  for (const bad of ['a@evilgov.my', 'a@gov.my.evil.com', 'a@gmail.com', 'a@moh.gov.my.example.test', 'a@gov.myy',
    'gov.my', '@gov.my', 'a@', '', null, undefined, 'a b@moh.gov.my', 'a@moh..gov.my', 'a@-moh.gov.my']) {
    assert.equal(app.emailDomainAllowed_(bad, GOV), false, String(bad));
  }
});

test('narrower allowed list admits only that domain and its subdomains', () => {
  const only = ['moh.gov.my'];
  assert.equal(app.emailDomainAllowed_('a@moh.gov.my', only), true);
  assert.equal(app.emailDomainAllowed_('a@jkn.moh.gov.my', only), true);
  assert.equal(app.emailDomainAllowed_('a@hkl.gov.my', only), false);
  assert.equal(app.emailDomainAllowed_('a@notmoh.gov.my', only), false);
});

test('allowed list must itself be under gov.my, empty list fails closed', () => {
  assert.equal(app.emailDomainAllowed_('a@example.test', ['example.test']), false);
  assert.equal(app.emailDomainAllowed_('a@moh.gov.my', []), false);
  assert.equal(app.emailDomainAllowed_('a@moh.gov.my', app.parseDomainList_('')), false);
  assert.deepEqual(Array.from(app.parseDomainList_(' gov.my, @moh.gov.my ;junk; ')), ['gov.my', 'moh.gov.my']);
});

test('T-SYS-01 safe URLs: http/https only, no credentials, no secret-like query keys', () => {
  for (const ok of ['https://example.org', 'http://intranet.example.test/path?x=1', 'https://a.example.org/#frag']) assert.equal(app.isSafeHttpUrl_(ok), true, ok);
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://x.example', 'file:///etc/passwd', 'vbscript:x',
    'https://user:pass@example.org', 'https://example.org/?password=1', 'https://example.org/?a=1&token=abc', 'https://', 'example.org', ' https://exa mple.org']) {
    assert.equal(app.isSafeHttpUrl_(bad), false, bad);
  }
});

test('T-SEC-04 formula-injection guard and text cleaning', () => {
  assert.equal(app.sheetSafe_('=HYPERLINK("x")'), "'=HYPERLINK(\"x\")");
  for (const p of ['+1', '-1', '@x', '\tx', '\rx']) assert.ok(app.sheetSafe_(p).startsWith("'"), JSON.stringify(p));
  assert.equal(app.sheetSafe_('normal'), 'normal');
  assert.equal(app.sheetSafe_(5), 5);
  assert.equal(app.cleanText_('  a\u0000b\u0007c\n d  ', 0), 'abc\n d');
  assert.equal(app.cleanText_('abcdef', 3), 'abc');
});

test('config: seven primary modules in the confirmed order, five themes, default C', () => {
  assert.deepEqual(Array.from(app.MODULES, (m) => m.label), ['Quality Activities', 'Census & Returns', 'Quality Indicators', 'Meetings', 'Systems', 'Dashboard', 'Calendar']);
  assert.deepEqual(Array.from(app.MODULES.filter((m) => m.programmes), (m) => m.code), ['QA', 'CR', 'QI']);
  assert.deepEqual(Array.from(app.THEMES, (t) => t.id), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(app.DEFAULT_THEME, 'C');
  assert.equal(app.APP.ACCESS_MODE, 'B');
  assert.deepEqual(Array.from(app.TASK_STATUSES), ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD', 'CANCELLED']);
  assert.deepEqual(Array.from(app.DEFAULT_CATEGORIES.TASK), ['Letter', 'Name List', 'Meeting', 'Workshop', 'Data']);
  assert.deepEqual(Array.from(app.DEFAULT_CATEGORIES.MEETING), ['Technical', 'Bureau', 'BSKB', 'Others']);
});
