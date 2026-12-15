// Gear upgrade chance (director Nov 22, draft): weapon and armor upgrades are permanent levels per class and slot. A level is guaranteed while the slot
// is at or below what the floor expects; past that the chance falls geometrically until the player reaches deeper floors (the Deep Dungeon rule).
// Dungeon bands (director Dec 14): each dungeon adds 20 levels to the cap and fills only its own band; values in data/GearProgressionData.csv (DRAFT).

import { GearProgressionData } from '../data/generated';

export interface GearUpgradeConfig {
  /** Levels a slot may reach with a guaranteed upgrade on floor 1. */
  freeBase: number;
  /** Extra guaranteed levels per floor deeper. */
  freePerFloor: number;
  /** Each level past the guaranteed range multiplies the chance by this. */
  decay: number;
  /** The chance never falls below this, so a slot is never stuck. */
  minChance: number;
  /** Damage (weapon) or Health (armor) added per level, as a fraction of the class's base. */
  bonusPerLevel: number;
  /** Dungeon bands (director Dec 14): each dungeon adds this many levels to the cap and only fills its own band. 0 = no cap. */
  levelsPerDungeon: number;
}

const rows = GearProgressionData as readonly Record<string, unknown>[];
const val = (key: string, fallback: number): number => {
  const r = rows.find((x) => String(x.Key) === key);
  const v = r === undefined ? NaN : Number(r.Value);
  return Number.isFinite(v) ? v : fallback;
};

/** data/GearProgressionData.csv (DRAFT, director Dec 14): 5% per level, 20 levels per dungeon. */
export const kDefaultGearUpgrade: GearUpgradeConfig = {
  freeBase: 0, freePerFloor: val('SureLevelsPerFloor', 2), decay: val('ChanceDecay', 0.6), minChance: val('MinChance', 0.05),
  bonusPerLevel: val('BonusPerLevel', 0.05), levelsPerDungeon: val('LevelsPerDungeon', 20),
};
/** Dungeons in the build: the company's gear cap is this x levelsPerDungeon. */
export const kDungeonsOpen = Math.max(1, Math.trunc(val('DungeonsOpen', 1)));

/** The first level of a dungeon's band (dungeon 1 starts at 0). */
export const bandStart = (dungeon: number, cfg: GearUpgradeConfig = kDefaultGearUpgrade): number =>
  cfg.levelsPerDungeon > 0 ? Math.max(0, dungeon - 1) * cfg.levelsPerDungeon : 0;
/** The highest level a piece can reach in this dungeon (Infinity without bands). */
export const bandCap = (dungeon: number, cfg: GearUpgradeConfig = kDefaultGearUpgrade): number =>
  cfg.levelsPerDungeon > 0 ? Math.max(1, dungeon) * cfg.levelsPerDungeon : Infinity;

/** The highest level a slot can have and still be guaranteed its next upgrade on this floor of this dungeon. */
export function guaranteedLevel(floor: number, cfg: GearUpgradeConfig = kDefaultGearUpgrade, dungeon = 1, extraCap = 0): number {
  return Math.max(0, bandStart(dungeon, cfg) + extraCap + cfg.freeBase + cfg.freePerFloor * floor);
}

/** Chance that an upgrade lands on a slot currently at `level` (levels already gained) on `floor` of `dungeon`. 1 = guaranteed,
 *  0 at the dungeon's cap (an earlier dungeon only fills its own band). */
export function upgradeChance(level: number, floor: number, cfg: GearUpgradeConfig = kDefaultGearUpgrade, dungeon = 1, extraCap = 0): number {
  // extraCap: levels a piece's open sockets added to its cap (Phase 8); the sure range moves up with it.
  if (level >= bandCap(dungeon, cfg) + extraCap) return 0;
  const over = level + 1 - guaranteedLevel(floor, cfg, dungeon, extraCap);   // how far the level this would reach is past the floor's guaranteed range
  if (over <= 0) return 1;
  return Math.max(cfg.minChance, Math.pow(cfg.decay, over));
}

/** One roll against `roll01` (a uniform number in [0,1)): true when the upgrade lands. */
export const upgradeLands = (level: number, floor: number, roll01: number, cfg: GearUpgradeConfig = kDefaultGearUpgrade): boolean =>
  roll01 < upgradeChance(level, floor, cfg);

/** Boss-of-floor-10 reward: every party member gets the upgrade, each rolled on their own chance. Returns who it landed on. */
export function bossRewardRolls(levels: readonly number[], floor: number, rolls01: readonly number[], cfg: GearUpgradeConfig = kDefaultGearUpgrade): boolean[] {
  return levels.map((lv, i) => upgradeLands(lv, floor, rolls01[i] ?? 1, cfg));
}
