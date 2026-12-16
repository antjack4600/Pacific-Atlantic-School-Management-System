// Pacific Atlantic School Management System — onboarding service (website).
//
// Staff onboarding for one school on the website: the staff CSV template, a
// dry-run preview, and an all-or-nothing import. The import creates a real
// person account for every teacher row (generated username + one-time
// password, hashed at rest) linked to the school account, the teacher record,
// and the ecosystem identity links. Only the school account may onboard.
// No secrets are accepted from the caller; the server assigns uid and password.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { normalizeStaff, validateStaff, staffTemplateCsv } from './onboarding.mjs';
import { provisionPersonAccounts, canManageUsers, secureRng } from './school-accounts.mjs';
import { syncIdentityLinks } from './identity-registry.mjs';
import { parseCsv } from './data-import.mjs';

export function staffTemplate() { return staffTemplateCsv(); }

function requireManager(actor) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!canManageUsers(actor)) throw new EnrollmentError('permission-denied', 'school account required');
}

export async function previewStaffCsv({ actor, store, csv } = {}) {
  requireManager(actor);
  if (typeof csv !== 'string' || !csv.trim()) throw new EnrollmentError('invalid-argument', 'csv required');
  const rows = parseCsv(csv);
  if (rows.length === 0) throw new EnrollmentError('invalid-argument', 'no data rows');

  const teachers = (await store.list('teachers')).filter((t) => t.school_id === actor.school_id);
  const existingTeacherIds = new Set(teachers.map((t) => String(t.teacher_id)));
  const seen = new Set();

  const out = rows.map((r, i) => {
    const errors = [];
    let norm = {};
    try { norm = normalizeStaff(r); } catch (e) { errors.push(String(e?.message || e)); }
    if (norm.uid) errors.push('uid is assigned by the server; leave it empty');
    if (norm.school_id && norm.school_id !== actor.school_id) errors.push('school_id must be your school');
    if (norm.role && norm.role !== 'teacher') errors.push('only teacher onboarding is supported on the website');
    const v = validateStaff({ ...norm, school_id: actor.school_id, role: 'teacher' });
    if (!v.ok) errors.push(...v.errors);
    const id = norm.teacher_id;
    if (id) {
      if (seen.has(id)) errors.push(`duplicate teacher_id in the file: ${id}`);
      seen.add(id);
      if (existingTeacherIds.has(id)) errors.push(`teacher_id already exists: ${id}`);
    }
    return { line: i + 2, teacher_id: id || '', name: norm.name || '', subject_id: norm.subject_id || '', ok: errors.length === 0, errors };
  });
  return { rows: out, valid: out.filter((r) => r.ok).length, errors: out.filter((r) => !r.ok).length, total: out.length };
}

export async function importStaffCsv({ actor, store, csv, rng = secureRng, makeUid = null, now = () => new Date() } = {}) {
  requireManager(actor);
  const preview = await previewStaffCsv({ actor, store, csv });
  const bad = preview.rows.filter((r) => !r.ok);
  if (bad.length) throw new EnrollmentError('invalid-argument', `no staff imported: ${bad.map((r) => `line ${r.line}: ${r.errors.join(', ')}`).slice(0, 5).join('; ')}`);
  const rows = preview.rows;

  return store.runTransaction(async (tx) => {
    const users = await tx.list('users');
    const created_at = now().toISOString();
    const provisioned = provisionPersonAccounts({
      actor,
      people: rows.map((r) => ({ first_name: r.name, role: 'teacher', enrolled_at: created_at })),
      existingUsernames: users.map((u) => u.username),
      rng,
      makeUid,
      now,
    });
    if (provisioned.errors.length) throw new EnrollmentError('invalid-argument', provisioned.errors.map((e) => e.error).join('; '));
    for (let i = 0; i < rows.length; i++) {
      const account = provisioned.accounts[i];
      await tx.put('users', account.user_id, account);
      await tx.put('teachers', rows[i].teacher_id, {
        teacher_id: rows[i].teacher_id,
        name: rows[i].name,
        subject_id: rows[i].subject_id || 'general',
        school_id: actor.school_id,
        uid: account.user_id,
        created_at,
      });
    }
    await syncIdentityLinks(tx, provisioned.accounts, { now: () => created_at });
    return {
      status: 'onboarded',
      added: rows.length,
      credentials: provisioned.credentials.map((c, i) => ({ name: rows[i].name, ...c })),
    };
  });
}
