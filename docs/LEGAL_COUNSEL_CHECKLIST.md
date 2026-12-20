# PASMS Legal Counsel Checklist (US/EU)

Baseline legal pages exist on the website (`privacy.html`, `terms.html`, `cookie-policy.html`). Have qualified counsel review/customize before production reliance.

## Provide counsel
- Legal entity name/address/contact, DPO/contact email.
- Data flow map (website, desktop, mobile, API, Firebase/Firestore/Auth/Storage, email providers).
- Roles: controller vs processor per deployment (school-managed vs PASMS-managed).
- Data categories (student/child data, staff, parents, grades, attendance, finance).
- Retention periods and deletion/export workflow.
- Subprocessors list and locations.
- Security controls (TLS, RBAC, audit logs, backups, incident response).

## Required decisions/docs
- Privacy Policy (final): GDPR/UK GDPR/CPRA/US state disclosures, lawful bases, rights handling, contact/DPO.
- Terms of Service (final): governing law/venue, liability, SLA/support, termination.
- Cookie Policy/banner: only necessary cookies by default; consent before non-essential.
- DPA (EU/UK/Swiss): Art. 28 terms, SCCs/transfer mechanism if needed.
- FERPA (US schools): school official/contractor terms, no unauthorized disclosure/re-marketing.
- COPPA (US children under 13): school authorization/parental consent flow, direct-notice responsibilities, data minimization.
- Data retention/deletion schedule and breach-notification procedure.
- Accessibility statement (WCAG 2.2 / EAA as applicable).

## Product checks after counsel approval
- Update published legal pages and effective dates.
- Ensure consent banner behavior matches policy (no non-essential scripts before consent).
- Verify account export/delete workflow and response SLAs.
- Keep records of DPAs/consents/requests.
