// Temple port (Core/Temple.h): the permanent upgrade shop between runs. Spends MetaSave.gold (shown as Faith) on gear levels. The stat blessings
// and Party Luck were removed on Nov 30 (hero XP and levels replace them). Pure functions over a MetaSave; the caller saves after a purchase.
import { characterClass, isCharacter } from './characters';
import { econList, econNum } from './economyData';
import type { MetaSave } from './metaSave';

export enum GearSlot { Weapon = 0, Armor = 1 }
export const kGearSlotCount = 2;
export const kGearMaxTempleLevel = 5;

export const gearSlotName = (s: GearSlot): string => (s === GearSlot.Weapon ? 'Weapon' : 'Armor');
/** Whose gear a unit uses: a roster character uses its basic class's gear (director Dec 14), anything else its own name. */
export const gearOwner = (name: string): string => characterClass(name) || name;
export const gearKey = (className: string, s: GearSlot): string => `${gearOwner(className)}.${gearSlotName(s)}`;

/** Gear became per class (director Dec 14): a save keyed by roster character moves each piece to its class at the highest level any hero of
 *  that class reached, no higher than `cap`. Idempotent; returns true when anything changed. */
export function migrateGearToClasses(m: MetaSave, cap: number): boolean {
  let changed = false;
  for (const [key, level] of [...m.gearLevels]) {
    const dot = key.lastIndexOf('.');
    if (dot < 0) continue;
    const owner = key.slice(0, dot);
    if (!isCharacter(owner)) continue;
    const to = `${characterClass(owner)}${key.slice(dot)}`;
    m.gearLevels.delete(key);
    m.gearLevels.set(to, Math.min(cap, Math.max(m.gearLevels.get(to) ?? 0, level)));
    changed = true;
  }
  return changed;
}

export interface TempleConfig {
  gearCosts: number[];
  gearBonusPerLevel: number;
  statUnlockCost: number;
  unlockableStats: string[];
}

export function defaultTempleConfig(): TempleConfig {
  return {
    gearCosts: econList('TempleGearCosts', [150, 300, 600, 1200, 2400], true),   // one per Temple level (kGearMaxTempleLevel)
    gearBonusPerLevel: econNum('TempleGearBonusPerLevel', 0.1),   // the old Temple gear mode; permanent gear uses GearProgressionData
    statUnlockCost: econNum('StatUnlockCost', 300),
    unlockableStats: ['DefensePct', 'CritChance', 'CritFactor', 'HealthRegen', 'CooldownReduction', 'Range', 'HealPower', 'SpiritDamage', 'SpiritDuration'],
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

export const statUnlocked = (m: MetaSave, stat: string): boolean => m.unlockedStats.includes(stat);

/** Unlocks a tier 1 stat for good (director Nov 30): it then grows with each hero level of the classes that can use it. */
export function buyStatUnlock(m: MetaSave, stat: string, c: TempleConfig = defaultTempleConfig()): TempleBuy {
  if (!c.unlockableStats.includes(stat)) return refuse('that stat cannot be unlocked');
  if (statUnlocked(m, stat)) return refuse('already unlocked');
  if (m.gold < c.statUnlockCost) return refuse('not enough Guild Marks');
  m.gold -= c.statUnlockCost;
  m.unlockedStats.push(stat);
  return bought(c.statUnlockCost);
}

export function buyGear(m: MetaSave, className: string, s: GearSlot, c: TempleConfig = defaultTempleConfig()): TempleBuy {
  if (className === '') return refuse('no such class');
  const level = gearTempleLevel(m, className, s);
  const cost = gearNextCost(c, level);
  if (cost < 0) return refuse('already at the highest gear level');
  if (m.gold < cost) return refuse('not enough Guild Marks');
  m.gold -= cost;
  m.gearLevels.set(gearKey(className, s), level + 1);
  return bought(cost);
}
