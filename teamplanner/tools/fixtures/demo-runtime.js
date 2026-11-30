/* SYNTHETIC DEMO RUNTIME — LOCAL PREVIEW ONLY. Never bundled into the Apps Script project (WorkPlanner D-008 pattern).
 * Runs the REAL server code (deploy bundle Code.gs) against in-memory Google service fakes inside the
 * browser and exposes its public functions through a mock google.script.run. All data is fictional.
 * build-preview.js replaces the placeholders below. */
(function () {
  'use strict';
  window.__TP_DEMO__ = true;
  var params = new URLSearchParams(location.search);
  if (/^[A-E]$/.test(params.get('theme') || '')) document.documentElement.setAttribute('data-theme', params.get('theme'));

  function hex(n) { var b = new Uint8Array(n); window.crypto.getRandomValues(b); return Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join(''); }
  var cryptoShim = { randomUUID: function () { return window.crypto.randomUUID(); }, randomBytes: function (n) { var h = hex(n); return { toString: function () { return h; } }; } };
  var module = { exports: {} };
  (function (require, module, Buffer) {
    /*__GAS_FAKES__*/
  })(function () { return cryptoShim; }, module, { from: function (s) { return Array.prototype.map.call(unescape(encodeURIComponent(s)), function (c) { return c.charCodeAt(0); }); } });

  /* Fictional team (tests/fixtures/team.json). ?as=<key> shows the app as that person. */
  var TEAM = /*__TEAM__*/;
  var OWNER = TEAM[0].email;
  var fakes = module.exports.createGoogleFakes({ user: OWNER, ownerDomain: 'example.gov.my' });
  fakes.world.scriptProps.OWNER_EMAIL = OWNER;
  fakes.world.scriptProps.FIRST_ADMIN_NAME = TEAM[0].displayName;
  var g = fakes.globals;
  var server = (function (Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, ContentService, CacheService, UrlFetchApp, ScriptApp, console) {
    /*__CODE_GS__*/
    return {/*__PUBLIC_FNS__*/, __setup: setup, __doPost: doPost};
  })(g.Drive, g.DriveApp, g.SpreadsheetApp, g.PropertiesService, g.Session, g.LockService, g.Utilities, g.HtmlService, g.ContentService, g.CacheService, g.UrlFetchApp, g.ScriptApp, g.console);

  /* Seed: setup + fictional members. Mode B exactly as in production: the workbook is NOT shared with anyone;
     every call goes Front (as the person) -> Writer (as the owner) with a verified fake Google token. */
  var seed = server.__setup();
  if (!seed.ok) throw new Error('demo setup failed: ' + seed.error.message);
  var WRITER_URL = 'https://script.google.com/macros/s/DEMO-WRITER/exec';
  var writerDoPost = server.__doPost;   // kept privately; removed from the page-visible object below
  fakes.world.scriptProps.WRITER_URL = WRITER_URL;
  fakes.world.routes[WRITER_URL] = function (req) {
    var info = fakes.world.tokens[String(req.authorization || '').replace(/^Bearer\s+/i, '')];
    if (!info) return { code: 401, body: '<html>Sign in required</html>' };
    var prev = [fakes.world.currentUser, fakes.world.effectiveUser];
    fakes.world.currentUser = info.email; fakes.world.effectiveUser = OWNER;
    try { return { code: 200, body: writerDoPost({ postData: { contents: req.payload } }).getContent() }; }
    finally { fakes.world.currentUser = prev[0]; fakes.world.effectiveUser = prev[1]; }
  };
  var R = function () { return window.crypto.randomUUID(); };
  TEAM.slice(1).forEach(function (m) {
    var r = server.api_saveMember({ requestId: R(), member: { email: m.email, displayName: m.displayName, role: m.role } });
    if (!r.ok) throw new Error('demo seed failed: ' + r.error.message);
    if (m.status === 'INACTIVE') server.api_setMemberStatus({ requestId: R(), memberId: r.data.member.memberId, expectedVersion: 1, status: 'INACTIVE' });
  });
  /* One fictional registration waiting for approval, so the owner's Approve/Reject can be tried. */
  fakes.world.currentUser = 'hana.pending@hospital.example.gov.my';
  server.api_register({ requestId: R(), displayName: 'Hana Pending (fictional)', unit: 'Demo unit' });
  fakes.world.currentUser = OWNER;
  var as = (params.get('as') || '').toLowerCase();
  var who = TEAM.filter(function (m) { return as && m.email.indexOf(as) === 0; })[0];
  if (as === 'newcomer') who = { email: 'new.colleague@hospital.example.gov.my', displayName: 'a newcomer (not registered)' };
  if (who) fakes.world.currentUser = who.email;
  delete server.__setup; delete server.__doPost;

  function runner(ok, fail) {
    var api = {
      withSuccessHandler: function (f) { return runner(f, fail); },
      withFailureHandler: function (f) { return runner(ok, f); }
    };
    Object.keys(server).forEach(function (name) {
      api[name] = function () {
        var args = Array.prototype.slice.call(arguments).map(function (a) { return a === undefined ? a : JSON.parse(JSON.stringify(a)); });
        setTimeout(function () {
          try { var r = server[name].apply(null, args); if (ok) ok(r === undefined ? r : JSON.parse(JSON.stringify(r))); }
          catch (e) { if (fail) fail(e); }
        }, 150);
      };
    });
    return api;
  }
  window.google = { script: { run: runner(null, null) } };

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('div');
    b.setAttribute('role', 'note');
    b.id = 'tp-demo-banner';
    b.textContent = 'DEMO PREVIEW — fictional people and synthetic data only. Not the live app. Viewing as: ' + (who ? who.displayName : TEAM[0].displayName);
    b.style.cssText = 'position:sticky;top:0;z-index:9999;background:#1F1A1C;color:#FFFFFF;font:600 14px system-ui,sans-serif;padding:8px 16px;text-align:center';
    document.body.insertBefore(b, document.body.firstChild);
  });
})();
