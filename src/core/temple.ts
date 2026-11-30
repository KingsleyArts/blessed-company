// Temple port (Core/Temple.h): the permanent upgrade shop between runs. Spends MetaSave.gold (shown as Faith) on gear levels. The stat blessings
// and Party Luck were removed on Nov 30 (hero XP and levels replace them). Pure functions over a MetaSave; the caller saves after a purchase.
import type { MetaSave } from './metaSave';

export enum GearSlot { Weapon = 0, Armor = 1 }
export const kGearSlotCount = 2;
export const kGearMaxTempleLevel = 5;

export const gearSlotName = (s: GearSlot): string => (s === GearSlot.Weapon ? 'Weapon' : 'Armor');
export const gearKey = (className: string, s: GearSlot): string => `${className}.${gearSlotName(s)}`;

export interface TempleConfig {
  gearCosts: number[];
  gearBonusPerLevel: number;
}

export function defaultTempleConfig(): TempleConfig {
  return {
    gearCosts: [150, 300, 600, 1200, 2400],
    gearBonusPerLevel: 0.1,
  };
}

export interface TempleBuy {
  ok: boolean;
  cost: number;
  reason: string;
}

const refuse = (why: string): TempleBuy => ({ ok: false, cost: 0, reason: why });
const bought = (cost: number): TempleBuy => ({ ok: true, cost, reason: '' });

export function gearTempleLevel(m: MetaSave, className: string, s: GearSlot): number {
  return Math.max(0, m.gearLevels.get(gearKey(className, s)) ?? 0);
}

/** Cost of the next Temple level of a slot at `level`; -1 at the cap. */
export function gearNextCost(c: TempleConfig, level: number): number {
  if (level < 0) level = 0;
  return level >= kGearMaxTempleLevel ? -1 : c.gearCosts[level];
}

export function buyGear(m: MetaSave, className: string, s: GearSlot, c: TempleConfig = defaultTempleConfig()): TempleBuy {
  if (className === '') return refuse('no such class');
  const level = gearTempleLevel(m, className, s);
  const cost = gearNextCost(c, level);
  if (cost < 0) return refuse('already at the highest Temple level');
  if (m.gold < cost) return refuse('not enough Faith');
  m.gold -= cost;
  m.gearLevels.set(gearKey(className, s), level + 1);
  return bought(cost);
}
