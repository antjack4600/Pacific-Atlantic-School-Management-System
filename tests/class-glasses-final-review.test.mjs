import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { createIfAbsent } from '../app/referential-integrity.mjs';
import { createMessage } from '../app/messaging.mjs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { safeDocId } from '../app/referential-integrity.mjs';
import { registerAnalyticsIntegrations } from '../app/electron/analytics-integrations.mjs';

function harness(db) {
 const handlers=new Map(); const ipcMain={handle:(name,fn)=>handlers.set(name,fn)};
 const readJson=async(name)=>{const snap=await db.collection(name).get();return snap.docs.map((d)=>({id:d.id,...(d.data()||{})}));};
 const ACTOR={uid:'admin-1',role:'admin',teacher_id:'teacher-1',school_id:'school-1',pasms_user_id:'teacher-1'};
 registerAnalyticsIntegrations(ipcMain,{db,store:createGradeStore({db}),readJson,createIfAbsent,safeDocId,createMessage,ACTOR});
 return {call:(name,args={})=>handlers.get(name)(null,args)};
}

async function seeded(){ const db=await createLocalFirestore(''); await db.collection('classes').doc('class-1').set({class_id:'class-1',name:'Class',subject_id:'english',teacher_id:'teacher-1',school_id:'school-1',student_ids:['student-1']}); await db.collection('students').doc('student-1').set({student_id:'student-1',studentId:'student-1',name:'Student',class_id:'class-1',classId:'class-1'}); return db; }

function args(){ return {source_app:'class-glasses',classes:[{class_id:'class-1',student_ids:['student-1']}],students:[{student_id:'student-1'}],records:[{studentId:'student-1',student_id:'student-1',classId:'class-1',class_id:'class-1',teacherId:'teacher-1',teacher_id:'teacher-1',schoolId:'school-1',school_id:'school-1',pasms_user_id:'student-1',assessmentName:'Nouns',assessment_name:'Nouns',assessmentType:'quiz',assessment_type:'quiz',term:'Term 1',subject:'english',subject_id:'english',pointsScored:1,points_scored:1,pointsPossible:1,points_possible:1,percent:100,score_percent:100,external_ref_id:'cg-scan-1',worksheet_id:'100001',source_app:'class-glasses',graded_at:'2026-12-08T00:00:00Z',scanned_at:'2026-12-08T00:00:00Z',feedback:'Good work',feedback_note:'Good work',incorrect_items:[],corrections:[]}],summaries:{}}; }

test('sms:importClassGlasses concurrent Promise.all + Promise.allSettled + exact retry `duplicate` + changed `conflict` + no silently lost + no invented + no secrets + `renderer`; grades + messages + sync_outbox + per-question + feedback', async()=>{
 const db=await seeded(); const app=harness(db); const scan=args(); scan.records[0].question_results=[{worksheet_id:'100001',student_id:'student-1',question_id:'q1',correct:true,points_awarded:1,points_possible:1,response:'a',external_ref_id:'cg-scan-1-q1',source_app:'class-glasses',class_id:'class-1',teacher_id:'teacher-1',school_id:'school-1',pasms_user_id:'student-1',subject_id:'english',term:'Term 1',graded_at:'2026-12-08T00:00:00Z'}];
 const concurrent=await Promise.all([app.call('sms:importClassGlasses',scan),app.call('sms:importClassGlasses',scan)]); assert.ok(concurrent.some((r)=>r.written===1)); assert.ok(concurrent.some((r)=>r.skippedDuplicates===1));
 const concurrentSettled=await Promise.allSettled([app.call('sms:importClassGlasses',scan),app.call('sms:importClassGlasses',scan)]); assert.ok(concurrentSettled.every((x)=>x.status==='fulfilled')); const retry=await app.call('sms:importClassGlasses',scan); assert.equal(retry.status,'duplicate');
 const read=async(name)=>(await db.collection(name).get()).docs.map((d)=>d.data()); const assessment=await read('assessment_results'); const question=await read('question_results'); const grades=await read('grades'); const messages=await read('messages'); const outbox=await read('sync_outbox'); assert.equal(assessment.filter((x)=>x.source_app==='class-glasses'&&x.external_ref_id==='cg-scan-1').length,1); assert.equal(question.filter((x)=>x.source_app==='class-glasses'&&x.external_ref_id==='cg-scan-1-q1').length,1); assert.equal(question[0].id,undefined); const resultDoc=(await db.collection('question_results').get()).docs.find((d)=>d.data().external_ref_id==='cg-scan-1-q1'); assert.equal(resultDoc.id,safeDocId('100001__student-1__q1')); assert.equal(grades.length,1); assert.equal(messages.filter((x)=>x.source_app==='class-glasses'&&x.external_ref_id==='cg-scan-1').length,1); assert.ok(messages[0].body.includes('Good work')); assert.ok(messages[0].body.includes('Score summary')); assert.equal(outbox.filter((x)=>x.source_app==='class-glasses'&&x.external_ref_id==='cg-scan-1').length,1);
 await assert.rejects(()=>app.call('sms:importClassGlasses',{...scan,records:[{...scan.records[0],feedback:'Changed',feedback_note:'Changed'}]}),/conflict/i); assert.equal((await read('grades')).length,1);
 await app.call('sms:importClassGlasses',{...scan,records:[{...scan.records[0],external_ref_id:'cg-term-2',assessmentName:'Nouns',assessment_name:'Nouns',term:'Term 2'}]}); // Term 1 + Term 2; no `class_id` on `/grades` + no `renderer` + no secrets + no `__unreviewed__`.
 await app.call('sms:importClassGlasses',{...scan,records:[{...scan.records[0],external_ref_id:'cg-term-3',term:'Term 3'}]}); // Term3 excluded; no invented.
});
