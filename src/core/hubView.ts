// What the Guild Hall shows about the company as a whole (hub overhaul H1 and H2): the pending choices, the roster's order and a
// hero's rank track. Pure rules code: no Phaser imports.
import type { HeroSheet } from './heroSheet';
import { kRanks, type Rank } from './rank';

export type HubTab = 'overview' | 'skills' | 'behaviors' | 'equipment' | 'profile';
export type RosterSort = 'rank' | 'level' | 'class';

export interface Waiting {
  kind: 'promotion' | 'signature' | 'behavior' | 'letter';
  /** The hero it concerns ('' for a company matter) and the hero page tab that settles it. */
  hero: string;
  tab: HubTab;
  text: string;
  detail: string;
}

const openSignature = (h: HeroSheet): boolean => h.signatures.options.length > 0 && h.signatures.chosen === '';
const openBehavior = (h: HeroSheet): boolean => h.behaviors.pending > 0 && h.behaviors.options.length > 0;

/** A hero's own pending choices, most important first. Unowned heroes have none. */
export function heroWaiting(h: HeroSheet): Waiting[] {
  if (!h.owned) return [];
  const out: Waiting[] = [];
  const add = (kind: Waiting['kind'], tab: HubTab, text: string, detail: string): void => { out.push({ kind, hero: h.className, tab, text, detail }); };
  if (h.promotion.canPromote) add('promotion', 'overview', `${h.label} can be promoted`, h.promotion.paths.map((p) => p.name).join(' or '));
  if (openSignature(h)) add('signature', 'skills', `${h.label} can choose a signature`, h.signatures.options.map((s) => s.name).join(', '));
  if (openBehavior(h)) add('behavior', 'behaviors', `${h.label} can learn a behavior`, h.behaviors.pending === 1 ? '1 pick open' : `${h.behaviors.pending} picks open`);
  return out;
}

/** Everything waiting for the player: each hero's choices (party order first), then recruitment letters. */
export function waitingList(sheets: readonly HeroSheet[], party: readonly string[], letters: number, offered = 0): Waiting[] {
  const rankIn = (h: HeroSheet): number => { const i = party.indexOf(h.className); return i < 0 ? party.length : i; };
  const out = [...sheets].sort((a, b) => rankIn(a) - rankIn(b)).flatMap(heroWaiting);
  if (offered > 0) out.push({ kind: 'letter', hero: '', tab: 'overview', text: 'Recruits are waiting for your pick', detail: `${offered} to choose from` });
  if (letters > 0) out.push({ kind: 'letter', hero: '', tab: 'overview', text: letters === 1 ? '1 recruitment letter to spend' : `${letters} recruitment letters to spend`, detail: 'Recruit a new hero' });
  return out;
}

const rankIndex = (id: string): number => kRanks.findIndex((r) => r.id === id);

/** The roster's order: heroes in the company first, then by the chosen key, then by name. There is no rarity. */
export function sortRoster(sheets: readonly HeroSheet[], by: RosterSort): HeroSheet[] {
  const key = (a: HeroSheet, b: HeroSheet): number =>
    by === 'rank' ? rankIndex(b.rank) - rankIndex(a.rank) || b.level - a.level
      : by === 'level' ? b.level - a.level
        : a.basicClass.localeCompare(b.basicClass) || a.role.localeCompare(b.role);
  return [...sheets].sort((a, b) => Number(b.owned) - Number(a.owned) || key(a, b) || a.label.localeCompare(b.label));
}

const kUnlockText: Record<string, string> = { AdvancedClass: 'Advanced class', Signature: 'Signature ability', Mastery: 'Signature mastery' };
/** What a rank gives, in words, against the rank below it. */
export function rankGains(rank: Rank): string[] {
  const below = kRanks[rankIndex(rank.id) - 1];
  const out: string[] = [];
  if (!below || rank.slots > below.slots) out.push(rank.slots === 1 ? '1 behavior slot' : `${rank.slots} behavior slots`);
  if (!below || rank.available > below.available) out.push(`${rank.available} behaviors known at most`);
  for (const u of rank.unlocks) if (u !== 'Mastery') out.push(kUnlockText[u] ?? u);   // mastery is not built yet (plan Phase 7)
  return out;
}
