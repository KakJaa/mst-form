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
    if (['ACTIVE', 'INACTIVE'].indexOf(status) === -1) fail_(ERR.VALIDATION, 'Unknown status.');
    var m = findMemberOrFail_(ss, p.memberId);
    checkVersion_(m, p.expectedVersion, function (r) { return memberView_(r, true); });
    if (m.status === status) return { data: { member: memberView_(m, true) }, entityId: m.member_id };
    if (status === 'INACTIVE' && m.role === 'ADMIN' && activeAdminCount_(ss) <= 1) {
      fail_(ERR.VALIDATION, 'You are the only active Admin. Add another Admin before deactivating this account.');
    }
    var now = nowIso_();
    m.status = status;
    m.deactivated_at = status === 'INACTIVE' ? now : '';
    m.deactivated_by = status === 'INACTIVE' ? me.member_id : '';
    m.updated_at = now; m.updated_by = me.member_id; m.row_version = Number(m.row_version || 0) + 1;
    updateRow_(ss, 'TeamMembers', m);
    auditLog_(ss, me.member_id, status === 'INACTIVE' ? 'MEMBER_DEACTIVATED' : 'MEMBER_REACTIVATED', 'MEMBER', m.member_id,
      (status === 'INACTIVE' ? 'Deactivated: ' : 'Reactivated: ') + m.display_name, null, rid);
    return { data: { member: memberView_(m, true) }, entityId: m.member_id };
  }
};
