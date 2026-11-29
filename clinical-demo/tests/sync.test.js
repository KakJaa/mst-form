'use strict';
/** Reconciliation tests against the bundled synthetic fixture (snapshot A then B). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { provisioned, wire } = require('./harness/load');

function episodes(env) {
  return wire(env.app.readTab_(env.app.requireWorkbook_(), 'Episodes'));
}
const byKey = (rows, key) => rows.filter((e) => e.source_case_key === key);
function toSnapshotB(env) {
  const r = env.app.setDemoSnapshot(1, 'req-snap-b-1');
  assert.ok(r.ok, JSON.stringify(r.error));
  return r.data;
}

test('duplicate identical source rows -> exactly one episode; blank key rejected (row number never used)', () => {
  const env = provisioned();
  const eps = episodes(env);
  assert.equal(byKey(eps, 'SYN-0004').length, 1);
  assert.equal(byKey(eps, 'SYN-0004')[0].reconciliation_state, 'ok');
  assert.equal(eps.length, 19, '22 rows - 1 identical duplicate - 1 conflicting duplicate - 1 blank key');
  const log = wire(env.app.readTab_(env.app.requireWorkbook_(), 'SyncLog'));
  assert.equal(log[0].count_rejected, 1);
  assert.equal(log[0].count_rows, 21);
});

test('conflicting duplicate rows -> one episode in the review queue (values not silently chosen as truth)', () => {
  const env = provisioned();
  const e = byKey(episodes(env), 'SYN-0005');
  assert.equal(e.length, 1);
  assert.equal(e[0].reconciliation_state, 'conflict');
  assert.match(e[0].review_flags, /duplicate_conflict/);
  const q = env.app.getQueue({}).data;
  assert.ok(q.views.missing_data.some((v) => v.source_case_key === 'SYN-0005'));
});

test('repeated sync of the same snapshot is idempotent (no duplicates, no version bumps)', () => {
  const env = provisioned();
  const before = episodes(env);
  const r = env.app.refreshSource('req-sync-2');
  assert.ok(r.ok);
  assert.equal(r.data.counts.new, 0);
  assert.equal(r.data.counts.updated, 0);
  const after = episodes(env);
  assert.equal(after.length, before.length);
  assert.deepEqual(after.map((e) => e.version), before.map((e) => e.version));
  assert.deepEqual(after.map((e) => e.episode_id), before.map((e) => e.episode_id));
});

test('missing source row -> reconciliation queue, NOT discharge or deletion', () => {
  const env = provisioned();
  const id = byKey(episodes(env), 'SYN-0008')[0].episode_id;
  const res = toSnapshotB(env);
  assert.equal(res.counts.missing, 1);
  const e = byKey(episodes(env), 'SYN-0008');
  assert.equal(e.length, 1);
  assert.equal(e[0].episode_id, id);
  assert.equal(e[0].reconciliation_state, 'missing_from_source');
  assert.equal(e[0].source_status, 'active', 'never auto-discharged');
  assert.equal(e[0].actual_discharge_at, '', 'no invented discharge time');
  const q = env.app.getQueue({}).data;
  const item = q.views.missing_data.find((v) => v.source_case_key === 'SYN-0008');
  assert.ok(item && item.reasons.includes('missing_from_source'));
  assert.ok(!q.views.completed.some((v) => v.source_case_key === 'SYN-0008'));
});

test('reappearing row clears the missing state with a recorded change', () => {
  const env = provisioned();
  toSnapshotB(env);
  const r = env.app.setDemoSnapshot(0, 'req-snap-a-2');
  assert.ok(r.ok);
  assert.equal(r.data.counts.reappeared, 1);
  assert.equal(byKey(episodes(env), 'SYN-0008')[0].reconciliation_state, 'ok');
});

test('readmission -> NEW episode (new key linked by synthetic person ref; re-used key after discharge)', () => {
  const env = provisioned();
  const old9 = byKey(episodes(env), 'SYN-0009')[0];
  const old10 = byKey(episodes(env), 'SYN-0010')[0];
  const res = toSnapshotB(env);
  assert.equal(res.counts.readmissions, 2);
  const eps = episodes(env);
  const e21 = byKey(eps, 'SYN-0021');
  assert.equal(e21.length, 1);
  assert.equal(e21[0].readmission_of, old9.episode_id);
  const e10 = byKey(eps, 'SYN-0010');
  assert.equal(e10.length, 2, 'same key re-used after discharge => separate episode');
  assert.equal(e10[0].episode_id, old10.episode_id);
  assert.equal(e10[0].source_status, 'discharged', 'old episode untouched');
  assert.equal(e10[1].readmission_of, old10.episode_id);
  assert.equal(e10[1].source_status, 'active');
  assert.notEqual(e10[1].episode_id, old10.episode_id);
  // No carry-forward: the new episode has no follow-up history.
  const detail = env.app.getEpisode(e10[1].episode_id).data;
  assert.equal(detail.tasks.length, 0);
  assert.equal(detail.events.length, 0);
});

test('transfer, discharge, reordered rows and first-assessment correction are detected by key', () => {
  const env = provisioned();
  const before = episodes(env);
  const res = toSnapshotB(env);
  const change = (k) => (res.changes.find((c) => c.source_case_key === k) || { types: [] }).types;
  assert.ok(change('SYN-0006').includes('transfer'));
  assert.ok(change('SYN-0007').includes('discharge_confirmed'));
  assert.ok(change('SYN-0014').includes('first_assessment_corrected'));
  const eps = episodes(env);
  assert.equal(byKey(eps, 'SYN-0006')[0].ward, 'Ward S3');
  assert.equal(byKey(eps, 'SYN-0006')[0].episode_id, byKey(before, 'SYN-0006')[0].episode_id, 'reordering does not change identity');
  assert.match(byKey(eps, 'SYN-0014')[0].review_flags, /source_correction/);
  assert.equal(byKey(eps, 'SYN-0007')[0].source_status, 'discharged');
  // Unchanged rows in a reordered sheet are not re-versioned.
  assert.equal(byKey(eps, 'SYN-0001')[0].version, byKey(before, 'SYN-0001')[0].version);
});

test('preview computes the plan without writing anything', () => {
  const env = provisioned();
  const ss = env.app.requireWorkbook_();
  env.app.writeSettings_(ss, { demo_snapshot: '1' }, 'admin@demo.example');
  const before = episodes(env);
  const p = env.app.previewSync();
  assert.ok(p.ok);
  assert.equal(p.data.counts.missing, 1);
  assert.deepEqual(episodes(env), before);
});

test('invalid mapping fails the sync, is logged, and the UI is told (never "no outstanding cases")', () => {
  const env = provisioned();
  const bad = env.app.defaultSyntheticMapping_();
  bad.fields.first_assessment_at = 'Header That Does Not Exist';
  const s = env.app.saveMapping(bad, 'req-map-bad-1');
  assert.equal(s.ok, false);
  assert.equal(s.error.code, 'MAPPING_INVALID');
  // Force an invalid active mapping to simulate a source header change.
  const ss = env.app.requireWorkbook_();
  env.app.saveMappingVersion_(ss, bad, 'admin@demo.example');
  const r = env.app.refreshSource('req-sync-bad-1');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'MAPPING_INVALID');
  const q = env.app.getQueue({}).data;
  assert.equal(q.sync.failed, true);
  assert.ok(q.total_episodes > 0, 'previous episodes still shown');
});

test('mapping validation reports missing required fields, unknown headers and double-mapped headers', () => {
  const env = provisioned();
  const headers = env.app.syntheticFixture_().headers;
  assert.equal(env.app.validateMapping_(env.app.defaultSyntheticMapping_(), headers).ok, true);
  const m = env.app.defaultSyntheticMapping_();
  delete m.fields.source_case_key;
  m.fields.ward = 'Risk';
  m.fields.patient_name = 'Ward';
  const v = env.app.validateMapping_(m, headers);
  assert.equal(v.ok, false);
  const text = v.errors.join(' | ');
  assert.match(text, /source_case_key is not mapped/);
  assert.match(text, /mapped to both/);
  assert.match(text, /Unknown canonical field/);
});

test('saved mappings are versioned (append-only, one active)', () => {
  const env = provisioned();
  const r = env.app.saveMapping(env.app.defaultSyntheticMapping_(), 'req-map-ok-1');
  assert.ok(r.ok, JSON.stringify(r.error));
  assert.equal(r.data.mapping_version, 'map-2');
  const rows = wire(env.app.readTab_(env.app.requireWorkbook_(), 'SourceMapping'));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((x) => x.active), ['false', 'true']);
});
