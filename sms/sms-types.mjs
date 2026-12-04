// SMS Phase-1 data shapes and schema validators.
// Phase-1 collections are top-level documents:
// /users/{userId} identity store (Phase-1 role field)
// /classes/{classId} class rosters
// /subjects/{subjectId} subject catalog entries
// /attendance/{attendanceId} one attendance record
// /grades/{gradeId} one graded score
// Existing per-role collections (/students, /teachers, /parents, /admins) are
// left untouched for Phase 1.

import { gradeFromPercent } from './grading.mjs';

// Phase-1 identity roles (auth uid keyed docs).
export const ROLES = ['admin', 'teacher', 'student', 'parent'];

// Attendance states a teacher can record for a student in a class.
export const ATTENDANCE_STATUSES = ['present', 'absent', 'tardy', 'leave'];

// Letter bands of the single American grading authority (Task 1).
export const GRADE_LETTERS = ['A', 'B', 'C', 'F'];

function isNonEmptyString(value) {
 return typeof value === 'string' && value.length > 0;
}

function isIsoTimestamp(value) {
 return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function isValidRole(role) {
 return typeof role === 'string' && ROLES.includes(role);
}

export function isValidAttendanceStatus(status) {
 return typeof status === 'string' && ATTENDANCE_STATUSES.includes(status);
}

/**
 * Phase-1 user identity doc:
 * { user_id, email, role, display_name?, created_at? }
 */
export function isValidUser(user) {
 if (!user || typeof user !== 'object') return false;
 if (!isNonEmptyString(user.user_id)) return false;
 if (typeof user.email !== 'string' || user.email.length === 0) return false;
 if (!isValidRole(user.role)) return false;
 if (user.display_name != null && typeof user.display_name !== 'string') return false;
 if (user.created_at != null && !isIsoTimestamp(user.created_at)) return false;
 return true;
}

/**
 * Phase-1 grade doc:
 * { student_id, teacher_id?, subject_id?, score_percent, letter, passed, level,
 * term?, graded_by, graded_at }
 * `letter` / `passed` / `level` are denormalized from Task 1's gradeFromPercent
 * and must agree with `score_percent` (single authority).
 */
export function isValidGrade(grade) {
 if (!grade || typeof grade !== 'object') return false;
 if (!isNonEmptyString(grade.student_id)) return false;
 if (typeof grade.score_percent !== 'number' || !Number.isFinite(grade.score_percent)) return false;
 if (grade.score_percent < 0 || grade.score_percent > 100) return false;
 if (typeof grade.letter !== 'string' || !GRADE_LETTERS.includes(grade.letter)) return false;
 if (typeof grade.passed !== 'boolean') return false;
 if (typeof grade.level !== 'string' || !GRADE_LETTERS.includes(grade.level)) return false;
 if (!isNonEmptyString(grade.graded_by)) return false;
 if (!isIsoTimestamp(grade.graded_at)) return false;
 if (grade.teacher_id != null && !isNonEmptyString(grade.teacher_id)) return false;
 if (grade.subject_id != null && !isNonEmptyString(grade.subject_id)) return false;
 if (grade.term != null && typeof grade.term !== 'string') return false;

 const authoritative = gradeFromPercent(grade.score_percent);
 return grade.letter === authoritative.letter
 && grade.passed === authoritative.passed
 && grade.level === authoritative.level;
}

/**
 * Phase-1 attendance doc:
 * { student_id, class_id, status, teacher_id, recorded_by, taken_at }
 */
export function isValidAttendance(attendance) {
 if (!attendance || typeof attendance !== 'object') return false;
 if (!isNonEmptyString(attendance.student_id)) return false;
 if (!isNonEmptyString(attendance.class_id)) return false;
 if (!isValidAttendanceStatus(attendance.status)) return false;
 if (!isNonEmptyString(attendance.teacher_id)) return false;
 if (!isNonEmptyString(attendance.recorded_by)) return false;
 if (!isIsoTimestamp(attendance.taken_at)) return false;
 return true;
}

/**
 * Phase-1 class doc (default shape):
 * { class_id, name, subject_id, teacher_id, grade_level?, room?, student_ids? }
 */
export function isValidClass(cls) {
 if (!cls || typeof cls !== 'object') return false;
 if (!isNonEmptyString(cls.class_id)) return false;
 if (!isNonEmptyString(cls.name)) return false;
 if (!isNonEmptyString(cls.subject_id)) return false;
 if (!isNonEmptyString(cls.teacher_id)) return false;
 if (cls.grade_level != null && typeof cls.grade_level !== 'string') return false;
 if (cls.room != null && typeof cls.room !== 'string') return false;
 if (cls.student_ids != null && !Array.isArray(cls.student_ids)) return false;
 return true;
}

/**
 * Phase-1 subject doc (default shape):
 * { subject_id, name, description? }
 */
export function isValidSubject(subject) {
 if (!subject || typeof subject !== 'object') return false;
 if (!isNonEmptyString(subject.subject_id)) return false;
 if (!isNonEmptyString(subject.name)) return false;
 if (subject.description != null && typeof subject.description !== 'string') return false;
 return true;
}

// ---------------------------------------------------------------------------
// Additive staff/teacher onboarding + school shapes (no change to grades,
// no `class_id` grade shape, no grading authority change; existing records
// remain valid). No secrets. Roles are the Phase-1 `ROLES`.
// ---------------------------------------------------------------------------

// Staff lifecycle statuses. `status` defaults to 'active' in app/onboarding.mjs.
export const STAFF_STATUSES = ['active', 'invited', 'inactive', 'suspended', 'archived'];

/**
 * Additive teacher doc (staff onboarding):
 * { teacher_id, name, subject_id?, school_id?, uid?, email?, role?='teacher',
 *   status?='active', employment?, pay?, created_at?, updated_at? }
 * `teacher_id` (school id) ↔ optional `uid` (auth id); distinct; `uid!==teacher_id` allowed; no `teacher_id`/`uid` mismatch rejection; no duplicate `uid`.
 * role='teacher'; subject_id NOT forced (existing records stay valid).
 */
export function isValidTeacher(teacher) {
 if (!teacher || typeof teacher !== 'object') return false;
 if (!isNonEmptyString(teacher.teacher_id)) return false;
 if (!isNonEmptyString(teacher.name)) return false;
 if (teacher.subject_id != null && !isNonEmptyString(teacher.subject_id)) return false;
 if (teacher.school_id != null && !isNonEmptyString(teacher.school_id)) return false;
 if (teacher.uid != null && !isNonEmptyString(teacher.uid)) return false;
 if (teacher.email != null && (typeof teacher.email !== 'string' || teacher.email.length === 0)) return false;
 if (teacher.role != null && !isValidRole(teacher.role)) return false;
 if (teacher.status != null && !STAFF_STATUSES.includes(teacher.status)) return false;
 if (teacher.employment != null && typeof teacher.employment !== 'string') return false;
 // pay: optional money scalar; numeric-only; finite; no negative; matches onboarding round2 output. No string money path.
 if (teacher.pay != null && !(typeof teacher.pay === 'number' && Number.isFinite(teacher.pay) && teacher.pay >= 0)) return false;
 if (teacher.created_at != null && !isIsoTimestamp(teacher.created_at)) return false;
 if (teacher.updated_at != null && !isIsoTimestamp(teacher.updated_at)) return false;
 return true;
}

// Staff onboarding schema validator alias (delegates shape checks; app/onboarding.validateStaff is authoritative).
export function isValidStaff(staff) { return isValidTeacher(staff); }

/**
 * Additive school/organization doc:
 * { school_id, name, created_at? }. `school_id` optional on records.
 */
export function isValidSchool(school) {
 if (!school || typeof school !== 'object') return false;
 if (!isNonEmptyString(school.school_id)) return false;
 if (!isNonEmptyString(school.name)) return false;
 if (school.created_at != null && !isIsoTimestamp(school.created_at)) return false;
 return true;
}
