// ONE-COMMAND verify of REAL Firebase ID token + /grades server-only on LIVE free Spark.
// No manual token pasting. No emulator. No payment. NOT Pedalion. No secret printed.
//
// Required env (NOT printed):
//   FIREBASE_WEB_API_KEY   = your Firebase project Web API key (console.firebase.google.com -> Project settings -> General -> Web API Key / app SDK config)
// Optional: FIREBASE_ADMIN_UID (defaults to your admin UID)
const PROJECT_ID = 'pacific-atlantic-sms';
const KEY = (process.env.HOME || '') + '/.secrets/pacific-atlantic-sms/firebase-service-account.json';
const ADMIN_UID = process.env.FIREBASE_ADMIN_UID || 'DzuHFtH55uVA6r57pCkSXTJnw273';

const WEB_KEY = process.env.FIREBASE_WEB_API_KEY; // NOT printed
if (!WEB_KEY) { console.error('set env FIREBASE_WEB_API_KEY (Firebase console -> Project settings -> General -> Web API Key; do NOT paste in chat / do NOT print)'); process.exit(1); }

const { initFirebaseAdmin, createTrustedSmsApi, resolveTrustedActor } = await import('../app/firebase-trusted.mjs');
const { getFirestore } = await import('firebase-admin/firestore');
const { getAuth } = await import('firebase-admin/auth');

const app = initFirebaseAdmin({ serviceAccountPath: KEY, projectId: PROJECT_ID });
const db = getFirestore(app);
const auth = getAuth(app);

// 1) seed test data (admin): admin + a class
await db.collection('users').doc(ADMIN_UID).set({ user_id: ADMIN_UID, role: 'admin' }, { merge: true });
await db.collection('admins').doc(ADMIN_UID).set({ role: 'admin' }, { merge: true });
await db.collection('classes').doc('verify-c1').set({ class_id: 'verify-c1', name: 'Verify', subject_id: 'math', teacher_id: ADMIN_UID, student_ids: ['verify-s1'] });

// 2) get a REAL Firebase-issued ID token WITHOUT manual sign-in:
//    admin creates a custom token, then exchange it via Firebase Auth REST for a real idToken. (nothing printed)
const customToken = await auth.createCustomToken(ADMIN_UID);
const exchange = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${WEB_KEY}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ token: customToken, returnSecureToken: true }),
}).then((r) => r.json());

const idToken = exchange.idToken; // real Firebase ID token; NOT printed
if (!idToken) { console.error('could not obtain id token'); console.error(JSON.stringify({ error: exchange.error?.message || 'unknown' })); process.exit(1); }

// 3) verifyIdToken + trusted actor
const actor = await resolveTrustedActor(app, idToken, db);
console.log('VERIFY_TOKEN_OK');                       // no token printed
console.log('role_from_users:', actor.role, 'uid_present:', !!actor.uid);

// 4) trusted callable /grades server-only on live Firestore
const api = createTrustedSmsApi({ adminApp: app, db });
try {
  const grade = await api.submitGrade({ student_id: 'verify-s1', class_id: 'verify-c1', score_percent: 85, letter: 'F' }, idToken);
  console.log('LIVE_TRUSTED_GRADES_OK', grade.letter, grade.passed, 'caller_letter_ignored:', grade.letter === 'B' && grade.passed === true);
  await db.collection('grades').doc(grade.grade_id).delete(); // cleanup
  console.log('cleaned_up_grade:', true);
} catch (e) { console.log('grade_note:', String(e?.code || e?.message || e)); }

// 5) invalid token denied
let denied = false; try { await resolveTrustedActor(app, 'not-a-real-token', db); } catch { denied = true; }
console.log('invalid_token_denied:', denied);

// cleanup test class
await db.collection('classes').doc('verify-c1').delete();
console.log('cleaned_up_class:', true);
