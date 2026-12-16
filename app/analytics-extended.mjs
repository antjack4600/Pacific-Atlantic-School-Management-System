// PASMS Analytics Phase A2 + A3 + A4 + A5 additive contracts.
// No other apps modified. No grading authority added; score_percent must re-enter PASMS `gradeFromPercent`.
// CHANGE-NOTE 2026-12-08
// CHANGED: Class Glasses Term3 exclusion + safe per-question + `worksheet_id`,`external_ref_id` + `assessmentName`,`pointsScored`,`pointsPossible` + shared ids + no invented.
// CURRENT-GOAL: Skorz + Pedalion + Class Glasses + PASMS shared printed + online + per-question + feedback + `gradeFromPercent`.
// OTHER-APPS: Pedalion register + printed QR + answer key + answer sheet; Skorz `__unreviewed__` + `confirmed`; Class Glasses Term1 + Term2; PASMS no duplicate + no `class_id`.
// PEDALION-ATTENTION: shared `worksheet_id`, `question_id`, `question_ids`, `answer_key`, `answer_sheet`, `points_per_question`, `total_points`, `sync_pending`; no secrets + no key output.
// VERIFY: node --test tests/shared-worksheet-skorz.test.mjs tests/shared-worksheet-class-glasses.test.mjs tests/cross-app-e2e.test.mjs; full test + dist + SMOKE=1.
//
// PASMS-HANDOFF: shared `worksheet_id`, `external_ref_id`, `question_results`, `feedback`, `source_app`, `sync_pending`; no `class_id` on `/grades`; `gradeFromPercent`.
import { gradeFromPercent } from '../sms/grading.mjs';
import { calcPercent, validScore, recordPercent } from './analytics.mjs';

export const SOURCE_APPS = ['pasms', 'class-glasses', 'skorz', 'pedalion'];
export const ASSESSMENT_TYPES = ['assignment', 'quiz', 'test', 'exam', 'benchmark', 'worksheet', 'scan', 'project', 'other'];
const FORBIDDEN_KEY = /password|secret|token|api[-_]?key|credential|service[-_]?account|private[-_]?key/i;
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const num = (v) => typeof v === 'number' && Number.isFinite(v) ? v : null;
const text = (v, fallback='') => typeof v === 'string' && v.trim() ? v.trim() : fallback;
const id = (v, name) => { const s=text(v); if(!s) throw new Error(`invalid-argument: ${name} required`); return s; };
function invalid(message) { throw new Error(`invalid-argument: ${message}`); }
const termOf = (v) => text(v, '');
const scorePercentOf = (input) => {
 if (num(input.score_percent) != null) { const value=validScore(input.score_percent); if(value==null) throw new Error('score_percent must be 0-100'); return value; }
 if (num(input.percent) != null) { const value=validScore(input.percent); if(value==null) throw new Error('percent must be 0-100'); return value; }
 if (num(input.points_scored ?? input.pointsScored) != null && num(input.points_possible ?? input.pointsPossible ?? input.points_given ?? input.pointsGiven) != null) {
  const raw=calcPercent(Number(input.points_scored ?? input.pointsScored), Number(input.points_possible ?? input.pointsPossible ?? input.points_given ?? input.pointsGiven));
  return raw == null ? null : validScore(raw);
 }
 return null;
};
function rejectSecrets(input) { for (const key of Object.keys(input || {})) if(FORBIDDEN_KEY.test(key)) throw new Error(`secret field rejected: ${key}`); }
function sourceApp(v, fallback='pasms') { const s=text(v,fallback); if(!SOURCE_APPS.includes(s)) throw new Error(`unknown source_app: ${s}`); return s; }
function isTerm3(term) { return /^term\s*3$/i.test(text(term)) || /^term3$/i.test(text(term)) || /^Term 3$/.test(text(term)); }

/** Class Glasses / PASMS normalized per-assessment result; no derived grade fields accepted as authority. */
export function createAssessmentResult(input = {}) {
 rejectSecrets(input);
 const pointsScored = num(input.pointsScored ?? input.points_scored);
 const pointsPossible = num(input.pointsPossible ?? input.points_possible ?? input.pointsGiven ?? input.points_given);
 if (pointsScored != null && pointsScored < 0) throw new Error('pointsScored must be non-negative');
 if (pointsPossible != null && pointsPossible <= 0) throw new Error('pointsPossible must be positive');
 if (pointsScored != null && pointsPossible != null && pointsScored > pointsPossible) throw new Error('pointsScored cannot exceed pointsPossible');
 const percent = scorePercentOf(input); const score_percent=percent; const score_percent_value=percent;
 if (score_percent != null && (score_percent < 0 || score_percent > 100)) throw new Error('score percent out of range');
 const authoritative=score_percent==null ? null : gradeFromPercent(score_percent); // re-derived; caller letter/passed/level ignored
 return {
  assessment_id:text(input.assessment_id ?? input.external_ref_id ?? `${input.source_app||'pasms'}-${input.external_ref_id||input.assessment_name||input.assessmentName||Date.now()}`),
  source_app:sourceApp(input.source_app), pasms_user_id:text(input.pasms_user_id), student_id:id(input.student_id,'student_id'), school_id:text(input.school_id), teacher_id:text(input.teacher_id ?? input.graded_by),
  class_id:text(input.class_id ?? input.classId), subject_id:text(input.subject_id ?? input.subject ?? 'general','general'), term:termOf(input.term), assessment_name:id(input.assessment_name ?? input.assessmentName ?? input.assignment_name,'assessment_name'), assessment_type:ASSESSMENT_TYPES.includes(input.assessment_type)?input.assessment_type:'assignment',
  worksheet_id:text(input.worksheet_id), printed_id:text(input.printed_id ?? input.worksheet_id), topic:text(input.topic), grade:text(input.grade ?? input.grade_level), grade_level:text(input.grade_level ?? input.grade),
  points_scored:pointsScored, points_possible:pointsPossible, percent:percent==null?null:round2(percent), score_percent:score_percent_value, // aliases `pointsScored` / `pointsPossible` intentionally output separately below
  pointsScored, pointsPossible, percentScore:percent, scorePercent:percent,
  date_taken:text(input.date_taken ?? input.scanned_at ?? input.graded_at), scanned_at:text(input.scanned_at), external_ref_id:text(input.external_ref_id), sync_pending:!!input.sync_pending,
  letter:authoritative?.letter ?? null, passed:authoritative?.passed ?? null, level:authoritative?.level ?? null, // analytics output only; `/grades` remains ruled + no `class_id`; grade writer re-derives
  graded_by:text(input.graded_by ?? input.teacher_id ?? input.pasms_user_id), graded_at:text(input.graded_at ?? input.date_taken ?? new Date().toISOString()),
 };
}

/** Skorz printed scan output -> PASMS grade + per-question + student message; confirmation mandatory; no auto-confirm. */
export function createSkorzScanAdapter(input = {}) {
 rejectSecrets(input); const student_id=id(input.student_id,'student_id'); const assignment_name=id(input.assignment_name ?? input.assessment_name ?? input.worksheet_name ?? input.name,'assignment_name');
 const verifiedScore=validatedPedalionScorePoints(input); const score=verifiedScore.pointsScored; const possible=verifiedScore.pointsPossible; const percent=verifiedScore.score_percent; const score_percent=verifiedScore.score_percent; if(score_percent==null) throw new Error('score percent or score/points_possible required'); const authoritative=gradeFromPercent(score_percent);
 const incorrect=Array.isArray(input.incorrect_items)?input.incorrect_items.map(String):Array.isArray(input.incorrect)?input.incorrect.map(String):[]; const corrections=Array.isArray(input.corrections)?input.corrections.map(String):[]; const scanned_at=id(input.scanned_at ?? input.date_taken,'scanned_at'); const external_ref_id=id(input.external_ref_id ?? input.scan_id ?? input.id,'external_ref_id'); const teacher_id=text(input.teacher_id ?? input.graded_by); const subject=text(input.subject ?? input.subject_id,'general'); const term=termOf(input.term); const worksheet_id=text(input.worksheet_id);
 const assessment=createAssessmentResult({...input,source_app:'skorz',student_id,assessment_name:assignment_name,subject_id:subject,term,points_scored:score,points_possible:possible,percent:score_percent,score_percent,scanned_at,graded_at:scanned_at,date_taken:scanned_at,external_ref_id,teacher_id,worksheet_id,assessment_type:'scan'});
 const question_results=Array.isArray(input.question_results)?input.question_results.map((q,i)=>createQuestionResult({...q,worksheet_id:q.worksheet_id||worksheet_id,student_id:q.student_id||student_id,question_id:q.question_id??q.id,graded_by:q.graded_by||teacher_id,graded_at:q.graded_at||scanned_at,source_app:'skorz',external_ref_id:q.external_ref_id})):[]; // no invented question_id + external_ref_id + scan_id + rendered + key + QR; verified per-question rows only; no silently lost invalid rows.
 const body=[`Score summary: ${round2(score_percent)}% ${authoritative.letter}; ${authoritative.passed?'Pass':'Fail'}`,score!=null&&possible!=null?`Points: ${score}/${possible}`:'',incorrect.length?`What was incorrect:\n${incorrect.map((x)=>`- ${x}`).join('\n')}`:'What was incorrect: no incorrect items reported.',corrections.length?`Corrections/notes:\n${corrections.map((x)=>`- ${x}`).join('\n')}`:'',text(input.feedback_note)?`Feedback: ${input.feedback_note}`:'',`Assignment: ${assignment_name}`,`Teacher/scan reference: ${teacher_id || external_ref_id}`,`Source app: skorz`,`Scan id: ${external_ref_id}`].filter(Boolean).join('\n\n');
 const messageDraft={ source_app:'skorz',to_student_id:student_id,to_pasms_user_id:text(input.to_pasms_user_id ?? input.pasms_user_id ?? student_id),student_id,kind:'parent',subject:`Assignment feedback: ${assignment_name}`,body,created_at:scanned_at,external_ref_id, from:teacher_id || 'skorz',to:text(input.to_pasms_user_id ?? input.pasms_user_id ?? student_id) };
 const class_id=text(input.class_id ?? input.classId); const gradeInput={class_id,student_id,teacher_id:teacher_id||undefined,subject_id:subject,score_percent,term:term||undefined}; // class_id used only to locate roster for sms:submitGrade; persisted PASMS grade has NO class_id; no caller derived letter/passed/level
 return { assessment, gradeInput, question_results, questionResults:question_results, messageDraft, incorrect_items:incorrect, feedback_note:text(input.feedback_note), external_ref_id, sync_pending:!student_id, requiresTeacherConfirmation:true, alreadyConfirmed:input.confirmed===true };
}


function validatedPedalionScorePoints(input = {}) {
 const scoreSources=['points_scored','pointsScored','score']; const possibleSources=['points_possible','pointsPossible','totalPointsPossible','total_points','totalPoints','points'];
 const percentSources=['score_percent','percent','scorePercent','percentScore']; const supplied=[];
 for(const key of [...scoreSources,...possibleSources,...percentSources]){ if(input[key]!=null){ if(typeof input[key]!=='number'||!Number.isFinite(input[key])) invalid(`${key} verified finite numeric required; numeric-string rejected`); supplied.push(key); } }
 let pointsScored=input.points_scored ?? input.pointsScored ?? input.score ?? null; let pointsPossible=input.points_possible ?? input.pointsPossible ?? input.totalPointsPossible ?? input.total_points ?? input.totalPoints ?? input.points ?? null;
 if(pointsScored!=null && typeof pointsScored!=='number') invalid('points_scored verified finite numeric required'); if(pointsPossible!=null && typeof pointsPossible!=='number') invalid('points_possible verified finite numeric required');
 if(input.points_scored!=null && input.pointsScored!=null && input.points_scored!==input.pointsScored) invalid('points_scored + pointsScored conflict'); if(input.points_scored!=null && input.score!=null && input.points_scored!==input.score) invalid('score conflicts with points_scored'); if(input.pointsScored!=null && input.score!=null && input.pointsScored!==input.score) invalid('score conflicts with pointsScored');
 if(input.points_possible!=null && input.pointsPossible!=null && input.points_possible!==input.pointsPossible) invalid('points_possible + pointsPossible conflict'); if(input.points_possible!=null && input.totalPoints!=null && input.points_possible!==input.totalPoints) invalid('totalPoints conflicts with points_possible'); if(input.pointsPossible!=null && input.totalPoints!=null && input.pointsPossible!==input.totalPoints) invalid('totalPoints conflicts with pointsPossible'); if(input.total_points!=null && input.totalPoints!=null && input.total_points!==input.totalPoints) invalid('total_points + totalPoints conflict'); if(input.points!=null && pointsPossible!=null && pointsPossible!==input.points) invalid('points conflicts with verified points_possible');
 if(pointsScored!=null && pointsScored<0) invalid('pointsScored non-negative required'); if(pointsPossible!=null && pointsPossible<=0) invalid('points_possible verified positive required'); if(pointsScored!=null && pointsPossible!=null && pointsScored>pointsPossible) invalid('points_scored cannot exceed points_possible');
 const percentSupplied=percentSources.some((key)=>input[key]!=null); if((pointsScored!=null||pointsPossible!=null||percentSupplied) && (pointsScored==null||pointsPossible==null)) invalid('points_scored + points_possible verified numeric required; percent-only cannot grade');
 let score_percent=null; if(pointsScored!=null && pointsPossible!=null){ score_percent=Math.round(((pointsScored/pointsPossible)*100+Number.EPSILON)*10)/10; for(const key of percentSources){ if(input[key]!=null && (input[key]<0||input[key]>100||Math.abs(input[key]-score_percent)>0.05)) invalid(`${key} must match recomputed points percent`); } }
 return { pointsScored, pointsPossible, score_percent };
}

/** Pedalion quiz/test score sync adapter; local pending when no PASMS student link; no duplicate external_ref_id handled at IPC. */
export function createPedalionScoreAdapter(input = {}) {
 rejectSecrets(input); const student_id=text(input.student_id); const verifiedScore=validatedPedalionScorePoints(input); const pointsScored=verifiedScore.pointsScored; const pointsPossible=verifiedScore.pointsPossible; const percent=verifiedScore.score_percent; const score_percent=verifiedScore.score_percent; const sync_pending=!student_id; const external_ref_id=id(input.external_ref_id ?? input.id ?? input.record_id,'external_ref_id');
 const assessment=createAssessmentResult({...input,source_app:'pedalion',student_id:student_id||'local-unlinked',assessment_name:input.assessment_name ?? input.assessmentName ?? input.name ?? 'Pedalion assessment',assessment_type:input.assessment_type||'quiz',subject_id:input.subject ?? input.subject_id ?? 'general',term:input.term,points_scored:pointsScored,points_possible:pointsPossible,percent:score_percent,score_percent,date_taken:input.date_taken,external_ref_id,sync_pending}); // local adapter can hold no student but `createAssessmentResult` id req; no grade emitted until linked
 const gradeInput=student_id && score_percent!=null ? {class_id:text(input.class_id ?? input.classId),student_id,teacher_id:text(input.teacher_id),subject_id:text(input.subject ?? input.subject_id,'general'),score_percent,term:termOf(input.term)||undefined} : null; // class_id used only to locate class; persisted PASMS grade has NO class_id; school_id retained on assessment; `pasms_user_id` retained on assessment
 const pasms_user_id=text(input.pasms_user_id); return { assessment:{...assessment,pasms_user_id,student_id,school_id:text(input.school_id),source_app:'pedalion',sync_pending}, gradeInput, sync_pending, external_ref_id, score_percent, points_scored:pointsScored,points_possible:pointsPossible,local_record:{...input,sync_pending}, shared_identity:normalizeSharedIdentity({...input,student_id}) };
}

/** Class Glasses full workspace adapter. `summaries` retained; no Term 3 final inclusion. */
export function classGlassesToAnalytics(input = {}) {
 const classes=Array.isArray(input.classes)?input.classes:[]; const students=Array.isArray(input.students)?input.students:[]; const records=Array.isArray(input.records)?input.records:[]; const summaries=input.summaries || {};
 const normalizedRecords=records.filter((r)=>!isTerm3(r?.term)).map((r)=> { const percent=scorePercentOf({pointsScored:r.pointsScored ?? r.points_scored,pointsPossible:r.pointsPossible ?? r.points_possible ?? r.pointsGiven ?? r.points_given,percent:r.percent,score_percent:r.score_percent}); const student_id=text(r.studentId ?? r.student_id); const class_id=text(r.classId ?? r.class_id); const assessment_name=text(r.assessmentName ?? r.assessment_name); const term=text(r.term); const pointsScored=num(r.pointsScored ?? r.points_scored); const pointsPossible=num(r.pointsPossible ?? r.points_possible ?? r.pointsGiven ?? r.points_given); return { ...r,student_id,class_id,subject_id:text(r.subject ?? r.subject_id ?? r.subjectId,'general'),assessment_name,term,points_scored:pointsScored,points_possible:pointsPossible,pointsScored,pointsPossible,percent,score_percent:percent, }; }).filter((r)=>r.student_id && recordPercent(r)!=null);
 const perQuestionSource=[...(Array.isArray(input.question_results)?input.question_results:[]),...records.flatMap((r)=>Array.isArray(r?.question_results)?r.question_results:[])].filter((q)=>q && !isTerm3(q.term)); const question_results=perQuestionSource.map((q,i)=>{ try{return createQuestionResult({...q,source_app:'class-glasses',worksheet_id:q.worksheet_id || q.printed_id || q.printedId || q.shared_worksheet_id || '',external_ref_id:q.external_ref_id || '',question_id:q.question_id || q.id || ''});}catch{return null;} }).filter(Boolean); // no invented correct + points; valid verified rows only; no Term 3.
 return { classes,students,records:normalizedRecords,summaries,assessmentResults:normalizedRecords.map((r)=> { try{return createAssessmentResult({...r,source_app:'class-glasses',assessment_name:r.assessment_name || r.subject_id || 'Assessment'});}catch{return null;} }).filter(Boolean), question_results,questionResults:question_results, finalGrade:classGlassesFinalGrade(summaries), term3Excluded:true };
}

export function classGlassesFinalGrade(summary = {}) {
 const s=summary || {}; const t1=s.term1 || s.term_1 || s.Term1 || null; const t2=s.term2 || s.term_2 || s.term2 || s.Term2 || null; // typo-safe read but output canonical
 const term1=s.term1 || null; const term2=s.term2 || null; const contribution1=num(term1?.contribution); const contribution2=num(term2?.contribution); const total=(contribution1!=null || contribution2!=null) ? round2((contribution1??0)+(contribution2??0)) : null;
 return { term1:{contribution:contribution1,grade:term1?.grade || null},term2:{contribution:contribution2,grade:term2?.grade || null},overallContributionT12:total,totalContributionT12:total,overall:{ contribution:total,label:'Overall (Terms 1–2)',note:'Term 3 not started — excluded' },term3Excluded:true,term3Started:false,finalRows:[{label:'Term 1',contribution:contribution1,grade:term1?.grade||null},{label:'Term 2',contribution:contribution2,grade:term2?.grade||null},{label:'Overall (Terms 1–2)',contribution:total,grade:null,note:'Term 3 not started — excluded'}], _t1:t1,_t2:t2 };
}

export function createQuestionResult(input = {}) {
 rejectSecrets(input); const correct=input.correct===true; const points_possible=num(input.points_possible); const points_awarded=num(input.points_awarded); if(points_possible!=null && points_possible<=0) throw new Error('points_possible must be positive'); if(points_awarded!=null && points_awarded<0) throw new Error('points_awarded non-negative'); if(points_awarded!=null && points_possible!=null && points_awarded>points_possible) throw new Error('points_awarded cannot exceed points_possible');
 return { worksheet_id:id(input.worksheet_id,'worksheet_id'),student_id:id(input.student_id,'student_id'),question_id:id(input.question_id,'question_id'),correct,points_awarded,points_possible,response:typeof input.response==='string'?input.response:null,subject_id:text(input.subject_id ?? input.subject,'general'),term:termOf(input.term),graded_by:text(input.graded_by ?? input.teacher_id),graded_at:text(input.graded_at,new Date().toISOString()),source_app:SOURCE_APPS.includes(input.source_app)?input.source_app:'pasms',external_ref_id:text(input.external_ref_id),class_id:text(input.class_id),teacher_id:text(input.teacher_id ?? input.graded_by) };
}

export function questionMissStats(question_results, { worksheet_id='' } = {}) {
 const rows=(question_results||[]).filter((r)=>r && (!worksheet_id || r.worksheet_id===worksheet_id)); const by=new Map();
 for(const r of rows){ const question_id=String(r.question_id ?? r.id ?? ''); if(!question_id) continue; if(!by.has(question_id)) by.set(question_id,{studentIds:new Set(),missedStudentIds:new Set()}); const x=by.get(question_id); const student_id=String(r.student_id ?? ''); if(student_id){x.studentIds.add(student_id); if(r.correct===false)x.missedStudentIds.add(student_id);} }
 return [...by.entries()].map(([question_id,x])=>({question_id,missed_count:x.missedStudentIds.size,total_count:x.studentIds.size,miss_rate:x.studentIds.size ? round2((x.missedStudentIds.size/x.studentIds.size)*100) : null})).sort((a,b)=>b.missed_count-a.missed_count || a.question_id.localeCompare(b.question_id,'numeric'));
}

export function worksheetAnalytics(worksheets, question_results, assessment_results=[]) {
 const ws=worksheets||[]; const qr=question_results||[]; const ar=assessment_results||[];
 return { worksheetCount:ws.length, questionResultCount:qr.length, perWorksheet:ws.map((w)=> { const id=w.worksheet_id; const rows=qr.filter((q)=>q.worksheet_id===id); const scores=ar.filter((a)=>a.worksheet_id===id); const studentIds=new Set(rows.map((q)=>q.student_id)); const correct=rows.filter((q)=>q.correct===true).length; const incorrect=rows.filter((q)=>q.correct===false).length; return { worksheet_id:id,source_app:w.source_app||'pasms',grade:w.grade||'',subject_id:w.subject_id||'',topic:w.topic||'',questionCount:(w.question_ids||Object.keys(w.questions||{})||[]).length,studentCount:studentIds.size,questionResultCount:rows.length,correct,incorrect,accuracyRate:rows.length?round2((correct/rows.length)*100):null,missedCount:incorrect,questionMissStats:questionMissStats(rows,{worksheet_id:id}),scoreSummary:scoreSummaryFrom(scores), }; }), sourceAppBreakdown:groupSimple(ar,(r)=>r.source_app||'pasms'), subjectBreakdown:groupSimple(ar,(r)=>r.subject_id||'(unspecified)'), termBreakdown:groupSimple(ar,(r)=>r.term||'(unspecified)'), printedIds:ws.map((w)=>w.worksheet_id) };
}
function scoreSummaryFrom(rows){ const vals=(rows||[]).map(recordPercent).filter((v)=>v!=null); if(!vals.length) return {count:0,average:null,min:null,max:null}; return {count:vals.length,average:round2(vals.reduce((a,b)=>a+b,0)/vals.length),min:Math.min(...vals),max:Math.max(...vals)}; }
function groupSimple(rows,keyFn){ const m=new Map(); for(const r of rows||[]){const k=String(keyFn(r)); if(!m.has(k))m.set(k,{id:k,name:k,count:0,values:[]}); const g=m.get(k);g.count++;const p=recordPercent(r);if(p!=null)g.values.push(p);} return [...m.values()].map((g)=>({id:g.id,name:g.name,count:g.count,average:g.values.length?round2(g.values.reduce((a,b)=>a+b,0)/g.values.length):null})).sort((a,b)=>b.count-a.count); }

export function normalizeSharedIdentity(input = {}) { return { pasms_user_id:text(input.pasms_user_id ?? input.user_id),role:text(input.role),school_id:text(input.school_id),student_id:text(input.student_id),teacher_id:text(input.teacher_id),email:text(input.email ?? input.username),username:text(input.username ?? input.email),source_app:SOURCE_APPS.includes(input.source_app)?input.source_app:'pasms',sync_pending:!!input.sync_pending }; }

export function dedupeAssessments(records, keyFn=(r)=>r.external_ref_id || r.assessment_id || `${r.source_app||'pasms'}:${r.student_id}:${r.assessment_name}:${r.term}:${r.date_taken||r.scanned_at}`) { const seen=new Set(); const out=[]; for(const r of records||[]){const key=String(keyFn(r)||''); if(key && seen.has(key)) continue; if(key)seen.add(key);out.push(r);} return out; }

/** Build per-assessment rows independently hand-checked; no fake names; no sample. */
export function buildAssessmentBreakdown(records, { class_id='', student_id='' } = {}) {
 const rows=(records||[]).filter((r)=>recordPercent(r)!=null && r.assessment_name && (!class_id || r.class_id===class_id)); const groups=new Map();
 for(const r of rows){ const term=String(r.term || ''); const name=String(r.assessment_name); const key=`${term}||${name}`; if(!groups.has(key))groups.set(key,{term,assessmentName:name,class_id:r.class_id||'',subject_id:r.subject_id||'',values:[],studentValues:new Map(),studentIds:new Set(),source_app:r.source_app||'pasms'}); const g=groups.get(key); const p=recordPercent(r); const sid=String(r.student_id||'');g.values.push(p);if(sid){g.studentIds.add(sid);if(!g.studentValues.has(sid))g.studentValues.set(sid,[]);g.studentValues.get(sid).push(p);} }
 return [...groups.values()].map((g)=> { const studentValues=[...g.studentValues.values()].map((vals)=>vals.reduce((a,b)=>a+b,0)/vals.length); const classAvg=studentValues.length?round2(studentValues.reduce((a,b)=>a+b,0)/studentValues.length):null; const classDistribution=[...g.studentValues.entries()].map(([studentId,vals])=>({studentId,average:round2(vals.reduce((a,b)=>a+b,0)/vals.length)})).sort((a,b)=>b.average-a.average); const selected=student_id ? classDistribution.find((x)=>x.studentId===student_id) : null; const selectedStudentScore=selected?.average ?? null; const selectedRank=selected ? classDistribution.findIndex((x)=>x.studentId===student_id)+1 : null; return {term:g.term,assessmentName:g.assessmentName,classAverage:classAvg,average:classAvg,total_count:g.studentIds.size,studentCount:g.studentIds.size,gradeCount:g.values.length,classDistribution:student_id ? classDistribution.map((x)=>({...x,isSelected:x.studentId===student_id})) : classDistribution,studentScore:selectedStudentScore,studentAverage:selectedStudentScore,studentRank:selectedRank ? `${selectedRank}/${classDistribution.length}` : null,rank:selectedRank ? `${selectedRank}/${classDistribution.length}` : null,difference:selectedStudentScore!=null&&classAvg!=null ? round2(selectedStudentScore-classAvg) : null,selectedStudent:student_id||null,}; }).sort((a,b)=>a.term.localeCompare(b.term)||a.assessmentName.localeCompare(b.assessmentName));
}

export function createWorksheet(input={}) { rejectSecrets(input); const worksheet_id=id(input.worksheet_id ?? input.id,'worksheet_id'); const question_ids=Array.isArray(input.question_ids)?input.question_ids.map(String):Object.keys(input.questions||{}); return {worksheet_id,source:SOURCE_APPS.includes(input.source)?input.source:text(input.source_app,'pasms'),grade:text(input.grade ?? input.grade_level),subject_id:text(input.subject_id ?? input.subject,'general'),topic:text(input.topic),question_ids,questions:input.questions&&typeof input.questions==='object'?input.questions:{},answer_key:input.answer_key&&typeof input.answer_key==='object'?input.answer_key:{},points_per_question:input.points_per_question&&typeof input.points_per_question==='object'?input.points_per_question:{},total_points:num(input.total_points),created_at:text(input.created_at,new Date().toISOString()),created_by:text(input.created_by ?? input.teacher_id)}; }

/** Pearson correlation for observed numeric pairs; null when insufficient variance. */
export function correlationFromPairs(pairs) {
 const rows=(pairs||[]).filter((p)=>p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))); if(rows.length<2) return null; const xs=rows.map((p)=>Number(p.x)); const ys=rows.map((p)=>Number(p.y)); const mx=xs.reduce((a,b)=>a+b,0)/xs.length; const my=ys.reduce((a,b)=>a+b,0)/ys.length; let num=0,dx=0,dy=0; for(let i=0;i<rows.length;i++){const a=xs[i]-mx;const b=ys[i]-my;num+=a*b;dx+=a*a;dy+=b*b;} return dx===0||dy===0 ? null : round2(num/Math.sqrt(dx*dy));
}
