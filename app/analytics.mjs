// Pacific Atlantic School Management System — analytics pure functions (school data analytics).
// Computes cohort aggregates, privacy-preserving ranks, attendance stats, staffing ratios.
// Pure: no db, no IPC, no secrets; caller supplies scoped data (server-side scoping upstream).

/* CHANGE-NOTE 2026-12-11
 * CHANGED: Canonical PASMS-first ecosystem hierarchy documented; no metric behavior changed.
 * CURRENT-GOAL: PASMS matching + scoring + matching output; PASMS → Pedalion → Skorz → Class Glasses; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components; match Class Glasses analytics + PASMS richer stats + matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching rendered + printed + key + sheet + QR + per-page + per-question output + matching output.
 * OTHER-APPS: Class Glasses has calcPercent/recordPercent/rankStudent/classAverage/classAssessmentAverage/comparisonByAssessment + term/assessment dashboards; Skorz emits matching + percent + per-question + score; Pedalion supplies printed + rendered + key + sheet + QR + per-question + matching output + answer_key; none replaces PASMS grades + scoring.
 * PEDALION-ATTENTION: Pedalion must emit/confirm worksheet_id, grade/subject/topic, question_ids, answer_key, points_per_question, printed IDs; no secrets. PASMS grade shape has no class_id; no per-question rows until approved. Do not add a second grading authority.
 * VERIFY: node --test tests/analytics.test.mjs tests/ecosystem-hierarchy.test.mjs tests/*.test.mjs; preserve gradeFromPercent rounding + C70/B80/A90/F70 + single authority. */

/* FIXME(PEDALION-ATTENTION): Analytics matching Class Glasses requires approved Pedalion worksheet + per-question contract; see CURRENT-GOAL. */

import { gradeFromPercent } from '../sms/grading.mjs';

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

// ---------- Analytics Phase A1: Class Glasses parity + PASMS-richer stats ----------
// Internal `class_id` on analytics-only normalized records is inferred from classes.student_ids; it is NEVER added to persisted PASMS grades.
// PASMS has `score_percent`, not Class Glasses `pointsScored/pointsPossible`, unless explicitly supplied to `recordPercent` by an adapter.

export function calcPercent(scored, possible) {
 const s = Number(scored); const p = Number(possible);
 if (!Number.isFinite(s) || !Number.isFinite(p) || p === 0) return null;
 return (s / p) * 100;
}

export function validScore(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null; }

export function recordPercent(r) {
 if (!r || typeof r !== 'object') return null;
 if (r.score_percent != null && typeof r.score_percent === 'number' && Number.isFinite(r.score_percent)) return validScore(r.score_percent);
 if (r.percent != null && typeof r.percent === 'number' && Number.isFinite(r.percent)) return validScore(r.percent);
 if (r.pointsScored != null || r.points_scored != null) {
  const scored = Number(r.pointsScored ?? r.points_scored);
  const possible = Number(r.pointsPossible ?? r.points_possible ?? r.pointsGiven ?? r.points_given);
  const pct = calcPercent(scored, possible); return pct == null ? null : validScore(pct);
 }
 return null;
}

function mean(values) { return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null; }
function sorted(values) { return [...values].sort((a, b) => a - b); }
function quantile(values, q) {
 if (!values.length) return null; const s = sorted(values); const pos = (s.length - 1) * q; const base = Math.floor(pos); const rest = pos - base;
 return round2(s[base + 1] == null ? s[base] : s[base] + rest * (s[base + 1] - s[base]));
}
function stddev(values) { if (!values.length) return null; const m = values.reduce((a,b)=>a+b,0)/values.length; return round2(Math.sqrt(values.reduce((a,b)=>a+(b-m)**2,0)/values.length)); }
function percent(n, d) { return d ? round2((n / d) * 100) : null; }

export function scoreSummary(values) {
 const nums = (Array.isArray(values) ? values : []).filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100).sort((a,b)=>a-b);
 if (!nums.length) return { count:0, average:null, median:null, min:null, max:null, range:null, q1:null, q3:null, iqr:null, standardDeviation:null, passRate:null };
 const min = nums[0]; const max = nums[nums.length - 1]; const q1 = quantile(nums, .25); const q3 = quantile(nums, .75);
 return { count:nums.length, average:mean(nums), median:quantile(nums, .5), min, max, range:round2(max-min), q1, q3, iqr:q1==null||q3==null?null:round2(q3-q1), standardDeviation:stddev(nums), passRate:percent(nums.filter((n)=>gradeFromPercent(n).passed).length,nums.length) };
}

export function letterDistribution(records) {
 const rows = (Array.isArray(records) ? records : []).filter((r) => recordPercent(r) != null);
 const out = { A:0, B:0, C:0, F:0, passed:0, failed:0 };
 for (const r of rows) {
  const pct = recordPercent(r); const authoritative = gradeFromPercent(pct ?? 0); const letter = authoritative.letter; out[letter]++;
  if (authoritative.passed) out.passed++; else out.failed++;
 }
 return { total:rows.length, counts:{ A:out.A,B:out.B,C:out.C,F:out.F }, passed:out.passed, failed:out.failed, letterDistribution:{ A:out.A,B:out.B,C:out.C,F:out.F }, passRate:percent(out.passed,rows.length), failRate:percent(out.failed,rows.length) };
}

export function studentAverages(records, scopeClassIds = null) {
 const rows = (Array.isArray(records) ? records : []).filter((r) => recordPercent(r) != null && (!scopeClassIds || scopeClassIds.includes(r.class_id)));
 const m = new Map();
 for (const r of rows) { if(!m.has(r.student_id)) m.set(r.student_id, []); m.get(r.student_id).push(recordPercent(r)); }
 return [...m.entries()].map(([studentId, vals]) => ({ studentId, student_id:studentId, average:mean(vals), gradeCount:vals.length })).filter((x)=>x.average!=null).sort((a,b)=>b.average-a.average || String(a.studentId).localeCompare(String(b.studentId)));
}

export function rankStudent(records, studentId, scopeClassIds = null) {
 const avgs = studentAverages(records, scopeClassIds); const idx = avgs.findIndex((x)=>x.studentId===studentId);
 if (idx === -1) return { rank:null,total:avgs.length,average:null }; return { rank:idx+1,total:avgs.length,average:avgs[idx].average };
}

export function classAverage(records, classId, term = null) {
 const rows = (Array.isArray(records) ? records : []).filter((r)=>r.class_id===classId && (!term || r.term===term) && recordPercent(r)!=null);
 return mean(studentAverages(rows, [classId]).map((x)=>x.average)); // classAverage uses per-student equal weighting (Class Glasses metric library).
}

export function schoolAverage(records, term = null) { return mean(studentAverages((records||[]).filter((r)=>!term || r.term===term)).map((x)=>x.average)); }

export function studentTermSummary(records, studentId) {
 const terms = ['Term 1','Term 2','Term 3'];
 return terms.map((term)=> { const rows=(records||[]).filter((r)=>r.student_id===studentId && r.term===term && recordPercent(r)!=null); const vals=rows.map(recordPercent); return { term, average:mean(vals), count:vals.length,total:rows.length }; }).filter((t)=>t.total>0 || t.term!=='Term 3');
}

export function classAssessmentAverage(records, classId, term = null) {
 const rows=(records||[]).filter((r)=>r.class_id===classId && (!term || r.term===term) && recordPercent(r)!=null); const by=new Map();
 for(const r of rows){ const key=`${r.term||''}||${r.assessment_name||r.assessmentName||r.subject_id||''}`; if(!by.has(key)) by.set(key,{term:r.term||'',assessmentName:r.assessment_name||r.assessmentName||r.subject_id||'',values:[]}); by.get(key).values.push(recordPercent(r)); }
 return [...by.values()].map((x)=>({term:x.term,assessmentName:x.assessmentName,average:mean(x.values)})).filter((x)=>x.average!=null);
}

export function comparisonByAssessment(records, studentId, classId) {
 const terms=['Term 1','Term 2','Term 3']; const names=[...new Set((records||[]).filter((r)=>r.class_id===classId || r.student_id===studentId).map((r)=>r.assessment_name||r.assessmentName||r.subject_id||'').filter(Boolean))]; const out=[];
 for(const term of terms) for(const name of names){ const s=(records||[]).filter((r)=>r.student_id===studentId&&(r.term===term)&&(r.assessment_name||r.assessmentName||r.subject_id||'')===name).map(recordPercent).filter((v)=>v!=null); const c=(records||[]).filter((r)=>r.class_id===classId&&(r.term===term)&&(r.assessment_name||r.assessmentName||r.subject_id||'')===name).map(recordPercent).filter((v)=>v!=null); if(!s.length&&!c.length) continue; out.push({term,assessmentName:name,student:mean(s),classAvg:mean(c)}); } return out;
}

export function classDistribution(records, classId) { return studentAverages((records||[]).filter((r)=>r.class_id===classId)).map((x)=>({studentId:x.studentId,average:x.average})); }

export function groupBreakdown(records, keyFn, nameFn = keyFn) {
 const groups=new Map(); for(const r of (records||[])){ const p=recordPercent(r); if(p==null) continue; const id=String(keyFn(r)||'(unspecified)'); if(!groups.has(id)) groups.set(id,{id,name:String(nameFn(r)||id),values:[],students:new Set(),records:[]}); const g=groups.get(id); g.values.push(p); if(r.student_id)g.students.add(r.student_id); g.records.push({...r,score_percent:p}); }
 return [...groups.values()].map((g)=> { const s=scoreSummary(g.values); const letters=letterDistribution(g.records); return { id:g.id,name:g.name,gradeCount:g.values.length,studentCount:g.students.size,average:s.average,median:s.median,min:s.min,max:s.max,passRate:letters.passRate,letterDistribution:letters.letterDistribution,scoreSummary:s }; }).sort((a,b)=>(b.average??-1)-(a.average??-1) || a.name.localeCompare(b.name));
}

export function attendanceBreakdown(attendance, { class_id='' } = {}) {
 const agg=attendanceAggregate(attendance,{class_id}); const total=agg.present+agg.absent+agg.tardy+agg.leave; return {...agg,total,nonPresent:total-agg.present,rate:total?round2(agg.present/total):0,presentRate:percent(agg.present,total),absentRate:percent(agg.absent,total),tardyRate:percent(agg.tardy,total),leaveRate:percent(agg.leave,total),nonPresentRate:percent(total-agg.present,total)};
}

export function termTrends(records, studentId, classId='', schoolId='') {
 const rows=records||[]; const terms=[...new Set(rows.filter((r)=>recordPercent(r)!=null && r.term).map((r)=>String(r.term)))].sort((a,b)=>a.localeCompare(b)); let previous=null;
 return terms.map((term)=> { const termRows=rows.filter((r)=>r.term===term); const studentRows=termRows.filter((r)=>r.student_id===studentId); const classRows=classId ? termRows.filter((r)=>r.class_id===classId) : termRows; const schoolRows=schoolId ? termRows.filter((r)=>r.school_id===schoolId) : termRows; const student=mean(studentRows.map(recordPercent).filter((v)=>v!=null)); const classAverage=mean(classRows.map(recordPercent).filter((v)=>v!=null)); const schoolAverage=mean(schoolRows.map(recordPercent).filter((v)=>v!=null)); const result={term,student,classAverage,schoolAverage,gradeCount:studentRows.length,improvement:student!=null&&previous!=null?round2(student-previous):null}; previous=student??previous; return result; });
}

export { mean, round2, percent };
