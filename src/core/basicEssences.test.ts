// Basic-class Essences (director Dec 12: the draft pool goes in as written): who is offered them, that each one runs in a real fight, and
// checks on the ones whose rules are easy to get wrong (positions, shields, every-Nth counters, the Archer's hop).
import { describe, expect, it } from 'vitest';
import { CardDeck, cardDef, cardRetired, kCardPool, ownerInParty } from './cards';
import { CombatSim, FightState, defaultCombatConfig, kHexSpacing, type CombatConfig } from './combatSim';
import { data, Dummy, Place, StepSeconds } from './combatTestKit';
import { DamageTag } from './eventBus';
import { hexCenter } from './hexGrid';
import { Rng } from './rng';
import { StatId } from './statResolver';
import { installShippedCastTimes } from './castTimes';

const kParty = ['ftr_01', 'hlr_01', 'cst_01', 'arc_01', 'rog_01'];
const kClassOf: Record<string, string> = { ftr_01: 'BasicFighter', hlr_01: 'BasicHealer', cst_01: 'BasicCaster', arc_01: 'BasicArcher', rog_01: 'BasicRogue' };
const basicPool = kCardPool.filter((d) => d.owner.startsWith('Basic'));
const newParty = ['tight_formation', 'skirmish_line', 'elite_hunters', 'first_strike', 'rally', 'warding_start'];

function cfg(): CombatConfig {
  const c = defaultCombatConfig();
  installShippedCastTimes(c);
  c.hexMovement = true;
  c.randomEnemySpawn = true;
  c.autoActives = true;
  c.healerSmitesWhenIdle = true;
  return c;
}
const at = (q: number, r: number): { x: number; y: number } => hexCenter({ q, r });
/** Gives every hero of the Essence's class the Essence at `rank` (party Essences go to the party). */
function give(sim: CombatSim, ids: Record<string, number>, essence: string, rank = 3): void {
  const d = cardDef(essence)!;
  if (d.owner === '*') { sim.setPartyCards([essence], new Map([[essence, rank]])); return; }
  for (const [hero, id] of Object.entries(ids)) if (kClassOf[hero] === d.owner) sim.setCards(id, [essence], new Map([[essence, rank]]));
}

describe('who is offered the basic-class Essences', () => {
  it('a class Essence is offered when any character of that class is in the party, and to no one else', () => {
    expect(ownerInParty('BasicFighter', ['ftr_03', 'hlr_01'])).toBe(true);
    expect(ownerInParty('BasicFighter', ['hlr_01', 'cst_01'])).toBe(false);
    const deck = new CardDeck();
    const party = ['hlr_01', 'cst_01'];
    const offered = new Set<string>();
    for (let s = 0; s < 60; ++s) for (const id of deck.roll(new Rng(s), party, 3)) offered.add(cardDef(id)!.owner);
    expect([...offered].sort()).toEqual(['*', 'BasicCaster', 'BasicHealer']);
  });
  it('a synergy needs its partner class; the retired Miracle Essences are never offered', () => {
    const deck = new CardDeck();
    const anvil = cardDef('s_anvil')!;
    expect(deck.eligible(anvil, ['cst_01', 'hlr_01'])).toBe(false);
    expect(deck.eligible(anvil, ['cst_01', 'ftr_02'])).toBe(true);
    for (const id of ['fortunes_edge', 'gauge_surge']) { expect(cardRetired(id)).toBe(true); expect(deck.eligible(cardDef(id)!, kParty)).toBe(false); }
  });
  it('every character of the class uses a class Essence; its own Essences stay its own', () => {
    const deck = new CardDeck();
    deck.offer = ['f_phalanx'];
    deck.take(0);
    expect(deck.ownedFor('ftr_01')).toContain('f_phalanx');
    expect(deck.ownedFor('ftr_04')).toContain('f_phalanx');
    expect(deck.ownedFor('hlr_01')).not.toContain('f_phalanx');
    expect(deck.ranksFor('ftr_02').get('f_phalanx')).toBe(1);
  });
  it('rank text: every basic-class Essence reads three ranks, and Quick Charge is one rank only', () => {
    for (const d of basicPool) expect(d.text, d.id).toMatch(d.id === 'c_quick_charge' ? /./ : /\{[^}]+\|[^}]+\|[^}]+\}/);
  });
});

describe('every basic-class Essence in a real fight', () => {
  for (const d of [...basicPool, ...newParty.map((id) => cardDef(id)!)]) {
    it(`${d.name} (${d.id}) fights to the end with sane numbers`, () => {
      const sim = new CombatSim(data, 11, cfg());
      const ids: Record<string, number> = {};
      for (const h of kParty) ids[h] = sim.addPartyUnit(h);
      for (const e of ['Grunt', 'Grunt', 'Archer', 'Shaman', 'Brute']) sim.addEnemy(e, 3);
      give(sim, ids, d.id);
      sim.startFight();
      for (let i = 0; i < 180 * 60 && sim.getState() === FightState.Running; ++i) sim.step();
      expect(sim.getState(), d.id).not.toBe(FightState.Running);
      for (const u of sim.getUnits()) { expect(Number.isFinite(u.hp), `${d.id} ${u.name}`).toBe(true); expect(u.hp).toBeGreaterThanOrEqual(0); }
    });
  }
});

describe('basic-class Essence rules', () => {
  /** Fighter at the centre, a Caster next to him, a Grunt dummy two hexes off. */
  const fighterScene = (essence?: string): { sim: CombatSim; f: number; c: number; g: number } => {
    const sim = new CombatSim(data, 1, cfg());
    const f = sim.addPartyUnit('ftr_01'), c = sim.addPartyUnit('cst_01');
    if (essence) give(sim, { ftr_01: f, cst_01: c }, essence);
    const g = Dummy(sim, 'Grunt', at(6, 0).x, at(6, 0).y);
    Place(sim, f, at(0, 0).x, at(0, 0).y); Place(sim, c, at(-1, 0).x, at(-1, 0).y);
    sim.mutableUnit(f)!.moveSpeed = 0; sim.mutableUnit(c)!.moveSpeed = 0;
    sim.startFight();
    sim.step();
    return { sim, f, c, g };
  };

  it('Phalanx: Shield Wall gives 20% at Rank III; Guardian\'s Oath gives 30% to an ally below 30% health', () => {
    expect(fighterScene().sim.getUnit(1)!.dmgReduction).toBeCloseTo(0.15);
    expect(fighterScene('f_phalanx').sim.getUnit(1)!.dmgReduction).toBeCloseTo(0.20);
    const s = fighterScene('f_guardians_oath');
    const ally = s.sim.mutableUnit(s.c)!;
    ally.hp = s.sim.maxHp(ally) * 0.2;
    ally.dmgReductionLeft = 0; ally.dmgReduction = 0;
    StepSeconds(s.sim, 0.3);
    expect(s.sim.getUnit(s.c)!.dmgReduction).toBeCloseTo(0.30);
  });

  it('Shoulder to Shoulder: an ally next to the Fighter hits harder', () => {
    const hit = (essence?: string): number => { const s = fighterScene(essence); return s.sim.dealDamage(s.c, s.g, 1, DamageTag.Ability); };
    expect(hit('f_shoulder_to_shoulder') / hit()).toBeCloseTo(1.10, 2);
  });

  it('Brace Together: while Shield Brace is up an ally next to the Fighter takes 20% less', () => {
    const taken = (essence?: string): number => {
      const s = fighterScene(essence);
      s.sim.mutableUnit(s.f)!.ess.braceLeft = 3;   // braced
      const g = s.sim.mutableUnit(s.g)!; g.stats.setBase(StatId.Damage, 10);
      return s.sim.dealDamage(s.g, s.c, 1, DamageTag.Auto);
    };
    expect(taken('f_brace_together') / taken()).toBeCloseTo(0.80, 2);
  });

  it('Marked Prey: after an Arrow Shot every hero hits the target 6% harder', () => {
    const sim = new CombatSim(data, 1, cfg());
    const a = sim.addPartyUnit('arc_01'), f = sim.addPartyUnit('ftr_01');
    give(sim, { arc_01: a }, 'a_marked_prey');
    const g = Dummy(sim, 'Grunt', at(3, 0).x, at(3, 0).y);
    Place(sim, a, at(0, 0).x, at(0, 0).y); Place(sim, f, at(-4, 0).x, at(-4, 0).y);
    sim.startFight();
    const before = sim.dealDamage(f, g, 1, DamageTag.Ability);
    sim.dealDamage(a, g, 1, DamageTag.Auto);
    expect(sim.dealDamage(f, g, 1, DamageTag.Ability) / before).toBeCloseTo(1.06, 2);
  });

  it('Quick Draw: the Archer deals more over the same time', () => {
    const dealt = (essence?: string): number => {
      const sim = new CombatSim(data, 1, cfg());
      const a = sim.addPartyUnit('arc_01');
      if (essence) give(sim, { arc_01: a }, essence);
      Dummy(sim, 'Grunt', at(3, 0).x, at(3, 0).y);
      Place(sim, a, at(0, 0).x, at(0, 0).y);
      sim.mutableUnit(a)!.moveSpeed = 0;
      sim.startFight();
      StepSeconds(sim, 20);
      return sim.getUnit(a)!.damageDone;
    };
    expect(dealt('a_quick_draw')).toBeGreaterThan(dealt() * 1.08);
  });

  it('Quick Charge: Overcharge bursts on every 3rd Spark Bolt instead of every 4th', () => {
    const bursts = (essence?: string): number => {
      const sim = new CombatSim(data, 1, cfg());
      const c = sim.addPartyUnit('cst_01');
      if (essence) give(sim, { cst_01: c }, essence);
      Dummy(sim, 'Grunt', at(3, 0).x, at(3, 0).y);
      Place(sim, c, at(0, 0).x, at(0, 0).y);
      sim.mutableUnit(c)!.moveSpeed = 0;
      let n = 0, bolts = 0;
      sim.getBus().subscribe('DamageDealt', (ev) => { if (ev.ability === 'Overcharge') ++n; else if (ev.tags & DamageTag.Auto) ++bolts; });
      sim.startFight();
      StepSeconds(sim, 30);
      return n / Math.max(1, bolts);
    };
    expect(bursts()).toBeCloseTo(1 / 4, 1);
    expect(bursts('c_quick_charge')).toBeCloseTo(1 / 3, 1);
  });

  it('Saving Grace: the first hero to take a fatal blow is healed instead, once per fight', () => {
    const sim = new CombatSim(data, 1, cfg());
    const h = sim.addPartyUnit('hlr_01'), f = sim.addPartyUnit('ftr_01');
    give(sim, { hlr_01: h }, 'h_saving_grace');
    const g = Dummy(sim, 'Brute', at(4, 0).x, at(4, 0).y);
    sim.mutableUnit(g)!.stats.setBase(StatId.Damage, 10);
    Place(sim, h, at(-3, 0).x, at(-3, 0).y); Place(sim, f, at(0, 0).x, at(0, 0).y);
    sim.startFight();
    const fu = sim.mutableUnit(f)!;
    fu.hp = 5;
    sim.dealDamage(g, f, 100, DamageTag.Ability);
    expect(fu.alive).toBe(true);
    expect(fu.hp / sim.maxHp(fu)).toBeGreaterThan(0.25);
    fu.hp = 5;
    sim.dealDamage(g, f, 100, DamageTag.Ability);
    expect(fu.alive).toBe(false);
  });

  it('Warding Start: every hero begins the fight behind a shield', () => {
    const sim = new CombatSim(data, 1, cfg());
    const ids = kParty.map((h) => sim.addPartyUnit(h));
    sim.addEnemy('Grunt', 1);
    sim.setPartyCards(['warding_start'], new Map([['warding_start', 3]]));
    sim.startFight();
    for (const id of ids) {
      const u = sim.getUnit(id)!;
      expect(u.ess.ward / sim.maxHp(u)).toBeCloseTo(0.08, 3);
      expect(u.mercyLeft).toBe(0);   // its own shield: Mercy-style timers are untouched
    }
  });

  it('Spiked Shield: an enemy hitting a bracing Fighter takes damage back; not when the brace is down', () => {
    const run = (brace: boolean): number => {
      const sim = new CombatSim(data, 1, cfg());
      const f = sim.addPartyUnit('ftr_01');
      give(sim, { ftr_01: f }, 'f_spiked_shield');
      const g = Dummy(sim, 'Grunt', at(1, 0).x, at(1, 0).y);
      Place(sim, f, at(0, 0).x, at(0, 0).y);
      sim.startFight();
      sim.getUnit(f)!.ess.braceLeft = brace ? 99 : 0;
      const hp0 = sim.getUnit(g)!.hp;
      sim.dealDamage(g, f, 1.0, DamageTag.Auto, 10.0);   // the test dummy has no damage of its own
      return hp0 - sim.getUnit(g)!.hp;
    };
    expect(run(true)).toBeGreaterThan(0);
    expect(run(false)).toBe(0);
  });

  it('Exposing Cuts keeps its own stacks beside Sundering Blows (neither overwrites the other)', () => {
    const sim = new CombatSim(data, 1, cfg());
    const f = sim.addPartyUnit('ftr_01');
    const w = sim.addPartyUnit('ftr_02');
    sim.setCards(f, ['f_exposing_cuts'], new Map([['f_exposing_cuts', 3]]));
    sim.setCards(w, ['sundering_blows'], new Map([['sundering_blows', 1]]));
    const g = Dummy(sim, 'Grunt', at(1, 0).x, at(1, 0).y);
    Place(sim, f, at(0, 0).x, at(0, 0).y);
    Place(sim, w, at(1, 1).x, at(1, 1).y);
    sim.startFight();
    for (let i = 0; i < 5; ++i) sim.dealDamage(f, g, 1.0, DamageTag.Auto, 10.0);
    sim.dealDamage(w, g, 1.0, DamageTag.Auto, 10.0);
    const e = sim.getUnit(g)!;
    expect(e.ess.exposeStacks).toBe(5);
    expect(e.ess.exposeStep).toBeCloseTo(0.04, 6);
    expect(e.sunderStacks).toBe(1);
    sim.dealDamage(f, g, 1.0, DamageTag.Auto, 10.0);   // a sixth Exposing Cut stays capped at 5
    expect(e.ess.exposeStacks).toBe(5);
    expect(e.sunderStacks).toBe(1);
  });

  it('Envenomed keeps its own poison beside Poisoned Edges (stacks, damage and source stay apart)', () => {
    const sim = new CombatSim(data, 1, cfg());
    const r = sim.addPartyUnit('rog_01');
    const a = sim.addPartyUnit('rog_02');
    sim.setCards(r, ['r_envenomed'], new Map([['r_envenomed', 3]]));
    sim.setCards(a, ['poisoned_edges'], new Map([['poisoned_edges', 1]]));
    const g = Dummy(sim, 'Grunt', at(1, 0).x, at(1, 0).y);
    Place(sim, r, at(0, 0).x, at(0, 0).y);
    Place(sim, a, at(1, 1).x, at(1, 1).y);
    sim.startFight();
    sim.dealDamage(r, g, 1.0, DamageTag.Auto, 10.0);
    sim.dealDamage(r, g, 1.0, DamageTag.Auto, 10.0);
    const e = sim.getUnit(g)!;
    const venom = e.ess.venomDps;
    sim.dealDamage(a, g, 1.0, DamageTag.Auto, 10.0);
    expect(e.ess.venomStacks).toBe(2);
    expect(e.ess.venomSrc).toBe(r);
    expect(e.ess.venomDps).toBe(venom);
    expect(e.poisonStacks).toBe(1);
    expect(e.poisonSrc).toBe(a);
    const hp = e.hp;
    StepSeconds(sim, 1.0);
    expect(e.hp).toBeLessThan(hp);   // both poisons tick
  });

  it('Light Feet: the Archer steps a hex away from an enemy that reached her, then waits', () => {
    const sim = new CombatSim(data, 1, cfg());
    const a = sim.addPartyUnit('arc_01');
    give(sim, { arc_01: a }, 'a_light_feet');
    const g = Dummy(sim, 'Grunt', at(1, 0).x, at(1, 0).y);
    Place(sim, a, at(0, 0).x, at(0, 0).y);
    sim.startFight();
    sim.step();
    const u = sim.getUnit(a)!, e = sim.getUnit(g)!;
    expect(Math.hypot(u.x - e.x, u.y - e.y)).toBeGreaterThan(kHexSpacing * 1.5);
    expect(u.ess.hopCd).toBeGreaterThan(5);
  });

  it('Steadier Aim: Steady Aim gives 30% at Rank III', () => {
    const sim = new CombatSim(data, 1, cfg());
    const a = sim.addPartyUnit('arc_01');
    give(sim, { arc_01: a }, 'a_steadier_aim');
    Dummy(sim, 'Grunt', at(3, 0).x, at(3, 0).y);
    Place(sim, a, at(0, 0).x, at(0, 0).y);
    const base = sim.getUnit(a)!.stats.get(StatId.Damage);
    sim.startFight();
    sim.step();
    expect(sim.getUnit(a)!.stats.get(StatId.Damage) / base).toBeCloseTo(1.3, 3);
  });
});
