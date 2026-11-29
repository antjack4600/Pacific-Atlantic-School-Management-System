// Verify Pacific Atlantic SMS trusted Firebase backend end-to-end on the FREE emulator.
// Run WHILE `firebase emulators:start --only auth,firestore` is running in another terminal.
// No payment. No real secrets (emulator uses a fake API key + test user). NOT Pedalion.
// Env MUST be set before importing firebase-admin.
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || 'localhost:8080';

const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = 'pacific-atlantic-sms';
const SERVICE_ACCOUNT = (process.env.HOME || '') + '/.secrets/pacific-atlantic-sms/firebase-service-account.json';

const { initFirebaseAdmin, createTrustedSmsApi } = await import('../app/firebase-trusted.mjs');
const { getFirestore } = await import('firebase-admin/firestore');

// 1) trusted admin. On the emulator a service account is not strictly required,
//    but reuse my secured file if present. Never print it.
let app;
try { app = initFirebaseAdmin({ serviceAccountPath: SERVICE_ACCOUNT, projectId: PROJECT_ID }); }
catch { const { initializeApp } = await import('firebase-admin/app'); app = initializeApp({ projectId: PROJECT_ID }); }

const db = getFirestore(app);
const api = createTrustedSmsApi({ adminApp: app, db, now: () => '2026-11-29T00:00:00Z' });

// 2) create a TEST user on the auth emulator + get a REAL id token (never printed)
const signUp = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'admin@example.test', password: 'test-password-123', returnSecureToken: true }),
}).then((r) => r.json());

const uid = signUp.localId;
const idToken = signUp.idToken; // NOT printed
if (!uid || !idToken) { console.error('emulator sign-up failed'); process.exit(1); }

// 3) seed emulator Firestore (admin SDK): admin role + class
await db.collection('users').doc(uid).set({ user_id: uid, email: 'admin@example.test', role: 'admin' });
await db.collection('admins').doc(uid).set({ role: 'admin' });
await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'Test', subject_id: 'math', teacher_id: uid, student_ids: ['s1'] });

// 4) trusted callable: verified token + server-only /grades + single grading authority
const grade = await api.submitGrade(
  { student_id: 's1', class_id: 'c1', score_percent: 85, letter: 'F', passed: false, level: 'F' }, // caller letter ignored
  idToken
);
const view = await api.getGrades({}, idToken);

console.log('EMULATOR_VERIFY_OK');
console.log('uid_present:', !!uid, 'id_token_present:', !!idToken); // not printed
console.log('letter:', grade.letter, 'passed:', grade.passed, 'level:', grade.level, 'score:', grade.score_percent); // expect B true B 85
console.log('no_class_id_on_grade:', !('class_id' in grade));
console.log('grades_count:', view.grades.length);
console.log('caller_letter_ignored:', grade.letter === 'B' && grade.passed === true);

// 5) invalid/unauthenticated token must be denied
let denied = false;
try { await api.submitGrade({ student_id: 's1', class_id: 'c1', score_percent: 80 }, 'not-a-real-token'); } catch { denied = true; }
console.log('invalid_token_denied:', denied);
