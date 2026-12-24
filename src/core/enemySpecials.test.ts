// The Goblin Shaman's and Infested Forest's special attacks (director Dec 23): each is cast in a fight and does its thing.
import { describe, expect, it } from 'vitest';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { installShippedCastTimes } from './castTimes';
import { loadCombatData } from './combatData';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { ModKind, ModSource, StatId } from './statResolver';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;

function fight(enemies: string[], seconds: number) {
  const cfg = defaultCombatConfig();
  installShippedCastTimes(cfg);
  cfg.hexMovement = true;
  cfg.swingAbilities = ['CrushingBlow', 'RootSlam'];
  const sim = new CombatSim(data, 1, cfg);
  const heroes = ['Warrior', 'Priest', 'Mage'].map((c) => sim.addPartyUnit(c));
  const foes = enemies.map((n) => sim.addEnemy(n, 1));
  const cast = new Set<string>();
  sim.getBus().subscribe('AbilityCast', (e) => cast.add(e.abilityId));
  sim.startFight();
  for (const id of [...heroes, ...foes]) { const u = sim.mutableUnit(id)!; u.stats.addModifier(StatId.Health, ModKind.Multiplier, 1000, ModSource.Buff); u.hp = sim.getUnit(id)!.stats.get(StatId.Health); }
  for (let i = 0; i < seconds / cfg.dt; ++i) sim.step();
  return { sim, cast, foes };
}

describe('dungeon enemy specials', () => {
  it('War Chant, Pack Howl, Web Shot, Root Slam and Grasping Roots are all used', () => {
    expect(fight(['Shaman', 'Grunt'], 30).cast).toContain('WarChant');
    expect(fight(['DireWolf', 'DireWolf'], 30).cast).toContain('PackHowl');
    expect(fight(['GiantSpider'], 30).cast).toContain('WebShot');
    expect(fight(['ForestTreant'], 30).cast).toContain('RootSlam');
    expect(fight(['AncientTreant'], 30).cast).toContain('GraspingRoots');
  });
  it('Bloom waits until an ally is below half health', () => {
    expect(fight(['FaeSpirit', 'Grunt'], 30).cast).not.toContain('SpiritBloom');
  });
});
