// Goblin Champion (floor 10 boss, director Nov 22). Every number here is a DRAFT to tune after playtests; the stat row is data/EnemyData.csv,
// the two special attacks are data/AbilityData.csv + AbilityEffectData.csv (CrushingStrike, SweepingCleave) with cast times and recovery in castTimes.ts.
// Call Reinforcements has no ability row: it is this block, read by CombatSim (bossReinforce). Only RunManager turns any of it on, so the
// Unreal parity fixtures and soaks are untouched.
import type { BossBreathConfig, BossPhaseConfig, BossReinforceConfig, CombatConfig } from './combatSim';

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

/** Phases (director Nov 23: the first version was a flat stat check). Phase 2 at 70%: cooldowns x0.7 so Crushing Strike and Sweeping Cleave overlap, and the Strike marks the
 *  hero in reach with the least max health. Phase 3 at 40%: a War Banner (enemy row WarBanner) the Champion takes 60% less damage behind, which the party attacks first and Divine
 *  Smite can break, and the Champion's damage climbs 10% every 8 s. DRAFT numbers. */
export const shippedPhases = (): BossPhaseConfig => ({
  phase2At: 0.7, phase3At: 0.4, cooldownMult: 0.7, markedStrike: true, bannerEnemy: 'WarBanner', bannerDamageReduction: 0.6, enrageEverySeconds: 8, enrageStep: 0.1,
});

/** Turns the Champion's rules on in a CombatConfig (the swing abilities ride the swing timer; the boss calls reinforcements). */
/** The Ancient Dragon (director Dec 23, DRAFT): the Champion's phases without the mark on the weakest hero, a brazier for the banner, and Dragon's
 *  Breath at three health marks over the half of the room that holds the most heroes. */
export const kDragonName = 'AncientDragon';
export const shippedBreath = (): BossBreathConfig => ({ hpThresholds: [0.75, 0.5, 0.25], castSeconds: 2.5, healthShare: 0.35 });

export function installChampion(cfg: CombatConfig, minions?: readonly string[], boss?: string): void {
  for (const a of kChampionSwingAbilities) if (!cfg.swingAbilities.includes(a)) cfg.swingAbilities.push(a);
  cfg.bossReinforce = shippedReinforcements();
  if (minions) cfg.bossReinforce.enemies = [...minions];
  cfg.bossPhases = shippedPhases();
  cfg.bossBreath = undefined;
  if (boss === kDragonName) {
    cfg.bossPhases = { ...cfg.bossPhases, markedStrike: false, bannerEnemy: 'HoardBrazier' };
    cfg.bossBreath = shippedBreath();
  }
}
