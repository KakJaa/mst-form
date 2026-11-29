/* SYNTHETIC DEMO DATA — LOCAL PREVIEW ONLY. Fictional; never bundled into the Apps Script project.
 * Provides a mock google.script.run so the UI can be rendered and tested in a normal browser. */
(function () {
  'use strict';
  window.__LP_DEMO__ = true;
  var params = new URLSearchParams(location.search);
  var mode = params.get('state') || 'ready';
  var failNext = params.get('fail') || '';
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  var now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  var ACCENTS = { forest: '#456B55', teal: '#2F6764', plum: '#6B5A7E', clay: '#8A5A44' };
  var CATS = [
    ['Work', '#456B55'], ['Personal', '#7A8F6E'], ['Family', '#B07D62'], ['Learning', '#5B7896'], ['Health & Fitness', '#A3586B'],
    ['Finance', '#8A7A3D'], ['Spiritual', '#9A7AA8'], ['Creative Projects', '#C0855A'], ['Travel', '#3F7F86'], ['Home', '#6F6A5E']
  ].map(function (c, i) { return { id: 'demo-cat-' + i, name: c[0], icon: 'tag', color: c[1] }; });
  var TAGS = ['Meeting', 'Course', 'Audit', 'Research', 'Official Travel', 'Receipt', 'Certificate', 'Claim Pending', 'Online', 'Personal Project']
    .map(function (n, i) { return { id: 'demo-tag-' + i, name: n, color: '' }; });
  var profile = { displayName: 'Demo User', initials: 'DU', email: 'demo.user@example.com', theme: params.get('theme') || 'light',
    accent: params.get('accent') || 'forest', selectedYear: 2027, weekStart: 'monday', timezone: 'Asia/Kuala_Lumpur', settingsVersion: 1 };

  function readyPayload() {
    return {
      state: 'ready', identity: { email: profile.email }, profile: JSON.parse(JSON.stringify(profile)), today: today, nowTime: now,
      categories: CATS, tags: TAGS,
      summary: { dueToday: 3, completedToday: 1, overdue: 1, upcoming7: 4, unscheduled: 2, total: 9 },
      todayItems: [
        { id: 'd1', title: '[DEMO] Morning walk', itemType: 'task', status: 'completed', allDay: false, startTime: '06:30', endTime: '07:00', venue: 'Taman Tasik', categoryId: 'demo-cat-4', priority: 'normal' },
        { id: 'd2', title: '[DEMO] Monthly department meeting', itemType: 'event', status: 'pending', allDay: false, startTime: '09:00', endTime: '11:00', venue: 'Meeting Room A', categoryId: 'demo-cat-0', priority: 'high' },
        { id: 'd3', title: '[DEMO] Online course module 3', itemType: 'task', status: 'in_progress', allDay: false, startTime: '20:30', endTime: '21:30', venue: '', categoryId: 'demo-cat-3', priority: 'normal' }
      ],
      workspace: { schemaVersion: 1, provisionedAt: '2026-11-29T00:00:00.000Z', workbookSharing: 'private', documentsSharing: 'private', taskCount: 9 },
      accents: ACCENTS, app: { name: 'LifePlanner', tagline: 'Make time for what matters.', version: '0.1.0-sprint1 (demo)' }
    };
  }
  var handlers = {
    getBootstrap: function () {
      if (mode === 'onboarding') {
        return { state: 'needs_onboarding', provisionState: 'none', identity: { email: profile.email }, today: today,
          defaults: { selectedYear: 2027, theme: 'system', accent: 'forest', starterTags: TAGS.map(function (t) { return t.name; }), categories: CATS.map(function (c) { return c.name; }) },
          accents: ACCENTS, app: { name: 'LifePlanner', tagline: 'Make time for what matters.', version: 'demo' } };
      }
      return readyPayload();
    },
    provisionWorkspace: function (input) {
      if (failNext === 'provision') { failNext = ''; return { __error: { code: 'BUSY', message: 'Another LifePlanner action is still running. Please try again.', retryable: true } }; }
      profile.displayName = input.displayName; profile.initials = input.displayName.split(/\s+/).map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
      profile.theme = input.theme; profile.accent = input.accent; profile.selectedYear = input.selectedYear;
      mode = 'ready';
      return readyPayload();
    },
    saveSettings: function (patch, requestId, expected) {
      if (expected !== profile.settingsVersion) return { __error: { code: 'CONFLICT', message: 'Your settings were changed in another window. Reload to see the latest version.', retryable: false } };
      if ('displayName' in patch) { profile.displayName = patch.displayName; profile.initials = patch.displayName.split(/\s+/).map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase(); }
      ['theme', 'accent', 'selectedYear'].forEach(function (k) { if (k in patch) profile[k] = patch[k]; });
      profile.settingsVersion += 1;
      return JSON.parse(JSON.stringify(profile));
    }
  };
  function runner(success, failure) {
    var r = {
      withSuccessHandler: function (fn) { return runner(fn, failure); },
      withFailureHandler: function (fn) { return runner(success, fn); }
    };
    Object.keys(handlers).forEach(function (name) {
      r[name] = function () {
        var args = Array.prototype.slice.call(arguments);
        setTimeout(function () {
          var out = handlers[name].apply(null, JSON.parse(JSON.stringify(args)));
          var res = out && out.__error ? { ok: false, error: out.__error } : { ok: true, data: out };
          if (success) success(JSON.parse(JSON.stringify(res)));
        }, 250);
      };
    });
    return r;
  }
  window.google = { script: { run: runner(null, null) } };
})();
