// SMS teacher grade entry UI hooks (Task 3).
// Thin client-side layer over window.PedalionSmsApi (a trusted `createSmsApi`
// result OR, in production, a Firebase callable wrapper that injects verified
// `context.auth` server-side). Guards `window` (no SSR assumption).
// Exposes window.PedalionSmsGrades = { submitGrade, getGrades }.
//
// SECURITY: this hook does NOT accept or forward client-supplied `auth`.
// Identity/role are established by the trusted server, never by the browser.
(function () {
  'use strict';

  function smsApi() {
    return (typeof window !== 'undefined' && window.PedalionSmsApi) || null;
  }

  async function submitGrade(input) {
    var api = smsApi();
    if (!api || typeof api.submitGrade !== 'function') throw new Error('PedalionSmsApi.submitGrade is not available');
    return api.submitGrade(input || {});
  }

  async function getGrades(filters) {
    var api = smsApi();
    if (!api || typeof api.getGrades !== 'function') throw new Error('PedalionSmsApi.getGrades is not available');
    return api.getGrades(filters || {});
  }

  if (typeof window !== 'undefined') {
    window.PedalionSmsGrades = { submitGrade: submitGrade, getGrades: getGrades };
  }
})();
