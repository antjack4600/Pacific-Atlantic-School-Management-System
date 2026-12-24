// PASMS Analytics Phase A2-A5 + shared Pedalion worksheets; additive; no other apps; no secrets; no payment.
// ECOSYSTEM HIERARCHY: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components; no replacement of PASMS matching + `gradeFromPercent`.
// PASMS-HANDOFF: from_app=Class Glasses|Skorz|Pedalion; to_app=PASMS; shared `worksheet_id`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`; no overwrite; no grading bypass.
// CHANGE-NOTE 2026-12-11
// CHANGED: Pedalion worksheet + quiz + printed + QR + key/sheet + per-question + score + feedback + event + no duplicate + no overwriting + sync; canonical PASMS-first ecosystem hierarchy documented; runtime matching + scoring unchanged.
// CURRENT-GOAL: Pedalion-created assignments + quizzes + worksheets + tests shared `worksheet_id` + key + sheet + QR + per-question + PASMS + Skorz + Class Glasses; PASMS matching + scoring + matching output first.
// PEDALION-ATTENTION: Register printed + online + scan + hybrid; `answer_key`, `answer_sheet`, `question_id`, `question_ids`, `points_per_question`, `total_points`; no key output; `sync_pending`.
// VERIFY: node --test tests/pedalion-*.test.mjs tests/shared-worksheets*.test.mjs; full test + renderer + preload + dist + SMOKE=1.
import { createAssessmentResult, createSkorzScanAdapter, createPedalionScoreAdapter, classGlassesToAnalytics, questionMissStats, worksheetAnalytics } from '../analytics-extended.mjs';
import { registerPedalionWorksheet, registerPedalionQuiz, migratePedalionWorksheets, listWorksheets, getWorksheet, listQuestionResults, recordQuestionResults, verifyPrintedMultipleChoiceRegistration } from '../../sms/worksheet-store.mjs';
import { mintPrintedQrPayload, rejectSharedWorksheetSecrets } from '../../sms/shared-worksheets.mjs';
import { safeRenderWorksheet } from '../shared-worksheets-trusted.mjs';
import { gradeFromPercent } from '../../sms/grading.mjs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { can } from '../roles.mjs';
import os from 'node:os';

const WORKSHEET_ID_RE = /^\d{6}$/;
const SOURCE_APP_PEDALION = 'pedalion';

function trustedActor() { return { uid:'', role:'', school_id:'', teacher_id:'', class_id:'', pasms_user_id:'', ...(arguments[0] || {}) }; } // server-built only; request fields can't reach here.

function pedalionActor(ACTOR = {}) {
 return { ...ACTOR, uid:ACTOR.uid || 'local-admin', pasms_user_id:ACTOR.pasms_user_id || ACTOR.uid || 'local-admin', teacher_id:ACTOR.teacher_id || ACTOR.uid || 'local-admin', school_id:ACTOR.school_id || '', class_id:ACTOR.class_id || '', source_app:'server' };
}

function sharedWorksheetId(args = {}) { return String(args.worksheet_id ?? args.printed_id ?? args.printedId ?? args.shared_worksheet_id ?? args.sharedWorksheetId ?? args.printed_id_verified ?? '').trim(); }

function invalid(message) { throw new Error(`invalid-argument: ${message}`); }
function numeric(value, name, { positive = false } = {}) { if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || positive && value <= 0) invalid(`${name} verified finite numeric required`); return value; }

function scorePercentFrom(args = {}) {
 const score_percent=args.score_percent ?? args.percent ?? args.scorePercent ?? args.percentScore;
 if (score_percent != null) { numeric(score_percent,'score_percent'); if(score_percent > 100) invalid('score_percent must be 0-100'); return score_percent; }
 const score=args.points_scored ?? args.pointsScored ?? args.points_scored ?? args.score;
 const possible=args.points_possible ?? args.pointsPossible ?? args.totalPointsPossible ?? args.total_points ?? args.totalPoints;
 if (score != null && possible != null) { numeric(score,'points_scored'); numeric(possible,'points_possible',{positive:true}); if(score>possible) invalid('points_scored cannot exceed points_possible'); return Math.round((score / possible * 100 + Number.EPSILON) * 10) / 10; }
 return null;
}

function verifyPoints(args = {}) {
 const score=args.points_scored ?? args.pointsScored;
 const possible=args.points_possible ?? args.pointsPossible ?? args.totalPointsPossible ?? args.total_points ?? args.totalPoints;
 if (score == null && possible == null) return;
 numeric(score ?? 0,'points_scored'); numeric(possible,'points_possible',{positive:true}); if ((score ?? 0) > possible) invalid('points_scored cannot exceed points_possible');
 const pct=Math.round(((score ?? 0) / possible * 100 + Number.EPSILON) * 10) / 10;
 for (const key of ['percent','score_percent','scorePercent','percentScore']) if (args[key] != null && (typeof args[key] !== 'number' || !Number.isFinite(args[key]) || Math.abs(args[key] - pct) > 0.05)) invalid(`${key} must match recomputed points percent`);
}

function questionResultsInput(args = {}) { return Array.isArray(args.question_results) ? args.question_results : (Array.isArray(args.questionResults) ? args.questionResults : (Array.isArray(args.results) ? args.results : [])); }

async function verifySharedWorksheet(db, worksheet_id, { requirePrinted = false, fallbackWorksheet = null } = {}) {
 if (!worksheet_id) invalid('worksheet_id required for shared scan + per-question + printed output');
 if (!WORKSHEET_ID_RE.test(worksheet_id)) invalid('worksheet_id must be numeric 6-digit string');
 let worksheet=null;
 if(db && typeof db.collection==='function') worksheet=await getWorksheet(db,worksheet_id);
 else if(fallbackWorksheet && typeof fallbackWorksheet==='object') worksheet={...fallbackWorksheet,worksheet_id:fallbackWorksheet.worksheet_id||worksheet_id};
 if(!worksheet) throw new Error('not-found: worksheet not found');
 const question_ids=Array.isArray(worksheet.question_ids)?worksheet.question_ids.map(String):Object.keys(worksheet.questions||{});
 if (!question_ids.length) invalid('worksheet question_ids required');
 const hasRenderedQuestions=worksheet.questions && typeof worksheet.questions==='object' && Object.keys(worksheet.questions).length>0;
 if(hasRenderedQuestions) for(const qid of question_ids) if(!worksheet.questions[qid]) invalid(`missing rendered question ${qid}`);
 if(requirePrinted){ if(!worksheet.answer_key || !worksheet.answer_sheet || !worksheet.printed_qr_payload) invalid('matching printed + key + answer_sheet + QR + rendered + points verified required'); if(worksheet.printed_qr_payload!==worksheet_id) invalid('printed QR `worksheet_id` mismatch'); if(!verifyPrintedMultipleChoiceRegistration(worksheet)) invalid('verified printed key + answer_sheet + QR + rendered + per-page + per-question + points + match + `worksheet_id` + `key_version` + `version` required'); }
 return { worksheet, question_ids };
}

function verifyQuestionResults(rows, worksheet, question_ids) {
 if (!rows.length) return [];
 const points_per_question=worksheet.points_per_question||{}; const answer_key=worksheet.answer_key||{}; const external_base='pedalion';
 return rows.map((q,i)=>{
  rejectSharedWorksheetSecrets(q); if(JSON.stringify(q).includes('__unreviewed__')) invalid('__unreviewed__ blocks confirm');
  const question_id=String(q.question_id ?? q.id ?? '').trim(); if(!question_id) invalid('question_id required'); if(!question_ids.includes(question_id)) invalid(`question_id ${question_id} not in worksheet`);
  if(typeof q.correct !== 'boolean') invalid('question correct boolean required');
  const points_awarded=numeric(q.points_awarded ?? q.pointsAwarded ?? 0,'points_awarded'); const possible=numeric(q.points_possible ?? q.pointsPossible ?? points_per_question[question_id] ?? answer_key[question_id]?.points ?? 0,'points_possible',{positive:true}); if(points_awarded>possible) invalid('points_awarded cannot exceed points_possible');
  const expectedPossible=typeof points_per_question[question_id]==='number'?points_per_question[question_id]:(typeof answer_key[question_id]?.points==='number'?answer_key[question_id].points:possible); if(Math.abs(possible-expectedPossible)>0.001) invalid(`points_possible for ${question_id} does not match verified per-question points`);
  return { worksheet_id:worksheet.worksheet_id, question_id, correct:q.correct===true, points_awarded, points_possible:possible, response:q.response==null?'':String(q.response), subject_id:String(q.subject_id ?? q.subject ?? worksheet.subject_id ?? 'general'), term:String(q.term ?? worksheet.term ?? ''), graded_by:q.graded_by || q.teacher_id || '', graded_at:q.graded_at || '', source_app:q.source_app==='skorz'?'skorz':SOURCE_APP_PEDALION, external_ref_id:q.external_ref_id || '', class_id:q.class_id || '', teacher_id:q.teacher_id || '', school_id:q.school_id || '', pasms_user_id:q.pasms_user_id || '', _index:i };
 });
}

function stableResultStringify(value) { if(value===null||typeof value!=='object') return JSON.stringify(value); if(Array.isArray(value)) return `[${value.map(stableResultStringify).join(',')}]`; return `{${Object.keys(value).filter((k)=>value[k]!==undefined&&!['__proto__','prototype','constructor'].includes(k)).sort().map((k)=>`${JSON.stringify(k)}:${stableResultStringify(value[k])}`).join(',')}}`; }
function resultContentHash(doc={}) { const volatile=new Set(['synced','synced_at','sync_status','sync_version','sync_error','sync_pending','retry_count','next_retry_at','read','content_hash']); const immutable=Object.fromEntries(Object.entries(doc).filter(([k])=>!volatile.has(k))); return createHash('sha256').update(stableResultStringify(immutable)).digest('hex'); }
const sharedResultQueues = new WeakMap();
async function withSharedResultLock(db, key, fn) { const dbKey=db||{}; let perDb=sharedResultQueues.get(dbKey); if(!perDb){perDb=new Map(); sharedResultQueues.set(dbKey,perDb);} const prior=perDb.get(key)||Promise.resolve(); const run=prior.catch(()=>{}).then(fn); perDb.set(key,run); try{return await run;} finally{if(perDb.get(key)===run)perDb.delete(key);} }

async function addIfAbsent(createIfAbsent, db, collection, id, doc) { rejectSharedWorksheetSecrets(doc); const content_hash=resultContentHash(doc); const docWithHash={...doc,content_hash}; try { return await createIfAbsent(db,collection,id,docWithHash); } catch(e) { if(String(e?.message||e).includes('already exists')) { const snap=db?.collection?.(collection)?.doc?.(id); const existing=snap?.get ? await snap.get() : null; const old=existing?.exists ? (existing.data()||{}) : null; if(old?.content_hash===content_hash) return null; let readRows=[]; try{ readRows=await db?.readJson?.(collection) || []; }catch{ readRows=[]; }  if(Array.isArray(readRows)&&readRows.some((row)=>row?.content_hash===content_hash)) return null; throw new Error(`conflict: ${collection}/${id} already exists; changed payload; no silently overwriting + no silently lost + no duplicate`); } throw e; } }

export function registerAnalyticsIntegrations(ipcMain, { db, store, readJson, createIfAbsent, safeDocId, createMessage, ACTOR, backupDir = path.join(os.tmpdir(), 'pasms-backups') }) { if(db && typeof db==='object' && !db.readJson){ try{ db.readJson=readJson; }catch{ /* cloud db can rely on `.collection`. */ } }
 const handleClassGlasses = async (_e, args = {}) => {
  args=args||{}; rejectSharedWorksheetSecrets(args); if(JSON.stringify(args).includes('__unreviewed__')) throw new Error('invalid-argument: __unreviewed__ blocks confirm');
  const rawRecords=Array.isArray(args.records)?args.records:[]; const isTerm3=(term)=>/^term\s*3$/i.test(String(term||''))||/^term3$/i.test(String(term||''));
  for(const rec of rawRecords){ if(!rec||typeof rec!=='object') invalid('class glasses record required'); if(isTerm3(rec.term)) continue; rejectSharedWorksheetSecrets(rec); const pointsScored=rec.pointsScored ?? rec.points_scored; const pointsPossible=rec.pointsPossible ?? rec.points_possible ?? rec.pointsGiven ?? rec.points_given; if(typeof pointsScored!=='number'||!Number.isFinite(pointsScored)||pointsScored<0) invalid('pointsScored verified finite numeric non-negative required; numeric-string rejected'); if(typeof pointsPossible!=='number'||!Number.isFinite(pointsPossible)||pointsPossible<=0) invalid('pointsPossible verified finite numeric positive required; numeric-string rejected'); if(pointsScored>pointsPossible) invalid('pointsScored cannot exceed pointsPossible'); const recomputed=Math.round(((pointsScored/pointsPossible)*100+Number.EPSILON)*10)/10; for(const key of ['percent','score_percent','scorePercent','percentScore']) if(rec[key]!=null){ if(typeof rec[key]!=='number'||!Number.isFinite(rec[key])||Math.abs(rec[key]-recomputed)>0.05) invalid(`${key} must match recomputed points percent`); } const external_ref_id=String(rec.external_ref_id??rec.assessment_id??rec.record_id??'').trim(); if(!external_ref_id) invalid('external_ref_id required; no invented'); const assessmentName=String(rec.assessmentName??rec.assessment_name??'').trim(); if(!assessmentName) invalid('assessmentName required; no invented'); const assessmentType=String(rec.assessmentType??rec.assessment_type??rec.type??rec.kind??'').trim(); if(!assessmentType) invalid('assessmentType required; no invented'); const studentId=String(rec.studentId??rec.student_id??'').trim(); const classId=String(rec.classId??rec.class_id??'').trim(); const teacherId=String(rec.teacherId??rec.teacher_id??ACTOR.teacher_id??ACTOR.uid??'').trim(); const schoolId=String(rec.schoolId??rec.school_id??ACTOR.school_id??'').trim(); const pasmsUserId=String(rec.pasms_user_id??rec.pasmsUserId??ACTOR.pasms_user_id??ACTOR.uid??'').trim(); if(!studentId||!classId||!teacherId||!schoolId||!pasmsUserId) invalid('studentId classId teacherId schoolId pasms_user_id required; sync_pending + needs_review; no invented'); const term=String(rec.term||'').trim(); if(!term) invalid('term required'); const subject=String(rec.subject??rec.subject_id??rec.subjectId??'').trim(); if(!subject) invalid('subject required; no invented'); }
  const printedOutput=args.printed===true||args.scannable===true||args.format==='printed'||args.format==='scan'; if(printedOutput){ const printed_worksheet_id=String(args.worksheet_id??args.printed_id??args.printedId??args.shared_worksheet_id??args.sharedWorksheetId??'').trim(); if(!WORKSHEET_ID_RE.test(printed_worksheet_id)) invalid('worksheet_id numeric 6-digit required'); for(const key of ['printed_id','printedId','shared_worksheet_id','sharedWorksheetId','printed_qr','printed_qr_payload','printed_qr_payload']) if(args[key]!=null&&String(args[key])!==printed_worksheet_id) invalid(`${key} matching worksheet_id required`); if(args.key_version!=null&&args.key_version!==((await getWorksheet(db,printed_worksheet_id))?.key_version)) invalid('key_version match required'); if(args.version!=null&&args.version!==((await getWorksheet(db,printed_worksheet_id))?.version)) invalid('version match required'); await verifySharedWorksheet(db,printed_worksheet_id,{requirePrinted:true}); }
  const normalized=classGlassesToAnalytics(args); const incoming=normalized.assessmentResults||[]; let written=0; let skippedDuplicates=0; let questionWritten=0; let questionSkippedDuplicates=0; let gradesWritten=0; let gradesSkippedDuplicates=0; let messagesWritten=0; let messagesSkippedDuplicates=0; let syncWritten=0; let syncSkippedDuplicates=0;
  const actor=pedalionActor(ACTOR); const synced_at=new Date().toISOString(); // output sync timestamp only; `created_at`,`graded_at`,`scanned_at`,`external_ref_id`,`event_id`,`record_id`,`source_id`,`question_id`,`worksheet_id` are not invented.
  for(const rec of incoming){ const external_ref_id=String(rec.external_ref_id||'').trim(); if(!external_ref_id) invalid('external_ref_id required; no invented'); const rawRec=rawRecords.find((r)=>String(r.external_ref_id??r.assessment_id??r.record_id??'')===external_ref_id)||{}; const id=safeDocId(`class-glasses-${external_ref_id}`); const assessmentDoc={...rec,source_app:'class-glasses',external_ref_id,worksheet_id:rec.worksheet_id||'',printed_id:rec.worksheet_id||'',printedId:rec.worksheet_id||'',shared_worksheet_id:rec.worksheet_id||'',sharedWorksheetId:rec.worksheet_id||'',feedback:rec.feedback??rec.feedback_note??rawRec.feedback??rawRec.feedback_note??'',feedback_note:rec.feedback_note??rec.feedback??rawRec.feedback_note??rawRec.feedback??'',incorrect_items:Array.isArray(rec.incorrect_items)?rec.incorrect_items.map(String):(Array.isArray(rawRec.incorrect_items)?rawRec.incorrect_items.map(String):[]),corrections:Array.isArray(rec.corrections)?rec.corrections.map(String):(Array.isArray(rawRec.corrections)?rawRec.corrections.map(String):[]),sync_pending:rec.sync_pending===true,sync_status:rec.sync_pending===true?'sync_pending':'synced',synced_at,sync_version:1}; const result=await addIfAbsent(createIfAbsent,db,'assessment_results',id,assessmentDoc); if(!result){ skippedDuplicates++; continue; } written++;
    const class_id=rec.class_id; const student_id=rec.student_id; const teacher_id=rec.teacher_id||actor.uid; const school_id=rec.school_id||actor.school_id||''; const pasms_user_id=rec.pasms_user_id||actor.pasms_user_id||actor.uid; const score_percent=rec.score_percent; if(!class_id||!student_id||!teacher_id||!school_id||!pasms_user_id||score_percent==null){ invalid('studentId classId teacherId schoolId pasms_user_id + verified score; sync_pending + needs_review; no invented grade'); }
    let grade; try{ grade=await store.submitGrade({student_id,teacher_id:undefined,subject_id:rec.subject_id||null,term:rec.term||undefined,score_percent,class_id,external_ref_id,source_app:'class-glasses',worksheet_id:rec.worksheet_id||''},{...ACTOR,...actor}); }catch(e){ if(/already exists|conflict/i.test(String(e?.message||e))){ /* grade already imported + checked + no silently overwriting; `duplicate` + `conflict`. */ if(/already exists/i.test(String(e?.message||e))){ gradesSkippedDuplicates++; } else { throw new Error(`conflict: grades external_ref_id ${external_ref_id}; no silently overwriting + no duplicate`); } } else { throw e; } } if(grade) gradesWritten++;
    const incorrect_items=Array.isArray(rec.incorrect_items)?rec.incorrect_items.map(String):(Array.isArray(rawRec.incorrect_items)?rawRec.incorrect_items.map(String):[]); const corrections=Array.isArray(rec.corrections)?rec.corrections.map(String):(Array.isArray(rawRec.corrections)?rawRec.corrections.map(String):[]); const feedback_note=typeof rec.feedback_note==='string'?rec.feedback_note:(typeof rec.feedback==='string'?rec.feedback:(typeof rawRec.feedback_note==='string'?rawRec.feedback_note:(typeof rawRec.feedback==='string'?rawRec.feedback:''))); const pointsScored=rec.points_scored; const pointsPossible=rec.points_possible; const body=[`Score summary: ${score_percent}% ${grade?.letter??''}`.trim(),pointsScored!=null&&pointsPossible!=null?`Points: ${pointsScored}/${pointsPossible}`:'',incorrect_items.length?`What was incorrect:\n${incorrect_items.map((x)=>`- ${x}`).join('\n')}`:'What was incorrect: no incorrect items reported.',corrections.length?`Corrections/notes:\n${corrections.map((x)=>`- ${x}`).join('\n')}`:'',feedback_note?`Feedback: ${feedback_note}`:'',`Assignment: ${rec.assessment_name}`,`Teacher/scan reference: ${teacher_id || external_ref_id}`,`Source app: class-glasses`,`Result id: ${external_ref_id}`].filter(Boolean).join('\n\n');
    const created_at=rec.graded_at || rec.scanned_at || rec.date_taken || rec.created_at; if(!created_at) invalid('created_at, graded_at, scanned_at, or date_taken required; no invented'); const message=createMessage({message_id:safeDocId(`class-glasses-msg-${external_ref_id}`),source_app:'class-glasses',kind:'parent',from:actor.uid,to:rec.pasms_user_id||rec.student_id||student_id,to_student_id:rec.student_id||student_id,to_pasms_user_id:rec.pasms_user_id||student_id,student_id,subject:`Assignment feedback: ${rec.assessment_name}`,body,created_at,external_ref_id,worksheet_id:rec.worksheet_id||''}); const messageCreated=await addIfAbsent(createIfAbsent,db,'messages',safeDocId(`class-glasses-msg-${external_ref_id}`),{...message,source_app:'class-glasses',external_ref_id,worksheet_id:rec.worksheet_id||'',feedback:feedback_note,feedback_note,incorrect_items,corrections}); if(messageCreated) messagesWritten++; else messagesSkippedDuplicates++;
    const event_id=safeDocId(`class-glasses-event-${external_ref_id}`); const eventCreated=await addIfAbsent(createIfAbsent,db,'sync_outbox',event_id,{event_id,event_type:'worksheet.updated',worksheet_id:rec.worksheet_id||'',source_app:'class-glasses',source_id:'',external_ref_id,pasms_user_id,teacher_id,school_id,class_id,kind:rec.assessment_type||'assignment',assessment_type:rec.assessment_type||'assignment',version:1,key_version:1,created_at,sync_pending:false,sync_status:'synced',synced_at,sync_error:'',sync_version:1,schema_version:1}); if(eventCreated) syncWritten++; else syncSkippedDuplicates++;
  }
  // Ingest into external_grade_records collection (deterministic id: source_app_external_ref_id)
  const gradeRecords = incoming.map((rec) => {
    const external_ref_id=String(rec.external_ref_id||"").trim(); if(!external_ref_id) return null;
    const pointsScored=rec.points_scored ?? rec.pointsScored ?? rec.points ?? 0;
    const pointsPossible=rec.points_possible ?? rec.pointsPossible ?? rec.pointsGiven ?? rec.points_given ?? rec.totalPointsPossible ?? rec.total_points ?? rec.totalPoints ?? 0;
    const percent=Math.round(((pointsScored/pointsPossible)*100+Number.EPSILON)*10)/10;
    return {
      source_app:'class-glasses',
      external_ref_id,
      pasms_user_id:rec.pasms_user_id||actor.pasms_user_id||actor.uid||"",
      student_id:rec.studentId||rec.student_id||"",
      class_id:rec.classId||rec.class_id||"",
      school_id:rec.schoolId||rec.school_id||actor.school_id||"",
      subject:rec.subject||rec.subject_id||"",
      assessment_name:rec.assessmentName||rec.assessment_name||"",
      assessment_type:rec.assessmentType||rec.type||rec.kind||"",
      points_scored:pointsScored,
      points_possible:pointsPossible,
      percent,
      recorded_at:rec.graded_at || rec.scanned_at || rec.date_taken || rec.created_at,
      updated_at:rec.graded_at || rec.scanned_at || rec.date_taken || rec.created_at,
      synced_at:new Date().toISOString(),
    };
  }).filter(Boolean);
  if(gradeRecords&&gradeRecords.length) for(const rec of gradeRecords){
    const id=safeDocId('class-glasses_'+rec.external_ref_id); await addIfAbsent(createIfAbsent,db,'external_grade_records',id,rec);
  }
  for(const q of normalized.question_results||[]){ const external_ref_id=String(q.external_ref_id||'').trim(); if(!external_ref_id) invalid('question_results external_ref_id required; no invented'); const id=safeDocId(`${q.worksheet_id}__${q.student_id}__${q.question_id}`); const created=await addIfAbsent(createIfAbsent,db,'question_results',id,{...q,class_id:q.class_id,teacher_id:q.teacher_id||ACTOR.teacher_id||ACTOR.uid,school_id:q.school_id||ACTOR.school_id||'',pasms_user_id:q.pasms_user_id||ACTOR.pasms_user_id||ACTOR.uid,source_app:'class-glasses',external_ref_id}); if(created) questionWritten++; else questionSkippedDuplicates++; }
  return {written,skippedDuplicates,received:incoming.length,questionWritten,questionSkippedDuplicates,gradesWritten,gradesSkippedDuplicates,messagesWritten,messagesSkippedDuplicates,syncWritten,syncSkippedDuplicates,status:skippedDuplicates>0&&written===0?'duplicate':'done',duplicate:skippedDuplicates>0&&written===0,conflict:false,sync_pending:args.sync_pending===true,needs_review:args.needs_review===true,synced:written+questionWritten+gradesWritten+messagesWritten+syncWritten>0,sync_status:'synced',sync_error:'',synced_at,sync_version:1,question_results:normalized.question_results||[],feedback:args.feedback||args.feedback_note||null,feedback_note:args.feedback_note||args.feedback||'',finalGrade:normalized.finalGrade,classes:normalized.classes.length,students:normalized.students.length,records:normalized.records.length,assessment_results:incoming,worksheets:normalized.records.filter((r)=>r.worksheet_id).map((r)=>({worksheet_id:r.worksheet_id,external_ref_id:r.external_ref_id||'',source_app:'class-glasses'}))};
 };

 ipcMain.handle('sms:importClassGlasses', async (_e,args={}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const class_glasses_args=args||{}; const class_glasses_external=Array.isArray(class_glasses_args.records)&&class_glasses_args.records.length ? String(class_glasses_args.records[0]?.external_ref_id ?? class_glasses_args.records[0]?.assessment_id ?? class_glasses_args.records[0]?.record_id ?? '') : String(class_glasses_args.external_ref_id ?? class_glasses_args.id ?? class_glasses_args.record_id ?? ''); return withSharedResultLock(db,`class-glasses:${class_glasses_external}`,()=>handleClassGlasses(_e,class_glasses_args));
 });

 const handleSkorzScan = async (_e,args={}) => {
  args=args||{}; rejectSharedWorksheetSecrets(args); if(JSON.stringify(args).includes('__unreviewed__')) throw new Error('invalid-argument: __unreviewed__ blocks confirm');
  if(args.confirmed!==true) return {status:'pending-review',requiresTeacherConfirmation:true,written:0,questionWritten:0,sync_pending:true,synced:false,sync_status:'pending-review',sync_error:'teacher confirmation required',needs_review:true,reason:'teacher confirmation required'};
  // `__unreviewed__`, secrets, prototype + `letter/passed/level` rejected/ignored; `confirmed=true`; teacher review; no auto-confirm.
  const worksheet_id=String(args.worksheet_id ?? args.printed_id ?? args.printedId ?? args.shared_worksheet_id ?? args.sharedWorksheetId ?? '').trim(); let shared=null;
  if(worksheet_id){
   if(!WORKSHEET_ID_RE.test(worksheet_id)) throw new Error('invalid-argument: worksheet_id numeric 6-digit required');
   const hasWorksheetSource=Boolean(db && typeof db.collection==='function' || args.worksheet || args.stored_worksheet || args.printed_worksheet || args.stored_answer_key || args.answer_key);
   if(hasWorksheetSource){
   if(db && typeof db.collection==='function') shared=await getWorksheet(db,worksheet_id); else shared=args.worksheet || args.stored_worksheet || args.printed_worksheet || null;
   if(!shared && args.stored_answer_key) shared={answer_key:args.stored_answer_key}; if(!shared && args.answer_key) shared={answer_key:args.answer_key};
   if(!shared) throw new Error('not-found: shared worksheet not found'); shared={...shared,worksheet_id}; const question_ids=Array.isArray(shared.question_ids)?shared.question_ids.map(String):Object.keys(shared.questions||{}); if(!question_ids.length) throw new Error('invalid-argument: worksheet question_ids required');
   if(!shared.answer_key || typeof shared.answer_key!=='object') throw new Error('invalid-argument: stored answer_key required; no retype'); if(args.answer_sheet_match===false || args.answerSheetMatch===false || args.printed_answer_sheet_match===false || args.key_match===false || args.printed_match===false || args.rendered_match===false || args.qr_scan===false) throw new Error('invalid-argument: matching printed answer_sheet + rendered + key + QR match required'); if((shared.printed || shared.scannable || args.printed===true || args.scannable===true || args.printed_answer_sheet) && !shared.answer_sheet && !shared.answer_sheet_url && !args.answer_sheet && !args.printed_answer_sheet) throw new Error('invalid-argument: matching printed answer_sheet required'); if(shared.printed_qr_payload && shared.printed_qr_payload!==worksheet_id) throw new Error('invalid-argument: printed QR `worksheet_id` mismatch'); if(args.printed_qr_payload && args.printed_qr_payload!==worksheet_id) throw new Error('invalid-argument: printed QR `worksheet_id` mismatch'); if(args.printed_id && String(args.printed_id)!==worksheet_id) throw new Error('invalid-argument: printed_id mismatch'); if(args.printedId && String(args.printedId)!==worksheet_id) throw new Error('invalid-argument: printedId mismatch');
   // per-question `points_per_question` + `total_points` verified against rendered printed output + key + sheet + QR + match for printed + scan-able output.
   const points_per_question=shared.points_per_question||{}; const answer_key=shared.answer_key||{}; const printedOutput=shared.printed===true||shared.scannable===true||args.printed===true||args.scannable===true; if(printedOutput){ if(!shared.answer_sheet && !shared.answer_sheet_url && !args.answer_sheet && !args.printed_answer_sheet) throw new Error('invalid-argument: matching printed answer_sheet required'); if(shared.total_points!=null && (typeof shared.total_points!=='number'||!Number.isFinite(shared.total_points)||shared.total_points<=0)) throw new Error('invalid-argument: total_points verified positive required'); for(const qid of question_ids){ if(!answer_key[qid]) throw new Error(`invalid-argument: missing answer_key for ${qid}`); const possible=points_per_question[qid] ?? answer_key[qid]?.points; if(typeof possible!=='number'||!Number.isFinite(possible)||possible<=0) throw new Error(`invalid-argument: per-question points ${qid} verified positive required`); } }
   const raw=[...(Array.isArray(args.detections)?args.detections:[]),...(Array.isArray(args.answers)?args.answers:[]),...(Array.isArray(args.question_results)?args.question_results:[]),...(Array.isArray(args.results)?args.results:[])]; // all checked `__unreviewed__` + secrets.
   const primaryQuestionResults=Array.isArray(args.question_results)?args.question_results:(Array.isArray(args.results)?args.results:(Array.isArray(args.detections)?args.detections:(Array.isArray(args.answers)?args.answers:[])));
   for(const q of primaryQuestionResults){ const question_id=String(q?.question_id ?? q?.id ?? '').trim(); if(question_id && !question_ids.includes(question_id)) throw new Error(`invalid-argument: question_id ${question_id} not in worksheet`); if(q?.correct===true || q?.correct===false){} else if(q?.correct!=null) throw new Error('invalid-argument: question correct boolean required'); if(q?.points_awarded != null){ numeric(q.points_awarded,'points_awarded'); } if(q?.points_possible != null){ const pp=numeric(q.points_possible,'points_possible',{positive:true}); const expected=points_per_question[question_id] ?? answer_key[question_id]?.points ?? pp; if(Math.abs(pp-expected)>0.001) throw new Error(`invalid-argument: points_possible for ${question_id} does not match verified per-question points`); } }
   void raw;
  }
  }
  // `points_scored`, `points_possible`, `percent`, `score_percent` recompute + validate; `pointsScored`, `pointsPossible`, `score`, `totalPoints`.
  if(args.points_scored!=null) numeric(args.points_scored,'points_scored'); if(args.pointsScored!=null) numeric(args.pointsScored,'pointsScored'); if(args.score!=null) numeric(args.score,'score'); if(args.points_possible!=null) numeric(args.points_possible,'points_possible',{positive:true}); if(args.pointsPossible!=null) numeric(args.pointsPossible,'pointsPossible',{positive:true}); if(args.total_points!=null) numeric(args.total_points,'total_points',{positive:true}); if(args.totalPoints!=null) numeric(args.totalPoints,'totalPoints',{positive:true});
  if(args.score!=null && args.points_scored!=null && args.score!==args.points_scored) throw new Error('invalid-argument: score conflicts with points_scored'); if(args.score!=null && args.pointsScored!=null && args.score!==args.pointsScored) throw new Error('invalid-argument: score conflicts with pointsScored'); if(args.points_scored!=null && args.pointsScored!=null && args.points_scored!==args.pointsScored) throw new Error('invalid-argument: points_scored conflicts with pointsScored');
  const score=args.points_scored ?? args.pointsScored ?? args.score; const possible=args.points_possible ?? args.pointsPossible ?? args.totalPointsPossible ?? args.total_points ?? args.totalPoints; if(score!=null || possible!=null){ numeric(score ?? 0,'points_scored'); numeric(possible,'points_possible',{positive:true}); if((score??0)>(possible??0)) throw new Error('invalid-argument: points_scored cannot exceed points_possible'); const pct=Math.round((((score??0)/(possible||1))*100+Number.EPSILON)*10)/10; for(const key of ['percent','score_percent','scorePercent','percentScore']) if(args[key]!=null && (typeof args[key]!=='number'||!Number.isFinite(args[key])||Math.abs(args[key]-pct)>0.05)) throw new Error(`invalid-argument: ${key} must match recomputed points percent`); }
  const adapter=createSkorzScanAdapter({...args,worksheet_id}); const external_ref_id=adapter.external_ref_id; const id=safeDocId(`skorz-${external_ref_id}`); // atomic `addIfAbsent`; no invented `external_ref_id` + no check-then-set + no `existing.some`.
  const student_id=String(args.student_id || '').trim(); if(!student_id) throw new Error('invalid-argument: student_id required'); const class_id=typeof args.class_id==='string'&&args.class_id.trim()?args.class_id.trim():''; if(!class_id) return {status:'pending',sync_pending:true,written:0,external_ref_id,worksheet_id,questionWritten:0,question_results:adapter.question_results,incorrect_items:adapter.incorrect_items,feedback_note:adapter.feedback_note,corrections:[],messageDraft:adapter.messageDraft,synced:false,sync_status:'sync_pending',sync_error:'class_id required to submit PASMS grade; assessment not silently dropped',needs_review:true,reason:'class_id required to submit PASMS grade; assessment not silently dropped',assessment:adapter.assessment};
  const assessmentDoc={...adapter.assessment,class_id,external_ref_id,worksheet_id,score_percent:adapter.gradeInput.score_percent,question_results:adapter.question_results,incorrect_items:adapter.incorrect_items,feedback_note:adapter.feedback_note,sync_pending:false,sync_status:'synced'};
  const reservation=await addIfAbsent(createIfAbsent,db,'assessment_results',id,assessmentDoc); if(!reservation){ return {status:'duplicate',duplicate:true,written:0,questionWritten:0,external_ref_id,worksheet_id,printed_id:worksheet_id,synced:true,sync_pending:false,sync_status:'duplicate',sync_error:'',reason:'external_ref_id already imported; no overwrite; duplicate + conflict checked atomically'}; }
  let grade; try{ grade=await store.submitGrade({...adapter.gradeInput,class_id,student_id,teacher_id:undefined,source_app:'skorz',external_ref_id,worksheet_id},ACTOR); }catch(e){ if(/already exists|conflict/i.test(String(e?.message||e))){ throw new Error(`conflict: grades external_ref_id ${external_ref_id}; no silently overwriting + no duplicate`); } throw e; }
  let questionWritten=0; for(const q of adapter.question_results){ const qId=safeDocId(`skorz-${external_ref_id}-${q.question_id}`); const created=await addIfAbsent(createIfAbsent,db,'question_results',qId,{...q,class_id,teacher_id:adapter.gradeInput.teacher_id || ACTOR.uid,external_ref_id:q.external_ref_id,worksheet_id}); if(created) questionWritten++; }
  const corrections=Array.isArray(args.corrections)?args.corrections.map(String):[]; const msg=adapter.messageDraft; const message=createMessage({...msg,kind:'parent',from:ACTOR.uid,to:msg.to_student_id || student_id,student_id,subject:msg.subject,body:msg.body,created_at:msg.created_at,worksheet_id,source_app:'skorz'}); await addIfAbsent(createIfAbsent,db,'messages',safeDocId(`skorz-msg-${external_ref_id}`),{...message,source_app:'skorz',external_ref_id,worksheet_id});   // Ingest into external_grade_records collection (deterministic id: source_app_external_ref_id)
  const gradeRecord = {
    source_app:'skorz',
    external_ref_id:adapter.external_ref_id,
    pasms_user_id:adapter.pasms_user_id||ACTOR.uid||"",
    student_id:adapter.gradeInput.student_id||"",
    class_id:adapter.class_id||"",
    school_id:adapter.school_id||ACTOR.school_id||"",
    subject:adapter.gradeInput.subject||"",
    assessment_name:adapter.assessment.assessment_name||"",
    assessment_type:adapter.assessment.assessment_type||"",
    points_scored:adapter.gradeInput.points_scored||0,
    points_possible:adapter.gradeInput.points_possible||0,
    percent:adapter.gradeInput.score_percent||0,
    recorded_at:new Date().toISOString(),
    updated_at:new Date().toISOString(),
    synced_at:new Date().toISOString(),
  };
  const gradeId=safeDocId("skorz_"+gradeRecord.external_ref_id); await addIfAbsent(createIfAbsent,db,"external_grade_records",gradeId,gradeRecord);return {status:'done',written:1,grade,questionWritten,question_results:adapter.question_results,message,external_ref_id,worksheet_id,printed_id:worksheet_id,incorrect_items:adapter.incorrect_items,feedback_note:adapter.feedback_note,corrections,feedback:msg,sync_pending:false,synced:true,sync_status:'synced',sync_error:'',sync_version:1,synced_at:new Date().toISOString(),needs_review:false}; // no caller `letter` + `passed` + `level` + no `class_id` on grade + no secrets
 };

 ipcMain.handle('sms:importSkorzScan', async (_e,args={}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const scan_args=args||{}; const scan_external_ref_id=String(scan_args.external_ref_id ?? scan_args.scan_id ?? scan_args.id ?? scan_args.result_id ?? ''); return withSharedResultLock(db,`skorz:${scan_external_ref_id}`,()=>handleSkorzScan(_e,scan_args));
 });

 ipcMain.handle('sms:importPedalionWorksheet', async (_e,args={}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  args=args||{}; return registerPedalionWorksheet(db,args,pedalionActor(ACTOR)); // `answer_key` not echoed; no renderer key; `sync_pending`.
 });

 ipcMain.handle('sms:importPedalionQuiz', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); args=args||{}; return registerPedalionQuiz(db,args,pedalionActor(ACTOR)); });
 ipcMain.handle('sms:importWorksheets', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); args=args||{}; const { backupPath, backup_path, ...rest } = args; return migratePedalionWorksheets(db,{...rest,backupPath:path.join(backupDir, `worksheets-backup-${Date.now()}.json`),created_by:args.created_by || pedalionActor(ACTOR).uid,teacher_id:pedalionActor(ACTOR).teacher_id,school_id:pedalionActor(ACTOR).school_id}); });
 ipcMain.handle('sms:getWorksheets', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); const worksheets=await listWorksheets(db); return { worksheets:worksheets.map(safeRenderWorksheet) }; }); // no key + no correct + no rendered printed + no secrets
 ipcMain.handle('sms:getQuestionResults', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); args=args||{}; return { question_results:await listQuestionResults(db,{worksheet_id:typeof args.worksheet_id==='string'?args.worksheet_id:''}) }; });
 ipcMain.handle('sms:recordQuestionResults', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); args=args||{}; return recordQuestionResults(db,args.results || args.question_results || [], { graded_by:pedalionActor(ACTOR).uid }); });

 const handlePedalionScore = async (_e,args={}) => {
  args=args||{}; rejectSharedWorksheetSecrets(args); if(JSON.stringify(args).includes('__unreviewed__')) throw new Error('invalid-argument: __unreviewed__ blocks confirm');
  verifyPoints(args); const adapter=createPedalionScoreAdapter(args); const external_ref_id=adapter.external_ref_id; // atomic `addIfAbsent`; no invented id + no check-then-set + no `existing.some`.
  const worksheet_id=sharedWorksheetId(args); let shared=null; let question_results=[]; let questionWritten=0;
  const fallbackWorksheet=args.worksheet || args.stored_worksheet || args.printed_worksheet || args.stored_answer_key && { answer_key:args.stored_answer_key } || null;
  const rawQuestionResults=questionResultsInput(args); const hasWorksheetSource=Boolean(db && typeof db.collection==='function' || fallbackWorksheet);
  if(worksheet_id && hasWorksheetSource){ shared=await verifySharedWorksheet(db,worksheet_id,{requirePrinted:args.printed===true||args.scannable===true,fallbackWorksheet}); }
  if(rawQuestionResults.length){ if(!shared) shared=await verifySharedWorksheet(db,worksheet_id,{fallbackWorksheet}); question_results=verifyQuestionResults(rawQuestionResults,shared.worksheet,shared.question_ids); }
  const incorrect_items=Array.isArray(args.incorrect_items)?args.incorrect_items.map(String):(Array.isArray(args.incorrect)?args.incorrect.map(String):[]); const corrections=Array.isArray(args.corrections)?args.corrections.map(String):[]; const feedback_note=typeof args.feedback_note==='string'?args.feedback_note:''; const sharedFields={...adapter.assessment,worksheet_id,printed_id:worksheet_id,source_app:'pedalion',external_ref_id};
  if(adapter.sync_pending || !args.student_id || adapter.score_percent==null || args.sync_pending===true){ const pendingCreated=await addIfAbsent(createIfAbsent,db,'assessment_results',safeDocId(`pedalion-pending-${external_ref_id}`),{...sharedFields,external_ref_id,sync_pending:true,sync_status:'sync_pending'}); if(!pendingCreated){ return {status:'duplicate',duplicate:true,written:0,questionWritten:0,external_ref_id,worksheet_id,sync_pending:false,synced:true,sync_status:'duplicate',sync_error:'',reason:'external_ref_id already imported; no overwrite'}; } return {status:'sync_pending',sync_pending:true,written:0,pendingRecorded:true,external_ref_id,worksheet_id,questionWritten:0,question_results,incorrect_items,corrections,feedback_note,message:null,synced:false,sync_status:'sync_pending',sync_error:'no linked PASMS student or score; no invented grade',reason:'no linked PASMS student or score; kept local/pending; no invented grade'}; }
  const student_id=String(args.student_id); let class_id=typeof args.class_id==='string'&&args.class_id.trim()?args.class_id.trim():''; if(!class_id){ const classes=await readJson('classes'); const match=classes.find((c)=>(Array.isArray(c.student_ids)?c.student_ids:[]).map(String).includes(student_id)); class_id=match?.class_id || match?.id || ''; } if(!class_id) return {status:'sync_pending',sync_pending:true,written:0,external_ref_id,worksheet_id,questionWritten:0,question_results,incorrect_items,corrections,feedback_note,message:null,synced:false,sync_status:'sync_pending',sync_error:'student not linked to a class; no grade emitted',reason:'student not linked to a class; no grade emitted'};
  const assessmentDoc={...sharedFields,class_id,external_ref_id,source_app:'pedalion',score_percent:adapter.score_percent,points_scored:adapter.points_scored,points_possible:adapter.points_possible,percent:adapter.score_percent,score_percent:adapter.score_percent,pointsScored:adapter.points_scored,pointsPossible:adapter.points_possible,worksheet_id,printed_id:worksheet_id,printedId:worksheet_id,shared_worksheet_id:worksheet_id,sharedWorksheetId:worksheet_id,question_results,incorrect_items,feedback_note,corrections,sync_pending:false,sync_status:'synced'};
  const reservation=await addIfAbsent(createIfAbsent,db,'assessment_results',safeDocId(`pedalion-${external_ref_id}`),assessmentDoc); if(!reservation){ return {status:'duplicate',duplicate:true,written:0,questionWritten:0,external_ref_id,worksheet_id,sync_pending:false,synced:true,sync_status:'duplicate',sync_error:'',reason:'external_ref_id already imported; no overwrite'}; }
  let grade; try{ grade=await store.submitGrade({...(adapter.gradeInput||{}),class_id,student_id,teacher_id:undefined,source_app:'pedalion',external_ref_id,worksheet_id},ACTOR); }catch(e){ if(/already exists|conflict/i.test(String(e?.message||e))){ throw new Error(`conflict: grades external_ref_id ${external_ref_id}; no silently overwriting + no duplicate`); } throw e; }
  if(question_results.length){ const actor=pedalionActor(ACTOR); const result=await recordQuestionResults(db,question_results.map((q,i)=>({...q,worksheet_id,student_id,class_id,teacher_id:actor.uid,school_id:actor.school_id,pasms_user_id:actor.pasms_user_id,source_app:'pedalion',external_ref_id:q.external_ref_id,graded_by:actor.uid,graded_at:args.scanned_at || args.date_taken || new Date().toISOString(),subject_id:args.subject || args.subject_id || shared?.worksheet?.subject_id || 'general',term:args.term || shared?.worksheet?.term || ''})),{graded_by:actor.uid}); questionWritten=result.written; }
  const assignment_name=String(args.assessment_name ?? args.assignment_name ?? args.name ?? args.title ?? 'Pedalion assessment'); const created_at=args.scanned_at || args.date_taken || new Date().toISOString(); const score=adapter.score_percent; const incorrect=incorrect_items; const scorePossible=adapter.points_possible ?? args.points_possible ?? args.pointsPossible ?? null; const scoreScored=adapter.points_scored ?? args.points_scored ?? args.pointsScored ?? null;
  const body=[`Score summary: ${score}% ${grade.letter}; ${grade.passed?'Pass':'Fail'}`,scoreScored!=null&&scorePossible!=null?`Points: ${scoreScored}/${scorePossible}`:'',incorrect.length?`What was incorrect:\n${incorrect.map((x)=>`- ${x}`).join('\n')}`:'What was incorrect: no incorrect items reported.',corrections.length?`Corrections/notes:\n${corrections.map((x)=>`- ${x}`).join('\n')}`:'',feedback_note?`Feedback: ${feedback_note}`:'',`Assignment: ${assignment_name}`,`Teacher/scan reference: ${args.teacher_id || args.graded_by || external_ref_id}`,`Source app: pedalion`,`Result id: ${external_ref_id}`].filter(Boolean).join('\n\n');
  const message=createMessage({source_app:'pedalion',kind:'parent',from:ACTOR.uid,to:args.to_student_id || args.to_pasms_user_id || args.pasms_user_id || student_id,to_student_id:args.to_student_id || student_id,to_pasms_user_id:args.to_pasms_user_id || args.pasms_user_id || student_id,student_id,subject:`Assignment feedback: ${assignment_name}`,body,created_at,external_ref_id,worksheet_id}); await addIfAbsent(createIfAbsent,db,'messages',safeDocId(`pedalion-msg-${external_ref_id}`),{...message,source_app:'pedalion',external_ref_id,worksheet_id});
  const event_id=safeDocId(`pedalion-event-${external_ref_id}`); await addIfAbsent(createIfAbsent,db,'sync_outbox',event_id,{event_id,event_type:'worksheet.updated',worksheet_id:worksheet_id || '',source_app:'pedalion',source_id:'',external_ref_id,pasms_user_id:args.pasms_user_id || student_id,teacher_id:pedalionActor(ACTOR).teacher_id,school_id:pedalionActor(ACTOR).school_id,class_id,kind:args.assessment_type || 'assignment',assessment_type:args.assessment_type || 'assignment',version:1,key_version:1,created_at,sync_pending:false,sync_status:'synced',synced_at:new Date().toISOString(),sync_error:'',sync_version:1,schema_version:1});
    // Ingest into external_grade_records collection (deterministic id: source_app_external_ref_id)
  const gradeRecord = {
    source_app:'pedalion',
    external_ref_id:adapter.external_ref_id,
    pasms_user_id:args.pasms_user_id || args.pasmsUserId || args.pasms_user_id || "",
    student_id:args.student_id || "",
    class_id:args.class_id || "",
    school_id:args.school_id || ACTOR.school_id || "",
    subject:adapter.assessment.subject || adapter.assessment.subject_id || "",
    assessment_name:adapter.assessment.assessment_name || "",
    assessment_type:adapter.assessment.assessment_type || "",
    points_scored:adapter.gradeInput.points_scored || 0,
    points_possible:adapter.gradeInput.points_possible || 0,
    percent:adapter.gradeInput.score_percent || 0,
    recorded_at:new Date().toISOString(),
    updated_at:new Date().toISOString(),
    synced_at:new Date().toISOString(),
  };
  const gradeId=safeDocId('pedalion_'+gradeRecord.external_ref_id); await addIfAbsent(createIfAbsent,db,'external_grade_records',gradeId,gradeRecord);return {status:'done',written:1,grade,questionWritten,question_results,incorrect_items,corrections,feedback_note,message,external_ref_id,worksheet_id,printed_id:worksheet_id,source_app:'pedalion',sync_pending:false,synced:true,sync_status:'synced',synced_at:new Date().toISOString(),sync_error:'',sync_version:1}; // no caller `letter/passed/level` + no `class_id` on grade + no secrets
 };

 ipcMain.handle('sms:importPedalionScore', async (_e,args={}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const score_args=args||{}; const score_external_ref_id=String(score_args.external_ref_id ?? score_args.id ?? score_args.record_id ?? ''); return withSharedResultLock(db,`pedalion:${score_external_ref_id}`,()=>handlePedalionScore(_e,score_args));
 });

 ipcMain.handle('sms:getQuestionMissStats', async (_e,args={}) => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); const question_results=await readJson('question_results'); return {questionMissStats:questionMissStats(question_results,{worksheet_id:typeof args.worksheet_id==='string'?args.worksheet_id:''}),worksheetAnalytics:worksheetAnalytics(await readJson('worksheets'),question_results,await readJson('assessment_results'))}; });
}
