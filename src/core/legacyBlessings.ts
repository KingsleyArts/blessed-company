// The Temple's stat blessings and Party Luck were removed when hero XP and levels arrived (director Nov 30). A save from before that returns every
// Faith point it spent on them, once, when it is loaded. Pure rules code.
import { lround } from './cstd';
import { EssenceSidebar } from './essenceSidebar';
import { shippedEssenceConfig } from './essenceConfig';

export interface LegacyBlessings { statLevels: Map<string, number>; unlockedStats: string[]; partyLuck: Map<string, number> }
export const makeLegacy = (): LegacyBlessings => ({ statLevels: new Map(), unlockedStats: [], partyLuck: new Map() });
export const legacyIsEmpty = (l: LegacyBlessings): boolean => l.statLevels.size === 0 && l.unlockedStats.length === 0 && l.partyLuck.size === 0;

const kStatUnlockCost = 300;
const kLuckBaseCost = 40, kLuckGrowth = 0.4, kLuckMaxRank = 10;

/** The Faith the old shop charged for what this save owns: stat unlocks, stat ranks (cost x the Temple multiplier) and Party Luck ranks. */
export function legacyRefund(l: LegacyBlessings): number {
  let total = l.unlockedStats.length * kStatUnlockCost;
  const cfg = shippedEssenceConfig();
  for (const [name, level] of l.statLevels) {
    const d = cfg.find(name);
    if (!d) continue;
    for (let r = 0; r < Math.min(level, d.maxRank); ++r) total += Math.max(1, Math.trunc(lround(EssenceSidebar.rankCost(d, r) * d.templeCostMult)));
  }
  for (const level of l.partyLuck.values()) {
    for (let r = 0; r < Math.min(level, kLuckMaxRank); ++r) total += Math.max(1, Math.trunc(lround(kLuckBaseCost * Math.pow(1 + kLuckGrowth, r))));
  }
  return total;
}
