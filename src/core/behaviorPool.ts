// Each hero's behavior pool (director Dec 21): two fixed starters per basic class, then the behaviors the player picks up to the guild rank's
// "available" count. A behavior is eligible when its TacticData row lists the hero's basic class (empty: any class) and the hero has reached its
// MinRank. Data: data/TacticData.csv (Classes, MinRank), data/BehaviorStarterData.csv. Plan: reports/plans/guild-rank-progression-plan.md. Pure rules code.
import { BehaviorStarterData } from '../data/generated';
import { kRanks, type Rank } from './rank';
import { kTactics, type Tactic } from './tactics/data';

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
/** Basic class id -> its starter behaviors in order. */
export const kStarters: ReadonlyMap<string, readonly string[]> = (() => {
  const rows = (BehaviorStarterData as readonly Record<string, unknown>[]).map((r) => ({ cls: str(r.Class), order: Number(r.Order) || 0, id: str(r.Behavior) }))
    .filter((r) => r.cls !== '' && r.id !== '').sort((a, b) => a.order - b.order);
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.cls, [...(m.get(r.cls) ?? []), r.id]);
  return m;
})();

const rankIndex = (id: string): number => Math.max(0, kRanks.findIndex((r) => r.id === id));

/** Whether a hero of `cls` at `rank` may have this behavior in its pool. Enemy behaviors never. */
export function eligibleFor(t: Tactic, cls: string, rank: Rank): boolean {
  if (t.side === 'enemy') return false;
  if (t.classes.length > 0 && !t.classes.includes(cls)) return false;
  return t.minRank === '' || rankIndex(rank.id) >= rankIndex(t.minRank);
}

/** Every behavior eligible for a class at a rank, in library order. */
export const eligibleList = (cls: string, rank: Rank): string[] => [...kTactics.values()].filter((t) => eligibleFor(t, cls, rank)).map((t) => t.id);

/** The hero's pool: the starters, then what it learned (eligible ones only, no repeats), never more than the rank's available count. */
export function poolOf(cls: string, rank: Rank, known: readonly string[]): string[] {
  const out: string[] = [];
  const ok = new Set(eligibleList(cls, rank));
  for (const id of [...(kStarters.get(cls) ?? []), ...known]) if (ok.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, rank.available);
}

/** Behaviors the hero could still learn now, and how many picks are open (available minus the pool, never more than there is to learn). */
export function learnable(cls: string, rank: Rank, known: readonly string[]): { options: string[]; pending: number } {
  const pool = poolOf(cls, rank, known);
  const options = eligibleList(cls, rank).filter((id) => !pool.includes(id));
  return { options, pending: Math.max(0, Math.min(rank.available - pool.length, options.length)) };
}

/** Problems in the data: a class without exactly two starters, a starter that is not eligible for its class, a MinRank that is not a rank. */
export function poolProblems(classes: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of kTactics.values()) if (t.minRank !== '' && !kRanks.some((r) => r.id === t.minRank)) out.push(`${t.id}: MinRank ${t.minRank} is not a rank`);
  for (const cls of classes) {
    const s = kStarters.get(cls) ?? [];
    if (s.length !== 2) out.push(`${cls}: needs exactly 2 starters, has ${s.length}`);
    for (const id of s) { const t = kTactics.get(id); if (!t || !eligibleFor(t, cls, kRanks[0])) out.push(`${cls}: starter ${id} is not eligible at F rank`); }
  }
  return out;
}
