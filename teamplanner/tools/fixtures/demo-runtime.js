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

  var fakes = module.exports.createGoogleFakes({ user: 'aina.rahman@example.test' });
  fakes.world.scriptProps.ALLOWED_DOMAINS = 'gov.my';
  var g = fakes.globals;
  var server = (function (Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, ContentService, CacheService, UrlFetchApp, ScriptApp, console) {
    /*__CODE_GS__*/
    return {/*__PUBLIC_FNS__*/};
  })(g.Drive, g.DriveApp, g.SpreadsheetApp, g.PropertiesService, g.Session, g.LockService, g.Utilities, g.HtmlService, g.ContentService, g.CacheService, g.UrlFetchApp, g.ScriptApp, g.console);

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
    b.textContent = 'DEMO PREVIEW — synthetic data only. This is not the live app.';
    b.style.cssText = 'position:sticky;top:0;z-index:9999;background:#1F1A1C;color:#FFFFFF;font:600 14px system-ui,sans-serif;padding:8px 16px;text-align:center';
    document.body.insertBefore(b, document.body.firstChild);
  });
})();
