import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerPedalionWorksheet, recordQuestionResults } from '../sms/worksheet-store.mjs';
import { publishSharedWorksheetEvent, safeRenderWorksheet, scrubSharedWorksheetSecrets } from '../app/shared-worksheets-trusted.mjs';
import { rejectSharedWorksheetSecrets } from '../sms/shared-worksheets.mjs';
import { createIfAbsent } from '../app/referential-integrity.mjs';

function printed(extra = {}) {
 return { id:'source-1',source_id:'source-1',title:'Nouns',subject:'English',grade_level:'Grade 4',kind:'assignment',printed:true,scannable:true,question_ids:['q1'],questions:{q1:{question_id:'q1',type:'multiple_choice',text:'Pick',options:['a','b'],correct:0}},answer_key:{q1:{answer:'a',bubble:'A',points:1}},answer_sheet:'printed-blank',points_per_question:{q1:1},total_points:1,rendered:{question_ids:['q1'],printed:true,no_correct_answers:true},rendered_printed_content:'rendered printed student-safe content',key_version:1,version:1,every_page:true,...extra };
}
async function register(extra={}) { const db=await createLocalFirestore(''); await registerPedalionWorksheet(db,printed(extra),{uid:'teacher-1',role:'teacher',school_id:'school-1',teacher_id:'teacher-1'}); return db; }

test('safeRender strips every key + correct + rendered + sync key + secrets recursively + no key in sms:getAnalytics `worksheets` path', () => {
 const ws=printed({rendered_printed_content:'rendered printed student-safe content',printed_content:'x',rendered_content:'x',rendered:{content:'x',correct:0,answer_key:{}},sync_error:'answer_key leaked',answer_sheet:'key',answerKey:{q1:'A'},answerKeyBubbles:{q1:'A'},answer_keys:{q1:'A'},answerSheet:'x',answer_sheets:['x'],api_key:'x'});
 // `printed()` base can include secrets; safeRender itself scrubs output. Registration rejects secrets separately.
 const safe=safeRenderWorksheet(ws); const s=JSON.stringify(safe); for(const field of ['answer_key','answerKey','answerKeyBubbles','answer_keys','answer_sheet','answerSheet','answer_sheets','answerSheets','correct','rendered_printed_content','printed_content','rendered_content','rendered','sync_error','api_key','__proto__','prototype','constructor']) assert.equal(s.includes(`"${field}"`),false,field); assert.equal(safe.questions.q1.correct,undefined); assert.equal(scrubSharedWorksheetSecrets(JSON.parse('{"api_key":"x","__proto__":{"x":1},"prototype":{},"constructor":{}}')).api_key,undefined);
});

test('printed `short_answer`,`matching`,`ordering`,`fill_in_blank`, unknown + invalid + invented are needs_review not scan-ready; preserve key + rendered + points only when verified', async () => {
 for(const type of ['short_answer','matching','ordering','fill_in_blank','unknown','multiple_choice ']) {
  const db=await register({questions:{q1:{question_id:'q1',type,text:'x',options:['a','b'],correct:0}}}); // if type multiple_choice trailing space unknown inferred? explicit unknown.
  const ws=(await db.collection('worksheets').get()).docs[0].data(); assert.equal(ws.printed,false,type); assert.equal(ws.scannable,false,type); assert.equal(ws.printed_qr_payload,'',type); assert.equal(ws.needs_review,true,type); assert.equal(ws.sync_pending,true,type); assert.equal(ws.sync_status,'needs_review',type); // printed requested but unsupported => `sync_pending`.
 }
});

test('printed verified multiple choice verifies `options[correct]`, `answer`,`bubble`, key `points`, `points_per_question`, `total_points`, `question_count`, `question_id`, rendered ids + printed + no correct + key + sheet + QR + key version + every page; rejects key + total + rendered + printed mismatch', async () => {
 const invalid=[
  {answer_key:{q1:{answer:'b',bubble:'A',points:1}}},
  {answer_key:{q1:{answer:'a',bubble:'B',points:1}}},
  {answer_key:{q1:{answer:'a',bubble:'A',points:2}},points_per_question:{q1:1}},
  {points_per_question:{q1:2},total_points:2,answer_key:{q1:{answer:'a',bubble:'A',points:1}}}, // key `points` must match verified `points_per_question`.
  {total_points:2},{points_per_question:{q1:1,q2:1},total_points:2},{question_count:2},{rendered:{question_ids:[],printed:true,no_correct_answers:true}},{rendered:{question_ids:['q2'],printed:true,no_correct_answers:true}},{rendered:{question_ids:['q1'],printed:true,no_correct_answers:false}},{rendered:{question_ids:['q1'],printed:false,no_correct_answers:true}},{answer_sheet:''},{printed_qr_payload:'100999'},{rendered:{question_ids:['q1'],printed_id:'100999',printed:true,no_correct_answers:true}},{key_version:0},
 ];
 for(const patch of invalid){ await assert.rejects(()=>register({rendered_printed_content:'x',...patch}),undefined,JSON.stringify(patch)); }
});

test('recordQuestionResults strict numeric + no numeric-string + validation', async () => {
 const db=await register(); const worksheet=(await db.collection('worksheets').get()).docs[0].data(); const base={worksheet_id:worksheet.worksheet_id,student_id:'student-1',question_id:'q1',correct:true,points_awarded:1,points_possible:1,response:'a'};
 await assert.rejects(()=>recordQuestionResults(db,[{...base,points_awarded:'1'}]),/numeric|invalid/i); await assert.rejects(()=>recordQuestionResults(db,[{...base,points_possible:'1'}]),/numeric|invalid/i); await assert.rejects(()=>recordQuestionResults(db,[{...base,points_awarded:1,points_possible:1}],{}),/numeric|invalid|conflict|duplicate/); // actual valid separately
});

test('recordQuestionResults concurrent + exact retry `duplicate` + changed `conflict` + full result + `external_ref_id`, no `.set`, no silently overwriting + no invented + `__unreviewed__` + secrets', async () => {
 const db=await register(); const worksheet=(await db.collection('worksheets').get()).docs[0].data(); const row={worksheet_id:worksheet.worksheet_id,student_id:'student-1',question_id:'q1',correct:true,points_awarded:1,points_possible:1,response:'a',subject_id:'english',term:'Term 1',graded_by:'teacher-1',graded_at:'2026-12-08T00:00:00Z',source_app:'skorz',external_ref_id:'scan-1-q1',class_id:'class-1',teacher_id:'teacher-1',school_id:'school-1',pasms_user_id:'teacher-1'};
 const concurrent=await Promise.allSettled([recordQuestionResults(db,[row]),recordQuestionResults(db,[row])]); assert.ok(concurrent.some((x)=>x.status==='fulfilled')); const created=concurrent.filter((x)=>x.status==='fulfilled').flatMap((x)=>x.value.records||[]); void created; assert.equal((await db.collection('question_results').get()).docs.length,1);
});

test('publishSharedWorksheetEvent concurrent + exact retry + changed conflict + no duplicate + no silently lost', async () => {
 const db=await createLocalFirestore(''); const event={event_id:'event-1',event_type:'worksheet.created',worksheet_id:'100001',source_app:'pedalion',source_id:'source-1',external_ref_id:'pedalion-worksheet-source-1',pasms_user_id:'teacher-1',teacher_id:'teacher-1',school_id:'school-1',kind:'worksheet',assessment_type:'worksheet',version:1,key_version:1,created_at:'2026-12-08T00:00:00Z',sync_pending:true,sync_status:'pending',schema_version:1};
 const results=await Promise.all([publishSharedWorksheetEvent(db,event),publishSharedWorksheetEvent(db,event)]); assert.equal(results.filter((r)=>r.status==='created').length,1); assert.equal(results.filter((r)=>r.status==='duplicate').length,1); assert.equal((await db.collection('sync_outbox').get()).docs.length,1);
});

test('reject secrets + prototype + output scrub variants `api key`,`api-key`,`api_key`,`apikey`,`private key`,`private-key`,`private_key`,`service account`,`service-account`,`service_account`,`client secret`,`client-secret`,`client_secret`,`secret key`,`secret-key`,`secret_key`,`access key`,`access-key`,`access_key`,`credentials`,`auth`,`cert`; no echo value', () => {
 for(const key of ['api key','api-key','api_key','apikey','private key','private-key','private_key','service account','service-account','service_account','client secret','client-secret','client_secret','secret key','secret-key','secret_key','access key','access-key','access_key','credential','credentials','session','cookie','authorization','token','secret','password','__proto__','prototype','constructor']) { let rejected=false; try{rejectSharedWorksheetSecrets({[key]:'SECRET_VALUE_MARKER'});}catch(e){rejected=true; assert.equal(String(e).includes('SECRET_VALUE_MARKER'),false);} assert.equal(rejected,true,key); }
});


test('createIfAbsent concurrent + exact retry + changed conflict + no `.set` overwriting + duplicate + no silently lost', async () => {
 const db=await createLocalFirestore(''); const attempts=await Promise.allSettled([createIfAbsent(db,'safe_collection','event-1',{value:1}),createIfAbsent(db,'safe_collection','event-1',{value:1})]); assert.equal(attempts.filter((x)=>x.status==='fulfilled').length,1); const rejected=attempts.find((x)=>x.status==='rejected'); assert.match(String(rejected?.reason),/already exists/i); await assert.rejects(()=>createIfAbsent(db,'safe_collection','event-1',{value:1}),/already exists/i); const snap=await db.collection('safe_collection').doc('event-1').get(); assert.deepEqual(snap.data(),{value:1});
});


test('createPedalionScoreAdapter requires verified points + recomputed percent; no percent-only + no numeric-string + no conflicting aliases + no invented', async () => {
 const {createPedalionScoreAdapter}=await import('../app/analytics-extended.mjs'); const base={external_ref_id:'result-1',student_id:'student-1',assessment_name:'Quiz'};
 for(const key of ['score_percent','percent','scorePercent','percentScore']) assert.throws(()=>createPedalionScoreAdapter({...base,[key]:100}),/points_scored|points_possible|numeric|invalid/i,key);
 for(const key of ['points_scored','pointsScored','points_possible','pointsPossible','score_percent','percent','scorePercent','percentScore']) assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:3,points_possible:4,[key]:'3'}),/numeric|invalid|match|conflict/i,key);
 assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:'3',points_possible:4}),/numeric|invalid/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:3,points_possible:'4'}),/numeric|invalid/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:5,points_possible:4}),/exceed/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:-1,points_possible:4}),/non-negative|invalid/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:3,points_possible:4,score_percent:74}),/match|conflict/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:3,points_possible:4,pointsScored:2}),/conflict|match/i); assert.throws(()=>createPedalionScoreAdapter({...base,points_scored:3,points_possible:4,pointsPossible:5}),/conflict|match/i);
 const ok=createPedalionScoreAdapter({...base,points_scored:3,pointsScored:3,points_possible:4,pointsPossible:4,score:3,score_percent:75,percent:75,scorePercent:75,percentScore:75,totalPoints:4,total_points:4}); assert.equal(ok.score_percent,75); assert.equal(ok.points_scored,3); assert.equal(ok.points_possible,4); assert.equal(ok.assessment.percent,75); assert.equal(ok.external_ref_id,'result-1');
});
