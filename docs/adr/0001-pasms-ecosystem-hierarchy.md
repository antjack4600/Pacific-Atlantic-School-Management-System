---
status: accepted
---

# PASMS-first ecosystem hierarchy with standalone components

PASMS is the focus point + system of record + grading authority, ordered as **PASMS → Pedalion → Skorz → Class Glasses** (PASMS then Pedalion then Skorz then Class Glasses); Pedalion, Skorz, and Class Glasses are standalone components that can run without PASMS, while linked operation uses PASMS matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, matching `question_results`, matching `grades`, matching `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching output + scoring + `gradeFromPercent`. Chosen because apps + responsibilities must share one canonical order without removing standalone/local-first use or inventing matching values; alternatives were docs-only, restructure-all-apps, or replace matching + scoring, all rejected.

```text
PASMS-HANDOFF:
from_app: PASMS
to_app: All
status: done
what: ADR records canonical PASMS-first hierarchy + standalone components + matching + scoring authority + standalone preservation.
data_contract: ordered PASMS,Pedalion,Skorz,Class Glasses; PASMS matching + scoring + matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question + matching output; no invented.
notes: no runtime + cloud + matching output + matching + matching output + scan-ready + Final + secrets.
date: 2026-12-11
author: OpenCode
```
