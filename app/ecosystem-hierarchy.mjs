// CHANGE-NOTE 2026-12-11
// CHANGED: Canonical ecosystem hierarchy + standalone component invariant.
// CURRENT-GOAL: Keep PASMS, Pedalion, Skorz, Class Glasses aligned on scope + responsibility.
// OTHER-APPS: Pedalion supplies assignments; Skorz scans; Class Glasses aggregates; PASMS owns matching + scoring.
// PEDALION-ATTENTION: Keep Pedalion generated output matching PASMS contracts; no Pedalion repo change in this session.
// VERIFY: node --test tests/ecosystem-hierarchy.test.mjs; npm test; npm run dist; SMOKE=1 npx electron . --no-sandbox.

export const PASMS_FOCUS = 'PASMS';

export const PASMS_ECOSYSTEM_HIERARCHY = Object.freeze([
  'PASMS',
  'Pedalion',
  'Skorz',
  'Class Glasses',
]);

export const PASMS_ECOSYSTEM_APPS = Object.freeze(PASMS_ECOSYSTEM_HIERARCHY.slice(1));

export const PASMS_ECOSYSTEM_ORDER = PASMS_ECOSYSTEM_HIERARCHY.join(' → ');

export const PASMS_ECOSYSTEM_RULE = [
  'PASMS is the focus point + system of record + grading authority for the ecosystem.',
  `Hierarchy: ${PASMS_ECOSYSTEM_ORDER}; user order: PASMS then Pedalion then Skorz then Class Glasses.`,
  'Pedalion, Skorz, and Class Glasses are standalone component apps; each can run without PASMS.',
  'When linked, Pedalion supplies assignments + printed + rendered + key + sheet + QR + per-question matching output; Skorz supplies scanned matching + score + per-question output; Class Glasses reads + aggregates PASMS matching output.',
  'PASMS owns matching `worksheets`, `worksheet_id`, `answer_key`, `answer_sheet`, `question_results`, `grades`, `messages`, matching output, `version`, `key_version`, `external_ref_id`, matching `version`, matching `key_version`, matching `worksheets`, matching output + scoring; no other app replaces PASMS gradeFromPercent + matching + scoring.',
].join(' ');
