# Roster Phase One - cost audit

Scope: Phase One of the 20-character starting roster (design approval only), 2026-12-09, 16:36-19:09 UTC.
Comparable to `Assignments/Assignment_7/cost-audit.md` (the Dragoon audit).

**Measured** figures come from token counts the tools reported. **Estimated** figures are prices applied to those counts; nothing was billed per token, because the Claude Code session runs on a subscription and Codex images run on the ChatGPT plan.

## Totals

| Item | Measured | API-equivalent estimate |
|---|---|---|
| Claude Code orchestrator (Opus 5.5), model calls | 111 | |
| Claude output tokens | 88,019 | $1.76 |
| Claude cache-read tokens | 22,789,439 | $4.56 |
| Claude 1-hour cache-write tokens | 268,252 | $2.15 |
| Claude uncached input tokens | 254 | $0.00 |
| **Claude total** | | **$8.47** |
| Codex images generated | 28 | covered by the ChatGPT plan, no per-image price |
| Codex tokens (prompting, attachments, tool calls) | 704,599 | not priced (plan) |
| Subagents | 0 | $0.00 |

Prices used for the estimate (Claude Opus 5.5, Anthropic first-party API, per million tokens): input $4, output $20, 1-hour cache write $8 (2x input), 5-minute cache write $5, cache read $0.20. Source: the `claude-api` skill model table, cached 2026-11-03.

Cache reads dominate the bill: every call re-reads the conversation so far, and this session ran long because it held all five review rounds in one context.

## Claude cost per segment

Segments are cut at the commit times on `beta`, so each row is the work that ended in that commit.

| Segment | Calls | Output | Cache read | 1h cache write | Estimate |
|---|---|---|---|---|---|
| Setup + Fighter r1 | 21 | 21,635 | 2,329,919 | 111,578 | $1.79 |
| Fighter revision (ftr_04 r2) + Healer r1 | 23 | 16,029 | 3,718,031 | 32,349 | $1.32 |
| Lineage rework: ftr_01 r2 novice Warrior, hlr_03 r2 novice Priestess | 19 | 13,741 | 3,892,053 | 33,258 | $1.32 |
| Fighter/Healer approvals + Caster r1 | 9 | 8,570 | 2,027,179 | 19,908 | $0.74 |
| Caster approval + Archer r1 | 9 | 7,656 | 2,218,018 | 19,229 | $0.75 |
| Archer revisions (arc_01 r2, arc_03 r2) | 8 | 4,767 | 2,126,977 | 10,872 | $0.61 |
| Rogue r1 | 9 | 7,643 | 2,512,111 | 19,832 | $0.81 |
| Rogue revision (all four r2) + gate close | 13 | 7,978 | 3,965,151 | 21,226 | $1.12 |
| **Total** | 111 | 88,019 | 22,789,439 | 268,252 | **$8.47** |

## Codex image generation per batch

| Batch | Images | Codex tokens | Of which revisions: images | Revision tokens |
|---|---|---|---|---|
| fighter | 5 | 127,880 | 1 | 36,101 |
| healer | 5 | 156,544 | 1 | 35,942 |
| caster | 4 | 86,484 | 0 | 0 |
| archer | 6 | 118,670 | 2 | 45,241 |
| rogue | 8 | 215,021 | 4 | 117,995 |
| **Total** | 28 | 704,599 | 8 | 235,279 |

Twenty images were first passes, one per character; 8 were revisions. ftr_04 r2 was a script crop, with no new image.

## Cost of rejected and revised designs

| Source | Measured | Estimate |
|---|---|---|
| Codex revision images | 8 images, 235,279 tokens | plan-covered |
| Claude segments that were pure revision work (lineage rework, Archer revisions, Rogue revision) | | $3.05 (36% of the Claude total) |

Revisions run inside other segments too (ftr_04 r2 sits in the Healer r1 segment), so the revision figure is a floor, not an exact split.

Revised or rejected designs: ftr_01 (withdrawn approval, novice Warrior), ftr_04 (detail panel), hlr_03 (Amara replaced by the novice Priestess), arc_01 (made an elf), arc_03 (face paint removed), rog_01-04 (leather roll removed). Rejected sheets are kept in `art/roster/designs/rejected/`.

## Phase Two

Scope: Phase Two (kits, passive engine, workbook and import, integration, sprites, portraits, VFX, review, tests), 2026-12-09,
19:09-19:46 UTC (measured window; it ends with the Phase Two commits `2f6c95b` and `64ab04f`).
Same method as Phase One: token counts read from the session transcripts (deduplicated by message id), priced at the same Opus 5.5 rates.

### Totals (Phase Two only)

| Item | Measured | API-equivalent estimate |
|---|---|---|
| Orchestrator model calls (Opus 5.5) | 167 | |
| Orchestrator output tokens | 152,500 | $3.05 |
| Orchestrator cache-read tokens | 37,620,666 | $7.52 |
| Orchestrator 1-hour cache-write tokens | 501,396 | $4.01 |
| Orchestrator uncached input tokens | 338 | $0.00 |
| Code-review subagent (Opus 5.5), model calls | 41 | |
| Subagent output / cache-read / 5-min cache-write tokens | 37,846 / 5,124,388 / 173,402 | $2.65 |
| **Claude total, Phase Two** | | **$17.24** |
| Codex images generated | 65 | covered by the ChatGPT plan, no per-image price |
| Codex tokens | 1,321,120 | not priced (plan) |

### Codex by asset kind

| Kind | Images | Codex tokens |
|---|---|---|
| idle | 20 | 383,807 |
| ko | 20 | 381,195 |
| portrait | 20 | 449,612 |
| vfx | 5 | 106,506 |

Every image was accepted on its first generation (no regeneration). Each sprite, KO pose and portrait attached the approved Phase One sheet; no approved design was regenerated.

### Cumulative

| | Phase One | Phase Two | Total |
|---|---|---|---|
| Claude, API-equivalent estimate | $8.47 | $17.24 | $25.71 |
| Codex images | 28 | 65 | 93 |
| Codex tokens | 704,599 | 1,321,120 | 2,025,719 |

### Not measured (estimates or gaps)

- The context-compaction call partway through Phase Two writes no usage record to the transcript, so it is not counted. A summary of a context this size is roughly 150-200 k input tokens, about $0.60-0.80 if uncached (estimate).
- The calls made after the measured window (writing this section and the final summary) are not counted: a handful of calls, under $1.50 by the per-call average above (estimate).
- As in Phase One, nothing was billed per token: the session runs on a subscription and Codex on the ChatGPT plan. The dollar figures are what the same tokens would cost on the API.

Compared with the Dragoon audit: Phase Two made 65 assets for 20 characters plus 5 class VFX in one pass. Cache reads are again the largest cost line (52% of the orchestrator estimate), because every call re-reads the long working context.
