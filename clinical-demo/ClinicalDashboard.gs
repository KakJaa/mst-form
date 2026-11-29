/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalDashboard.gs
 * Synthetic KPIs. Every rate states its numerator and denominator; unknowns are a
 * separate bucket and are NEVER counted as a pass. Episode counts (distinct
 * episode_id) are labelled separately from follow-up task and event counts.
 * Clinical metrics are never combined with any personal productivity data.
 */

function rate_(num, den) {
  return den > 0 ? Math.round((num / den) * 1000) / 10 : null; // percent, 1 decimal; null when no denominator
}

/**
 * PURE. Compute KPIs for one filtered cohort.
 * @param views   episode view models (buildEpisodeViews_)
 * @param tasks   task rows with derived_status
 * @param eff     effective events
 * @param opts    {nowMs, ward?, fromKey?, toKey?} (date keys YYYY-MM-DD, local)
 */
function computeKpis_(views, tasks, eff, opts) {
  var nowMs = opts.nowMs;
  var cohort = views.filter(function (v) { return !opts.ward || v.ward === opts.ward; });
  var ids = {};
  cohort.forEach(function (v) { ids[v.episode_id] = v; });
  var todayKey = klDateKey_(nowMs);
  var fromKey = opts.fromKey || klDateKey_(nowMs - 6 * DAY_MS);
  var toKey = opts.toKey || todayKey;

  function countView(name) { return cohort.filter(function (v) { return v.views.indexOf(name) !== -1; }).length; }
  var episodes = {
    denominator: cohort.length,
    denominator_label: 'distinct episodes in cohort',
    active: cohort.filter(function (v) { return v.source_status !== 'discharged'; }).length,
    due_today: countView('due_today'), overdue: countView('overdue'), upcoming: countView('upcoming'),
    completed: countView('completed'), discharge_review: countView('discharge_review'), missing_data: countView('missing_data')
  };

  var cohortEff = eff.filter(function (e) { return ids[e.episode_id]; });
  var performedToday = cohortEff.filter(function (e) {
    return e.outcome === 'performed' && e.performed_at && klDateKey_(fromIso_(e.performed_at)) === todayKey;
  }).length;

  // Due-cohort completion over follow-up TASKS whose clinician-set due time fell in the range and has passed.
  var effByTask = groupBy_(cohortEff, 'followup_id');
  var due = { eligible: 0, performed_on_time: 0, performed_late: 0, outstanding: 0, closed_excluded: 0 };
  tasks.forEach(function (t) {
    if (!ids[t.episode_id] || !t.current_due_at) return;
    var d = fromIso_(t.current_due_at);
    var k = klDateKey_(d);
    if (k < fromKey || k > toKey || d > nowMs) return;
    if (t.derived_status === TASK_STATUS.CLOSED) { due.closed_excluded++; return; }
    due.eligible++;
    if (t.derived_status === TASK_STATUS.PERFORMED) {
      var perf = null;
      (effByTask[t.followup_id] || []).forEach(function (e) { if (e.outcome === 'performed') perf = e; });
      if (perf && fromIso_(perf.performed_at) <= d) due.performed_on_time++; else due.performed_late++;
    } else {
      due.outstanding++; // open, attempted and deferred are NOT completed
    }
  });
  due.completion_rate = rate_(due.performed_on_time + due.performed_late, due.eligible);
  due.on_time_rate = rate_(due.performed_on_time, due.eligible);
  due.numerator_label = 'performed follow-up tasks';
  due.denominator_label = 'follow-up tasks due ' + fromKey + ' to ' + toKey + ' (closed excluded, shown separately)';

  function measure(getState) {
    var m = { met: 0, not_met: 0, pending: 0, unknown: 0, not_applicable: 0 };
    cohort.forEach(function (v) {
      var s = getState(v);
      if (s === 'met') m.met++;
      else if (s === 'not_met') m.not_met++;
      else if (s === 'pending') m.pending++;
      else if (s === 'unknown') m.unknown++;
      else m.not_applicable++;
    });
    m.denominator = m.met + m.not_met;
    m.rate = rate_(m.met, m.denominator);
    m.denominator_label = 'assessable episodes (met + not met); unknown and pending are excluded from the rate and shown separately';
    return m;
  }
  var audit24 = measure(function (v) { return v.audit.state; });
  audit24.enabled = cohort.length ? cohort[0].audit.state !== 'not_enabled' : null;
  audit24.label = 'Demo audit measure: performed follow-up at or after first assessment + 24 h (earliest qualifying time, not a due deadline)';
  var preDis = measure(function (v) { return v.pre_discharge.state === 'not_assessable' ? 'na' : v.pre_discharge.state; });
  preDis.label = 'Demo pre-discharge measure: performed follow-up in the 24 h before actual discharge (discharged episodes only)';

  var byWard = {};
  cohort.forEach(function (v) {
    var w = v.ward || '(no ward)';
    var b = byWard[w] = byWard[w] || { ward: w, episodes: 0, overdue: 0, due_today: 0, completed: 0 };
    b.episodes++;
    if (v.views.indexOf('overdue') !== -1) b.overdue++;
    if (v.views.indexOf('due_today') !== -1) b.due_today++;
    if (v.views.indexOf('completed') !== -1) b.completed++;
  });

  var trend = [];
  for (var i = 6; i >= 0; i--) {
    var key = klDateKey_(nowMs - i * DAY_MS);
    trend.push({ date: key, performed_events: cohortEff.filter(function (e) {
      return e.outcome === 'performed' && e.performed_at && klDateKey_(fromIso_(e.performed_at)) === key;
    }).length });
  }

  return {
    as_of: toIso_(nowMs), range: { from: fromKey, to: toKey }, ward: opts.ward || '',
    episodes: episodes,
    performed_today: { count: performedToday, label: 'performed follow-up events today (events, not episodes)' },
    due_cohort: due,
    audit_24h: audit24,
    pre_discharge: preDis,
    by_ward: Object.keys(byWard).sort().map(function (k) { return byWard[k]; }),
    trend: trend,
    watermark: CLIN.WATERMARK
  };
}

function buildDashboard_(ss, filter) {
  filter = whitelist_(filter, ['ward'], 'Filter');
  var nowMs = clinicalNowMs_();
  var state = loadClinicalState_(ss);
  var views = buildEpisodeViews_(state, nowMs);
  var ward = filter.ward ? cleanText_(filter.ward, { max: LIMITS.TEXT }) : '';
  var k = computeKpis_(views, state.tasks, state.eff, { nowMs: nowMs, ward: ward });
  k.sync = syncFreshness_(readTab_(ss, 'SyncLog'), nowMs, freshnessMinutes_(state.settings));
  return k;
}
