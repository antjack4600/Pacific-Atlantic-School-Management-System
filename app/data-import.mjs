// Data import for migration onto Pacific Atlantic School Management System.
// Parse CSV + XLSX (via exceljs) -> normalized, VALIDATED records. No secrets. No external send.
// Grading: single American authority (sms/grading.mjs); caller letter/passed/level IGNORED + re-derived; isValidGrade.
import ExcelJS from 'exceljs';
import { gradeFromPercent } from '../sms/grading.mjs';
import { isValidGrade, isValidClass, isValidAttendance, isValidSubject, ATTENDANCE_STATUSES } from '../sms/sms-types.mjs';

export const IMPORT_TYPES = ['students', 'classes', 'teachers', 'attendance', 'grades', 'subjects'];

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

/** Normalize + validate rows for a type. Returns { type, valid[], errors[], total, imported }. Never prints secrets. */
export async function importRows(type, rows, opts = {}) {
  if (!IMPORT_TYPES.includes(type)) throw new Error(`unknown import type: ${type}`);
  const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  const valid = []; const errors = [];

  for (let i = 0; i < (rows || []).length; i++) {
    const r = rows[i] || {};
    const line = i + 2; // header is row 1
    try {
      if (type === 'students') {
        const id = pick(r, ['student_id', 'id', 'student id']) || slug(pick(r, ['name', 'student_name', 'full_name']) || '');
        const name = pick(r, ['name', 'student_name', 'full_name']);
        if (!id || !name) throw new Error('student_id/name required');
        valid.push({ student_id: slug(id), name, grade_level: pick(r, ['grade_level', 'grade', 'grade level']) ?? undefined });
      } else if (type === 'teachers') {
        const id = pick(r, ['teacher_id', 'id', 'teacher id']) || slug(pick(r, ['name', 'teacher_name', 'full_name']) || '');
        const name = pick(r, ['name', 'teacher_name', 'full_name']);
        if (!id || !name) throw new Error('teacher_id/name required');
        valid.push({ teacher_id: slug(id), name, subject_id: pick(r, ['subject_id', 'subject', 'subject id']) ?? undefined });
      } else if (type === 'classes') {
        const class_id = slug(pick(r, ['class_id', 'id', 'class id', 'class']) || pick(r, ['name', 'class_name']) || '');
        const name = pick(r, ['name', 'class_name', 'class']);
        const subject_id = pick(r, ['subject_id', 'subject', 'subject id']) || 'general';
        const teacher_id = pick(r, ['teacher_id', 'teacher', 'teacher id']) || 'unassigned';
        if (!class_id || !name) throw new Error('class_id/name required');
        const student_ids = (pick(r, ['student_ids', 'students', 'roster']) || '').split(/[;|,]/).map((s) => slug(s)).filter(Boolean);
        const cls = { class_id, name, subject_id, teacher_id, grade_level: pick(r, ['grade_level', 'grade']) ?? undefined, room: pick(r, ['room']) ?? undefined, student_ids };
        if (!isValidClass(cls)) throw new Error('invalid class shape');
        valid.push(cls);
      } else if (type === 'attendance') {
        const status = (pick(r, ['status', 'attendance', 'present_absent']) || '').toLowerCase();
        const rec = {
          student_id: slug(pick(r, ['student_id', 'student', 'student id']) || ''),
          class_id: slug(pick(r, ['class_id', 'class', 'class id']) || ''),
          status,
          teacher_id: slug(pick(r, ['teacher_id', 'teacher']) || 'unassigned'),
          recorded_by: slug(pick(r, ['recorded_by', 'recorded by']) || pick(r, ['teacher_id', 'teacher']) || 'import'),
          taken_at: pick(r, ['taken_at', 'date', 'taken at', 'timestamp']) || now(),
        };
        if (!rec.student_id || !rec.class_id) throw new Error('student_id/class_id required');
        if (!ATTENDANCE_STATUSES.includes(status)) throw new Error(`status must be ${ATTENDANCE_STATUSES.join('|')}`);
        if (!isValidAttendance(rec)) throw new Error('invalid attendance shape');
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
        const student_id = slug(pick(r, ['student_id', 'student', 'student id']) || '');
        if (!student_id) throw new Error('student_id required');
        // SINGLE AUTHORITY: ignore caller letter/passed/level; derive from score.
        const auth = gradeFromPercent(score);
        const grade = {
          student_id,
          teacher_id: slug(pick(r, ['teacher_id', 'teacher']) || 'unassigned') || undefined,
          subject_id: pick(r, ['subject_id', 'subject', 'subject id']) ?? undefined,
          score_percent: score,
          letter: auth.letter, passed: auth.passed, level: auth.level,   // re-derived; caller values ignored
          term: pick(r, ['term']) ?? undefined,
          graded_by: slug(pick(r, ['graded_by', 'graded by', 'teacher_id']) || 'import'),
          graded_at: pick(r, ['graded_at', 'graded at', 'date']) || now(),
        };
        if (!isValidGrade(grade)) throw new Error('invalid grade / authority mismatch');
        valid.push(grade);
      } else if (type === 'subjects') {
        const subject_id = slug(pick(r, ['subject_id', 'id', 'subject id', 'subject']) || '');
        const name = pick(r, ['name', 'subject_name', 'subject']);
        if (!subject_id || !name) throw new Error('subject_id/name required');
        const subj = { subject_id, name, description: pick(r, ['description']) ?? undefined };
        if (!isValidSubject(subj)) throw new Error('invalid subject shape');
        valid.push(subj);
      }
    } catch (e) { errors.push({ line, error: String(e?.message || e) }); }
  }
  return { type, total: (rows || []).length, imported: valid.length, valid, errors };
}

// Convenience: parse a file + normalize. bufferOrText + fileName. 
export async function importSpreadsheet(type, fileName, bufferOrText, opts = {}) {
  const rows = await parseSpreadsheet(fileName, bufferOrText);
  return importRows(type, rows, opts);
}
