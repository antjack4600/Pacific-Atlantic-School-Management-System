# Manual + QR-Scan Attendance Design (SMS)

> **Date:** 2026-12-04
> **Status:** Approved by Anthony Jackson (2026-12-04) — approach approved; execution pending plan.

## Intent

Add optional attendance-taking capability to the Pacific Atlantic SMS beyond the existing staff check-in / teacher-graded attendance flows: a staff-facing manual toggle (clock-in style), teacher class-level attendance, student self-attendance, and QR-scan-based attendance ingestion (including teacher/staff scans).

## Goals / Non-goals / Anti-goals

- Goals: (1) staff global Attendance toggle — on = green/"Present", off = "Not present"; toggling **writes records** (clock-in). (2) Teacher class attendance button — "Students are present" check-all + per-student modify. (3) Student self-attendance via app. (4) QR scan → mark present; scan info → spreadsheet → incorporate → mark present; teacher/staff scans too.
- Non-goals (v1): vendor QR hardware SDK integration; parent attendance views; real-time scan streaming infra; cross-school QR registries.
- Anti-goals: bypassing referential integrity; bypassing server-side `can`; storing secrets; payment/tax/legal.

## Constraints

- Existing attendance schema: `{student_id, class_id, status, teacher_id, recorded_by, taken_at}`; teacher refs must exist; status ∈ present/absent/tardy/leave.
- Staff presence uses staff-attendance check-in/out paths; student/teacher attendance uses attendance records.
- Hard lines: server-side `can`, no client role, no payment/tax/disbursement, no real-auth claims, no GAAP, referential integrity/no-overwrite live.

## Approaches considered

- **A (chosen):** manual toggle writes staff presence records; class attendance batch-creates roster attendance; student self-attendance creates own record; QR scan writes present (staff/student) via same referential-safe paths; spreadsheet row → existing atomic import marks present.
- **B:** separate dedicated scan IPC writing directly. Rejected as primary (user wanted spreadsheet integration).

## Decisions (v1)

- Toggle: writes records (user-approved).
- Class attendance: check-all ("Students are present") + per-student modify (user-approved).
- QR: handle any payload (badge no / student id / full name); must match DB; mark present; staff scans supported.

## Out of scope / deferred

- Real QR hardware integration; parent-facing attendance; multi-school QR registry.
