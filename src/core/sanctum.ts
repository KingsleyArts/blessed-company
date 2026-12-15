// Sanctum (director Nov 30): Faith buys run-shaping upgrades instead of raw stats. Miracle gauge capacity, opening Essence picks, and which Rare and Epic
// Essences can show up in offers (Common ones always can). DRAFT costs. Pure rules code over a MetaSave.
import { kCardPool, type CardRarity } from './cards';
import { econList, econNum } from './economyData';
import type { MetaSave } from './metaSave';

export interface SanctumUpgrade { id: string; name: string; text: string; maxRank: number; costs: number[] }

// Costs from data/EconomyData.csv (economy review, director Dec 15); one rank per cost.
const gaugeCosts = econList('SanctumGaugeCosts', [150, 300, 600, 1200, 2400]), openingCosts = econList('SanctumOpeningCosts', [500, 1500]);
export const kSanctum: readonly SanctumUpgrade[] = [
  { id: 'Gauge', name: 'Deeper Gauge', text: 'The Miracle Gauge holds 10 more per rank.', maxRank: gaugeCosts.length, costs: gaugeCosts },
  { id: 'Opening', name: 'Opening Blessing', text: 'Start each expedition with a free Essence pick per rank.', maxRank: openingCosts.length, costs: openingCosts },
];
export const kGaugePerRank = 10;

export const kEssenceUnlockCost: Readonly<Record<CardRarity, number>> = { common: 0, rare: 0, epic: econNum('EpicEssenceUnlockCost', 600) };

export const sanctumDef = (id: string): SanctumUpgrade | undefined => kSanctum.find((u) => u.id === id);
/** Ranks owned, never above the upgrade's ranks (a save from before a cost list was shortened keeps only what the list still has). */
export const sanctumRank = (m: MetaSave, id: string): number => Math.min(m.sanctum.get(id) ?? 0, sanctumDef(id)?.maxRank ?? 0);
export const sanctumNextCost = (id: string, rank: number): number => { const d = sanctumDef(id); return !d || rank >= d.maxRank ? -1 : d.costs[rank]; };

export function buySanctum(m: MetaSave, id: string): boolean {
  const cost = sanctumNextCost(id, sanctumRank(m, id));
  if (cost < 0 || m.gold < cost) return false;
  m.gold -= cost;
  m.sanctum.set(id, sanctumRank(m, id) + 1);
  return true;
}

export const essenceUnlocked = (m: MetaSave, id: string): boolean => {
  const d = kCardPool.find((c) => c.id === id);
  return !!d && (kEssenceUnlockCost[d.rarity] === 0 || m.essenceUnlocks.includes(id));
};
export function buyEssenceUnlock(m: MetaSave, id: string): boolean {
  const d = kCardPool.find((c) => c.id === id);
  if (!d || essenceUnlocked(m, id)) return false;
  const cost = kEssenceUnlockCost[d.rarity];
  if (m.gold < cost) return false;
  m.gold -= cost;
  m.essenceUnlocks.push(id);
  return true;
}
/** Ids the offers must skip: every Rare or Epic Essence not yet bought. */
export const lockedEssences = (m: MetaSave): Set<string> => new Set(kCardPool.filter((c) => !essenceUnlocked(m, c.id)).map((c) => c.id));
