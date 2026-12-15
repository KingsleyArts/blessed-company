// Class upgrade ("promotion", director Nov 30, option C): at hero level 10 a hero may pay a Faith fee and become one of two branches. It lifts the
// level cap to 20, gives a flat stat jump and a passive stat tilt. A second hero of the same class may take the other branch. DRAFT numbers
// (reports/temple-rework.md). Ability patches and Essence-pool bias per branch are the next step. Pure rules code.
import { ModKind, StatId } from './statResolver';
import { econNum } from './economyData';
import type { MetaSave } from './metaSave';

export const kPromotionLevel = 10;
export const kPromotionFee = econNum('PromotionFee', 800);   // data/EconomyData.csv

export interface BranchMod { stat: StatId; kind: ModKind; value: number }
export interface PromotionBranch { id: string; name: string; blurb: string; mods: BranchMod[] }

const P = ModKind.Percent, F = ModKind.Flat;
const branch = (id: string, name: string, blurb: string, mods: BranchMod[]): PromotionBranch => ({ id, name, blurb, mods });

/** Per class, exactly two branches. Barbarian and Summoner get theirs when they unlock. */
export const kBranches: Readonly<Record<string, readonly [PromotionBranch, PromotionBranch]>> = {
  Warrior: [
    branch('Bulwark', 'Bulwark', 'Taunt, threat and shields: tougher, holds enemies longer.', [
      { stat: StatId.Health, kind: P, value: 0.2 }, { stat: StatId.Threat, kind: P, value: 0.25 }, { stat: StatId.DefensePercent, kind: F, value: 5 }]),
    branch('Vanguard', 'Vanguard', 'Damage and Steel Arc: hits harder and faster.', [
      { stat: StatId.Damage, kind: P, value: 0.2 }, { stat: StatId.AttackSpeed, kind: P, value: 0.05 }, { stat: StatId.CritChance, kind: F, value: 0.05 }]),
  ],
  Mage: [
    branch('Arcanist', 'Arcanist', 'Arcane Bloom area focus: reaches further, casts sooner.', [
      { stat: StatId.Damage, kind: P, value: 0.12 }, { stat: StatId.Range, kind: F, value: 40 }, { stat: StatId.CooldownReduction, kind: F, value: 0.05 }]),
    branch('Stormcaller', 'Stormcaller', 'Single target and bolt chains: bigger hits, more crits.', [
      { stat: StatId.Damage, kind: P, value: 0.22 }, { stat: StatId.CritChance, kind: F, value: 0.05 }, { stat: StatId.CritFactor, kind: F, value: 0.15 }]),
  ],
  Priest: [
    branch('Cleric', 'Cleric', 'Chorus, wards and Mercy: heals more and keeps allies up.', [
      { stat: StatId.HealPower, kind: F, value: 0.15 }, { stat: StatId.Health, kind: P, value: 0.1 }, { stat: StatId.HealthRegen, kind: F, value: 0.5 }]),
    branch('Inquisitor', 'Inquisitor', 'Searing Light offence: trades some healing for damage.', [
      { stat: StatId.Damage, kind: P, value: 0.25 }, { stat: StatId.CooldownReduction, kind: F, value: 0.05 }, { stat: StatId.HealPower, kind: F, value: 0.05 }]),
  ],
  Assassin: [
    branch('Duelist', 'Duelist', 'Execute and single targets: finishes weakened enemies.', [
      { stat: StatId.Damage, kind: P, value: 0.2 }, { stat: StatId.CritChance, kind: F, value: 0.08 }, { stat: StatId.CritFactor, kind: F, value: 0.1 }]),
    branch('Shade', 'Shade', 'Blade Dance and multi-target: faster and harder to hit.', [
      { stat: StatId.AttackSpeed, kind: P, value: 0.1 }, { stat: StatId.Health, kind: P, value: 0.1 }, { stat: StatId.DefensePercent, kind: F, value: 4 }]),
  ],
};

export const branchesOf = (className: string): readonly PromotionBranch[] => kBranches[className] ?? [];
export const promotedBranch = (m: MetaSave, className: string): PromotionBranch | undefined => {
  const id = m.heroPath.get(className);
  return id === undefined ? undefined : branchesOf(className).find((b) => b.id === id);
};
export const isPromoted = (m: MetaSave, className: string): boolean => promotedBranch(m, className) !== undefined;

export type PromotionRefusal = '' | 'no such branch' | 'already promoted' | 'level too low' | 'not enough Faith';

/** Why this hero cannot take `branchId` now ('' when it can). `level` is the hero's current level (XP banked at the cap counts). */
export function promotionRefusal(m: MetaSave, className: string, branchId: string, level: number, fee: number = kPromotionFee): PromotionRefusal {
  if (!branchesOf(className).some((b) => b.id === branchId)) return 'no such branch';
  if (isPromoted(m, className)) return 'already promoted';
  if (level < kPromotionLevel) return 'level too low';
  if (m.gold < fee) return 'not enough Faith';
  return '';
}

/** Pays the fee and records the branch. The caller passes the hero's level and saves the meta. */
export function promote(m: MetaSave, className: string, branchId: string, level: number, fee: number = kPromotionFee): PromotionRefusal {
  const why = promotionRefusal(m, className, branchId, level, fee);
  if (why !== '') return why;
  m.gold -= fee;
  m.heroPath.set(className, branchId);
  return '';
}
