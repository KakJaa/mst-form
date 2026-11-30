/* SYNTHETIC DEMO RUNTIME — LOCAL PREVIEW ONLY. Never bundled into the Apps Script project.
 * Runs the REAL server code (deploy bundle Code.gs) against in-memory Google service fakes
 * inside the browser, and exposes it through a mock google.script.run. All data is fictional.
 * build-preview.js replaces the two placeholders below. */
(function () {
  'use strict';
  window.__LP_DEMO__ = true;
  var params = new URLSearchParams(location.search);

  /* ---- browser shim for the Node 'crypto' module used by the fakes ---- */
  function hex(n) { var b = new Uint8Array(n); window.crypto.getRandomValues(b); return Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join(''); }
  var cryptoShim = {
    randomUUID: function () { return window.crypto.randomUUID(); },
    randomBytes: function (n) { var h = hex(n); return { toString: function () { return h; } }; },
    createHash: function () {
      var data = '';
      return { update: function (v) { data += v; return this; }, digest: function () {
        var out = new Uint8Array(32), h = 2166136261;               // preview-only digest (not cryptographic)
        for (var i = 0; i < data.length; i++) { h ^= data.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; out[i % 32] ^= h & 255; }
        return out;
      } };
    }
  };
  var module = { exports: {} };
  (function (require, module) {
    /*__GAS_FAKES__*/
  })(function () { return cryptoShim; }, module);

  var fakes = module.exports.createGoogleFakes({ user: 'demo.user@example.gov.my' });
  fakes.world.scriptProps.ACCESS_MODE = 'invite_only';
  fakes.world.scriptProps.ALLOWED_DOMAINS = 'gov.my';
  var g = fakes.globals;
  var server = (function (Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, console, MailApp, UrlFetchApp, ScriptApp) {
    /*__CODE_GS__*/
    return {/*__PUBLIC_FNS__*/};
  })(g.Drive, g.DriveApp, g.SpreadsheetApp, g.PropertiesService, g.Session, g.LockService, g.Utilities, g.HtmlService, g.console, g.MailApp, g.UrlFetchApp, g.ScriptApp);

  /* ---- seed a ready workspace with fictional [DEMO] activities unless ?state=onboarding ---- */
  var mode = params.get('state') || 'ready';
  var failNext = params.get('fail') || '';
  if (mode === 'ready') {
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    var add = function (n) { var d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    var boot = server.provisionWorkspace({ displayName: 'Demo User', theme: params.get('theme') || 'light', accent: params.get('accent') || 'forest' }, window.crypto.randomUUID());
    var cat = function (n) { return boot.data.categories.filter(function (c) { return c.name === n; })[0].id; };
    var R = function () { return window.crypto.randomUUID(); };
    var tag = function (n) { return server.createTag({ name: n }, R()).data.tag.id; };
    var tQ = tag('Quality'), tCme = tag('CME'), tUrgent = tag('Urgent');
    var tasks = [
      { title: '[DEMO] Submit monthly audit summary', dueDate: today, categoryId: cat('Pantry Audit'), tagIds: [tQ], priority: 'high' },
      { title: '[DEMO] Reply to unit secretary email', dueDate: today },
      { title: '[DEMO] Prepare CME slides', dueDate: add(2), categoryId: cat('Online CME'), tagIds: [tCme], references: [{ label: 'Slide template', url: 'https://docs.google.com/presentation/d/demo' }] },
      { title: '[DEMO] Submit claim form', dueDate: add(-2), tagIds: [tUrgent] },
      { title: '[DEMO] Update catering menu notes', unscheduled: true, categoryId: cat('Catering') }
    ].map(function (t) { return server.saveTask(t, R()).data.task; });
    server.setTaskStatus(tasks[1].id, 'completed', {}, tasks[1].version, R());
    [
      { title: '[DEMO] Monthly department meeting', categoryId: cat('Meeting'), startDate: today, startTime: '09:00', endTime: '11:00', venue: 'Bilik Mesyuarat Dietetik', organizer: 'Unit Dietetik', role: 'Participant', references: [{ label: 'Meeting link', url: 'https://meet.google.com/abc-defg-hij' }] },
      { title: '[DEMO] Ward round — medical ward', categoryId: cat('Ward Round'), startDate: add(-1), startTime: '08:00', endTime: '10:00', venue: 'Wad 5', attendanceStatus: 'attended', completionStatus: 'completed' },
      { title: '[DEMO] Enteral nutrition audit', categoryId: cat('Enteral Nutrition Audit'), startDate: add(-6), allDay: true, tagIds: [tQ], attendanceStatus: 'attended', completionStatus: 'in_progress' },
      { title: '[DEMO] Online CME: renal diet update', categoryId: cat('Online CME'), startDate: add(4), startTime: '14:30', endTime: '16:00', tagIds: [tCme] },
      { title: '[DEMO] National conference (fictional)', categoryId: cat('Conference'), startDate: add(8), endDate: add(10), allDay: true, venue: 'Kuala Lumpur', role: 'Speaker' },
      { title: '[DEMO] Annual leave', categoryId: cat('On Leave'), startDate: add(14), endDate: add(15), allDay: true },
      { title: '[DEMO] Food tasting — new menu', categoryId: cat('Food Tasting'), startDate: add(-12), startTime: '11:00', endTime: '12:00', attendanceStatus: 'not_attended', completionStatus: 'cancelled' }
    ].forEach(function (a) { server.saveActivity(a, R()); });
    try {
      var me = server.ensureMeContact(R()).data;
      var meId = me && (me.id || (me.contact && me.contact.id));
      var proj = server.saveProject({ name: '[DEMO] Pantry quality improvement', categoryId: cat('Pantry Audit'), startDate: add(-10), targetDate: add(30), status: 'active', priority: 'high' }, R()).data;
      var pid = proj.project ? proj.project.id : proj.id;
      server.saveProjectTask(pid, { title: '[DEMO] Collect baseline checklist', startDate: add(-10), deadline: add(-3), status: 'completed', progress: 100, assigneeContactIds: meId ? [meId] : [] }, R());
      server.saveProjectTask(pid, { title: '[DEMO] Draft SOP revision', startDate: add(-2), deadline: today, status: 'in_progress', progress: 40, assigneeContactIds: meId ? [meId] : [] }, R());
      server.saveProjectTask(pid, { title: '[DEMO] Present findings', startDate: add(20), deadline: add(25), isMilestone: true }, R());
    } catch (e) { /* project module optional in preview */ }
  }

  /* ---- mock google.script.run (async + JSON round-trip like the real bridge) ---- */
  function runner(success, failure) {
    var r = {
      withSuccessHandler: function (fn) { return runner(fn, failure); },
      withFailureHandler: function (fn) { return runner(success, fn); }
    };
    Object.keys(server).forEach(function (name) {
      r[name] = function () {
        var args = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
        setTimeout(function () {
          if (failNext === name || (failNext === 'provision' && name === 'provisionWorkspace')) {
            failNext = '';
            if (success) success({ ok: false, error: { code: 'BUSY', message: 'Another WorkPlanner action is still running. Please try again.', retryable: true } });
            return;
          }
          var res;
          try { res = server[name].apply(null, args); } catch (e) { if (failure) failure(e); return; }
          if (success) success(JSON.parse(JSON.stringify(res)));
        }, 120);
      };
    });
    return r;
  }
  window.google = { script: { run: runner(null, null) } };
})();
