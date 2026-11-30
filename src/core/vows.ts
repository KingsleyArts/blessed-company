// Vows (director Nov 30): optional difficulty modifiers chosen before an expedition. Each has a heat value; total heat sets a Faith and XP multiplier.
// DRAFT numbers (reports/temple-rework.md). Pure rules code: the run manager applies `vowEffects` to the combat config and the flow.
import type { MetaSave } from './metaSave';

export interface VowDef { id: string; name: string; text: string; heat: number; /** Best floor the player must have reached to see it. */ unlockFloor: number }

export const kVows: readonly VowDef[] = [
  { id: 'HastedFoes', name: 'Hasted Foes', text: 'Enemies attack 25% faster.', heat: 1, unlockFloor: 2 },
  { id: 'IronHide', name: 'Iron Hide', text: 'Elites and bosses have 30% more health.', heat: 1, unlockFloor: 3 },
  { id: 'NoShop', name: 'No Shop', text: 'Shop rooms are closed.', heat: 1, unlockFloor: 2 },
  { id: 'HeavyBlows', name: 'Heavy Blows', text: 'Brutes and Champions hit 30% harder.', heat: 2, unlockFloor: 4 },
  { id: 'FragileFaith', name: 'Fragile Faith', text: 'No revive after a won fight.', heat: 2, unlockFloor: 5 },
];

export const kHeatBonus = 0.15, kMultiplierCap = 2.0;

export const vowDef = (id: string): VowDef | undefined => kVows.find((v) => v.id === id);
export const vowUnlocked = (m: MetaSave, id: string): boolean => (vowDef(id)?.unlockFloor ?? Infinity) <= m.bestFloor;
/** The vows that count: selected and unlocked (an old or hand-edited save cannot smuggle one in). */
export const activeVows = (m: MetaSave): VowDef[] => kVows.filter((v) => m.vows.includes(v.id) && vowUnlocked(m, v.id));
export const vowHeat = (m: MetaSave): number => activeVows(m).reduce((n, v) => n + v.heat, 0);
/** Faith and XP multiplier: 1 + 0.15 per heat, capped at 2. */
export const vowMultiplier = (m: MetaSave): number => Math.min(kMultiplierCap, 1 + kHeatBonus * vowHeat(m));

export function toggleVow(m: MetaSave, id: string): boolean {
  if (!vowDef(id) || !vowUnlocked(m, id)) return false;
  const at = m.vows.indexOf(id);
  if (at >= 0) m.vows.splice(at, 1); else m.vows.push(id);
  return true;
}

export interface VowEffects { enemyHaste: number; eliteHealth: number; heavyBlows: number; noShop: boolean; noRevive: boolean }
export function vowEffects(m: MetaSave): VowEffects {
  const on = new Set(activeVows(m).map((v) => v.id));
  return {
    enemyHaste: on.has('HastedFoes') ? 1.25 : 1, eliteHealth: on.has('IronHide') ? 1.3 : 1, heavyBlows: on.has('HeavyBlows') ? 1.3 : 1,
    noShop: on.has('NoShop'), noRevive: on.has('FragileFaith'),
  };
}
