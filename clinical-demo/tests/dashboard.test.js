'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadClinical, provisioned, kl } = require('./harness/load');

const iso = (local) => new Date(kl(local)).toISOString();

test('unknown is never counted as a pass; denominator = assessable episodes only', () => {
  const { app } = loadClinical();
  const mk = (id, state) => ({ episode_id: id, ward: 'Ward S1', source_status: 'active', views: [], audit: { state }, pre_discharge: { state: 'not_assessable' } });
  const views = [mk('e1', 'met'), mk('e2', 'not_met'), mk('e3', 'unknown'), mk('e4', 'unknown'), mk('e5', 'pending')];
  const k = app.computeKpis_(views, [], [], { nowMs: kl('2026-11-29T10:00') });
  assert.equal(k.audit_24h.met, 1);
  assert.equal(k.audit_24h.unknown, 2);
  assert.equal(k.audit_24h.pending, 1);
  assert.equal(k.audit_24h.denominator, 2);
  assert.equal(k.audit_24h.rate, 50);
  assert.match(k.audit_24h.denominator_label, /unknown/);
  assert.equal(k.episodes.denominator, 5);
  assert.equal(k.pre_discharge.denominator, 0);
  assert.equal(k.pre_discharge.rate, null, 'no denominator -> no rate (not 0% and not 100%)');
});

test('due-cohort completion: attempted/deferred are outstanding, closed excluded and shown, late tracked separately', () => {
  const { app } = loadClinical();
  const views = [{ episode_id: 'e1', ward: 'Ward S1', source_status: 'active', views: [], audit: { state: 'pending' }, pre_discharge: { state: 'not_assessable' } }];
  const t = (id, status, due) => ({ followup_id: id, episode_id: 'e1', derived_status: status, current_due_at: iso(due) });
  const tasks = [t('t1', 'performed', '2026-11-28T09:00'), t('t2', 'performed', '2026-11-28T10:00'), t('t3', 'attempted', '2026-11-28T11:00'),
    t('t4', 'deferred', '2026-11-28T12:00'), t('t5', 'closed', '2026-11-28T13:00'), t('t6', 'open', '2026-11-30T09:00')];
  const eff = [
    { event_id: 'a', followup_id: 't1', episode_id: 'e1', outcome: 'performed', performed_at: iso('2026-11-28T08:30') },
    { event_id: 'b', followup_id: 't2', episode_id: 'e1', outcome: 'performed', performed_at: iso('2026-11-28T15:00') }
  ];
  const k = app.computeKpis_(views, tasks, eff, { nowMs: kl('2026-11-29T10:00') });
  assert.equal(k.due_cohort.eligible, 4, 'future task excluded, closed excluded');
  assert.equal(k.due_cohort.closed_excluded, 1);
  assert.equal(k.due_cohort.performed_on_time, 1);
  assert.equal(k.due_cohort.performed_late, 1);
  assert.equal(k.due_cohort.outstanding, 2);
  assert.equal(k.due_cohort.completion_rate, 50);
});

test('dashboard endpoint: episode counts are distinct episodes, events labelled separately, ward bars present', () => {
  const env = provisioned({ seed: true });
  const d = env.app.getDashboard({});
  assert.ok(d.ok, JSON.stringify(d.error));
  assert.equal(d.data.episodes.denominator, 19);
  assert.match(d.data.performed_today.label, /events/);
  assert.ok(d.data.by_ward.length >= 3);
  assert.equal(d.data.trend.length, 7);
  assert.ok(d.data.audit_24h.unknown >= 2, 'missing/invalid first assessment are unknown');
  const w = env.app.getDashboard({ ward: 'Ward S1' }).data;
  assert.ok(w.episodes.denominator < 19);
  assert.equal(w.watermark, 'SYNTHETIC DEMO — not for clinical use');
});
