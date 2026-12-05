// Pacific Atlantic School Management System — staff/teacher onboarding schema.
//
// `validateStaff(input) -> { ok, value, errors }`; `slugId`; `normalizeStaff`.
// `createTeacher` / `createStaff` / `createSchool` build validated docs and
// enforce SERVER-SIDE role checks (app/roles.mjs `can`). The caller passes a
// server-built `actor`; a client-claimed role inside `input` is DATA, never
// the actor, and can never elevate. No real-auth claim.
//
// Schema is ADDITIVE: known optional fields added; existing records still
// valid. Flat scalars only (CSV/XLSX-safe; no nested cells). No `class_id`
// grade shape; grading untouched (single authority sms/grading.mjs).
// NO secrets (no passwords/tokens/keys/credentials/service-account), NO
// payment processing, NO tax calculation, NO disbursement.

import { ROLES, isValidRole, STAFF_STATUSES } from '../sms/sms-types.mjs';
import { can } from './roles.mjs';
import { safeDocId } from './referential-integrity.mjs';
import ExcelJS from 'exceljs';

export const STAFF_ROLES = ROLES;

// Staff onboarding template (CSV + XLSX same headers; flat scalar; no secrets; no class_id grade shape).
export const STAFF_TEMPLATE_COLS = ['teacher_id', 'name', 'subject_id', 'school_id', 'uid', 'email', 'role', 'status', 'employment', 'pay'];
export const STAFF_TEMPLATE_SAMPLE = ['', 'Jane Doe', 'general', 'pacific-atlantic', '', 'jane.doe@example.org', 'teacher', 'active', 'full-time', ''];

function csvEscape(v) { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

/** CSV staff template; header + one no-secret sample; same headers as XLSX. */
export function staffTemplateCsv() {
  return STAFF_TEMPLATE_COLS.join(',') + '\r\n' + STAFF_TEMPLATE_SAMPLE.map(csvEscape).join(',') + '\r\n';
}

/** XLSX staff template; same headers; flat scalar; no secrets; no class_id. */
export async function staffTemplateXlsx() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Pacific Atlantic School Management System';
  const ws = wb.addWorksheet('Staff');
  ws.columns = STAFF_TEMPLATE_COLS.map((header) => ({ header, key: header }));
  const row = {}; STAFF_TEMPLATE_COLS.forEach((c, i) => { row[c] = STAFF_TEMPLATE_SAMPLE[i] ?? ''; }); ws.addRow(row);
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export const STAFF_LEAST_PRIVILEGE_ROLE = 'teacher';

// known staff fields (everything else rejected for security; no secrets)
const STAFF_FIELDS = new Set([
 'teacher_id', 'staff_id', 'name', 'subject_id', 'school_id', 'uid', 'email',
 'role', 'status', 'employment', 'pay', 'created_at', 'updated_at',
]);

const SCHOOL_FIELDS = new Set(['school_id', 'name', 'created_at']);

// secret-looking keys are rejected outright; values are never echoed in errors.
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie/i;

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function hasOwn(obj, key) {
 return Object.prototype.hasOwnProperty.call(obj, key);
}

function own(obj, key) {
 return hasOwn(obj, key) ? obj[key] : undefined;
}

function isScalar(v) {
 return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

function isIsoTimestamp(value) {
 return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

/** URL/CSV/XLSX-safe slug id. Lowercase; runs of invalid chars -> '-'; trimmed. Empty in -> ''. */
export function slugId(value) {
 return String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '') // strip accents
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');
}

function nonEmptyString(v) {
 return typeof v === 'string' && v.trim().length > 0;
}

/**
 * Normalize a staff input into a flat-scalar doc with safe defaults.
 * Does NOT validate; pair with validateStaff. Never includes secrets/unknowns.
 */
export function normalizeStaff(input) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};

 const name = nonEmptyString(own(src, 'name')) ? own(src, 'name').trim() : '';

 // teacher_id: explicit (slugified) OR derived from name; uid is SEPARATE.
 const explicitId = nonEmptyString(own(src, 'teacher_id')) ? own(src, 'teacher_id')
  : (nonEmptyString(own(src, 'staff_id')) ? own(src, 'staff_id') : null);
 const teacher_id = safeDocId(explicitId != null ? explicitId : name);

 const out = { teacher_id, name, role: 'teacher', status: 'active' };

 const subject_id = slugId(own(src, 'subject_id'));
 if (subject_id) out.subject_id = subject_id;

 const school_id = safeDocId(own(src, 'school_id'));
 if (school_id && school_id !== 'id-unnamed') out.school_id = school_id;

 const uid = own(src, 'uid');
 if (nonEmptyString(uid)) out.uid = uid.trim(); // NOT slugified; distinct from teacher_id

 const email = own(src, 'email');
 if (nonEmptyString(email)) out.email = email.trim().toLowerCase();

 const role = own(src, 'role');
 if (role != null && role !== '' && isValidRole(role)) out.role = role; // invalid handled by validateStaff

 const status = own(src, 'status');
 if (nonEmptyString(status) && STAFF_STATUSES.includes(status.trim())) out.status = status.trim();

 const employment = own(src, 'employment');
 if (nonEmptyString(employment)) out.employment = employment.trim();

 const pay = own(src, 'pay');
 // money: numeric-only scalar; finite; no negative; round2. No string money path.
 if (typeof pay === 'number' && Number.isFinite(pay) && pay >= 0) out.pay = round2(pay);

 const created_at = own(src, 'created_at');
 if (nonEmptyString(created_at)) out.created_at = created_at.trim();
 const updated_at = own(src, 'updated_at');
 if (nonEmptyString(updated_at)) out.updated_at = updated_at.trim();

 return out;
}

/**
 * Validate staff onboarding input.
 * @returns {{ ok: boolean, value: object|null, errors: string[] }}
 */
export function validateStaff(input) {
 const errors = [];

 if (input === null || typeof input !== 'object' || Array.isArray(input)) {
  return { ok: false, value: null, errors: ['input must be a flat object'] };
 }

 // reject unknown fields + secret keys (no secrets; no nested injection); never echo values
 for (const key of Object.keys(input)) {
  if (SECRET_KEY_RE.test(key)) { errors.push(`secret field not allowed: ${key}`); continue; }
  if (!STAFF_FIELDS.has(key)) errors.push(`unknown field: ${key}`);
 }

 // flat scalars only (no nested objects/arrays; no `class_id`; no nested secrets)
 for (const key of Object.keys(input)) {
  if (!isScalar(input[key])) errors.push(`field ${key} must be a flat scalar`);
 }

 const name = own(input, 'name');
 if (!nonEmptyString(name)) errors.push('name required');

 // role: optional; must be a valid role; never trusts a client-claimed ACTOR role
 const role = own(input, 'role');
 if (role != null) { // absent/null -> default; empty/invalid string -> rejected
  if (typeof role !== 'string' || !isValidRole(role)) {
   errors.push(`invalid role (allowed: ${ROLES.join('|')})`);
  }
 }

 // status: optional; known staff status
 const status = own(input, 'status');
 if (status != null && status !== '') {
  if (typeof status !== 'string' || !STAFF_STATUSES.includes(status.trim())) {
   errors.push(`invalid status (allowed: ${STAFF_STATUSES.join('|')})`);
  }
 }

 // email: optional; basic shape when provided
 const email = own(input, 'email');
 if (email != null && email !== '') {
  if (typeof email !== 'string' || !email.includes('@') || email.trim() !== email || /\s/.test(email)) {
   errors.push('invalid email');
  }
 }

 // pay: optional money scalar; numeric-only; finite; no negative; round2. No string money path.
 const pay = own(input, 'pay');
 if (pay != null) {
  if (typeof pay !== 'number' || !Number.isFinite(pay) || pay < 0) {
   errors.push('pay must be a finite number >= 0');
  }
 }

 // timestamps: optional ISO
 for (const k of ['created_at', 'updated_at']) {
  const v = own(input, k);
  if (v != null && v !== '' && !isIsoTimestamp(v)) errors.push(`${k} must be an ISO timestamp`);
 }

 // uid / ids: no nesting (already scalar-checked); ids slugified in output
 const uid = own(input, 'uid');
 if (uid != null && uid !== '' && !nonEmptyString(uid)) errors.push('uid must be a non-empty string');

 if (errors.length > 0) return { ok: false, value: null, errors };

 const value = normalizeStaff(input);

 // teacher_id must survive slugification (no empty ids; no traversal)
 if (!value.teacher_id) return { ok: false, value: null, errors: ['teacher_id could not be derived; provide teacher_id or name'] };

 return { ok: true, value, errors: [] };
}

function assertServerAdmin(actor, action, what) {
 if (!can(actor, action, { type: what })) {
  throw new Error(`permission-denied: server-side admin required to ${what}`);
 }
}

function assertNoSecretsOrUnknown(data, allowed, what) {
 if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error(`invalid-argument: ${what} input must be a flat object`);
 for (const key of Object.keys(data)) {
  if (SECRET_KEY_RE.test(key)) throw new Error(`invalid-argument: secret field not allowed: ${key}`);
  if (!allowed.has(key)) throw new Error(`invalid-argument: unknown field: ${key}`);
  if (!isScalar(data[key])) throw new Error(`invalid-argument: field ${key} must be a flat scalar`);
 }
}

/**
 * Build a teacher doc (sms:createTeacher persists + returns this).
 * `role` is FORCED to 'teacher'; server-side admin actor required.
 * teacher_id ↔ optional uid are distinct; school_id optional; no secrets.
 */
export function createTeacher(input = {}, { actor = null, now = () => new Date().toISOString() } = {}) {
 assertServerAdmin(actor, 'teacher.create', 'create teacher');
 const v = validateStaff(input);
 if (!v.ok) throw new Error(`invalid-argument: ${v.errors.join('; ')}`);
 const t = { ...v.value };
 t.role = 'teacher'; // never trust client-claimed role; created teacher is role='teacher'
 if (!nonEmptyString(t.subject_id)) t.subject_id = 'general';
 if (!nonEmptyString(t.created_at)) t.created_at = now();
 if (!nonEmptyString(t.updated_at)) t.updated_at = t.created_at;
 return t;
}

/**
 * Build a staff doc (sms:createStaff; optional). Server-side admin actor required.
 * role validated; no secrets; no client actor.
 */
export function createStaff(input = {}, { actor = null, now = () => new Date().toISOString() } = {}) {
 assertServerAdmin(actor, 'staff.create', 'create staff');
 const v = validateStaff(input);
 if (!v.ok) throw new Error(`invalid-argument: ${v.errors.join('; ')}`);
 const s = { ...v.value };
 if (!nonEmptyString(s.subject_id)) s.subject_id = 'general';
 if (!nonEmptyString(s.created_at)) s.created_at = now();
 if (!nonEmptyString(s.updated_at)) s.updated_at = s.created_at;
 return s;
}

/**
 * Build a school doc (sms:createSchool). Server-side admin actor required.
 * school_id slugified from school_id ?? name; created_at set; no secrets; safe default id.
 */
export function createSchool(input = {}, { actor = null, now = () => new Date().toISOString() } = {}) {
 assertServerAdmin(actor, 'school.create', 'create school');
 const data = (input && typeof input === 'object') ? input : {};
 assertNoSecretsOrUnknown(data, SCHOOL_FIELDS, 'school');

 const name = own(data, 'name');
 if (!nonEmptyString(name)) throw new Error('invalid-argument: name required');
 const schoolName = name.trim();

 const school_id = safeDocId(nonEmptyString(own(data, 'school_id')) ? own(data, 'school_id') : schoolName);
 if (!school_id) throw new Error('invalid-argument: school_id could not be derived');

 const created_at = own(data, 'created_at');
 if (created_at != null && created_at !== '' && !isIsoTimestamp(created_at)) throw new Error('invalid-argument: created_at must be an ISO timestamp');

 return {
  school_id,
  name: schoolName,
  created_at: nonEmptyString(created_at) ? created_at.trim() : now(),
 };
}
