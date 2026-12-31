// Data import for migration onto Pacific Atlantic School Management System.
// Parse CSV + XLSX (via exceljs) -> normalized, VALIDATED records. No secrets. No external send.
// Grading: single American authority (sms/grading.mjs); caller letter/passed/level IGNORED + re-derived; isValidGrade.
// `Points Scored`/`Points Given` (reference spreadsheet style) supported; never alters grading.
//
// Task 2 additive:
//  - IMPORT_TYPES += staff, teachers(keep), organizations, finance, payroll, staff_attendance, messages.
//  - `staff` uses Task1 app/onboarding.validateStaff; consumes school_id, teacher_id, uid, role, status;
//    role in ROLES; status in STAFF_STATUSES; no `class_id`; no client role elevation.
//  - `importSpreadsheetAtomic(type,fileName,buf,{db,backup,dryRun,mode})`:
//      parse -> validate ALL -> secret-scan -> referential checks (teacher_id) -> duplicate/no-overwrite ->
//      (dryRun: nothing) -> backup snapshot BEFORE write -> single db.transaction -> {dryRun,valid,errors,backupPath?,written}.
//    mode='reject-on-error' DEFAULT (any error -> no writes); mode='partial' ONLY explicit (valid written, errors reported;
//      still atomic; still no overwrite). Flat scalar CSV/XLSX; no nested cells; round2 money;
//      no negative except credit/refund. NO partial; NO silent; NO secrets.
import ExcelJS from 'exceljs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gradeFromPercent } from '../sms/grading.mjs';
import { isValidGrade, isValidClass, isValidAttendance, isValidSubject, isValidSchool, isValidRole, STAFF_STATUSES, ATTENDANCE_STATUSES, ROLES } from '../sms/sms-types.mjs';
import { validateStaff, slugId } from './onboarding.mjs';
import { calculatePay } from './payroll.mjs';
import { createMessage } from './messaging.mjs';
import { checkReferences, checkNoDuplicateUid, safeDocId } from './referential-integrity.mjs';
import { loadClosedPeriods } from './finance-period.mjs';

export const IMPORT_TYPES = [
  'students', 'classes', 'teachers', 'attendance', 'grades', 'subjects',       // existing
  'staff', 'organizations', 'finance', 'payroll', 'staff_attendance', 'messages', // Task 2 additive
  'behavioral_incidents', // Task 3: behavioral incident import
];

const APP_NAME = 'Pacific Atlantic School Management System';
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// secret-looking keys rejected outright; values never echoed in errors (no secrets).
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie/i;

const isScalar = (v) => v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const safeMsg = (e) => String(e?.message || e || 'error').slice(0, 500);

// --- CSV (RFC-4180) parse -> array of row objects keyed by header. ---
export function parseCsv(text) {
  const rows = [];
  let field = '', row = [], inQuotes = false;
  const s = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).filter((r) => r.some((c) => String(c).trim() !== '')).map((r) => {
    const o = {}; header.forEach((h, idx) => { o[h] = (r[idx] ?? '').toString().trim(); }); return o;
  });
}

// --- XLSX parse -> array of row objects keyed by header (first sheet; first row = header). ---
export async function parseXlsx(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headerRow = ws.getRow(1).values.slice(1).map((v) => String(v ?? '').trim());
  const out = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const vals = row.values.slice(1);
    const o = {}; headerRow.forEach((h, idx) => { o[h] = vals[idx] == null ? '' : (vals[idx] instanceof Date ? vals[idx].toISOString() : String(vals[idx]).trim()); });
    if (Object.values(o).some((v) => v !== '')) out.push(o);
  });
  return out;
}

export async function parseSpreadsheet(fileName, bufferOrText) {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.csv') || typeof bufferOrText === 'string') return parseCsv(typeof bufferOrText === 'string' ? bufferOrText : bufferOrText.toString('utf8'));
  // .xlsx / .xlsm
  return parseXlsx(Buffer.isBuffer(bufferOrText) ? bufferOrText : Buffer.from(bufferOrText));
}

const pick = (o, keys) => { for (const k of keys) { for (const key of Object.keys(o)) if (key.toLowerCase().replace(/\s+/g, '_') === k || key.toLowerCase() === k) { if (o[key] !== '' && o[key] != null) return String(o[key]); } } return null; };
const slug = (s) => String(s ?? '').trim().replace(/\s+/g, '-').toLowerCase();

// --- Task2: flat-scalar + no-secret + no-nested scan on raw rows. Never echoes values. ---
function scanRowSafety(row, line, errors) {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) { errors.push({ line, error: 'row must be a flat object of scalars' }); return; }
  for (const key of Object.keys(row)) {
    if (SECRET_KEY_RE.test(key)) { errors.push({ line, error: `secret field not allowed: ${key}` }); continue; }
    const v = row[key];
    if (!isScalar(v)) errors.push({ line, error: `field ${key} must be a flat scalar (no nested cells)` });
  }
}

// --- staff row normalization for CSV/XLSX (flat scalar known fields only; no secrets; no unknown). ---
const STAFF_FIELDS = new Set(['teacher_id', 'staff_id', 'name', 'subject_id', 'school_id', 'uid', 'email', 'role', 'status', 'employment', 'pay', 'created_at', 'updated_at']);
const STAFF_ALIASES = { full_name: 'name', teacher_name: 'name', staff_name: 'name', teacher_id_no: 'teacher_id', subject: 'subject_id' };
const normKey = (k) => String(k ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');

function normalizeStaffRow(r) {
  const src = (r && typeof r === 'object' && !Array.isArray(r)) ? r : {};
  const out = {};
  for (const key of Object.keys(src)) {
    const nk = normKey(key);
    if (SECRET_KEY_RE.test(key)) throw new Error(`secret field not allowed: ${key}`);
    const mapped = STAFF_ALIASES[nk] || nk;
    if (STAFF_FIELDS.has(mapped)) {
      const v = src[key];
      if (v == null || v === '') continue;                 // empty cell -> omit
      if (!isScalar(v)) throw new Error(`field ${key} must be a flat scalar`);
      // money `pay`: numeric-only; NO string money path (Task1 validateStaff). rejected below if string.
      out[mapped] = typeof v === 'string' ? v.trim() : v;
    } else if (nk !== '') {
      throw new Error(`unknown field: ${key}`);             // reject unknown for security
    }
  }
  return out;
}

// --- per-type known-field allowlists (unknown rejected for security; additive). ---
const ORG_FIELDS = new Set(['school_id', 'name', 'created_at']);
const FINANCE_FIELDS = new Set(['record_id', 'student_id', 'amount', 'type', 'category', 'term', 'note', 'recorded_at', 'school_id', 'party_type', 'party_id', 'invoice_id', 'vendor_id', 'staff_id', 'period', 'source', 'created_by', 'audit_id', 'account_tag', 'currency', 'linked_attendance_id', 'disbursement', 'tax_withholding']);
const FINANCE_TYPES = ['charge', 'payment', 'credit', 'refund'];
const PAYROLL_FIELDS = new Set(['payroll_id', 'staff_id', 'linked_attendance_ids', 'staff_name', 'pay_type', 'base_amount', 'hours', 'overtime_hours', 'overtime_rate', 'period_label', 'period_start', 'period_end', 'paid_at', 'school_id', 'approval_status', 'created_by', 'disbursement', 'tax_withholding']);
const STAFF_ATT_FIELDS = new Set(['attendance_id', 'staff_id', 'teacher_id', 'school_id', 'check_in_at', 'check_out_at', 'role', 'recorded_by', 'source']);
const MESSAGE_FIELDS = new Set(['message_id', 'from', 'to', 'body', 'kind', 'subject', 'student_id', 'created_at']);

function rejectUnknownScalars(r, allowed, what) {
  for (const key of Object.keys(r)) {
    if (SECRET_KEY_RE.test(key)) throw new Error(`secret field not allowed: ${key}`);
    if (!allowed.has(normKey(key))) throw new Error(`unknown field: ${key}`);   // reject unknown for security
    if (!isScalar(r[key])) throw new Error(`field ${key} must be a flat scalar`);
  }
}

function isIsoTimestamp(v) { return typeof v === 'string' && v.length > 0 && !Number.isNaN(Date.parse(v)); }
function numOrNull(v) { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : NaN; }

/** Normalize + validate rows for a type. Returns { type, valid[], errors[], total, imported }. Never prints secrets. */
export async function importRows(type, rows, opts = {}) {
  if (!IMPORT_TYPES.includes(type)) throw new Error(`unknown import type: ${type}`);
  const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  const valid = []; const errors = [];
  const input = Array.isArray(rows) ? rows : [];

  for (let i = 0; i < input.length; i++) {
    const r = input[i] || {};
    const line = i + 2; // header is row 1
    try {
      // global safety scan on raw row (secrets + no nested cells)
      const scanErrors = [];
      scanRowSafety(r, line, scanErrors);
      if (scanErrors.length) { errors.push(...scanErrors); continue; }

      if (type === 'students') {
        const id = pick(r, ['student_id', 'id', 'student id']) || slug(pick(r, ['name', 'student_name', 'full_name']) || '');
        const name = pick(r, ['name', 'student_name', 'full_name']);
        if (!id || !name) throw new Error('student_id/name required');
        valid.push({ student_id: safeDocId(id), name, grade_level: pick(r, ['grade_level', 'grade', 'grade level']) ?? undefined });
      } else if (type === 'teachers') {
        const id = pick(r, ['teacher_id', 'id', 'teacher id']) || slug(pick(r, ['name', 'teacher_name', 'full_name']) || '');
        const name = pick(r, ['name', 'teacher_name', 'full_name']);
        if (!id || !name) throw new Error('teacher_id/name required');
        const t = { teacher_id: safeDocId(id), name, subject_id: pick(r, ['subject_id', 'subject', 'subject id']) ?? undefined };
        // Task1 additive staff fields (optional; role/status validated; no secrets; no client elevation here)
        const school_id = safeDocId(pick(r, ['school_id', 'school', 'school id']) || '');
        if (school_id && school_id !== 'id-unnamed') t.school_id = school_id;
        const uid = pick(r, ['uid']); if (uid) t.uid = uid;
        const email = pick(r, ['email']); if (email) t.email = email.toLowerCase();
        const role = pick(r, ['role']);
        if (role != null) { if (!isValidRole(role)) throw new Error(`invalid role (allowed: ${ROLES.join('|')})`); t.role = role; }
        const status = pick(r, ['status']);
        if (status != null) { if (!STAFF_STATUSES.includes(status)) throw new Error(`invalid status (allowed: ${STAFF_STATUSES.join('|')})`); t.status = status; }
        const subj = pick(r, ['subject_id', 'subject', 'subject id']); if (subj && !t.subject_id) t.subject_id = safeDocId(subj);
        valid.push(t);
      } else if (type === 'staff') {
        // Task1 onboarding schema, authoritative. Flat scalar; no secrets; no unknown; role/status checked.
        const norm = normalizeStaffRow(r);
        const v = validateStaff(norm);
        if (!v.ok) throw new Error(v.errors.join('; '));
        valid.push(v.value);
      } else if (type === 'organizations') {
        rejectUnknownScalars(r, ORG_FIELDS, 'organization');
        const school_id = safeDocId(pick(r, ['school_id']) || pick(r, ['name']) || '');
        const name = pick(r, ['name']);
        if (!school_id || !name) throw new Error('school_id/name required');
        const org = { school_id, name, created_at: pick(r, ['created_at']) || now() };
        if (!isValidSchool(org)) throw new Error('invalid organization shape');
        valid.push(org);
      } else if (type === 'classes') {
        const class_id = safeDocId(pick(r, ['class_id', 'id', 'class id', 'class']) || pick(r, ['name', 'class_name']) || '');
        const name = pick(r, ['name', 'class_name', 'class']);
        const subject_id = pick(r, ['subject_id', 'subject', 'subject id']) || 'general';
        const teacher_id = pick(r, ['teacher_id', 'teacher', 'teacher id']) || '';
        if (!class_id || !name) throw new Error('class_id/name required');
        const student_ids = (pick(r, ['student_ids', 'students', 'roster']) || '').split(/[;|,]/).filter((s) => String(s ?? '').trim() !== '').map((s) => safeDocId(s)).filter((x) => x !== '' && x !== '__proto__' && x !== 'id-unnamed');
        const cls = { class_id, name, subject_id, teacher_id, grade_level: pick(r, ['grade_level', 'grade']) ?? undefined, room: pick(r, ['room']) ?? undefined, student_ids };
        if (!isValidClass(cls)) throw new Error('invalid class shape');
        valid.push(cls);
      } else if (type === 'attendance') {
        const status = (pick(r, ['status', 'attendance', 'present_absent']) || '').toLowerCase();
        const rec = {
          student_id: safeDocId(pick(r, ['student_id', 'student', 'student id']) || ''),
          class_id: safeDocId(pick(r, ['class_id', 'class', 'class id']) || ''),
          status,
          teacher_id: pick(r, ['teacher_id', 'teacher']) ? safeDocId(pick(r, ['teacher_id', 'teacher'])) : '',
          recorded_by: slug(pick(r, ['recorded_by', 'recorded by']) || pick(r, ['teacher_id', 'teacher']) || 'import'),
          taken_at: pick(r, ['taken_at', 'date', 'taken at', 'timestamp']) || now(),
        };
        if (!rec.student_id || !rec.class_id) throw new Error('student_id/class_id required');
        if (!ATTENDANCE_STATUSES.includes(status)) throw new Error(`status must be ${ATTENDANCE_STATUSES.join('|')}`);
        if (!isValidAttendance(rec)) throw new Error('invalid attendance shape');
        const att_id = pick(r, ['attendance_id', 'record_id']);
        if (att_id) rec.attendance_id = safeDocId(att_id); // additive; optional explicit id; no `__proto__`
        valid.push(rec);
      } else if (type === 'grades') {
        // score: explicit score_percent OR Points Scored / Points Given (reference spreadsheet style).
        let scoreRaw = pick(r, ['score_percent', 'score', 'percent', 'score %', 'percentage', 'grade_percent']);
        const scoredRaw = pick(r, ['points scored', 'points_scored', 'scored', 'points earned', 'points_earned']);
        const givenRaw = pick(r, ['points given', 'points_given', 'given', 'points possible', 'points_possible', 'total points', 'total_points']);
        let score;
        if (scoreRaw != null) { score = Number(scoreRaw); }
        else if (scoredRaw != null && givenRaw != null && Number(givenRaw) > 0) { score = (Number(scoredRaw) / Number(givenRaw)) * 100; }
        else score = NaN;
        if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error('score_percent must be 0-100 (or Points Scored/Points Given)');
        const studentRaw = pick(r, ['student_id', 'student', 'student id']) || '';
        if (String(studentRaw).trim() === '') throw new Error('student_id required');
        const student_id = safeDocId(studentRaw);
        if (!student_id || student_id === 'id-unnamed') throw new Error('student_id required');
        // SINGLE AUTHORITY: ignore caller letter/passed/level; derive from score.
        const auth = gradeFromPercent(score);
        const grade = {
          student_id,
          teacher_id: pick(r, ['teacher_id', 'teacher']) ? safeDocId(pick(r, ['teacher_id', 'teacher'])) : undefined,
          subject_id: pick(r, ['subject_id', 'subject', 'subject id']) ?? undefined,
          score_percent: score,
          letter: auth.letter, passed: auth.passed, level: auth.level,   // re-derived; caller values ignored
          term: pick(r, ['term']) ?? undefined,
          graded_by: slug(pick(r, ['graded_by', 'graded by', 'teacher_id']) || 'import'),
          graded_at: pick(r, ['graded_at', 'graded at', 'date']) || now(),
        };
        if (!isValidGrade(grade)) throw new Error('invalid grade / authority mismatch');
        const gid = pick(r, ['grade_id']); if (gid) grade.grade_id = safeDocId(gid); // additive; optional explicit id; no `__proto__`
        valid.push(grade);
      } else if (type === 'subjects') {
        const subject_id = safeDocId(pick(r, ['subject_id', 'id', 'subject id', 'subject']) || '');
        const name = pick(r, ['name', 'subject_name', 'subject']);
        if (!subject_id || !name) throw new Error('subject_id/name required');
        const subj = { subject_id, name, description: pick(r, ['description']) ?? undefined };
        if (!isValidSubject(subj)) throw new Error('invalid subject shape');
        valid.push(subj);
      } else if (type === 'finance') {
        valid.push(normalizeFinanceRow(r, now));
      } else if (type === 'payroll') {
        valid.push(normalizePayrollRow(r));
      } else if (type === 'staff_attendance') {
        valid.push(normalizeStaffAttendanceRow(r));
      } else if (type === 'messages') {
        rejectUnknownScalars(r, MESSAGE_FIELDS, 'message');
        const explicitId = pick(r, ['message_id']);
        const m = createMessage({
          message_id: explicitId ?? undefined,
          from: pick(r, ['from']), to: pick(r, ['to']), body: pick(r, ['body']),
          kind: pick(r, ['kind']) ?? undefined, subject: pick(r, ['subject']) ?? undefined,
          student_id: pick(r, ['student_id']) ?? undefined, created_at: pick(r, ['created_at']) ?? undefined,
        });
        // deterministic id when absent (no random); no-overwrite + duplicate detection
        m.message_id = safeDocId(explicitId || `msg-${slugId(m.from)}-${slugId(m.to)}-${slugId(m.created_at)}-${slugId(m.body).slice(0, 40)}`);
        valid.push(m);
      } else if (type === 'behavioral_incidents') {
        const status = (pick(r, ['status', 'type', 'incident_type']) || '').toLowerCase();
        const rec = {
          student_id: safeDocId(pick(r, ['student_id', 'student', 'student id']) || ''),
          class_id: safeDocId(pick(r, ['class_id', 'class', 'class id']) || ''),
          incident_type: pick(r, ['incident_type', 'type', 'incident']) ?? undefined,
          description: pick(r, ['description', 'details']) ?? undefined,
          occurred_at: pick(r, ['occurred_at', 'date', 'occurred at', 'timestamp']) || now(),
          recorded_by: slug(pick(r, ['recorded_by', 'recorded by']) || 'import'),
        };
        if (!rec.student_id) throw new Error('student_id required');
        if (!rec.class_id) throw new Error('class_id required');
        if (!incident_type) throw new Error('incident_type required');
        // validate status if provided
        const STATUS_CHOICES = ['behavior', 'disruption', 'violation', 'infragression', 'other'];
        if (status && !STATUS_CHOICES.includes(status)) throw new Error(`status must be one of: ${STATUS_CHOICES.join(', ')}`);
        rec.status = status || 'other';
        valid.push(rec);
      }
    } catch (e) { errors.push({ line, error: safeMsg(e) }); }
  }
  return { type, total: input.length, imported: valid.length, valid, errors };
}

// ---------- finance (approach A; NO payment; NO tax; NO disbursement; no negative except credit/refund) ----------
function normalizeFinanceRow(r, now) {
  rejectUnknownScalars(r, FINANCE_FIELDS, 'finance');
  const rawAmount = pick(r, ['amount', 'amount_usd', 'value']);
  if (rawAmount == null) throw new Error('amount required');
  const amountN = Number(rawAmount);
  if (!Number.isFinite(amountN)) throw new Error('amount must be a finite number');
  const amount = round2(amountN);
  const type = (pick(r, ['type', 'kind']) || 'charge').toLowerCase();
  if (!FINANCE_TYPES.includes(type)) throw new Error(`type must be ${FINANCE_TYPES.join('|')}`);
  if (amount < 0 && !(type === 'credit' || type === 'refund')) throw new Error('no negative amounts except credit/refund');
  const student_id = pick(r, ['student_id', 'student']) || null;
  const party_id = pick(r, ['party_id']) || null;
  if (!student_id && !party_id) throw new Error('student_id or party_id required');
  // honest flags forced; no payment processing/tax/disbursement
  if (pick(r, ['disbursement']) != null && pick(r, ['disbursement']) !== 'not_processed') throw new Error('disbursement must be not_processed');
  if (pick(r, ['tax_withholding']) != null && pick(r, ['tax_withholding']) !== 'not_calculated') throw new Error('tax_withholding must be not_calculated');
  const rec = {
    record_id: safeDocId(pick(r, ['record_id', 'id']) || `fin-${slugId(type)}-${slugId(student_id || party_id)}-${slugId(rawAmount)}-${(now().replace(/[^0-9]/g, '').slice(0, 14))}`),
    amount, type,
    category: pick(r, ['category']) ?? '',
    term: pick(r, ['term']) ?? '',
    note: pick(r, ['note']) ?? '',
    recorded_at: pick(r, ['recorded_at']) || now(),
    disbursement: 'not_processed', tax_withholding: 'not_calculated',
  };
  if (student_id) rec.student_id = safeDocId(student_id);
  // additive optional flat scalars
  for (const k of ['school_id', 'party_type', 'invoice_id', 'vendor_id', 'staff_id', 'period', 'source', 'created_by', 'audit_id', 'account_tag', 'currency', 'linked_attendance_id']) {
    const v = pick(r, [k]); if (v != null) rec[k] = v;
  }
  for (const k of ['school_id', 'invoice_id', 'vendor_id', 'staff_id', 'audit_id', 'linked_attendance_id']) if (rec[k] != null) rec[k] = safeDocId(rec[k]);
  if (party_id) rec.party_id = safeDocId(party_id);
  if (rec.school_id) rec.school_id = safeDocId(rec.school_id);
  return rec;
}

// ---------- payroll (NO payment; NO tax; NO disbursement; disbursement=not_processed; tax_withholding=not_calculated) ----------
function normalizePayrollRow(r) {
  rejectUnknownScalars(r, PAYROLL_FIELDS, 'payroll');
  if (pick(r, ['disbursement']) != null && pick(r, ['disbursement']) !== 'not_processed') throw new Error('disbursement must be not_processed');
  if (pick(r, ['tax_withholding']) != null && pick(r, ['tax_withholding']) !== 'not_calculated') throw new Error('tax_withholding must be not_calculated');
  const input = {};
  for (const k of PAYROLL_FIELDS) { const v = pick(r, [k]); if (v != null) input[k] = v; }
  // flat scalar CSV/XLSX: linked ids as delimited list -> array; safe ids; no nested cells; no `__proto__`
  if (input.linked_attendance_ids != null) {
    const raw = Array.isArray(input.linked_attendance_ids) ? input.linked_attendance_ids : String(input.linked_attendance_ids).split(/[;|,]/);
    input.linked_attendance_ids = raw.map((x) => safeDocId(String(x ?? '').trim())).filter((x) => x !== '' && x !== '__proto__');
  }
  if (input.staff_id != null) input.staff_id = safeDocId(input.staff_id);
  if (input.payroll_id != null) input.payroll_id = safeDocId(input.payroll_id);
  if (input.school_id != null) input.school_id = safeDocId(input.school_id);
  // numeric fields from CSV strings; numeric-only; no negative
  for (const k of ['base_amount', 'hours', 'overtime_hours', 'overtime_rate']) {
    if (input[k] != null) { const n = numOrNull(input[k]); if (!Number.isFinite(n) || n < 0) throw new Error(`${k} must be a finite number >= 0`); input[k] = n; }
  }
  // nested allowances/deductions NOT in flat CSV; reject if smuggled
  if (input.allowances != null || input.deductions != null) throw new Error('no nested cells');
  const explicitPayrollId = pick(r, ['payroll_id']);
  const out = calculatePay(input);
  // deterministic id when absent (no random); no-overwrite + duplicate detection + restore-safe
  if (!explicitPayrollId) out.payroll_id = safeDocId(`pay-${slugId(out.staff_id)}-${slugId(out.pay_type)}-${slugId(out.period_label || out.period_start || 'na')}`);
  // additive optional flat scalars
  for (const k of ['school_id', 'approval_status', 'created_by']) { const v = pick(r, [k]); if (v != null) out[k] = v; }
  if (out.school_id) out.school_id = safeDocId(out.school_id);
  return out;
}

// ---------- staff_attendance (spec shape; no pay change; no secrets; flat scalar) ----------
function normalizeStaffAttendanceRow(r) {
  rejectUnknownScalars(r, STAFF_ATT_FIELDS, 'staff_attendance');
  const staff_id = safeDocId(pick(r, ['staff_id']) || pick(r, ['teacher_id']) || '');
  if (!staff_id) throw new Error('staff_id required');
  const check_in_at = pick(r, ['check_in_at']);
  if (!check_in_at) throw new Error('check_in_at required');
  if (!isIsoTimestamp(check_in_at)) throw new Error('check_in_at must be an ISO timestamp');
  const check_out_at = pick(r, ['check_out_at']);
  if (check_out_at != null && !isIsoTimestamp(check_out_at)) throw new Error('check_out_at must be an ISO timestamp');
  const role = pick(r, ['role']);
  if (role != null && !isValidRole(role)) throw new Error(`invalid role (allowed: ${ROLES.join('|')})`);
  const out = {
    attendance_id: safeDocId(pick(r, ['attendance_id']) || `sta-${staff_id}-${slugId(check_in_at)}`),
    staff_id,
    check_in_at,
    role: role || 'teacher',
    recorded_by: pick(r, ['recorded_by']) || 'import',
    source: pick(r, ['source']) || 'import',
  };
  if (check_out_at != null) out.check_out_at = check_out_at;
  const school_id = safeDocId(pick(r, ['school_id']) || ''); if (school_id && school_id !== 'id-unnamed') out.school_id = school_id;
  return out;
}

// ---------- behavioral incident import (flat scalar; no secrets; no nested cells) ----------
function normalizeBehavioralRow(r, now) {
  const allowed = new Set(['student_id', 'class_id', 'incident_type', 'description', 'occurred_at', 'recorded_by', 'status']);
  for (const key of Object.keys(r)) {
    const nk = String(key ?? '').trim().toLowerCase().replace(/\s+/g, '_');
    if (!allowed.has(nk)) throw new Error(`unknown field: ${key}`);
    const v = r[key];
    if (v == null || v === '') continue;
    if (!isScalar(v)) throw new Error(`field ${key} must be a flat scalar`);
  }
  const student_id = pick(r, ['student_id', 'student', 'student id']) || '';
  if (!student_id) throw new Error('student_id required');
  const class_id = pick(r, ['class_id', 'class', 'class id']) || '';
  if (!class_id) throw new Error('class_id required');
  const incident_type = pick(r, ['incident_type', 'type', 'incident']) || '';
  if (!incident_type) throw new Error('incident_type required');
  const status = (pick(r, ['status', 'type']) || 'behavior').toLowerCase();
  const STATUS_CHOICES = ['behavior', 'disruption', 'violation', 'infragression', 'other'];
  if (!STATUS_CHOICES.includes(status)) throw new Error(`status must be one of: ${STATUS_CHOICES.join(', ')}`);
  const occurred_at = pick(r, ['occurred_at', 'date', 'occurred at', 'timestamp']) || now();
  const recorded_by = pick(r, ['recorded_by', 'recorded by']) || 'import';
  return {
    student_id: safeDocId(student_id),
    class_id: safeDocId(class_id),
    incident_type,
    description: pick(r, ['description', 'details']) ?? undefined,
    occurred_at,
    recorded_by,
    status,
  };
}

// Convenience: parse a file + normalize. bufferOrText + fileName.
export async function importSpreadsheet(type, fileName, bufferOrText, opts = {}) {
  const rows = await parseSpreadsheet(fileName, bufferOrText);
  return importRows(type, rows, opts);
}

// ============================ Task 2: atomic dry-run + backup import ============================

const COLLECTION_FOR = Object.assign(Object.create(null), {
  staff: 'teachers', teachers: 'teachers',
  organizations: 'organizations',
});
function collectionFor(type) { return COLLECTION_FOR[type] || type; }

function docIdFor(type, rec) {
  switch (type) {
    case 'students': return rec.student_id;
    case 'classes': return rec.class_id;
    case 'teachers': case 'staff': return rec.teacher_id;
    case 'subjects': return rec.subject_id;
    case 'organizations': return rec.school_id;
    case 'finance': return rec.record_id;
    case 'payroll': return rec.payroll_id;
    case 'messages': return rec.message_id;
    case 'staff_attendance': return rec.attendance_id;
    case 'attendance': {
      if (rec.attendance_id) return rec.attendance_id;
      return `att-${slugId(rec.class_id)}-${slugId(rec.student_id)}-${slugId(rec.taken_at)}`;
    }
    case 'grades': {
      if (rec.grade_id) return rec.grade_id;
      return `imp-${slugId(rec.student_id)}-${slugId(rec.subject_id || 'na')}-${slugId(rec.graded_at)}-${slugId(String(rec.score_percent))}-${slugId(rec.term || 'na')}`;
    }
    default: return rec.id || rec.record_id || rec.teacher_id || rec.student_id || rec.class_id;
  }
}

/** Safe doc id: no empty, no separators/traversal, no `__proto__`, no secrets. (shared app/referential-integrity.safeDocId) */

async function collectTeacherIds(db, batchValid, type) {
  const ids = new Set();
  try {
    const snap = await db.collection('teachers').get();
    for (const d of snap.docs) { ids.add(d.id); if (d.data()?.teacher_id) ids.add(String(d.data().teacher_id)); }
  } catch { /* empty db */ }
  // teachers/staff created in this same batch satisfy references
  for (const rec of batchValid) {
    if ((type === 'teachers' || type === 'staff') && rec.teacher_id) ids.add(String(rec.teacher_id));
  }
  return ids;
}

async function writeBackup(backup, snapshot, db, type, stamp) {
  // Backup before write ALWAYS; no secrets. `backup` selects location (string file|dir, {dir}, else default dir).
  let target;
  if (typeof backup === 'string') {
    // string: exact .json file OR directory
    if (backup.toLowerCase().endsWith('.json')) target = backup;
    else target = path.join(backup, `backup-${stamp}-${type}.json`);
  } else if (backup && typeof backup === 'object' && typeof backup.dir === 'string') {
    target = path.join(backup.dir, `backup-${stamp}-${type}.json`);
  } else {
    // default dir next to db file or cwd
    const base = (db && db.file) ? path.dirname(db.file) : process.cwd();
    target = path.join(base, 'backups', `backup-${stamp}-${type}.json`);
  }
  const payload = { app: APP_NAME, exported_at: stamp, type, snapshot };
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 }); // no secrets added; owner-only
  await fs.chmod(target, 0o600);
  return target;
}

/**
 * Safe atomic CSV/XLSX import.
 * @param {string} type IMPORT_TYPES
 * @param {string} fileName
 * @param {Buffer|string} buf
 * @param {{db: object, backup?: string|boolean|{dir:string}, dryRun?: boolean, mode?: 'reject-on-error'|'partial', now?: ()=>string}} opts
 * @returns {Promise<{dryRun:boolean, valid:object[], errors:object[], backupPath?:string, written:number, total:number, imported:number, type:string}>}
 */
export async function importSpreadsheetAtomic(type, fileName, buf, opts = {}) {
  if (!IMPORT_TYPES.includes(type)) throw new Error(`unknown import type: ${type}`);
  const { db, backup, dryRun = false, mode = 'reject-on-error', now } = opts || {};
  if (mode !== 'reject-on-error' && mode !== 'partial') throw new Error(`unknown mode: ${mode} (use 'reject-on-error' or explicit 'partial')`);
  if (!db || typeof db.collection !== 'function') throw new Error('importSpreadsheetAtomic requires a db (LocalFirestore-compatible)');
  const nowFn = typeof now === 'function' ? now : () => new Date().toISOString();

  // ---- parse ----
  let rows = []; const errors = [];
  try { rows = await parseSpreadsheet(fileName, buf); }
  catch (e) { errors.push({ line: 1, error: `parse error: ${safeMsg(e)}` }); rows = []; }

  // ---- secret scan + flat-scalar scan on raw rows ----
  const total = rows.length;
  rows.forEach((r, i) => scanRowSafety(r, i + 2, errors));
  // drop rows that tripped the safety scan before validation
  const safeRows = rows.filter((r, i) => {
    const probe = []; scanRowSafety(r, i + 2, probe); return probe.length === 0;
  });
  // remove duplicate scan errors already collected above; rebuild errors: keep scan errors, add validation errors after
  // (scan errors were pushed into `errors`; safeRows filtered separately)

  // ---- validate ----
  const base = await importRows(type, safeRows, { now: nowFn });
  // base.errors correspond to safeRows lines; combine
  const validationErrors = base.errors || [];
  let combined = [...errors, ...validationErrors];

  // ---- referential integrity: full checkReferences; no silent unknown ----
  const closedPeriods = await loadClosedPeriods(db); // persisted `periods`; closed no silent edit
  const collection = collectionFor(type);
  let finalValid = [];
  for (const rec of base.valid) {
    let ok = true;
    // closed period no silent edit
    const period = type === 'finance' ? (rec.period ?? '') : (rec.period ?? rec.period_label ?? rec.period_start ?? rec.period_end ?? '');
    if ((type === 'finance' || type === 'payroll') && closedPeriods.includes(String(period).trim()) && String(period).trim() !== '') {
      combined.push({ line: null, error: `period closed: ${String(period).trim()} (no silent edit; closed period rejected)` }); ok = false;
    }
    // full referential integrity; no silent unknown
    const refs = await checkReferences(db, type, rec, { batchValid: base.valid.filter((x) => x !== rec), batch: base.valid.filter((x) => x !== rec), closedPeriods });
    if (!refs.ok) { for (const e of refs.errors) combined.push({ line: null, error: `referential integrity: ${e.field} ${e.message}` }); ok = false; }
    if (ok) finalValid.push(rec);
  }

  // no duplicate `uid`; no `uid!==teacher_id` mismatch rejection; `teacher_id`!=`uid`; no silent merge
  if (type === 'teachers' || type === 'staff') {
    const seenUid = new Set();
    const existingTeachers = (await db.collection('teachers').get()).docs.map((d) => ({ id: d.id, ...((d.data ? d.data() : d) || {}) }));
    const noDuplicateUid = [];
    for (const rec of finalValid) {
      const uid = rec.uid != null ? String(rec.uid).trim() : '';
      if (uid === '') { noDuplicateUid.push(rec); continue; }
      let bad = false;
      if (uid === '__proto__') { combined.push({ line: null, error: 'unsafe uid `__proto__` rejected' }); bad = true; }
      if (seenUid.has(uid)) { combined.push({ line: null, error: `duplicate uid in import: ${uid}` }); bad = true; }
      seenUid.add(uid);
      for (const other of existingTeachers) {
        if (String(other.uid ?? '').trim() === uid && String(other.teacher_id ?? other.id ?? '').trim() !== String(rec.teacher_id ?? '').trim()) { combined.push({ line: null, error: `duplicate uid: ${uid}` }); bad = true; }
      }
      if (!bad) noDuplicateUid.push(rec);
    }
    finalValid = noDuplicateUid;
  }

  // ---- duplicate id + no-overwrite ----
  const existingSnap = await db.collection(collection).get();
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const seen = new Set();
  const toWrite = [];
  for (const rec of finalValid) {
    const id = safeDocId(docIdFor(type, rec));
    if (seen.has(id)) { combined.push({ line: null, error: `duplicate id in import: ${id}` }); continue; }
    if (existingIds.has(id)) { combined.push({ line: null, error: `duplicate id / no overwrite: ${id} already exists` }); continue; }
    seen.add(id);
    toWrite.push({ id, rec });
  }

  const validOut = finalValid;
  const hasErrors = combined.length > 0;

  // ---- dry run: no writes, no backup ----
  if (dryRun) {
    return { dryRun: true, valid: validOut, errors: combined, backupPath: undefined, written: 0, total, imported: 0, type };
  }

  // ---- reject-on-error (default): any error -> no writes ----
  if (mode === 'reject-on-error' && hasErrors) {
    return { dryRun: false, valid: validOut, errors: combined, backupPath: undefined, written: 0, total, imported: 0, type };
  }

  // partial mode: `valid` reported = records that will be written (errors separate)
  const validPartial = toWrite.map((w) => w.rec);

  if (toWrite.length === 0) {
    return { dryRun: false, valid: mode === 'partial' ? validPartial : validOut, errors: combined, backupPath: undefined, written: 0, total, imported: 0, type };
  }

  // ---- backup BEFORE write (restorable; no secrets; no partial) ----
  const stamp = nowFn().replace(/[:.]/g, '-');
  const snapshot = typeof db.snapshot === 'function' ? db.snapshot() : null;
  let backupPath;
  try { backupPath = await writeBackup(backup, snapshot, db, type, stamp); }
  catch (e) { throw new Error(`backup failed; no write performed: ${safeMsg(e)}`); }

  // ---- atomic write in a single transaction; restore-on-error; no partial ----
  try {
    const txDb = db;
    const run = async (t) => { for (const { id, rec } of toWrite) { const snap = await t.collection(collection).doc(id).get(); if (snap && snap.exists) throw new Error(`duplicate id / no overwrite: ${id} already exists`); await t.collection(collection).doc(id).set(rec); } };
    if (typeof txDb.transaction === 'function') await txDb.transaction(run);
    else { // fallback: staged restore-on-error
      const before = typeof txDb.snapshot === 'function' ? txDb.snapshot() : null;
      try { await run(txDb); } catch (e) { if (before && typeof txDb.restore === 'function') await txDb.restore(before); throw e; }
    }
  } catch (e) {
    throw new Error(`atomic import failed; restored; no partial write: ${safeMsg(e)}`);
  }

  return {
    dryRun: false,
    valid: mode === 'partial' ? validPartial : validOut,
    errors: combined,
    backupPath,
    written: toWrite.length,
    total, imported: toWrite.length, type,
  };
}
