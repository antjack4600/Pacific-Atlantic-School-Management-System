// SMS teacher grade entry UI hooks (Task 3).
// PASMS-HANDOFF: browser hook for PASMS grade submit/get. Pedalion/other apps must treat PASMS as system of record; no client auth forwarding.
// Thin client-side layer over window.PasmsApi (a trusted `createSmsApi`
// result OR, in production, a Firebase callable wrapper that injects verified
// `context.auth` server-side). Guards `window` (no SSR assumption).
// Exposes window.PasmsGrades = { submitGrade, getGrades }.
//
// SECURITY: this hook does NOT accept or forward client-supplied `auth`.
// Identity/role are established by the trusted server, never by the browser.
(function () {
 'use strict';

 function smsApi() {
 return (typeof window !== 'undefined' && window.PasmsApi) || null;
 }

 async function submitGrade(input) {
 var api = smsApi();
 if (!api || typeof api.submitGrade !== 'function') throw new Error('PasmsApi.submitGrade is not available');
 return api.submitGrade(input || {});
 }

 async function getGrades(filters) {
 var api = smsApi();
 if (!api || typeof api.getGrades !== 'function') throw new Error('PasmsApi.getGrades is not available');
 return api.getGrades(filters || {});
 }

 if (typeof window !== 'undefined') {
 window.PasmsGrades = { submitGrade: submitGrade, getGrades: getGrades };
 }
})();
