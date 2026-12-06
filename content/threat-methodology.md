# Quantum Threat Level Scoring Standard

Version 1.1 · Finalised 2026-12-06 · Data file: `content/threat.json`

This document is the **single standard** for this scoring system. Every update
to `threat.json` follows it. Any change to a definition, a target, the mapping
or the bands requires a version bump first, a reason recorded in the
`threat.json` changelog, and the site owner's confirmation. The method must
never drift silently during routine updates.

## General rules

1. **Score (value)**: 0–100, the share of the gap already closed, measured on
   a **logarithmic scale**. Each dimension's 0 and 100 anchors are listed
   below and are frozen.
2. **Overall score**: the **geometric mean** of the five dimension scores.
   A cryptographically relevant quantum computer needs all five conditions at
   once; the weakest dimension governs, and an arithmetic mean would hide it.
3. **Level**: `level = round(score / 10)`, range 0–10.
4. **Bands**: L0–L2 Safe / L3–L4 Watch / L5–L6 Alert / L7–L8 High risk /
   L9–L10 Critical. Band names and descriptions are as defined in the `bands`
   field of `threat.json`.
5. **Evidence discipline**: scores move only on **published** evidence
   (peer-reviewed papers, official announcements, reproducible public
   demonstrations). Rumours, unverified claims and speculation never score.
   Every change is recorded as an event in the dimension's `events` and as a
   reason in the `changelog`.
6. **Languages**: every human-readable string is a per-language object
   (en / zh-Hans / zh-Hant / ja / ko / ru / es), none may be missing. English
   is the site's reference language. Numeric fields (current, target, value,
   gapOrders) are language-neutral.
7. **Threat and exposure stay separate**: this standard scores threat only.
   Exposure (such as how much BTC sits at exposed addresses) lives in the
   dashboard's own data and never enters this score.

## The five dimensions (frozen)

| Dimension | Metric | Current anchor | Target | 0 points | 100 points |
|---|---|---|---|---|---|
| hardware | Largest processor that has actually run gates (physical qubits) | IBM Condor 1,121 (2023-12) | 500,000 (Google 2026 superconducting estimate) | 1 physical qubit | The physical scale a break requires |
| logical | Error-corrected logical qubits run at once on one machine | Helios 48 (2025-11) | 1,200 (Google 2026 lowest estimate) | 1 logical qubit | The logical qubit count a break requires |
| error | Best demonstrated logical error rate (per operation) | ≈5×10⁻⁶ (Helios logical fidelity record, 2026-10) | 10⁻¹⁰ (what ~100 million sequential gates require) | 10⁻² (early logical-qubit level) | Sustains break-scale deep circuits |
| resource | Lowest published estimate of the logical qubits needed to break one BTC key | 1,200 (Google 2026) | 48 (= logical qubits demonstrated today) | The 2017 estimate, 2,330 | The estimate falls to what machines already run; the axis closes |
| demonstrated | Largest ECC key actually broken on quantum hardware (bits) | 15 bits (Q-Day Prize, 2026-04) | 256 (Bitcoin's key size) | 0 bits | A 256-bit key actually broken |

Additional rules per dimension:

- **hardware**: only processors that have run gates count. Large atom arrays
  that have not run gates (such as the 6,100-atom array) do not count; note
  them in `basis` only.
- **logical**: only error-corrected logical qubits count; error-detected ones
  do not. A score may sit below the pure log-scale ratio — when demonstrated
  logical qubits cannot yet sustain deep algorithms, discount for sustainable
  depth and record the reason in `basis`.
- **error**: a fidelity record from isolated operations is not the same as
  sustained performance in deep circuits. When a record comes from isolated
  operations, set `confidence` to medium, say so in `basis`, and score
  conservatively.
- **resource**: only published peer-reviewed papers or formal preprints
  count, with their assumptions stated (architecture, physical error rate,
  runtime). Estimates in vendor marketing material do not count.
- **demonstrated**: only breaks completed on real quantum hardware with a
  public record (such as the Q-Day Prize) count. Simulator results and
  classical records do not enter this axis.

## Baseline snapshot (v1.1, 2026-12-05)

hardware 54 · logical 43 · error 15 · resource 56 · demonstrated 10
→ score 28.7 → **L3 Watch**. previousQuarter 3, previousYear 2.

Later updates move only the dimension with new evidence; the other four keep
their baseline values. The overall score and level are recomputed from the
five values every time, never filled in by hand.

## Update workflow (set by the site owner, 2026-12-06)

The division of labour is fixed and does not change between updates:

1. **Rio collects the data online**: the latest published evidence for each
   of the five dimensions, prepared as raw data (values, dates, source
   links).
2. **Opus 5.5 scores and assembles the file**: it computes each dimension's
   score, the overall score and the level under this standard, and produces
   the complete `threat.json` (all languages, `events` and `changelog`
   included).
3. **Rio verifies, then commits**: values and sources are checked before
   anything is pushed to the repository.

## Changelog of this standard

- 2026-12-06 v1.1: standard finalised. Multilingual structure established;
  the demonstrated metric was corrected from 22 to 15 (the public record is
  the Q-Day Prize result of April 2026, 15 bits); the error dimension's
  metric changed from physical error rate to demonstrated logical error
  rate; the level label was corrected to its band name (Watch), and the
  score-to-level mapping was written down.
