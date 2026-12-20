import { describe, expect, it } from 'vitest';
import { kBasicClasses } from './characters';
import { CastKind, defaultCombatConfig } from './combatSim';
import { data } from './combatTestKit';
import { kDungeons, kHomeDungeon } from './dungeon';
import { hexKey } from './hexGrid';
import { defaultLabConfig, kLabEncounters, kLabPresets, normalizeLab, type LabConfig } from './labConfig';
import { labNumberRows } from './labNumbers';
import { serializeMeta } from './metaSave';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { StatId } from './statResolver';

class CountingStore extends MemoryMetaStore {
  saves = 0;
  override save(text: string): void { ++this.saves; super.save(text); }
}

const make = (store = new CountingStore()) => ({ store, rm: new RunManager(data, store, liveRunManagerOptions(1.1)) });
const cfg = (over: Partial<LabConfig> = {}): LabConfig => ({ ...defaultLabConfig(), ...over });
const combatOnly = (over: Partial<LabConfig> = {}): LabConfig => cfg({ features: { ...kLabPresets[0].features }, ...over });
const fight = (rm: RunManager) => {
  if (rm.isPlacing()) rm.confirmPlacement();
  for (let i = 0; i < 20000 && !rm.getLabResult(); ++i) rm.tick(0.1);
  return rm.getLabResult()!;
};

describe('Gameplay Laboratory', () => {
  it('has at least six encounters made of real enemies', () => {
    expect(kLabEncounters.length).toBeGreaterThanOrEqual(6);
    for (const e of kLabEncounters) for (const n of [...e.enemies, ...e.waveEnemies]) expect(data.findEnemy(n), `${e.id}: ${n}`).toBeTruthy();
  });

  it('repairs a bad configuration', () => {
    const c = normalizeLab({ encounter: 'nope', seed: -4, level: 99, heroes: [{ id: 'ftr_01' }, { id: 'ftr_01' }, { id: 'x' }],
      features: { positioning: false, intents: true, wagers: true, buffs: false } });
    expect(c.encounter).toBe(defaultLabConfig().encounter);
    expect([c.seed, c.level]).toEqual([1, 20]);
    expect(new Set(c.heroes.map((h) => h.id)).size).toBe(3);
    expect(c.features).toEqual({ positioning: false, intents: false, wagers: false, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false });
  });

  it('replays the same fight from the same seed and settings, and never saves', () => {
    const { rm, store } = make();
    rm.startLab(combatOnly());
    const first = fight(rm);
    rm.startLab(combatOnly());
    expect(fight(rm)).toEqual(first);
    expect(store.saves).toBe(0);
    expect(rm.getRunSave()).toBeUndefined();
  });

  it('pays nothing: no Faith, XP, gear or rewards after a won fight', () => {
    const { rm } = make();
    rm.startLab(combatOnly({ encounter: 'melee', level: 10 }));
    const before = serializeMeta(rm.getMeta());
    expect(fight(rm).won).toBe(true);
    expect(serializeMeta(rm.getMeta())).toBe(before);
    expect(rm.getPendingGear()).toEqual([]);
    expect(rm.getCardOffer().ids).toEqual([]);
  });

  it('fields three or four heroes at the chosen level with no gear or Essences', () => {
    const { rm } = make();
    rm.startLab(combatOnly({ level: 1 }));
    const hp = () => rm.getSim()!.getUnits().filter((u) => !u.enemy && !u.summon).map((u) => rm.getSim()!.maxHp(u));
    const low = hp();
    expect(low.length).toBe(3);
    rm.startLab(combatOnly({ level: 10 }));
    hp().forEach((v, i) => expect(v).toBeGreaterThan(low[i]));
    rm.startLab(combatOnly({ heroes: [...defaultLabConfig().heroes, { id: 'ftr_02' }] }));
    expect(hp().length).toBe(4);
  });

  it('switches placement, intent lines, wagers and buffs', () => {
    const { rm } = make();
    rm.startLab(combatOnly());
    expect(rm.isPlacing()).toBe(false);
    expect(rm.wagerOffer()).toBeUndefined();
    expect(rm.buffSlots().every((s) => !s.offer)).toBe(true);

    rm.startLab(cfg({ features: { positioning: true, intents: false, wagers: false, buffs: true, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false } }));
    expect(rm.isPlacing()).toBe(true);
    expect(rm.placementIntents()).toEqual([]);
    expect(rm.placementHeroIntents()).toEqual([]);
    expect(rm.wagerOffer()).toBeUndefined();
    expect(rm.buffSlots().every((s) => !!s.offer)).toBe(true);

    rm.startLab(cfg({ features: { positioning: true, intents: true, wagers: true, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false } }));
    expect(rm.placementIntents().length).toBeGreaterThan(0);
    expect(rm.wagerOffer()).toBeDefined();
  });

  it('the tuning menu cannot override the wager switch during a test fight', () => {
    const { rm } = make();
    rm.startLab(cfg());
    rm.setWagerMode(true);
    expect(rm.wagerOffer()).toBeUndefined();
  });

  it('keeps the placement when the fight is retried', () => {
    const { rm } = make();
    rm.startLab(cfg());
    const hero = rm.placementHeroes()[0];
    const free = rm.placementZone().find((h) => !rm.placementHeroes().some((p) => p.hex.q === h.q && p.hex.r === h.r))!;
    expect(rm.placeHero(hero.name, free)).toBe(true);
    rm.confirmPlacement();
    rm.startLab(cfg());
    expect(rm.placementHeroes().find((p) => p.name === hero.name)!.hex).toEqual(free);
  });

  it('lists the numbers of the heroes and every lab enemy, whatever the encounter', () => {
    for (const e of kLabEncounters) {
      const rows = labNumberRows(data, combatOnly({ encounter: e.id }), 1.1);
      // Each basic class with its advanced classes after it, then every dungeon's enemies in the dungeon's own list.
      const heroes = rows.filter((r) => r.section === 'heroes');
      expect(heroes.map((r) => r.name), e.id).toEqual(['Fighter', 'Warrior', 'Barbarian', 'Healer', 'Priestess', 'Summoner', 'Caster', 'Mage', 'Stormcaller', 'Archer', 'Sharpshooter', 'Trapper', 'Rogue', 'Assassin', 'Duelist']);
      expect(heroes.filter((r) => r.advanced).map((r) => r.base)).toEqual(['BasicFighter', 'BasicFighter', 'BasicHealer', 'BasicHealer', 'BasicCaster', 'BasicCaster', 'BasicArcher', 'BasicArcher', 'BasicRogue', 'BasicRogue']);
      const home = rows.filter((r) => r.section === kHomeDungeon.id);
      expect(home.map((r) => r.name), e.id).toEqual(['Grunt', 'Archer', 'Brute', 'Shaman', 'Cutthroat']);
      for (const d of kDungeons) expect(rows.filter((r) => r.section === d.id).length, d.id).toBeGreaterThanOrEqual(4);
      expect(rows.length).toBe(heroes.length + kDungeons.reduce((n, d) => n + rows.filter((r) => r.section === d.id).length, 0));
      for (const r of rows) expect(r.health!.value * r.damage!.value, r.name).toBeGreaterThan(0);
      expect(heroes.find((r) => r.id === 'BasicCaster')!.cooldowns.length).toBeGreaterThan(0);
    }
  });

  it('reads an enemy the encounter does not field at the floor it does fight on', () => {
    const shaman = (encounter: string) => labNumberRows(data, combatOnly({ encounter }), 1.1).find((r) => r.id === 'Shaman')!;
    const away = shaman('melee'), home = shaman('mixed');
    expect([away.otherFloor, home.otherFloor]).toEqual([3, undefined]);
    expect([away.health!.value, away.damage!.value]).toEqual([home.health!.value, home.damage!.value]);
  });

  it('changes health, damage and cooldowns in a test fight only', () => {
    const { rm } = make();
    const read = () => {
      const sim = rm.getSim()!;
      const u = (name: string) => sim.getUnits().find((x) => x.name === name)!;
      return { hero: sim.maxHp(u('ftr_01')), grunt: sim.maxHp(u('Grunt')), bite: u('Grunt').stats.get(StatId.Damage) };
    };
    rm.startLab(combatOnly());
    const before = read();
    const cooldown = labNumberRows(data, combatOnly(), 1.1).find((r) => r.id === 'BasicCaster')!.cooldowns[0];
    rm.startLab(combatOnly({ numbers: { 'health:ftr_01': 2, 'health:Grunt': 0.5, 'damage:Grunt': 3, [cooldown.key]: 0.5 } }));
    const after = read();
    expect(after.hero).toBeCloseTo(before.hero * 2, 3);
    expect(after.grunt).toBeCloseTo(before.grunt * 0.5, 3);
    expect(after.bite).toBeCloseTo(before.bite * 3, 3);
    expect(rm.getSim()!.config().abilityCooldownMult.get(cooldown.key.split(':')[1])).toBeCloseTo(0.5, 6);

    rm.startRunWithFights(3);
    expect(rm.getSim()!.config().unitStatMult.size).toBe(0);
  });

  it('changes the health share below which a healer heals, in a test fight only', () => {
    const { rm } = make();
    const rows = labNumberRows(data, combatOnly(), 1.1);
    expect(rows.filter((r) => r.healBelow).map((r) => r.name)).toEqual(['Healer']);
    expect(rows.find((r) => r.id === 'BasicHealer')!.healBelow!.value).toBeCloseTo(60, 3);
    const threshold = () => rm.getSim()!.getUnits().find((u) => u.name === 'hlr_01')!.smiteThreshold;
    rm.startLab(combatOnly({ numbers: { 'heal:hlr_01': 90 / 60 } }));
    expect(threshold()).toBeCloseTo(0.9, 6);
    rm.startLab(combatOnly({ numbers: { 'heal:hlr_01': 5 } }));   // never past the whole health bar
    expect(threshold()).toBe(1);
    rm.startRunWithFights(3);
    expect(rm.getSim()!.config().unitStatMult.size).toBe(0);
  });

  it('changes attack range in whole hexes, in a test fight only', () => {
    const { rm } = make();
    const rows = labNumberRows(data, combatOnly(), 1.1);
    const reachOf = (id: string) => kBasicClasses.find((k) => k.Class === id)!.HexReach;   // the shipped numbers, whatever they are
    expect(rows.filter((r) => r.range && !r.enemy).map((r) => [r.name, r.range!.value])).toEqual([['Fighter', reachOf('BasicFighter')], ['Healer', reachOf('BasicHealer')], ['Caster', reachOf('BasicCaster')], ['Archer', reachOf('BasicArcher')], ['Rogue', reachOf('BasicRogue')]]);
    const reach = (name: string) => { const sim = rm.getSim()!; return sim.hexReachOf(sim.getUnits().find((u) => u.name === name)!); };
    rm.startLab(combatOnly({ numbers: { 'range:ftr_01': 3, 'range:Archer': 1 / 3, 'range:hlr_01': 5 / reachOf('BasicHealer') } }));
    expect([reach('ftr_01'), reach('Archer'), reach('hlr_01')]).toEqual([3, 1, 5]);
    rm.startRunWithFights(3);
    expect(rm.getSim()!.config().unitStatMult.size).toBe(0);
  });

  it('fights on a chosen floor with chosen floor scaling, in a test fight only', () => {
    const { rm } = make();
    const grunt = () => { const sim = rm.getSim()!; const u = sim.getUnits().find((x) => x.name === 'Grunt')!; return [sim.maxHp(u), u.stats.get(StatId.Damage)]; };
    rm.startLab(combatOnly({ floor: 1 }));
    const [hp, bite] = grunt();
    rm.startLab(combatOnly({ floor: 4, healthPerFloor: 50, damagePerFloor: 0 }));
    expect(grunt()[0]).toBeCloseTo(hp * 1.5 ** 3, 3);
    expect(grunt()[1]).toBeCloseTo(bite, 3);
    expect(labNumberRows(data, combatOnly({ floor: 4, healthPerFloor: 50 }), 1.1).find((r) => r.name === 'Grunt')!.health!.value).toBeCloseTo(hp * 1.5 ** 3, 3);
    rm.startRunWithFights(3);
    expect(rm.getSim()!.config().floorHealthScaling).toBe(defaultCombatConfig().floorHealthScaling);
    expect(rm.getSim()!.config().floorDamageScaling).toBe(defaultCombatConfig().floorDamageScaling);
  });

  it('shows each hero with their full max Health while being placed, unchanged when the fight starts', () => {
    const { rm } = make();
    rm.startLab(cfg({ level: 8 }));
    const read = () => { const sim = rm.getSim()!; return sim.getUnits().filter((u) => !u.enemy).map((u) => [sim.maxHp(u), u.hp]); };
    expect(rm.isPlacing()).toBe(true);
    const placing = read();
    rm.confirmPlacement();
    expect(read()).toEqual(placing);
    for (const [max, hp] of placing) expect(hp).toBeCloseTo(max, 6);
    rm.startLab(cfg({ level: 1 }));
    expect(read()[0][0]).toBeLessThan(placing[0][0]);
  });

  it('keeps sprite sizes, which only change drawing and never reach the combat rules', () => {
    const config = normalizeLab({ ...defaultLabConfig(), numbers: { 'size:all': 1.2, 'size:Grunt': 0.5 } });
    expect(config.numbers).toEqual({ 'size:all': 1.2, 'size:Grunt': 0.5 });
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1));
    rm.startLab(config);
    expect(rm.getSim()!.config().unitStatMult.size).toBe(0);
  });

  it('lists wasted casts for the casters and healers of a test fight only', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1));
    expect(rm.labFizzles()).toEqual([]);
    rm.startLab(defaultLabConfig());
    fight(rm);
    expect(rm.labFizzles().map((r) => r.name)).toEqual(['Elowen', 'Liriel', 'Shaman']);
  });

  it('changes cast times in seconds, instant abilities included, in a test fight only', () => {
    const rows = labNumberRows(data, defaultLabConfig(), 1);
    const liriel = rows.find((r) => r.name === 'Caster')!;
    const attack = liriel.attackCast!, ability = liriel.cooldowns[0].cast!;
    expect(attack.value).toBeGreaterThan(0);
    expect(ability.value).toBe(0);
    const config = normalizeLab({ ...defaultLabConfig(), castTimes: { [attack.key]: 0.5, [ability.key]: 1.5, all: 2, bad: 3 } });
    expect(config.castTimes).toEqual({ [attack.key]: 0.5, [ability.key]: 1.5, all: 2 });
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1));
    rm.startLab(config);
    const cfg = rm.getSim()!.config();
    expect(cfg.autoCastTimes.get(attack.key.split(':')[1])).toBe(0.5);
    expect(cfg.abilityCastTimes.get(ability.key.split(':')[1])).toBe(1.5);
    expect(cfg.castTimeScale).toBe(2);
    rm.startLab(defaultLabConfig());
    expect(rm.getSim()!.config().castTimeScale).toBe(1);
  });

  it("makes an enemy's swing ability instant at 0 instead of falling back to the attack windup", () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1));
    rm.startLab(normalizeLab({ ...defaultLabConfig(), castTimes: { 'ability:CrushingBlow': 0 } }));
    const casts: string[] = [];
    rm.getSim()!.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === 'Crushing Blow' || e.abilityId === 'CrushingBlow') casts.push(e.abilityId); });
    let telegraphed = false;
    if (rm.isPlacing()) rm.confirmPlacement();
    for (let i = 0; i < 20000 && !rm.getLabResult(); ++i) {
      rm.tick(0.05);
      if (rm.getSim()!.getUnits().some((u) => u.castKind === CastKind.Ability && u.castAbility === 'CrushingBlow')) telegraphed = true;
    }
    expect(casts.length).toBeGreaterThan(0);
    expect(telegraphed).toBe(false);
  });

  it("times a healer's heal cast and damage cast apart", () => {
    const elowen = labNumberRows(data, defaultLabConfig(), 1).find((r) => r.name === 'Healer')!;
    const damage = elowen.attackCast!, heal = elowen.healCast!;
    const castSeconds = (castTimes: Record<string, number>) => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1));
      rm.startLab(normalizeLab({ ...defaultLabConfig(), castTimes }));
      if (rm.isPlacing()) rm.confirmPlacement();
      const seen = { heal: 0, damage: 0 };
      const sim = rm.getSim()!;
      const u = sim.getUnits().find((x) => x.healer && !x.enemy)!;
      for (let i = 0; i < 20000 && !rm.getLabResult() && !(seen.heal && seen.damage); ++i) {
        rm.tick(0.05);
        if (u.castKind === CastKind.AutoHeal) seen.heal = u.castTotal;
        if (u.castKind === CastKind.Auto) seen.damage = u.castTotal;
      }
      return seen;
    };
    const shipped = castSeconds({});
    const slowHeal = castSeconds({ [heal.key]: heal.value * 2 });
    expect(slowHeal.heal).toBeCloseTo(shipped.heal * 2, 6);
    expect(slowHeal.damage).toBeCloseTo(shipped.damage, 6);
    const slowDamage = castSeconds({ [damage.key]: damage.value * 2 });
    expect(slowDamage.damage).toBeCloseTo(shipped.damage * 2, 6);
    expect(slowDamage.heal).toBeCloseTo(shipped.heal, 6);
    const noDamageCast = castSeconds({ [damage.key]: 0 });
    expect(noDamageCast.heal).toBeCloseTo(shipped.heal, 6);
  });

  it('a normal run started afterwards is not a test fight', () => {
    const { rm } = make();
    rm.startLab(combatOnly());
    rm.startRunWithFights(3);
    expect(rm.getLab()).toBeUndefined();
  });
});

describe('lab currency switches', () => {
  it('keeps the healer exception switch when it is saved on', () => {
    expect(normalizeLab({ features: { holdHealerException: true } }).features.holdHealerException).toBe(true);
  });

  it('are off for an older saved configuration and for anything but true', () => {
    const off = { gold: false, gems: false, faith: false, renown: false, permits: false };
    expect(normalizeLab({}).currencies).toEqual(off);
    expect(normalizeLab({ currencies: { gold: 'yes', gems: 1 } }).currencies).toEqual(off);
    expect(normalizeLab({ currencies: { faith: true } }).currencies).toEqual({ ...off, faith: true });
  });
});

describe('lab numbers per class', () => {
  it('moves a per-character change to the class and leaves enemies and cooldowns alone', () => {
    const c = normalizeLab({ numbers: { 'health:ftr_01': 2, 'size:hlr_01': 1.5, 'health:Grunt': 0.5, 'cooldown:ShieldBrace': 0.5 } });
    expect(c.numbers).toEqual({ 'health:BasicFighter': 2, 'size:BasicHealer': 1.5, 'health:Grunt': 0.5, 'cooldown:ShieldBrace': 0.5 });
  });
});

describe('laboratory placement', () => {
  const start = (rm: RunManager, over: Partial<ReturnType<typeof defaultLabConfig>> = {}): void => rm.startLab({ ...defaultLabConfig(), ...over });
  const spots = (rm: RunManager): string => JSON.stringify(rm.placementHeroes().map((h) => [h.name, h.hex]));

  it('keeps a moved hero through a restart, before Start Fight', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    start(rm);
    const hero = rm.placementHeroes()[0];
    const free = rm.placementZone().find((h) => rm.placementHeroes().every((o) => hexKey(o.hex) !== hexKey(h)))!;
    expect(rm.placeHero(hero.name, free)).toBe(true);
    const before = spots(rm);
    start(rm, { features: { ...defaultLabConfig().features, heroTactics: true }, tactics: { BasicFighter: ['guard_ally'] } });
    expect(spots(rm)).toBe(before);
  });

  it('adds one row for a North or South entry, and nothing for East or West', () => {
    const rows = (entry: 'north' | 'south' | 'east' | 'west', extraRow: boolean): [number, number] => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      start(rm, { entry, features: { ...defaultLabConfig().features, extraRow } });
      return [new Set(rm.placementZone().map((h) => h.r)).size, rm.placementZone().length];
    };
    for (const e of ['north', 'south'] as const) {
      expect(rows(e, false)[0]).toBe(3);
      expect(rows(e, true)[0]).toBe(4);
    }
    for (const e of ['east', 'west'] as const) expect(rows(e, true)).toEqual(rows(e, false));
  });

  it('gives an advanced class its own health and damage, and a basic class\'s only to heroes still basic', () => {
    const { rm } = make();
    const hp = (id: string) => { const sim = rm.getSim()!; return sim.maxHp(sim.getUnits().find((u) => u.name === id)!); };
    const dmg = (id: string) => rm.getSim()!.getUnits().find((u) => u.name === id)!.stats.get(StatId.Damage);
    for (const level of [5, 12]) {   // a basic Healer, then a promoted one (the first path is picked above level 10)
      rm.startLab(combatOnly({ level }));
      const [h0, d0] = [hp('hlr_01'), dmg('hlr_01')];
      rm.startLab(combatOnly({ level, numbers: { 'health:BasicHealer': 2, 'damage:BasicHealer': 3 } }));
      expect(hp('hlr_01'), `basic key at level ${level}`).toBeCloseTo(level === 5 ? h0 * 2 : h0, 3);
      expect(dmg('hlr_01')).toBeCloseTo(level === 5 ? d0 * 3 : d0, 3);
      rm.startLab(combatOnly({ level, numbers: { 'health:Priest': 2, 'damage:Priest': 3 } }));
      expect(hp('hlr_01'), `advanced key at level ${level}`).toBeCloseTo(level === 12 ? h0 * 2 : h0, 3);
      expect(dmg('hlr_01')).toBeCloseTo(level === 12 ? d0 * 3 : d0, 3);
    }
  });

  it('shows a promoted class\'s own cooldown and its stats at the level it starts at', () => {
    const rows = labNumberRows(data, combatOnly({ level: 3 }), 1.1);
    const priest = rows.find((r) => r.id === 'Priest')!;
    expect(priest.cooldowns[0].value).toBe(data.findClassRow('hlr_01', 'Priest')!.ActiveCooldown);
    expect(priest.range).toBeUndefined();   // reach, attack time and heal rule belong to the basic class
    expect(priest.health!.value).toBeGreaterThan(0);
  });
});
