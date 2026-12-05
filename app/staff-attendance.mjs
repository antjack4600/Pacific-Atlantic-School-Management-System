// Pacific Atlantic School Management System — staff attendance (local-first; additive).
//
// staff_attendance record (flat scalars; no nested cells; no secrets):
//   { attendance_id, staff_id, school_id, check_in_at, check_out_at?, role, recorded_by, source }
// check-in -> open record; check-out -> close SAME record (check_out_at). hours from check-in/out.
// NO pay change here; NO payment processing; NO disbursement; NO tax; NO real-auth claim.
// `recorded_by` server-side; `role` validated (never trusts client-claimed ACTOR role);
// `school_id` slug (Task 1); NO `class_id` grade shape; grading untouched; school_id '' safe default.
// round money n/a; hours rounded to 2; NO negative hours (check_out_at must not precede check_in_at).

import { isValidRole, ROLES } from '../sms/sms-types.mjs';
import { safeDocId } from './referential-integrity.mjs';

export const STAFF_ATTENDANCE_DEFAULT_ROLE = 'teacher';
export const DEFAULT_RECORDED_BY = 'local-admin'; // server-side; no real-auth claim
export const DEFAULT_SOURCE = 'manual';

// known fields only; everything else rejected; no secrets; no nested cells.
const ATTENDANCE_FIELDS = new Set([
 'attendance_id', 'staff_id', 'school_id', 'check_in_at', 'check_out_at', 'role', 'recorded_by', 'source',
]);
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie/i;

const round2 = (n) => { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; };
const HOUR_MS = 3600000;

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function own(o, k) { return hasOwn(o, k) ? o[k] : undefined; }
function isScalar(v) { return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'; }

/** URL/CSV-safe slug id (matches Task 1 slugId). Empty in -> ''. */
export function slugId(value) {
 return String(value ?? '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function isIsoTimestamp(v) { return typeof v === 'string' && v.length > 0 && !Number.isNaN(Date.parse(v)); }

function str(v, def = '') {
 if (v == null) return def;
 if (typeof v === 'string') return v.trim();
 if (typeof v === 'number' || typeof v === 'boolean') return String(v);
 return def;
}

/**
 * Build a validated staff_attendance record.
 * @param {object} input staff_id (required), school_id?, check_in_at?(ISO; default now), check_out_at?(ISO),
 *   role?(default 'teacher'; validated), recorded_by?(default 'local-admin'; server-side), source?, attendance_id?
 */
export function createStaffAttendance(input = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};

 if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid-argument: staff attendance input must be a flat object');
 for (const key of Object.keys(src)) {
  if (SECRET_KEY_RE.test(key)) throw new Error(`invalid-argument: secret field not allowed: ${key}`);
  if (!ATTENDANCE_FIELDS.has(key)) throw new Error(`invalid-argument: unknown field: ${key}`);
  if (!isScalar(src[key])) throw new Error(`invalid-argument: field ${key} must be a flat scalar`); // no nested cells
 }

 const rawStaffId = own(src, 'staff_id');
 if (rawStaffId == null || String(rawStaffId).trim() === '') throw new Error('invalid-argument: staff_id required');
 const staff_id = safeDocId(rawStaffId);
 if (!staff_id) throw new Error('invalid-argument: staff_id required');

 const check_in_at = own(src, 'check_in_at');
 const check_in = (check_in_at == null || check_in_at === '') ? new Date().toISOString() : String(check_in_at).trim();
 if (!isIsoTimestamp(check_in)) throw new Error('invalid-argument: check_in_at must be an ISO timestamp');

 const check_out_raw = own(src, 'check_out_at');
 let check_out_at;
 if (check_out_raw != null && check_out_raw !== '') {
  check_out_at = String(check_out_raw).trim();
  if (!isIsoTimestamp(check_out_at)) throw new Error('invalid-argument: check_out_at must be an ISO timestamp');
  if (Date.parse(check_out_at) < Date.parse(check_in)) throw new Error('invalid-argument: check_out_at before check_in_at');
 }

 const role = own(src, 'role');
 const roleOut = (role == null || role === '') ? STAFF_ATTENDANCE_DEFAULT_ROLE : String(role).trim();
 if (!isValidRole(roleOut)) throw new Error(`invalid-argument: role must be one of ${ROLES.join('|')}`);

 const school_id = own(src, 'school_id') == null || String(own(src, 'school_id')).trim() === '' ? '' : safeDocId(own(src, 'school_id')); // Task 1 school slug; '' safe default; no cross-school leak; no __proto__
 const recorded_by = str(own(src, 'recorded_by'), DEFAULT_RECORDED_BY) || DEFAULT_RECORDED_BY; // server-side
 const source = str(own(src, 'source'), DEFAULT_SOURCE) || DEFAULT_SOURCE;
 const explicitId = own(src, 'attendance_id');
 const attendance_id = safeDocId(str(explicitId) || `sta-${staff_id}-${slugId(check_in)}`);

 const rec = { attendance_id, staff_id, school_id, check_in_at: check_in, role: roleOut, recorded_by, source };
 if (check_out_at !== undefined) rec.check_out_at = check_out_at;
 return rec;
}

/**
 * check-in: create an OPEN staff_attendance record (no check_out_at yet).
 * Flexible: checkIn(staff_id, opts) OR checkIn({...flat}). check_in_at defaults to now (ISO).
 */
export function checkIn(staff_idOrInput, opts = {}) {
 let input;
 if (staff_idOrInput && typeof staff_idOrInput === 'object' && !Array.isArray(staff_idOrInput)) {
  input = { ...staff_idOrInput };
 } else {
  input = { ...(opts && typeof opts === 'object' ? opts : {}), staff_id: staff_idOrInput };
 }
 const clean = { ...input };
 delete clean.check_out_at; // check-in opens; never auto-close
 if (clean.check_in_at == null || clean.check_in_at === '') clean.check_in_at = new Date().toISOString();
 if (clean.source == null || clean.source === '') clean.source = 'check-in';
 return createStaffAttendance(clean);
}

/**
 * check-out: close the SAME record with check_out_at (ISO; default now). Validates order; no negative hours.
 * checkOut(attendanceRecord, check_out_at?, opts?) -> updated record. Does not mutate input.
 */
export function checkOut(attendance, check_out_at, opts = {}) {
 const rec = (attendance && typeof attendance === 'object' && !Array.isArray(attendance)) ? attendance : null;
 if (!rec) throw new Error('invalid-argument: attendance record required');
 // accept (record, opts) form
 let outAt = check_out_at;
 let extra = opts;
 if (outAt && typeof outAt === 'object' && !Array.isArray(outAt)) { extra = outAt; outAt = undefined; }
 const checkOut = (outAt == null || outAt === '') ? new Date().toISOString() : String(outAt).trim();
 const checkIn = rec.check_in_at;
 if (!isIsoTimestamp(checkIn)) throw new Error('invalid-argument: check_in_at must be an ISO timestamp');
 if (!isIsoTimestamp(checkOut)) throw new Error('invalid-argument: check_out_at must be an ISO timestamp');
 if (Date.parse(checkOut) < Date.parse(checkIn)) throw new Error('invalid-argument: check_out_at before check_in_at');
 // rebuild through validator; keep same attendance_id + staff; preserve recorded_by/source/role/school
 return createStaffAttendance({
  attendance_id: rec.attendance_id,
  staff_id: rec.staff_id,
  school_id: rec.school_id,
  check_in_at: checkIn,
  check_out_at: checkOut,
  role: rec.role,
  recorded_by: (extra && extra.recorded_by) ?? rec.recorded_by ?? DEFAULT_RECORDED_BY,
  source: (extra && extra.source) ?? rec.source ?? DEFAULT_SOURCE,
 });
}

/**
 * hoursWorked(attendance) -> number. (check_out_at - check_in_at) in hours; round2.
 * open (no/invalid check_out_at) -> 0; missing -> 0; NO negative (check_out before check_in throws); no pay.
 * Also accepts hoursWorked(check_in_at, check_out_at) with ISO strings.
 */
export function hoursWorked(attendance, check_out_at_arg) {
 // string form: hoursWorked(check_in_at, check_out_at)
 if (typeof attendance === 'string') attendance = { check_in_at: attendance, check_out_at: check_out_at_arg };
 if (!attendance || typeof attendance !== 'object') return 0;
 const inAt = Date.parse(attendance.check_in_at);
 const outRaw = attendance.check_out_at;
 const outAt = (outRaw == null || outRaw === '') ? NaN : Date.parse(outRaw);
 if (!Number.isFinite(inAt)) return 0;
 if (!Number.isFinite(outAt)) return 0; // not checked out yet -> 0 hours
 if (outAt < inAt) throw new Error('invalid-argument: check_out_at before check_in_at');
 return round2((outAt - inAt) / HOUR_MS);
}

function parseBound(v, isEnd) {
 if (v == null || String(v).trim() === '') return null;
 const s = String(v).trim();
 let t = Date.parse(s);
 if (!Number.isFinite(t)) return null;
 if (isEnd && /^\d{4}-\d{2}-\d{2}$/.test(s)) t += 24 * HOUR_MS - 1; // date-only end -> inclusive end-of-day
 return t;
}

/** id of an attendance record (attendance_id ?? id ?? ''). */
function attendanceId(a) { return str(a && (a.attendance_id ?? a.id ?? '')); }

/**
 * Filter attendance list. filters: staff_id, school_id, period_start, period_end (inclusive; ISO/date).
 * school filter applies when record has a school_id (no cross-school leak); staff filter exact.
 */
export function filterAttendance(list, filters = {}) {
 const arr = Array.isArray(list) ? list.filter((a) => a && typeof a === 'object') : [];
 const f = (filters && typeof filters === 'object' && !Array.isArray(filters)) ? filters : {};
 const staff = (typeof filters === 'string') ? filters : (f.staff_id != null ? slugId(f.staff_id) : null);
 const school = (f.school_id != null && slugId(f.school_id) !== '') ? slugId(f.school_id) : null;
 const pStart = parseBound(f.period_start, false);
 const pEnd = parseBound(f.period_end, true); // date-only period_end -> inclusive end of day
 const filtered = arr.filter((a) => {
  if (staff != null && slugId(a.staff_id) !== staff) return false;
  if (school != null) {
   const recSchool = slugId(a.school_id);
   if (recSchool !== '' && recSchool !== school) return false; // no cross-school leak; '' not assigned school
  }
  const inAt = Date.parse(a.check_in_at);
  if (pStart != null) { if (!Number.isFinite(inAt) || inAt < pStart) return false; }
  if (pEnd != null) { if (!Number.isFinite(inAt) || inAt > pEnd) return false; }
  return true;
 });
 // NO double count: dedupe by attendance_id ?? id (keep FIRST occurrence); records without an id are kept.
 const seen = new Set(); const out = [];
 for (const a of filtered) {
  const key = attendanceKey(a);
  if (key) { if (seen.has(key)) continue; seen.add(key); }
  out.push(a);
 }
 return out;
}

/** dedupe key for an attendance row: attendance_id ?? id ?? ''. */
function attendanceKey(a) { return str(a && (a.attendance_id ?? a.id ?? '')); }

/**
 * staffHours(attendance[], opts?) -> total hours worked (number, round2).
 * opts string -> staff_id; or { staff_id, school_id, period_start, period_end }. open records contribute 0. no double count.
 */
export function staffHours(attendance, opts = {}) {
 const filtered = filterAttendance(attendance, opts);
 let total = 0;
 for (const a of filtered) total += hoursWorked(a);
 return round2(total);
}

/** ids of attendance records in list (for linked_attendance_ids). */
export function attendanceIds(list) { return (Array.isArray(list) ? list : []).map(attendanceId).filter(Boolean); }
