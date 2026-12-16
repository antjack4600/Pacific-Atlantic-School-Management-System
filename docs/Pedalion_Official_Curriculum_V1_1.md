# Pedalion Official Curriculum

## Version 1.1 — Revised Draft

**Framework for Pedalion worksheets and assignments across the shared ecosystem**

---

| Field | Value |
|---|---|
| Document title | Pedalion Official Curriculum |
| Version | 1.1 — Revised Draft |
| Supersedes | Version 1.0 (12-page PDF, `Pedalion_Official_Curriculum_V1.pdf`) |
| Status | **Revised draft — not final, not legally cleared, not academically verified** |
| Effective date | Not set — pending approval (see §12) |
| Owner | Pedalion curriculum owner (to be named) |
| Reviewers | Qualified legal counsel; school/jurisdiction review; subject-matter review; accessibility review (all pending) |
| Ecosystem hierarchy | PASMS → Pedalion → Skorz → Class Glasses |
| Ecosystem flow | PASMS matching + gradebook `worksheets` / score sync; Pedalion printed + rendered + key + sheet + QR + per-question output; Skorz matching + scan + score; Class Glasses aggregate |
| Registry of record | PASMS matching `worksheets`; Pedalion `pedalion_worksheet_registry.json` (983 source worksheet records) |
| Scope of this document | Curriculum design, assessment design, registry fields, ecosystem mapping, governance |
| Out of scope | Claiming legal compliance, claiming verified printed/scan-ready artifacts, cloud writes, live end-to-end proof |

---

### How to read this revision

Version 1.1 is a **rewrite of Version 1.0**, not a polish pass. It keeps the parts of V1.0 that were sound and corrects the parts that were contradicted by verified artifacts. It adds the academic, assessment, inclusion, accessibility, safeguarding, provenance, and legal sections that V1.0 lacked.

Three labels are used throughout:

- **VERIFIED** — confirmed against a local artifact inspected for this revision.
- **REQUIREMENT** — a rule this curriculum adopts going forward; it is not a claim that the rule is already met.
- **BLOCKED / TO VERIFY** — a claim that cannot be made until matching real artifacts, permissions, or approvals exist.

Nothing in this document invents a `worksheet_id`, `student_id`, grade, QR, key, sheet, rendered page, printed copy, per-question result, version, `key_version`, matching worksheet set, credential, or secret. Where V1.0 asserted such things without evidence, V1.1 restates them as requirements and marks their current status as blocked.

---

### Summary of corrections from Version 1.0

| # | V1.0 statement | V1.1 correction |
|---|---|---|
| 1 | `Total worksheets: 983`, then `982` in §2 and §3, then `983` in §9 | Use **983** consistently (verified registry count). |
| 2 | Grade levels `K, Grade 4-12` | Registry grades are **Kindergarten, Grade 4, Grade 5, Grade 6, Grade 9, Grade 10, Grade 11, Grade 12**. Grades 1-3 and 7-8 appear only in a separate `All_Assignments` tree and must not be conflated with the 983-record registry. See §2. |
| 3 | Missing §2.3; §8 jumps from 8.5 to 8.9 | Section numbering repaired; no silent gaps. |
| 4 | §5.3 sample worksheets (`100002` "Count to 10", `100003` "Count and Compare", etc.) | Replaced with verified titles: `100001` Count to 5, `100002` Letters A to D, `100003` Big and Small, `100004` Count 6 to 10, `100005` Letters E to H. See §5.4. |
| 5 | §4.5 `100001` Bloom `Q1-Q3 Remembering … Q9-Q10 Analyzing` | Verified `100001` has `question_count=10`, `points_per_question=1`, `total_points=10`, `bloom_level=[Remembering, Understanding]`. No per-question Bloom mapping was verified. |
| 6 | `assessment_type` variously `formative`, `summative`, `both`, `worksheet` | Verified registry value is `assessment_type=summative`, `type=worksheet`, `status=active`. Formative checks are a separate field (`formative_checks`). |
| 7 | "No `easy` or `hard` anywhere" vs registry `difficulty` = `Easy`, `Challenging`, `Extension`, `Normal`, `(missing)` | Rule is clarified: learner-facing material and new curriculum language carry no `easy`/`hard` labels; the legacy `difficulty` field is retained but is not the authoritative difficulty field (`difficulty_level=normal` is). See §3. |
| 8 | `rendered`, `printed`, `scannable`, `format`, `version`, `key_version`, matching `worksheets`, key + sheet + QR + rendered + printed + per-page + per-question matching | None of these were verified in the registry. Restated as a **printed/rendered matching contract** (§6.6) and marked blocked. |
| 9 | `answer_key or via filename` | Verified `answer_key` is nonempty in all 983 records; `answer_sheet` is nonempty in 640; `printed_qr_payload`/`qr_payload` present in 983. Their content correctness and cross-artifact matching remain unverified. |
| 10 | `Pedillon`, `Pedalon`, spelling drift; `Currculum2`, `ElemPDF.docx`, `Book 1-7` unlinked | Canonical names used; source identification + rights evidence in Appendix B and the separate source-and-rights manifest; Book 1 attribution corrected; Book 4 status changed to "not identified." |
| 11 | `Prepared for public viewing`, `Pedalion Open Curriculum Initiative`, `License: Based on …` | Not a licence grant in V1.0. **Decision recorded (2026-12-10): Option B — reserved rights.** Open/public-viewing wording corrected; explicit restrictions added; `terms.html` remains the operative grant; counsel review still required (§11). |
| 12 | PASMS field mapping asserted from the curriculum side | Replaced with the verified PASMS contract (§10): `gradeFromPercent` is the only grading authority; `F<70`, `C 70-79`, `B 80-89`, `A 90-100`, one decimal place; no caller `letter`, `passed`, or `level`; no `class_id` on `/grades`. |
| 13 | Term 1/2 only stated | Retained: Term 1 and Term 2; **Term 3 excluded** until started; accumulative report cards are a separate concern. |

---

### Contents

1. Curriculum philosophy and framework
2. Grade-level scope and progression
3. Difficulty and colour coding
4. Bloom's taxonomy mapping
5. Unit structure and design
6. Assessment design, rubrics, and the printed/rendered matching contract
7. Cultural connections, inclusion, accessibility, and safeguarding
8. Vocabulary requirements
9. Registry fields (21)
10. Ecosystem flow and PASMS mapping
11. Governance, quality, provenance, and legal review
12. Implementation checklist
- Appendix A — Verified artifact facts
- Appendix B — Source manifest and clearance status
- Appendix C — Corrections log
- Appendix D — Terminology and canonical names

---

## 1. Curriculum philosophy and framework

### 1.1 Core principle: backwards design

Curriculum is designed from the end goal backwards. Define what learners should be able to do at the highest level, then scaffold the same ideas downward into earlier grades. V1.0 attributed this to a "U.S. DOE Toolkit." The local source is actually the *Curriculum Development Tool Kit* (Office of Indian Education / Native American Language Resource Center Summer Series; funded by the U.S. Department of Education in 2023 under contract GS00F115CA). The principle is kept; the corrected attribution is recorded in Appendix B and in the companion source-and-rights manifest. Correction of the name is **not** source clearance.

1. Define end goals first (highest grade/level).
2. Diagnose needs — understand student starting points.
3. Select and organise content — concrete to abstract, simple to complex, known to unknown.
4. Select learning experiences — hands-on, technology-enhanced, differentiated.
5. Determine evaluation — formative and summative, multiple modes.
6. Check balance and sequence — no useless repetition.
7. Continuous improvement — ongoing reflection and adjustment.

### 1.2 Three-legged stool

The design rests on three legs, each required, none optional:

- **Backwards design** — end goals determine content and assessment.
- **Spiral organisation** — ideas recur at increasing depth rather than being repeated unchanged.
- **Cultural responsiveness** — content connects to learners' communities and validates diverse ways of showing learning.

A worksheet that satisfies only one or two legs is incomplete and is marked `needs_review`.

### 1.3 Design cycle applied per unit (Taba-derived)

1. Diagnose needs — pre-assessment.
2. Formulate specific objectives — enduring understandings and essential questions.
3. Select content — which worksheets and materials.
4. Organise content — concrete→abstract, simple→complex, known→unknown, immediate→remote.
5. Select learning experiences — hands-on, inquiry, technology, differentiation.
6. Organise learning experiences — sequence, pacing, grouping.
7. Determine evaluation tools — formative and summative, diversified modes.
8. Check balance and sequence — vertical continuity and horizontal coherence.

### 1.4 Administrative grounding

Goal selection is influenced by external forces (legal requirements, research, professional bodies, jurisdiction guidance) and by the bases of curriculum (society, learners, knowledge). Curriculum planning is only worthwhile if it changes what students actually do. **REQUIREMENT:** every unit states whose needs it serves and what observable learner behaviour it changes.

---

## 2. Grade-level scope and progression

### 2.1 Verified scope

The registry `pedalion_worksheet_registry.json` contains **983** worksheet records. Verified grade distribution:

| Grade | Records |
|---|---|
| Kindergarten | 60 |
| Grade 4 | 200 |
| Grade 5 | 320 |
| Grade 6 | 320 |
| Grade 9 | 2 |
| Grade 10 | 76 |
| Grade 11 | 3 |
| Grade 12 | 2 |
| **Total** | **983** |

**REQUIREMENT:** this document describes only these eight grade levels for the 983-record registry. A separate `All_Assignments` tree contains other material (including 1,311 PDFs + HTML scaffolds) and is **not** part of this registry count or its claims. Do not merge the two. Registry `Kindergarten` IDs `100001`–`100048` are inside the 983, not a separate verified printed-PDF set; no PDFs named `100001*.pdf` were found.

**BLOCKED / TO VERIFY:** Grades 1-3 and 7-8 are not represented in the 983-record registry. Any claim to a K-12 spanning curriculum must first either add verified records for those grades or explicitly scope the curriculum to the grades above.

### 2.2 Spiral progression example: counting and number sense

This is a design illustration, **not** a claim that worksheets exist for every listed grade.

- **Grade 12:** numbers as mathematical objects; functions model real-world phenomena.
- **Grade 10:** functions describe relationships; rates of change connect quantities.
- **Grade 6:** operations on numbers have predictable properties; fractions extend whole-number concepts.
- **Grade 5:** place value extends to decimals; multiplication/division connect to addition/subtraction.
- **Grade 4:** multiplicative comparison; patterns grow and can be generalised.
- **Kindergarten:** stable order count sequence; one-to-one correspondence.

Grades 1-3 and 7-8 are intentionally omitted here because no verified registry records support them.

### 2.3 Cognitive progression across grades

- **Kindergarten:** Remembering and Understanding (foundational).
- **Grade 4-6:** Understanding and Applying (procedural fluency), with early Analyzing where appropriate.
- **Grade 9-12:** Analyzing, Evaluating, and Creating (problem solving and modelling).

**REQUIREMENT:** progression is a design target, not a verified fact about existing worksheets. `bloom_level` is present in the registry, but a per-question cognitive mapping was not verified (§4).

---

## 3. Difficulty and colour coding

### 3.1 Learner-facing rule

New curriculum language, learner-facing UI, and emitted documents must not use the words `easy` or `hard` as difficulty labels. Difficulty is conveyed by design and, where a visual cue is needed, by colour. Difficulty-model reconciliation + verified schemes: §3.5.

### 3.2 Verified field values

| Field | Verified value | Status |
|---|---|---|
| `difficulty_level` | `normal` in all 983 records | VERIFIED |
| `difficulty_color` | `#18C96B` (green, `--accent`) | VERIFIED in V1.0 design rule; re-verify in emitted artifacts |
| legacy `difficulty` | `Easy` 192, `Challenging` 192, `Extension` 64, `Normal` 192, `(missing)` 343 | VERIFIED as legacy data, not authoritative |

**REQUIREMENT:** `difficulty_level=normal` and `difficulty_color=#18C96B` are the verified current difficulty fields. **Difficulty-model reconciliation (§3.5):** **scope-narrow + verify matching**; `Foundation/Core/Stretch` withdrawn; actual verified schemes recorded; `Moderate` + `Normal`, `Extension`, colour + scoring separate; matching verification pending. The legacy `difficulty` field is retained for provenance but is **not** used to label learners or to drive new assessments. The V1.0 claim that "no easy or hard appears anywhere" was false as written; the accurate rule is "no `easy`/`hard` in learner-facing or new curriculum material."

### 3.3 Implementation rules

- **R1 (current verified policy):** `difficulty_level="normal"` for new assignments; no `easy`/`hard` values in new records. **Reconciliation pending (§3.5):** scope-narrow + verify matching; `Foundation/Core/Stretch` not selected; current `difficulty_level="normal"` stands unless owner picks + verifies another scheme.
- **R2:** `difficulty_color="#18C96B"` for normal assignments.
- **R3:** green borders/trim only where a UI implementation exists and is separately verified; this curriculum does not assert a specific repository's current UI state.
- **R4:** spreadsheet export grade colours (F red `#C62828`, others green `#2E7D32`) are a Skorz implementation detail, not a curriculum claim.
- **R5:** review badges (green = confident read, amber = needs review, info = teacher-overridden) are a Skorz implementation detail; they do not encode curriculum difficulty.

### 3.4 Colour accessibility

**REQUIREMENT:** colour is never the sole carrier of meaning. Any colour-coded state must also have a text or shape equivalent so that learners and staff with colour-vision differences receive the same information. This extends the V1.0 colour rule into an accessibility requirement (§7.5).

---

### 3.5 Difficulty-model reconciliation (owner, 2026-12-10): scope-narrow + verify matching

The owner chooses **scope-narrow + verify matching**. **Withdraw accepted renaming `Foundation / Core / Stretch`.** No product-wide rename. Keep actual verified schemes; separately resolve scoring, `Extension`, colour, printed + rendered + matching + marketing + registry + renderer + tests. **Matching artifact verification proceeds independently.** This records a scope correction, not a completed product change.

- **Scope:** no learner-facing `easy` / `hard` in V1.1 + new curriculum language + emitted material; **do not claim Pedalion product difficulty is renamed.** `Foundation/Core/Stretch` **not selected.**
- **Verified current registry:** `difficulty_level=normal` in all 983; legacy `difficulty` = `Easy` 192 / `Challenging` 192 / `Extension` 64 / `Normal` 192 / `(missing)` 343; `difficulty_color=#18C96B`. **Registry `Easy`/`Hard` prohibition conflict in V1.0 corrected; actual registry legacy `Easy`,`Challenging`,`Extension`,`Normal` recorded.**
- **Verified actual schemes:** `curriculum-data` `Easy` / `Normal` / `Challenging`, points `Easy=1`, `Normal=2`, `Challenging=3`; printed `_Easy`,`_Normal`,`_Challenging`,`_Extension`; kindergarten `easy/normal/challenging`; grade-5/6 `Easy`,`Normal`,`Challenging`,`Extension`; marketing + i18n `Easy` / `Moderate` / `Challenging`; renderer `Easy` / `Normal` / `Challenging`, `level_of` `Easy→0`, `Normal→1`, `Challenging→2`.
- **Kindergarten separate verified contract:** `Easy`=blue, `Normal`=green, **`Difficult`**=red; **colour-only**; no `Moderate`, no `Challenging`. `Easy`= `#1A5FD0`; `Normal`= `#3E9B6A`; `Difficult`= `#C0392B`. Repo `Pedalion_Kindergarten_Worksheet_Spec.md`.
- **Conflict `Moderate` vs `Normal`.** Separately choose + implement. Verified internal scoring drift: `curriculum-data` `Normal=2`, `pedalion-core` `Moderate=2`, `pedalion-core` `Normal→1`, `Moderate→2`; `pointsForDifficulty` no call sites in scan; server mirror + tests + renderer + printed + matching + marketing + i18n must sync.
- **Conditional `Moderate` + `Normal`.** Recommended simplest actual reconciliation **if** owner chooses scheme change: `Easy / Normal / Challenging` + `Moderate→Normal`; `Extension` separate. **Not selected.**
- **`Extension`.** Remains **separate optional enrichment**, not counted as a core tier. `Extension→Stretch`, `Extension→Further learning`, `Extension→Core`, or 4th tier require verified matching + scoring + printed + rendered + teacher key + student sheet + QR + per-page + per-question + marketing + tests.
- **Colour.** Conflict unresolved: `#18C96B`, `#3E9B6A`, `#1A5FD0`, `#C0392B`, `#1a5fd0`. Printed `100043` source uses `#3E9B6A`; rendered printed pixel verification separate; registry + V1.1 `#18C96B`.
- **Matching contract** independently requires one verified real **`multiple_choice`** printed + rendered + teacher key + blank student sheet + QR + per-page + per-question + `worksheet_id`, `external_ref_id`, `version`, `key_version`, matching `worksheets`, `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`, `question_id`, `question_count`, `points`, `points_per_question`, `total_points`, matching + `Skorz` + PASMS + printed + rendered + key + sheet + QR + per-page + per-question + total + printed student output excludes correct + key + QR + per-question + secrets. **Status `needs_review` + `sync_pending`.**

---

## 4. Bloom's taxonomy mapping

### 4.1 Cognitive levels

1. **Remembering** — recall and identify facts and basic concepts.
2. **Understanding** — organise, describe, explain in one's own words.
3. **Applying** — apply knowledge to solve problems and adapt to new situations.
4. **Analyzing** — break down knowledge and use evidence to support hypotheses.
5. **Evaluating** — form opinions, support claims through data and analysis, judge quality and validity.
6. **Creating** — synthesise new information and build deeper understanding.

### 4.2 Outcome wording

Learning outcomes are essential and enduring, written as: "Successful students will be able to [action verb] [disciplinary context]." Outcomes may be phrased in future tense (to be achieved) or past tense (learning achieved). **REQUIREMENT:** every unit has at least one outcome; every outcome uses an observable verb tied to a Bloom level.

### 4.3 ICE framework

- **Ideas** — fundamental, discrete pieces of information.
- **Connections** — relationships among ideas.
- **Extensions** — new learning applied in new situations.

**REQUIREMENT:** each worksheet maps its content to ideas, connections, and extensions so that differentiation has a defined structure rather than being ad hoc.

### 4.4 Verified registry position

`bloom_level` is present in the registry. For example, `100001` "Count to 5" has `bloom_level=["Remembering","Understanding"]`, `question_count=10`, `points_per_question=1`, `total_points=10`, `formative_checks=3`, `project_or_inquiry_component=false`.

**BLOCKED / TO VERIFY:** V1.0's per-question Bloom assignment for `100001` (Q1-Q3 Remembering, Q4-Q5 Understanding, Q6-Q8 Applying, Q9-Q10 Analyzing) was **not** verified and is removed. A per-question cognitive map must be produced from real question content before it can be claimed.

---

## 5. Unit structure and design

### 5.1 Organisation model

Units are organised as a spiral: a concept is introduced concretely, revisited at greater depth, and extended into new contexts. Upward spiralling prevents undue or useless curricular repetition. An inductive approach starts with specifics and moves to general design.

### 5.2 Unit template

| Field | Description | Example |
|---|---|---|
| `unit_id` | Unique unit identifier | `UNIT_MATH_K_01` (illustrative, not a verified ID) |
| `unit_title` | Descriptive title | Counting and Number Sense |
| `grade_level` | Target grade | Kindergarten |
| `subject` | Content area | Math |
| `essential_questions` | Provocative questions | How do we count and represent quantities? |
| `enduring_understandings` | Larger conceptual understandings | Numbers represent quantity; counting is foundational to mathematics |
| `learning_outcome` | Observable outcome statement | Successful students will be able to count objects with one-to-one correspondence |
| `bloom_level` | Cognitive level(s) | Remembering, Understanding |
| `prerequisite_worksheet_ids` | Worksheets that must precede this one | `[]` unless verified |
| `formative_checks` | Embedded check points | integer ≥ 0 |
| `project_or_inquiry_component` | Includes project/inquiry | boolean |
| `vocabulary_domain` | Domain-specific terms | count, number, quantity |
| `vocabulary_academic` | Academic vocabulary | identify, quantify, represent |
| `cultural_connection` | Community-linked context | sharing fruits, counting household objects |
| `real_world_connection` | Everyday context | candles on a birthday cake |
| `interdisciplinary_connections` | Links to other subjects | Science: living things and quantities; Art: number patterns |
| `scaffolding_notes` | Support and extension | concrete objects before symbols |
| `reflection_completed` / `reflection_date` | Reflection cycle status | boolean / date |

### 5.3 Design rules for a unit

1. Diagnose needs before selecting content.
2. State enduring understandings and essential questions before choosing worksheets.
3. Sequence concrete→abstract and simple→complex.
4. Provide hands-on and inquiry experiences; avoid mechanical drilling.
5. Plan formative and summative checks, with diversified modes of expression.
6. Check vertical continuity (no useless repetition) and horizontal coherence.
7. Complete a reflection after implementation and feed findings back into the registry.

### 5.4 Corrected sample: Kindergarten counting cluster

V1.0's sample used invented titles. The verified titles from the registry are:

| Worksheet ID | Verified title | `question_count` | `bloom_level` | `formative_checks` | `project_or_inquiry_component` |
|---|---|---|---|---|---|
| `100001` | Count to 5 | 10 | Remembering, Understanding | 3 | false |
| `100002` | Letters A to D | 8 | Remembering, Understanding | 2 | false |
| `100003` | Big and Small | 6 | Remembering, Understanding | 2 | false |
| `100004` | Count 6 to 10 | 10 | Remembering, Understanding | 3 | false |
| `100005` | Letters E to H | 8 | Remembering, Understanding | 2 | false |

These records are English/literacy and numeracy mixed; they are **not** presented as a single coherent unit. **BLOCKED / TO VERIFY:** a genuine unit overview requires a verified `unit_id`, `unit_title`, essential questions, and enduring understandings per record; those values are not asserted here.

---

## 6. Assessment design, rubrics, and the printed/rendered matching contract

### 6.1 Evaluation models retained

The curriculum uses formative and summative assessment, informed by: objectives→situations→instruments→results→comparison→analysis→modification (Tyler-derived); context-input-process-product (CIPP); goal-free assessment of what learners can actually do; responsive attention to teacher, student, and parent concerns; qualitative appreciation of question progression; and indicators of vertical/horizontal continuity, broad involvement, and planned change.

### 6.2 Assessment types

| Type | When | Description |
|---|---|---|
| Summative | End of worksheet/unit | Mastery demonstration; verified registry `assessment_type=summative` |
| Formative | During worksheet | Embedded check points (`formative_checks`), self-check, teacher observation |
| Project/Inquiry | Extended task | Flagged by `project_or_inquiry_component` |

**REQUIREMENT:** `assessment_type` in the registry is `summative`; formative opportunity is tracked separately by `formative_checks`. Do not rewrite the field to `formative`, `both`, or `worksheet` without a documented schema change.

### 6.3 Assessment rules

- **R1:** `answer_key` is present in all 983 verified registry records. Content correctness is a separate check and is not claimed.
- **R2:** `difficulty_level=normal`, `difficulty_color=#18C96B` (§3).
- **R3:** `formative_checks` is an integer ≥ 0.
- **R4:** `project_or_inquiry_component` is a boolean.
- **R5:** avoid mechanical drilling; vary question types within a worksheet.
- **R6:** question cognitive load is appropriate to the grade band (§2.3) as a design target.
- **R7:** after a worksheet set is implemented, complete the unit reflection before reusing it.

### 6.4 Rubric design

**REQUIREMENT:** rubrics describe observable performance, are shared with learners before the task, and do not penalise different cultural presentation styles or delivery modes (§7.4). Each rubric states the criterion, the performance levels, and the evidence used. Where a machine-read result informs a score, a human teacher reviews and may override it; the override is recorded as teacher action, not as a machine claim.

### 6.5 Scoring authority

The only grading authority is PASMS `gradeFromPercent`: `F` below 70, `C` 70-79, `B` 80-89, `A` 90-100, rounded to one decimal place. **REQUIREMENT:** callers must not supply `letter`, `passed`, or `level`; `/grades` carries no `class_id`. Curriculum materials must not calculate or assert a letter grade independently of this authority.

### 6.6 Printed/rendered matching contract — BLOCKED / TO VERIFY

This is the most important correction in V1.1. V1.0 spoke as if printed, rendered, scannable, keyed, sheeted, QR-coded, per-page, and per-question matching outputs existed and matched. **None of that was verified.**

A worksheet is **scan-ready** only when all of the following are true for a real artifact set:

1. A shared canonical `worksheet_id`, plus `external_ref_id`, `version`, and `key_version`, are defined and consistent.
2. A matching `worksheets` record exists for the same identity.
3. A teacher-admin `answer_key` and a separate blank student `answer_sheet` both exist and match that identity.
4. A rendered version and a printed version both exist and match the same content.
5. A QR payload (including per-page where required) exists and resolves to that identity.
6. Question IDs, question count, points per question, total points, and per-question answers match across key, sheet, rendered, printed, and QR.
7. The printed student output contains **no** correct answers, no key, no QR on non-scan pages, no per-question result data, and no secrets.
8. No `renderer` field or renderer output is asserted by this curriculum.

**Current verified position:**

| Item | Status |
|---|---|
| Registry `answer_key` nonempty | VERIFIED — 983 |
| Registry `answer_sheet` nonempty | VERIFIED — 640 |
| Registry `printed_qr_payload` / `qr_payload` nonempty | VERIFIED — 983 |
| Registry `printed`, `scannable`, `rendered`, `rendered_printed`, `format`, `version`, `key_version`, matching `worksheets` | **NOT VERIFIED — absent** |
| Key + sheet + QR + rendered + printed + per-page + per-question + total matching output | **NOT VERIFIED** |
| `multiple_choice` scan-ready status | Only verified question type; still requires the full artifact set above |

**REQUIREMENT:** until the full artifact set is verified, every worksheet that is not a verified `multiple_choice` with complete matching outputs is marked `needs_review` and `sync_pending`. The curriculum does **not** claim that any specific worksheet is currently scan-ready, and it emits no key, correct answer, QR, rendered page, or per-question data into learner-facing output.

---

## 7. Cultural connections, inclusion, accessibility, and safeguarding

### 7.1 Cultural and real-world connections

**REQUIREMENT:** every unit states a `cultural_connection`, a `real_world_connection`, and `interdisciplinary_connections`. Content validates learners' cultural knowledge and links to their communities rather than treating knowledge as culture-free. Where a learner's background or socioeconomic context creates a disadvantage, the design provides compensatory support rather than lowering expectations.

### 7.2 Inclusive teaching

Inclusive and responsive teaching, with an environment that accepts and welcomes diversity, is required. Learners approach the same goal differently. **REQUIREMENT:** assessment offers multiple modes — written, storytelling/presentation, conversation-based demonstration, and hands-on demonstration with manipulatives — and a learner is not penalised for a soft-spoken delivery or a different cultural presentation norm.

### 7.3 Differentiation

**REQUIREMENT:** each worksheet records `scaffolding_notes` covering support and extension, and `prerequisite_worksheet_ids` are used only when verified. Scaffolding moves from concrete to abstract; extensions apply ideas in new situations (ICE, §4.3).

### 7.4 Multilingual and ELL support

**REQUIREMENT:** `vocabulary_domain`, `vocabulary_academic`, and function words are listed per worksheet; domain and academic terms are taught explicitly; accessible language is used in instructions. Multilingual learners may demonstrate understanding in their strongest language where the assessment target is conceptual rather than language-specific. This is a design requirement, not a verified current state.

### 7.5 Accessibility and UDL

**REQUIREMENT:** materials follow Universal Design for Learning principles — multiple means of engagement, representation, and action/expression. Specifically:

- colour is never the only carrier of meaning (§3.4);
- text has sufficient contrast and is readable by assistive technology;
- instructions are available in more than one mode where feasible;
- learners with disabilities receive documented accommodations, and modifications are recorded separately from accommodations;
- neurodiverse learners are not penalised for differences unrelated to the assessed construct.

**BLOCKED / TO VERIFY:** no accessibility conformance audit of existing worksheets has been performed for this revision. Do not claim WCAG or section 508 conformance.

### 7.6 Safeguarding and content safety

**REQUIREMENT:** content is reviewed for accuracy, bias, harm, harassment, defamation, and age appropriateness before use with minors. Any concern is escalated to a human teacher or administrator; a machine read never makes a safeguarding decision. There is no automated communication between AI systems in the curriculum workflow — all rules and norms come from human-readable primary sources and human review.

### 7.7 Privacy and student data

**REQUIREMENT:** student data handling is governed by the deployed privacy policy and by school/jurisdiction rules, not by this curriculum. The curriculum must not place student identifiers, grades, or personal data into public documents, logs, commits, chat, screenshots, QR payloads, printed output, or sync/error messages. Secrets are never stored in code, files, logs, or emitted artifacts. **BLOCKED / TO VERIFY:** legal review of COPPA, FERPA, GDPR and local requirements is pending (§11).

### 7.8 Reflection cycle

After each implemented worksheet set, a unit reflection records what worked, what was confusing, which misconceptions appeared, and what will be reordered, re-scaffolded, or extended. Findings feed back into the registry. `reflection_completed` and `reflection_date` are recorded only when the reflection actually happened.

---

## 8. Vocabulary requirements

### 8.1 Tiers

| Tier | Description | Example (K numeracy/literacy) |
|---|---|---|
| Domain-specific | Content terms | count, number, quantity, add, subtract, letters |
| Academic | General educational terms | identify, quantify, represent, compare, describe |
| Function words | Everyday language glue | and, or, not, how many, more than |

### 8.2 Per-worksheet rule

**REQUIREMENT:** each worksheet lists `vocabulary_domain` and `vocabulary_academic` explicitly. Function words are considered during instruction planning. Vocabulary is taught in context and revisited through the spiral (§2.2). The V1.0 section-numbering gap (`8.5` → `8.9`) is removed; the "no culture-free knowledge" principle is now §7.1.

---

## 9. Registry fields (21)

### 9.1 The 21 curriculum fields

| # | Field | Type | Definition |
|---|---|---|---|
| 1 | `essential_questions` | array of strings | Questions the worksheet/unit addresses |
| 2 | `enduring_understandings` | array of strings | Larger conceptual understandings |
| 3 | `unit_id` | string | Spiral unit membership |
| 4 | `unit_title` | string | Unit title |
| 5 | `grade_progression` | string | Sequencing rationale (concrete→abstract, etc.) |
| 6 | `bloom_level` | string or array | Cognitive level(s) |
| 7 | `learning_outcome` | string | "Successful students will be able to …" statement |
| 8 | `assessment_type` | string | Verified value: `summative` |
| 9 | `cultural_connection` | string | Community-linked context |
| 10 | `real_world_connection` | string | Everyday context |
| 11 | `interdisciplinary_connections` | array of strings | Links to other subjects |
| 12 | `vocabulary_domain` | array of strings | Domain-specific terms |
| 13 | `vocabulary_academic` | array of strings | Academic vocabulary |
| 14 | `reflection_completed` | boolean | Reflection done |
| 15 | `reflection_date` | date | When reflection was done |
| 16 | `scaffolding_notes` | string | Support and extension notes |
| 17 | `prerequisite_worksheet_ids` | array of strings | Verified preceding worksheet IDs |
| 18 | `difficulty_color` | hex colour | `#18C96B` (normal) |
| 19 | `difficulty_level` | string | `normal` |
| 20 | `formative_checks` | integer | Number of embedded check points |
| 21 | `project_or_inquiry_component` | boolean | Includes project/inquiry |

### 9.2 Verified registry status

**VERIFIED:** the registry contains **983** worksheet records and all 21 fields are present in each. `answer_key` is nonempty in 983 records; `answer_sheet` in 640; `printed_qr_payload`/`qr_payload` in 983; `assessment_type=summative`, `type=worksheet`, `status=active`, `difficulty_level=normal`.

**BLOCKED / TO VERIFY:** field *values* are not equivalent to verified *content*. No claim is made here that essential questions, outcomes, Bloom mappings, cultural connections, prerequisites, or reflections are accurate, complete, or cross-matched to artifacts. The claim is only that the fields exist.

### 9.3 Legacy fields

The legacy `difficulty` field (`Easy`, `Challenging`, `Extension`, `Normal`, `(missing)`) is retained for provenance and is not authoritative (§3.2). Legacy `qr_payload` is treated as equivalent in presence to `printed_qr_payload` but is not evidence of a printed QR on every page.

---

## 10. Ecosystem flow and PASMS mapping

### 10.1 Flow

**Canonical hierarchy:** `PASMS → Pedalion → Skorz → Class Glasses`. **PASMS is first + focus point + system of record + matching + scoring + grading authority.** Pedalion, Skorz, Class Glasses are standalone components; nothing removes standalone + local-first use.

```text
PASMS matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`
  → Pedalion emits printed + rendered + teacher key + blank answer sheet + QR + per-page + per-question + `multiple_choice`
    → Skorz scans + reviews + scores + per-question output
      → PASMS ingests grades + per-question + matching output + `gradeFromPercent`
        → Class Glasses presents matching + aggregate analytics (Term 1 and Term 2 only)
```

Operationally, Pedalion + Skorz + ClassGlasses can run alone; when PASMS linked, PASMS matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question output + matching + matching output + scoring are checked. One PASMS account + shared IDs across all apps when linked. No cloud connection required for standalone. PASMS empty state when no schools/students. Term 3 excluded from calculated analytics until started; accumulative report cards separate.

### 10.2 ID and identity rules

**REQUIREMENT:** a shared canonical `worksheet_id` is numeric and stable. `external_ref_id` maps a Pedalion worksheet to its PASMS reference deterministically. `mintWorksheetId` and `createIfAbsent` are the trusted creation paths. Do not use blind `.set`, check-then-set, silent overwrite, silent loss, duplication, conflict, renumbering, or reuse. Unknown or unmatched records are `needs_review` and `sync_pending`, never invented.

### 10.3 PASMS grading contract (verified)

| Concern | Rule |
|---|---|
| Grading authority | `gradeFromPercent` only |
| Letter thresholds | `F` <70; `C` 70-79; `B` 80-89; `A` 90-100 |
| Rounding | one decimal place |
| Caller-supplied values | no `letter`, no `passed`, no `level` |
| `/grades` | no `class_id` |
| Sync states | `conflict`, `duplicate`, `needs_review`, `sync_pending`, `sync_status`, `synced`, `synced_at`, `sync_version`, `sync_error` |

**REQUIREMENT:** curriculum-derived metadata (`bloom_level`, `difficulty_color`, `essential_questions`, `enduring_understandings`, `cultural_connection`, `formative_checks`, `project_or_inquiry_component`) is contextual and is not a grade record. It may be carried as note/message context only when it contains no student data and no secret. Optional custom fields would require a documented schema change; they are not asserted here.

### 10.4 Out-of-scope assertions

This curriculum does **not** claim: live cloud writes, a real end-to-end verified export, matching cloud rules, a backup/restore test, or a deployed renderer. Real cloud verification requires explicit approval, matching artifacts, backup and restore, matching cloud rules, a defined test scope, and a rollback plan (§11.5).

---

## 11. Governance, quality, provenance, and legal review

### 11.1 Document control

This revision is a draft. Before it can be called final or official it needs: a named owner; named subject-matter, accessibility, safeguarding, and legal reviewers; a version and effective date; a revision history; and an approval record. Until then its status is **Revised Draft**, and each section marked BLOCKED / TO VERIFY remains open.

### 11.2 Quality and accuracy

**REQUIREMENT:** every factual claim about an artifact is checked against the artifact and labelled VERIFIED, REQUIREMENT, or BLOCKED / TO VERIFY. Source excerpts are attributed; paraphrases are marked as such. Claims are reviewed for accuracy, bias, and potential harm. An errata process records corrections with dates and reasons. This revision's corrections are logged in Appendix C.

### 11.3 Academic review

**REQUIREMENT:** a standards crosswalk is produced (standard body, standard IDs, grade bands, learning progressions, mastery criteria) before the curriculum is used for accountability. Pacing guides, teacher guides, misconception and error-pattern banks, diagnostic checks, reteaching and remediation routes, and extension paths are developed per unit. Item analysis, moderation, and teacher calibration are applied to assessment results; machine reads are always human-reviewed.

### 11.4 Provenance and licensing

V1.0 claimed seven foundational source documents (2023-2026) and asserted a basis in the "U.S. DOE Curriculum Development Toolkit (2023, PD public domain)" and the "Queens' University CTL Handbook (2017)." Local inspection identified **six of the seven**; Book 4 is not named in V1.0. The toolkit's public-domain statement is verified in the local file, but its title and credit were misstated. None of this is verified clearance. Appendix B and the companion `Pedalion_Curriculum_Source_Rights_Manifest.md` record the evidence.

**REQUIREMENT:** a source manifest records, for each source, title, author/body, year, URL or repository path, page/section, exact excerpt or paraphrase, rights status, permission evidence, attribution text, and whether the material is original, generated, rendered, or printed. Generated keys, sheets, QR payloads, rendered pages, and printed outputs are also subject to this manifest. No source is treated as public domain or licensed on the basis of a label alone.

### 11.4a Licensing decision — Option B (recorded 2026-12-10): reserved rights

The owner has chosen **Option B**. No explicit open licence is granted. No `LICENSE` file is added.

- **Ownership.** Pedalion or its licensors retain ownership of the curriculum, registry content, generated keys, answer sheets, QR payloads, rendered pages, printed copies, per-page + per-question data, and any derivative work.
- **No rights granted except in writing.** No reproduction, copying, storage beyond normal use, modification, translation, adaptation, derivative works, excerpts, public display, sharing, sublicensing, distribution, printing, commercial use, classroom-wide or organisation-wide sharing, or third-party sharing **except (a) expressly permitted in writing by Pedalion, or (b) allowed by applicable law.**
- **Educational / classroom use.** Limited educational use follows `terms.html`; V1.1 grants nothing further. Copying, distribution, derivatives, reuse, and printing are **not** implied and require expressly permitted in writing or allowed by law.
- **Corrected wording.** All phrasing implying "open", "public viewing", or permission to reuse in V1.0/V1.1 has been removed or reworded. "Prepared for public viewing" is not permission to copy. V1.0's `Pedalion Open Curriculum Initiative` wording is historical and is **not** a licence grant.
- **Operative grant.** `/home/anthony/Desktop/Edtech Products/terms.html`. On any conflict, `terms.html` plus any written Pedalion permission control, subject to applicable law.
- **Attribution.** Where use is permitted, Pedalion attribution must be preserved as required in writing; attribution never converts restricted material into permission.
- **Source-derived content.** Permission to use Pedalion's curriculum does not grant permission to reuse third-party source material; source clearance is separate (§11.5 item 1).
- **Viewing vs. copying.** Being able to view a publicly available document, if any, grants no copying, printing, modifying, sharing, or derivative rights.
- **Scope correction.** Remove/restrict contradictory marketing claims elsewhere (for example "free online library", "printable assignments", "make a complete engaging education available to any family") unless Pedalion in fact grants those rights in writing. Other app repos are not edited from here; a handoff conflict is recorded.
- **Counsel review.** Final wording must be reviewed against `terms.html`, current Pedalion marketing materials, and applicable jurisdiction before Final.

### 11.5 Legal review — not legal advice

**This section is not legal advice and does not establish legal compliance.** It is a checklist for qualified review by an attorney and by the relevant school and jurisdiction. The existing Pedalion `terms.html` and `privacy-policy.html` self-describe as general information requiring attorney review.

Open legal questions:

1. **Copyright clearance** for the curriculum and the six identified source documents (the seventh is unidentified), excerpts, images, questions, keys, sheets, rendered pages, printed copies, QR payloads, and generated outputs. The toolkit's public-domain statement is verified at p3 with contract `GS00F115CA`, but third-party content linked from it is not cleared. Verify the rights, attribution, sublicensing, derivative, and commercial terms of the Queen's CTL Handbook; resolve the self-contradictory licence in the science source (CC BY-SA 4.0 alongside "No Derivative Works" at p3); and obtain rights statements for Books 3, 5 and 7.
2. **Licensing decision + counsel confirmation:** **Option B (recorded 2026-12-10): reserved rights.** The owner has chosen not to grant an open licence. V1.0's "Prepared for public viewing" and "Pedalion Open Curriculum Initiative" are historical and are **not** permission. `terms.html` remains the operative grant: Pedalion owns curriculum materials; only a limited, nonexclusive, nontransferable, revocable licence is given; copying, reproduction, derivatives, sublicensing, distribution, printing, commercial reuse, and public sharing are restricted unless expressly permitted in writing or allowed by law. No repository `LICENSE` file is added. **Do not describe the curriculum as "open."** "Based on a public-domain source" does not clear a derivative or a compiled output. Counsel should confirm removal of contradictory wording in V1.1 + `terms.html` + Pedalion marketing and align restrictions to jurisdiction.
3. **Student data and privacy:** COPPA, FERPA, GDPR, and local law; verifiable parent/school consent where required; school-official and educator roles; access, correction, retention, deletion, and disclosure rules; security and audit of logs, messages, sync outbox, and error records.
4. **Safeguarding, safety, discrimination, and accessibility** obligations for K-12 materials used with minors.
5. **AI and generated content:** provenance, disclosure, human review, accuracy, and accountability for machine-read results; no AI-to-AI rule-making.
6. **Contract and commercial terms:** public vs private school, K-12 and minors, distribution, revenue, sponsorship, insurance, liability, indemnity, warranty, disclaimers, support, termination, governing law, and dispute resolution.

**BLOCKED / TO VERIFY:** none of the above has been cleared for this revision. No cloud write, real end-to-end run, or public release should proceed on the strength of this document alone.

### 11.6 Rollout and maintenance

Pending approval: define pilot scope, training, support, monitoring, evaluation of impact, feedback routes, and a maintenance/revision schedule. Changes follow the same review path as this revision.

---

## 12. Implementation checklist

### Phase 0 — Clear the blockers (before any other phase)

- [ ] Name owner and reviewers; approve this revision or record objections.
- [ ] Verify the 983-record registry statement and the grade distribution (Appendix A).
- [ ] Produce the source manifest and resolve the licensing conflict (§11.5).
- [ ] Define the printed/rendered matching contract artifacts for at least one real `multiple_choice` worksheet (§6.6).

### Phase 1 — Correct the record

- [ ] Use `983` everywhere; remove `982`.
- [ ] Scope to Kindergarten and Grades 4, 5, 6, 9, 10, 11, 12; do not conflate with `All_Assignments`.
- [ ] Replace V1.0 sample unit titles with verified titles (§5.4).
- [ ] Set `assessment_type=summative`, `type=worksheet`, `difficulty_level=normal`, `difficulty_color=#18C96B`.
- [ ] Remove the false "no easy/hard anywhere" claim; keep the learner-facing rule (§3.1).
- [ ] Fix typos and canonical names (Appendix D).

### Phase 2 — Academic completion

- [ ] Standards crosswalk and learning progressions.
- [ ] Pacing guide, teacher guide, and student materials.
- [ ] Misconception/error-pattern bank; diagnostic, reteach, remediation, extension.
- [ ] Per-unit essential questions, enduring understandings, outcomes, and ICE map.
- [ ] Rubrics with human review of machine reads.

### Phase 3 — Inclusion, accessibility, safeguarding

- [ ] UDL check; colour not sole carrier of meaning; contrast and assistive-tech check.
- [ ] ELL/multilingual support; accommodations and modifications recorded.
- [ ] Cultural and real-world connection per unit; no penalty for presentation style.
- [ ] Safeguarding and content-safety review by a human.
- [ ] Student-data handling aligned to the deployed privacy policy and law.

### Phase 4 — Artifact and ecosystem verification

- [ ] Verify key, sheet, QR (per page), rendered, printed, per-page, per-question matching for a real worksheet.
- [ ] Confirm learner-facing output excludes correct answers, key, QR, per-question data, and secrets.
- [ ] Verify `mintWorksheetId` / `createIfAbsent` identity rules and sync states.
- [ ] Verify PASMS `gradeFromPercent` contract and Term 1/2-only analytics.
- [ ] Only then request cloud approval with backup/restore, matching cloud rules, test scope, and rollback.

### Phase 5 — Final audit

- [ ] All claims labelled VERIFIED, REQUIREMENT, or BLOCKED / TO VERIFY.
- [ ] No invented IDs, grades, secrets, or unreviewed placeholder tokens.
- [ ] Revision history and effective date recorded; draft status changed only on approval.

---

## Appendix A — Verified artifact facts

Inspected locally for this revision. These are facts about artifacts, not claims about curriculum correctness.

| Artifact | Verified fact |
|---|---|
| `pedalion_worksheet_registry.json` | 983 worksheet records; all 21 curriculum fields present in each |
| Registry grades | Kindergarten 60; Grade 4 200; Grade 5 320; Grade 6 320; Grade 9 2; Grade 10 76; Grade 11 3; Grade 12 2 |
| Registry `assessment_type` | `summative` in all 983 |
| Registry `type` / `status` | `worksheet` / `active` in all 983 |
| Registry `difficulty_level` / `difficulty_color` | `normal` / `#18C96B` |
| Registry legacy `difficulty` | Easy 192, Challenging 192, Extension 64, Normal 192, missing 343 |
| Registry `answer_key` | nonempty in 983 |
| Registry `answer_sheet` | nonempty in 640 |
| Registry `printed_qr_payload` / `qr_payload` | nonempty in 983 |
| Registry `printed`, `scannable`, `rendered`, `rendered_printed`, `format`, `version`, `key_version`, matching `worksheets` | absent / not verified |
| `All_Assignments` (separate tree) | **1,311 PDFs at earlier verified snapshot; counts changing; rescan; not canonical**; 70 multiple-choice-shaped `english_assignments` (no explicit `multiple_choice` marker in file); 350 questions; 350 valid `options[correct]`; `answer_keys` 77; 70 matching `assignment_id→id`; 7 **malformed unmatched** |
| Registry Kindergarten `100001`–`100048` | 48 records in range; **also 12 other Kindergarten numeric IDs** (60 total); `answer_key` 48; `qr_payload` 48; `printed_qr_payload` absent for these 48; `answer_sheet` absent; `rendered` + `printed` + `scannable` + `version` + `key_version` + matching absent; no PDFs named `100001*.pdf`. A real rendered `100043` Kindergarten printed + rendered + QR + per-question match + registry key was verified **without matching answer output + version + key_version + matching `worksheets` + external_ref_id + full scan-ready set**. |
| PASMS tests (branch `pasms-logo-attendance`) | 370 total, 369 passed, 0 failed, 1 skipped |

No matching `CLASS_GLASSES_EXPORT`, `SKORZ_SCAN`, `SKORZ_WORKSHEET`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, or `SHARED_WORKSHEET_ID` artifact was verified. Cloud state was read-only checked earlier; no writes were made.

## Appendix B — Source manifest and clearance status

| # | Source as named in V1.0 | Local identification | Clearance status |
|---|---|---|---|
| 1 | U.S. DOE Curriculum Development Toolkit (2023) | *Curriculum Development Tool Kit* — Office of Indian Education / Native American Language Resource Center Summer Series; metadata author Kaci Morgan; 2023; 16 pp. | **PD statement VERIFIED** at p3 ("funded by the U.S. Department of Education in 2023 under contract number GS00F115CA"); V1.0 attribution **INACCURATE**. Third-party links not cleared. |
| 2 | Queens' University CTL Handbook (2017) | *Curriculum Design Handbook*, Centre for Teaching and Learning, Queen's University; prepared by Klodiana Kolomitro with Jenna Inglese and Maia Idzikowski; May 2017; 37 pp. (`Curriculum1.pdf`) | **TO VERIFY** — identity verified; no rights statement in extractable text; permission, attribution, derivatives and commercial use unresolved |
| 3 | `Currculum2.pdf` (Book 3) | *Approaches to Curriculum Design*; 24 pp. | **TO VERIFY** — author, year and rights absent from extractable text |
| 4 | Hong Kong Math Guide (Book 5) | *Mathematics Education Key Learning Area Curriculum Guide (Primary 1 – Secondary 6)*, 2017; Curriculum Development Council / Education Bureau HKSARG; 292 pp. (`Math.pdf`) | **TO VERIFY** — identity verified; no rights statement in extractable text |
| 5 | Science Teaching (Book 6) | *Teaching of Science Education*, Dr. R. Sakthivel and Ms. K. Malathi, Skyfox, 2020; 226 pp. (probable match) | **TO VERIFY** — licence **INTERNALLY CONTRADICTORY**: p3 states CC BY-SA 4.0 and also "No Derivative Works"; `TeachScience.pdf` (Osborne 2007, © Moment) is not the cited source |
| 6 | `ElemPDF.docx` (Book 7) | "Understanding the Significance of Elementary Education," Dr. Radhika Kapur; DOCX modified 2022-05-27 | **TO VERIFY** — year, publisher and rights absent |
| 7 | Seventh unnamed foundational document | **Not identified** — V1.0 says "All 7 Books" but never names Book 4 | **TO IDENTIFY** — until resolved, claim **six identified documents**, not seven |

Full evidence, exact quotes and page numbers are in `Pedalion_Curriculum_Source_Rights_Manifest.md`.

Generated keys, answer sheets, QR payloads, rendered pages, printed copies, and per-question data are **generated outputs** and require their own provenance and rights review (§11.4).

## Appendix C — Corrections log

| Date | Correction | Reason |
|---|---|---|
| 2026-12-10 | `982` → `983` | Verified registry count |
| 2026-12-10 | Grade scope limited to Kindergarten and Grades 4,5,6,9,10,11,12 | Verified registry distribution; separate `All_Assignments` not conflated |
| 2026-12-10 | Sample worksheet titles replaced with verified titles | V1.0 samples did not match registry |
| 2026-12-10 | Per-question Bloom mapping for `100001` removed | Not verified against question content |
| 2026-12-10 | `assessment_type` fixed to `summative`; `formative_checks` separated | Verified registry value |
| 2026-12-10 | Difficulty rule clarified | Legacy `difficulty` field contains Easy/Challenging/Extension/Normal/missing |
| 2026-12-10 | Printed/rendered/key/sheet/QR/per-page/per-question matching converted to requirements | Not verified in artifacts |
| 2026-12-10 | PASMS contract replaced with verified grading rules | Curriculum-side mapping was not authoritative |
| 2026-12-10 | Legal section rewritten as review checklist | V1.0 implied clearance it did not have |
| 2026-12-10 | Missing §2.3 and §8.5→8.9 gap closed | Document structure repaired |
| 2026-12-10 | Spelling and canonical names fixed | `Pedillon`, `Pedalon`, etc. |
| 2026-12-10 | Toolkit attribution corrected to *Curriculum Development Tool Kit* with contract `GS00F115CA` | Local cover, metadata and p3 public-domain statement |
| 2026-12-10 | Source count changed from "seven verified" to "six identified, Book 4 not identified" | Book 4 never named in V1.0 |
| 2026-12-10 | Appendix B rewritten with local identifications and rights evidence | Source-and-rights manifest findings |
| 2026-12-10 | Book 6 licence contradiction and non-matching `TeachScience.pdf` recorded | p3 of the science source; separate 2007 paper |
| 2026-12-10 | **Option B reserved rights** recorded (§11.4a); open/public-viewing wording removed | Owner choice |
| 2026-12-10 | **Accepted recommendations recorded**: scoped inventory, grades, no public totals, printed matching contract, `Foundation / Core / Stretch` + `Extension`, `Core`, renamed labels, `Moderate`/`Normal`, `Easy`, `Challenging`, `Extension`, Option B wording; conflicts C4/C5/C10 | Owner accepted advice; implementation + verification pending |

| 2026-12-10 | **Scope-narrow + verify matching chosen.** Withdraw `Foundation/Core/Stretch`; keep verified actual schemes; separate `Moderate` + `Normal`, `Extension`, colour + scoring; verify one matching `multiple_choice`; don't claim product rename | Owner reconciliation; verified renderer + printed + repo conflicts |

## Appendix D — Terminology and canonical names

| Use | Do not use |
|---|---|
| Pedalion | Pedillon, Pedalon |
| Curriculum | Currculum |
| Curriculum Development Tool Kit (Office of Indian Education / NALRC Summer Series, 2023; DOE-funded, contract `GS00F115CA`) | "U.S. DOE Curriculum Development Toolkit" or "USDOE Toolkit" as a rights claim |
| Queen's University CTL Curriculum Design Handbook (May 2017) | "Queens' CTL Handbook" as a rights claim |
| six identified source documents; Book 4 not identified | seven verified foundational documents |
| Version 1.1 — Revised Draft | final, official, verified, cleared |
| Pedalion Open Curriculum Initiative (historical reference only) | as proof of an open licence |

---

**End of Pedalion Official Curriculum Version 1.1 — Revised Draft.**
