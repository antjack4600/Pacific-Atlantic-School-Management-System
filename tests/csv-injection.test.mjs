import test from 'node:test';
import assert from 'node:assert/strict';
import { gradesToCsv } from '../app/gradebook-export.mjs';
import { financeToCsv } from '../app/finance-export.mjs';
import { payrollToCsv } from '../app/payroll.mjs';
import { reportCardToCsv } from '../app/report-card.mjs';

const EVIL = '=HYPERLINK("http://evil.example","x")';

function assertNeutral(csv, label) {
  const idx = csv.indexOf('=HYPERLINK');
  assert.ok(idx >= 0, `${label}: payload missing`);
  assert.equal(csv[idx - 1], "'", `${label}: formula-leading cell was not neutralized`);
}

test('CSV exports neutralize formula-leading cells', () => {
  assertNeutral(gradesToCsv([{ student_id: 'STU-0001', subject_id: EVIL, score_percent: 80 }]), 'grades');
  assertNeutral(financeToCsv([{ record_id: 'f1', student_id: 'STU-0001', amount: 10, type: 'charge', note: EVIL }]), 'finance');
  assertNeutral(payrollToCsv([{ payroll_id: 'p1', staff_id: 's1', period_label: EVIL }]), 'payroll');
  assertNeutral(reportCardToCsv({
    student_id: 'STU-0001', term: 'Term 1',
    subjects: [{ subject_id: EVIL, count: 1, accumulative_score_percent: 80, letter: 'B', passed: true, level: 3 }],
    overall: { grades_counted: 1, accumulative_score_percent: 80, letter: 'B', passed: true, level: 3 },
  }), 'report-card');
});
