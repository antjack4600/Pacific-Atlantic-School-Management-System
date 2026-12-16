// Report card: accumulative term score from ACADEMIC grades only.
// No attendance / integrity / "understanding" factors. Single American authority (letter/passed already on grades; re-derivable).
// Modeled on a per-subject spreadsheet (Points Scored / Points Given; per-term; per-subject) — NOT copying any other scale.
import { gradeFromPercent } from '../sms/grading.mjs';

// Build a report card for one student + optional term. Returns per-subject + overall accumulative scores.
export function buildReportCard(grades, student_id, term = null) {
  // Accumulative term score from ACADEMIC grades only. When a term filter is given, count grades in that term (or untagged).
  const inTerm = (grades || []).filter((g) => g.student_id === student_id && (term == null || term === '' || g.term === term || g.term == null));

  const subjects = {};
  for (const g of inTerm) {
    const key = g.subject_id ?? 'general';
    if (!subjects[key]) subjects[key] = { subject_id: key, scores: [], count: 0 };
    const pct = typeof g.score_percent === 'number' ? g.score_percent : null;
    if (pct != null) { subjects[key].scores.push(pct); subjects[key].count++; }
  }

  const subjectRows = Object.values(subjects).map((s) => {
    const accumulative = round1(mean(s.scores));
    const auth = gradeFromPercent(accumulative); // single authority on the accumulative score
    return { subject_id: s.subject_id, count: s.count, accumulative_score_percent: accumulative, letter: auth.letter, passed: auth.passed, level: auth.level };
  }).sort((a, b) => a.subject_id.localeCompare(b.subject_id));

  const overallScores = inTerm.map((g) => (typeof g.score_percent === 'number' ? g.score_percent : null)).filter((n) => n != null);
  const overallAccumulative = round1(mean(overallScores));
  const overallAuth = gradeFromPercent(overallAccumulative);

  return {
    student_id,
    term: term || null,
    // accumulative term score across subjects (academic only)
    overall: { accumulative_score_percent: overallAccumulative, letter: overallAuth.letter, passed: overallAuth.passed, level: overallAuth.level, grades_counted: overallScores.length },
    subjects: subjectRows,
    // explicitly academic-only
    based_on: 'academic scores only',
  };
}

// Report-card CSV (spreadsheet-compatible) — flat scalar rows per subject + overall row.
export function reportCardToCsv(rc) {
  const cols = ['student_id', 'term', 'subject_id', 'count', 'accumulative_score_percent', 'letter', 'passed', 'level'];
  const esc = (v) => { const s0 = v == null ? '' : String(v); const s = /^[=+\-@\t\r]/.test(s0) ? "'" + s0 : s0; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [cols.join(',')];
  for (const s of rc.subjects || []) rows.push([rc.student_id, rc.term, s.subject_id, s.count, s.accumulative_score_percent, s.letter, s.passed, s.level].map(esc).join(','));
  rows.push([rc.student_id, rc.term, 'OVERALL', rc.overall.grades_counted, rc.overall.accumulative_score_percent, rc.overall.letter, rc.overall.passed, rc.overall.level].map(esc).join(','));
  return rows.join('\r\n') + '\r\n';
}

function mean(a) { return a.length ? a.reduce((s, n) => s + n, 0) / a.length : 0; }
function round1(n) { return Math.round((n + Number.EPSILON) * 10) / 10; }
