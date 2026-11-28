// Floor 10 debug start (testing builds only, director Nov 22): begins an expedition on the boss floor with what a normal run would reasonably have
// by then. Every number is a DRAFT estimate to refine after playing floors 1-9. The loadout goes through the real systems (Essence purchases on the
// run's sidebar, dungeon gear levels), never separate stat maths, and a debug run never writes rewards, progress or run saves (RunManager gates it).
import type { RunFlow } from './runFlow';
import { GearSlot } from './temple';

export interface Floor10Loadout {
  /** Essence stat name -> ranks every hero buys (fine ranks, see kEssenceRankScale). A stat that is locked or not the hero's class is skipped. */
  essenceRanks: Record<string, number>;
  /** Weapon and armor levels gained in the dungeon by class; '*' is every class without its own entry. */
  weaponLevels: Record<string, number>;
  armorLevels: Record<string, number>;
  /** Essence still unspent on arrival. */
  essenceLeft: number;
  /** Hero health on arrival, as a fraction of max (after Essence and gear). */
  startHpFraction: number;
  /** Miracle gauge on arrival, as a fraction of its capacity. */
  startGaugeFraction: number;
  /** Boss health and damage multipliers on top of the floor 10 scaling. */
  bossHealthMult: number;
  bossDamageMult: number;
}

/** About 1700 Essence of Damage and Health per hero, a little Attack Speed and Threat; gear around +4 per slot (about 2.5 drops a floor over nine floors, shared by three heroes). */
export const defaultFloor10Loadout = (): Floor10Loadout => ({
  essenceRanks: { Damage: 500, Health: 500, AttackSpeed: 30, Threat: 50 },
  weaponLevels: { "*": 8 },
  armorLevels: { "*": 8 },
  essenceLeft: 0,
  startHpFraction: 0.8,
  startGaugeFraction: 0.5,
  bossHealthMult: 1,
  bossDamageMult: 1,
});

export function mergeFloor10Loadout(over: Partial<Floor10Loadout> = {}): Floor10Loadout {
  const d = defaultFloor10Loadout();
  return { ...d, ...over, essenceRanks: { ...(over.essenceRanks ?? d.essenceRanks) }, weaponLevels: { ...(over.weaponLevels ?? d.weaponLevels) }, armorLevels: { ...(over.armorLevels ?? d.armorLevels) } };
}

const levelOf = (m: Record<string, number>, cls: string): number => Math.max(0, Math.trunc(m[cls] ?? m['*'] ?? 0));

/** Buys the Essence ranks and sets the gear levels on a freshly started run (floor 10, nothing bought yet). HP and the gauge are applied by RunManager once the sim exists. */
export function applyFloor10Loadout(flow: RunFlow, lo: Floor10Loadout): void {
  const party = flow.getRun().party;
  party.forEach((cls, ch) => {
    for (const [stat, rank] of Object.entries(lo.essenceRanks)) {
      for (let guard = 0; guard < 20000 && flow.getSidebar().rank(ch, stat) < rank; ++guard) {
        const need = flow.getSidebar().nextCost(ch, stat);
        if (need <= 0) break;
        flow.debugGrantEssence(need);   // exactly the price: the purchase itself is the real one
        if (flow.buyEssence(ch, stat, 1).bought === 0) break;   // locked or not this class's stat
      }
    }
    flow.debugSetGear(cls, GearSlot.Weapon, levelOf(lo.weaponLevels, cls));
    flow.debugSetGear(cls, GearSlot.Armor, levelOf(lo.armorLevels, cls));
  });
  flow.debugSetEssence(lo.essenceLeft);
}
