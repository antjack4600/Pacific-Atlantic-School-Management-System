# Security Policy

## Supported versions
The `main` branch receives security fixes.

## Reporting a vulnerability
Email `security@pacificatlanticsms.com` with a description, impact, and reproduction steps. Do not open public issues for sensitive vulnerabilities.

## Security controls (baseline)
- Authentication/authorization enforced server-side (role checks, suspended-account denial).
- Account export/delete endpoints require authentication, explicit confirmation for delete, and are audit-logged.
- Rate limiting supported on API handlers; enable in production (`rateLimit` config).
- HTTPS required for mobile enrollment (localhost dev exception). Android cleartext/backup disabled.
- No secrets committed; service credentials must be stored outside repo.
- Supply-chain workflow runs tests, security smoke, dependency audit report, checksums, and build provenance attestation.

## Known dependency risk
`npm audit --omit=dev` reports moderate transitive vulnerabilities in the `exceljs` chain (glob/uuid/archiver). Auto-fix is breaking; upgrade/replace is tracked in `docs/SECURITY_DESIGN_REVIEW_GAP_REPORT_2026-12-19.md`.
