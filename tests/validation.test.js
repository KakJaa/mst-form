'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness/load');

const { app } = loadApp();

function throwsCode(fn, code) {
  assert.throws(fn, (e) => e && e.code === code, 'expected error code ' + code);
}

test('ISO date validation is strict calendar validation', () => {
  assert.equal(app.isIsoDate_('2027-01-04'), true);
  assert.equal(app.isIsoDate_('2027-02-28'), true);
  assert.equal(app.isIsoDate_('2027-02-29'), false, '2027 is not a leap year');
  assert.equal(app.isIsoDate_('2028-02-29'), true, '2028 is a leap year');
  assert.equal(app.isIsoDate_('2100-02-29'), false, '2100 is not a leap year');
  assert.equal(app.isIsoDate_('2027-13-01'), false);
  assert.equal(app.isIsoDate_('2027-1-4'), false);
  assert.equal(app.isIsoDate_(''), false);
  assert.equal(app.isIsoDate_(null), false);
});

test('ISO time validation', () => {
  assert.equal(app.isIsoTime_('09:00'), true);
  assert.equal(app.isIsoTime_('23:59'), true);
  assert.equal(app.isIsoTime_('24:00'), false);
  assert.equal(app.isIsoTime_('9:00'), false);
});

test('addDaysIso_ uses calendar arithmetic across month/year/leap boundaries', () => {
  assert.equal(app.addDaysIso_('2027-01-31', 1), '2027-02-01');
  assert.equal(app.addDaysIso_('2027-12-31', 1), '2028-01-01');
  assert.equal(app.addDaysIso_('2028-02-28', 1), '2028-02-29');
  assert.equal(app.addDaysIso_('2027-02-28', 1), '2027-03-01');
  assert.equal(app.addDaysIso_('2027-03-01', -1), '2027-02-28');
  assert.equal(app.addDaysIso_('2026-11-29', 7), '2026-12-06');
});

test('whitelist_ rejects unexpected keys such as smuggled storage IDs', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(app.whitelist_({ a: 1 }, ['a', 'b']))), { a: 1 });
  throwsCode(() => app.whitelist_({ a: 1, spreadsheetId: 'x' }, ['a']), 'VALIDATION');
  throwsCode(() => app.whitelist_([1, 2], ['a']), 'VALIDATION');
  throwsCode(() => app.whitelist_('str', ['a']), 'VALIDATION');
});

test('cleanText_ trims, collapses whitespace, strips control chars and enforces limits', () => {
  assert.equal(app.cleanText_('  Hello   World \u0007 '), 'Hello World');
  throwsCode(() => app.cleanText_('', { required: true }), 'VALIDATION');
  throwsCode(() => app.cleanText_('x'.repeat(41), { max: 40 }), 'VALIDATION');
  throwsCode(() => app.cleanText_(42), 'VALIDATION');
  assert.equal(app.cleanText_('a\r\nb', { multiline: true }), 'a\nb');
});

test('intInRange_ accepts integers and numeric strings only', () => {
  assert.equal(app.intInRange_(2027, 2020, 2100), 2027);
  assert.equal(app.intInRange_('2028', 2020, 2100), 2028);
  throwsCode(() => app.intInRange_(2027.5, 2020, 2100), 'VALIDATION');
  throwsCode(() => app.intInRange_('20x7', 2020, 2100), 'VALIDATION');
  throwsCode(() => app.intInRange_(1999, 2020, 2100), 'VALIDATION');
  throwsCode(() => app.intInRange_(NaN, 2020, 2100), 'VALIDATION');
});

test('tag normalization: Meeting / meeting / #MEETING / full-width all map to one key', () => {
  const keys = ['Meeting', 'meeting', '#MEETING', '  #Meeting  ', 'Ｍｅｅｔｉｎｇ'].map(app.normalizeTagName_);
  assert.deepEqual([...new Set(keys)], ['meeting']);
  assert.equal(app.normalizeTagName_('Official   Travel'), 'official travel');
  assert.equal(app.normalizeTagName_('##double'), '#double', 'only ONE leading hash is removed');
  assert.notEqual(app.normalizeTagName_('Meetings'), app.normalizeTagName_('Meeting'), 'plural is a distinct label (suggest, never silently merge)');
});

test('displayTagName_ preserves user spelling but validates length', () => {
  assert.equal(app.displayTagName_('  #Official   Travel '), 'Official Travel');
  throwsCode(() => app.displayTagName_('#'), 'VALIDATION');
  throwsCode(() => app.displayTagName_('x'.repeat(61)), 'VALIDATION');
});

test('toSheetValue_ neutralizes formula injection; fromSheetValue_ round-trips', () => {
  for (const s of ['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\tTAB', '\rCR']) {
    const v = app.toSheetValue_(s);
    assert.equal(v.charAt(0), "'", 'escaped: ' + JSON.stringify(s));
    assert.equal(app.fromSheetValue_(v), s);
  }
  assert.equal(app.toSheetValue_('Normal text'), 'Normal text');
  assert.equal(app.toSheetValue_(5), 5);
  assert.equal(app.toSheetValue_(true), true);
  assert.equal(app.toSheetValue_(null), '');
});

test('csvField_ escapes quotes, commas, newlines and formula prefixes', () => {
  assert.equal(app.csvField_('a,b'), '"a,b"');
  assert.equal(app.csvField_('say "hi"'), '"say ""hi"""');
  assert.equal(app.csvField_('=1+1'), "'=1+1");
  assert.equal(app.csvField_('line1\nline2'), '"line1\nline2"');
  assert.equal(app.csvField_(null), '');
});

test('allowlist parsing normalizes, dedupes and drops invalid entries', () => {
  const list = app.parseAllowlist_(' Alice@Example.com,bob@example.com;\nALICE@example.com  not-an-email ');
  assert.deepEqual(JSON.parse(JSON.stringify(list)), ['alice@example.com', 'bob@example.com']);
  assert.deepEqual(JSON.parse(JSON.stringify(app.parseAllowlist_(''))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(app.parseAllowlist_(null))), []);
});

test('request IDs must be well-formed', () => {
  assert.equal(app.validRequestId_('3f1c2a9e-1b2c-4d5e-8f90-abcdef123456'), '3f1c2a9e-1b2c-4d5e-8f90-abcdef123456');
  throwsCode(() => app.validRequestId_('short'), 'VALIDATION');
  throwsCode(() => app.validRequestId_('<script>alert(1)</script>'), 'VALIDATION');
  throwsCode(() => app.validRequestId_(undefined), 'VALIDATION');
});

test('initials come from display name only', () => {
  assert.equal(app.initialsFor_('Siti Nur Aisyah'), 'SA');
  assert.equal(app.initialsFor_('aisyah'), 'A');
  assert.equal(app.initialsFor_(''), '?');
});
