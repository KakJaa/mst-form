/**
 * NutriFollow (SYNTHETIC DEMO) — Code.gs
 * Web app entry point and the ONLY public (google.script.run-callable) functions.
 * Every public function authenticates and authorizes first via requireClinicalRole_.
 * Private helpers in all files end with "_".
 *
 * SYNTHETIC DEMO — not for clinical use. Separate project, deployment, workbook and
 * access list from the personal planner. No live source adapter is enabled.
 *
 * Response: {ok:true,data,requestId} | {ok:false,error:{code,message,retryable},requestId}
 */

function doGet() {
  var denial = null;
  var who = null;
  try {
    who = requireClinicalRole_('view');
  } catch (err) {
    denial = err instanceof AppError_ ? err : new AppError_(ERR.AUTH_REQUIRED, 'Please sign in with your authorized Google account.');
  }
  var template = HtmlService.createTemplateFromFile('Index');
  template.appName = CLIN.NAME;
  template.appVersion = CLIN.VERSION;
  template.watermark = CLIN.WATERMARK;
  template.denied = !!denial;
  template.denialMessage = denial ? denial.message : '';
  return template.evaluate()
    .setTitle(CLIN.NAME + ' — ' + CLIN.WATERMARK)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/** HTML partial include: <?!= include_('Styles') ?> */
function include_(name) {
  if (['Styles', 'Client'].indexOf(name) === -1) throw new Error('Unknown partial');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function respond_(requestId, fn) {
  var rid = typeof requestId === 'string' ? requestId.slice(0, LIMITS.REQUEST_ID) : null;
  try {
    return { ok: true, data: fn(), requestId: rid };
  } catch (err) {
    if (err instanceof AppError_) {
      return { ok: false, error: { code: err.code, message: err.message, retryable: !!err.retryable }, requestId: rid };
    }
    // Never log payloads, case data or messages; error type only.
    try { console.error('NutriFollow demo internal error: ' + (err && err.name ? err.name : 'Error')); } catch (e) { /* ignore */ }
    var quota = err && /quota|limit exceeded|too many/i.test(String(err.message || ''));
    return {
      ok: false,
      error: quota
        ? { code: ERR.QUOTA, message: 'Google service limit reached. Please try again later.', retryable: true }
        : { code: ERR.STORAGE_ERROR, message: 'Something went wrong while talking to Google. Nothing was confirmed. Please retry.', retryable: true },
      requestId: rid
    };
  }
}

/* ===================== Clinician endpoints ===================== */

function getBootstrap() {
  return respond_(null, function () {
    var who = requireClinicalRole_('view');
    var base = { user: { email: who.email, role: who.role }, app: { name: CLIN.NAME, version: CLIN.VERSION, watermark: CLIN.WATERMARK, timezone: CLIN.TIMEZONE } };
    if (!isProvisioned_()) { base.provisioned = false; return base; }
    var ss = requireWorkbook_();
    var settings = readSettings_(ss);
    base.provisioned = true;
    base.sync = syncFreshness_(readTab_(ss, 'SyncLog'), clinicalNowMs_(), freshnessMinutes_(settings));
    base.adapter = settings.source_adapter;
    base.rule = { enabled: ruleEnabled_(settings), version: settings.rule_version, label: 'Demo rule — not clinically approved' };
    base.live_source = 'BLOCKED';
    return base;
  });
}

function getQueue(filter) {
  return respond_(null, function () {
    requireClinicalRole_('view');
    return buildQueue_(requireWorkbook_(), filter);
  });
}

function getEpisode(episodeId) {
  return respond_(null, function () {
    requireClinicalRole_('view');
    return episodeDetail_(requireWorkbook_(), episodeId);
  });
}

/** Manual Refresh: reconcile with the (synthetic) source now. */
function refreshSource(requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('refresh');
    var ss = requireWorkbook_();
    return withScriptLock_(function () { return runSync_(ss, who.email); });
  });
}

function setNextDue(episodeId, input, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('record');
    var ss = requireWorkbook_();
    validEntityId_(episodeId, 'Episode');
    return withScriptLock_(function () { return setNextDue_(ss, who.email, episodeId, input, requestId); });
  });
}

function recordFollowUp(input, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('record');
    var ss = requireWorkbook_();
    return withScriptLock_(function () { return recordFollowUp_(ss, who.email, input, requestId); });
  });
}

function correctFollowUp(eventId, input, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('record');
    var ss = requireWorkbook_();
    return withScriptLock_(function () { return correctFollowUp_(ss, who.email, eventId, input, requestId); });
  });
}

function acknowledgeReview(episodeId, input, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('record');
    var ss = requireWorkbook_();
    return withScriptLock_(function () { return acknowledgeReview_(ss, who.email, episodeId, input, requestId); });
  });
}

function getDashboard(filter) {
  return respond_(null, function () {
    requireClinicalRole_('view');
    return buildDashboard_(requireWorkbook_(), filter);
  });
}

function getOperationStatus(requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('view');
    validRequestId_(requestId);
    var op = findOperation_(requireWorkbook_(), who.email, requestId);
    if (!op) fail_(ERR.NOT_FOUND, 'No record of that request.');
    return op;
  });
}

/* ===================== Admin endpoints ===================== */

function getAdminSetup() {
  return respond_(null, function () {
    var who = requireClinicalRole_('configure');
    var roles = parseRoles_(PropertiesService.getScriptProperties().getProperty(CLIN_PROP.ROLES));
    var out = {
      provisioned: isProvisioned_(), live_gate: { status: 'BLOCKED', checklist: LIVE_GATE_CHECKLIST.slice() },
      roles: Object.keys(roles).sort().map(function (e) { return { email: e, role: roles[e] }; }), actor: who.email
    };
    if (!out.provisioned) return out;
    var ss = requireWorkbook_();
    var settings = readSettings_(ss);
    var active = activeMapping_(ss);
    var fx = syntheticFixture_();
    out.adapter = settings.source_adapter;
    out.source_headers = fx.headers.slice();
    out.snapshots = fx.snapshots.map(function (s, i) { return { index: i, label: s.label }; });
    out.demo_snapshot = parseInt(settings.demo_snapshot || '0', 10);
    out.demo_seeded = settings.demo_seeded === 'true';
    out.mapping = active ? { version: active.version, mapping: active.mapping, validation: validateMapping_(active.mapping, fx.headers) } : null;
    out.rules = { rule_24h_enabled: ruleEnabled_(settings), freshness_limit_minutes: freshnessMinutes_(settings), rule_version: settings.rule_version,
      pre_discharge_window_policy: settings.pre_discharge_window_policy };
    out.sync_log = readTab_(ss, 'SyncLog').map(stripInternal_).slice(-10).reverse();
    out.audit = recentAudit_(ss, 30);
    return out;
  });
}

/** Idempotently create/repair the ONE clinical demo workbook. options: {seedDemo?:boolean} */
function provisionWorkbook(options, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('configure');
    options = whitelist_(options, ['seedDemo'], 'Options');
    return withScriptLock_(function () {
      var res = provisionClinicalWorkbook_(who.email);
      appendAudit_(res.ss, who.email, 'provision', 'workbook', '', '', { created: res.created, added: res.added.length });
      var out = { created: res.created, added: res.added, seeded: false };
      if (options.seedDemo === true) {
        if (!readTab_(res.ss, 'SyncLog').some(function (r) { return r.status === 'success'; })) runSync_(res.ss, who.email);
        out.seeded = seedDemoFollowUps_(res.ss, who.email);
      }
      return out;
    });
  });
}

function previewSync() {
  return respond_(null, function () {
    requireClinicalRole_('configure');
    return previewSync_(requireWorkbook_());
  });
}

/** Save a new mapping version after validation against the source headers. */
function saveMapping(mapping, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('configure');
    validRequestId_(requestId);
    var ss = requireWorkbook_();
    var headers = readSource_(readSettings_(ss)).headers;
    var check = validateMapping_(mapping, headers);
    if (!check.ok) fail_(ERR.MAPPING_INVALID, check.errors.slice(0, 5).join(' '));
    return withScriptLock_(function () {
      return runJournaled_(ss, who.email, requestId, 'saveMapping', mapping, function () {
        var v = saveMappingVersion_(ss, mapping, who.email);
        appendAudit_(ss, who.email, 'mapping_saved', 'mapping', v, '', '');
        return { entityId: v, result: { mapping_version: v, warnings: check.warnings } };
      });
    });
  });
}

/**
 * Source configuration. Only the synthetic fixture is accepted. Live configs are
 * refused (no approval block) or BLOCKED (approval block present; Sprint 8 gate closed).
 * Refused/blocked configs are never stored and their values are never logged.
 */
function saveSourceConfig(config, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('configure');
    var ss = requireWorkbook_();
    var decision = evaluateSourceConfig_(config);
    if (decision.decision === 'synthetic') {
      return withScriptLock_(function () {
        writeSettings_(ss, { source_adapter: SOURCE_ADAPTERS.SYNTHETIC_FIXTURE }, who.email);
        return { adapter: SOURCE_ADAPTERS.SYNTHETIC_FIXTURE, message: decision.message };
      });
    }
    withScriptLock_(function () {
      appendAudit_(ss, who.email, decision.decision === 'blocked' ? 'source_config_blocked' : 'source_config_refused', 'source', '', '', { missing: decision.missing });
    });
    fail_(decision.code, decision.message + (decision.missing && decision.missing.length ? ' Missing: ' + decision.missing.join(', ') + '.' : ''));
  });
}

/** input: {rule24hEnabled:boolean, freshnessMinutes:number} */
function saveRuleSettings(input, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('configure');
    input = whitelist_(input, ['rule24hEnabled', 'freshnessMinutes'], 'Rules');
    if (typeof input.rule24hEnabled !== 'boolean') fail_(ERR.VALIDATION, 'Choose whether the demo audit rule is enabled.');
    var n = Number(input.freshnessMinutes);
    if (!(Math.floor(n) === n && n >= 5 && n <= 1440)) fail_(ERR.VALIDATION, 'Freshness limit must be 5 to 1440 minutes.');
    var ss = requireWorkbook_();
    return withScriptLock_(function () {
      writeSettings_(ss, { rule_24h_enabled: String(input.rule24hEnabled), freshness_limit_minutes: String(n) }, who.email);
      appendAudit_(ss, who.email, 'rules_saved', 'settings', '', '', { rule_24h_enabled: input.rule24hEnabled, freshness: n });
      return { rule_24h_enabled: input.rule24hEnabled, freshness_limit_minutes: n };
    });
  });
}

/** Demo only: choose which synthetic snapshot the fixture adapter returns, then sync. */
function setDemoSnapshot(index, requestId) {
  return respond_(requestId, function () {
    var who = requireClinicalRole_('configure');
    var count = syntheticFixture_().snapshots.length;
    if (typeof index !== 'number' || Math.floor(index) !== index || index < 0 || index >= count) fail_(ERR.VALIDATION, 'Unknown synthetic snapshot.');
    var ss = requireWorkbook_();
    return withScriptLock_(function () {
      writeSettings_(ss, { demo_snapshot: String(index) }, who.email);
      appendAudit_(ss, who.email, 'demo_snapshot_set', 'settings', '', '', { index: index });
      return runSync_(ss, who.email);
    });
  });
}

/* ---------------- Demo seed (synthetic clinician entries) ---------------- */

/** Seed the fixture's synthetic clinician-entered follow-ups once. Caller holds the lock. */
function seedDemoFollowUps_(ss, actor) {
  var settings = readSettings_(ss);
  if (settings.demo_seeded === 'true') return false;
  var shift = (parseInt(settings.demo_day_shift || '0', 10) || 0) * DAY_MS;
  var latest = latestByKey_(readTab_(ss, 'Episodes'));
  var seedActor = 'synthetic-seed (demo)';
  var nowMs = clinicalNowMs_();
  var tasks = [];
  var events = [];
  var iso = function (s) { var ms = parseIsoTimestamp_(s); return ms === null ? '' : toIso_(ms + shift); };
  syntheticFixture_().demo_followups.forEach(function (d, i) {
    var ep = latest[d.case_key];
    if (!ep) return;
    var eligible = auditEligibleFromMs_(ep);
    var tid = newId_();
    var due = iso(d.due_at);
    var task = { followup_id: tid, episode_id: ep.episode_id, rule_version: settings.rule_version || CLIN.DEMO_RULE_VERSION,
      occurrence_key: ep.episode_id + ':seed:' + i, reason: d.reason, eligible_from_at: eligible === null ? '' : toIso_(eligible),
      original_due_at: due, current_due_at: due, status: TASK_STATUS.OPEN, assigned_clinician: ep.assigned_clinician,
      created_by: seedActor, created_at: toIso_(nowMs), updated_at: toIso_(nowMs), version: 1, closure_reason: '' };
    tasks.push(task);
    (d.events || []).forEach(function (ev) {
      var perf = iso(ev.performed_at);
      var entered = Math.min(nowMs, (fromIso_(perf) || nowMs) + 5 * 60000);
      events.push({ event_id: newId_(), followup_id: tid, episode_id: ep.episode_id, performed_at: perf, outcome: ev.outcome,
        reason: ev.reason || '', record_reference: '', next_due_at: ev.next_due_at ? iso(ev.next_due_at) : '', entered_by: seedActor,
        entered_at: toIso_(entered), supersedes_event_id: '', correction_reason: '', request_id: '' });
      task.status = outcomeToTaskStatus_(ev.outcome);
      if (ev.next_due_at) {
        tasks.push({ followup_id: newId_(), episode_id: ep.episode_id, rule_version: task.rule_version, occurrence_key: ep.episode_id + ':seed:' + i + ':next',
          reason: ev.next_due_reason || 'Synthetic next review', eligible_from_at: task.eligible_from_at, original_due_at: iso(ev.next_due_at),
          current_due_at: iso(ev.next_due_at), status: TASK_STATUS.OPEN, assigned_clinician: ep.assigned_clinician, created_by: seedActor,
          created_at: toIso_(nowMs), updated_at: toIso_(nowMs), version: 1, closure_reason: '' });
      }
    });
  });
  appendRecords_(openTable_(ss, 'FollowUpTasks'), tasks);
  appendRecords_(openTable_(ss, 'FollowUpEvents'), events);
  writeSettings_(ss, { demo_seeded: 'true' }, actor);
  appendAudit_(ss, actor, 'demo_seeded', 'settings', '', 'Synthetic demo follow-ups', { tasks: tasks.length, events: events.length });
  return true;
}
