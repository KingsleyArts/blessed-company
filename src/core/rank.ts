// Adventurer guild ranks F to S (director Dec 20 table, Dec 21: a hero's rank is read from its level). A rank sets how many behaviors a hero uses
// at once (slots) and how many it may know (available). The table is data/RankData.csv; plan in reports/plans/rank-progression.md. Pure rules code.
import { RankData } from '../data/generated';
import { kLabMaxTactics } from './labConfig';

export interface Rank { id: string; minLevel: number; slots: number; available: number }

export const kRanks: readonly Rank[] = (RankData as readonly Record<string, unknown>[])
  .map((r) => ({ id: String(r.Rank), minLevel: Number(r.MinLevel) || 1, slots: Math.max(1, Math.min(kLabMaxTactics, Number(r.Slots) | 0)), available: Math.max(1, Number(r.Available) | 0) }))
  .sort((a, b) => a.minLevel - b.minLevel);
if (kRanks.length === 0) throw new Error('data/RankData.csv has no ranks');

/** The highest rank whose first level is at or under `level` (F for anything lower). */
export function rankOfLevel(level: number): Rank {
  let out = kRanks[0];
  for (const r of kRanks) if (level >= r.minLevel) out = r;
  return out;
}

/** The next rank up, if there is one. */
export const nextRank = (r: Rank): Rank | undefined => kRanks[kRanks.findIndex((x) => x.id === r.id) + 1];
