// Promotion (director Dec 16, reports/plans/promotion-options.md): at hero level 10 a roster hero may pay a Faith fee and become one of the
// advanced classes of its basic class, for good. The hero keeps its name, personal passive, basic attack and basic class passive; it gains the
// advanced class's base stats and passive and swaps its active for the advanced class's (CombatData.findClassRow). Promotion lifts the level
// cap from 10 to 20. The advanced classes are rows of data/AdvancedClassData.csv; each Id is a ClassData row. Pure rules code.
import { AdvancedClassData } from '../data/generated';
import { characterClass } from './characters';
import { econNum } from './economyData';
import { xpForLevel } from './heroLevel';
import type { MetaSave } from './metaSave';
import { levelHasUnlock, levelOfUnlock } from './rank';

/** The level the B rank brings the advanced class at (data/RankData.csv Unlocks; director Dec 21: promotion comes with the rank). */
export const kPromotionLevel = levelOfUnlock('AdvancedClass') ?? 10;
export const kPromotionFee = econNum('PromotionFee', 400);   // data/EconomyData.csv

/** One advanced class a basic class can be promoted to. `id` is a ClassData row (its stats, active and passive). */
export interface AdvancedClass { id: string; baseClass: string; order: number; name: string; blurb: string; /** Offered only with the testing switch on (none now: the Trapper that used it was replaced by the Ranger, Dec 22). */ provisional: boolean }

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
export const kAdvancedClasses: readonly AdvancedClass[] = (AdvancedClassData as readonly Record<string, unknown>[]).map((r) => ({
  id: str(r.Id), baseClass: str(r.BaseClass), order: Number(r.Order) || 0, name: str(r.Name), blurb: str(r.Blurb), provisional: Number(r.Provisional) === 1,
})).filter((a) => a.id !== '' && a.baseClass !== '').sort((x, y) => x.order - y.order);

export const advancedClassById = (id: string): AdvancedClass | undefined => kAdvancedClasses.find((a) => a.id === id);
/** The advanced classes of a roster character's basic class, provisional ones included. Anything else (an older hero, an enemy) has none. */
export const pathsOf = (heroId: string): readonly AdvancedClass[] => {
  const base = characterClass(heroId);
  return base === '' ? [] : kAdvancedClasses.filter((a) => a.baseClass === base);
};
/** The advanced classes a hero is offered: a provisional class only with the testing switch on (`provisional`). */
export const offeredPathsOf = (heroId: string, provisional: boolean): readonly AdvancedClass[] => pathsOf(heroId).filter((a) => provisional || !a.provisional);
/** The advanced class this hero was promoted to; undefined before promotion (or when the saved id is no longer one of its paths). */
export const heroPath = (m: MetaSave, heroId: string): AdvancedClass | undefined => {
  const id = m.heroPath.get(heroId);
  return id === undefined ? undefined : pathsOf(heroId).find((a) => a.id === id);
};
export const isPromoted = (m: MetaSave, heroId: string): boolean => heroPath(m, heroId) !== undefined;
/** Hero id -> advanced class id for every promoted hero, as the combat sim reads it (CombatConfig.heroPaths). */
export const heroPathIds = (m: MetaSave): Map<string, string> => {
  const out = new Map<string, string>();
  for (const heroId of m.heroPath.keys()) { const p = heroPath(m, heroId); if (p) out.set(heroId, p.id); }
  return out;
};

export type PromotionRefusal = '' | 'no such path' | 'already promoted' | 'level too low' | 'not enough Guild Marks';

/** Why this hero cannot be promoted to `pathId` now ('' when it can). `level` is the hero's current level. */
export function promotionRefusal(m: MetaSave, heroId: string, pathId: string, level: number, fee: number = kPromotionFee, provisional = false): PromotionRefusal {
  if (!offeredPathsOf(heroId, provisional).some((a) => a.id === pathId)) return 'no such path';
  if (isPromoted(m, heroId)) return 'already promoted';
  if (!levelHasUnlock(level, 'AdvancedClass')) return 'level too low';
  if (m.gold < fee) return 'not enough Guild Marks';
  return '';
}

/** Pays the fee and records the advanced class. The hero starts its new levels from level 10: XP an older save held past that is dropped
 *  (director Dec 16: no hero jumps levels on promotion). The caller passes the hero's level and saves the meta. */
export function promote(m: MetaSave, heroId: string, pathId: string, level: number, fee: number = kPromotionFee, provisional = false): PromotionRefusal {
  const why = promotionRefusal(m, heroId, pathId, level, fee, provisional);
  if (why !== '') return why;
  m.gold -= fee;
  m.heroPath.set(heroId, pathId);
  const cap = xpForLevel(kPromotionLevel);
  if ((m.heroXp.get(heroId) ?? 0) > cap) m.heroXp.set(heroId, cap);
  return '';
}
