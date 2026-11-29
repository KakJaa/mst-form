'use strict';
/** Pure rule tests with a fixed local clock (Asia/Kuala_Lumpur). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadClinical, kl, wire } = require('./harness/load');

const { app } = loadClinical();
const iso = (local) => new Date(kl(local)).toISOString();
const ep = (over) => Object.assign({ episode_id: 'ep-00000001', source_status: 'active', first_assessment_at: iso('2026-11-27T09:00'),
  actual_discharge_at: '', expected_discharge_at: '', admission_at: iso('2026-11-26T10:00'), reconciliation_state: 'ok', review_flags: '' }, over || {});
const ev = (over) => Object.assign({ event_id: 'ev-' + Math.random().toString(36).slice(2, 10), followup_id: 'fu-00000001', episode_id: 'ep-00000001',
  outcome: 'performed', performed_at: '', supersedes_event_id: '' }, over);

test('exact 24h boundary: +23h59m does not qualify, +24h00m qualifies', () => {
  const notYet = app.auditQualification_(ep(), [ev({ performed_at: iso('2026-11-28T08:59') })], true);
  assert.equal(notYet.state, 'pending');
  const exact = app.auditQualification_(ep(), [ev({ performed_at: iso('2026-11-28T09:00') })], true);
  assert.equal(exact.state, 'met');
  assert.equal(exact.eligible_from_at, iso('2026-11-28T09:00'));
});

test('audit rule disabled -> not_enabled (no qualification computed)', () => {
  assert.equal(app.auditQualification_(ep(), [ev({ performed_at: iso('2026-11-28T09:00') })], false).state, 'not_enabled');
});

test('attempted / deferred never count as a qualifying performed follow-up', () => {
  const r = app.auditQualification_(ep(), [ev({ outcome: 'attempted_not_seen', performed_at: iso('2026-11-28T10:00') }), ev({ outcome: 'deferred', performed_at: iso('2026-11-28T11:00') })], true);
  assert.equal(r.state, 'pending');
});

test('missing first assessment -> unknown (never pass or fail, never fabricated)', () => {
  const r = app.auditQualification_(ep({ first_assessment_at: '' }), [ev({ performed_at: iso('2026-11-28T10:00') })], true);
  assert.equal(r.state, 'unknown');
  assert.equal(r.reason, 'missing_first_assessment');
  assert.equal(r.eligible_from_at, '');
  assert.equal(app.auditEligibleFromMs_(ep({ first_assessment_at: '' })), null);
});

test('discharged without qualifying follow-up -> not_met; missing discharge time -> unknown; post-discharge contact ignored', () => {
  const dis = ep({ source_status: 'discharged', actual_discharge_at: iso('2026-11-28T08:00') });
  assert.equal(app.auditQualification_(dis, [ev({ performed_at: iso('2026-11-28T10:00') })], true).state, 'not_met');
  assert.equal(app.auditQualification_(ep({ source_status: 'discharged' }), [], true).state, 'unknown');
});

test('pre-discharge window [D-24h, D] inclusive; post-discharge does not count; not discharged -> not assessable', () => {
  const dis = ep({ source_status: 'discharged', actual_discharge_at: iso('2026-11-29T08:00') });
  assert.equal(app.preDischargeMeasure_(dis, [ev({ performed_at: iso('2026-11-28T08:00') })]).state, 'met');
  assert.equal(app.preDischargeMeasure_(dis, [ev({ performed_at: iso('2026-11-29T08:00') })]).state, 'met');
  assert.equal(app.preDischargeMeasure_(dis, [ev({ performed_at: iso('2026-11-28T07:59') })]).state, 'not_met');
  assert.equal(app.preDischargeMeasure_(dis, [ev({ performed_at: iso('2026-11-29T08:01') })]).state, 'not_met');
  assert.equal(app.preDischargeMeasure_(ep(), []).state, 'not_assessable');
  assert.equal(app.preDischargeMeasure_(ep({ source_status: 'discharged' }), []).state, 'unknown');
});

test('qualification is NOT a due date: no due set -> not overdue even long after eligibility', () => {
  const now = kl('2026-11-29T10:00'); // eligibility (11-28 09:00) passed 25h ago
  const c = app.classifyEpisode_(ep(), [], [], now);
  assert.equal(c.operational, 'unscheduled');
  assert.ok(!c.views.includes('overdue'));
  assert.ok(c.views.includes('missing_data'));
  assert.ok(c.reasons.includes('no_clinician_due_set'));
  assert.equal(c.next_due_at, '');
});

test('operational status uses the clinician due time only (upcoming although audit window open; overdue although audit not yet eligible)', () => {
  const now = kl('2026-11-29T10:00');
  const upcoming = app.classifyEpisode_(ep(), [{ followup_id: 'f1', derived_status: 'open', current_due_at: iso('2026-11-30T09:00') }], [], now);
  assert.equal(upcoming.operational, 'upcoming');
  // First assessment today 08:00 -> audit eligible tomorrow 08:00; clinician due 09:30 today has passed -> overdue.
  const fresh = ep({ first_assessment_at: iso('2026-11-29T08:00') });
  const overdue = app.classifyEpisode_(fresh, [{ followup_id: 'f1', derived_status: 'open', current_due_at: iso('2026-11-29T09:30') }], [], now);
  assert.equal(overdue.operational, 'overdue');
  const dueToday = app.classifyEpisode_(fresh, [{ followup_id: 'f1', derived_status: 'open', current_due_at: iso('2026-11-29T23:59') }], [], now);
  assert.equal(dueToday.operational, 'due_today');
  // Performed before the 24h mark: the task is complete, but the audit measure is still pending.
  const perf = [ev({ episode_id: fresh.episode_id, performed_at: iso('2026-11-29T09:45') })];
  assert.equal(app.auditQualification_(fresh, perf, true).state, 'pending');
});

test('suggested next due is only a suggestion and unrelated to the audit window', () => {
  assert.equal(app.suggestNextDueLocal_(kl('2026-11-29T10:00')), '2026-11-30T09:00');
  assert.equal(app.suggestNextDueLocal_(kl('2026-11-29T23:30')), '2026-11-30T09:00');
});

test('attempted and deferred keep the task outstanding; performed / not applicable close it', () => {
  const t = { followup_id: 'fu-00000001' };
  assert.equal(app.deriveTaskStatus_(t, []), 'open');
  assert.equal(app.deriveTaskStatus_(t, [ev({ outcome: 'attempted_not_seen' })]), 'attempted');
  assert.equal(app.deriveTaskStatus_(t, [ev({ outcome: 'deferred' })]), 'deferred');
  assert.ok(app.isOpenStatus_('attempted') && app.isOpenStatus_('deferred') && app.isOpenStatus_('open'));
  assert.equal(app.deriveTaskStatus_(t, [ev({ outcome: 'attempted_not_seen' }), ev({ outcome: 'performed' })]), 'performed');
  assert.equal(app.deriveTaskStatus_(t, [ev({ outcome: 'not_applicable' })]), 'closed');
  assert.ok(!app.isOpenStatus_('performed') && !app.isOpenStatus_('closed'));
});

test('corrections: superseded and void events are not effective', () => {
  const a = ev({ event_id: 'ev-a', outcome: 'performed' });
  const b = ev({ event_id: 'ev-b', outcome: 'attempted_not_seen', supersedes_event_id: 'ev-a' });
  const eff = app.effectiveEvents_([a, b]);
  assert.deepEqual(wire(eff.map((e) => e.event_id)), ['ev-b']);
  const v = ev({ event_id: 'ev-v', outcome: 'voided', supersedes_event_id: 'ev-b' });
  assert.equal(app.effectiveEvents_([a, b, v]).length, 0);
});

test('discharge confirmed by source stops scheduling; outstanding work goes to discharge review', () => {
  const now = kl('2026-11-29T10:00');
  const dis = ep({ source_status: 'discharged', actual_discharge_at: iso('2026-11-29T08:00') });
  const c = app.classifyEpisode_(dis, [{ followup_id: 'f1', derived_status: 'attempted', current_due_at: iso('2026-11-28T09:00') }], [], now);
  assert.equal(c.operational, 'discharged_outstanding');
  assert.ok(c.views.includes('discharge_review'));
  assert.ok(!c.views.includes('completed'), 'no automatic completion on discharge');
});

test('timestamps: strict ISO with offset; local datetime is Asia/Kuala_Lumpur', () => {
  assert.equal(app.parseIsoTimestamp_('2026-11-28T09:00:00+08:00'), kl('2026-11-28T09:00'));
  assert.equal(app.parseIsoTimestamp_('2026-11-28 09:00'), null);
  assert.equal(app.parseIsoTimestamp_('not recorded'), null);
  assert.equal(app.parseIsoTimestamp_('2026-02-30T09:00:00+08:00'), null);
  assert.equal(app.parseLocalDateTime_('2026-11-28T09:00'), kl('2026-11-28T09:00'));
  assert.equal(app.klDateKey_(kl('2026-11-29T00:00')), '2026-11-29');
  assert.equal(app.klDateKey_(kl('2026-11-28T23:59')), '2026-11-28');
});

test('stale / failed sync is reported, never treated as "nothing outstanding"', () => {
  const now = kl('2026-11-29T10:00');
  assert.equal(app.syncFreshness_([], now, 60).stale, true);
  const ok = { status: 'success', finished_at: iso('2026-11-29T09:30') };
  assert.equal(app.syncFreshness_([ok], now, 60).stale, false);
  assert.equal(app.syncFreshness_([ok], kl('2026-11-29T10:31'), 60).stale, true);
  const f = app.syncFreshness_([ok, { status: 'failed', finished_at: iso('2026-11-29T09:50'), error_code: 'MAPPING_INVALID' }], now, 60);
  assert.equal(f.failed, true);
  assert.equal(f.last_error_code, 'MAPPING_INVALID');
});
