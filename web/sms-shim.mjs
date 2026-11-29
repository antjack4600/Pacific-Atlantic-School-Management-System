// Mobile/browser `window.sms` shim — reuses Pacific Atlantic pure modules.
// Local-first via localStorage; NO network; NO secrets; NOT Pedalion; single local operator (admin).
import { gradeFromPercent } from './vendor/grading.mjs';
import { ATTENDANCE_STATUSES, isValidAttendance, isValidGrade, isValidRole } from './vendor/sms-types.mjs';
import { buildPortal } from './vendor/portals.mjs';
import { createMessage, messagesFor } from './vendor/messaging.mjs';
import { createFinanceRecord, totals, studentBalance } from './vendor/finance.mjs';

const KEY = 'pasms-local-v1';
const ACTOR = { uid: 'local-admin', role: 'admin' };

function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }
function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
function list(db, name) { return db[name] ? Object.values(db[name]) : []; }
function put(db, name, id, data) { db[name] = db[name] || {}; db[name][id] = data; save(db); }
const slug = (s) => String(s).trim().replace(/\s+/g, '-').toLowerCase();
function req(v, n) { if (typeof v !== 'string' || v.trim().length === 0) throw new Error(`invalid-argument: ${n}`); return v.trim(); }

const sms = {
  appName: 'Pacific Atlantic School Management System',
  async snapshot() {
    const db = load();
    const [classes, students, teachers, grades, attendance] = ['classes', 'students', 'teachers', 'grades', 'attendance'].map((n) => list(db, n));
    return { appName: sms.appName, counts: { classes: classes.length, students: students.length, teachers: teachers.length, grades: grades.length, attendance: attendance.length }, classes, students, teachers, grades, attendance };
  },
  async createClass(d = {}) { const db = load(); const id = slug(req(d.class_id ?? d.name, 'class_id or name')); const c = { class_id: id, name: req(d.name ?? d.class_id ?? id, 'name'), subject_id: d.subject_id || 'general', teacher_id: d.teacher_id || 'unassigned', student_ids: Array.isArray(d.student_ids) ? d.student_ids : [], grade_level: d.grade_level, room: d.room }; put(db, 'classes', id, c); return c; },
  async createStudent(d = {}) { const db = load(); const id = slug(req(d.student_id ?? d.name, 'student_id or name')); const s = { student_id: id, name: req(d.name ?? id, 'name'), grade_level: d.grade_level }; put(db, 'students', id, s); return s; },
  async createTeacher(d = {}) { const db = load(); const id = slug(req(d.teacher_id ?? d.name, 'teacher_id or name')); const t = { teacher_id: id, name: req(d.name ?? id, 'name'), subject_id: d.subject_id }; put(db, 'teachers', id, t); return t; },
  async updateRoster(d = {}) { const db = load(); const c = (db.classes || {})[req(d.class_id, 'class_id')]; if (!c) throw new Error('not-found'); const ids = c.student_ids || []; const sid = req(d.student_id, 'student_id'); c.student_ids = d.add !== false ? [...new Set([...ids, sid])] : ids.filter((x) => x !== sid); put(db, 'classes', c.class_id, c); return c; },
  async submitGrade(d = {}) {
    const db = load();
    const student_id = req(d.student_id, 'student_id'); const class_id = req(d.class_id, 'class_id');
    const score = Number(d.score_percent);
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) throw new Error('invalid-argument: score_percent');
    const cls = (db.classes || {})[class_id]; if (!cls) throw new Error('not-found');
    const auth = gradeFromPercent(score); // single authority; caller letter ignored
    const grade = { grade_id: 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), student_id, teacher_id: cls.teacher_id ?? null, subject_id: d.subject_id ?? cls.subject_id ?? null, score_percent: score, letter: auth.letter, passed: auth.passed, level: auth.level, term: d.term ?? null, graded_by: 'local-admin', graded_at: new Date().toISOString() };
    grade.term == null && delete grade.term; grade.subject_id == null && delete grade.subject_id; grade.teacher_id == null && delete grade.teacher_id;
    if (!isValidGrade(grade)) throw new Error('invalid-argument');
    put(db, 'grades', grade.grade_id, grade); return grade;
  },
  async getGrades(filters = {}) { const db = load(); let g = list(db, 'grades').filter(isValidGrade); if (filters.student_id) g = g.filter((x) => x.student_id === filters.student_id); if (filters.subject_id) g = g.filter((x) => x.subject_id === filters.subject_id); if (filters.term) g = g.filter((x) => x.term === filters.term); return { grades: g.sort((a, b) => String(b.graded_at || '').localeCompare(String(a.graded_at || ''))) }; },
  async createAttendance(d = {}) { const db = load(); const rec = { student_id: req(d.student_id, 'student_id'), class_id: req(d.class_id, 'class_id'), status: req(d.status, 'status'), teacher_id: 'local-admin', recorded_by: 'local-admin', taken_at: new Date().toISOString() }; if (!ATTENDANCE_STATUSES.includes(rec.status) || !isValidAttendance(rec)) throw new Error('invalid-argument'); put(db, 'attendance', 'a' + Date.now(), rec); return rec; },
  async getAttendance(filters = {}) { const db = load(); let rows = list(db, 'attendance'); if (filters.class_id) rows = rows.filter((r) => r.class_id === filters.class_id); if (filters.student_id) rows = rows.filter((r) => r.student_id === filters.student_id); return { attendance: rows.sort((a, b) => String(b.taken_at || '').localeCompare(String(a.taken_at || ''))) }; },
  async exportGradebook() { const { grades } = await sms.getGrades({}); const cols = ['student_id', 'subject_id', 'term', 'score_percent', 'letter', 'passed', 'level', 'teacher_id', 'graded_by', 'graded_at']; const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; const csv = [cols.join(','), ...grades.map((g) => cols.map((c) => esc(g[c])).join(','))].join('\r\n') + '\r\n'; return { canceled: false, csv }; },
  async createParent(d = {}) { const db = load(); const id = slug(req(d.parent_id ?? d.name, 'parent_id or name')); const p = { parent_id: id, student_id: req(d.student_id, 'student_id'), name: d.name }; put(db, 'parents', id, p); return p; },
  async getPortal(args = {}) { const db = load(); return buildPortal(req(args.role, 'role'), req(args.uid, 'uid'), { classes: list(db, 'classes'), students: list(db, 'students'), teachers: list(db, 'teachers'), grades: list(db, 'grades'), attendance: list(db, 'attendance'), parents: list(db, 'parents') }); },
  async sendMessage(d = {}) { const db = load(); const m = createMessage(d); put(db, 'messages', m.message_id, m); return m; },
  async getMessages(args = {}) { const db = load(); const rows = list(db, 'messages'); return { messages: args.uid ? messagesFor(args.uid, rows) : rows.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))) }; },
  async createFinance(d = {}) { const db = load(); const r = createFinanceRecord(d); put(db, 'finance', r.record_id, r); return r; },
  async getFinance(args = {}) { const db = load(); let rows = list(db, 'finance'); if (args.student_id) rows = rows.filter((r) => r.student_id === args.student_id); return { records: rows, totals: totals(rows), studentBalance: args.student_id ? studentBalance(args.student_id, list(db, 'finance')) : null }; },
  onError() {},
};

window.sms = sms;
