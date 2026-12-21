// The advanced classes' Essences (Dec 16): who is offered them, and what each of the 24 new ones does.
import { describe, expect, it } from 'vitest';
import { ADV } from './advancedTune';
import { installShippedCastTimes } from './castTimes';
import { ADVE, CardDeck, cardDef, cardText, kCardPool } from './cards';
import { CombatSim, defaultCombatConfig, type CombatConfig } from './combatSim';
import { data, EffectDuration, EffectValue, Freeze, Hardy, Place } from './combatTestKit';
import { DamageTag, type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { StatId } from './statResolver';

const hexCfg = (paths: [string, string][]): CombatConfig => { const c = defaultCombatConfig(); c.hexMovement = true; c.heroPaths = new Map(paths); return c; };
const at = (sim: CombatSim, id: UnitId, q: number, r: number): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
type Hit = { s: UnitId; t: UnitId; a: number; ability: string; crit: boolean };
const hitsOf = (sim: CombatSim): Hit[] => {
  const out: Hit[] = [];
  sim.getBus().subscribe('DamageDealt', (e) => out.push({ s: e.source, t: e.target, a: e.amount, ability: e.ability ?? '', crit: e.crit }));
  return out;
};
const give = (sim: CombatSim, id: UnitId, card: string, rank = 3): void => sim.setCards(id, [card], new Map([[card, rank]]));
const kNew = ['Stormcaller', 'Sharpshooter', 'Trapper', 'Duelist'];
const offered = (deck: CardDeck, party: string[]): string[] => kCardPool.filter((d) => deck.eligible(d, party)).map((d) => d.id);

describe('advanced class Essences: the pool and the offers', () => {
  it('each new class has six Essences: for its active and its passive, with three ranks of text', () => {
    for (const cls of kNew) {
      const mine = kCardPool.filter((d) => d.owner === cls);
      expect(mine.length, cls).toBe(6);
      const row = data.findClassRow(cls)!;
      for (const d of mine) {
        expect(d.kind === 'active' ? d.skill === row.AbilityId : d.kind === 'passive' && d.skill === row.PassiveId, d.id).toBe(true);
        expect(cardText(d.id, 1), d.id).not.toBe(cardText(d.id, 3));
        expect(cardText(d.id, 2), d.id).not.toMatch(/[{}|]/);
      }
      expect(mine.filter((d) => d.rarity === 'epic').length, cls).toBeLessThanOrEqual(1);
    }
  });

  it('a class\'s Essences are offered only to a party with a hero promoted to it, and that hero uses them', () => {
    const deck = new CardDeck(), party = ['ftr_01', 'hlr_01', 'cst_01', 'arc_01'];
    expect(offered(deck, party).some((id) => kNew.includes(cardDef(id)!.owner))).toBe(false);
    deck.heroClasses = new Map([['cst_01', 'Stormcaller']]);
    deck.heroActives = new Map([['cst_01', 'ArcLightning']]);
    const now = offered(deck, party);
    expect(now.filter((id) => cardDef(id)!.owner === 'Stormcaller').length).toBe(6);
    expect(now.some((id) => ['Sharpshooter', 'Trapper', 'Duelist', 'Mage'].includes(cardDef(id)!.owner))).toBe(false);
    expect(now.some((id) => cardDef(id)!.skill === 'ManaBurst')).toBe(false);   // the active promotion replaced
    expect(now).toContain('c_forked_spark');   // the basic class's attack Essences stay
    deck.offer = ['st_long_arc'];
    expect(deck.take(0)).toBe('st_long_arc');
    expect(deck.ownedFor('cst_01')).toContain('st_long_arc');
    expect(deck.ownedFor('arc_01')).not.toContain('st_long_arc');
    expect(deck.eligible(cardDef('st_long_arc')!, party)).toBe(false);   // owned
    expect(deck.rankCandidates(party)).toContain('st_long_arc');
    expect(deck.rankCandidates(['ftr_01', 'hlr_01'])).not.toContain('st_long_arc');
  });

  it('an Essence that needs the basic class\'s active is not offered once promotion replaced that active', () => {
    const deck = new CardDeck(), party = ['ftr_01', 'cst_01', 'rog_01'];
    const needs = ['f_second_breath', 'c_feedback', 'c_spellweave', 'r_near_miss', 'r_killing_spree', 'r_shadow_dance'];
    deck.locked = new Set();
    for (const id of needs) expect(offered(deck, party), id).toContain(id);
    deck.heroClasses = new Map([['ftr_01', 'Barbarian'], ['cst_01', 'Stormcaller'], ['rog_01', 'Duelist']]);
    deck.heroActives = new Map([['ftr_01', 'Bloodrush'], ['cst_01', 'ArcLightning'], ['rog_01', 'Challenge']]);
    for (const id of needs) expect(offered(deck, party), id).not.toContain(id);
    expect(offered(deck, party)).toContain('f_sweeping_cut');   // the attack Essences that do not need the active stay
    expect(offered(deck, [...party, 'rog_02'])).toContain('r_near_miss');   // an unpromoted Rogue still has Shadowstep
  });

  it('the older classes: a promoted hero is offered the active and passive Essences, not the older attack or synergy ones', () => {
    const deck = new CardDeck(), party = ['ftr_01', 'hlr_01', 'cst_01', 'rog_01'];
    deck.heroClasses = new Map([['ftr_01', 'Warrior'], ['hlr_01', 'Priest'], ['cst_01', 'Mage'], ['rog_01', 'Assassin']]);
    deck.heroActives = new Map([['ftr_01', ''], ['hlr_01', 'GroupHeal'], ['cst_01', 'ArcaneBloom'], ['rog_01', 'Execute']]);
    const adv = offered(deck, party).map((id) => cardDef(id)!).filter((d) => ['Warrior', 'Priest', 'Mage', 'Assassin'].includes(d.owner));
    expect(adv.map((d) => d.id)).toEqual(expect.arrayContaining(['steel_storm', 'echoing_chorus', 'last_rites', 'twin_bloom', 'glass_cannon', 'coup_de_grace', 'backstab']));
    expect(adv.every((d) => d.kind === 'active' || d.kind === 'passive')).toBe(true);
    expect(adv.some((d) => ['shield_bash', 'searing_chain', 'piercing_bolt', 'quick_hands', 'mending_bloom'].includes(d.id))).toBe(false);
  });

  it('a Summoner, who took Spirit Bolt, is also offered its attack Essences; the older six-hero party is offered what it was before', () => {
    const deck = new CardDeck(), party = ['ftr_01', 'hlr_01', 'cst_01'];
    deck.heroClasses = new Map([['hlr_01', 'Summoner']]);
    deck.heroActives = new Map([['hlr_01', 'GreaterSpirit']]);
    deck.heroAttacks = new Map([['hlr_01', 'SpiritBolt']]);
    const ids = offered(deck, party);
    expect(ids).toEqual(expect.arrayContaining(['piercing_spirit_bolt', 'soul_siphon', 'twin_greaters', 'bonded_spirit']));
    const old = ['Warrior', 'Priest', 'Mage'], plain = new CardDeck();
    expect(offered(deck, old)).toEqual(offered(plain, old));
    expect(offered(plain, old)).toEqual(expect.arrayContaining(['shield_bash', 'searing_chain']));
  });
});

describe('Stormcaller Essences', () => {
  const setup = (card: string, rank = 3) => {
    const sim = new CombatSim(data, 5, hexCfg([['cst_01', 'Stormcaller']]));
    const c = sim.addPartyUnit('cst_01'), a = sim.addPartyUnit('arc_01');
    const foes = [0, 1, 2, 3, 4, 5, 6].map(() => sim.addEnemy('Brute', 3));
    at(sim, c, 0, 0); at(sim, a, -1, 0);
    foes.forEach((f, i) => at(sim, f, 2 + i, 0));   // a line one hex apart
    for (const id of [c, a, ...foes]) Freeze(sim, id);
    for (const id of foes) Hardy(sim, id);   // whole hits are dealt, whatever the shipped health
    give(sim, c, card, rank);
    sim.startFight();
    sim.step();   // Eager Spark casts the first Arc Lightning here: clear what it left
    for (const id of foes) { const f = sim.mutableUnit(id)!; f.shockLeft = f.shockAmt = f.stunLeft = 0; f.hp = sim.maxHp(f); }
    const u = sim.mutableUnit(c)!;
    u.target = foes[0];
    u.stats.setBase(StatId.CritChance, 0);
    return { sim, c, a, foes, u };
  };
  const arcHits = (sim: CombatSim, c: UnitId): Hit[] => { const hits = hitsOf(sim); expect(sim.forceCastAbility(c)).toBe(true); return hits.filter((h) => h.ability === 'ArcLightning'); };

  it('Long Arc: more jumps (1 / 1 / 2)', () => {
    for (const [rank, n] of [[1, 5], [2, 5], [3, 6]] as const) { const { sim, c } = setup('st_long_arc', rank); expect(arcHits(sim, c).length, `rank ${rank}`).toBe(n); }
    const { sim, c } = setup('st_deep_shock');
    expect(arcHits(sim, c).length).toBe(1 + ADV.arcJumps);
  });
  it('Long Arc: each jump reaches one hex farther', () => {
    const { sim, c, foes } = setup('st_long_arc');
    at(sim, foes[1], 5, 0); at(sim, foes[2], 20, 0); at(sim, foes[3], 21, 0); at(sim, foes[4], 22, 0); at(sim, foes[5], 23, 0); at(sim, foes[6], 24, 0);   // the next enemy is three hexes on
    expect(arcHits(sim, c).map((h) => h.t)).toEqual([foes[0], foes[1]]);
  });
  it('Clean Current: each jump keeps 85 / 92 / 100% of the hit before', () => {
    const { sim, c } = setup('st_clean_current', 2);
    const h = arcHits(sim, c);
    expect(h[1].a / h[0].a).toBeCloseTo(0.92, 4);
    expect(h[3].a / h[2].a).toBeCloseTo(0.92, 4);
    const full = setup('st_clean_current', 3), f = arcHits(full.sim, full.c);
    expect(f[1].a / f[0].a).toBeCloseTo(1, 4);   // Rank III: no falloff
  });
  it('Thunderclap: the last enemy hit is held', () => {
    const { sim, c, foes } = setup('st_thunderclap');
    arcHits(sim, c);
    expect(sim.getUnit(foes[3])!.stunLeft).toBeCloseTo(ADVE.thunderclap, 4);
    expect(sim.getUnit(foes[2])!.stunLeft).toBe(0);
  });
  it('Deep Shock: Shocked enemies take 20% more at Rank III, 15% at Rank I', () => {
    for (const [rank, v] of [[3, 0.20], [1, 0.15]] as const) {
      const { sim, c, a, foes } = setup('st_deep_shock', rank);
      const before = sim.dealDamage(a, foes[1], 1, DamageTag.Ability);
      arcHits(sim, c);
      expect(sim.dealDamage(a, foes[1], 1, DamageTag.Ability)).toBeCloseTo(before * (1 + v), 4);
    }
  });
  it('Live Wire: when a Shocked enemy dies, the nearest enemy within 2 hexes is hurt and Shocked', () => {
    const { sim, c, a, foes, u } = setup('st_live_wire');
    arcHits(sim, c);
    expect(sim.getUnit(foes[5])!.shockLeft).toBe(0);
    at(sim, foes[5], 3, 1);   // beside the second enemy, not yet Shocked
    at(sim, foes[2], 20, 0); at(sim, foes[0], 22, 0);
    const hits = hitsOf(sim), near = sim.mutableUnit(foes[5])!;
    sim.mutableUnit(foes[1])!.hp = 1;
    sim.dealDamage(a, foes[1], 1, DamageTag.Ability);
    const wire = hits.filter((h) => h.ability === 'LiveWire');
    expect(wire.length).toBe(1);
    expect(wire[0].s).toBe(c);
    expect(wire[0].t).toBe(foes[5]);
    expect(wire[0].a).toBeCloseTo(ADVE.liveWire * u.stats.get(StatId.Damage) * (1 - near.stats.get(StatId.DefensePercent) / 100), 3);
    expect(near.shockLeft).toBe(ADV.shockSeconds);
  });
  it('Live Wire: an enemy that was not Shocked before the blow that killed it passes nothing on', () => {
    const { sim, c, foes } = setup('st_live_wire');
    for (const f of foes.slice(1)) sim.mutableUnit(f)!.hp = 1e6;
    sim.mutableUnit(foes[0])!.hp = 1;
    const hits = hitsOf(sim);
    expect(sim.forceCastAbility(c)).toBe(true);
    expect(sim.getUnit(foes[0])!.alive).toBe(false);
    expect(hits.some((h) => h.ability === 'LiveWire')).toBe(false);
  });
  it('Storm Front: with two or more enemies Shocked, Arc Lightning comes back 80% faster', () => {
    const { sim, c, u } = setup('st_storm_front');
    const tick = (): number => { u.abilityTimer = 0; sim.step(); return u.abilityTimer; };
    const plain = tick();
    arcHits(sim, c);   // four enemies Shocked
    expect(tick() / plain).toBeCloseTo(1 + ADVE.stormFront, 4);
  });
});

describe('Sharpshooter Essences', () => {
  const setup = (card: string, rank = 3, castTimes = false) => {
    const cfg = hexCfg([['arc_01', 'Sharpshooter']]);
    cfg.swingAbilities = ['CrushingBlow'];   // the Brute's swing ability, as in the game
    if (castTimes) { installShippedCastTimes(cfg); }
    const sim = new CombatSim(data, 2, cfg);
    const a = sim.addPartyUnit('arc_01'), b = sim.addEnemy('Brute', 6), g = sim.addEnemy('Grunt', 1);
    at(sim, a, 0, 0); at(sim, b, 3, 0); at(sim, g, 9, 3);
    for (const id of [a, b, g]) Freeze(sim, id);
    for (const id of [b, g]) Hardy(sim, id);   // outlast the shots, whatever the shipped health
    sim.mutableUnit(b)!.stats.setBase(StatId.Damage, 0.01);
    sim.mutableUnit(g)!.stats.setBase(StatId.Damage, 0.01);
    give(sim, a, card, rank);
    const u = sim.mutableUnit(a)!;
    u.stats.setBase(StatId.CritChance, 0);
    return { sim, a, b, g, u };
  };

  it('Steady Breath: Aimed Shot aims 0.4 s faster', () => {
    const { sim, a } = setup('sh_steady_breath', 3, true);
    const hits = hitsOf(sim);
    let castAt = -1, hitAt = -1;
    sim.startFight();
    for (let i = 0; i < 30 * 20 && hitAt < 0; ++i) {
      sim.step();
      if (castAt < 0 && sim.getUnit(a)!.castAbility === 'AimedShot') castAt = sim.getTime();
      if (hits.some((h) => h.ability === 'AimedShot')) hitAt = sim.getTime();
    }
    expect(hitAt - castAt).toBeCloseTo(ADV.aimedShotCast - ADVE.steadyBreath, 1);
  });
  it('Heartseeker: Aimed Shot always crits, with extra crit damage', () => {
    const { sim, a, u } = setup('sh_heartseeker', 2);
    sim.startFight();
    const hits = hitsOf(sim);
    expect(sim.forceCastAbility(a)).toBe(true);
    const h = hits.find((x) => x.ability === 'AimedShot')!;
    expect(h.crit).toBe(true);
    const factor = u.stats.get(StatId.CritFactor) > 0 ? u.stats.get(StatId.CritFactor) : defaultCombatConfig().baseCritFactor;
    expect(h.a).toBeCloseTo(EffectValue('AimedShot_1') * u.stats.get(StatId.Damage) * (factor + 0.125), 3);
  });
  it('Second Arrow: a kill brings Aimed Shot back sooner', () => {
    const { sim, a, b, u } = setup('sh_second_arrow', 3);
    sim.startFight();
    sim.mutableUnit(b)!.hp = 1;
    sim.mutableUnit(sim.getUnits().find((x) => x.name === 'Grunt')!.id)!.hp = 0.5;   // the Brute has the most health: the shot goes there
    u.abilityTimer = 999;
    expect(sim.forceCastAbility(a)).toBe(true);
    expect(sim.getUnit(b)!.alive).toBe(false);
    expect(u.abilityTimer).toBeCloseTo(8, 1);
    const other = setup('sh_farther_still');
    other.sim.startFight();
    other.sim.mutableUnit(other.b)!.hp = 1;
    other.sim.mutableUnit(other.g)!.hp = 0.5;
    expect(other.sim.forceCastAbility(other.a)).toBe(true);
    expect(other.u.abilityTimer).toBeLessThan(0.5);
  });
  it('Silencing Shot: the target\'s cast stops and its ability waits', () => {
    const { sim, a, b } = setup('sh_silencing_shot');
    sim.startFight();
    const e = sim.mutableUnit(b)!;
    expect(sim.forceCastAbility(a)).toBe(true);
    expect(e.ess.silenceLeft).toBeCloseTo(ADVE.silencing, 4);
    expect(e.extraAbilities.length).toBeGreaterThan(0);   // Crushing Blow, a swing ability
    const held = e.extraAbilities[0].timer;
    sim.step();
    expect(e.extraAbilities[0].timer).toBe(held);   // its timer does not run while silenced
    const hits = hitsOf(sim);
    at(sim, b, 1, 0);
    e.stats.setBase(StatId.Damage, 5);
    for (const x of e.extraAbilities) x.timer = 999;
    for (let i = 0; i < 30 * 2 - 3; ++i) { sim.step(); sim.mutableUnit(a)!.hp = 1e5; }
    expect(hits.some((h) => h.s === b && h.ability !== '')).toBe(false);   // no ability of its own while silenced
    for (let i = 0; i < 30 * 6; ++i) { sim.step(); sim.mutableUnit(a)!.hp = 1e5; sim.mutableUnit(a)!.abilityTimer = 0; }
    expect(e.ess.silenceLeft).toBe(0);
    expect(hits.some((h) => h.s === b && h.ability !== '')).toBe(true);   // and it swings again afterwards
  });
  it('Second Arrow counts only the Aimed Shot\'s own kill', () => {
    const { sim, a, b, g, u } = setup('sh_second_arrow', 3);
    sim.startFight();
    sim.mutableUnit(b)!.hp = 1e6;
    expect(sim.forceCastAbility(a)).toBe(true);
    const after = u.abilityTimer;
    sim.mutableUnit(g)!.hp = 1;
    sim.dealDamage(a, g, 1, DamageTag.Auto);   // an Arrow Shot kill
    expect(sim.getUnit(g)!.alive).toBe(false);
    expect(u.abilityTimer).toBe(after);
  });
  it('Farther Still: 15% a hex at Rank III; High Ground: the first Arrow Shot at each enemy deals 60% more', () => {
    const far = setup('sh_farther_still');
    at(far.sim, far.b, 4, 0);
    const def = 1 - far.sim.getUnit(far.b)!.stats.get(StatId.DefensePercent) / 100, dmg = far.u.stats.get(StatId.Damage);
    expect(far.sim.dealDamage(far.a, far.b, 1, DamageTag.Auto)).toBeCloseTo(dmg * (1 + 0.15 * 3) * def, 4);
    const hg = setup('sh_high_ground');
    at(hg.sim, hg.b, 1, 0);
    expect(hg.sim.dealDamage(hg.a, hg.b, 1, DamageTag.Auto)).toBeCloseTo(dmg * (1 + ADVE.highGround) * def, 4);
    expect(hg.sim.dealDamage(hg.a, hg.b, 1, DamageTag.Auto)).toBeCloseTo(dmg * def, 4);
    expect(hg.sim.dealDamage(hg.a, hg.g, 1, DamageTag.Ability)).toBeCloseTo(dmg * (1 - hg.sim.getUnit(hg.g)!.stats.get(StatId.DefensePercent) / 100), 4);   // not an Arrow Shot
  });
});

describe('Trapper Essences', () => {
  const setup = (card: string, rank = 3) => {
    const sim = new CombatSim(data, 2, hexCfg([['arc_01', 'Trapper']]));
    const a = sim.addPartyUnit('arc_01'), h = sim.addPartyUnit('hlr_01');
    const g = sim.addEnemy('Grunt', 3), g2 = sim.addEnemy('Grunt', 3);
    at(sim, a, 0, 0); at(sim, h, 0, 2); at(sim, g, 6, 2); at(sim, g2, 7, 2);
    for (const id of [a, h, g, g2]) Freeze(sim, id);
    for (const id of [g, g2]) Hardy(sim, id);   // outlast the trap's hit, whatever the shipped health
    sim.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
    give(sim, a, card, rank);
    sim.startFight();
    sim.step();
    sim.mutableUnit(h)!.hp = 10;
    return { sim, a, h, g, g2, u: sim.mutableUnit(a)! };
  };
  const spring = (sim: CombatSim, a: UnitId, g: UnitId): void => { expect(sim.forceCastAbility(a)).toBe(true); const t = sim.getTraps()[0]; Place(sim, g, t.x, t.y); sim.step(); expect(sim.getTraps().length).toBe(0); };

  it('Iron Jaws: the hold lasts longer', () => {
    const { sim, a, g } = setup('tr_iron_jaws', 2);
    spring(sim, a, g);
    expect(sim.getUnit(g)!.stunLeft).toBeCloseTo(EffectDuration('SnareTrap_1') + 0.75, 1);
  });
  it('Barbed: the trapped enemy bleeds 30% damage a second for 4 s', () => {
    const { sim, a, g, u } = setup('tr_barbed');
    Hardy(sim, g);   // lives through the whole bleed, whatever the shipped health
    u.stats.setBase(StatId.AttackSpeed, 0.0001);   // no Arrow Shots: only the trap and the bleed hurt
    spring(sim, a, g);
    const e = sim.mutableUnit(g)!, before = e.hp;
    expect(e.ess.bleedDps).toBeCloseTo(ADVE.barbed * u.stats.get(StatId.Damage), 4);
    for (let i = 0; i < 30 * 5; ++i) sim.step();
    expect(before - e.hp).toBeCloseTo(ADVE.barbed * u.stats.get(StatId.Damage) * ADVE.barbedSeconds, 0);
    expect(e.ess.bleedLeft).toBe(0);
  });
  it('Trap Line: four traps at Rank III, and Snare Trap comes back 3 s sooner', () => {
    const { sim, a } = setup('tr_trap_line');
    for (let i = 0; i < 6; ++i) sim.forceCastAbility(a);
    expect(sim.getTraps().length).toBe(4);
    const plain = setup('tr_iron_jaws');
    expect(sim.primaryAbilityCooldown(a).total - plain.sim.primaryAbilityCooldown(plain.a).total).toBeCloseTo(-3, 4);
  });
  it('Bait: an enemy within 2 hexes of a new trap walks onto it', () => {
    const run = (card: string): number => {
      const { sim, a, g } = setup(card);
      at(sim, g, 3, 0);   // two hexes from where the trap will lie; its own way to the Archer does not cross it
      const e = sim.mutableUnit(g)!;
      e.target = a;
      e.moveSpeed = 300;
      expect(sim.forceCastAbility(a)).toBe(true);
      expect(sim.getTraps().length).toBe(1);
      let sprung = 0;
      sim.getBus().subscribe('TrapFx', (x) => { if (x.phase === 'sprung' && x.victim === g) ++sprung; });
      for (let i = 0; i < 30 * 2; ++i) sim.step();
      return sprung;
    };
    expect(run('tr_bait')).toBe(1);
    expect(run('tr_iron_jaws')).toBe(0);
  });
  it('No Way Out: Cornered gives 60% at Rank III; Spring-Loaded: the next Arrow Shots are critical hits', () => {
    const nw = setup('tr_no_way_out');
    const e = nw.sim.mutableUnit(nw.g)!, plain = nw.sim.dealDamage(nw.a, nw.g, 1, DamageTag.Auto);
    e.slowLeft = 3; e.slowAmt = 0.2;
    expect(nw.sim.dealDamage(nw.a, nw.g, 1, DamageTag.Auto)).toBeCloseTo(plain * 1.6, 4);
    const sl = setup('tr_spring_loaded', 2);
    sl.sim.mutableUnit(sl.g)!.hp = 1e6;
    spring(sl.sim, sl.a, sl.g);
    expect(sl.u.ess.springCrits).toBe(3);
    const hits = hitsOf(sl.sim);
    for (let i = 0; i < 4; ++i) sl.sim.dealDamage(sl.a, sl.g, 1, DamageTag.Auto);
    expect(hits.map((x) => x.crit)).toEqual([true, true, true, false]);
  });
});

describe('Duelist Essences', () => {
  const setup = (card: string, rank = 3) => {
    const sim = new CombatSim(data, 2, hexCfg([['rog_01', 'Duelist']]));
    const r = sim.addPartyUnit('rog_01'), brute = sim.addEnemy('Brute', 1);
    at(sim, r, 0, 0); at(sim, brute, 1, 0);
    Freeze(sim, r); Freeze(sim, brute);
    Hardy(sim, brute);   // outlasts Challenge's strike, whatever the shipped health
    const d = sim.mutableUnit(r)!, b = sim.mutableUnit(brute)!;
    d.stats.setBase(StatId.CritChance, 0);
    b.stats.setBase(StatId.CritChance, 0);
    give(sim, r, card, rank);
    sim.startFight();
    return { sim, r, brute, d, b };
  };

  it('Called Out: Challenge lasts longer; Disarm: the challenged enemy deals 50% less at Rank III', () => {
    const co = setup('du_called_out');
    co.d.parryLeft = 99;
    expect(co.sim.forceCastAbility(co.r)).toBe(true);
    expect(co.d.dmgReductionLeft).toBeCloseTo(EffectDuration('Challenge_4') + ADVE.calledOut, 4);
    const di = setup('du_disarm');
    const before = di.b.stats.get(StatId.Damage);
    expect(di.sim.forceCastAbility(di.r)).toBe(true);
    expect(di.b.stats.get(StatId.Damage)).toBeCloseTo(before * 0.5, 4);
  });
  it('To the Last: Challenge deals 50% more to an enemy above 60% health, and no more to one below', () => {
    for (const [share, mult] of [[1, 1.5], [0.5, 1]] as const) {
      const { sim, r, d, b } = setup('du_to_the_last');
      d.parryLeft = 99;
      b.hp = sim.maxHp(b) * share;
      const hits = hitsOf(sim);
      expect(sim.forceCastAbility(r)).toBe(true);
      expect(hits.find((h) => h.ability === 'Challenge')!.a).toBeCloseTo(EffectValue('Challenge_2') * d.stats.get(StatId.Damage) * mult * (1 - b.stats.get(StatId.DefensePercent) / 100), 3);
    }
  });
  it('Quick Wrist: Parry is ready every 2.5 s at Rank III', () => {
    const { sim, r, brute, d } = setup('du_quick_wrist');
    sim.dealDamage(brute, r, 1, DamageTag.Auto);
    expect(d.parryLeft).toBe(2.5);
  });
  it('Counter: the parried attacker takes 80% damage at once, and the Duelist\'s stronger next hit is kept', () => {
    const { sim, r, brute, d, b } = setup('du_counter');
    const hits = hitsOf(sim);
    sim.dealDamage(brute, r, 1, DamageTag.Auto);
    const c = hits.find((h) => h.ability === 'Counter')!;
    expect(c.s).toBe(r);
    expect(c.t).toBe(brute);
    expect(c.a).toBeCloseTo(ADVE.counter * d.stats.get(StatId.Damage) * (1 - b.stats.get(StatId.DefensePercent) / 100), 3);
    expect(d.parryCharged).toBe(true);
    sim.dealDamage(brute, r, 1, DamageTag.Auto);   // Parry not ready: no second Counter
    expect(hits.filter((h) => h.ability === 'Counter').length).toBe(1);
  });
  it('Unbroken: a Parry heals the Duelist while Challenge lasts, and not after', () => {
    const { sim, r, brute, d } = setup('du_unbroken');
    d.parryLeft = 99;
    expect(sim.forceCastAbility(r)).toBe(true);
    let heals = 0;
    sim.getBus().subscribe('HealApplied', (e) => { if (e.target === r) heals += e.effectiveAmount; });
    d.hp = sim.maxHp(d); d.parryLeft = 0;   // at full health: the heal lands after the hit, so it gives back what the hit took
    const took = sim.dealDamage(brute, r, 1, DamageTag.Auto);
    expect(took).toBeGreaterThan(0);
    expect(heals).toBeCloseTo(Math.min(took, ADVE.unbroken * sim.maxHp(d)), 3);
    d.ess.challengeUntil = 0; d.parryLeft = 0; heals = 0;
    sim.dealDamage(brute, r, 0.01, DamageTag.Auto);
    expect(heals).toBe(0);
  });
});

describe('older class Essences retuned Dec 17', () => {
  it('Rampage: three hits, each 40 / 50 / 60% of the usual Bloodrush hit', () => {
    for (const [rank, share] of [[1, 0.4], [2, 0.5], [3, 0.6]] as const) {
      const cfg = hexCfg([['ftr_01', 'Barbarian']]);
      const sim = new CombatSim(data, 5, cfg);
      const f = sim.addPartyUnit('ftr_01'), g = sim.addEnemy('Brute', 1);
      at(sim, f, 0, 0); at(sim, g, 1, 0);
      sim.mutableUnit(g)!.hp = 1e6;
      give(sim, f, 'rampage', rank);
      sim.startFight();
      const hits = hitsOf(sim);
      expect(sim.forceCastAbility(f)).toBe(true);
      for (let i = 0; i < 30 * 3; ++i) sim.step();
      const rush = hits.filter((h) => h.ability === 'Bloodrush');
      expect(rush.length).toBe(3);
      const u = sim.getUnit(f)!, def = 1 - sim.getUnit(g)!.stats.get(StatId.DefensePercent) / 100;
      for (const h of rush) if (!h.crit) expect(h.a).toBeCloseTo(EffectValue('Bloodrush_1') * share * u.stats.get(StatId.Damage) * def, 2);
    }
  });
  it('the texts carry the new numbers', () => {
    expect(cardText('blade_dance', 1)).toContain('110%');
    expect(cardText('rampage', 3)).toContain('60%');
    expect(cardText('overcharged_momentum', 3)).not.toContain('Arcane Bloom is cast');
    expect(cardText('martyrs_mercy', 3)).toContain('100%');
    expect(cardText('radiant_ward', 1)).toContain('6%');
    expect(cardText('lingering_bloom', 3)).toContain('30%');
    expect(cardText('blood_price', 1)).toContain('0.5%');
  });
});

describe('Shadow Dance arms only when Momentum leaves Shadowstep ready (Dec 17 review)', () => {
  const kill = (timer: number) => {
    const sim = new CombatSim(data, 2, hexCfg([]));
    const r = sim.addPartyUnit('BasicRogue'), g = sim.addEnemy('Grunt', 1), other = sim.addEnemy('Brute', 1);
    at(sim, r, 0, 0); at(sim, g, 1, 0); at(sim, other, 6, 0);
    Freeze(sim, other);
    give(sim, r, 'r_shadow_dance');
    sim.startFight();
    sim.step();
    sim.mutableUnit(r)!.abilityTimer = timer;
    sim.mutableUnit(g)!.hp = 1;
    sim.dealDamage(r, g, 1, DamageTag.Auto);
    return sim.getUnit(r)!.ess.danceArmed;
  };
  it('arms when the 3 s cut makes it ready, not when it is still on cooldown', () => {
    const cd = data.findAbility('Backstab')!.Cooldown;
    expect(kill(cd - 1)).toBe(true);
    expect(kill(0)).toBe(false);
  });
});
