import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
 calcPercent, recordPercent, scoreSummary, letterDistribution, rankStudent, studentAverages, classAverage, schoolAverage,
 studentTermSummary, classAssessmentAverage, comparisonByAssessment, classDistribution, groupBreakdown, attendanceBreakdown,
 termTrends, attendanceAggregate, staffingRatio, cohortAverage, studentPercentile,
} from '../app/analytics.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'); const read=(p)=>readFileSync(path.join(root,p),'utf8');
const records=[
 { student_id:'s1',class_id:'c1',subject_id:'math',score_percent:90,term:'Term 1',assessment_name:'Quiz 1' },
 { student_id:'s1',class_id:'c1',subject_id:'math',score_percent:80,term:'Term 2',assessment_name:'Quiz 2' },
 { student_id:'s1',class_id:'c1',subject_id:'english',score_percent:70,term:'Term 1',assessment_name:'Essay' },
 { student_id:'s2',class_id:'c1',subject_id:'math',score_percent:90,term:'Term 1',assessment_name:'Quiz 1' },
 { student_id:'s2',class_id:'c1',subject_id:'math',score_percent:60,term:'Term 2',assessment_name:'Quiz 2' },
 { student_id:'s3',class_id:'c2',subject_id:'math',score_percent:50,term:'Term 1',assessment_name:'Quiz 1' },
];

test('Class Glasses percent + record percent rules; invalid + points adapters; no invented percent', () => {
 assert.equal(calcPercent(3,4),75); assert.equal(calcPercent(3,0),null); assert.equal(calcPercent('x',4),null); assert.equal(calcPercent(5,4),125); // raw helper; recordPercent rejects invalid final percent
 assert.equal(recordPercent({score_percent:90}),90); assert.equal(recordPercent({score_percent:90,letter:'F',passed:false,level:'F'}),90,'caller derived fields ignored'); assert.equal(recordPercent({percent:75}),75);
 assert.equal(recordPercent({pointsScored:3,pointsPossible:4}),75); assert.equal(recordPercent({points_scored:3,points_possible:4}),75); assert.equal(recordPercent({pointsScored:3,pointsPossible:0}),null); assert.equal(recordPercent({pointsScored:5,pointsPossible:4}),null); assert.equal(recordPercent({score_percent:-1}),null); assert.equal(recordPercent({score_percent:101}),null); assert.equal(recordPercent({score_percent:'90'}),null); assert.equal(recordPercent({}),null);
});

test('scoreSummary hand-calculated spread + letter distribution uses PASMS gradeFromPercent bands', () => {
 const s=scoreSummary([50,70,80,90,90]); assert.equal(s.count,5); assert.equal(s.average,76); assert.equal(s.median,80); assert.equal(s.min,50); assert.equal(s.max,90); assert.equal(s.range,40); assert.equal(s.q1,70); assert.equal(s.q3,90); assert.equal(s.iqr,20); assert.equal(s.passRate,80); assert.ok(s.standardDeviation>0);
 const l=letterDistribution([{score_percent:50},{score_percent:69.9},{score_percent:70},{score_percent:79.9},{score_percent:80},{score_percent:89.9},{score_percent:90},{score_percent:100}]); assert.deepEqual(l.letterDistribution,{A:2,B:2,C:2,F:2}); assert.equal(l.passed,6); assert.equal(l.failed,2); assert.equal(l.passRate,75); assert.equal(l.total,8);
 const rounded=letterDistribution([{score_percent:69.95},{score_percent:79.95},{score_percent:89.95}]); assert.deepEqual(rounded.letterDistribution,{A:1,B:1,C:1,F:0},'round to 1dp before PASMS band'); 
 const empty=scoreSummary([]); assert.deepEqual(empty,{count:0,average:null,median:null,min:null,max:null,range:null,q1:null,q3:null,iqr:null,standardDeviation:null,passRate:null}); assert.equal(scoreSummary([NaN,Infinity,-1,101,50]).count,1); assert.equal(letterDistribution([]).passRate,null);
});

test('rank + per-student + class + school + term + assessment + distribution; ties + no-data + no class_id persisted', () => {
 const s1=studentAverages(records.filter((r)=>r.class_id==='c1'),['c1']); assert.equal(s1.find((x)=>x.studentId==='s1').average,80); assert.equal(s1.find((x)=>x.studentId==='s2').average,75); assert.equal(s1.find((x)=>x.studentId==='s1').rank,undefined); // ranking not injected into average helper
 const classRank=rankStudent(records,'s1',['c1']); assert.equal(classRank.total,2); assert.equal(classRank.average,80); assert.equal(classRank.rank,1,'highest average ranks first'); assert.equal(rankStudent(records,'missing').rank,null); assert.equal(rankStudent(records,'missing').total,3,'unscoped total includes all students'); assert.equal(rankStudent([{student_id:'x',score_percent:100}],'x').rank,1); assert.equal(rankStudent([{student_id:'x',score_percent:100}],'x').total,1);
 assert.equal(classAverage(records,'c1'),77.5); assert.equal(classAverage(records,'c1','Term 1'),85); assert.equal(classAverage(records,'none'),null);
 const all=studentAverages(records); const expectedSchool=round(all.reduce((a,b)=>a+b.average,0)/all.length); assert.equal(schoolAverage(records),expectedSchool);
 assert.ok(classDistribution(records,'c1').length===2); assert.ok(classDistribution(records,'none').length===0); 
 const assessment=classAssessmentAverage(records,'c1','Term 1'); const quiz=assessment.find((x)=>x.assessmentName==='Quiz 1'); assert.equal(quiz.average,90); const comparison=comparisonByAssessment(records,'s1','c1').find((x)=>x.assessmentName==='Quiz 1' && x.term==='Term 1'); assert.equal(comparison.student,90); assert.equal(comparison.classAvg,90);
 const terms=studentTermSummary(records,'s1'); assert.equal(terms.find((x)=>x.term==='Term 1').average,80); assert.equal(terms.find((x)=>x.term==='Term 2').average,80); assert.ok(!terms.some((x)=>x.term==='Term 3' && x.total===0)); // Term 3 excluded when no data
 const trends=termTrends(records,'s1','c1'); const t1=trends.find((x)=>x.term==='Term 1'); const t2=trends.find((x)=>x.term==='Term 2'); assert.equal(t1.student,80); assert.equal(t1.classAverage,83.33); assert.equal(t1.schoolAverage,75); assert.equal(t2.improvement,0); assert.equal(trends.length,2);
 const renderer=read('app/electron/renderer.js'); assert.ok(renderer.includes('Do not add `class_id`')===false); const types=read('sms/sms-types.mjs'); assert.ok(types.includes('no `class_id` grade shape') || types.includes('no class_id')); 
});
function round(n){return Math.round(n*100)/100;}

test('group breakdown + attendance + staffing + attendance aggregate + empty states', () => {
 const subject=groupBreakdown(records,(r)=>r.subject_id,(r)=>r.subject_id); const math=subject.find((x)=>x.id==='math'); assert.equal(math.gradeCount,5); assert.equal(math.studentCount,3); assert.equal(math.average,74); assert.equal(math.passRate,60); assert.equal(math.scoreSummary.min,50); assert.equal(math.scoreSummary.max,90); assert.ok(subject.find((x)=>x.id==='english'));
 const classes=groupBreakdown(records,(r)=>r.class_id); assert.equal(classes.find((x)=>x.id==='c1').gradeCount,5); assert.ok(groupBreakdown([],()=>'' ).length===0); assert.ok(groupBreakdown([{student_id:'x',score_percent:'x'}],()=> 'x').length===0);
 const a=attendanceBreakdown([{status:'present'},{status:'present'},{status:'absent'},{status:'tardy'},{status:'leave'},{status:'other'}].map((x,i)=>({...x,student_id:'s1',class_id:'c1',teacher_id:'t1',recorded_by:'t1',taken_at:new Date(2026,0,i+1).toISOString()}))); assert.equal(a.present,2); assert.equal(a.absent,1); assert.equal(a.tardy,1); assert.equal(a.leave,1); assert.equal(a.total,5); assert.equal(a.rate,.4); assert.equal(a.presentRate,40); assert.equal(a.absentRate,20); assert.equal(a.tardyRate,20); assert.equal(a.leaveRate,20); assert.equal(a.nonPresentRate,60); assert.deepEqual(attendanceBreakdown([]).letterDistribution,undefined); assert.equal(attendanceBreakdown([]).total,0); assert.equal(attendanceBreakdown([]).rate,0); assert.equal(attendanceAggregate([], {class_id:'none'}).rate,0); assert.deepEqual(attendanceAggregate([{status:'present',class_id:'c1'}], {class_id:'c1'}).present,1);
 assert.equal(staffingRatio([1,2,3],[1],{}),3); assert.equal(staffingRatio([1,2],[],{}),null); assert.equal(cohortAverage([], {}),null); assert.equal(studentPercentile([], {student_id:'x'}),0); 
});

test('renderer + IPC + empty-state + scope contract + readable PASMS-HANDOFF notes; no invented cross-app data', () => {
 const html=read('app/electron/renderer.html'); const renderer=read('app/electron/renderer.js'); const main=read('app/electron/main.mjs'); const agents=read('AGENTS.md');
 for(const id of ['analyticsTeacher','analyticsStudent','analyticsSubject','analyticsTerm','analyticsSchool','analyticsClass','analyticsFilters','analyticsReset']) assert.ok(html.includes(`id="${id}"`),id);
 for(const id of ['student-hero','cards','chart-card','side-rail','side-rank-card','rank-grid','assessment-list','subject-breakdown','class-breakdown','teacher-breakdown','attendance']) assert.ok(renderer.includes(id)||html.includes(id),id); // selectors/rendered hooks
 for(const copy of ['Overall average','Class average','School average','Class rank','School rank','Pass rate','Median','Score spread','Attendance','Staffing ratio','Letter distribution','Overall performance by term','Assessments, benchmarks','Per-class breakdown','Per-subject breakdown','Per-teacher breakdown','Per-grade-level breakdown','Final grade','Term 3 excluded until started']) assert.ok(renderer.includes(copy),copy);
 const empty='No school/students enrolled yet. Analytics will appear when student data is available.'; assert.ok(renderer.includes(empty)); assert.ok(!renderer.includes('sample') || renderer.includes('no invented')); 
 for(const snippet of ['hasSchools','hasStudents','emptyState','noDataReason','classAverage','schoolAverage','classRank','schoolRank','classPeers','schoolPeers','scoreSummary','letterDistribution','passRate','subjectBreakdown','classBreakdown','teacherBreakdown','gradeLevelBreakdown','schoolBreakdown','termTrends','studentProgress','topStudents','bottomStudents','attendanceBreakdown','atRisk','supportFlags','staffingRatio','gradeCount','classes']) assert.ok(renderer.includes(snippet)||main.includes(snippet),snippet);
 for(const snippet of ['teacher_id','student_id','subject_id','term','school_id','class_id','class_ids']) assert.ok(main.includes(snippet)&&renderer.includes(snippet),snippet);
 assert.ok(main.includes("readJson('organizations')") && main.includes("readJson('classes')") && main.includes("readJson('students')") && main.includes("readJson('grades')") && main.includes("readJson('attendance')") && main.includes("readJson('teachers')"));
 assert.ok(main.includes('studentInClass') && !main.includes('classIds.includes(g.teacher_id)')); assert.ok(main.includes('gradeSchool') && !main.includes("if (school_id && (g.teacher_id || '') !== school_id)")); 
 assert.ok(main.includes('PASMS-HANDOFF')); assert.ok(main.includes('from_app=PASMS')); assert.ok(main.includes('PEDALION-ATTENTION')); assert.ok(main.includes('Skorz') && main.includes('Pedalion')); assert.ok(!main.includes('grade.class_id'));
 assert.ok(agents.includes('PASMS-HANDOFF') && agents.includes('PEDALION-ATTENTION'));
 // `renderer` uses `escapeHtml`; no raw inserted school/student content.
 assert.ok(renderer.includes('escapeHtml(String(name).split') || renderer.includes('escapeHtml(String(name).split(\' \')[0])') || renderer.includes('escapeHtml(String(name).split'));
});
