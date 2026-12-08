// PASMS Analytics Phase A2-A5 + shared Pedalion worksheets; additive; no other apps; no secrets; no payment.
// PASMS-HANDOFF: from_app=Class Glasses|Skorz|Pedalion; to_app=PASMS; shared `worksheet_id`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`; no overwrite; no grading bypass.
// CHANGE-NOTE 2026-12-08
// CHANGED: Pedalion worksheet + quiz + printed + QR + key/sheet + per-question + score + feedback + event + no duplicate + no overwriting + sync.
// CURRENT-GOAL: Pedalion-created assignments + quizzes + worksheets + tests shared `worksheet_id` + key + sheet + QR + per-question + PASMS + Skorz + Class Glasses.
// PEDALION-ATTENTION: Register printed + online + scan + hybrid; `answer_key`, `answer_sheet`, `question_id`, `question_ids`, `points_per_question`, `total_points`; no key output; `sync_pending`.
// VERIFY: node --test tests/pedalion-*.test.mjs tests/shared-worksheets*.test.mjs; full test + renderer + preload + dist + SMOKE=1.
import { createAssessmentResult, createSkorzScanAdapter, createPedalionScoreAdapter, classGlassesToAnalytics, questionMissStats, worksheetAnalytics } from '../analytics-extended.mjs';
import { registerPedalionWorksheet, registerPedalionQuiz, migratePedalionWorksheets, listWorksheets, getWorksheet, listQuestionResults, recordQuestionResults } from '../../sms/worksheet-store.mjs';
import { mintPrintedQrPayload, rejectSharedWorksheetSecrets } from '../../sms/shared-worksheets.mjs';
import { safeRenderWorksheet } from '../shared-worksheets-trusted.mjs';
import { gradeFromPercent } from '../../sms/grading.mjs';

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
 if(requirePrinted){ if(!worksheet.answer_key || !worksheet.answer_sheet || !worksheet.printed_qr_payload) invalid('matching printed + key + answer_sheet + QR + rendered + points verified required'); if(worksheet.printed_qr_payload!==worksheet_id) invalid('printed QR `worksheet_id` mismatch'); }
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

async function addIfAbsent(createIfAbsent, db, collection, id, doc) { try { return await createIfAbsent(db,collection,id,doc); } catch(e) { if(String(e?.message||e).includes('already exists')) return null; throw e; } }

export function registerAnalyticsIntegrations(ipcMain, { db, store, readJson, createIfAbsent, safeDocId, createMessage, ACTOR }) {
 ipcMain.handle('sms:importClassGlasses', async (_e, args = {}) => {
  const normalized=classGlassesToAnalytics(args||{}); const incoming=normalized.assessmentResults||[]; let written=0; let skippedDuplicates=0;
  for(const rec of incoming){ const external_ref_id=rec.external_ref_id || rec.assessment_id || `${rec.source_app}-${rec.student_id}-${rec.assessment_name}-${rec.term}`; const id=safeDocId(`class-glasses-${external_ref_id}`); const result=await addIfAbsent(createIfAbsent,db,'assessment_results',id,{...rec,source_app:'class-glasses',external_ref_id}); if(result) written++; else skippedDuplicates++; }
  return {written,skippedDuplicates,received:incoming.length,finalGrade:normalized.finalGrade,classes:normalized.classes.length,students:normalized.students.length,records:normalized.records.length};
 });

 ipcMain.handle('sms:importSkorzScan', async (_e,args={}) => {
  args=args||{}; if(args.confirmed!==true) return {status:'pending-review',requiresTeacherConfirmation:true,written:0,reason:'teacher confirmation required'};
  const detections=[]; for(const key of ['detections','answers','question_results','results']) if(Array.isArray(args[key])) detections.push(...args[key]); if(JSON.stringify(detections).includes('__unreviewed__')) throw new Error('invalid-argument: __unreviewed__ blocks confirm');
  const adapter=createSkorzScanAdapter(args); const external_ref_id=adapter.external_ref_id || `skorz-${args.student_id}-${Date.now()}`; const id=safeDocId(`skorz-${external_ref_id}`); const existing=await readJson('assessment_results'); if(existing.some((a)=>a.external_ref_id===external_ref_id || a.assessment_id===id || (a.source_app==='skorz' && a.external_ref_id===external_ref_id))) return {status:'duplicate',duplicate:true,written:0,external_ref_id,reason:'external_ref_id already imported; no overwrite'};
  const student_id=String(args.student_id || '').trim(); if(!student_id) throw new Error('invalid-argument: student_id required'); const class_id=typeof args.class_id==='string'&&args.class_id.trim()?args.class_id.trim():''; if(!class_id) return {status:'pending',sync_pending:true,written:0,external_ref_id,reason:'class_id required to submit PASMS grade; assessment not silently dropped',assessment:adapter.assessment,messageDraft:adapter.messageDraft};
  const grade=await store.submitGrade({...adapter.gradeInput,class_id,student_id,teacher_id:undefined},ACTOR); await addIfAbsent(createIfAbsent,db,'assessment_results',id,{...adapter.assessment,class_id,external_ref_id,score_percent:adapter.gradeInput.score_percent}); let questionWritten=0; for(const q of adapter.question_results){ const qId=safeDocId(`skorz-${external_ref_id}-${q.question_id}`); const created=await addIfAbsent(createIfAbsent,db,'question_results',qId,{...q,class_id,teacher_id:adapter.gradeInput.teacher_id || ACTOR.uid,external_ref_id:q.external_ref_id || `${external_ref_id}-${q.question_id}`}); if(created) questionWritten++; }
  const msg=adapter.messageDraft; const message=createMessage({...msg,kind:'parent',from:ACTOR.uid,to:msg.to_student_id || student_id,student_id,subject:msg.subject,body:msg.body,created_at:msg.created_at}); await addIfAbsent(createIfAbsent,db,'messages',safeDocId(`skorz-msg-${external_ref_id}`),{...message,source_app:'skorz',external_ref_id}); return {status:'done',written:1,grade,questionWritten,question_results:adapter.question_results,message,external_ref_id};
 });

 ipcMain.handle('sms:importPedalionWorksheet', async (_e,args={}) => {
  args=args||{}; return registerPedalionWorksheet(db,args,pedalionActor(ACTOR)); // `answer_key` not echoed; no renderer key; `sync_pending`.
 });

 ipcMain.handle('sms:importPedalionQuiz', async (_e,args={}) => { args=args||{}; return registerPedalionQuiz(db,args,pedalionActor(ACTOR)); });
 ipcMain.handle('sms:importWorksheets', async (_e,args={}) => { args=args||{}; return migratePedalionWorksheets(db,{...args,created_by:args.created_by || pedalionActor(ACTOR).uid,teacher_id:pedalionActor(ACTOR).teacher_id,school_id:pedalionActor(ACTOR).school_id}); });
 ipcMain.handle('sms:getWorksheets', async (_e,args={}) => { const worksheets=await listWorksheets(db); return { worksheets:worksheets.map(safeRenderWorksheet) }; }); // no key + no correct + no rendered printed + no secrets
 ipcMain.handle('sms:getQuestionResults', async (_e,args={}) => { args=args||{}; return { question_results:await listQuestionResults(db,{worksheet_id:typeof args.worksheet_id==='string'?args.worksheet_id:''}) }; });
 ipcMain.handle('sms:recordQuestionResults', async (_e,args={}) => { args=args||{}; return recordQuestionResults(db,args.results || args.question_results || [], { graded_by:pedalionActor(ACTOR).uid }); });

 ipcMain.handle('sms:importPedalionScore', async (_e,args={}) => {
  args=args||{}; rejectSharedWorksheetSecrets(args); if(JSON.stringify(args).includes('__unreviewed__')) throw new Error('invalid-argument: __unreviewed__ blocks confirm');
  verifyPoints(args); const adapter=createPedalionScoreAdapter(args); const external_ref_id=adapter.external_ref_id || `pedalion-${Date.now()}`; const existing=await readJson('assessment_results');
  if(existing.some((a)=>a.source_app==='pedalion' && a.external_ref_id===external_ref_id)) return {status:'duplicate',duplicate:true,written:0,questionWritten:0,external_ref_id,sync_pending:false,synced:true,sync_status:'duplicate',sync_error:'',reason:'external_ref_id already imported; no overwrite'};
  const worksheet_id=sharedWorksheetId(args); let shared=null; let question_results=[]; let questionWritten=0;
  const fallbackWorksheet=args.worksheet || args.stored_worksheet || args.printed_worksheet || args.stored_answer_key && { answer_key:args.stored_answer_key } || null;
  const rawQuestionResults=questionResultsInput(args); const hasWorksheetSource=Boolean(db && typeof db.collection==='function' || fallbackWorksheet);
  if(worksheet_id && hasWorksheetSource){ shared=await verifySharedWorksheet(db,worksheet_id,{requirePrinted:args.printed===true||args.scannable===true,fallbackWorksheet}); }
  if(rawQuestionResults.length){ if(!shared) shared=await verifySharedWorksheet(db,worksheet_id,{fallbackWorksheet}); question_results=verifyQuestionResults(rawQuestionResults,shared.worksheet,shared.question_ids); }
  const incorrect_items=Array.isArray(args.incorrect_items)?args.incorrect_items.map(String):(Array.isArray(args.incorrect)?args.incorrect.map(String):[]); const corrections=Array.isArray(args.corrections)?args.corrections.map(String):[]; const feedback_note=typeof args.feedback_note==='string'?args.feedback_note:''; const sharedFields={...adapter.assessment,worksheet_id,printed_id:worksheet_id,source_app:'pedalion',external_ref_id};
  if(adapter.sync_pending || !args.student_id || adapter.score_percent==null || args.sync_pending===true){ await addIfAbsent(createIfAbsent,db,'assessment_results',safeDocId(`pedalion-pending-${external_ref_id}`),{...sharedFields,external_ref_id,sync_pending:true,sync_status:'sync_pending'}); return {status:'sync_pending',sync_pending:true,written:0,pendingRecorded:true,external_ref_id,worksheet_id,questionWritten:0,question_results,incorrect_items,corrections,feedback_note,message:null,synced:false,sync_status:'sync_pending',sync_error:'no linked PASMS student or score; no invented grade',reason:'no linked PASMS student or score; kept local/pending; no invented grade'}; }
  const student_id=String(args.student_id); let class_id=typeof args.class_id==='string'&&args.class_id.trim()?args.class_id.trim():''; if(!class_id){ const classes=await readJson('classes'); const match=classes.find((c)=>(Array.isArray(c.student_ids)?c.student_ids:[]).map(String).includes(student_id)); class_id=match?.class_id || match?.id || ''; } if(!class_id) return {status:'sync_pending',sync_pending:true,written:0,external_ref_id,worksheet_id,questionWritten:0,question_results,incorrect_items,corrections,feedback_note,message:null,synced:false,sync_status:'sync_pending',sync_error:'student not linked to a class; no grade emitted',reason:'student not linked to a class; no grade emitted'};
  const grade=await store.submitGrade({...(adapter.gradeInput||{}),class_id,student_id,teacher_id:undefined},ACTOR); await addIfAbsent(createIfAbsent,db,'assessment_results',safeDocId(`pedalion-${external_ref_id}`),{...sharedFields,class_id,external_ref_id,source_app:'pedalion',score_percent:adapter.score_percent,points_scored:adapter.points_scored,points_possible:adapter.points_possible,worksheet_id,question_results,incorrect_items,feedback_note,corrections,sync_pending:false});
  if(question_results.length){ const actor=pedalionActor(ACTOR); const result=await recordQuestionResults(db,question_results.map((q,i)=>({...q,worksheet_id,student_id,class_id,teacher_id:actor.uid,school_id:actor.school_id,pasms_user_id:actor.pasms_user_id,source_app:'pedalion',external_ref_id:q.external_ref_id || `${external_ref_id}-${q.question_id}`,graded_by:actor.uid,graded_at:args.scanned_at || args.date_taken || new Date().toISOString(),subject_id:args.subject || args.subject_id || shared?.worksheet?.subject_id || 'general',term:args.term || shared?.worksheet?.term || ''})),{graded_by:actor.uid}); questionWritten=result.written; }
  const assignment_name=String(args.assessment_name ?? args.assignment_name ?? args.name ?? args.title ?? 'Pedalion assessment'); const created_at=args.scanned_at || args.date_taken || new Date().toISOString(); const score=adapter.score_percent; const incorrect=incorrect_items; const scorePossible=adapter.points_possible ?? args.points_possible ?? args.pointsPossible ?? null; const scoreScored=adapter.points_scored ?? args.points_scored ?? args.pointsScored ?? null;
  const body=[`Score summary: ${score}% ${grade.letter}; ${grade.passed?'Pass':'Fail'}`,scoreScored!=null&&scorePossible!=null?`Points: ${scoreScored}/${scorePossible}`:'',incorrect.length?`What was incorrect:\n${incorrect.map((x)=>`- ${x}`).join('\n')}`:'What was incorrect: no incorrect items reported.',corrections.length?`Corrections/notes:\n${corrections.map((x)=>`- ${x}`).join('\n')}`:'',feedback_note?`Feedback: ${feedback_note}`:'',`Assignment: ${assignment_name}`,`Teacher/scan reference: ${args.teacher_id || args.graded_by || external_ref_id}`,`Source app: pedalion`,`Result id: ${external_ref_id}`].filter(Boolean).join('\n\n');
  const message=createMessage({source_app:'pedalion',kind:'parent',from:ACTOR.uid,to:args.to_student_id || args.to_pasms_user_id || args.pasms_user_id || student_id,to_student_id:args.to_student_id || student_id,to_pasms_user_id:args.to_pasms_user_id || args.pasms_user_id || student_id,student_id,subject:`Assignment feedback: ${assignment_name}`,body,created_at,external_ref_id,worksheet_id}); await addIfAbsent(createIfAbsent,db,'messages',safeDocId(`pedalion-msg-${external_ref_id}`),{...message,source_app:'pedalion',external_ref_id,worksheet_id});
  const event_id=safeDocId(`pedalion-event-${external_ref_id}`); await addIfAbsent(createIfAbsent,db,'sync_outbox',event_id,{event_id,event_type:'worksheet.updated',worksheet_id:worksheet_id || '',source_app:'pedalion',source_id:'',external_ref_id,pasms_user_id:args.pasms_user_id || student_id,teacher_id:pedalionActor(ACTOR).teacher_id,school_id:pedalionActor(ACTOR).school_id,class_id,kind:args.assessment_type || 'assignment',assessment_type:args.assessment_type || 'assignment',version:1,key_version:1,created_at,sync_pending:false,sync_status:'synced',synced_at:new Date().toISOString(),sync_error:'',sync_version:1,schema_version:1});
  return {status:'done',written:1,grade,questionWritten,question_results,incorrect_items,corrections,feedback_note,message,external_ref_id,worksheet_id,printed_id:worksheet_id,source_app:'pedalion',sync_pending:false,synced:true,sync_status:'synced',synced_at:new Date().toISOString(),sync_error:'',sync_version:1}; // no caller `letter/passed/level` + no `class_id` on grade + no secrets
 });

 ipcMain.handle('sms:getQuestionMissStats', async (_e,args={}) => { const question_results=await readJson('question_results'); return {questionMissStats:questionMissStats(question_results,{worksheet_id:typeof args.worksheet_id==='string'?args.worksheet_id:''}),worksheetAnalytics:worksheetAnalytics(await readJson('worksheets'),question_results,await readJson('assessment_results'))}; });
}
