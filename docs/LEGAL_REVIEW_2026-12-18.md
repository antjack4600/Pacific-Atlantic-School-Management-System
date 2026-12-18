# PASMS Legal Review (2026-12-18)

> **Not legal advice.** I am an AI assistant, not a lawyer. This is a careful
> document-and-behaviour review to prepare the project for counsel, not a legal opinion.
> A licensed attorney must review before real schools use the product.

Reviewed documents: `website/privacy.html`, `website/terms.html`,
`docs/LEGAL_AND_FERPA_DISCLAIMER_DRAFT.md`.
Reviewed behaviour: enrollment (email + Firebase verification), cookie consent
(`website/cookie-consent.js`), account-deletion request (`/v1/account/deletion-request`),
data storage (local-first + optional Firebase trusted backend).

## Compliance matrix

| Area | Status | Notes |
|---|---|---|
| COPPA (US children) | 🟡 Covered in policy, consent model needs counsel | Policy says schools obtain parental consent and PASMS does not collect from under-13s directly. Needs: designated operator contact, definition of "verifiable parental consent" process used by schools, and an age gate decision for public signup. |
| FERPA (US education records) | 🟡 Improved today | Added the "school official" framing (34 CFR § 99.31(a)(1)). Needs a written school-official/DPA agreement per school. |
| GDPR (EEA/UK/Swiss) | 🟡 Policy covers bases/rights/transfers | Needs: a real DPA, subprocessor list, breach-notification procedure, retention schedule, EU/UK representative decision. |
| CCPA/CPRA (California) | 🟡 Policy covers rights | Needs: "Do Not Sell/Share" posture (currently no sale), request-verification process, service-provider contract terms. |
| Cookie consent | 🟢 Implemented | Banner with accept/reject/customise, stored locally; no non-essential scripts load before consent. |
| Account deletion | 🟢 Request flow | Settings button + server endpoint; operator completes deletion. Retention policy still needed. |
| Terms of service | 🟡 Draft complete | Governing-law section is a placeholder (Delaware default) that counsel must set. |
| Data breach response | 🔴 Missing | No incident-response procedure or notification commitments documented. |
| Child data direct accounts | 🔴 Open | If students can hold accounts, consent/notice mechanics need counsel input. |

## What the documents already get right

- Clear controller/processor split (schools control student records; PASMS is a service provider).
- Explicit no-sale, no-behavioural-advertising, no-payment-processing statements that match the code.
- COPPA/FERPA-aware children's section, retention/deletion, security, transfers, changes.
- Terms: eligibility, acceptable use, school data responsibilities, IP, disclaimers, liability, indemnity, termination, governing law (placeholder), contact.

## Must-do before a real school goes live

1. **Contact addresses must exist**: `privacy@`, `legal@`, `support@pacificatlanticsms.com` are drafts -
   confirm the domain and mailboxes (or replace them).
2. **School agreement / DPA**: each school should sign a data-processing or school-official
   agreement (none exists in the repo).
3. **Subprocessor list**: Firebase/Google Cloud (and any email provider) must be listed.
4. **Breach notification**: add a section to the privacy policy and an internal procedure.
5. **Retention schedule**: concrete periods per data type (currently "as needed").
6. **Governing law**: counsel picks the venue/arbitration terms.
7. **Signup age gate**: decide what `signup.html` is for and whether minors can sign up directly.

## Questions for counsel

1. Is the school-consent model sufficient for COPPA in our target markets, or do we need direct parental notice?
2. Does the current student-account model make PASMS an "operator" for student accounts, or only for school-entered records?
3. Which entity owns the product, and where should it be incorporated?
4. Do we need an EU/UK representative under GDPR Article 27?
5. Is a Delaware governing-law default appropriate, or should it follow the school's jurisdiction?
6. What retention periods are required for grade/attendance/finance records in Myanmar and the US?

## Risk rating

Overall: **medium** for a school product at this stage - the policies are a solid baseline,
but DPA, breach response, retention and contact details are prerequisites before production use.
