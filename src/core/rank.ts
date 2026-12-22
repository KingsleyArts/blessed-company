// Adventurer guild ranks F to S (director Dec 20 table, Dec 21: a hero's rank is read from its level). A rank sets how many behaviors a hero uses
// at once (slots) and how many it may know (available). The table is data/RankData.csv; plan in reports/plans/rank-progression.md. Pure rules code.
import { RankData } from '../data/generated';

/** `unlocks` are the major unlocks a rank brings (read by code): AdvancedClass, Signature, Mastery. */
/** The most slots any rank may have (the lab's five, labConfig kLabMaxTactics; a test keeps them equal). Kept here so rank.ts imports no rules code. */
export const kMaxRankSlots = 5;

export interface Rank { id: string; minLevel: number; slots: number; available: number; unlocks: readonly string[] }

export const kRanks: readonly Rank[] = (RankData as readonly Record<string, unknown>[])
  .map((r) => ({ id: String(r.Rank), minLevel: Number(r.MinLevel) || 1, slots: Math.max(1, Math.min(kMaxRankSlots, Number(r.Slots) | 0)), available: Math.max(1, Number(r.Available) | 0),
    unlocks: String(r.Unlocks ?? '').split('|').map((x) => x.trim()).filter((x) => x !== '') }))
  .sort((a, b) => a.minLevel - b.minLevel);
/** Load-time checks of the table (director's brief, Dec 21): ranks start at level 1, rise in level, never lose slots or pool, and a hero always
 *  has more behaviors available than slots. Returns the problems found (none for the shipped table; the data test and the load throw on any). */
export function rankTableProblems(ranks: readonly Rank[]): string[] {
  const out: string[] = [];
  if (ranks.length === 0) return ['no ranks'];
  if (ranks[0].minLevel !== 1) out.push(`${ranks[0].id} must start at level 1`);
  ranks.forEach((r, i) => {
    if (r.available <= r.slots) out.push(`${r.id}: available (${r.available}) must exceed slots (${r.slots})`);
    const p = ranks[i - 1];
    if (p && r.minLevel <= p.minLevel) out.push(`${r.id}: level ${r.minLevel} does not rise above ${p.id}`);
    if (p && (r.slots < p.slots || r.available < p.available)) out.push(`${r.id}: slots or available fall below ${p.id}`);
  });
  return out;
}
{ const bad = rankTableProblems(kRanks); if (bad.length > 0) throw new Error(`data/RankData.csv: ${bad.join('; ')}`); }

/** The highest rank whose first level is at or under `level` (F for anything lower). */
export function rankOfLevel(level: number): Rank {
  let out = kRanks[0];
  for (const r of kRanks) if (level >= r.minLevel) out = r;
  return out;
}

/** The next rank up, if there is one. */
export const nextRank = (r: Rank): Rank | undefined => kRanks[kRanks.findIndex((x) => x.id === r.id) + 1];

/** Whether a hero at `level` has reached a rank that brings `unlock` (AdvancedClass, Signature or Mastery), or any rank above it. */
export const levelHasUnlock = (level: number, unlock: string): boolean => kRanks.some((r) => r.minLevel <= level && r.unlocks.includes(unlock));
/** The first level at which a rank brings `unlock` (undefined if none does). */
export const levelOfUnlock = (unlock: string): number | undefined => kRanks.find((r) => r.unlocks.includes(unlock))?.minLevel;
