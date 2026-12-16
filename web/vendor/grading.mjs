// CHANGE-NOTE 2026-12-11
// CHANGED: Document canonical PASMS-first ecosystem hierarchy + matching + scoring authority; no grading logic changed.
// CURRENT-GOAL: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.
// OTHER-APPS: Pedalion + Skorz + ClassGlasses remain standalone + PASMS-compatible; no replacement of PASMS matching + `gradeFromPercent`.
// PEDALION-ATTENTION: No Pedalion repo edit; preserve PASMS matching + scoring contracts.
// VERIFY: npm test; full test + dist + smoke + matching + scoring checks + git diff checks.
//
// American grading authority for the School Management System.
// PASMS is first + matching + scoring + grading authority.
// Single source of truth for letter grades: fail <70; C 70–79; B 80–89; A 90–100.
// No grade path may bypass these functions.

const PASS_PERCENT = 70;
const MIN_PERCENT = 0;
const MAX_PERCENT = 100;

/**
 * Round a percentage to one decimal place the way a spreadsheet does.
 * Scaling through a decimal string avoids binary drift from `value * 10`
 * (e.g. 69.95 -> 70.0, not 69.9).
 */
function roundTo1Decimal(value) {
 const scaled = Number(`${value}e1`);
 // Exponent-notation values (e.g. 1e-7) cannot be scaled through a string.
 return (Number.isFinite(scaled) ? Math.round(scaled) : Math.round(value * 10)) / 10;
}

function assertPercent(percent, label) {
 if (typeof percent !== 'number' || !Number.isFinite(percent)) {
 throw new TypeError(`${label} must be a finite number`);
 }
 if (percent < MIN_PERCENT || percent > MAX_PERCENT) {
 throw new RangeError(`${label} must be between 0 and 100`);
 }
}

/**
 * Map a percentage to the American letter grade.
 * The percent is rounded to one decimal first, then banded:
 * F < 70, C 70–79.9, B 80–89.9, A 90–100.
 *
 * @param {number} percent 0–100
 * @returns {{ letter: 'A'|'B'|'C'|'F', passed: boolean, level: string }}
 */
export function gradeFromPercent(percent) {
 assertPercent(percent, 'percent');
 const rounded = roundTo1Decimal(percent);

 let letter;
 if (rounded >= 90) letter = 'A';
 else if (rounded >= 80) letter = 'B';
 else if (rounded >= PASS_PERCENT) letter = 'C';
 else letter = 'F';

 return {
 letter,
 passed: rounded >= PASS_PERCENT,
 level: letter,
 };
}

/**
 * Average a list of percentage scores, rounded to one decimal.
 *
 * @param {number[]} scores non-empty list of 0–100 percentages
 * @returns {number}
 */
export function aggregatePercent(scores) {
 if (!Array.isArray(scores) || scores.length === 0) {
 throw new TypeError('scores must be a non-empty array of numbers');
 }
 for (const score of scores) {
 assertPercent(score, 'each score');
 }
 const total = scores.reduce((sum, score) => sum + score, 0);
 return roundTo1Decimal(total / scores.length);
}
