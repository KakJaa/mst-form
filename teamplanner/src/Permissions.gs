/**
 * TeamPlanner OS 2027 — Permissions.gs
 * The single permission function (owner decision D-T04, TP_02 v1.1 §6):
 *   everyone views; a record is edited only by its PIC, its responsible person, or the owner (Admin).
 * Pure: takes a member and a record descriptor; no Google calls. Tested as a table.
 *
 * Record descriptors (ids are member_ids):
 *   PROGRAMME {pic}               TASK   {assignee, programmePic}
 *   MEETING   {pic}               ACTION {assignee, meetingPic}
 *   SYSTEM    {pic}               EVENT  {pic, member}
 */

var ACTIONS = {
  VIEW: 'VIEW', OWN_PREFS: 'OWN_PREFS',
  CREATE_PROGRAMME: 'CREATE_PROGRAMME', ADD_TASK: 'ADD_TASK', EDIT_PROGRAMME: 'EDIT_PROGRAMME',
  EDIT_TASK: 'EDIT_TASK', HANDOVER_TASK: 'HANDOVER_TASK', UPDATE_TASK_STATUS: 'UPDATE_TASK_STATUS', TASK_FILES: 'TASK_FILES',
  ARCHIVE_PROGRAMME: 'ARCHIVE_PROGRAMME', ARCHIVE_TASK: 'ARCHIVE_TASK',
  CREATE_MEETING: 'CREATE_MEETING', EDIT_MEETING: 'EDIT_MEETING', UPDATE_ACTION_STATUS: 'UPDATE_ACTION_STATUS',
  CREATE_SYSTEM: 'CREATE_SYSTEM', EDIT_SYSTEM: 'EDIT_SYSTEM',
  CREATE_EVENT: 'CREATE_EVENT', EDIT_EVENT: 'EDIT_EVENT',
  CHANGE_PIC: 'CHANGE_PIC', MANAGE_LIBRARY: 'MANAGE_LIBRARY', BULK: 'BULK', ADMIN: 'ADMIN'
};

var FORBIDDEN_MESSAGE = 'Only the PIC, the responsible person or the team leader can edit this.';

function can_(member, action, rec) {
  if (!member || String(member.status) !== 'ACTIVE') return false;
  var role = String(member.role);
  var me = member.member_id;
  var r = rec || {};
  if (action === ACTIONS.VIEW || action === ACTIONS.OWN_PREFS) return ROLES.indexOf(role) !== -1;
  if (role === 'ADMIN') return ACTIONS[action] === action;      // the owner may do every known action
  if (role !== 'MEMBER') return false;                           // VIEWER (and unassigned TEAM_LEADER in 1.0) are read-only
  var isPic = !!me && r.pic === me;
  switch (action) {
    case ACTIONS.EDIT_PROGRAMME: return isPic;
    case ACTIONS.EDIT_TASK:
    case ACTIONS.UPDATE_TASK_STATUS:
    case ACTIONS.TASK_FILES: return !!me && (r.assignee === me || r.programmePic === me);
    case ACTIONS.HANDOVER_TASK: return !!me && r.programmePic === me;
    case ACTIONS.CREATE_MEETING:
    case ACTIONS.CREATE_SYSTEM:
    case ACTIONS.CREATE_EVENT: return true;
    case ACTIONS.EDIT_MEETING:
    case ACTIONS.EDIT_SYSTEM: return isPic;
    case ACTIONS.UPDATE_ACTION_STATUS: return !!me && (r.assignee === me || r.meetingPic === me);
    case ACTIONS.EDIT_EVENT: return isPic || (!!me && r.member === me);
    default: return false;                                       // CREATE_PROGRAMME, ADD_TASK, ARCHIVE_*, CHANGE_PIC, MANAGE_LIBRARY, BULK, ADMIN
  }
}

function requireCan_(member, action, rec) {
  if (!can_(member, action, rec)) fail_(ERR.FORBIDDEN, action === ACTIONS.ADMIN ? 'Only the team leader can do this.' : FORBIDDEN_MESSAGE);
}
