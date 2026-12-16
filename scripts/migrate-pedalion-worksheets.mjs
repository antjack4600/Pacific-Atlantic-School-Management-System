#!/usr/bin/env node
// Additive Pedalion worksheet + quiz + printed + online migration; no secrets output; no overwriting; no pushed.
//
// CHANGE-NOTE 2026-12-08
// CHANGED: CLI reads real Pedalion JSON + optional verified printed output + backup; prints counts + safe ids/status only.
// CURRENT-GOAL: Backfill shared numeric worksheet_id + key/sheet + per-question + printed QR + sync_pending safely.
// OTHER-APPS: Pedalion source; Skorz key + scan; Class Glasses shared ids; PASMS `worksheets`.
// PEDALION-ATTENTION: Do not print answer key + answer sheet key + secrets; verified printed output required; unmatched needs_review.
// VERIFY: node --test tests/worksheet-migration.test.mjs; full test + dist + SMOKE=1.
//
// PASMS-HANDOFF:
// from_app: Pedalion
// to_app: PASMS
// status: in-progress
// what: Additive legacy Pedalion worksheet + answer key + rendered printed + QR + key/sheet + per-question + points backfill.
// data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
// notes: no overwrite + no duplicate + no secrets + no invented + no renumber + preserve legacy + `sync_pending` + `needs_review` + `conflict`.
// date: 2026-12-08
// author: OpenCode

import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { migratePedalionWorksheets } from '../sms/worksheet-store.mjs';

async function readJson(file, fallback) {
  if (!file) return fallback;
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

const repo = process.env.PEDALION_REPO || '/home/anthony/Desktop/Edtech Products';
const assignmentsFile = process.env.PEDALION_ASSIGNMENTS || process.argv[2] || path.join(repo, 'assignments_complete', 'english_assignments.json');
const answerKeysFile = process.env.PEDALION_ANSWER_KEYS || process.argv[3] || path.join(repo, 'assignments_complete', 'answer_keys.json');
const printedOutputsFile = process.env.PEDALION_PRINTED_OUTPUTS || process.argv[4] || '';
const renderedFile = process.env.PEDALION_RENDERED || '';
const dataFile = process.env.PASMS_DATA_FILE || path.join(os.tmpdir(), 'pasms-shared-worksheets-migration.json');
const backupPath = process.env.BACKUP_PATH || process.argv[5] || '';

const assignments = await readJson(assignmentsFile, { items: [] });
const answerKeys = await readJson(answerKeysFile, { items: [] });
const printedOutputs = await readJson(printedOutputsFile, []);
const rendered = await readJson(renderedFile, []);
const db = await createLocalFirestore(dataFile);
const result = await migratePedalionWorksheets(db, {
  assignments,
  answerKeys,
  printedOutputs,
  rendered,
  backupPath,
  source_app: 'pedalion',
  created_by: process.env.PASMS_USER_ID || 'migration',
  teacher_id: process.env.TEACHER_ID || process.env.PASMS_USER_ID || 'migration',
  school_id: process.env.SCHOOL_ID || '',
});

// Print names + counts + safe ids + statuses only. Never print answer keys + answer sheets + rendered key + secrets.
console.log(JSON.stringify({
  source_files: { assignments: path.basename(assignmentsFile), answer_keys: path.basename(answerKeysFile), printed_outputs: printedOutputsFile ? path.basename(printedOutputsFile) : null },
  counts: {
    received_assignments: Array.isArray(assignments) ? assignments.length : (assignments.items?.length || 0),
    received_answer_keys: Array.isArray(answerKeys) ? answerKeys.length : (answerKeys.items?.length || 0),
    written: result.written,
    imported: result.imported,
    skippedDuplicates: result.skippedDuplicates,
    skipped: result.skipped,
    duplicate: result.duplicate,
    conflict: result.conflict,
    sync_pending: result.sync_pending,
    needs_review: result.needs_review,
    synced: result.synced,
    errors: result.errors.length,
  },
  worksheets: result.worksheets, // safe {worksheet_id,status}
  errors: result.errors.map((e) => ({ source_id: e.source_id || null, status: e.status || 'error', error_code: e.error_code || 'invalid-argument' })),
}, null, 2));
