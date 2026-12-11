# PASMS Ecosystem

**PASMS (Pacific Atlantic School Management System) is the main app and the focus point of the
ecosystem. All other apps are standalone components of PASMS.**

Hierarchy: **PASMS → Pedalion → Skorz → Class Glasses** (Pedalion is second most important).

This repository is PASMS itself. The full source-of-truth description is in
`docs/ecosystem.md` in this repository; this file is a short pointer for people and tools that
look at the repository root.

Integration contracts (current): shared worksheet/assignment IDs; grades/scan results flow into
PASMS records; one shared analytics model; no secrets in repos; no silent destructive overwrites.
