// Pacific Atlantic School Management System — server-side role checks.
//
// `can(actor, action, resource) -> boolean`. DEFAULT DENY: anything not
// explicitly granted is refused. Roles are exactly `ROLES`
// (admin/teacher/student/parent). No `administration` alias.
//
// SECURITY: `actor` is ALWAYS constructed server-side in the app layer
// (Electron main: `{ uid: 'local-admin', role: 'admin' }`; trusted Firebase
// resolves role from /users). A role claimed by the client — in `resource`,
// in request `data`, in extra fields, or in `__proto__`/`constructor` — is
// NEVER read and can NEVER elevate. No real-auth claim: this is not SSO/MFA;
// trusted Firebase is a separate scaffold not wired into Electron.
//
// No secrets. No payment. No grading authority here (single grading authority
// is sms/grading.mjs; grade rules live in sms/sms-store.mjs).

import { ROLES as SMS_ROLES } from '../sms/sms-types.mjs';

export const ROLES = SMS_ROLES;

// canonical action -> { roles[] }. Anything absent is denied.
const PERMISSIONS = Object.assign(Object.create(null), {
 // ---- onboarding / administration (staff + schools): server-side admin only ----
 admin: { roles: ['admin'] },
 'student.create': { roles: ['admin'] },
 'student.update': { roles: ['admin'] },
 'student.delete': { roles: ['admin'] },
 'class.create': { roles: ['admin'] },
 'class.update': { roles: ['admin'] },
 'class.delete': { roles: ['admin'] },
 'roster.update': { roles: ['admin'] },
 'parent.create': { roles: ['admin'] },
 'parent.update': { roles: ['admin'] },
 'parent.delete': { roles: ['admin'] },
 'staff.admin': { roles: ['admin'] },
 'staff.create': { roles: ['admin'] },
 'staff.update': { roles: ['admin'] },
 'staff.delete': { roles: ['admin'] },
 'teacher.create': { roles: ['admin'] },
 'teacher.update': { roles: ['admin'] },
 'school.create': { roles: ['admin'] },
 'school.update': { roles: ['admin'] },
 'school.delete': { roles: ['admin'] },
 'user.create': { roles: ['admin'] },
 'user.update': { roles: ['admin'] },
 'user.delete': { roles: ['admin'] },
 onboarding: { roles: ['admin'] },

 // ---- finance / payroll: server-side admin only; NO payment processing ----
 // (parent/student/teacher never read/write finance; 'parent cannot finance')
 finance: { roles: ['admin'] },
 'finance.read': { roles: ['admin'] },
 'finance.write': { roles: ['admin'] },
 'payroll.read': { roles: ['admin'] },
 'payroll.write': { roles: ['admin'] },
 // ---- Task 5 trusted server-only collections (/finance,/payroll,/staff_attendance,/audit,/organizations) ----
 // server-only trusted backend (firebase-admin / Electron main); admin only; NO payment; NO tax;
 // verified actor; server-side role; no client-claimed role. `can` default-deny still applies.
 'staff_attendance.read': { roles: ['admin'] },
 'staff_attendance.write': { roles: ['admin'] },
 'audit.read': { roles: ['admin'] },
 'audit.write': { roles: ['admin'] },
 'organizations.read': { roles: ['admin'] },
 'organizations.write': { roles: ['admin'] },
 'period.read': { roles: ['admin'] },
 'period.write': { roles: ['admin'] },
 'periods.read': { roles: ['admin'] },
 'periods.write': { roles: ['admin'] },
 'reconciliation.read': { roles: ['admin'] },
 'export.read': { roles: ['admin'] },
 'exportData': { roles: ['admin'] },
 'sms:exportData': { roles: ['admin'] },
 'sms:exportPayroll': { roles: ['admin'] },
 'sms:exportGradebook': { roles: ['admin'] },
 'sms:exportBackup': { roles: ['admin'] },
 // reconciliation IPC name
 'sms:getReconciliation': { roles: ['admin'] },
 'getReconciliation': { roles: ['admin'] },

 // ---- attendance / messaging / exports ----
 'attendance.read': { roles: ['admin'] },
 'attendance.write': { roles: ['admin'] },
 'attendance.takeClass': { roles: ['admin', 'teacher'] },
 'attendance.scan': { roles: ['admin', 'teacher'] },
 'attendance.mode': { roles: ['admin', 'teacher'] },
 'message.send': { roles: ['admin'] },
 'message.read': { roles: ['admin'] },
 'backup.export': { roles: ['admin'] },
 'gradebook.export': { roles: ['admin'] },
 'template.read': { roles: ['admin'] },

 // ---- grades: mirrors sms/sms-store roles; grading itself untouched ----
 'grade.submit': { roles: ['admin', 'teacher'] },
 'grade.read': { roles: ['admin', 'teacher', 'student', 'parent'] },
 // analytics: scoped server-side per role (admin all; teacher own; student self; parent own)
 'analytics.read': { roles: ['admin', 'teacher', 'student', 'parent'] },
 // portal: role-scoped read-only view; parent data limited to the server-linked child
 'portal.read': { roles: ['admin', 'teacher', 'student', 'parent'] },
});

// accepted spellings -> canonical action. Unknown -> denied.
const ACTION_ALIASES = Object.assign(Object.create(null), {
 // onboarding IPC names
 createTeacher: 'teacher.create',
 'sms:createTeacher': 'teacher.create',
 createStaff: 'staff.create',
 'sms:createStaff': 'staff.create',
 createSchool: 'school.create',
 'sms:createSchool': 'school.create',
 // admin synonyms
 'admin.all': 'admin',
 // finance IPC names
 getFinance: 'finance.read',
 'sms:getFinance': 'finance.read',
 createFinance: 'finance.write',
 'sms:createFinance': 'finance.write',
 'sms:createExpense': 'finance.write',
 'sms:createVendor': 'finance.write',
 'sms:recordTuitionPayment': 'finance.write',
 getPayroll: 'payroll.read',
 'sms:getPayroll': 'payroll.read',
 calculatePay: 'payroll.write',
 'sms:calculatePay': 'payroll.write',
 // Task 5 trusted / reconciliation / export IPC names
 getReconciliation: 'finance.read',
 'sms:getReconciliation': 'finance.read',
 exportData: 'admin',
 'sms:exportData': 'admin',
 importSpreadsheet: 'admin',
 'sms:importSpreadsheet': 'admin',
 getStaffAttendance: 'staff_attendance.read',
 'sms:getStaffAttendance': 'staff_attendance.read',
 staffCheckIn: 'staff_attendance.write',
 'sms:staffCheckIn': 'staff_attendance.write',
 'recordTuitionPayment': 'finance.write',
 staffCheckOut: 'staff_attendance.write',
 'sms:staffCheckOut': 'staff_attendance.write',
 getOrganizations: 'organizations.read',
 'sms:getOrganizations': 'organizations.read',
 // student/class/parent/roster/attendance/message/export IPC names
 createStudent: 'student.create',
 'sms:createStudent': 'student.create',
 createClass: 'class.create',
 'sms:createClass': 'class.create',
 createParent: 'parent.create',
 'sms:createParent': 'parent.create',
 updateRoster: 'roster.update',
 'sms:updateRoster': 'roster.update',
 createAttendance: 'attendance.write',
 'sms:createAttendance': 'attendance.write',
 getAttendance: 'attendance.read',
 'sms:getAttendance': 'attendance.read',
 takeClassAttendance: 'attendance.takeClass',
 'sms:takeClassAttendance': 'attendance.takeClass',
 attendanceScan: 'attendance.scan',
 'sms:attendanceScan': 'attendance.scan',
 setAttendanceMode: 'attendance.mode',
 'sms:setAttendanceMode': 'attendance.mode',
 sendMessage: 'message.send',
 'sms:sendMessage': 'message.send',
 getMessages: 'message.read',
 'sms:getMessages': 'message.read',
 exportBackup: 'backup.export',
 'sms:exportBackup': 'backup.export',
 exportGradebook: 'gradebook.export',
 'sms:exportGradebook': 'gradebook.export',
 // periods persisted PERIOD_STATUSES
 setPeriodStatus: 'period.write',
 'sms:setPeriodStatus': 'period.write',
 closePeriod: 'period.write',
 'sms:closePeriod': 'period.write',
 getPeriods: 'period.read',
 'sms:getPeriods': 'period.read',
 'sms:staffTemplateXlsx': 'template.read',
 // grade IPC names
 submitGrade: 'grade.submit',
 'sms:submitGrade': 'grade.submit',
 getGrades: 'grade.read',
 'sms:getGrades': 'grade.read',
 // analytics IPC name
 getAnalytics: 'analytics.read',
 'sms:getAnalytics': 'analytics.read',
});

function hasOwn(obj, key) {
 return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Server-side authorization check. Default deny.
 * @param {{uid?: string, role?: string}} actor caller identity built SERVER-SIDE
 * @param {string} action canonical action or known alias (e.g. 'staff.create', 'school.create', 'finance.read', 'admin')
 * @param {*} resource target (optional; junk never widens access; no client role read here)
 * @returns {boolean}
 */
export function can(actor, action, resource) {
 try {
  // actor must be a real server-set object with an OWN, valid `role`
  if (actor === null || typeof actor !== 'object' || Array.isArray(actor)) return false;
  if (!hasOwn(actor, 'role')) return false;
  const role = actor.role;
  if (typeof role !== 'string' || !ROLES.includes(role)) return false; // unknown role denied (no case/space folding, no aliases)

  const act = typeof action === 'string' ? action.trim() : '';
  if (act.length === 0) return false; // default deny
  const canonical = hasOwn(ACTION_ALIASES, act) ? ACTION_ALIASES[act] : act;
  if (!hasOwn(PERMISSIONS, canonical)) return false; // unknown action denied; no wildcard/prefix escalation

  const rule = PERMISSIONS[canonical];
  if (!rule || !Array.isArray(rule.roles) || !rule.roles.includes(role)) return false;

  void resource; // resource never widens access in this safe subset
  return true;
 } catch {
  return false; // never throw; default deny
 }
}
