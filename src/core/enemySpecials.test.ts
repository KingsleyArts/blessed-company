// The Goblin Shaman's and Infested Forest's special attacks (director Dec 23): each is cast in a fight and does its thing.
import { describe, expect, it } from 'vitest';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { installShippedCastTimes } from './castTimes';
import { installChampion } from './championConfig';
import { loadCombatData } from './combatData';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { ModKind, ModSource, StatId } from './statResolver';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;

function fight(enemies: string[], seconds: number) {
  const cfg = defaultCombatConfig();
  installShippedCastTimes(cfg);
  cfg.hexMovement = true;
  cfg.swingAbilities = ['CrushingBlow', 'RootSlam', 'TailSweep'];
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

describe("Dragon's Sanctum", () => {
  it('the four enemy specials are all used', () => {
    expect(fight(['KoboldWarrior', 'KoboldWarrior'], 20).cast).not.toContain('PackFury');   // nobody has fallen
    expect(fight(['KoboldSorcerer'], 30).cast).toContain('FireBurst');
    expect(fight(['DragonkinKnight'], 30).cast).toContain('TailSweep');
    expect(fight(['Drake'], 30).cast).toContain('FireBreath');
  });
  it('Pack Fury starts once another kobold falls', () => {
    const f = fight(['KoboldWarrior', 'KoboldWarrior'], 1);
    f.sim.mutableUnit(f.foes[0])!.alive = false;
    for (let i = 0; i < 90; ++i) f.sim.step();
    expect(f.cast).toContain('PackFury');
  });
  it("Dragon's Breath burns the whole party at each health mark and cannot be stopped", () => {
    const cfg = defaultCombatConfig();
    installShippedCastTimes(cfg);
    installChampion(cfg, ['KoboldWarrior'], 'AncientDragon');
    expect(cfg.bossPhases!.markedStrike).toBe(false);
    cfg.bossReinforce = undefined;
    cfg.bossPhases = undefined;
    const sim = new CombatSim(data, 1, cfg);
    const hero = sim.addPartyUnit('Warrior');
    sim.addPartyUnit('Mage');
    const boss = sim.addEnemy('AncientDragon', 1);
    const hits: number[] = [];
    sim.getBus().subscribe('DamageDealt', (e) => { if (e.ability === 'DragonsBreath') hits.push(e.amount); });
    sim.startFight();
    sim.setCards(hero, ['ghost'], new Map([['ghost', 1]]));
    sim.mutableUnit(hero)!.hideLeft = 60;   // hidden by Ghost or Vanish: still burned
    const d = sim.mutableUnit(boss)!;
    d.hp = d.stats.get(StatId.Health) * 0.7;
    for (let i = 0; i < 150 && hits.length === 0; ++i) sim.step();
    expect(hits.length).toBe(2);   // one breath, both heroes
    const h = sim.getUnit(hero)!;
    expect(hits[0]).toBeCloseTo(0.25 * h.stats.get(StatId.Health) * (1 - h.stats.get(StatId.DefensePercent) / 100), 0);
  });
});
