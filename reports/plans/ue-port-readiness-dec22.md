# What is left before the Unreal port (Dec 22, 2026)

Status for the director. Sources: `guild-rank-progression-plan.md`, `pre-ue-review-2026-12-15.md`, `deferred-issues.md`, the code as of the latest commit on `main`. Nothing in `docs/` was edited.

## 1. Rules and data (the part the port carries over)
| Area | State |
|---|---|
| Combat rules (`src/core/`, no Phaser), data in `data/*.csv` | Built, 1,340+ tests |
| Guild ranks, behavior pools, conditional behaviors, per-hero behavior store | Built (Phases 1 to 2, conditionals) |
| Advanced class at B rank, no fee | Built (Phase 3) |
| Signature framework, selection (A rank), lab picker | Built (Phases 4 to 5) |
| Signatures | All 30 built (numbers DRAFT, mastery not built) |
| Signature behaviors (Phase 6) | Built Dec 22: ten, one per advanced class; several need rebalancing (signature-behavior-drafts-dec22.md) |
| S-rank mastery (Phase 7) | Not started; every built signature lists its mastery effect in the drafts |
| Guild interface (Phase 8) | Heroes card has a signature picker; **the hub overhaul you asked for replaces the rest** |
| Content (Phase 9): more classes, behaviors | Not started, after 1 to 8 are signed off |
| Gear, sigils, rewards | On hold by your Dec 20 decision; notes in `deferred-issues.md` |

## 2. Decisions only you can make
- Balance calls waiting: Meteorfall far ahead of every other signature; Mana Singularity rarely fires; the mend behaviors' chip-damage threshold; Hunter's Mark is boss-only.
- From the Dec 15 review, still open or unconfirmed: D4 permits per milestone, D5 room types per door, D6 strip dormant code, D7 Crushing Blow growth, D8 event re-targeting and role-based target priority, D9 more dungeons and difficulty, whether the goddess theme stays (the guild theme was decided Dec 20; the name is TBD), D10 engine checkpoint.
- The GDD (`docs/gdd.md`) has not taken in anything from the rank, behavior, promotion or signature work; the Dec 14 update draft predates it. Only you edit `docs/`.
- Values still DRAFT or PLACEHOLDER: all signature numbers, rank slot and available tables, sigil, room, buff, shop and gear numbers listed in the Dec 15 review.

## 3. What does not carry over (Phaser side, to be rebuilt in Unreal)
- `src/game/` (scenes, `unitView`, `hud`) and `src/ui/` (DOM menus: Temple, Heroes, lab) are Phaser and DOM only. No test covers `hud.ts` or `RunScene.ts` end to end.
- Visual feedback for signatures: the sim raises `AbilityCast` with a point and radius for area and zone abilities; nothing draws a zone, a meteor, a pull or a mark yet in the Phaser build.
- Art is flat (dungeons 2 to 6 have flat room colours; no knockout art), and the 3D chibi art decision (D10) is open.

## 4. Before the port starts
1. Sign off the rules freeze: Phases 6 and 7, and decide the balance calls above.
2. Hub overhaul design (your Dec 22 request): see the section below.
3. Put the rank, behavior, promotion and signature rules into `docs/gdd.md` (yours to do or approve) so the port builds from one source.
4. Soak and pacing check with signatures on (the soak bot picks none today), plus a browser pass of the guild screens.
5. Decide how the port reads the data (CSV import or generated tables) and whether `src/core/` is ported by hand or kept as a service; engine checkpoint D10.

## 5. Guild hub overhaul (requested Dec 22)
Needs a design before any building: what the hub contains (heroes, ranks, behaviors, signatures, recruits, gear, dungeons), how screens connect, what each shows at each rank, and the look. Existing pieces to fold in: Temple tabs, the Heroes card with Promotion and Signature blocks, the behavior column and pool, the lab. Plan Phase 8 is the panel list in the rank plan, section 8.
