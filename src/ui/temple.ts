// The Temple home screen (director's mockup, Nov 19): a full-screen page over the temple background with the title, the currencies,
// a tab list on the left, one framed panel that scrolls (arrows show when there is more above or below), and Begin Expedition.
// The Heroes tab (director's mockup, Nov 19) is wider: the whole page slides left over the priestess, and a party bar replaces the
// footer. Built with DOM calls only, never innerHTML with game text.
import type { HeroSheet } from '../core/heroSheet';
import { kHowToPlayLines } from '../core/helpTips';
import { kActiveSlots } from '../core/roster';
import { kProgression } from '../core/progression';
import type { RecruitCard, RecruitView, TempleItem, TempleSnapshot } from '../core/runManager';
import type { ExpeditionReport } from '../core/expeditionReport';
import { kReportCss, reportDamageBody } from './reportView';
import { formatCount } from '../core/uiText';
import { heroArtId, promotedLook } from '../game/heroMotion';
import { buildDebugMenu, type FloorSizeDebug } from './debugMenu';

export type TempleTab = 'equipment' | 'heroes' | 'recruit' | 'sanctum' | 'vows' | 'report' | 'settings';

export interface TempleView {
  snapshot: TempleSnapshot;
  amountMode: number;
  volume: number;
  /** The last run's result lines, if there was a run. */
  report: ExpeditionReport | undefined;
  /** Testing builds: the report gets its Damage taken (by room) tab. */
  debug: boolean;
  tab: TempleTab;
  resetArmed: boolean;
  /** Heroes tab: every hero's sheet (empty on other tabs), the hero shown in the stats card, and the party in the bar (empty while
   *  the player rebuilds it after Clear Party). */
  heroes: HeroSheet[];
  heroPick: string;
  party: string[];
  /** The page drawn before this one was the wide Heroes layout, so a change of layout slides instead of jumping. */
  wasWide: boolean;
  /** Testing builds only. */
  floorSize?: FloorSizeDebug;
  /** Company roster (Dec 9): permits, the offer, slots, Training and notices. Undefined in the shipped-heroes mode. */
  recruit?: RecruitView;
  /** The action waiting for its confirming second tap (spending permits, skipping Training), and the last action's feedback line. */
  armed: string;
  flash: string;
}

export interface TempleActions {
  buy: (id: string) => void;
  amount: (mode: number) => void;
  newRun: () => void;
  reset: () => void;
  volume: (v: number) => void;
  tab: (t: TempleTab) => void;
  pickHero: (cls: string) => void;
  /** Adds the hero to the party, or removes it. */
  toggleHero: (cls: string) => void;
  autoParty: () => void;
  clearParty: () => void;
  /** First tap arms the action; a second tap within 4 s does it and shows `done` as feedback. */
  confirm: (id: string, done: string) => void;
}

const kCss = `
.tp-astra { position: fixed; left: 0; bottom: 0; height: 96vh; max-width: 44vw; object-fit: contain; object-position: left bottom; z-index: 9; pointer-events: none; user-select: none; }
.tp-bg { position: fixed; inset: 0; z-index: 8; background: #160c26 center / cover no-repeat; pointer-events: none; }
.tp-root { position: fixed; inset: 0; z-index: 10; color: #f3ecdf; font-family: Georgia, "Times New Roman", serif;
  background: transparent; display: grid; box-sizing: border-box; overflow: hidden;
  --clear: 28vw; --nav: clamp(112px, 12vw, 200px); --head: clamp(54px, 17vh, 170px); --foot: clamp(46px, 13vh, 120px);
  --gold: #e8c877; --gold-dim: rgba(232, 200, 119, 0.45);
  /* The first column is left empty so the priestess in the background stays in view (director, Nov 19). */
  grid-template-columns: calc(var(--clear) - max(10px, env(safe-area-inset-left)) - clamp(8px, 1.6vw, 26px)) var(--nav) minmax(0, 1fr);
  grid-template-rows: var(--head) minmax(0, 1fr) var(--foot);
  column-gap: clamp(8px, 1.6vw, 26px);
  padding: max(6px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(4px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
.tp-root::before { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(90deg, rgba(18, 8, 32, 0.6), rgba(18, 8, 32, 0) 38%),
    linear-gradient(180deg, rgba(18, 8, 32, 0.65), rgba(18, 8, 32, 0) 26%, rgba(18, 8, 32, 0) 72%, rgba(18, 8, 32, 0.55)); }
.tp-root > * { position: relative; }
.tp-root svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.tp-root button { font-family: inherit; touch-action: manipulation; -webkit-appearance: none; appearance: none; }

.tp-head { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; min-height: 0; }
.tp-brand { display: flex; align-items: flex-start; gap: clamp(6px, 1.2vw, 18px); min-width: 0; }
.tp-brand .ic { width: clamp(30px, 8vh, 84px); height: clamp(30px, 8vh, 84px); color: #f5dc9a; flex: 0 0 auto;
  filter: drop-shadow(0 0 6px rgba(255, 220, 140, 0.45)); }
.tp-brand h1 { margin: 0; font-size: clamp(26px, 7.4vh, 70px); font-weight: 700; font-style: italic; line-height: 1;
  color: #fbf3df; text-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); }
.tp-brand p { margin: clamp(2px, 0.8vh, 8px) 0 0; font-size: clamp(11px, 2.3vh, 21px); color: #efe5d2; max-width: 28em; line-height: 1.2;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8); padding-bottom: clamp(3px, 1vh, 10px);
  border-bottom: 1px solid; border-image: linear-gradient(90deg, var(--gold-dim), var(--gold), rgba(232, 200, 119, 0)) 1; }
.tp-cur { display: flex; gap: clamp(6px, 1vw, 16px); flex: 0 0 auto; }
.tp-help { flex: 0 0 auto; margin: 0 0 0 auto; padding: 3px 10px; list-style: none; font-size: clamp(9px, 1.9vh, 16px); line-height: 1.2;
  white-space: nowrap; color: #efe5d2; background: rgba(30, 15, 46, 0.88); border: 1px solid var(--gold-dim); border-radius: 4px; }
@media (max-width: 900px) { .tp-brand p { display: none; } .tp-brand h1 { font-size: 18px; } }
.tp-pill { display: flex; align-items: center; gap: 0.45em; font-size: clamp(13px, 2.7vh, 23px); padding: 0.22em 1.1em 0.22em 0.5em;
  background: linear-gradient(180deg, rgba(42, 24, 58, 0.92), rgba(22, 12, 34, 0.92)); border: 1px solid var(--gold);
  border-radius: 999px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45); white-space: nowrap; }
.tp-pill svg { width: 1.25em; height: 1.25em; }
.tp-root svg.ic-faith { color: #ffd36b; fill: #ffd36b; stroke: #fff; stroke-width: 1.6; stroke-linejoin: round; }

.tp-nav { grid-column: 2; grid-row: 2 / 4; display: flex; flex-direction: column; gap: clamp(4px, 1.1vh, 12px); padding-top: clamp(14px, 4vh, 40px);
  min-height: 0; overflow: auto; scrollbar-width: none; }
.tp-nav::-webkit-scrollbar { display: none; }
.tp-tab { display: flex; align-items: center; gap: 0.55em; text-align: left; font-size: clamp(12px, 2.6vh, 21px); line-height: 1.1;
  color: #f3ecdf; padding: clamp(5px, 1.2vh, 12px) 0.7em; cursor: pointer;
  background: linear-gradient(90deg, rgba(44, 22, 64, 0.9), rgba(44, 22, 64, 0.45)); border: 1px solid var(--gold-dim);
  border-radius: 4px 999px 999px 4px; }
.tp-tab svg { width: 1.45em; height: 1.45em; flex: 0 0 auto; color: #e9dcc0; }
.tp-tab:hover { border-color: var(--gold); filter: brightness(1.15); }
.tp-tab.on { color: #2b1838; background: linear-gradient(180deg, #fbf1d8, #e7d2a6); border: 2px solid var(--gold);
  box-shadow: 0 0 12px rgba(255, 220, 150, 0.45); }
.tp-tab.on svg { color: #6b3f9a; }

.tp-panel { grid-column: 3; grid-row: 2; display: flex; flex-direction: column; min-height: 0; margin-top: clamp(16px, 4.6vh, 44px);
  background: rgba(30, 15, 46, 0.88); border: 2px solid #c9a55a; border-radius: 4px;
  box-shadow: inset 0 0 0 4px rgba(30, 15, 46, 0.9), inset 0 0 0 5px var(--gold-dim), 0 8px 30px rgba(0, 0, 0, 0.55); }
.tp-ptitle { position: absolute; top: 0; left: clamp(8px, 1.4vw, 22px); transform: translateY(-58%); display: flex; align-items: center;
  font-size: clamp(16px, 4.2vh, 38px); font-style: italic; color: #fbf3df; white-space: nowrap;
  padding: 0.12em 1.4em 0.12em 0.4em; background: linear-gradient(180deg, #33194c, #1d0e30); border: 1.5px solid var(--gold);
  clip-path: polygon(0 0, calc(100% - 0.9em) 0, 100% 50%, calc(100% - 0.9em) 100%, 0 100%); }
.tp-ptitle svg { width: 1.3em; height: 1.3em; margin-right: 0.35em; color: #ffd36b; fill: rgba(150, 80, 220, 0.7); }
/* flex: none: if the bar shrinks, the scroll list below overlaps its buttons and takes their taps (Nov 19). */
.tp-tools { display: flex; flex: none; justify-content: flex-end; gap: 6px; padding: clamp(6px, 1.4vh, 14px) clamp(8px, 1.2vw, 18px) 0; }
.tp-amt { -webkit-appearance: none; appearance: none; margin: 0; display: inline-flex; align-items: center; justify-content: center;
  min-width: 3.4em; height: 1.9em; line-height: 1; box-sizing: border-box; font-size: clamp(11px, 2.1vh, 18px); color: #f3ecdf;
  background: rgba(50, 28, 70, 0.9); border: 1px solid var(--gold-dim); border-radius: 3px; padding: 0 0.6em; cursor: pointer; }
.tp-amt.on { background: #6b4a14; border-color: var(--gold); }
.tp-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; scrollbar-width: none; overscroll-behavior: contain;
  padding: clamp(8px, 1.8vh, 18px) clamp(8px, 1.2vw, 18px) clamp(18px, 4vh, 40px); }
.tp-scroll::-webkit-scrollbar { display: none; }
/* Tabs with no amount bar: start the content below the title ribbon, which hangs into the panel. */
.tp-ptitle + .tp-scroll { padding-top: clamp(16px, 3.6vh, 36px); }
.tp-arrow { position: absolute; left: 50%; transform: translateX(-50%); width: clamp(26px, 5vh, 48px); height: clamp(20px, 4vh, 38px);
  padding: 2px 6px; border: 1px solid var(--gold-dim); border-radius: 999px; background: rgba(24, 11, 38, 0.92); color: var(--gold);
  cursor: pointer; display: none; z-index: 2; box-shadow: 0 0 8px rgba(0, 0, 0, 0.7); box-sizing: content-box; }
.tp-arrow svg { width: 100%; height: 100%; stroke-width: 2.4; }
.tp-arrow.show { display: block; }
.tp-arrow.up { top: clamp(4px, 1vh, 10px); } .tp-arrow.down { bottom: clamp(2px, 0.6vh, 8px); }
.tp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(190px, 17vw, 300px), 1fr)); gap: clamp(6px, 1.4vh, 14px) clamp(8px, 1.2vw, 18px); }
.tp-sub { grid-column: 1 / -1; margin: clamp(2px, 0.8vh, 8px) 0 0; font-size: clamp(11px, 2.1vh, 18px); color: #d9c9a6; letter-spacing: 0.04em;
  border-bottom: 1px solid var(--gold-dim); padding-bottom: 2px; }
/* Every card is the same size (director, Nov 19): one line of name, up to three lines of detail, the rest is empty space. */
.tp-card { box-sizing: border-box; height: 5.3em; font-size: clamp(13px, 2.3vh, 19px); display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-rows: 1.25em minmax(0, 1fr); column-gap: 0.6em; row-gap: 0.15em; align-items: start; text-align: left; color: #f3ecdf;
  padding: 0.45em 0.7em 0.45em 0.45em; -webkit-appearance: none; appearance: none; margin: 0;
  background: linear-gradient(180deg, rgba(64, 44, 74, 0.92), rgba(38, 24, 50, 0.95)); border: 1px solid var(--gold-dim); border-radius: 4px;
  box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.3); cursor: default; overflow: hidden; }
.tp-card.buy { border-color: var(--gold); cursor: pointer; }
.tp-card.buy:hover { box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.3), 0 0 10px rgba(255, 215, 130, 0.45); filter: brightness(1.12); }
.tp-card .ic { grid-row: 1 / 3; align-self: center; width: 3.3em; height: 3.3em; display: flex; align-items: center; justify-content: center;
  border: 1px solid var(--gold); border-radius: 3px; color: #efe3b8; background: radial-gradient(circle at 50% 40%, #4a4a2e, #24221a 75%); }
.tp-card .ic svg { width: 68%; height: 68%; }
.tp-card .nm { grid-column: 2 / 4; font-size: 1em; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tp-card .side { grid-column: 3; grid-row: 2; align-self: stretch; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; }
.tp-card .lv { font-size: 0.85em; line-height: 1.2; color: #efe5d2; white-space: nowrap; }
.tp-card .ds { font-size: 0.8em; color: #d6cbbd; line-height: 1.2; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3;
  overflow: hidden; }
/* Sockets and sigils say more than three short lines: these cards take the whole width, one per row, and show all of it. */
.tp-card.long { grid-column: 1 / -1; height: auto; min-height: 4.2em; grid-template-rows: auto minmax(0, 1fr); }
.tp-card.long .nm { white-space: normal; }
.tp-card.long .ds { display: block; overflow: visible; }
.tp-card .cost { display: flex; align-items: center; gap: 0.3em; font-size: 0.95em; color: #ffe7a8; white-space: nowrap; }
.tp-card .cost svg { width: 1.05em; height: 1.05em; color: #ffd36b; fill: #ffd36b; }
.tp-card:not(.buy) .cost { color: #a39a90; } .tp-card:not(.buy) .cost svg { color: #8d8478; fill: #8d8478; }
.tp-card.max .cost { color: #b9f0b0; }
/* ON vows */
.tp-card.on { border-color: #fbe3a0; background: rgba(120, 80, 170, 0.45); }
.tp-card.gained { opacity: 1; } .tp-card.gained .cost { color: #b9f0b0; font-size: 1.15em; } .tp-card.gained:disabled { color: inherit; }
.tp-rows { max-width: 34em; }
.tp-row { display: flex; justify-content: space-between; gap: 24px; font-size: clamp(13px, 2.4vh, 21px); padding: 3px 0; color: #d6cbbd;
  border-bottom: 1px solid rgba(232, 200, 119, 0.18); }
.tp-row .v { color: #fbf3df; } .tp-wide { font-size: clamp(12px, 2.2vh, 19px); color: #fbf3df; padding: 1px 0 4px 12px; }
.tp-result { font-size: clamp(18px, 4vh, 34px); font-style: italic; margin: 0 0 6px; } .tp-result.win { color: #b8f5b8; } .tp-result.lose { color: #ffb4a4; }
/* Reward juice (director Dec 1): rows slide in one after another, numbers count up, level-ups burst. Calm when the player prefers reduced motion. */
@keyframes tp-rowin { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }
@keyframes tp-titlein { 0% { opacity: 0; transform: scale(1.8); } 60% { opacity: 1; transform: scale(0.94); } 100% { transform: scale(1); } }
@keyframes tp-numpop { 0% { transform: scale(1); } 40% { transform: scale(1.35); color: #fff2b0; } 100% { transform: scale(1); } }
@keyframes tp-lvlin { 0% { opacity: 0; transform: scale(0.4); } 55% { opacity: 1; transform: scale(1.18); } 100% { transform: scale(1); } }
@keyframes tp-glow { 0%, 100% { box-shadow: 0 0 6px rgba(255, 226, 140, 0.35); } 50% { box-shadow: 0 0 18px rgba(255, 226, 140, 0.9); } }
@keyframes tp-spark { 0% { opacity: 1; transform: translate(0, 0) scale(1); } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(0.2); } }
.tp-fx .tp-row, .tp-fx .tp-wide { animation: tp-rowin 0.35s ease-out backwards; animation-delay: var(--d, 0s); }
.tp-fx .tp-result { animation: tp-titlein 0.55s ease-out; }
.tp-row .v.pop { display: inline-block; animation: tp-numpop 0.35s ease-out; }
.tp-wide.lvl { position: relative; display: inline-block; margin: 4px 0 8px 0; padding: 3px 14px; font-size: clamp(14px, 2.9vh, 24px); font-style: italic; color: #2a1608; background: linear-gradient(#fbe3a0, #e8c877); border: 1px solid #fff2b0; border-radius: 4px; animation: tp-lvlin 0.5s ease-out backwards, tp-glow 1.4s ease-in-out 0.5s infinite; animation-delay: var(--d, 0s), calc(var(--d, 0s) + 0.5s); }
.tp-wide.lvl i { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px; border-radius: 50%; background: #fff2b0; pointer-events: none; opacity: 0; animation: tp-spark 0.9s ease-out; animation-delay: calc(var(--d, 0s) + 0.35s); animation-fill-mode: backwards; }
@media (prefers-reduced-motion: reduce) { .tp-fx .tp-row, .tp-fx .tp-wide, .tp-fx .tp-result, .tp-row .v.pop, .tp-wide.lvl, .tp-wide.lvl i { animation: none; } }
.tp-empty { font-size: clamp(13px, 2.5vh, 21px); color: #d6cbbd; }
.tp-set { display: flex; flex-direction: column; gap: clamp(10px, 2.4vh, 22px); font-size: clamp(13px, 2.5vh, 21px); }
.tp-set label { display: flex; align-items: center; gap: 12px; }
.tp-set input[type=range] { width: clamp(120px, 24vw, 320px); accent-color: #e8c877; }
.tp-danger { align-self: flex-start; font-size: clamp(12px, 2.3vh, 19px); color: #fbe9e4; background: #4f1414; border: 1px solid #e0907c;
  border-radius: 4px; padding: 0.4em 1em; cursor: pointer; }
.tp-danger.armed { background: #9a1a1a; border-color: #ffc0b0; }

.tp-foot { grid-column: 3; grid-row: 3; display: flex; justify-content: flex-end; align-items: center; min-height: 0; }
.tp-go { display: flex; align-items: center; gap: 0.45em; font-size: clamp(16px, 4.4vh, 40px); color: #2a1608; cursor: pointer;
  padding: 0.25em 1.6em; border: 2px solid #fbe3a0; background: linear-gradient(180deg, #fff4cc, #ecc672 55%, #b98a35);
  clip-path: polygon(0.7em 0, calc(100% - 0.7em) 0, 100% 50%, calc(100% - 0.7em) 100%, 0.7em 100%, 0 50%);
  filter: drop-shadow(0 0 10px rgba(255, 210, 120, 0.5)); }
.tp-go:hover { filter: drop-shadow(0 0 16px rgba(255, 220, 140, 0.8)) brightness(1.06); }
.tp-go svg { width: 1.1em; height: 1.1em; color: #5a2f8a; stroke-width: 2.2; }
.tp-go .chev { font-size: 1.1em; line-height: 1; }
/* Heroes tab: the empty first column closes so the larger frame fits, and the party bar takes the footer row (director, Nov 19). */
.tp-root { transition: grid-template-columns 0.38s ease, grid-template-rows 0.38s ease; }
.tp-root.wide { --foot: clamp(62px, 21vh, 190px); grid-template-columns: 0px var(--nav) minmax(0, 1fr); }
.tp-root.wide .tp-nav { grid-row: 2; }
@media (prefers-reduced-motion: reduce) { .tp-root { transition: none; } }
.hr-wrap { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.15fr) minmax(0, 1fr); gap: clamp(8px, 1.4vw, 22px);
  align-items: start; font-size: clamp(12px, 2.3vh, 19px); }
.hr-box { background: linear-gradient(180deg, rgba(64, 44, 74, 0.7), rgba(30, 18, 42, 0.85)); border: 1px solid var(--gold-dim);
  border-radius: 4px; box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.3); }
/* The art frame fills the panel's visible height (and stays in view while the other columns scroll). */
.tp-scroll.heroes { container-type: size; }
.hr-art { position: sticky; top: 0; height: max(140px, calc(100cqh - clamp(16px, 3.6vh, 36px) - clamp(18px, 4vh, 40px))); overflow: hidden;
  background: radial-gradient(ellipse at 45% 30%, rgba(190, 140, 255, 0.22), rgba(40, 20, 60, 0) 65%); }
/* The large illustration from the character sheet, as in the mockup: no frame, head kept in view, the bottom fading into the panel. */
.hr-art .fig { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 0;
  -webkit-mask-image: linear-gradient(180deg, #000 78%, transparent); mask-image: linear-gradient(180deg, #000 78%, transparent);
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.5)); pointer-events: none; user-select: none; }
.hr-art.locked .fig { filter: grayscale(0.85) brightness(0.6); }
.hr-tok { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; border-radius: 50%; color: #fff8e6;
  font-weight: 700; border: 2px solid #f1d58c; box-shadow: 0 0 10px rgba(0, 0, 0, 0.6), inset 0 -0.15em 0.3em rgba(0, 0, 0, 0.35);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8); line-height: 1; }
.hr-card { padding: 0.6em 0.8em; display: flex; flex-direction: column; gap: 0.25em; }
.hr-card h2 { margin: 0; font-size: 1.5em; font-style: italic; color: #fbf3df; line-height: 1.1; }
.hr-role { color: #e7d6ae; font-size: 0.9em; }
.hr-xp { color: #fbf3df; font-size: 0.85em; margin-top: 0.15em; }
.hr-xpbar { height: 0.55em; border: 1px solid var(--gold-dim); background: rgba(0, 0, 0, 0.45); border-radius: 2px; overflow: hidden; }
.hr-xpfill { height: 100%; background: linear-gradient(180deg, #b78cf0, #6b3f9a); }
.hr-cap { color: #b8a98f; font-size: 0.72em; border-bottom: 1px solid var(--gold-dim); padding-bottom: 0.3em; margin-bottom: 0.1em; }
.hr-stat { display: grid; grid-template-columns: 1.3em minmax(0, 1fr) auto; align-items: center; gap: 0.5em; padding: 0.12em 0;
  border-bottom: 1px solid rgba(232, 200, 119, 0.14); }
.hr-stat svg { width: 1.2em; height: 1.2em; color: #e8c877; }
.hr-stat .v { color: #fbf3df; } .hr-stat.locked .v { color: #8f8578; font-style: italic; }
.hr-card h4, .hr-list h4 { margin: 0.45em 0 0.1em; font-size: 0.85em; font-weight: 400; letter-spacing: 0.06em; color: #d9c9a6; }
.hr-skill { font-size: 0.82em; line-height: 1.25; padding: 0.15em 0; }
.hr-skill b { color: #fbf3df; font-weight: 700; } .hr-skill .k { color: #c9b27a; font-size: 0.85em; margin-left: 0.4em; }
.hr-skill div { color: #d6cbbd; }
.hr-promo { margin-top: 0.3em; display: flex; flex-direction: column; gap: 0.3em; }
.hr-br { font-size: 0.82em; line-height: 1.25; padding: 0.35em 0.5em; border: 1px solid var(--gold-dim); border-radius: 3px; background: rgba(0, 0, 0, 0.3); text-align: left; color: #d6cbbd; }
.hr-br b { color: #fbf3df; } .hr-br.chosen { border-color: #fbe3a0; background: rgba(120, 80, 170, 0.35); }
.hr-br.locked { opacity: 0.7; } button.hr-br { cursor: pointer; } button.hr-br:hover:not(:disabled) { border-color: #fbe3a0; } button.hr-br:disabled { cursor: default; }
.hr-act { align-self: stretch; margin-top: 0.5em; font-size: 1em; padding: 0.35em 0.8em; cursor: pointer; color: #2a1608; border: 1px solid #fbe3a0;
  border-radius: 3px; background: linear-gradient(180deg, #fff4cc, #ecc672 55%, #b98a35); }
.hr-act.rem { color: #fbe9e4; background: #4f2a3a; border-color: #e0a0a0; }
.hr-act:disabled { cursor: default; color: #a39a90; background: rgba(50, 36, 60, 0.9); border-color: var(--gold-dim); }
.hr-list { padding: 0.2em 0.6em 0.6em; }
.hr-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5em; }
.hr-tile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.25em; padding: 0.4em 0.2em 0.3em; margin: 0;
  font-size: 0.85em; color: #f3ecdf; cursor: pointer; background: rgba(40, 24, 54, 0.85); border: 1px solid var(--gold-dim); border-radius: 4px; }
.hr-tile .hr-tok { width: 72%; font-size: 1.5em; }
.hr-tile .nm { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hr-tile.on { border: 2px solid var(--gold); box-shadow: 0 0 10px rgba(255, 220, 150, 0.5); background: rgba(80, 56, 96, 0.9); }
.hr-tile.locked .hr-tok { filter: grayscale(1) brightness(0.55); } .hr-tile.locked .nm { color: #9a9086; }
.hr-tile .lk { position: absolute; top: 30%; width: 1.6em; height: 1.6em; color: #e8dcc0; }
.hr-tile .in { position: absolute; top: 0.2em; right: 0.25em; min-width: 1.3em; height: 1.3em; border-radius: 50%; font-size: 0.8em;
  display: flex; align-items: center; justify-content: center; color: #2a1608; background: #ecc672; border: 1px solid #fbe3a0; }
.tp-party { grid-column: 2 / -1; grid-row: 3; display: flex; align-items: center; gap: clamp(8px, 1.6vw, 26px); min-height: 0; box-sizing: border-box;
  margin-top: clamp(4px, 1.2vh, 12px); padding: clamp(3px, 0.8vh, 10px) clamp(8px, 1.4vw, 22px); font-size: clamp(11px, 2.2vh, 19px);
  background: rgba(30, 15, 46, 0.88); border: 2px solid #c9a55a; border-radius: 4px;
  box-shadow: inset 0 0 0 3px rgba(30, 15, 46, 0.9), inset 0 0 0 4px var(--gold-dim), 0 6px 22px rgba(0, 0, 0, 0.5); }
.pt-words { min-width: 8.5em; flex: 0 1 auto; }
.pt-words h3 { margin: 0; font-size: 1.25em; font-style: italic; font-weight: 400; color: #fbf3df; }
.pt-words p { margin: 0.1em 0 0; color: #d6cbbd; font-size: 0.85em; }
/* Fixed sizes, no aspect-ratio with a % height: iOS Safari collapsed those slots and the buttons slid under them (director, Nov 20). */
.pt-slots { display: flex; gap: clamp(4px, 0.8vw, 14px); align-items: center; flex: none; }
.pt-slot { --h: clamp(50px, 18vh, 150px); position: relative; flex: none; width: min(calc(var(--h) * 1.3), 10.5vw); height: var(--h); box-sizing: border-box;
  margin: 0; padding: 0; border: 0; background: none; cursor: pointer; }
.pt-slot .ring { position: absolute; left: 8%; right: 8%; bottom: 4%; height: 28%; border-radius: 50%; border: 2px solid rgba(190, 120, 255, 0.85);
  background: radial-gradient(ellipse, rgba(170, 90, 255, 0.55), rgba(60, 20, 100, 0.2) 70%); box-shadow: 0 0 10px rgba(170, 90, 255, 0.6); }
.pt-slot.empty .ring { border: 1px dashed var(--gold-dim); background: rgba(30, 18, 42, 0.5); box-shadow: none; }
/* The chibi pixel sprites: drawn with hard pixels, feet on the ring. */
.pt-slot .spr { position: absolute; left: 50%; bottom: 13%; transform: translateX(-50%); image-rendering: pixelated; pointer-events: none; }
.pt-slot .n { position: absolute; left: 50%; bottom: -0.35em; transform: translateX(-50%); font-size: 0.8em; color: #2a1608; background: #ecc672;
  border: 1px solid #fbe3a0; border-radius: 50%; width: 1.4em; height: 1.4em; display: flex; align-items: center; justify-content: center; }
.pt-slot .plus { position: absolute; left: 0; right: 0; top: 18%; text-align: center; color: var(--gold-dim); font-size: 1.6em; }
.pt-btn { font-size: 0.95em; padding: 0.35em 0.9em; cursor: pointer; color: #f3ecdf; background: rgba(60, 36, 84, 0.95); border: 1px solid var(--gold);
  border-radius: 3px; white-space: nowrap; }
/* Above the slots: a long weapon drawn out of a sprite passes behind the buttons, not over their labels. */
.pt-btns { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 0.3em; flex: none; }
.tp-party .tp-go { margin-left: auto; font-size: clamp(14px, 3.4vh, 32px); flex: none; }
.tp-go:disabled { filter: grayscale(0.85) brightness(0.7); cursor: default; }
.pt-slot.locked { cursor: default; opacity: 0.8; }
.pt-slot.locked svg { position: absolute; left: 50%; top: 14%; transform: translateX(-50%); width: 28%; height: auto; color: var(--gold-dim); }
.pt-slot .req { position: absolute; left: 0; right: 0; top: 46%; text-align: center; font-size: 0.72em; color: #d6cbbd; }
.nb-wrap { display: flex; flex-direction: column; gap: 0.5em; margin-bottom: 0.8em; font-size: clamp(12px, 2.3vh, 19px); }
.nb-flash { padding: 0.45em 0.8em; color: #1c3a1e; background: linear-gradient(180deg, #d9f5c8, #a9dc93); border: 1px solid #e8ffd8; border-radius: 4px; }
.tp-root > .nb-pop { position: absolute; z-index: 40; top: clamp(6px, 2vh, 18px); left: 50%; transform: translateX(-50%); width: min(620px, 94vw);
  font-size: clamp(12px, 2.3vh, 19px); filter: drop-shadow(0 6px 18px rgba(0, 0, 0, 0.6)); }
.tp-root > .nb-pop.fresh { animation: nb-pop-in 0.22s ease-out; }
.tp-root > .nb-pop.folded { width: auto; }
@keyframes nb-pop-in { from { opacity: 0; transform: translate(-50%, -12px); } to { opacity: 1; transform: translate(-50%, 0); } }
.nb-pop .nb-train { position: relative; }
.nb-hide { position: absolute; top: 0.5em; right: 0.6em; font-size: 0.8em; padding: 0.15em 0.7em; cursor: pointer; color: #f3ecdf; background: rgba(40, 22, 58, 0.95); border: 1px solid var(--gold-dim); border-radius: 3px; }
.nb-unfold { font-size: 0.9em; padding: 0.3em 1em; cursor: pointer; color: #2a1608; background: linear-gradient(180deg, #f6dc94, #d9ae4f); border: 1px solid #fbe3a0; border-radius: 0 0 6px 6px; }
.nb-train { padding: 0.7em 0.9em; background: rgba(60, 34, 86, 0.95); border: 1.5px solid var(--gold); border-radius: 4px; }
.nb-train h3 { margin: 0 4.5em 0.3em 0; font-style: italic; font-weight: 400; color: #fbf3df; font-size: 1.3em; }
.nb-train p { margin: 0 0 0.6em; color: #e8dcc6; line-height: 1.3; }
.nb-btns { display: flex; gap: 0.6em; flex-wrap: wrap; }
.nb-steps { margin: 0 0 0.6em; padding-left: 1.4em; color: #e8dcc6; line-height: 1.45; }
.nb-steps li.done { color: #a9e39a; }
.nb-link { margin-left: 0.6em; font-size: 0.85em; padding: 0.1em 0.6em; cursor: pointer; color: #2a1608; background: #f6dc94; border: 1px solid #fbe3a0; border-radius: 3px; }
.nb-go:disabled { opacity: 0.5; cursor: default; filter: grayscale(0.6); }
.nb-go, .nb-skip, .nb-ok, .rc-btn, .rc-draw { font-size: 1em; padding: 0.35em 0.9em; cursor: pointer; border-radius: 3px; }
.nb-go, .rc-draw, .rc-btn { color: #2a1608; background: linear-gradient(180deg, #f6dc94, #d9ae4f); border: 1px solid #fbe3a0; }
.nb-skip, .nb-ok { color: #f3ecdf; background: rgba(60, 36, 84, 0.95); border: 1px solid var(--gold-dim); }
.nb-skip.armed, .rc-btn.armed, .rc-draw.armed { color: #fff; background: #8a5a12; border-color: #ffe08a; }
.rc-btn:disabled, .rc-draw:disabled { cursor: default; color: #a39a90; background: rgba(50, 36, 60, 0.9); border-color: var(--gold-dim); }
.nb-note { display: flex; align-items: center; justify-content: space-between; gap: 0.8em; padding: 0.45em 0.8em; color: #fbf3df;
  background: rgba(90, 60, 20, 0.92); border: 1px solid var(--gold); border-radius: 4px; }
.rc-wrap { display: flex; flex-direction: column; gap: 0.6em; font-size: clamp(12px, 2.2vh, 18px); }
.rc-head { display: flex; flex-wrap: wrap; gap: 0.5em; }
.rc-stat { padding: 0.25em 0.7em; background: rgba(50, 28, 70, 0.9); border: 1px solid var(--gold-dim); border-radius: 999px; color: #f3ecdf; }
.rc-help { margin: 0; color: #d6cbbd; line-height: 1.3; }
.rc-draw { align-self: flex-start; font-size: 1.15em; }
.rc-offer, .rc-all { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15em), 1fr)); gap: 0.5em; }
.rc-card { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.3em 0.6em; align-items: start; padding: 0.5em;
  background: rgba(44, 24, 62, 0.92); border: 1px solid var(--gold-dim); border-radius: 4px; }
.rc-card.offer { border: 2px solid var(--gold); box-shadow: 0 0 10px rgba(255, 220, 150, 0.35); }
.rc-card.owned { opacity: 0.7; } .rc-card.locked { opacity: 0.55; }
.rc-face { width: 3.4em; height: 3.4em; border-radius: 50%; border: 1px solid var(--gold-dim); grid-row: span 2; }
.rc-words b { color: #fbf3df; } .rc-cls { margin-left: 0.5em; color: #e8c877; font-size: 0.85em; }
.rc-pas { color: #d6cbbd; font-size: 0.85em; line-height: 1.25; margin-top: 0.15em; }
.rc-card .rc-btn, .rc-card .rc-tag { grid-column: 1 / -1; justify-self: stretch; text-align: center; }
.rc-tag { font-size: 0.85em; color: #bfb4a6; padding: 0.25em; }
@media (max-width: 900px) { .pt-words p { display: none; } }
@media (max-width: 700px) { .hr-wrap { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); } .hr-art { display: none; } }
@media (max-height: 480px) { .tp-brand p { max-width: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
@media (max-width: 640px) { .tp-cur { flex-direction: column; align-items: flex-end; gap: 4px; } }
`;

// 24x24 line icons.
const kIcon: Record<string, string> = {
  temple: 'M12 1.5v3M10.5 3h3M5 10l7-5.5L19 10M4 10h16v2H4zM6.5 12v7M10 12v7M14 12v7M17.5 12v7M3 19h18v3H3z',
  blessing: 'M12 2l2.4 6.6L21 7l-4.6 5L21 17l-6.6-1.6L12 22l-2.4-6.6L3 17l4.6-5L3 7l6.6 1.6z',
  report: 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4',
  heroes: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11a2.5 2.5 0 100-5.5M17.5 14c2.2.6 3.5 3 3.5 6',
  equipment: 'M3 10h18v10H3zM3 10l2.5-5h13L21 10M10 13h4v3h-4z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  faith: 'M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z',
  sword: 'M14.5 3H21v6.5L10 20.5 6.5 17 17.5 6M5 15l4 4M3 21l3-3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10zM12 9v6M9 12h6',
  burst: 'M12 2l1.6 6.2L19 5l-3.2 5.4L22 12l-6.2 1.6L19 19l-5.4-3.2L12 22l-1.6-6.2L5 19l3.2-5.4L2 12l6.2-1.6L5 5l5.4 3.2z',
  speed: 'M3 16c4-1 8-4 10-10M7 19c4-1.5 9-5 12-12M13 20c3-1.5 6-4 8-8',
  flame: 'M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8 0 4 3 7 7 7z',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 017 0V11M12 15v2',
  crystal: 'M12 2l5 6-5 14-5-14zM7 8h10M12 2v20',
  chest: 'M3 10h18v10H3zM3 10l2.5-5h13L21 10M10 13h4v3h-4z',
  hero: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8',
  down: 'M6 5l6 6 6-6M6 12l6 6 6-6',
  up: 'M6 19l6-6 6 6M6 12l6-6 6 6',
  swords: 'M4 4l11 11M15 15l-2 3 4 4 2-2-3-3M20 4L9 15M9 15l2 3-4 4-2-2 3-3',
};

function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ic-${name}`);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', kIcon[name] ?? kIcon.blessing);
  svg.appendChild(p);
  return svg;
}

/** The report that last played its reward animation (the tab can be rebuilt many times; the show runs once per report). */
let lastPlayed = '';   // the report is rebuilt as a new object after every purchase, so it is matched by its content
const kCalm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Counts the number in a report value up from zero ("12", "+340 each", "1,204") over about a second, then gives it a pop. */
function countUp(span: HTMLElement, text: string, delaySeconds: number): void {
  const m = /^(\D*)([\d,]+)(\D*)$/.exec(text);
  if (!m || kCalm) return;
  const target = Number(m[2].replace(/,/g, ''));
  if (!(target > 0)) return;
  const grouped = m[2].includes(',');
  const show = (n: number): string => m[1] + (grouped ? Math.round(n).toLocaleString('en-US') : String(Math.round(n))) + m[3];
  span.textContent = show(0);
  const start = performance.now() + delaySeconds * 1000, ms = Math.min(1400, 450 + target * 6);
  const tick = (now: number): void => {
    if (!span.isConnected && now > start + 50) return;
    const k = Math.min(1, Math.max(0, (now - start) / ms));
    span.textContent = show(target * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(tick);
    else { span.textContent = text; span.classList.add('pop'); }
  };
  requestAnimationFrame(tick);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function btn(cls: string, onClick: () => void, ...kids: (Node | string)[]): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  b.append(...kids);
  b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(); });
  return b;
}

let styled = false;
function ensureStyle(): void {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = kCss + kReportCss;
  document.head.appendChild(s);
}

const kTabs: { id: TempleTab; label: string; icon: string; title: string }[] = [
  { id: 'heroes', label: 'Heroes', icon: 'heroes', title: 'Heroes' },
  { id: 'recruit', label: 'Recruit', icon: 'hero', title: 'Recruit: grow the company' },
  { id: 'equipment', label: 'Equipment', icon: 'equipment', title: 'Equipment' },
  { id: 'sanctum', label: 'Sanctum', icon: 'blessing', title: 'Sanctum: spend Faith on how expeditions begin' },
  { id: 'vows', label: 'Vows', icon: 'flame', title: 'Vows: a harder expedition pays more' },
  { id: 'report', label: 'Expedition Report', icon: 'report', title: 'Expedition Report' },
  { id: 'settings', label: 'Settings', icon: 'settings', title: 'Settings' },
];

function itemIcon(it: TempleItem): string {
  const l = it.label.toLowerCase();
  if (it.id.startsWith('Stat:')) return 'lock';
  if (it.id.startsWith('Vow:')) return it.locked ? 'lock' : 'flame';
  if (it.id.startsWith('Essence:')) return 'crystal';
  if (it.id.startsWith('Sanctum:')) return 'blessing';
  if (l.includes('weapon')) return 'sword';
  if (l.includes('armor') || l.includes('defense')) return 'shield';
  if (l.includes('health') || l.includes('heal')) return 'heart';
  if (l.includes('attack speed') || l.includes('speed')) return 'speed';
  if (l.includes('damage') || l.includes('crit')) return 'burst';
  if (l.includes('essence')) return 'crystal';
  if (l.includes('faith')) return 'faith';
  if (l.includes('spirit')) return 'blessing';
  return 'chest';
}

function itemCard(it: TempleItem, buy: (id: string) => void): HTMLButtonElement {
  const unlock = it.maxLevel <= 1;
  const b = el('button', `tp-card${it.canBuy ? ' buy' : ''}${it.maxed ? ' max' : ''}${unlock ? ' unlock' : ''}${it.gained ? ' gained' : ''}${it.column === 5 || it.column === 6 ? ' long' : ''}`);
  b.type = 'button';
  const ic = el('span', 'ic');
  ic.appendChild(icon(itemIcon(it)));
  const cost = el('span', 'cost');
  if (it.action !== undefined) cost.textContent = it.action;
  else if (it.on !== undefined) cost.textContent = it.locked ? it.locked : it.on ? 'ON' : 'OFF';
  else if (it.gained) cost.textContent = `+${it.level}`;
  else if (it.maxed) cost.textContent = unlock ? 'Owned' : 'MAX';
  else cost.append(icon('faith'), formatCount(it.cost));
  b.title = `${it.label}: ${it.detail}`;   // the full text when the card cuts it short
  const side = el('span', 'side');
  side.append(el('span', 'lv', it.action !== undefined || unlock || it.gained ? '' : `Lv ${it.level}/${it.maxLevel}`), cost);
  if (it.on) b.classList.add('buy', 'on');
  b.append(ic, el('span', 'nm', it.label), el('span', 'ds', it.detail), side);
  if (it.canBuy) b.addEventListener('click', (ev) => { ev.stopPropagation(); buy(it.id); });
  else b.disabled = true;
  return b;
}

export interface BuiltTemple {
  root: HTMLElement;
  scroller: HTMLElement;
  /** Shows or hides the up and down arrows for the scroll position. */
  refreshArrows: () => void;
  /** Call once the page is in the document: slides into or out of the wide Heroes layout when it changed. */
  settle: () => void;
}

/** The Temple background on its own element. It stays in place while the page above it is rebuilt (tab, purchase), because a new
 *  element with the image flashes its dark fallback colour for a frame on iOS before the image paints (director, Nov 19). */
export function buildTempleBackdrop(bg: string, fallbackBg: string, astra: string): HTMLElement {
  ensureStyle();
  const back = el('div', 'tp-bg');
  back.style.backgroundImage = `url("${bg}"), url("${fallbackBg}")`;   // the office; the old temple picture shows only if the office file is missing
  // Astra stands to the left as her own transparent layer (director Nov 30), above the office and below the page.
  const img = document.createElement('img');
  img.className = 'tp-astra';
  img.alt = '';
  img.draggable = false;
  img.src = astra;
  img.onerror = () => img.remove();
  back.appendChild(img);
  return back;
}

/** Builds the Temple page (everything above the background; see buildTempleBackdrop). */
export function buildTemple(v: TempleView, a: TempleActions): BuiltTemple {
  ensureStyle();
  const wide = v.tab === 'heroes';
  const root = el('div', `tp-root${v.wasWide ? ' wide' : ''}`);

  // Title and currencies.
  const head = el('div', 'tp-head');
  const brand = el('div', 'tp-brand');
  const bic = el('span', 'ic');
  bic.appendChild(icon('temple'));
  const words = el('div');
  words.append(el('h1', '', 'Hero Training Department'), el('p', '', 'Train your heroes and prepare your next expedition.'));
  brand.append(bic, words);
  const cur = el('div', 'tp-cur');
  const faith = el('div', 'tp-pill faith');
  faith.append(icon('faith'), `Faith ${formatCount(v.snapshot.essence)}`);
  cur.append(faith);
  const help = el('ul', 'tp-help');
  help.setAttribute('aria-label', 'How to play');
  for (const line of kHowToPlayLines) help.appendChild(el('li', '', line));
  head.append(brand, help, cur);

  // Tabs.
  const nav = el('nav', 'tp-nav');
  for (const t of kTabs) if (t.id !== 'recruit' || v.recruit?.valid) nav.appendChild(btn(`tp-tab${t.id === v.tab ? ' on' : ''}`, () => a.tab(t.id), icon(t.icon), t.label));

  // The framed panel.
  const panel = el('section', 'tp-panel');
  const title = el('div', 'tp-ptitle');
  title.append(icon('blessing'), kTabs.find((t) => t.id === v.tab)?.title ?? '');
  panel.appendChild(title);
  const scroller = el('div', `tp-scroll${wide ? ' heroes' : ''}`);
  const top = officeBanners(v, a);
  if (top) scroller.appendChild(top);
  scroller.appendChild(tabBody(v, a));
  panel.appendChild(scroller);
  const up = btn('tp-arrow up', () => scroller.scrollBy({ top: -scroller.clientHeight * 0.8, behavior: 'smooth' }), icon('up'));
  const down = btn('tp-arrow down', () => scroller.scrollBy({ top: scroller.clientHeight * 0.8, behavior: 'smooth' }), icon('down'));
  up.setAttribute('aria-label', 'Scroll up');
  down.setAttribute('aria-label', 'Scroll down');
  panel.append(up, down);
  const refreshArrows = (): void => {
    const top = scroller.scrollTop;
    const more = scroller.scrollHeight - scroller.clientHeight - top;
    up.classList.toggle('show', top > 2);
    down.classList.toggle('show', more > 2);
  };
  scroller.addEventListener('scroll', refreshArrows, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refreshArrows).observe(scroller);

  // Begin Expedition (in the party bar on the Heroes tab).
  const foot = wide ? partyBar(v, a) : el('div', 'tp-foot');
  if (!wide) foot.appendChild(goButton(a, stage(v) !== 2 || ready2(v), goLabel(v)));

  root.append(head, nav, panel, foot);
  const pop = trainingPopup(v, a);
  if (pop) root.appendChild(pop);
  const settle = (): void => {
    if (v.wasWide === wide) return;
    void root.offsetWidth;   // lay out the old layout first, so the change animates
    root.classList.toggle('wide', wide);
  };
  return { root, scroller, refreshArrows, settle };
}

/** Training 1 is next: the party is fixed. */
const training = (v: TempleView): boolean => stage(v) === 1;
/** The Training the next expedition is (1, 2, or 0 when Training is over). */
const stage = (v: TempleView): 0 | 1 | 2 => (v.recruit?.valid ? v.recruit.trainingStage : 0);
/** Training 2 may begin: the party shown holds a hero who was not in Training 1. */
const ready2 = (v: TempleView): boolean => v.party.some((h) => !kProgression.tutorialParty.includes(h));
const goLabel = (v: TempleView): string => (stage(v) === 1 ? 'Begin Training' : stage(v) === 2 ? 'Begin Training 2' : 'Begin Expedition');
/** The heroes who joined after Training 1 (the starters outside the Training party), by name. */
const newFaces = (v: TempleView): string[] => v.heroes.filter((h) => h.owned && !kProgression.tutorialParty.includes(h.className)).map((h) => h.label);
const orList = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
const slotsOf = (v: TempleView): number => (v.recruit?.valid ? v.recruit.slots : kActiveSlots);

const kNoticeText: Record<string, string> = {
  tutorial: 'Training complete! Your free recruit is waiting: visit the Recruit tab and use your permit to hire a new hero.',
  permit: 'You earned a recruitment permit from your expeditions. Spend it in the Recruit tab.',
  slot4: 'A fourth party slot is open for good. Bring four heroes on every expedition from now on.',
};

/** The Training card floats over the Office as a pop-up (director Dec 10) instead of pushing the page down. Hide folds it into a small
 *  tab at the top that brings it back; the choice lasts until the Training changes (UI state only, not saved). */
let trainPopHidden = 0;
/** The Training card last drawn (the Office redraws after every action: the card slides in only when it first appears). */
let trainPopShown = 0;
function popWrap(card: HTMLElement, stage: number, redraw: () => void): HTMLElement {
  const wrap = el('div', `nb-pop${trainPopShown === stage ? '' : ' fresh'}`);
  trainPopShown = stage;
  if (trainPopHidden === stage) {
    wrap.classList.add('folded');
    wrap.appendChild(btn('nb-unfold', () => { trainPopHidden = 0; redraw(); }, stage === 2 ? 'Training 2: show the steps' : 'Training: show'));
    return wrap;
  }
  const hide = btn('nb-hide', () => { trainPopHidden = stage; redraw(); }, 'Hide');
  hide.setAttribute('aria-label', 'Hide the Training card');
  card.prepend(hide);
  wrap.appendChild(card);
  return wrap;
}
/** The Training card for the next expedition (Training 1 welcome or Training 2 steps), or undefined once Training is over. */
function trainingPopup(v: TempleView, a: TempleActions): HTMLElement | undefined {
  const r = v.recruit;
  const redraw = (): void => a.pickHero(v.heroPick);   // the same page again (picking the hero already picked changes nothing)
  if (r?.valid && r.trainingStage === 1) {
    const card = el('div', 'nb-train');
    card.append(el('h3', '', 'Welcome to the Company'),
      el('p', '', 'Your first expedition is Training: five short rooms with Bram, Elowen and Liriel that teach placement, enemy targets, protecting your Caster, choosing targets, buffs and finishing a run. A lost fight can be retried. Finishing it brings two more heroes into the company.'));
    const row = el('div', 'nb-btns');
    row.append(btn('nb-go', a.newRun, 'Begin Training'),
      btn(`nb-skip${v.armed === 'SkipTraining' ? ' armed' : ''}`, () => a.confirm('SkipTraining', 'Training skipped. Recruitment is open and your first permit is granted.'),
        v.armed === 'SkipTraining' ? 'Tap again to skip Training' : 'Skip Training'));
    card.appendChild(row);
    return popWrap(card, 1, redraw);
  }
  if (r?.valid && r.trainingStage === 2) return popWrap(training2Card(v, a), 2, redraw);
  trainPopShown = 0;
  return undefined;
}

/** Saved notices and the last action's feedback, over every tab. */
function officeBanners(v: TempleView, a: TempleActions): HTMLElement | undefined {
  const r = v.recruit;
  const box = el('div', 'nb-wrap');
  if (v.flash) box.appendChild(el('div', 'nb-flash', v.flash));
  for (const n of r?.notices ?? []) {
    const note = el('div', 'nb-note');
    note.append(el('span', '', kNoticeText[n] ?? n), btn('nb-ok', () => a.buy(`Notice:${n}`), 'OK'));
    box.appendChild(note);
  }
  return box.childElementCount > 0 ? box : undefined;
}

/** Training 2's guide (director Dec 9): change the party in the Heroes tab, then a short expedition. Each step ticks off as it is done. */
function training2Card(v: TempleView, a: TempleActions): HTMLElement {
  const names = newFaces(v), faces = orList(names);
  const joined = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const card = el('div', 'nb-train');
  card.append(el('h3', '', 'Training 2: Change Your Party'),
    el('p', '', `${joined || 'New heroes'} joined the company. Swap one into your party, then take them on a short three-room expedition. Finishing it ends Training and brings your free recruit.`));
  const onHeroes = v.tab === 'heroes', ready = ready2(v);
  const steps: [string, boolean, (() => void) | undefined][] = [
    ['Open the Heroes tab', onHeroes || ready, onHeroes ? undefined : () => a.tab('heroes')],
    ['Remove a hero from the party (tap their slot, then Remove from Party)', ready || (onHeroes && v.party.length < slotsOf(v)), undefined],
    [`Add ${faces || 'a new hero'} (pick them, then Add to Party)`, ready, undefined],
  ];
  const list = el('ol', 'nb-steps');
  for (const [text, done, go] of steps) {
    const li = el('li', done ? 'done' : '', `${done ? '✓ ' : ''}${text}`);
    if (go && !done) li.appendChild(btn('nb-link', go, 'Go'));
    list.appendChild(li);
  }
  card.appendChild(list);
  const row = el('div', 'nb-btns');
  const go = btn('nb-go', () => { if (ready) a.newRun(); }, ready ? 'Begin Training 2' : 'Change the party first');
  go.disabled = !ready;
  row.append(go,
    btn(`nb-skip${v.armed === 'SkipTraining' ? ' armed' : ''}`, () => a.confirm('SkipTraining', 'Training skipped. Recruitment is open and your free recruit is waiting.'),
      v.armed === 'SkipTraining' ? 'Tap again to skip Training' : 'Skip Training'));
  card.appendChild(row);
  return card;
}

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;

function recruitTile(c: RecruitCard, v: TempleView, a: TempleActions, inOffer: boolean): HTMLElement {
  const r = v.recruit!;
  const card = el('div', `rc-card ${c.state}${inOffer ? ' offer' : ''}`);
  const face = el('span', 'rc-face');
  face.style.background = `url("${heroArt(heroArtId(c.id, v.heroes.find((h) => h.className === c.id)?.promotion.chosen ?? ''), 'face')}") center / cover no-repeat, #3a2a4a`;
  face.setAttribute('aria-hidden', 'true');
  const words = el('div', 'rc-words');
  words.append(el('b', '', c.name), el('span', 'rc-cls', c.classLabel), el('div', 'rc-pas', `${c.passiveName}: ${c.passiveText}`));
  card.append(face, words);
  if (c.state === 'owned') { card.appendChild(el('span', 'rc-tag', 'In the company')); return card; }
  if (c.state === 'locked') { card.appendChild(el('span', 'rc-tag', c.lockText || 'Not met yet')); return card; }
  const id = inOffer ? `RecruitPick:${c.id}` : `Recruit:${c.id}`;
  const done = `${c.name} joined the company! Add them to your party on the Heroes tab.`;
  let label: string, ok: boolean;
  if (inOffer) { label = v.armed === id ? `Tap again: hire ${c.name}` : `Hire ${c.name}`; ok = true; }
  else {
    ok = c.canHire;
    label = !ok ? (c.hireWhy === 'not enough permits' ? `Direct hire: ${plural(r.costDirect, 'permit')}` : c.hireWhy)
      : v.armed === id ? `Tap again: spend ${plural(r.costDirect, 'permit')}` : `Direct hire: ${plural(r.costDirect, 'permit')}`;
  }
  const b = btn(`rc-btn${v.armed === id ? ' armed' : ''}`, () => { if (ok) a.confirm(id, done); }, label);
  b.disabled = !ok;
  card.appendChild(b);
  return card;
}

/** The Recruit tab: permits and Renown, the saved standard offer (or the button that draws one), and every recruit. */
function recruitBody(v: TempleView, a: TempleActions): HTMLElement {
  const r = v.recruit;
  const wrap = el('div', 'rc-wrap');
  if (!r?.valid) return wrap;
  const head = el('div', 'rc-head');
  head.append(
    el('div', 'rc-stat', `Permits: ${r.permits}`),
    el('div', 'rc-stat', `Renown: ${r.renown} / ${r.renownNeed} to the next permit`),
    el('div', 'rc-stat', `Company: ${r.owned} of ${r.total} heroes`),
    el('div', 'rc-stat', r.slot4 ? `Party slots: ${r.slots} of ${r.maxSlots}` : `Party slots: ${r.slots} of ${r.maxSlots}. Clear Floor ${r.slotFloor} to open the fourth for good.`),
  );
  wrap.appendChild(head);
  wrap.appendChild(el('p', 'rc-help', `Expeditions earn Renown for rooms, Elites, floors and new depths; Renown becomes permits. A standard recruitment costs ${plural(r.costStandard, 'permit')} and shows three candidates: hire one and the others go back to the pool. A direct hire picks exactly who you want for ${plural(r.costDirect, 'permit')}.`));
  if (!r.trainingDone) {
    wrap.appendChild(el('p', 'tp-empty', 'Recruitment opens once both Trainings are finished (or skipped). Your free recruit comes with it.'));
  } else if (r.offer.length > 0) {
    wrap.appendChild(el('p', 'tp-sub', 'Your candidates: choose one'));
    const offer = el('div', 'rc-offer');
    for (const c of r.offer) offer.appendChild(recruitTile(c, v, a, true));
    wrap.appendChild(offer);
  } else {
    const id = 'RecruitDraw';
    const b = btn(`rc-draw${v.armed === id ? ' armed' : ''}`, () => { if (r.canDraw) a.confirm(id, 'Three candidates have arrived. Choose one to hire.'); },
      r.canDraw ? (v.armed === id ? `Tap again: spend ${plural(r.costStandard, 'permit')}` : `Standard recruitment: ${plural(r.costStandard, 'permit')}`)
        : `Standard recruitment: ${r.drawWhy}`);
    b.disabled = !r.canDraw;
    wrap.appendChild(b);
  }
  wrap.appendChild(el('p', 'tp-sub', 'All heroes'));
  const all = el('div', 'rc-all');
  for (const c of r.cards) all.appendChild(recruitTile(c, v, a, false));
  wrap.appendChild(all);
  return wrap;
}

function goButton(a: TempleActions, enabled: boolean, label = 'Begin Expedition'): HTMLButtonElement {
  const b = btn('tp-go', () => { if (enabled) a.newRun(); }, icon('swords'), label, el('span', 'chev', '»'));
  b.disabled = !enabled;
  return b;
}

/** The director's character art (Nov 19), cut from the character sheets: a face for the round portraits and the front view for the
 *  large frame. The tint shows while an image loads. */
const heroArt = (cls: string, part: 'face' | 'art'): string => `${import.meta.env.BASE_URL}assets/heroes/${cls.toLowerCase()}_${part}.webp`;
const heroSprite = (cls: string): string => `${import.meta.env.BASE_URL}assets/heroes/${cls.toLowerCase()}_sprite.png`;
/** Sprite heights in pixels (all drawn at one scale, 72 = a full slot). Every hero has a chibi sprite since Nov 21 (the Barbarian's includes
 *  his axe, so he is the widest). */
const kSpriteH: Record<string, number> = { Warrior: 63, Mage: 65, Priest: 69, Assassin: 72, Barbarian: 75, Summoner: 57 };

const kHeroTint: Record<string, string> = {
  Warrior: '#b8443c', Mage: '#4a62c9', Assassin: '#3f9a5c', Priest: '#c9ad3e', Barbarian: '#c0702e', Summoner: '#8a4fc0',
};

/** The hero's XP bar: full at the level cap. */
function xpBar(h: { xp: { have: number; need: number; capped: boolean } }): HTMLElement {
  const bar = el('div', 'hr-xpbar');
  const fill = el('div', 'hr-xpfill');
  fill.style.width = `${h.xp.capped ? 100 : Math.max(0, Math.min(100, (h.xp.have / Math.max(1, h.xp.need)) * 100))}%`;
  bar.appendChild(fill);
  return bar;
}

function token(h: { className: string; label: string; promotion: { chosen: string } }): HTMLElement {
  const t = el('span', 'hr-tok');
  t.style.background = `url("${heroArt(heroArtId(h.className, h.promotion.chosen), 'face')}") center / cover no-repeat, ${kHeroTint[h.className] ?? '#777'}`;
  t.setAttribute('aria-hidden', 'true');
  return t;
}

const kStatIcon: Record<string, string> = {
  Health: 'heart', Damage: 'sword', AttackSpeed: 'speed', DefensePct: 'shield', CritChance: 'burst', CritFactor: 'flame',
};

function heroesBody(v: TempleView, a: TempleActions): HTMLElement {
  const wrap = el('div', 'hr-wrap');
  const h = v.heroes.find((x) => x.className === v.heroPick) ?? v.heroes[0];
  if (!h) return wrap;
  const inParty = v.party.includes(h.className);

  const art = el('div', 'hr-art');
  const fig = el('img', 'fig');
  fig.src = heroArt(heroArtId(h.className, h.promotion.chosen), 'art');
  fig.alt = h.label;
  fig.draggable = false;
  art.append(fig);
  if (!h.owned) art.classList.add('locked');

  const card = el('div', 'hr-box hr-card');
  card.append(el('h2', '', h.label), el('div', 'hr-role', h.role), el('div', 'hr-xp', h.xp.capped ? (h.promotion.paths.length > 0 && h.promotion.chosen === '' ? `Level ${h.level}: ready for promotion` : `Level ${h.level} (max)`) : `Level ${h.level}: ${h.xp.have} / ${h.xp.need} XP`), xpBar(h), el('div', 'hr-cap', 'Base stats with hero level and gear'));
  for (const s of h.stats) {
    const row = el('div', `hr-stat${s.locked ? ' locked' : ''}`);
    row.append(icon(kStatIcon[s.key] ?? 'blessing'), el('span', '', s.label), el('span', 'v', s.value));
    card.appendChild(row);
  }
  card.appendChild(el('h4', '', 'Skills'));
  for (const sk of h.skills) {
    const row = el('div', 'hr-skill');
    const top = el('div');
    top.append(el('b', '', sk.name), el('span', 'k', sk.kind === 'attack' ? 'Attack' : sk.kind === 'passive' ? 'Passive' : 'Ability'));
    row.append(top, el('div', '', sk.text));
    card.appendChild(row);
  }
  const pr = h.promotion;
  if (pr.paths.length > 0) {
    card.appendChild(el('h4', '', 'Promotion'));
    const chosenBranch = pr.paths.find((b) => b.id === pr.chosen);
    card.appendChild(el('div', 'hr-cap', chosenBranch ? `Promoted to ${chosenBranch.name}. Levels go up to 20.`
      : h.level >= pr.atLevel ? `Choose an advanced class${pr.fee > 0 ? ` for ${formatCount(pr.fee)} Faith` : ''}. The choice is for good. This hero earns no more XP until promoted.`
        : `At level ${pr.atLevel} (B rank)${pr.fee > 0 ? `, for ${formatCount(pr.fee)} Faith,` : ''} this hero can become an advanced class. The choice is for good.`));
    const box = el('div', 'hr-promo');
    for (const b of pr.paths) {
      const open = !chosenBranch && pr.canPromote;
      const inner: (string | Node)[] = [el('b', '', b.name), ` ${b.blurb}`];
      const cls = `hr-br${b.id === pr.chosen ? ' chosen' : ''}${!chosenBranch && !pr.canPromote ? ' locked' : ''}`;
      if (!chosenBranch) {
        const bb = btn(cls, () => { if (open) a.buy(`Promote:${h.className}:${b.id}`); }, ...inner);
        bb.disabled = !open;
        box.appendChild(bb);
      } else {
        const bb = btn(`${cls}${b.id === pr.chosen ? '' : ' locked'}`, () => undefined, ...inner);
        bb.disabled = true;
        box.appendChild(bb);
      }
    }
    card.appendChild(box);
  }
  const sg = h.signatures;
  if (pr.chosen !== '') {
    card.appendChild(el('h4', '', 'Signature'));
    if (sg.options.length === 0) card.appendChild(el('div', 'hr-cap', h.level >= sg.atLevel ? 'No signature abilities for this class yet.' : `At level ${sg.atLevel} (A rank) this hero can choose a signature ability. It fires on its own and takes no behavior slot.`));
    else {
      card.appendChild(el('div', 'hr-cap', 'One signature ability. It fires on its own and takes no behavior slot; you can change it between fights.'));
      const sbox = el('div', 'hr-promo');
      for (const s of sg.options) sbox.appendChild(btn(`hr-br${s.id === sg.chosen ? ' chosen' : ''}`, () => a.buy(`Signature:${h.className}:${s.id === sg.chosen ? '' : s.id}`), el('b', '', s.name), ` ${s.text}`));
      card.appendChild(sbox);
    }
  }
  let label = 'Add to Party';
  let ok = true;
  if (!h.owned) { label = h.note; ok = false; }
  else if (training(v)) { label = 'Training party is fixed'; ok = false; }
  else if (inParty) label = 'Remove from Party';
  else if (v.party.length >= slotsOf(v)) { label = `Party is full (${slotsOf(v)} slots)`; ok = false; }
  const recruitable = !h.owned && (h.recruitCost ?? 0) > 0;   // a company recruit not hired yet: a direct hire for permits
  const hireId = `Recruit:${h.className}`;
  if (recruitable) {
    ok = !!h.canRecruit;
    label = !ok ? `Hire: ${plural(h.recruitCost!, 'permit')} (Recruit tab)` : v.armed === hireId ? `Tap again: spend ${plural(h.recruitCost!, 'permit')}` : `Direct hire: ${plural(h.recruitCost!, 'permit')}`;
  }
  const act = btn(`hr-act${inParty ? ' rem' : ''}`, () => { if (!ok) return; if (recruitable) a.confirm(hireId, `${h.label} joined the company!`); else a.toggleHero(h.className); }, label);
  act.disabled = !ok;
  card.appendChild(act);

  const list = el('div', 'hr-box hr-list');
  list.appendChild(el('h4', '', 'Choose a hero'));
  const tiles = el('div', 'hr-tiles');
  const listed = [...v.heroes.filter((x) => x.owned), ...v.heroes.filter((x) => !x.owned)];   // heroes in the company first (director Dec 10)
  for (const x of listed) {
    const slot = v.party.indexOf(x.className);
    const t = btn(`hr-tile${x === h ? ' on' : ''}${x.owned ? '' : ' locked'}`, () => a.pickHero(x.className), token(x), el('span', 'nm', x.label));
    if (!x.owned) {
      const lk = icon('lock');
      lk.classList.add('lk');
      t.appendChild(lk);
      t.title = `${x.label}: ${x.note}`;
    }
    if (slot >= 0) t.appendChild(el('span', 'in', String(slot + 1)));
    tiles.appendChild(t);
  }
  list.appendChild(tiles);
  wrap.append(art, card, list);
  return wrap;
}

function partyBar(v: TempleView, a: TempleActions): HTMLElement {
  const bar = el('div', 'tp-party');
  const words = el('div', 'pt-words');
  const open = slotsOf(v), shown = v.recruit?.valid ? v.recruit.maxSlots : kActiveSlots;
  words.append(el('h3', '', training(v) ? 'Training Party' : stage(v) === 2 ? 'Training 2 Party' : 'Expedition Party'),
    el('p', '', training(v) ? 'Training uses Bram, Elowen and Liriel.' : stage(v) === 2 && !ready2(v) ? 'Swap in a new hero.'
      : `Select up to ${open} heroes for your next run.`));
  const slots = el('div', 'pt-slots');
  for (let i = 0; i < shown; ++i) {
    if (i >= open) {   // the fourth slot before it is earned: shown, locked, with what opens it
      const s = el('div', 'pt-slot empty locked');
      s.title = `Clear Floor ${v.recruit?.slotFloor ?? 3} to open this slot for good`;
      s.append(el('span', 'ring'), icon('lock'), el('span', 'req', `Clear Floor ${v.recruit?.slotFloor ?? 3}`), el('span', 'n', String(i + 1)));
      slots.appendChild(s);
      continue;
    }
    const cls = v.party[i];
    const h = cls === undefined ? undefined : v.heroes.find((x) => x.className === cls);
    const s = h ? btn('pt-slot', () => a.pickHero(h.className)) : el('div', 'pt-slot empty');
    s.appendChild(el('span', 'ring'));
    if (h) {
      const spr = el('img', 'spr');
      const look = promotedLook(h.className, h.promotion.chosen);
      spr.src = heroSprite(h.className);
      if (look) {   // the right-facing picture, centred on the feet rather than the picture's middle (the blade is drawn out)
        spr.src = `${import.meta.env.BASE_URL}assets/heroes/${look.art}_sprite_right.png`;
        spr.style.transform = `translateX(-${(look.footRight * 100).toFixed(1)}%)`;
      }
      spr.alt = '';
      spr.draggable = false;
      spr.style.height = `${((kSpriteH[h.className] ?? 72) / 72) * 100}%`;
      s.appendChild(spr);
    } else s.appendChild(el('span', 'plus', '+'));
    s.appendChild(el('span', 'n', String(i + 1)));
    if (h) s.setAttribute('aria-label', `Slot ${i + 1}: ${h.label}`);
    slots.appendChild(s);
  }
  const btns = el('div', 'pt-btns');
  if (!training(v)) btns.append(btn('pt-btn', a.autoParty, 'Auto Party'), btn('pt-btn', a.clearParty, 'Clear Party'));
  bar.append(words, slots, btns, goButton(a, training(v) || (v.party.length > 0 && (stage(v) !== 2 || ready2(v))), goLabel(v)));
  return bar;
}

function tabBody(v: TempleView, a: TempleActions): HTMLElement {
  const t = v.snapshot;
  if (v.tab === 'equipment') {
    const grid = el('div', 'tp-grid');
    for (const it of t.items.filter((i) => i.column === 0)) grid.appendChild(itemCard(it, a.buy));
    const sockets = t.items.filter((i) => i.column === 5), sigils = t.items.filter((i) => i.column === 6);
    if (sockets.length > 0) {
      grid.appendChild(el('p', 'tp-sub', 'Sockets: a piece at its cap can open one; a Sigil in it works for that hero only'));
      for (const it of sockets) grid.appendChild(itemCard(it, a.buy));
    }
    if (sigils.length > 0) {
      grid.appendChild(el('p', 'tp-sub', 'Sigils: they gain ranks from rooms cleared while socketed'));
      for (const it of sigils) grid.appendChild(itemCard(it, a.buy));
    }
    return grid;
  }
  if (v.tab === 'sanctum') {
    const grid = el('div', 'tp-grid');
    const section = (title: string, col: number): void => {
      const rows = t.items.filter((i) => i.column === col);
      if (rows.length === 0) return;
      grid.appendChild(el('p', 'tp-sub', title));
      for (const it of rows) grid.appendChild(itemCard(it, a.buy));
    };
    section('Expedition upgrades', 2);
    section('Stat unlocks: unlocked stats grow with hero level', 1);
    section('Essences: Epic ones must be unlocked before they can be offered', 3);
    return grid;
  }
  if (v.tab === 'vows') {
    const grid = el('div', 'tp-grid');
    grid.appendChild(el('p', 'tp-sub', `${t.vowSummary ?? ''} Vows apply to the next expedition.`));
    for (const it of t.items.filter((i) => i.column === 4)) grid.appendChild(itemCard(it, a.buy));
    return grid;
  }
  if (v.tab === 'heroes') return heroesBody(v, a);
  if (v.tab === 'recruit') return recruitBody(v, a);
  if (v.tab === 'report') {
    const box = el('div', 'tp-rows');
    if (!v.report) {
      box.appendChild(el('p', 'tp-empty', 'No expedition yet. Begin one and its report will be kept here.'));
      return box;
    }
    // A report plays its reward animation once; reopening the tab later shows it plain.
    const reportKey = JSON.stringify([v.report.victory, v.report.lines]);
    const fresh = reportKey !== lastPlayed;
    lastPlayed = reportKey;
    if (fresh) box.classList.add('tp-fx');
    box.appendChild(el('div', `tp-result ${v.report.victory ? 'win' : 'lose'}`, v.report.victory ? 'Victory' : 'Run Over'));
    let step = 0;
    for (const l of v.report.lines) {
      const delay = `${(0.35 + 0.12 * step++).toFixed(2)}s`;
      if (l.wide) {
        const lvl = / reached level \d+/.test(l.value);
        const w = el('div', lvl ? 'tp-wide lvl' : 'tp-wide', lvl ? `LEVEL UP!  ${l.value}` : l.value);
        w.style.setProperty('--d', delay);
        if (lvl && fresh) for (let k = 0; k < 10; ++k) {
          const s = el('i');
          const ang = (k / 10) * Math.PI * 2;
          s.style.setProperty('--dx', `${Math.round(Math.cos(ang) * 70)}px`);
          s.style.setProperty('--dy', `${Math.round(Math.sin(ang) * 28)}px`);
          w.appendChild(s);
        }
        box.appendChild(w);
        continue;
      }
      const row = el('div', 'tp-row');
      row.style.setProperty('--d', delay);
      row.appendChild(el('span', '', l.label));
      if (l.value !== '') {
        const val = el('span', 'v', l.value);
        row.appendChild(val);
        if (fresh) countUp(val, l.value, 0.35 + 0.12 * (step - 1));
      }
      box.appendChild(row);
    }
    box.appendChild(reportDamageBody(v.report.damage, v.report.rooms, v.debug));
    return box;
  }
  // Settings.
  const set = el('div', 'tp-set');
  const vol = el('label', '', 'Music');
  const slider = el('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.value = String(Math.round(v.volume * 100));
  slider.addEventListener('input', () => a.volume(Number(slider.value) / 100));
  vol.appendChild(slider);
  set.append(vol, btn(`tp-danger${v.resetArmed ? ' armed' : ''}`, a.reset, v.resetArmed ? 'Tap again to erase all progress' : 'Reset progress'));
  if (v.floorSize) set.appendChild(buildDebugMenu({ floorSize: v.floorSize }));
  return set;
}
