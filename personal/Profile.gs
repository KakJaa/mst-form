/**
 * WorkPlanner — Profile.gs
 * Bootstrap payload and profile/preferences. Display name is a preference,
 * never proof of identity. Storage IDs never leave the server.
 */

var SETTINGS_FIELDS = Object.freeze(['displayName', 'theme', 'accent', 'style', 'selectedYear']);

function localNow_() {
  var now = new Date();
  return {
    date: Utilities.formatDate(now, APP.TIMEZONE, 'yyyy-MM-dd'),
    time: Utilities.formatDate(now, APP.TIMEZONE, 'HH:mm')
  };
}

function profileFromSettings_(settings, identity) {
  var year = parseInt(settings.selected_year, 10);
  var theme = THEMES.indexOf(settings.theme) !== -1 ? settings.theme : 'system';
  var accent = ACCENTS[settings.accent] ? settings.accent : 'forest';
  var style = STYLES.indexOf(settings.style) !== -1 ? settings.style : 'classic';
  var name = settings.display_name || '';
  return {
    displayName: name,
    initials: initialsFor_(name),
    email: identity.email,
    theme: theme,
    accent: accent,
    style: style,
    selectedYear: isFinite(year) ? year : APP.DEFAULT_YEAR,
    weekStart: settings.week_start || APP.WEEK_START,
    timezone: settings.timezone || APP.TIMEZONE,
    settingsVersion: parseInt(settings.settings_version, 10) || 1
  };
}



/** Bootstrap before storage exists: identity-only, no workspace access. */
function bootstrapOnboarding_(identity) {
  var now = localNow_();
  return {
    state: 'needs_onboarding',
    provisionState: provisionState_(),
    identity: { email: identity.email },
    today: now.date,
    defaults: {
      selectedYear: APP.DEFAULT_YEAR, theme: 'system', accent: 'forest',
      starterTags: [], categories: DEFAULT_CATEGORIES.map(function (c) { return c.name; })
    },
    accents: ACCENTS,
    styles: STYLES,
    app: { name: APP.NAME, tagline: APP.TAGLINE, version: APP.VERSION }
  };
}

function bootstrapReady_(ctx) {
  var now = localNow_();
  var tasks = readAll_(openTable_(ctx.ss, 'Tasks'));
  var myTasks = null;
  try { myTasks = listMyTasks_(ctx, {}); } catch (e) { myTasks = null; } // home page data in the same round trip
  return {
    myTasks: myTasks,
    runningTimer: (function () { try { return runningTimer_(ctx.ss, timeNow_().getTime()); } catch (e) { return null; } })(),
    state: 'ready',
    identity: { email: ctx.identity.email },
    profile: profileFromSettings_(ctx.settings, ctx.identity),
    today: now.date,
    nowTime: now.time,
    categories: listCategories_(ctx, { includeArchived: true }),
    tags: listTags_(ctx, {}),
    venues: recentVenues_(ctx.ss),
    migration: migrationStatus_(ctx.ss),
    workspace: {
      schemaVersion: parseInt(ctx.settings.schema_version, 10) || null,
      provisionedAt: ctx.settings.provisioned_at || null,
      taskCount: tasks.filter(isMyTaskRow_).length
    },
    accents: ACCENTS,
    styles: STYLES,
    app: { name: APP.NAME, tagline: APP.TAGLINE, version: APP.VERSION, edition: 'Work Management Edition' }
  };
}

/** Distinct recent venues from tasks + activities (suggestions). */
function recentVenues_(ss) {
  var rows = [];
  ['Activities', 'Tasks'].forEach(function (tab) { try { rows = rows.concat(readAll_(openTable_(ss, tab))); } catch (e) { /* ignore */ } });
  var seen = {}, out = [];
  rows.sort(function (a, b) { return (a.updated_at || '') < (b.updated_at || '') ? 1 : -1; }).forEach(function (r) {
    var v = String(r.venue || '').trim(); var k = v.toLowerCase();
    if (v && !seen[k] && out.length < 40) { seen[k] = true; out.push(v); }
  });
  return out;
}

/** Validate a settings change (pure; unit-tested). Only provided fields change. */
function validateSettingsPatch_(input) {
  var p = whitelist_(input, SETTINGS_FIELDS, 'Settings');
  var out = {};
  if ('displayName' in p) out.display_name = cleanText_(p.displayName, { label: 'Display name', required: true, max: LIMITS.DISPLAY_NAME });
  if ('theme' in p) out.theme = oneOf_(p.theme, THEMES, 'Theme');
  if ('accent' in p) out.accent = oneOf_(p.accent, Object.keys(ACCENTS), 'Accent');
  if ('style' in p) out.style = oneOf_(p.style, STYLES, 'Layout colours');
  if ('selectedYear' in p) out.selected_year = String(intInRange_(p.selectedYear, APP.MIN_YEAR, APP.MAX_YEAR, 'Planning year'));
  if (!Object.keys(out).length) fail_(ERR.VALIDATION, 'Nothing to save.');
  return out;
}

function saveSettings_(ctx, input, requestId, expectedVersion) {
  var patch = validateSettingsPatch_(input);
  var expected = intInRange_(expectedVersion, 1, 1e9, 'Settings version');
  return withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'saveSettings', { patch: patch, expected: expected }, function () {
      var current = readSettings_(ctx.ss);
      var version = parseInt(current.settings_version, 10) || 1;
      if (version !== expected) {
        fail_(ERR.CONFLICT, 'Your settings were changed in another window. Reload to see the latest version.');
      }
      patch.settings_version = String(version + 1);
      writeSettings_(ctx.ss, patch);
      var profile = profileFromSettings_(readSettings_(ctx.ss), ctx.identity);
      return { entityId: 'settings', result: profile };
    });
  });
}

/** Privacy check shown in Settings (reports sharing; never changes it). Kept off the startup path for speed. */
function privacyStatus_() {
  var props = userProps_();
  return {
    workbookSharing: sharingStatus_(props.getProperty(USER_PROP.SPREADSHEET_ID)),
    documentsSharing: sharingStatus_(props.getProperty(USER_PROP.DOCUMENTS_FOLDER_ID))
  };
}
function getPrivacyStatus() { return respond_(null, function () { requireWorkspace_(); return privacyStatus_(); }); }
