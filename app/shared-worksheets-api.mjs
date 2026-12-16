// Versioned trusted API for shared PASMS + Pedalion + Skorz + Class Glasses worksheets.
// ECOSYSTEM HIERARCHY: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.
// Framework-agnostic HTTP-shaped requests; verified Firebase ID token; no token logging; no renderer key + no secrets.
//
// CHANGE-NOTE 2026-12-11
// CHANGED: `/v1/worksheets` + `/v1/quizzes` + get + list + versioned patch + printed + publish + key/sheet + per-question + sync; canonical PASMS-first hierarchy documented; matching + scoring unchanged.
// CURRENT-GOAL: Scalable trusted shared `pacific-atlantic-sms` worksheet + printed QR + key + sheet + per-question + result API; PASMS matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`.
// OTHER-APPS: Pedalion register printed + online; Skorz answer key + confirmed scan; Class Glasses safe aggregate; PASMS grades + analytics.
// PEDALION-ATTENTION: register numeric `worksheet_id`, printed + scan QR + `answer_key`, `answer_sheet`, `question_ids`, points; sync_pending; no secrets.
// VERIFY: node --test tests/shared-worksheets-api.test.mjs tests/shared-worksheets-trusted.test.mjs; full test + emulator if available.
//
// PASMS-HANDOFF:
// from_app: Pedalion
// to_app: All
// status: in-progress
// what: Versioned trusted API + Firestore shared worksheet + key/sheet + QR + per-question + event sync.
// data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
// notes: no `class_id` on `/grades`; `gradeFromPercent`; no caller `letter/passed/level`; no overwriting + no duplicate + no secrets; `sync_pending`.
// date: 2026-12-08
// author: OpenCode

import {
  getSharedWorksheet, getWorksheetAnswerKey, listSharedWorksheets, markSharedWorksheetPrinted, processSharedWorksheetOutbox, publishSharedWorksheetEvent,
  recordSharedQuestionResults, registerPedalionSharedQuiz, registerPedalionSharedWorksheet, safeRenderWorksheet, scrubSharedWorksheetSecrets,
  updateSharedWorksheet,
} from './shared-worksheets-trusted.mjs';
import { listQuestionResults } from '../sms/worksheet-store.mjs';
import { resolveTrustedActor } from './firebase-trusted.mjs';

const VERSION_PREFIX = '/v1';
const METHODS = new Set(['GET', 'POST', 'PATCH']);

function text(value, fallback = '') { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function response(status, body) { return { status, body: scrubSharedWorksheetSecrets(body) }; } // secrets + `__proto__` stripped; answer key only caller-provided `getWorksheetAnswerKey` output can contain key.
function responseKey(status, body) { return { status, body }; } // separate trusted `getWorksheetAnswerKey`; key + printed blank answer sheet, no secrets; no renderer role.
function errorCode(error) { return text(error?.code, text(error?.message?.split(':')[0], 'internal')); }

function classifyError(e) {
  const message = String(e?.message || e || 'internal');
  const code = message.startsWith('unauthenticated') || /unauthenticated|invalid token|expired token/i.test(message) ? 'unauthenticated'
    : message.startsWith('permission-denied') || /permission-denied/i.test(message) ? 'permission-denied'
      : message.startsWith('invalid-argument') || /invalid-argument|secret field rejected/i.test(message) ? 'invalid-argument'
        : message.startsWith('not-found') || /not-found/i.test(message) ? 'not-found'
          : message.startsWith('conflict') || /already exists|conflict/i.test(message) ? 'conflict'
            : message.startsWith('duplicate') ? 'duplicate' : 'internal';
  const httpStatus = code === 'unauthenticated' ? 401 : code === 'permission-denied' ? 403 : code === 'not-found' ? 404 : code === 'invalid-argument' ? 400 : code === 'conflict' || code === 'duplicate' || code === 'already-exists' ? 409 : 500;
  return { httpStatus, error_code: code, message: safeErrorMessage(message) };
}

function safeErrorMessage(message) {
  if (/answer[_ ]key|answer[_ ]sheet|private key|secret|token|password|credential|api key/i.test(message)) return 'request failed; no key output; inspect trusted diagnostics';
  return String(message).slice(0, 240).replace(/answer[^;,\n]*/ig, 'answer [redacted]');
}

function idTokenFrom(request = {}) {
  const headers = request.headers || {};
  const auth = headers.authorization ?? headers.Authorization ?? request.authorization ?? '';
  if (typeof auth !== 'string' || !auth) throw new Error('unauthenticated: Authorization Bearer verified Firebase ID token required');
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) throw new Error('unauthenticated: Authorization Bearer verified Firebase ID token required');
  return match[1].trim(); // never printed + never logged + not forwarded in event/logs.
}

function routeInfo(request = {}) {
  const raw = text(request.path ?? request.url ?? request.route ?? '', '');
  const queryIndex = raw.indexOf('?');
  const withoutQuery = queryIndex >= 0 ? raw.slice(0, queryIndex) : raw;
  const full = withoutQuery.startsWith('http://') || withoutQuery.startsWith('https://') ? new URL(withoutQuery).pathname : withoutQuery;
  const path = full.endsWith('/') && full.length > 1 ? full.slice(0, -1) : full;
  const method = text(request.method, 'GET').toUpperCase();
  return { method, path };
}

function matchWorksheetRoute(path, suffix = '') {
  const prefix = `${VERSION_PREFIX}/worksheets`;
  if (suffix === '' || suffix === undefined) {
    if (path === prefix) return { worksheet_id: null, action: '' };
    const m = path.match(/^\/v1\/worksheets\/(\d{6})$/);
    return m ? { worksheet_id: m[1], action: '' } : null;
  }
  const escaped = suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = path.match(new RegExp(`^/v1/worksheets/(\\d{6})/${escaped}$`));
  return m ? { worksheet_id: m[1], action: suffix } : null;
}

function bodyOf(request = {}) { return request.body && typeof request.body === 'object' ? request.body : {}; }

function listQuery(request = {}) {
  const q = { ...(request.query || {}), ...(request.params || {}) };
  const raw = text(request.url || request.path || '', '');
  if (raw.includes('?')) { const params = new URLSearchParams(raw.slice(raw.indexOf('?') + 1)); for (const [k, v] of params) q[k] = v; }
  return q;
}

/** Framework-agnostic trusted API handler. Request `{method,path,headers,body,query}`; response `{status,body}`. */
export async function handleSharedWorksheetsRequest(db, adminApp, request = {}, opts = {}) {
  try {
    if (!db || !db.collection) throw new Error('invalid-argument: db required');
    const { method, path } = routeInfo(request);
    if (!METHODS.has(method)) return response(405, { error_code: 'method-not-allowed' });
    const idToken = idTokenFrom(request);
    const body = bodyOf(request);

    if (method === 'POST' && path === `${VERSION_PREFIX}/worksheets`) {
      const result = await registerPedalionSharedWorksheet(db, adminApp, idToken, { ...body, kind: body.kind || 'worksheet' });
      return response(result.status === 'created' ? 201 : result.status === 'conflict' ? 409 : 200, result);
    }
    if (method === 'POST' && path === `${VERSION_PREFIX}/quizzes`) {
      const result = await registerPedalionSharedQuiz(db, adminApp, idToken, body);
      return response(result.status === 'created' ? 201 : result.status === 'conflict' ? 409 : 200, result);
    }
    if (method === 'GET' && path === `${VERSION_PREFIX}/worksheets`) return response(200, await listSharedWorksheets(db, adminApp, idToken, listQuery(request)));
    if (method === 'GET' && path === `${VERSION_PREFIX}/sync/status`) return response(200, { sync_pending: null, sync_status: 'unknown', note: 'call POST /v1/sync to process; no invented synced' });
    if (method === 'POST' && path === `${VERSION_PREFIX}/sync`) {
      const syncActor = await resolveTrustedActor(adminApp, idToken, db); // verified token required
      if (!['admin', 'teacher'].includes(syncActor.role)) return response(403, { error_code: 'permission-denied' });
      return response(200, await processSharedWorksheetOutbox(db, { handler: opts.syncHandler, limit: opts.limit || 50 })); // server limit; caller cannot widen
    }
    if (method === 'POST' && path === `${VERSION_PREFIX}/worksheets/events`) { // not canonical route; retained only explicit server event trigger under versioned prefix.
      const actor = await resolveTrustedActor(adminApp, idToken, db);
      if (!['admin', 'teacher'].includes(actor.role)) return response(403, { error_code: 'permission-denied' });
      const result = await publishSharedWorksheetEvent(db, body); return response(result.status === 'created' ? 201 : 200, result);
    }

    const printed = matchWorksheetRoute(path, 'printed');
    if (method === 'POST' && printed) {
      const result = await markSharedWorksheetPrinted(db, adminApp, idToken, printed.worksheet_id, body); // strict verified printed + rendered + key + sheet + QR + per-page + matching; no invented.
      return response(result.status === 'needs_review' ? 409 : 200, result);
    }

    const publish = matchWorksheetRoute(path, 'publish');
    if (method === 'POST' && publish) {
      const actor = await resolveTrustedActor(adminApp, idToken, db);
      if (!['admin', 'teacher'].includes(actor.role)) return response(403, { error_code: 'permission-denied' });
      const result = await publishSharedWorksheetEvent(db, { event_id: `event-${publish.worksheet_id}-published`, event_type: 'worksheet.published', worksheet_id: publish.worksheet_id, source_app: 'pedalion', sync_pending: true, sync_status: 'pending' });
      return response(200, result);
    }

    const key = matchWorksheetRoute(path, 'answer-key');
    if (method === 'GET' && key) return responseKey(200, await getWorksheetAnswerKey(db, adminApp, idToken, { worksheet_id: key.worksheet_id }));

    const questionResults = matchWorksheetRoute(path, 'question-results');
    if (questionResults && method === 'POST') {
      const result = await recordSharedQuestionResults(db, adminApp, idToken, { ...body, worksheet_id: questionResults.worksheet_id });
      return response(201, result);
    }
    if (questionResults && method === 'GET') {
      // `recordSharedQuestionResults` verifies teacher/admin + school + teacher; reads here use `getSharedWorksheet` scope then server read.
      await getSharedWorksheet(db, adminApp, idToken, { worksheet_id: questionResults.worksheet_id });
      return response(200, { question_results: await listQuestionResults(db, { worksheet_id: questionResults.worksheet_id }) }); // teacher/admin scope checked.
    }

    const patch = matchWorksheetRoute(path);
    if (patch?.worksheet_id && method === 'PATCH') {
      const version = body.version ?? request.version;
      const patchBody = { ...body }; delete patchBody.version;
      const result = await updateSharedWorksheet(db, adminApp, idToken, patch.worksheet_id, { version, patch: body.patch ?? patchBody.changes ?? patchBody });
      return response(result.status === 'conflict' ? 409 : 200, result);
    }
    const one = matchWorksheetRoute(path);
    if (method === 'GET' && one?.worksheet_id) return response(200, await getSharedWorksheet(db, adminApp, idToken, { worksheet_id: one.worksheet_id }));

    return response(404, { error_code: 'not-found', message: 'route not found' });
  } catch (e) {
    const err = classifyError(e);
    return response(err.httpStatus, { error_code: err.error_code, message: err.message, ...(errorCode(e) !== err.error_code ? { cause_code: errorCode(e) } : {}) });
  }
}

/** Central response scrub would strip `answer_key`; key endpoint returns key separately and is already server-only. */
export function renderSharedWorksheetResponse(worksheet) { return safeRenderWorksheet(worksheet); }
export { safeRenderWorksheet };
