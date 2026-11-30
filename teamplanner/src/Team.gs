/**
 * TeamPlanner OS 2027 — Team.gs
 * Team roster management (owner only). There must always be at least one ACTIVE ADMIN.
 * Deactivation takes effect on the person's next request (AUTH-6).
 */

function activeAdminCount_(ss) {
  return loadTab_(ss, 'TeamMembers').rows.filter(function (r) { return !r.deleted_at && r.status === 'ACTIVE' && r.role === 'ADMIN'; }).length;
}

function findMemberOrFail_(ss, memberId) {
  var m = loadTab_(ss, 'TeamMembers').byId[String(memberId || '')];
  if (!m || m.deleted_at) fail_(ERR.NOT_FOUND, 'Team member not found.');
  return m;
}

function validateMemberInput_(ss, input, existing) {
  var errors = {};
  var email = normalizeEmail_(input.email);
  var name = cleanText_(input.displayName, 80);
  var shortName = cleanText_(input.shortName, 20);
  var unit = cleanText_(input.unit, 80);
  var role = String(input.role || '');
  if (!emailDomainAllowed_(email, allowedDomainsFrom_(settingsMap_(ss)))) errors.email = 'Enter a gov.my email address (for example name@moh.gov.my).';
  if (!name) errors.displayName = 'Enter a display name.';
  if (ROLES.indexOf(role) === -1 || role === 'TEAM_LEADER') errors.role = 'Choose Admin, Member or Viewer.';
  var dup = loadTab_(ss, 'TeamMembers').rows.filter(function (r) {
    return !r.deleted_at && normalizeEmail_(r.email) === email && (!existing || r.member_id !== existing.member_id);
  })[0];
  if (email && dup) errors.email = 'This email is already on the team list.';
  if (Object.keys(errors).length) fail_(dup && Object.keys(errors).length === 1 ? ERR.DUPLICATE : ERR.VALIDATION, 'Please check the highlighted fields.', { fields: errors });
  return { email: email, display_name: name, short_name: shortName || initials_(name), unit: unit, role: role };
}

var OP_SAVE_MEMBER = {
  bumps: true,
  handler: function (ss, me, p, rid) {
    requireCan_(me, ACTIONS.ADMIN);
    var input = p.member || {};
    var now = nowIso_();
    if (input.memberId) {
      var m = findMemberOrFail_(ss, input.memberId);
      checkVersion_(m, input.expectedVersion, function (r) { return memberView_(r, true); });
      var v = validateMemberInput_(ss, input, m);
      if (m.role === 'ADMIN' && v.role !== 'ADMIN' && m.status === 'ACTIVE' && activeAdminCount_(ss) <= 1) {
        fail_(ERR.VALIDATION, 'TeamPlanner needs at least one active Admin. Add another Admin first.');
      }
      var before = { email: m.email, display_name: m.display_name, role: m.role, unit: m.unit };
      Object.keys(v).forEach(function (k) { m[k] = v[k]; });
      m.updated_at = now; m.updated_by = me.member_id; m.row_version = Number(m.row_version || 0) + 1;
      updateRow_(ss, 'TeamMembers', m);
      auditLog_(ss, me.member_id, 'MEMBER_UPDATED', 'MEMBER', m.member_id, 'Team member updated: ' + m.display_name,
        { role: [before.role, m.role], display_name: [before.display_name, m.display_name], unit: [before.unit, m.unit], email_changed: before.email !== m.email }, rid);
      return { data: { member: memberView_(m, true) }, entityId: m.member_id };
    }
    var nv = validateMemberInput_(ss, input, null);
    var count = loadTab_(ss, 'TeamMembers').rows.length;
    var row = {
      member_id: Utilities.getUuid(), email: nv.email, display_name: nv.display_name, short_name: nv.short_name, role: nv.role, unit: nv.unit,
      status: 'ACTIVE', avatar_color: AVATAR_COLORS[count % AVATAR_COLORS.length],
      created_at: now, created_by: me.member_id, updated_at: now, updated_by: me.member_id, row_version: 1
    };
    appendRows_(ss, 'TeamMembers', [row]);
    auditLog_(ss, me.member_id, 'MEMBER_ADDED', 'MEMBER', row.member_id, 'Team member added: ' + row.display_name + ' (' + row.role + ')', null, rid);
    return { data: { member: memberView_(row, true) }, entityId: row.member_id };
  }
};

var OP_SET_MEMBER_STATUS = {
  bumps: true,
  handler: function (ss, me, p, rid) {
    requireCan_(me, ACTIONS.ADMIN);
    var status = String(p.status || '');
    if (['ACTIVE', 'INACTIVE', 'REJECTED'].indexOf(status) === -1) fail_(ERR.VALIDATION, 'Unknown status.');
    var m = findMemberOrFail_(ss, p.memberId);
    checkVersion_(m, p.expectedVersion, function (r) { return memberView_(r, true); });
    if (m.status === status) return { data: { member: memberView_(m, true) }, entityId: m.member_id };
    if (status === 'INACTIVE' && m.role === 'ADMIN' && activeAdminCount_(ss) <= 1) {
      fail_(ERR.VALIDATION, 'You are the only active Admin. Add another Admin before deactivating this account.');
    }
    var now = nowIso_();
    if (status === 'REJECTED' && m.status !== 'PENDING') fail_(ERR.VALIDATION, 'Only a waiting registration can be rejected. Use Deactivate instead.');
    m.status = status;
    m.deactivated_at = status === 'INACTIVE' ? now : '';
    m.deactivated_by = status === 'INACTIVE' ? me.member_id : '';
    m.updated_at = now; m.updated_by = me.member_id; m.row_version = Number(m.row_version || 0) + 1;
    updateRow_(ss, 'TeamMembers', m);
    var was = String(m.status);
    var action = status === 'INACTIVE' ? 'MEMBER_DEACTIVATED' : status === 'REJECTED' ? 'REGISTRATION_REJECTED' : was === 'PENDING' ? 'REGISTRATION_APPROVED' : 'MEMBER_REACTIVATED';
    auditLog_(ss, me.member_id, action, 'MEMBER', m.member_id, action.replace(/_/g, ' ').toLowerCase() + ': ' + m.display_name, { status: [was, status] }, rid);
    return { data: { member: memberView_(m, true) }, entityId: m.member_id };
  }
};

/**
 * Self-registration (owner requirement 30 Nov 2026): a signed-in gov.my person who is not on the roster asks
 * for access. A PENDING row is added; nothing is visible to them until the owner approves (status ACTIVE),
 * either with Approve in Team Management or by choosing ACTIVE in the master sheet's status drop-down.
 * Runs in the Writer (as the owner) with the token-verified email; never trusts an email from the client.
 */
function executeRegister_(email, p, requestId) {
  var rid = requireRequestId_(requestId);
  var e = normalizeEmail_(email);
  var ss = openDb_();
  return withLock_(function () {
    var settings = settingsMap_(ss);
    if (!emailDomainAllowed_(e, allowedDomainsFrom_(settings))) fail_(ERR.NOT_AUTHORISED, 'TeamPlanner is only for government (gov.my) Google accounts.', { registration: 'NOT_ELIGIBLE' });
    var existing = rosterRowForEmail_(ss, e);
    if (existing) {
      var st = String(existing.status).toUpperCase().trim();
      if (st === 'PENDING') return { registration: 'PENDING', email: e, displayName: existing.display_name };
      if (st === 'ACTIVE') return { registration: 'ACTIVE', email: e, displayName: existing.display_name };
      fail_(ERR.NOT_AUTHORISED, 'Please contact the team leader about your access.', { registration: st === 'REJECTED' ? 'REJECTED' : 'INACTIVE' });
    }
    if (String(settings.registration_open || 'TRUE').toUpperCase() !== 'TRUE') fail_(ERR.NOT_AUTHORISED, 'Registration is closed. Please contact the team leader.', { registration: 'CLOSED' });
    var name = cleanText_(p.displayName, 80);
    var unit = cleanText_(p.unit, 80);
    if (name.length < 2) fail_(ERR.VALIDATION, 'Please enter your name.', { fields: { displayName: 'Please enter your name.' } });
    var pending = loadTab_(ss, 'TeamMembers').rows.filter(function (r) { return String(r.status) === 'PENDING'; }).length;
    if (pending >= MAX_PENDING_REGISTRATIONS) fail_(ERR.QUOTA, 'Too many registrations are waiting. Please try again later.');
    var now = nowIso_();
    var row = {
      member_id: Utilities.getUuid(), email: e, display_name: name, short_name: initials_(name), role: 'MEMBER', unit: unit,
      status: 'PENDING', avatar_color: AVATAR_COLORS[loadTab_(ss, 'TeamMembers').rows.length % AVATAR_COLORS.length],
      created_at: now, created_by: '', updated_at: now, updated_by: '', row_version: 1
    };
    appendRows_(ss, 'TeamMembers', [row]);
    auditLog_(ss, row.member_id, 'REGISTRATION_REQUESTED', 'MEMBER', row.member_id, 'Registration requested: ' + name, null, rid);
    bumpDataVersion_(ss, '');
    return { registration: 'PENDING', email: e, displayName: name };
  });
}

/**
 * The owner may add people by typing a row straight into the master sheet's TeamMembers tab
 * (email, display_name, role, status). Such rows have no member_id, row_version or avatar colour.
 * Before any operation, the Writer (as the owner) fills in what is missing. It never changes a status or role
 * the owner typed, except to default a blank role to MEMBER. Cheap when nothing is missing (one cached read).
 */
function repairRosterRows_(ss) {
  var needs = function (r) {
    return r.email && (!r.member_id || !r.display_name || !r.role || r.row_version === '' || !r.short_name || !r.avatar_color || normalizeEmail_(r.email) !== r.email);
  };
  if (!loadTab_(ss, 'TeamMembers').rows.some(needs)) return 0;
  return withLock_(function () {
    var tab = loadTab_(ss, 'TeamMembers');
    var fixed = 0;
    var now = nowIso_();
    tab.rows.forEach(function (r, i) {
      if (!needs(r)) return;
      var email = normalizeEmail_(r.email);
      r.email = email;
      if (!r.member_id) r.member_id = Utilities.getUuid();
      if (!r.display_name) r.display_name = cleanText_(email.split('@')[0].replace(/[._-]+/g, ' '), 80);
      if (!r.role) r.role = 'MEMBER';
      r.role = String(r.role).toUpperCase().trim();
      r.status = String(r.status || 'PENDING').toUpperCase().trim();
      if (!r.short_name) r.short_name = initials_(r.display_name);
      if (!r.avatar_color) r.avatar_color = AVATAR_COLORS[i % AVATAR_COLORS.length];
      if (r.row_version === '' || r.row_version === undefined) r.row_version = 1;
      if (!r.created_at) r.created_at = now;
      r.updated_at = now;
      updateRow_(ss, 'TeamMembers', r);
      tab.byId[r.member_id] = r;
      auditLog_(ss, '', 'MEMBER_ROW_COMPLETED', 'MEMBER', r.member_id, 'Row added in the master sheet completed for ' + r.display_name, null, '');
      fixed++;
    });
    return fixed;
  });
}
