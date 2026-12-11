# PASMS Ecosystem

PASMS is the focus point, system of record, and grading authority; Pedalion, Skorz, and Class Glasses are standalone components that can also run without PASMS. Shared identity + matching contracts connect linked operation.

## Language

**Ecosystem hierarchy**:
The ordered relationship `PASMS → Pedalion → Skorz → Class Glasses`, read as PASMS then Pedalion then Skorz then Class Glasses.
_Avoid_: Equal peers, Class Glasses first, Pedalion replacement, Skorz grading authority.

**PASMS**:
Pacific Atlantic School Management System; first ecosystem app, focus point, matching `worksheets`, matching `answer_key`, matching `answer_sheet`, `question_results`, `grades`, `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, `worksheet_id`, `gradeFromPercent`, scoring + matching output + matching verification.
_Avoid_: Optional add-on, ClassGlasses replacement, Pedalion renderer database.

**Pedalion**:
Kindergarten through Grade 12 curriculum + assignment + quiz + test generator; printed + rendered + teacher key + blank answer sheet + QR + per-page + per-question + `multiple_choice` output + matching source artifacts.
_Avoid_: PASMS matching source-of-truth, scoring authority.

**Skorz**:
Printed assignment scanning + grading + review + per-page + per-question matching output + score transport; standalone or PASMS-linked.
_Avoid_: Grading authority, matching `worksheets` source-of-truth.

**Class Glasses**:
Analytics + dashboard + aggregate matching output + Class Glasses records; standalone or PASMS-linked read + aggregation component.
_Avoid_: Grading authority, matching `worksheets` source-of-truth.

**Standalone component**:
An app usable without PASMS while preserving PASMS-compatible contracts when linked; PASMS is optional for standalone use but first when integrated.
_Avoid_: Requiring PASMS always, removing local-first.
