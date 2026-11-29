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
  var server = (function (Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, console) {
    /*__CODE_GS__*/
    return { getBootstrap: getBootstrap, provisionWorkspace: provisionWorkspace, saveSettings: saveSettings,
      getOperationStatus: getOperationStatus, listTasks: listTasks, getTask: getTask, saveTask: saveTask,
      setTaskStatus: setTaskStatus, rescheduleTask: rescheduleTask, archiveTask: archiveTask, restoreTask: restoreTask };
  })(g.Drive, g.DriveApp, g.SpreadsheetApp, g.PropertiesService, g.Session, g.LockService, g.Utilities, g.HtmlService, g.console);

  /* ---- seed a ready workspace with fictional [DEMO] activities unless ?state=onboarding ---- */
  var mode = params.get('state') || 'ready';
  var failNext = params.get('fail') || '';
  if (mode === 'ready') {
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    var add = function (n) { var d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    var boot = server.provisionWorkspace({ displayName: 'Demo User', theme: params.get('theme') || 'light', accent: params.get('accent') || 'forest' }, window.crypto.randomUUID());
    var cat = function (n) { return boot.data.categories.filter(function (c) { return c.name === n; })[0].id; };
    [
      { title: '[DEMO] Morning walk', startDate: today, startTime: '06:30', endTime: '07:00', venue: 'Taman Tasik', categoryId: cat('Health & Fitness') },
      { title: '[DEMO] Monthly department meeting', itemType: 'event', startDate: today, startTime: '09:00', endTime: '11:00', venue: 'Meeting Room A', meetingUrl: 'https://meet.google.com/abc-defg-hij', categoryId: cat('Work'), priority: 'high' },
      { title: '[DEMO] Online course module 3', startDate: today, startTime: '20:30', endTime: '21:30', categoryId: cat('Learning') },
      { title: '[DEMO] Submit claim form', startDate: add(-2), categoryId: cat('Finance') },
      { title: '[DEMO] Official travel (fictional)', itemType: 'event', startDate: add(3), endDate: add(5), allDay: true, venue: 'Penang', categoryId: cat('Travel') },
      { title: '[DEMO] Read a book', unscheduled: true, categoryId: cat('Personal') }
    ].forEach(function (t) { server.saveTask(t, window.crypto.randomUUID()); });
    var walk = server.listTasks({ view: 'day', date: today }).data.items[0];
    server.setTaskStatus(walk.id, 'completed', { actualMinutes: 30 }, 1, window.crypto.randomUUID());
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
            if (success) success({ ok: false, error: { code: 'BUSY', message: 'Another LifePlanner action is still running. Please try again.', retryable: true } });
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
