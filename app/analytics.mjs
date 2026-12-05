// Pacific Atlantic School Management System — analytics pure functions (school data analytics).
// Computes cohort aggregates, privacy-preserving ranks, attendance stats, staffing ratios.
// Pure: no db, no IPC, no secrets; caller supplies scoped data (server-side scoping upstream).

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Cohort average: mean score_percent over the cohort (subject + term, optionally narrowed by class/teacher ids).
 * @param {Array<object>} grades grade docs ({student_id, teacher_id, subject_id, term, score_percent})
 * @param {{subject_id?: string, term?: string, class_ids?: string[]}} opts
 * @returns {number|null} average, or null when cohort empty
 */
export function cohortAverage(grades, { subject_id = '', term = '', class_ids = [] } = {}) {
 const filtered = (Array.isArray(grades) ? grades : []).filter(
   (g) => (!subject_id || g.subject_id === subject_id) && (!term || g.term === term)
 );
 const cohort = class_ids && class_ids.length ? filtered.filter((g) => class_ids.includes(g.teacher_id)) : filtered;
 if (cohort.length === 0) return null;
 const sum = cohort.reduce((acc, g) => acc + Number(g.score_percent || 0), 0);
 return round2(sum / cohort.length);
}

/**
 * Student percentile (0-100) within cohort (subject + term, optional teacher narrowing); no names involved.
 * @returns {number} percentile; 0 when student/cohort not found
 */
export function studentPercentile(grades, { student_id, subject_id = '', term = '', class_ids = [] } = {}) {
 const filtered = (Array.isArray(grades) ? grades : []).filter(
   (g) => (!subject_id || g.subject_id === subject_id) && (!term || g.term === term)
 );
 const cohort = class_ids && class_ids.length ? filtered.filter((g) => class_ids.includes(g.teacher_id)) : filtered;
 const mine = cohort.filter((g) => g.student_id === student_id);
 if (mine.length === 0 || cohort.length === 0) return 0;
 const score = Number(mine[0].score_percent);
 const lower = cohort.filter((g) => g.student_id !== student_id && Number(g.score_percent) < score).length;
 const denom = cohort.length - 1;
 const pct = denom > 0 ? (lower / denom) * 100 : 100;
 return round2(pct);
}

/**
 * Attendance aggregate for a class: status counts + rate (present / total).
 * @returns {{present:number, absent:number, tardy:number, leave:number, rate:number}}
 */
export function attendanceAggregate(attendance, { class_id = '' } = {}) {
 const rows = (Array.isArray(attendance) ? attendance : []).filter((a) => !class_id || a.class_id === class_id);
 const counts = { present: 0, absent: 0, tardy: 0, leave: 0 };
 for (const a of rows) { if (Object.prototype.hasOwnProperty.call(counts, a.status)) counts[a.status] += 1; }
 const total = rows.length;
 const rate = total > 0 ? counts.present / total : 0;
 return { ...counts, rate };
}

/**
 * Staffing ratio (students/teachers) for a school; null when no teachers.
 * @returns {number|null}
 */
export function staffingRatio(students, teachers, { school_id = '' } = {}) {
 const staff = (Array.isArray(teachers) ? teachers : []).filter((t) => !school_id || (t.school_id || '') === school_id);
 const stu = (Array.isArray(students) ? students : []).filter((s) => !school_id || (s.school_id || '') === school_id);
 if (staff.length === 0) return null;
 return round2(stu.length / staff.length);
}

/**
 * Per-question miss stats for a worksheet (no student names).
 * @param {Array<object>} question_results rows ({worksheet_id, student_id, question_id, correct})
 * @param {{worksheet_id?: string}} opts
 * @returns {{question_id:string, missed_count:number, total_count:number, miss_rate:number}[]}
 */
export function questionMissStats(question_results, { worksheet_id = '' } = {}) {
 const rows = (Array.isArray(question_results) ? question_results : [])
   .filter((r) => r && (!worksheet_id || String(r.worksheet_id) === String(worksheet_id)));
 const byQ = new Map();
 for (const r of rows) {
  const qid = String(r.question_id || '');
  if (!qid) continue;
  if (!byQ.has(qid)) byQ.set(qid, new Map()); // student_id -> correct (last write wins)
  const sid = String(r.student_id || '');
  if (!sid) continue;
  byQ.get(qid).set(sid, r.correct === true);
 }
 const out = [];
 for (const [question_id, byStudent] of byQ.entries()) {
  const total_count = byStudent.size;
  let missed_count = 0;
  for (const correct of byStudent.values()) if (!correct) missed_count += 1;
  const miss_rate = total_count > 0 ? round2((missed_count / total_count) * 100) : 0;
  out.push({ question_id, missed_count, total_count, miss_rate });
 }
 out.sort((a, b) => b.miss_rate - a.miss_rate || a.question_id.localeCompare(b.question_id, undefined, { numeric: true }));
 return out;
}
