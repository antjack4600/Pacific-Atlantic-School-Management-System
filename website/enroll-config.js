// Enrollment endpoint configuration.
// Leave empty to only prepare/download the enrollment request.
// Set it to your trusted backend URL to submit directly, e.g.:
//   window.PASMS_ENROLL_ENDPOINT = 'http://127.0.0.1:8787/v1/schools/enroll';
window.PASMS_ENROLL_ENDPOINT = window.PASMS_ENROLL_ENDPOINT || '';
// Base URL of the PASMS API server (summary + credentials). Same server as enrollment by default.
window.PASMS_API_BASE = window.PASMS_API_BASE || '';
