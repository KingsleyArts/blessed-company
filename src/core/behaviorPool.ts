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

/** A hero's scope: its basic class, then its advanced class once promoted (a behavior may be listed under either). A bare string is a basic class. */
export type Scope = string | readonly string[];
const scopeOf = (s: Scope): readonly string[] => (typeof s === 'string' ? [s] : s);

/** Whether a hero of this scope at `rank` may have this behavior in its pool. Enemy behaviors never. */
export function eligibleFor(t: Tactic, scope: Scope, rank: Rank): boolean {
  if (t.side === 'enemy' || t.signature !== '') return false;   // a signature behavior comes with its signature, never as a pick (signatureBehaviors)
  if (t.classes.length > 0 && !scopeOf(scope).some((c) => t.classes.includes(c))) return false;
  return t.minRank === '' || rankIndex(rank.id) >= rankIndex(t.minRank);
}

/** The behaviors that come with a chosen signature: on offer in the hero's column, outside the rank's available count. */
export const signatureBehaviors = (signatureId: string): string[] => (signatureId === '' ? [] : [...kTactics.values()].filter((t) => t.signature === signatureId).map((t) => t.id));

/** Every behavior eligible for a class at a rank, in library order. */
export const eligibleList = (scope: Scope, rank: Rank): string[] => [...kTactics.values()].filter((t) => eligibleFor(t, scope, rank)).map((t) => t.id);

/** The hero's pool: the starters, then what it learned (eligible ones only, no repeats), never more than the rank's available count. */
export function poolOf(scope: Scope, rank: Rank, known: readonly string[]): string[] {
  const out: string[] = [];
  const ok = new Set(eligibleList(scope, rank));
  for (const id of [...(kStarters.get(scopeOf(scope)[0]) ?? []), ...known]) if (ok.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, rank.available);
}

/** Behaviors the hero could still learn now, and how many picks are open (available minus the pool, never more than there is to learn). */
export function learnable(scope: Scope, rank: Rank, known: readonly string[]): { options: string[]; pending: number } {
  const pool = poolOf(scope, rank, known);
  const options = eligibleList(scope, rank).filter((id) => !pool.includes(id));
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
