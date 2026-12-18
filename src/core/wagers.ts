// Room wagers (trial, Dec 18): one optional offer at the placement pause. Numbers live in data/WagerData.csv.
import { WagerData } from '../data/generated';
import { Rng } from './rng';

export type WagerId = 'hardened' | 'reinforced' | 'dry_belt' | 'clock';
export interface Wager { id: WagerId; name: string; text: string; amount: number; gold: number }

export const kWagers: readonly Wager[] = (WagerData as readonly Record<string, unknown>[]).map((r) => {
  const amount = Number(r.Amount);
  return {
    id: String(r.Id) as WagerId,
    name: String(r.Name),
    text: String(r.Text).replace('{pct}', String(Math.round(amount * 100))).replace('{amount}', String(amount)),
    amount,
    gold: Number(r.Gold),
  };
});

/** The wager a fight offers: fixed by the fight's seed (on its own stream), so a resumed run shows the same one. */
export function rollWager(fightSeed: bigint, hasPotion: boolean): Wager | undefined {
  const pool = kWagers.filter((w) => hasPotion || w.id !== 'dry_belt');
  if (pool.length === 0) return undefined;
  return pool[new Rng(BigInt.asUintN(64, fightSeed ^ 0x3a9e7b16n)).nextInt(0, pool.length - 1)];
}
