'use strict';
/** The fixture is synthetic, contains no real-looking identifiers and covers the required scenarios. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadClinical, wire, CLINICAL_DIR } = require('./harness/load');

const raw = fs.readFileSync(path.join(CLINICAL_DIR, 'fixtures', 'synthetic_cases.json'), 'utf8');
const fx = JSON.parse(raw);
const rows = fx.snapshots.flatMap((s) => s.rows);

test('fixture is marked synthetic and the embedded .gs copy is identical', () => {
  assert.equal(fx.synthetic, true);
  assert.match(fx.notice, /SYNTHETIC/);
  const { app } = loadClinical();
  assert.deepEqual(wire(app.syntheticFixture_()), fx, 'run: node clinical-demo/tools/build-fixture.js');
});

test('no real-looking identifiers: pseudonymous codes only, no IC/MRN-shaped numbers, no names', () => {
  const allowed = {
    'Case Code': /^(SYN-\d{4})?$/, 'Synthetic Person Ref': /^SYN-P-\d{2}$/, Ward: /^Ward S\d$/, Risk: /^(High|Unclear)$/,
    Status: /^(Inpatient|Discharged|Pending review)$/, Clinician: /^Clinician [A-Z]$/
  };
  const ts = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00|not recorded)?$/;
  for (const r of rows) {
    for (const [k, v] of Object.entries(r)) {
      if (k === '_case') continue;
      assert.ok(fx.headers.includes(k), 'unexpected column ' + k);
      if (allowed[k]) assert.match(v, allowed[k], k);
      else assert.match(v, ts, k);
    }
  }
  const noTimestamps = raw.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00/g, '').replace(/\d{4}-\d{2}-\d{2}/g, '');
  assert.ok(!/\d{6}-?\d{2}-?\d{4}/.test(noTimestamps), 'no MyKad/IC-shaped numbers');
  assert.ok(!/\d{5,}/.test(noTimestamps), 'no long digit runs (MRN-shaped)');
  assert.ok(!/\b(MRN|IC|NRIC|MyKad|passport|name|diagnos)/i.test(Object.keys(rows[0]).join(' ')), 'no identifying columns');
  assert.ok(!/@(?!demo\.example)/.test(raw), 'no email addresses');
});

test('fixture covers the required scenarios', () => {
  const a = fx.snapshots[0].rows;
  const b = fx.snapshots[1].rows;
  const keys = (rs) => rs.map((r) => r['Case Code']);
  assert.ok(a.length >= 20, '~20 cases');
  assert.ok(keys(a).some((k, i) => k && keys(a).indexOf(k) !== i), 'duplicate keys');
  assert.ok(a.some((r) => r['First Assessment'] === ''), 'missing first assessment');
  assert.ok(keys(a).includes('SYN-0006') && a.find((r) => r['Case Code'] === 'SYN-0006').Ward !== b.find((r) => r['Case Code'] === 'SYN-0006').Ward, 'changed ward');
  assert.ok(b.some((r) => r.Status === 'Discharged' && a.find((x) => x['Case Code'] === r['Case Code']).Status === 'Inpatient'), 'discharged');
  assert.ok(keys(a).some((k) => k && !keys(b).includes(k)), 'missing from source');
  assert.ok(keys(b).some((k) => !keys(a).includes(k)), 'readmission under new key');
  assert.ok(fx.demo_followups.length >= 5);
  // exact 24h boundary pair exists (same first assessment time)
  assert.equal(a[0]['First Assessment'], a[1]['First Assessment']);
});
