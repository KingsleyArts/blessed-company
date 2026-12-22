// The advanced classes built Dec 16: the original Summoner on promotion, and the Stormcaller, Sharpshooter, Duelist and Ranger (the Trapper was retired for the Ranger, Dec 22).
import { describe, expect, it } from 'vitest';
import { ADV } from './advancedTune';
import { installShippedCastTimes } from './castTimes';
import { characterClass, kStarterIds, skillTextById } from './characters';
import { CardDeck, cardDef } from './cards';
import { CombatSim, FightState, defaultCombatConfig, kHexSpacing, type CombatConfig } from './combatSim';
import { data, EffectValue, Freeze, Hardy, Place } from './combatTestKit';
import { DamageTag, type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { makeMeta } from './metaSave';
import { kAdvancedClasses, kPromotionFee, offeredPathsOf, pathsOf, promotionRefusal } from './promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { xpForLevel } from './heroLevel';
import { completeTraining2 } from './roster';
import { StatId } from './statResolver';

const hexCfg = (paths: [string, string][]): CombatConfig => { const c = defaultCombatConfig(); c.hexMovement = true; c.heroPaths = new Map(paths); return c; };
const at = (sim: CombatSim, id: UnitId, q: number, r: number): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
/** Damage events as [source, target, amount]. */
const hitsOf = (sim: CombatSim): { s: UnitId; t: UnitId; a: number; tags: number; ability: string }[] => {
  const out: { s: UnitId; t: UnitId; a: number; tags: number; ability: string }[] = [];
  sim.getBus().subscribe('DamageDealt', (e) => out.push({ s: e.source, t: e.target, a: e.amount, tags: e.tags, ability: e.ability ?? '' }));
  return out;
};

describe('advanced class list', () => {
  it('every basic class has two paths, each with a ClassData row, an active, a passive and text', () => {
    for (const hero of ['ftr_01', 'hlr_01', 'cst_01', 'arc_01', 'rog_01']) expect(pathsOf(hero).length, hero).toBe(2);
    expect(pathsOf('cst_01').map((a) => a.id)).toEqual(['Mage', 'Stormcaller']);
    expect(pathsOf('arc_01').map((a) => a.id)).toEqual(['Sharpshooter', 'Ranger']);
    expect(pathsOf('rog_01').map((a) => a.id)).toEqual(['Assassin', 'Duelist']);
    for (const a of kAdvancedClasses) {
      const row = data.findClassRow(a.id)!;
      expect(row, a.id).toBeDefined();
      if (['Stormcaller', 'Sharpshooter', 'Ranger', 'Duelist'].includes(a.id)) for (const id of [row.AbilityId, row.PassiveId]) expect(skillTextById(id)?.Text, id).toBeTruthy();
      if (row.AbilityId !== '') expect(data.findAbility(row.AbilityId)?.EffectIds.length, a.id).toBeGreaterThan(0);
    }
  });

  it('the Ranger is offered like any other path (no testing switch) and a promoted Archer shows its skills', () => {
    expect(offeredPathsOf('arc_01', false).map((a) => a.id)).toEqual(['Sharpshooter', 'Ranger']);
    expect(offeredPathsOf('arc_01', true).map((a) => a.id)).toEqual(['Sharpshooter', 'Ranger']);
    const m = makeMeta();
    expect(promotionRefusal(m, 'arc_01', 'Ranger', 10)).toBe('');
    expect(promotionRefusal(m, 'arc_01', 'Trapper', 10)).toBe('no such path');   // retired
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const archer = kStarterIds.find((id) => characterClass(id) === 'BasicArcher')!;   // a hero the new company owns
    const sheet = (): ReturnType<RunManager['getHeroes']>[number] => rm.getHeroes().find((h) => h.className === archer)!;
    completeTraining2(rm.getMeta());   // the Archer joins after Training
    rm.getMeta().heroXp.set(archer, xpForLevel(10));
    expect(sheet().promotion.paths.map((p) => p.id)).toEqual(['Sharpshooter', 'Ranger']);
    expect(rm.templeBuy(`Promote:${archer}:Ranger`)).toBe(true);
    expect(sheet().promotion.chosen).toBe('Ranger');
    expect(sheet().skills.map((s) => s.id)).toEqual(expect.arrayContaining(['ArrowShot', 'RunDown', 'SteadyAim', 'Relentless']));
  });
});

describe('testing skip-ahead (debugPromotionReady)', () => {
  it('owns all 20 characters at level 10 with Faith for every promotion, keeps what is already there, and is refused during a run', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.getMeta().heroXp.set('ftr_01', xpForLevel(12));   // XP an older save held past level 10 is not lowered
    expect(rm.debugPromotionReady()).toBe(20);
    const heroes = rm.getHeroes();
    expect(heroes.length).toBe(20);
    expect(heroes.every((h) => h.owned && h.level === 10 && h.promotion.canPromote)).toBe(true);
    expect(rm.getMeta().gold).toBe(20 * kPromotionFee);
    expect(rm.getMeta().heroXp.get('ftr_01')).toBe(xpForLevel(12));
    expect(rm.getMeta().slot4).toBe(true);
    for (const h of heroes) expect(rm.templeBuy(`Promote:${h.className}:${h.promotion.paths[0].id}`), h.className).toBe(true);
    expect(rm.getMeta().gold).toBe(0);
    rm.getMeta().gold = 123456;
    expect(rm.debugPromotionReady()).toBe(0);   // again: nobody left to promote, and Faith is never lowered
    expect(rm.getMeta().gold).toBe(123456);
    rm.setParty(rm.autoParty());
    rm.startNewRun(3);
    expect(rm.debugPromotionReady()).toBe(-1);
  });
});

describe('Summoner (the original: the hero attacks, the spirits heal)', () => {
  it('a Healer promoted to Summoner takes Spirit Bolt in place of Mend; the other Healer path keeps Mend', () => {
    const s = data.findClassRow('hlr_01', 'Summoner')!, p = data.findClassRow('hlr_01', 'Priest')!;
    expect(s.AutoActionId).toBe('SpiritBolt');
    expect(s.AutoKit).toBe('Summoner');
    expect(s.PassiveId).toBe('LingeringRemedy');
    expect(s.KitClass).toBe('BasicHealer');
    expect(p.AutoActionId).toBe('HealerMend');
    expect(p.AutoKit).toBeUndefined();
  });

  it('in a fight the Summoner hero deals damage with the bolt and the standing spirit heals the hurt ally', () => {
    const sim = new CombatSim(data, 3, hexCfg([['hlr_01', 'Summoner']]));
    const h = sim.addPartyUnit('hlr_01'), f = sim.addPartyUnit('ftr_01');
    for (const e of ['Grunt', 'Grunt', 'Brute']) sim.addEnemy(e, 2);
    const hits = hitsOf(sim);
    let heals = 0;
    sim.getBus().subscribe('HealApplied', (e) => { if (e.source === h && e.effectiveAmount > 0) ++heals; });
    sim.startFight();
    sim.mutableUnit(f)!.hp = 100;
    for (let i = 0; i < 30 * 25 && sim.getState() === FightState.Running; ++i) sim.step();
    const hero = sim.getUnit(h)!;
    expect(hero.spiritHeals).toBe(true);
    expect(sim.getUnits().some((u) => u.summon && u.owner === h && u.spiritHeals)).toBe(true);
    expect(hits.some((x) => x.s === h && (x.tags & DamageTag.Auto) !== 0 && (x.tags & DamageTag.Summon) === 0)).toBe(true);   // the hero's own bolt
    expect(heals).toBeGreaterThan(0);   // credited to the Summoner: the spirit's pulses
  });

  it('Mend Essences are not offered to a party whose only Healer is a Summoner', () => {
    const deck = new CardDeck();
    const party = ['hlr_01', 'ftr_01', 'arc_01'];
    for (const id of ['h_splash_mend', 'h_remedy_touch', 's_spotter', 'h_watchful_eye']) expect(deck.eligible(cardDef(id)!, party), id).toBe(true);
    deck.heroActives.set('hlr_01', 'GreaterSpirit');
    deck.heroAttacks.set('hlr_01', 'SpiritBolt');
    for (const id of ['h_splash_mend', 'h_remedy_touch', 's_spotter', 'h_watchful_eye']) expect(deck.eligible(cardDef(id)!, party), id).toBe(false);
    expect(deck.eligible(cardDef('h_thick_remedy')!, party)).toBe(true);   // Lingering Remedy is kept
    deck.heroAttacks.clear();
    deck.heroActives.set('hlr_01', 'GroupHeal');   // a Priestess keeps Mend
    for (const id of ['h_splash_mend', 'h_remedy_touch', 's_spotter']) expect(deck.eligible(cardDef(id)!, party), id).toBe(true);
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.getMeta().heroPath.set('hlr_01', 'Summoner');
    rm.startNewRun(3);
    expect([...rm.getFlow().getDeck().heroAttacks]).toEqual([['hlr_01', 'SpiritBolt']]);
  });
});

describe('promoted tuning of the older classes', () => {
  it('a Priestess promoted from a Healer heals more with Healing Chorus, more often; the older Priest hero is unchanged', () => {
    const chorus = (hero: string, path: string): { heal: number; cooldown: number } => {
      const sim = new CombatSim(data, 2, hexCfg(path === '' ? [] : [[hero, path]]));
      const h = sim.addPartyUnit(hero), f = sim.addPartyUnit('ftr_01');
      sim.addEnemy('Grunt', 1);
      sim.startFight();
      sim.step();
      const t = sim.mutableUnit(f)!;
      t.hp = 1;
      let heal = 0;
      sim.getBus().subscribe('HealApplied', (e) => { if (e.source === h && e.target === f) heal += e.effectiveAmount; });
      expect(sim.forceCastAbility(h, 'GroupHeal')).toBe(true);
      return { heal, cooldown: sim.primaryAbilityCooldown(h).total };
    };
    const old = chorus('Priest', ''), promoted = chorus('hlr_01', 'Priest');
    expect(old.cooldown).toBe(data.findAbility('GroupHeal')!.Cooldown);
    expect(promoted.cooldown).toBe(7);
    expect(promoted.heal).toBeCloseTo(old.heal * 1.88, 3);
  });
});

describe('Stormcaller', () => {
  const setup = () => {
    const sim = new CombatSim(data, 5, hexCfg([['cst_01', 'Stormcaller']]));
    const c = sim.addPartyUnit('cst_01'), a = sim.addPartyUnit('arc_01');
    const foes = [0, 1, 2, 3, 4].map(() => sim.addEnemy('Brute', 3));
    at(sim, c, 0, 0); at(sim, a, -1, 0);
    [2, 3, 4, 5].forEach((q, i) => at(sim, foes[i], q, 0));   // a line one hex apart
    at(sim, foes[4], 9, 0);   // far from the line
    for (const id of [c, a, ...foes]) Freeze(sim, id);
    sim.startFight();
    sim.step();   // Eager Spark makes the active ready at once, so the first Arc Lightning has been cast here: clear what it left
    for (const id of foes) { sim.mutableUnit(id)!.shockLeft = 0; Hardy(sim, id); }   // whole hits are dealt, whatever the shipped health
    return { sim, c, a, foes };
  };

  it('Arc Lightning strikes the target, then jumps to three more enemies within reach, each for 75% of the hit before, none twice', () => {
    const { sim, c, foes } = setup();
    const u = sim.mutableUnit(c)!;
    u.target = foes[0];
    u.stats.setBase(StatId.CritChance, 0);
    const hits = hitsOf(sim);
    let chain: { x: number; y: number }[] = [];
    sim.getBus().subscribe('ChainFx', (e) => { chain = e.points; });
    expect(sim.forceCastAbility(c)).toBe(true);
    const arc = hits.filter((h) => h.s === c && h.ability === 'ArcLightning');
    expect(arc.map((h) => h.t)).toEqual(foes.slice(0, 4));
    const def = 1 - sim.getUnit(foes[0])!.stats.get(StatId.DefensePercent) / 100, dmg = u.stats.get(StatId.Damage);
    arc.forEach((h, i) => expect(h.a).toBeCloseTo(dmg * EffectValue('ArcLightning_1') * ADV.arcFalloff ** i * def, 4));
    expect(chain.length).toBe(5);   // the caster and four enemies
    expect(sim.getUnit(foes[4])!.shockLeft).toBe(0);   // out of jump reach
  });

  it('Shock: enemies it hit take 10% more from every hero for 4 s, and the hit that applies it is not raised', () => {
    const { sim, c, a, foes } = setup();
    sim.mutableUnit(c)!.target = foes[0];
    const before = sim.dealDamage(a, foes[1], 1, DamageTag.Ability);
    expect(sim.forceCastAbility(c)).toBe(true);
    expect(sim.getUnit(foes[1])!.shockLeft).toBe(ADV.shockSeconds);
    expect(sim.dealDamage(a, foes[1], 1, DamageTag.Ability)).toBeCloseTo(before * (1 + ADV.shockBonus), 4);
    for (let i = 0; i < 30 * 4 + 2; ++i) sim.step();
    expect(sim.getUnit(foes[1])!.shockLeft).toBe(0);
  });

  it('keeps Spark Bolt and Overcharge, and an Overcharge burst Shocks', () => {
    const sim = new CombatSim(data, 5, hexCfg([['cst_01', 'Stormcaller']]));
    const c = sim.addPartyUnit('cst_01'), g = sim.addEnemy('Brute', 5);
    at(sim, c, 0, 0); at(sim, g, 2, 0);
    Freeze(sim, c); Freeze(sim, g);
    Hardy(sim, g);   // outlasts the bolts, whatever the shipped health
    sim.mutableUnit(g)!.stats.setBase(StatId.Damage, 0.01);
    const hits = hitsOf(sim);
    sim.startFight();
    for (let i = 0; i < 30 * 8 && !hits.some((h) => h.ability === 'Overcharge'); ++i) { sim.step(); sim.mutableUnit(c)!.abilityTimer = 0; }   // no Arc Lightning: only bolts
    expect(hits.some((h) => h.ability === 'Overcharge')).toBe(true);
    expect(sim.getUnit(g)!.shockLeft).toBeGreaterThan(0);
  });
});

describe('Sharpshooter', () => {
  it('Long Sight: reaches four hexes, and Arrow Shot deals 8% more for each hex beyond the first', () => {
    const shot = (path: string, hexes: number): number => {
      const sim = new CombatSim(data, 2, hexCfg(path === '' ? [] : [['arc_02', path]]));
      const a = sim.addPartyUnit('arc_02'), g = sim.addEnemy('Brute', 4);
      at(sim, a, 0, 0); at(sim, g, hexes, 0);
      Freeze(sim, a); Freeze(sim, g);
      sim.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
      sim.startFight();
      sim.step();
      return sim.dealDamage(a, g, 1, DamageTag.Auto) / sim.getUnit(a)!.stats.get(StatId.Damage);
    };
    const base = shot('Sharpshooter', 1);
    expect(shot('Sharpshooter', 2)).toBeCloseTo(base * 1.08, 4);
    expect(shot('Sharpshooter', 4)).toBeCloseTo(base * 1.24, 4);
    // Reach: an enemy four hexes away is attacked by a Sharpshooter standing still, not by a plain Archer.
    const reaches = (path: string): boolean => {
      const sim = new CombatSim(data, 2, hexCfg(path === '' ? [] : [['arc_02', path]]));
      const a = sim.addPartyUnit('arc_02'), g = sim.addEnemy('Brute', 4);
      at(sim, a, 0, 0); at(sim, g, 4, 0);
      Freeze(sim, a); Freeze(sim, g);
      const hits = hitsOf(sim);
      sim.startFight();
      for (let i = 0; i < 30 * 4; ++i) { sim.step(); sim.mutableUnit(a)!.abilityTimer = 0; }
      return hits.some((h) => h.s === a && (h.tags & DamageTag.Auto) !== 0);
    };
    expect(reaches('Sharpshooter')).toBe(true);
    expect(reaches('')).toBe(false);
  });

  it('Aimed Shot picks the healer, then an archer, then the most health, anywhere in the room, and ignores Defense', () => {
    const sim = new CombatSim(data, 2, hexCfg([['arc_01', 'Sharpshooter']]));
    const a = sim.addPartyUnit('arc_01');
    const brute = sim.addEnemy('Brute', 3), archer = sim.addEnemy('Archer', 3), shaman = sim.addEnemy('Shaman', 3);
    at(sim, a, -4, 0); at(sim, brute, 0, 0); at(sim, archer, 4, 0); at(sim, shaman, 6, 0);
    for (const id of [a, brute, archer, shaman]) Freeze(sim, id);
    sim.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
    sim.startFight();
    sim.step();
    const hits = hitsOf(sim);
    const order: UnitId[] = [];
    for (let n = 0; n < 3; ++n) {
      hits.length = 0;
      expect(sim.forceCastAbility(a)).toBe(true);
      const t = hits.find((h) => h.ability === 'AimedShot')!.t;
      order.push(t);
      sim.mutableUnit(t)!.hp = 0.0001;
      sim.dealDamage(a, t, 1, DamageTag.Ability);   // remove it for the next shot
    }
    expect(order).toEqual([shaman, archer, brute]);
    // Defense: a Brute behind 50% Defense takes the whole shot.
    const sim2 = new CombatSim(data, 2, hexCfg([['arc_01', 'Sharpshooter']]));
    const a2 = sim2.addPartyUnit('arc_01'), b2 = sim2.addEnemy('Brute', 3);
    at(sim2, a2, 0, 0); at(sim2, b2, 3, 0);
    Hardy(sim2, b2);   // outlasts the shot, so the whole hit is dealt
    sim2.mutableUnit(a2)!.stats.setBase(StatId.CritChance, 0);
    sim2.mutableUnit(b2)!.stats.setBase(StatId.DefensePercent, 50);
    sim2.startFight();
    sim2.step();
    const hits2 = hitsOf(sim2);
    expect(sim2.forceCastAbility(a2)).toBe(true);
    expect(hits2[0].a).toBeCloseTo(EffectValue('AimedShot_1') * sim2.getUnit(a2)!.stats.get(StatId.Damage), 4);
    expect(sim2.dealDamage(a2, b2, 1, DamageTag.Ability)).toBeCloseTo(0.5 * sim2.getUnit(a2)!.stats.get(StatId.Damage), 4);   // other hits still meet it
  });

  it('with cast times on, Aimed Shot takes its aim time', () => {
    const cfg = hexCfg([['arc_01', 'Sharpshooter']]);
    installShippedCastTimes(cfg);
    const sim = new CombatSim(data, 2, cfg);
    const a = sim.addPartyUnit('arc_01'), b = sim.addEnemy('Brute', 6);
    at(sim, a, 0, 0); at(sim, b, 3, 0);
    Freeze(sim, a); Freeze(sim, b);
    Hardy(sim, b);   // lives through the aim time, whatever the shipped health
    sim.mutableUnit(b)!.stats.setBase(StatId.Damage, 0.01);
    const hits = hitsOf(sim);
    let castAt = -1, hitAt = -1;
    sim.startFight();
    for (let i = 0; i < 30 * 20 && hitAt < 0; ++i) {
      sim.step();
      if (castAt < 0 && sim.getUnit(a)!.castAbility === 'AimedShot') castAt = sim.getTime();
      if (hits.some((h) => h.ability === 'AimedShot')) hitAt = sim.getTime();
    }
    expect(castAt).toBeGreaterThan(0);
    expect(hitAt - castAt).toBeCloseTo(ADV.aimedShotCast, 1);
  });
});

describe('Duelist', () => {
  it('Challenge steps to the enemy with the most health within 3 hexes and strikes it; it deals 25% less and the Duelist takes 30% less', () => {
    const sim = new CombatSim(data, 2, hexCfg([['rog_01', 'Duelist']]));
    const r = sim.addPartyUnit('rog_01');
    const grunt = sim.addEnemy('Grunt', 1), brute = sim.addEnemy('Brute', 1), far = sim.addEnemy('Brute', 9);
    at(sim, r, 0, 0); at(sim, grunt, 1, 0); at(sim, brute, 3, 0); at(sim, far, 7, 0);
    for (const id of [grunt, brute, far]) Freeze(sim, id);
    Hardy(sim, brute);   // outlasts the strike, and stays the one with the most health
    const d = sim.mutableUnit(r)!;
    d.stats.setBase(StatId.CritChance, 0);
    d.parryLeft = 99;   // keep Parry out of this test
    sim.startFight();
    sim.step();
    const hits = hitsOf(sim), bruteDamage = sim.getUnit(brute)!.stats.get(StatId.Damage);
    expect(sim.forceCastAbility(r)).toBe(true);
    const b = sim.getUnit(brute)!;
    expect(Math.hypot(d.x - b.x, d.y - b.y)).toBeLessThan(kHexSpacing * 1.1);
    expect(d.target).toBe(brute);
    const hit = hits.find((h) => h.ability === 'Challenge')!;
    expect(hit.t).toBe(brute);
    expect(hit.a).toBeCloseTo(EffectValue('Challenge_2') * d.stats.get(StatId.Damage) * (1 - b.stats.get(StatId.DefensePercent) / 100), 4);
    expect(b.stats.get(StatId.Damage)).toBeCloseTo(bruteDamage * 0.75, 4);
    expect(d.dmgReduction).toBeCloseTo(0.3, 6);
    for (let i = 0; i < 30 * 4 + 2; ++i) { sim.step(); sim.mutableUnit(brute)!.hp = sim.maxHp(b); d.hp = sim.maxHp(d); }
    expect(b.stats.get(StatId.Damage)).toBeCloseTo(bruteDamage, 4);
    expect(d.dmgReductionLeft).toBeLessThanOrEqual(0);
  });

  it('Parry cuts one hit every 4 s, and the next hit of the Duelist deals more', () => {
    const sim = new CombatSim(data, 2, hexCfg([['rog_01', 'Duelist']]));
    const r = sim.addPartyUnit('rog_01'), g = sim.addEnemy('Brute', 5);
    at(sim, r, 0, 0); at(sim, g, 1, 0);
    Freeze(sim, r); Freeze(sim, g);
    const d = sim.mutableUnit(r)!, e = sim.mutableUnit(g)!;
    d.stats.setBase(StatId.CritChance, 0);
    e.stats.setBase(StatId.CritChance, 0);
    let parries = 0;
    sim.getBus().subscribe('ParryFx', () => { ++parries; });
    const full = e.stats.get(StatId.Damage) * (1 - d.stats.get(StatId.DefensePercent) / 100);
    expect(sim.dealDamage(g, r, 1, DamageTag.Auto)).toBeCloseTo(full * (1 - ADV.parryCut), 4);
    expect(parries).toBe(1);
    expect(sim.dealDamage(g, r, 1, DamageTag.Auto)).toBeCloseTo(full, 4);   // the next hit lands whole
    const plain = d.stats.get(StatId.Damage) * (1 - e.stats.get(StatId.DefensePercent) / 100);
    expect(sim.dealDamage(r, g, 1, DamageTag.Auto)).toBeCloseTo(plain * (1 + ADV.parryBonus), 4);
    expect(sim.dealDamage(r, g, 1, DamageTag.Auto)).toBeCloseTo(plain, 4);
    sim.startFight();
    d.hp = e.hp = 1e6;
    for (let i = 0; i < 30 * 7; ++i) { sim.step(); d.abilityTimer = 0; }
    expect(parries).toBeGreaterThanOrEqual(2);   // ready again within 4 s
  });

  it('keeps Twin Daggers and Momentum: a kill makes Challenge ready again', () => {
    const row = data.findClassRow('rog_01', 'Duelist')!;
    expect([row.AutoActionId, row.AbilityId, row.PassiveId, row.AdvancedPassiveId]).toEqual(['TwinDaggers', 'Challenge', 'Momentum', 'Parry']);
    const sim = new CombatSim(data, 2, hexCfg([['rog_01', 'Duelist']]));
    const r = sim.addPartyUnit('rog_01'), g = sim.addEnemy('Grunt', 1), other = sim.addEnemy('Brute', 1);
    at(sim, r, 0, 0); at(sim, g, 1, 0); at(sim, other, 6, 0);
    Freeze(sim, other);
    sim.startFight();
    sim.step();
    sim.mutableUnit(r)!.abilityTimer = 0;
    sim.mutableUnit(g)!.hp = 1;
    sim.dealDamage(r, g, 1, DamageTag.Auto);
    expect(sim.getUnit(g)!.alive).toBe(false);
    // Momentum cuts the cooldown by 3 s (pacing trial Dec 17; it used to make the ability ready at once)
    expect(sim.getUnit(r)!.abilityTimer).toBeGreaterThanOrEqual(3 - 1e-6);
  });
});

describe('Ranger (Run Down and Relentless, Dec 22)', () => {
  const setup = (foes: [string, number, number][] = [['Shaman', 0, 0]]) => {   // the Ranger stands at the back of the room, hex -5; the room is about 5 hexes either side of the middle
    const sim = new CombatSim(data, 2, hexCfg([['arc_01', 'Ranger']]));
    const a = sim.addPartyUnit('arc_01');
    const ids = foes.map(([name]) => sim.addEnemy(name, 3));
    at(sim, a, -5, 0);
    foes.forEach(([, q, r], i) => at(sim, ids[i], q, r));
    for (const id of [a, ...ids]) Freeze(sim, id);
    for (const id of ids) Hardy(sim, id, 3);
    sim.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
    sim.startFight();
    sim.step();
    return { sim, a, ids, u: sim.mutableUnit(a)! };
  };

  it('has the drafted stats and the new active and passive', () => {
    const { u } = setup();
    expect([u.advancedClass, u.abilityId, u.passiveId]).toEqual(['Ranger', 'RunDown', 'Relentless']);
    const base = data.findClassRow('Ranger')!.BaseStats;
    expect([base.HP, base.Damage]).toEqual([125, 10]);
    expect(base.AttackPerSec).toBeCloseTo(1.15, 5);
    expect(data.findAbility('RunDown')?.Cooldown).toBe(8);
  });

  it('Run Down steps to a firing spot within three hexes, looses three arrows at the healer and sets Relentless to its most stacks', () => {
    const { sim, a, ids, u } = setup([['Grunt', -3, 0], ['Shaman', 0, 0]]);   // the healer is past her reach, the Grunt is nearer: the healer still comes first
    const [grunt, shaman] = ids, hits = hitsOf(sim), x0 = u.x;
    expect(sim.forceCastAbility(a)).toBe(true);
    const moved = Math.abs(u.x - x0);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(3 * kHexSpacing * 1.01);
    expect(Math.hypot(sim.getUnit(shaman)!.x - u.x, sim.getUnit(shaman)!.y - u.y)).toBeLessThanOrEqual(3 * kHexSpacing * 1.001);   // her reach in hex mode
    expect(u.target).toBe(shaman);
    const arrows = hits.filter((h) => h.ability === 'RunDown');
    expect(arrows.length).toBe(3);
    expect(arrows.every((h) => h.t === shaman)).toBe(true);
    expect(arrows[0].a).toBeCloseTo(EffectValue('RunDown_2') * u.stats.get(StatId.Damage) * (1 - sim.getUnit(shaman)!.stats.get(StatId.DefensePercent) / 100), 3);
    expect(u.ess.relTarget).toBe(shaman);
    expect(u.ess.relStacks).toBe(Math.round(ADV.relentlessMax));
    expect(hits.some((h) => h.t === grunt)).toBe(false);
  });

  it('Run Down does not move a Ranger whose target is already in reach, and does nothing when every enemy is beyond the chase', () => {
    const near = setup([['Shaman', -2, 0]]);   // three hexes: already in reach
    const x0 = near.u.x;
    expect(near.sim.forceCastAbility(near.a)).toBe(true);
    expect(near.u.x).toBe(x0);
    const far = setup([['Grunt', 5, 0]]);
    expect(far.sim.forceCastAbility(far.a)).toBe(false);
  });

  it('with no healer or archer it runs down the enemy farthest from her that she can reach', () => {
    const { sim, a, ids } = setup([['Grunt', -3, 0], ['Brute', 0, 0]]);
    const hits = hitsOf(sim);
    expect(sim.forceCastAbility(a)).toBe(true);
    expect(hits.filter((h) => h.ability === 'RunDown').every((h) => h.t === ids[1])).toBe(true);
  });

  it('Relentless: each Arrow Shot in a row at one enemy deals 6% more, up to 5 stacks; changing target starts over; only Arrow Shots count', () => {
    const { sim, a, ids } = setup([['Grunt', -4, 0], ['Grunt', -4, 1]]);
    const [g1, g2] = ids, per = ADV.relentlessPer, e = (): number => sim.getUnit(g1)!.stats.get(StatId.DefensePercent);
    const shot = (t: UnitId): number => sim.dealDamage(a, t, 1, DamageTag.Auto) / (sim.getUnit(a)!.stats.get(StatId.Damage) * (1 - sim.getUnit(t)!.stats.get(StatId.DefensePercent) / 100));
    expect(e()).toBe(sim.getUnit(g2)!.stats.get(StatId.DefensePercent));
    const seq = [0, 1, 2, 3, 4, 5, 6].map(() => shot(g1));
    seq.forEach((v, i) => expect(v, `shot ${i}`).toBeCloseTo(1 + per * Math.min(i, ADV.relentlessMax), 4));
    expect(shot(g2)).toBeCloseTo(1, 4);   // a new target: the stacks are gone
    expect(shot(g2)).toBeCloseTo(1 + per, 4);
    expect(sim.dealDamage(a, g2, 1, DamageTag.Ability) / (sim.getUnit(a)!.stats.get(StatId.Damage) * (1 - e() / 100))).toBeCloseTo(1, 4);   // an ability neither gains nor uses stacks
    expect(shot(g2)).toBeCloseTo(1 + per * 2, 4);
  });
});
