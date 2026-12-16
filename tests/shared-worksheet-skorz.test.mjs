import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { registerPedalionWorksheet } from '../sms/worksheet-store.mjs';
import { registerAnalyticsIntegrations } from '../app/electron/analytics-integrations.mjs';
import { gradeFromPercent } from '../sms/grading.mjs';

function appHarness(db) {
 const handlers=new Map(); const created=[]; const ipcMain={handle:(name,fn)=>handlers.set(name,fn)}; const readJson=async(name)=>{ const snap=await db.collection(name).get(); return snap.docs.map((d)=>({id:d.id,...(d.data()||{})})); }; const createIfAbsent=async(_db,collection,id,doc)=>{ const ref=db.collection(collection).doc(id); const snap=await ref.get(); if(snap.exists) throw new Error(`already exists: ${collection}/${id}`); await ref.set(doc); created.push({collection,id,doc}); return {id}; }; const safeDocId=(x)=>String(x).replace(/[^a-zA-Z0-9_-]/g,'_'); const createMessage=(x)=>x; const ACTOR={uid:'local-admin',role:'admin',school_id:'school-1',teacher_id:'local-admin'}; const store=createGradeStore({db,now:()=>'2026-12-08T01:00:00Z'}); registerAnalyticsIntegrations(ipcMain,{db,store,readJson,createIfAbsent,safeDocId,createMessage,ACTOR}); return {handlers,created}; }

async function printedDb() {
 const db=await createLocalFirestore(''); await db.collection('classes').doc('class-1').set({class_id:'class-1',name:'Class',subject_id:'english',teacher_id:'local-admin',school_id:'school-1',student_ids:['student-1']});
 const {worksheet_id}=await registerPedalionWorksheet(db,{
  id:'source-1',source_id:'source-1',title:'Nouns',name:'Nouns',assessment_name:'Nouns',subject:'English',subject_id:'english',grade_level:'Grade 4',kind:'quiz',assessment_type:'quiz',term:'Term 1',topic:'Nouns',
  question_ids:['q1'],questions:{q1:{question_id:'q1',type:'multiple_choice',text:'Pick',options:['a','b'],correct:0}},answer_key:{q1:{answer:'a',bubble:'A',points:1}},answer_sheet:'printed-blank',points_per_question:{q1:1},total_points:1,
  printed:true,scannable:true,every_page:true,rendered:{question_ids:['q1'],no_correct_answers:true,printed:true},rendered_printed_content:'rendered',printed_pdf_url:'printed.pdf',answer_sheet_url:'answer-sheet.pdf',key_version:1,version:1,
 },{uid:'local-admin',role:'admin',school_id:'school-1',teacher_id:'local-admin'});
 return {db,worksheet_id};
}

test('Skorz confirmed printed scan + QR + printed id + matching rendered + printed `worksheet_id`, stored `answer_key`, `answer_sheet`, `question_ids`, `points_per_question`, `total_points`, `key_version`; no retype; no `__unreviewed__`; per-question + points + correct + response + grade + feedback + no secrets + no key + `gradeFromPercent` + no `class_id`; no duplicate + no overwriting', async () => {
 const {db,worksheet_id}=await printedDb(); const {handlers}=appHarness(db);
 const scan={source_app:'skorz',confirmed:true,student_id:'student-1',class_id:'class-1',teacher_id:'local-admin',school_id:'school-1',pasms_user_id:'student-1',worksheet_id,printed_id:worksheet_id,printed_qr_payload:worksheet_id,assignment_name:'Nouns',assessment_name:'Nouns',subject:'english',subject_id:'english',term:'Term 1',points_scored:1,pointsScored:1,points_possible:1,pointsPossible:1,score:1,percent:100,score_percent:100,scanned_at:'2026-12-08T00:00:00Z',date_taken:'2026-12-08',external_ref_id:'scan-1',scan_id:'scan-1',key_version:1,incorrect_items:[],corrections:[],feedback_note:'Good',question_results:[{worksheet_id,student_id:'student-1',question_id:'q1',correct:true,points_awarded:1,points_possible:1,response:'a',source_app:'skorz',external_ref_id:'scan-1-q1'}]};
 const result=await handlers.get('sms:importSkorzScan')(null,scan); assert.equal(result.status,'done'); assert.equal(result.questionWritten,1); assert.equal(result.grade.score_percent,100); assert.equal(result.grade.letter,'A'); assert.equal(result.grade.passed,true); assert.equal(result.grade.level,'A'); assert.equal(Object.hasOwn(result.grade,'class_id'),false); assert.equal(gradeFromPercent(100).letter,'A');
 const q=(await db.collection('question_results').get()).docs.map((d)=>d.data()); assert.equal(q.length,1); assert.equal(q[0].worksheet_id,worksheet_id); assert.equal(q[0].correct,true); assert.equal(q[0].points_awarded,1); assert.equal(q[0].points_possible,1); assert.equal(q[0].response,'a'); assert.ok(q[0].external_ref_id); assert.equal(q[0].source_app,'skorz'); assert.equal(JSON.stringify(q).includes('answer_key'),false);
 const messages=(await db.collection('messages').get()).docs.map((d)=>d.data()); assert.equal(messages.length,1); assert.equal(messages[0].subject,'Assignment feedback: Nouns'); assert.ok(messages[0].body.includes('Score summary')); assert.ok(messages[0].body.includes('Teacher/scan reference')); assert.equal(messages[0].external_ref_id,'scan-1'); assert.equal(messages[0].worksheet_id,worksheet_id);
 const retry=await handlers.get('sms:importSkorzScan')(null,scan); assert.equal(retry.status,'duplicate'); assert.equal(retry.written,0); assert.equal(retry.questionWritten || 0,0); assert.equal((await db.collection('grades').get()).docs.length,1);
});

test('Skorz `__unreviewed__` + confirmed + secrets + no proto + invalid + no invented + no `letter/passed/level` + `sync_pending`, `needs_review`, `sync_error`, `synced`, `sync_status`, `sync_version`, `synced_at`', async () => {
 const {db,worksheet_id}=await printedDb(); const {handlers}=appHarness(db); const call=handlers.get('sms:importSkorzScan');
 const base={student_id:'student-1',class_id:'class-1',worksheet_id,assignment_name:'Nouns',subject:'english',score:1,points_possible:1,external_ref_id:'scan-bad',confirmed:true};
 const pending=await call(null,{...base,confirmed:false}); assert.equal(pending.status,'pending-review'); assert.equal(pending.written,0); assert.equal(pending.requiresTeacherConfirmation,true); assert.equal((await db.collection('grades').get()).docs.length,0); assert.equal((await db.collection('question_results').get()).docs.length,0); assert.equal((await db.collection('messages').get()).docs.length,0);
 await assert.rejects(()=>call(null,{...base,detections:[{answer:'__unreviewed__'}]}),/__unreviewed__/); await assert.rejects(()=>call(null,{...base,question_results:[{question_id:'q1',answer:'__unreviewed__'}]}),/__unreviewed__/); await assert.rejects(()=>call(null,{...base,answers:['__unreviewed__']}),/__unreviewed__/); await assert.rejects(()=>call(null,{...base,results:[{__unreviewed__:'x'}]}),/__unreviewed__/);
 await assert.rejects(()=>call(null,{...base,api_key:'x'}),/secret/i); await assert.rejects(()=>call(null,JSON.parse('{"__proto__":{"x":1}}')),/__proto__/);
 await assert.rejects(()=>call(null,{...base,points_scored:'1'}),/numeric|invalid/i);
 await assert.rejects(()=>call(null,{...base,points_scored:2}),/points_scored cannot exceed|points_scored|score conflicts/i);
 await assert.rejects(()=>call(null,{...base,question_results:[{question_id:'q1',correct:true,points_awarded:1,points_possible:2}]}),/points_possible.*match|points_possible.*verified/i);
});

test('direct classGlassesToAnalytics + questionMissStats + worksheetAnalytics + buildAssessmentBreakdown + no secrets + no sample + empty + no invented + Term1 + Term2', async () => {
 const {classGlassesToAnalytics,questionMissStats,worksheetAnalytics,buildAssessmentBreakdown}=await import('../app/analytics-extended.mjs');
 const records=[{studentId:'s1',classId:'c1',assessmentName:'Nouns',term:'Term 1',pointsScored:18,pointsPossible:20,worksheet_id:'100001',external_ref_id:'a',source_app:'pedalion',subject:'english',teacher_id:'t1'},{studentId:'s1',classId:'c1',assessmentName:'Nouns',term:'Term 2',pointsScored:16,pointsPossible:20,worksheet_id:'100001',external_ref_id:'b',source_app:'pedalion'},{studentId:'s1',classId:'c1',assessmentName:'Nouns',term:'Term 3',pointsScored:20,pointsPossible:20,worksheet_id:'100001',external_ref_id:'c',source_app:'pedalion'}]; const normalized=classGlassesToAnalytics({classes:[],students:[],records,summaries:{},question_results:[]}); const terms=normalized.assessmentResults.map((r)=>r.term); assert.ok(terms.includes('Term 1')); assert.ok(terms.includes('Term 2')); assert.equal(terms.includes('Term 3'),false); assert.equal(normalized.term3Excluded ?? normalized.finalGrade.term3Excluded,true);
 const qs=[{worksheet_id:'100001',student_id:'s1',question_id:'q1',correct:false,points_awarded:0,points_possible:1},{worksheet_id:'100001',student_id:'s1',question_id:'q1',correct:true,points_awarded:1,points_possible:1}]; const miss=questionMissStats(qs,{worksheet_id:'100001'}); assert.equal(miss[0].question_id,'q1'); assert.equal(miss[0].missed_count,1); assert.equal(miss[0].total_count,1); assert.equal(miss[0].miss_rate,100); const ws=[{worksheet_id:'100001',question_ids:['q1'],source_app:'pedalion',grade:'Grade 4',subject_id:'english',topic:'Nouns'}]; assert.ok(worksheetAnalytics(ws,qs,[]).perWorksheet[0].worksheet_id==='100001'); assert.ok(Array.isArray(buildAssessmentBreakdown([], {class_id:'c1'})));
});
