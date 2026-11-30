/**
 * TeamPlanner OS 2027 — Api.gs
 * Public endpoints (TP_06). Each one is a thin wrapper: respond_ → identity → roster → service.
 * Reads run on the Front with the user's own (Viewer) access; writes go through gatewayWrite_.
 */

function api_bootstrap() {
  return respond_('', function (meta) {
    var email = frontIdentity_();
    var ss = openDb_();
    var me = memberForEmail_(ss, email);
    var settings = settingsMap_(ss);
    var isAdmin = me.role === 'ADMIN';
    meta.dataVersion = Number(settings.data_version || 0);
    return {
      me: memberView_(me, true),
      prefs: prefsView_(prefsRowFor_(ss, me.member_id), settings),
      settings: { dueSoonDays: Number(settings.due_soon_days || 7), maxUploadMb: Number(settings.max_upload_mb || 10), defaultTheme: settings.default_theme || DEFAULT_THEME },
      members: loadTab_(ss, 'TeamMembers').rows.filter(function (r) { return !r.deleted_at; }).map(function (r) { return memberView_(r, isAdmin); }),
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
  });
}

function api_listMembers() {
  return respond_('', function (meta) {
    var ss = openDb_();
    var me = memberForEmail_(ss, frontIdentity_());
    meta.dataVersion = dataVersion_(ss);
    var isAdmin = me.role === 'ADMIN';
    return { items: loadTab_(ss, 'TeamMembers').rows.filter(function (r) { return !r.deleted_at; }).map(function (r) { return memberView_(r, isAdmin); }) };
  });
}

function api_savePreferences(payload) {
  var p = payload || {};
  return respond_(p.requestId, function () {
    return gatewayWrite_('SAVE_PREFERENCES', { themeId: p.themeId, density: p.density, landing: p.landing, dashboardMyWork: p.dashboardMyWork, expectedVersion: p.expectedVersion }, p.requestId);
  });
}

function api_saveMember(payload) {
  var p = payload || {};
  return respond_(p.requestId, function () {
    var m = p.member || {};
    return gatewayWrite_('SAVE_MEMBER', { member: { memberId: m.memberId, expectedVersion: m.expectedVersion, email: m.email, displayName: m.displayName, shortName: m.shortName, role: m.role, unit: m.unit } }, p.requestId);
  });
}

function api_setMemberStatus(payload) {
  var p = payload || {};
  return respond_(p.requestId, function () {
    return gatewayWrite_('SET_MEMBER_STATUS', { memberId: p.memberId, expectedVersion: p.expectedVersion, status: p.status }, p.requestId);
  });
}

function categoryView_(r) {
  return { categoryId: r.category_id, scope: r.scope, name: r.name, color: r.color, icon: r.icon || '', isDefault: isTrue_(r.is_default) };
}
