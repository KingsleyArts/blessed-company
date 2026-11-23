// Goblin Champion (floor 10 boss, director Nov 22). Every number here is a DRAFT to tune after playtests; the stat row is data/EnemyData.csv,
// the two special attacks are data/AbilityData.csv + AbilityEffectData.csv (CrushingStrike, SweepingCleave) with cast times and recovery in castTimes.ts.
// Call Reinforcements has no ability row: it is this block, read by CombatSim (bossReinforce). Only RunManager turns any of it on, so the
// Unreal parity fixtures and soaks are untouched.
import type { BossReinforceConfig, CombatConfig } from './combatSim';

export const kChampionName = 'Champion';
export const kChampionSwingAbilities = ['CrushingStrike', 'SweepingCleave'];

export const shippedReinforcements = (): BossReinforceConfig => ({
  hpThresholds: [0.7, 0.4],   // the first call at 70% health, the second at 40%; each fires once
  intervalSeconds: 0,   // 0 = thresholds only; > 0 also calls every this many seconds
  enemies: ['Grunt', 'Grunt', 'Archer'],   // existing goblin types
  maxActive: 4,   // never more of its called goblins alive at once (a call waits for room)
  castSeconds: 1.5,
  floorsBelow: 4,   // built like floor-6 goblins on floor 10: a called group should pressure the party, not out-scale the boss
});

/** Turns the Champion's rules on in a CombatConfig (the swing abilities ride the swing timer; the boss calls reinforcements). */
export function installChampion(cfg: CombatConfig): void {
  for (const a of kChampionSwingAbilities) if (!cfg.swingAbilities.includes(a)) cfg.swingAbilities.push(a);
  cfg.bossReinforce = shippedReinforcements();
}
