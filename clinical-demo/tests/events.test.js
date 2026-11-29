'use strict';
/** Follow-up recording, manual due times and append-only corrections through the public endpoints. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { provisioned, wire, kl } = require('./harness/load');

const iso = (local) => new Date(kl(local)).toISOString();
function ep(env, key) {
  return wire(env.app.readTab_(env.app.requireWorkbook_(), 'Episodes')).filter((e) => e.source_case_key === key).pop();
}
const events = (env) => wire(env.app.readTab_(env.app.requireWorkbook_(), 'FollowUpEvents'));
const tasks = (env) => wire(env.app.readTab_(env.app.requireWorkbook_(), 'FollowUpTasks'));
function setDue(env, key, dueAt, rid, extra) {
  return env.app.setNextDue(ep(env, key).episode_id, Object.assign({ dueAt, reason: 'Clinician review', confirmed: true }, extra || {}), rid);
}
function queueItem(env, key) {
  const q = env.app.getQueue({}).data;
  for (const name of Object.keys(q.views)) { const f = q.views[name].find((v) => v.source_case_key === key); if (f) return f; }
  return null;
}

test('next due must be explicitly confirmed and have a reason; it is stored as entered', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  const id = ep(env, 'SYN-0001').episode_id;
  const noConfirm = env.app.setNextDue(id, { dueAt: '2026-11-29T15:00', reason: 'x' }, 'req-due-0001');
  assert.equal(noConfirm.ok, false);
  assert.match(noConfirm.error.message, /confirm/i);
  const noReason = env.app.setNextDue(id, { dueAt: '2026-11-29T15:00', reason: '', confirmed: true }, 'req-due-0002');
  assert.equal(noReason.ok, false);
  const ok = setDue(env, 'SYN-0001', '2026-11-29T15:00', 'req-due-0003');
  assert.ok(ok.ok, JSON.stringify(ok.error));
  const t = tasks(env)[0];
  assert.equal(t.current_due_at, iso('2026-11-29T15:00'));
  assert.equal(t.original_due_at, iso('2026-11-29T15:00'));
  assert.equal(t.eligible_from_at, iso('2026-11-28T09:00'), 'audit eligibility recorded separately');
  assert.notEqual(t.current_due_at, t.eligible_from_at, 'eligibility is never used as the due time');
  assert.equal(queueItem(env, 'SYN-0001').operational, 'due_today');
});

test('rescheduling preserves the original due time and is audited', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  setDue(env, 'SYN-0001', '2026-11-29T15:00', 'req-due-0101');
  const t = tasks(env)[0];
  const r = setDue(env, 'SYN-0001', '2026-11-30T11:00', 'req-due-0102', { followupId: t.followup_id, expectedVersion: 1, reason: 'Patient off ward (synthetic)' });
  assert.ok(r.ok, JSON.stringify(r.error));
  const t2 = tasks(env)[0];
  assert.equal(t2.original_due_at, iso('2026-11-29T15:00'));
  assert.equal(t2.current_due_at, iso('2026-11-30T11:00'));
  const stale = setDue(env, 'SYN-0001', '2026-11-30T12:00', 'req-due-0103', { followupId: t.followup_id, expectedVersion: 1 });
  assert.equal(stale.ok, false);
  assert.equal(stale.error.code, 'CONFLICT');
  const audit = wire(env.app.readTab_(env.app.requireWorkbook_(), 'AuditLog')).filter((a) => a.action === 'due_changed');
  assert.equal(audit.length, 1);
});

test('attempted / deferred keep the case outstanding; original deadline preserved', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  setDue(env, 'SYN-0002', '2026-11-29T09:00', 'req-due-0201');
  const id = ep(env, 'SYN-0002').episode_id;
  const a = env.app.recordFollowUp({ episodeId: id, outcome: 'attempted_not_seen', performedAt: '2026-11-29T09:05' }, 'req-ev-0201');
  assert.ok(a.ok, JSON.stringify(a.error));
  assert.equal(a.data.taskStatus, 'attempted');
  let item = queueItem(env, 'SYN-0002');
  assert.equal(item.operational, 'overdue', 'attempted does not close the overdue follow-up');
  assert.equal(item.open_tasks.length, 1);
  const noReason = env.app.recordFollowUp({ episodeId: id, outcome: 'deferred' }, 'req-ev-0202');
  assert.equal(noReason.ok, false, 'deferred requires a reason');
  const d = env.app.recordFollowUp({ episodeId: id, outcome: 'deferred', reason: 'Synthetic: procedure in progress' }, 'req-ev-0203');
  assert.ok(d.ok);
  item = queueItem(env, 'SYN-0002');
  assert.equal(item.open_tasks[0].status, 'deferred');
  assert.equal(item.open_tasks[0].original_due_at, iso('2026-11-29T09:00'));
  assert.ok(!env.app.getQueue({}).data.views.completed.some((v) => v.source_case_key === 'SYN-0002'));
});

test('performed closes only that occurrence; next due creates a new occurrence; event time != entry time', () => {
  const env = provisioned();
  env.as('clin.b@demo.example');
  setDue(env, 'SYN-0001', '2026-11-29T09:00', 'req-due-0301');
  setDue(env, 'SYN-0001', '2026-11-30T09:00', 'req-due-0302');
  const id = ep(env, 'SYN-0001').episode_id;
  const r = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-28T09:00',
    nextDueAt: '2026-12-01T09:00', nextDueReason: 'Clinician plan', nextDueConfirmed: true }, 'req-ev-0301');
  assert.ok(r.ok, JSON.stringify(r.error));
  const e = events(env)[0];
  assert.equal(e.performed_at, iso('2026-11-28T09:00'));
  assert.equal(e.entered_at, iso('2026-11-29T10:00'));
  assert.equal(e.entered_by, 'clin.b@demo.example');
  const item = queueItem(env, 'SYN-0001');
  assert.equal(item.open_tasks.length, 2, 'completing one occurrence does not complete the episode');
  assert.equal(item.audit.state, 'met', 'exactly first assessment + 24h qualifies');
});

test('23h59m via the endpoint does not qualify', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  const id = ep(env, 'SYN-0002').episode_id;
  const r = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-28T08:59' }, 'req-ev-0401');
  assert.ok(r.ok, JSON.stringify(r.error));
  assert.equal(queueItem(env, 'SYN-0002').audit.state, 'pending');
});

test('future actual time and identifier-shaped references are refused', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  const id = ep(env, 'SYN-0001').episode_id;
  const f = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-29T11:00' }, 'req-ev-0501');
  assert.equal(f.ok, false);
  const ic = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-29T09:00', recordReference: '900101-14-5678' }, 'req-ev-0502');
  assert.equal(ic.ok, false);
  const smuggle = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-29T09:00', patientName: 'x' }, 'req-ev-0503');
  assert.equal(smuggle.ok, false);
});

test('duplicate submission with the same request ID is replayed, not written twice', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  const id = ep(env, 'SYN-0001').episode_id;
  const input = { episodeId: id, outcome: 'performed', performedAt: '2026-11-29T09:00' };
  const a = env.app.recordFollowUp(input, 'req-ev-0601');
  const b = env.app.recordFollowUp(input, 'req-ev-0601');
  assert.ok(a.ok && b.ok);
  assert.equal(a.data.eventId, b.data.eventId);
  assert.equal(events(env).length, 1);
  const reuse = env.app.recordFollowUp(Object.assign({}, input, { outcome: 'deferred', reason: 'x' }), 'req-ev-0601');
  assert.equal(reuse.ok, false, 'same request ID for a different change is rejected');
});

test('corrections are append-only: original row untouched, superseding row linked with reason', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  setDue(env, 'SYN-0001', '2026-11-29T09:00', 'req-due-0701');
  const id = ep(env, 'SYN-0001').episode_id;
  const r = env.app.recordFollowUp({ episodeId: id, outcome: 'performed', performedAt: '2026-11-29T09:00' }, 'req-ev-0701');
  const original = events(env)[0];
  const noReason = env.app.correctFollowUp(r.data.eventId, { outcome: 'attempted_not_seen', performedAt: '2026-11-29T09:00' }, 'req-cor-0700');
  assert.equal(noReason.ok, false, 'correction reason required');
  env.as('clin.b@demo.example');
  const c = env.app.correctFollowUp(r.data.eventId, { outcome: 'attempted_not_seen', performedAt: '2026-11-29T09:00', correctionReason: 'Entered wrong outcome' }, 'req-cor-0701');
  assert.ok(c.ok, JSON.stringify(c.error));
  const all = events(env);
  assert.equal(all.length, 2);
  assert.deepEqual(all[0], original, 'original event row is unchanged');
  assert.equal(all[1].supersedes_event_id, original.event_id);
  assert.equal(all[1].correction_reason, 'Entered wrong outcome');
  assert.equal(all[1].entered_by, 'clin.b@demo.example');
  assert.equal(c.data.taskStatus, 'attempted', 'task reopened (still outstanding) after correction');
  const again = env.app.correctFollowUp(r.data.eventId, { correctionReason: 'again', void: true }, 'req-cor-0702');
  assert.equal(again.ok, false, 'cannot correct an already-superseded event');
  const v = env.app.correctFollowUp(all[1].event_id, { correctionReason: 'Entered on wrong case', void: true }, 'req-cor-0703');
  assert.ok(v.ok);
  assert.equal(events(env).length, 3);
  const detail = env.app.getEpisode(id).data;
  assert.equal(detail.events.length, 3, 'history shows every version');
  assert.equal(detail.events[0].superseded_by, all[1].event_id);
  assert.equal(detail.open_tasks.length, 1);
});

test('discharge confirmed by source stops future scheduling; outstanding history kept for review', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  setDue(env, 'SYN-0007', '2026-11-29T09:00', 'req-due-0801');
  env.as('admin@demo.example');
  assert.ok(env.app.setDemoSnapshot(1, 'req-snap-0801').ok);
  env.as('clin.a@demo.example');
  const r = setDue(env, 'SYN-0007', '2026-11-30T09:00', 'req-due-0802');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'CONFLICT');
  const item = queueItem(env, 'SYN-0007');
  assert.ok(item.views.includes('discharge_review'));
  assert.equal(item.open_tasks.length, 1, 'outstanding follow-up preserved, not auto-completed');
  assert.equal(item.audit.state, 'not_met');
});

test('seeded demo covers due today / overdue / attempted-open / upcoming', () => {
  const env = provisioned({ seed: true });
  const q = env.app.getQueue({}).data;
  const keys = (v) => q.views[v].map((x) => x.source_case_key);
  assert.ok(keys('due_today').includes('SYN-0017'));
  assert.ok(keys('overdue').includes('SYN-0018'));
  assert.ok(keys('overdue').includes('SYN-0019'), 'attempted but not seen stays overdue');
  assert.ok(keys('upcoming').includes('SYN-0020'));
  assert.equal(keys('overdue')[0], 'SYN-0018', 'sorted: overdue first, nearest due first');
  const again = env.app.provisionWorkbook({ seedDemo: true }, 'req-provision-2');
  assert.ok(again.ok);
  assert.equal(again.data.seeded, false, 'seed runs once');
  assert.equal(again.data.created, false, 'provisioning is idempotent');
});
