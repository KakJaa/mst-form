/**
 * TeamPlanner OS 2027 — Api.gs
 * Public endpoints (TP_06). Each one only forwards to the Writer via frontCall_ (Relay.gs).
 * The Front never opens the workbook: members have no access to it (owner decision, 30 Nov 2026).
 */

function api_bootstrap() { return frontCall_('BOOTSTRAP', {}, ''); }

function api_listMembers() { return frontCall_('LIST_MEMBERS', {}, ''); }

/** Self-registration: name and unit only. The email always comes from the person's verified Google sign-in. */
function api_register(payload) {
  var p = payload || {};
  return frontCall_('REGISTER', { displayName: p.displayName, unit: p.unit }, p.requestId);
}

function api_savePreferences(payload) {
  var p = payload || {};
  return frontCall_('SAVE_PREFERENCES', { themeId: p.themeId, density: p.density, landing: p.landing, dashboardMyWork: p.dashboardMyWork, expectedVersion: p.expectedVersion }, p.requestId);
}

function api_saveMember(payload) {
  var p = payload || {};
  var m = p.member || {};
  return frontCall_('SAVE_MEMBER', { member: { memberId: m.memberId, expectedVersion: m.expectedVersion, email: m.email, displayName: m.displayName, shortName: m.shortName, role: m.role, unit: m.unit } }, p.requestId);
}

function api_setMemberStatus(payload) {
  var p = payload || {};
  return frontCall_('SET_MEMBER_STATUS', { memberId: p.memberId, expectedVersion: p.expectedVersion, status: p.status }, p.requestId);
}

/* ---------------- read handlers (run in the Writer, as the owner) ---------------- */

function bootstrapHandler_(ss, me) {
  var settings = settingsMap_(ss);
  var isAdmin = me.role === 'ADMIN';
  return {
    me: memberView_(me, true),
    prefs: prefsView_(prefsRowFor_(ss, me.member_id), settings),
    settings: { dueSoonDays: Number(settings.due_soon_days || 7), maxUploadMb: Number(settings.max_upload_mb || 10), defaultTheme: settings.default_theme || DEFAULT_THEME },
    members: visibleMembers_(ss, isAdmin),
    categories: loadTab_(ss, 'Categories').rows.filter(function (r) { return !r.deleted_at && isTrue_(r.active); }).map(categoryView_)
      .sort(function (a, b) { return a.scope === b.scope ? a.name.localeCompare(b.name) : a.scope.localeCompare(b.scope); }),
    modules: MODULES,
    themes: THEMES,
    can: {
      admin: can_(me, ACTIONS.ADMIN),
      createProgramme: can_(me, ACTIONS.CREATE_PROGRAMME),
      createMeeting: can_(me, ACTIONS.CREATE_MEETING),
      createSystem: can_(me, ACTIONS.CREATE_SYSTEM),
      createEvent: can_(me, ACTIONS.CREATE_EVENT),
      manageLibrary: can_(me, ACTIONS.MANAGE_LIBRARY)
    },
    app: { name: APP.NAME, version: APP.VERSION }
  };
}

function listMembersHandler_(ss, me) {
  var isAdmin = me.role === 'ADMIN';
  return { items: visibleMembers_(ss, isAdmin) };
}

/** The owner sees everyone, including waiting registrations; others see only ACTIVE and INACTIVE colleagues. */
function visibleMembers_(ss, isAdmin) {
  return loadTab_(ss, 'TeamMembers').rows.filter(function (r) {
    return !r.deleted_at && (isAdmin || ['ACTIVE', 'INACTIVE'].indexOf(String(r.status)) !== -1);
  }).map(function (r) { return memberView_(r, isAdmin); });
}

function categoryView_(r) {
  return { categoryId: r.category_id, scope: r.scope, name: r.name, color: r.color, icon: r.icon || '', isDefault: isTrue_(r.is_default) };
}
