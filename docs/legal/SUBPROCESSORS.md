# PASMS Subprocessors (draft)

> Not legal advice. Keep this list current before launch; schools must be able to see it.
> Version 0.1 · 2026-12-20

A subprocessor is a third party that processes school data on PASMS's behalf.

| Subprocessor | Service | Data | Location / transfer mechanism |
|---|---|---|---|
| Google LLC (Firebase / Google Cloud) | Authentication, Firestore database, optionally Hosting/Storage | Account identities, school records stored in the trusted backend | Google Cloud region configured for the project (currently `asia-southeast1`, Singapore); SCCs / Google's data processing terms for transfers |
| [EMAIL PROVIDER] | Sending account and email-confirmation messages | School contact email, message content | [TO FILL IN when an email sender is configured] |
| [PAYMENT PROVIDER] | Only if real payments are later enabled | Payment data (not stored by PASMS) | [none today - PASMS does not process payments] |

Notes:
- The local-first desktop and mobile apps store data on the school's own device; the device
  owner is the school.
- No advertising, analytics, or data-broker subprocessors are used. The website loads no
  third-party scripts.
- Changes: PASMS will update this list and notify schools before adding a subprocessor that
  handles student data.
