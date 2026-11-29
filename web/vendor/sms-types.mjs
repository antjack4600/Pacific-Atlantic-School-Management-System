// SMS Phase-1 data shapes and schema validators.
// Phase-1 collections are top-level documents:
//   /users/{userId}         identity store (Phase-1 role field)
//   /classes/{classId}      class rosters
//   /subjects/{subjectId}   subject catalog entries
//   /attendance/{attendanceId}  one attendance record
//   /grades/{gradeId}       one graded score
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
 *   term?, graded_by, graded_at }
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
