/**
 * LifePlanner OS — Profile.gs
 * Bootstrap payload and profile/preferences. Display name is a preference,
 * never proof of identity. Storage IDs never leave the server.
 */

var SETTINGS_FIELDS = Object.freeze(['displayName', 'theme', 'accent', 'selectedYear']);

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
  var name = settings.display_name || '';
  return {
    displayName: name,
    initials: initialsFor_(name),
    email: identity.email,
    theme: theme,
    accent: accent,
    selectedYear: isFinite(year) ? year : APP.DEFAULT_YEAR,
    weekStart: settings.week_start || APP.WEEK_START,
    timezone: settings.timezone || APP.TIMEZONE,
    settingsVersion: parseInt(settings.settings_version, 10) || 1
  };
}

function listCategories_(ss) {
  return readAll_(openTable_(ss, 'Categories'))
    .filter(function (c) { return c.active; })
    .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); })
    .map(function (c) { return { id: c.category_id, name: c.name, icon: c.icon, color: c.color }; });
}

function listActiveTags_(ss) {
  return readAll_(openTable_(ss, 'Tags'))
    .filter(function (t) { return t.active && !t.archived_at && !t.merged_into_tag_id; })
    .sort(function (a, b) { return a.normalized_name < b.normalized_name ? -1 : 1; })
    .map(function (t) { return { id: t.tag_id, name: t.name, color: t.color }; });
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
      starterTags: STARTER_TAGS.slice(), categories: DEFAULT_CATEGORIES.map(function (c) { return c.name; })
    },
    accents: ACCENTS,
    app: { name: APP.NAME, tagline: APP.TAGLINE, version: APP.VERSION }
  };
}

function bootstrapReady_(ctx) {
  var now = localNow_();
  var tasks = readAll_(openTable_(ctx.ss, 'Tasks'));
  var props = userProps_();
  var wbSharing = 'unknown';
  var docsSharing = 'unknown';
  try { wbSharing = sharingStatus_(DriveApp.getFileById(props.getProperty(USER_PROP.SPREADSHEET_ID))); } catch (e) { /* reported as unknown */ }
  try { docsSharing = sharingStatus_(DriveApp.getFolderById(props.getProperty(USER_PROP.DOCUMENTS_FOLDER_ID))); } catch (e) { /* reported as unknown */ }
  return {
    state: 'ready',
    identity: { email: ctx.identity.email },
    profile: profileFromSettings_(ctx.settings, ctx.identity),
    today: now.date,
    nowTime: now.time,
    categories: listCategories_(ctx.ss),
    tags: listActiveTags_(ctx.ss),
    summary: summarizeTasks_(tasks, now.date, now.time, localDateOf_),
    todayItems: todaysItems_(tasks, now.date),
    workspace: {
      schemaVersion: parseInt(ctx.settings.schema_version, 10) || null,
      provisionedAt: ctx.settings.provisioned_at || null,
      workbookSharing: wbSharing,
      documentsSharing: docsSharing,
      taskCount: tasks.length
    },
    accents: ACCENTS,
    app: { name: APP.NAME, tagline: APP.TAGLINE, version: APP.VERSION }
  };
}

/** Validate a settings change (pure; unit-tested). Only provided fields change. */
function validateSettingsPatch_(input) {
  var p = whitelist_(input, SETTINGS_FIELDS, 'Settings');
  var out = {};
  if ('displayName' in p) out.display_name = cleanText_(p.displayName, { label: 'Display name', required: true, max: LIMITS.DISPLAY_NAME });
  if ('theme' in p) out.theme = oneOf_(p.theme, THEMES, 'Theme');
  if ('accent' in p) out.accent = oneOf_(p.accent, Object.keys(ACCENTS), 'Accent');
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
