// Pacific Atlantic School Management System — roster management service.
//
// Adds/removes students and classes for one school. Only the school account
// may change its roster; class rosters are kept in sync atomically. Ids are
// globally unique and never reused.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { canManageUsers } from './school-accounts.mjs';
import { assignStudentIds } from './school-enrollment-import.mjs';
import { isValidClass } from '../sms/sms-types.mjs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { recordGrade } from './gradebook-service.mjs';

const slug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function requireSchoolActor(actor) {
  // Allow school accounts and local desktop admin (local-only, no client role claim).
  const localAdmin = actor && actor.role === 'admin' && !actor.account_kind && (actor.uid === 'local-admin' || !actor.school_id);
  if (!localAdmin && !canManageUsers(actor)) throw new EnrollmentError('permission-denied', 'school account required');
}
function requireOwnSchool(actor, record) {
  if (!actor?.school_id) return; // local desktop admin: no school scoping
  if (record.school_id && record.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'record is not in your school');
}

async function uniqueId(tx, collection, base, reserved) {
  let candidate = base || 'item';
  let n = 1;
  while (reserved.has(candidate) || (await tx.get(collection, candidate))) { n += 1; candidate = `${base}-${n}`; }
  reserved.add(candidate);
  return candidate;
}

export async function addStudent({ actor, store, name, class_id = '', grade_level = '', now = () => new Date().toISOString() } = {}) {
  requireSchoolActor(actor);
  const studentName = String(name ?? '').trim();
  if (!studentName) throw new EnrollmentError('invalid-argument', 'student name required');
  return store.runTransaction(async (tx) => {
    let cls = null;
    if (class_id) {
      cls = await tx.get('classes', class_id);
      if (!cls) throw new EnrollmentError('not-found', `class ${class_id} not found`);
      requireOwnSchool(actor, cls);
    }
    const existing = await tx.list('students');
    const [withId] = assignStudentIds([{ name: studentName }], { prefix: 'STU', existing: existing.map((s) => s.student_id) });
    const record = { student_id: withId.student_id, name: studentName, class_id: cls ? class_id : '', grade_level: String(grade_level ?? ''), school_id: actor.school_id, uid: '', created_at: now(), created_by: actor.user_id || '' };
    await tx.put('students', record.student_id, record);
    if (cls) await tx.update('classes', class_id, { student_ids: [...(Array.isArray(cls.student_ids) ? cls.student_ids : []), record.student_id] });
    return { status: 'created', student_id: record.student_id, class_id: record.class_id };
  });
}

export async function removeStudent({ actor, store, student_id } = {}) {
  requireSchoolActor(actor);
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');
  return store.runTransaction(async (tx) => {
    const student = await tx.get('students', student_id);
    if (!student) throw new EnrollmentError('not-found', `student ${student_id} not found`);
    requireOwnSchool(actor, student);
    if (student.class_id) {
      const cls = await tx.get('classes', student.class_id);
      if (cls) await tx.update('classes', student.class_id, { student_ids: (Array.isArray(cls.student_ids) ? cls.student_ids : []).filter((id) => id !== student_id) });
    }
    await tx.remove('students', student_id);
    return { status: 'removed', student_id };
  });
}

export async function addClass({ actor, store, name, grade_level = '', homeroom_teacher = '', subject_id = 'general', now = () => new Date().toISOString() } = {}) {
  requireSchoolActor(actor);
  const className = String(name ?? '').trim();
  if (!className) throw new EnrollmentError('invalid-argument', 'class name required');
  return store.runTransaction(async (tx) => {
    const reserved = new Set();
    const class_id = await uniqueId(tx, 'classes', slug(className), reserved);
    let teacher_id = '';
    if (homeroom_teacher) {
      const teachers = await tx.list('teachers');
      const match = teachers.find((t) => t.school_id === actor.school_id && String(t.name).toLowerCase() === String(homeroom_teacher).toLowerCase());
      teacher_id = match ? match.teacher_id : '';
    }
    const record = { class_id, name: className, subject_id: String(subject_id || 'general'), teacher_id, grade_level: String(grade_level ?? ''), room: '', school_id: actor.school_id, student_ids: [], created_at: now() };
    await tx.put('classes', class_id, record);
    return { status: 'created', class_id, teacher_id };
  });
}

// List students for PASMS-integrated exports (school-scoped). PASMS is system of record.
export async function listRosterStudents({ actor, store, db = null, class_id = '' } = {}) {
  requireSchoolActor(actor);
  let rows = [];
  if (store && typeof store.list === 'function') {
    rows = await store.list('students');
  } else if (db && typeof db.collection === 'function') {
    const snap = await db.collection('students').get();
    rows = (snap.docs || []).map((d) => ({ id: d.id, ...(d.data?.() || {}) }));
  } else {
    throw new EnrollmentError('invalid-argument', 'store or db required');
  }
  return rows
    .filter((s) => {
      if (!s) return false;
      if (!actor?.school_id) return true; // local desktop admin: no school scope
      return s.school_id === actor.school_id;
    })
    .filter((s) => !class_id || s.class_id === class_id)
    .map((s) => ({
      student_id: s.student_id || s.id || '',
      student_name: s.name || s.student_name || '',
      grade_level: s.grade_level || s.grade || '',
      class_id: s.class_id || '',
      section: s.section || '',
    }))
    .sort((a, b) => String(a.student_id).localeCompare(String(b.student_id)));
}

// PASMS-HANDOFF: Pedalion roster import contract pedalion.pasms.roster-import.v1
export async function exportPedalionRoster({ actor, store, db = null, class_id = '', term_id = '', now = () => new Date().toISOString() } = {}) {
  requireSchoolActor(actor);
  const students = await listRosterStudents({ actor, store, db, class_id });
  return {
    schema: 'pedalion.pasms.roster-import.v1',
    exported_at: now(),
    source_app: 'PASMS',
    pasms_system_of_record: 'PASMS',
    school_id: actor.school_id || '',
    class_id: class_id || '',
    term_id: term_id || '',
    students,
  };
}

// PASMS-HANDOFF: validate/import Pedalion assignment export (pedalion.pasms.assignment-export.v1).
export async function validatePedalionAssignmentExport({ actor, store, db = null, payload } = {}) {
  requireSchoolActor(actor);
  if (!payload || typeof payload !== 'object') throw new EnrollmentError('invalid-argument', 'payload required');
  if (payload.schema !== 'pedalion.pasms.assignment-export.v1') throw new EnrollmentError('invalid-argument', 'schema must be pedalion.pasms.assignment-export.v1');
  if (!Array.isArray(payload.assignments)) throw new EnrollmentError('invalid-argument', 'assignments must be an array');
  const known = new Set((await listRosterStudents({ actor, store, db })).map((s) => s.student_id));
  const rows = payload.assignments.map((a, i) => {
    if (!a || typeof a !== 'object') return { index: i, ok: false, error: 'assignment must be object' };
    const student_id = a.student_id || null;
    const ok = Boolean(a.assignment_id || a.worksheet_id) && (!student_id || known.has(student_id));
    return { index: i, ok, assignment_id: a.assignment_id || null, worksheet_id: a.worksheet_id || null, student_id, known_in_pasms: student_id ? known.has(student_id) : null, error: ok ? null : 'missing id or unknown student_id' };
  });
  return { status: rows.every((r) => r.ok) ? 'validated' : 'validated_with_errors', total: rows.length, accepted: rows.filter((r) => r.ok).length, rows };
}

// PASMS-HANDOFF: import (validate + persist) Pedalion assignment export.
// PASMS remains system of record; accepted rows are stored as import records (no silent overwrite).
export async function importPedalionAssignments({ actor, store, db = null, payload, now = () => new Date().toISOString() } = {}) {
  const validated = await validatePedalionAssignmentExport({ actor, store, db, payload });
  const assignments = Array.isArray(payload?.assignments) ? payload.assignments : [];
  let persisted = 0;
  let skipped_existing = 0;
  const persist_rows = [];

  for (const row of validated.rows) {
    if (!row.ok) { persist_rows.push({ ...row, persisted: false, reason: 'not_accepted' }); continue; }
    const src = assignments[row.index] || {};
    const record_id = String(src.assignment_id || src.worksheet_id || `row-${row.index}`) + '__' + String(src.student_id || 'no-student');
    const record = {
      import_id: record_id,
      schema: 'pedalion.pasms.assignment-import-record.v1',
      source_app: 'Pedalion',
      pasms_system_of_record: 'PASMS',
      school_id: actor.school_id || '',
      assignment_id: src.assignment_id || src.worksheet_id || null,
      worksheet_id: src.worksheet_id || null,
      student_id: src.student_id || null,
      class_id: src.class_id || null,
      subject: src.subject || null,
      grade_level: src.grade_level || null,
      status: src.status || 'assigned',
      score_percent: typeof src.score_percent === 'number' ? src.score_percent : null,
      imported_at: now(),
      imported_by: actor.user_id || actor.uid || 'local-admin',
    };

    let existing = null;
    if (store && typeof store.getDoc === 'function') existing = await store.getDoc('pedalion_assignment_imports', record_id);
    else if (store && typeof store.get === 'function') existing = await store.get('pedalion_assignment_imports', record_id);
    else if (store && typeof store.list === 'function') existing = (await store.list('pedalion_assignment_imports')).find(r => r?.import_id === record_id || r?.id === record_id) || null;
    else if (db && typeof db.collection === 'function') {
      const doc = await db.collection('pedalion_assignment_imports').doc(record_id).get();
      existing = doc && doc.exists ? (doc.data?.() || { id: record_id }) : null;
    }

    if (existing) { skipped_existing += 1; persist_rows.push({ ...row, persisted: false, reason: 'already_imported' }); continue; }

    if (store && typeof store.runTransaction === 'function') {
      await store.runTransaction(async (tx) => { await tx.put('pedalion_assignment_imports', record_id, record); });
    } else if (store && typeof store.put === 'function') {
      await store.put('pedalion_assignment_imports', record_id, record);
    } else if (db && typeof db.collection === 'function') {
      await db.collection('pedalion_assignment_imports').doc(record_id).set(record);
    } else {
      throw new EnrollmentError('invalid-argument', 'store or db required');
    }
    persisted += 1;

    // Optional gradebook submission: only when score_percent is numeric and required mapping exists.
    // PASMS is system of record; grading goes through PASMS grading authority/server-side checks.
    let grade_result = null;
    const score = typeof src.score_percent === 'number' ? src.score_percent : null;
    if (score !== null && src.student_id) {
      try {
        if (db && typeof db.collection === 'function' && src.class_id) {
          const gradeStore = createGradeStore({ db, now });
          grade_result = await gradeStore.submitGrade({
            student_id: String(src.student_id),
            class_id: String(src.class_id),
            score_percent: score,
            subject_id: src.subject || src.subject_id || undefined,
            term: src.term || undefined,
          }, actor);
        } else if (store && typeof store.runTransaction === 'function' && actor?.school_id) {
          grade_result = await recordGrade({
            actor,
            store,
            student_id: String(src.student_id),
            subject_id: String(src.subject || src.subject_id || 'general'),
            score_percent: score,
            term: String(src.term || ''),
            now,
          });
        } else {
          grade_result = { skipped: true, reason: 'missing_class_or_store_context' };
        }
      } catch (e) {
        grade_result = { error: e?.message || String(e) };
      }
    } else {
      grade_result = { skipped: true, reason: score === null ? 'no_score_percent' : 'missing_student_id' };
    }

    persist_rows.push({ ...row, persisted: true, grade: grade_result });
  }

  return { ...validated, status: validated.rows.every((r) => r.ok) ? 'imported' : 'imported_with_errors', persisted, skipped_existing, rows: persist_rows };
}
