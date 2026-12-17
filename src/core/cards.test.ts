// Roguelite cards (branch roguelite-cards): the pool, the deck rules, every card in a real fight, the behaviours that are easy to get wrong,
// and the run flow that earns and saves picks.
import { describe, expect, it } from 'vitest';
import { CARD_NUM, CardDeck, cardDef, cardRanked, cardText, fillPronouns, kCardPool } from './cards';
import { CombatSim, defaultCombatConfig, FightState, type CombatConfig } from './combatSim';
import { Dummy, data, StepSeconds } from './combatTestKit';
import { StatId } from './statResolver';
import { heroSkillsWithCards } from './heroSheet';
import { Rng } from './rng';
import { kBasicClassIds } from './characters';
import { RunManager, MemoryMetaStore, makeRunManagerOptions } from './runManager';
import { parseRunSave, serializeRunSave } from './runSave';

/** The shipped run's combat rules, so the cards are tried where they will be played. */
function runConfig(): CombatConfig {
  const cfg = defaultCombatConfig();
  cfg.randomEnemySpawn = true;
  cfg.autoActives = true;
  cfg.holdCooldowns = true;
  cfg.selfCastRange = 450;
  cfg.passiveSwingEvery = new Map([['Cleave', 3]]);
  cfg.lowHealthPassives = new Map([['PrimalFury', 0.5]]);
  cfg.flankerBonus = 0.3;
  cfg.momentum = { perStack: 0.05, max: 5 };
  cfg.mercy = { fraction: 1.0, capFraction: 0.15, seconds: 10 };
  cfg.healerSmitesWhenIdle = true;
  cfg.greaterSpiritPersists = true;
  return cfg;
}

function makeSim(party: string[], enemies: string[], seed = 7): { sim: CombatSim; ids: Record<string, number> } {
  const sim = new CombatSim(data, seed, runConfig());
  const ids: Record<string, number> = {};
  for (const p of party) ids[p] = sim.addPartyUnit(p);
  for (const e of enemies) sim.addEnemy(e, 1);
  sim.startFight();
  return { sim, ids };
}

const allClasses = ['Warrior', 'Priest', 'Mage', 'Assassin', 'Barbarian', 'Summoner'];

describe('the card pool', () => {
  it('has 174 Essences: the 57 of the older advanced heroes, the 93 of the five basic classes (director Dec 12: the draft pool), and the 24 of the four new advanced classes (Dec 16)', () => {
    expect(kCardPool.length).toBe(174);
    expect(new Set(kCardPool.map((d) => d.id)).size).toBe(174);
    for (const cls of ['Stormcaller', 'Sharpshooter', 'Trapper', 'Duelist']) expect(kCardPool.filter((d) => d.owner === cls).length, cls).toBe(6);
    for (const h of allClasses) expect(kCardPool.filter((d) => d.owner === h && d.kind !== 'synergy').length, h).toBe(h === 'Warrior' ? 5 : 8);
    const per: Record<string, number> = { BasicFighter: 15, BasicHealer: 15, BasicCaster: 16, BasicArcher: 15, BasicRogue: 15 };
    for (const [cls, n] of Object.entries(per)) expect(kCardPool.filter((d) => d.owner === cls && d.kind !== 'synergy').length, cls).toBe(n);
    expect(kCardPool.filter((d) => d.kind === 'synergy').length).toBe(5 + 11);
    expect(kCardPool.filter((d) => d.kind === 'party').length).toBe(7 + 6);
  });
  it('is consistent: exclusive pairs exist both ways and each card changes a skill its hero really has', () => {
    for (const d of kCardPool) {
      expect(d.text.length, d.id).toBeGreaterThan(20);
      for (const v of d.vs) {
        const o = cardDef(v);
        expect(o, `${d.id} vs ${v}`).toBeDefined();
        expect(o!.owner, `${d.id} vs ${v}`).toBe(d.owner);
        expect(o!.vs, `${v} vs ${d.id}`).toContain(d.id);
      }
      for (const n of d.needs) expect([...allClasses, ...kBasicClassIds]).toContain(n);
      if (d.owner === '*') { expect(d.skill).toBe(''); continue; }
      const row = data.findClassRow(d.owner)!;
      const skills = [row.AutoActionId, row.AbilityId, ...row.ExtraAbilityIds, row.PassiveId];
      expect(skills, `${d.id} changes ${d.skill}`).toContain(d.skill);
      const kind = d.skill === row.AutoActionId ? 'basic' : d.skill === row.AbilityId ? 'active' : d.skill === row.PassiveId ? 'passive' : '';
      if (d.kind !== 'synergy' && d.kind !== 'party') expect(d.kind, d.id).toBe(kind);
    }
  });
});

describe('the deck', () => {
  const party = ['Warrior', 'Priest', 'Mage'];
  it('offers three distinct eligible cards, the same ones for the same seed', () => {
    const a = new CardDeck().roll(new Rng(5), party);
    const b = new CardDeck().roll(new Rng(5), party);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(3);
    for (const id of a) {
      const d = cardDef(id)!;
      expect(d.owner === '*' || party.includes(d.owner)).toBe(true);
      expect(d.needs.every((n) => party.includes(n))).toBe(true);
    }
  });
  it('never offers cards for heroes who are not in the party, or a synergy card without its partner', () => {
    const deck = new CardDeck();
    const rng = new Rng(11);
    for (let i = 0; i < 200; ++i) {
      for (const id of deck.roll(rng, ['Warrior', 'Mage'])) {
        const d = cardDef(id)!;
        expect(['Warrior', 'Mage', '*']).toContain(d.owner);
        expect(d.needs.every((n) => n === 'Warrior' || n === 'Mage')).toBe(true);
      }
    }
  });
  it('removes a taken card, its exclusive partner, and a second Epic for the same hero', () => {
    const deck = new CardDeck();
    deck.offer = ['lingering_bloom', 'glass_cannon'];
    deck.pending = 2;
    expect(deck.take(0)).toBe('lingering_bloom');
    expect(deck.eligible(cardDef('lingering_bloom')!, party)).toBe(false);
    expect(deck.eligible(cardDef('twin_bloom')!, party)).toBe(false);
    deck.offer = ['glass_cannon'];
    expect(deck.take(0)).toBe('glass_cannon');
    for (const e of kCardPool.filter((d) => d.owner === 'Mage' && d.rarity === 'epic')) expect(deck.eligible(e, party)).toBe(false);
    expect(deck.ownedBy('Mage')).toEqual(['lingering_bloom', 'glass_cannon']);
  });
  it('a chest or boss shifts the offer toward rarer cards', () => {
    const rare = (bonus: number): number => {
      const rng = new Rng(3);
      let n = 0;
      for (let i = 0; i < 400; ++i) for (const id of new CardDeck().roll(rng, allClasses, 3, bonus)) if (cardDef(id)!.rarity !== 'common') ++n;
      return n;
    };
    expect(rare(0.3)).toBeGreaterThan(rare(0));
  });
  it('exports and imports its state', () => {
    const deck = new CardDeck();
    deck.offer = ['steel_storm'];
    deck.pending = 1;
    deck.take(0);
    deck.offer = ['second_wind'];
    deck.pending = 3;
    const copy = new CardDeck();
    copy.importState(JSON.parse(JSON.stringify(deck.exportState())));
    expect(copy.exportState()).toEqual(deck.exportState());
    expect(copy.has('Warrior', 'steel_storm')).toBe(true);
  });
  it('a saved run drops an Essence that no longer exists, from what is owned and from the choice on screen', () => {
    const copy = new CardDeck();
    copy.importState({ taken: [['Mage', ['pull_and_bloom', 'mending_bloom']]], pending: 1, offer: ['frozen_fury', 'second_wind'], ranks: [['pull_and_bloom', 2]] });
    expect(copy.exportState().taken).toEqual([['Mage', ['mending_bloom']]]);
    expect(copy.offer).toEqual(['second_wind']);
    expect(copy.exportState().ranks).toEqual([]);
  });
});

describe('every card in a real fight', () => {
  for (const d of kCardPool) {
    it(`${d.id} runs a fight and is deterministic`, () => {
      const run = (): { log: string; state: FightState } => {
        const { sim, ids } = makeSim(allClasses, ['Grunt', 'Grunt', 'Brute', 'Archer', 'Shaman'], 13);
        if (d.owner === '*') sim.setPartyCards([d.id]);
        else sim.setCards(ids[d.owner], [d.id]);
        for (const other of d.needs) void ids[other];
        for (let i = 0; i < 30 * 60 && sim.getState() === FightState.Running; ++i) sim.step();
        return { log: sim.getLog().toText(), state: sim.getState() };
      };
      const a = run();
      const b = run();
      expect(a.log).toBe(b.log);
      expect(a.log.length).toBeGreaterThan(100);
    });
  }
  it('without cards nothing changes', () => {
    const plain = makeSim(allClasses, ['Grunt', 'Grunt', 'Brute'], 3);
    const empty = makeSim(allClasses, ['Grunt', 'Grunt', 'Brute'], 3);
    empty.sim.setPartyCards([]);
    for (const c of allClasses) empty.sim.setCards(empty.ids[c], []);
    StepSeconds(plain.sim, 30);
    StepSeconds(empty.sim, 30);
    expect(empty.sim.getLog().toText()).toBe(plain.sim.getLog().toText());
  });
});

describe('what the cards do', () => {
  it('Shield Bash stuns on every 4th strike', () => {
    const { sim, ids } = makeSim(['Warrior'], []);
    const dummy = Dummy(sim, 'Grunt', 60, 0);
    const w = sim.mutableUnit(ids.Warrior)!;
    w.x = 0; w.y = 0; w.moveSpeed = 0;
    sim.setCards(ids.Warrior, ['shield_bash']);
    let stunnedAt = -1;
    for (let i = 0; i < 30 * 12 && stunnedAt < 0; ++i) {
      sim.step();
      if (sim.getUnit(dummy)!.stunLeft > 0) stunnedAt = w.cardSwings;
    }
    expect(stunnedAt).toBe(CARD_NUM.shieldBashEvery);
  });
  it('Bloodied Banner keeps the Warrior up at 1 health once and makes him untouchable for 5 s', () => {
    const { sim, ids } = makeSim(['Warrior'], []);
    const g = Dummy(sim, 'Grunt', 40, 0);
    const w = sim.mutableUnit(ids.Warrior)!;
    sim.setCards(ids.Warrior, ['bloodied_banner']);
    const hit = (): number => { const e = sim.mutableUnit(g)!; e.stats.setBase(StatId.Damage, 1e6); return sim.dealDamage(g, ids.Warrior, 1, 0); };
    hit();
    expect(w.alive).toBe(true);
    expect(w.hp).toBeCloseTo(1, 5);
    expect(hit()).toBe(0);
    StepSeconds(sim, CARD_NUM.lastStandSeconds + 0.1);
    w.hp = Math.min(w.hp, 5);
    hit();
    expect(w.alive).toBe(false);
  });
  it('Lingering Bloom keeps hurting the area after the cast', () => {
    const run = (cards: string[]): number => {
      const { sim, ids } = makeSim(['Mage'], []);
      const t = Dummy(sim, 'Grunt', 200, 0, 5000);
      const m = sim.mutableUnit(ids.Mage)!;
      m.x = 0; m.y = 0; m.moveSpeed = 0;
      sim.setCards(ids.Mage, cards);
      sim.forceCastAbility(ids.Mage, 'ArcaneBloom');
      const after = 5000 - sim.getUnit(t)!.hp;
      StepSeconds(sim, 4.2);
      return sim.getUnit(t)!.hp < 5000 - after - 1 ? 1 : 0;
    };
    expect(run(['lingering_bloom'])).toBe(1);
  });
  it('Coup de Grace doubles Execute on an enemy under half health and brings Execute back when it kills', () => {
    const { sim, ids } = makeSim(['Assassin'], []);
    const t = Dummy(sim, 'Grunt', 40, 0, 100);
    const a = sim.mutableUnit(ids.Assassin)!;
    a.x = 0; a.y = 0; a.moveSpeed = 0;
    sim.mutableUnit(t)!.hp = 45;   // under the 50% line (Dec 17: was 30%)
    sim.setCards(ids.Assassin, ['coup_de_grace']);
    a.abilityTimer = 0;
    sim.forceCastAbility(ids.Assassin, 'Execute');
    expect(sim.getUnit(t)!.alive).toBe(false);
    expect(a.abilityTimer).toBeGreaterThanOrEqual(data.findAbility('Execute')!.Cooldown - 1e-9);
  });
  it('Last Rites raises the first fallen hero once per floor', () => {
    const { sim, ids } = makeSim(['Warrior', 'Priest'], []);
    const g = Dummy(sim, 'Grunt', 500, 0);
    sim.mutableUnit(g)!.stats.setBase(StatId.Damage, 1e6);
    sim.setCards(ids.Priest, ['last_rites']);
    sim.dealDamage(g, ids.Warrior, 1, 0);
    const w = sim.getUnit(ids.Warrior)!;
    expect(w.alive).toBe(true);
    expect(w.hp).toBeCloseTo(CARD_NUM.lastRitesHp * sim.maxHp(w), 3);
    sim.dealDamage(g, ids.Warrior, 1, 0);
    expect(w.alive).toBe(false);
    sim.cardNewFloor();
    sim.reviveUnit(ids.Warrior, 1, 'test');
    sim.dealDamage(g, ids.Warrior, 1, 0);
    expect(w.alive).toBe(true);
  });
  it('Overflowing Grace turns more of the overheal into a bigger shield', () => {
    const shield = (cards: string[]): number => {
      const { sim, ids } = makeSim(['Warrior', 'Priest'], []);
      sim.setCards(ids.Priest, cards);
      const w = sim.getUnit(ids.Warrior)!;
      sim.applyHeal(ids.Priest, ids.Warrior, 100);
      return w.mercyShield;
    };
    expect(shield(['overflowing_grace'])).toBeGreaterThan(shield([]));
  });
  it('Second Wind heals each living hero after a room and Overtime speeds cooldowns', () => {
    const { sim, ids } = makeSim(['Warrior', 'Mage'], []);
    const w = sim.mutableUnit(ids.Warrior)!;
    w.hp = 100;
    sim.setPartyCards(['second_wind']);
    sim.cardRoomWon();
    expect(w.hp).toBeCloseTo(100 + CARD_NUM.windHeal * sim.maxHp(w), 3);
    const slow = makeSim(['Mage'], []);
    const fast = makeSim(['Mage'], []);
    fast.sim.setPartyCards(['overtime']);
    for (const s of [slow.sim, fast.sim]) { const m = s.mutableUnit(s.getUnits()[0].id)!; m.abilityTimer = 0; }
    StepSeconds(slow.sim, 3);
    StepSeconds(fast.sim, 3);
    expect(fast.sim.getUnits()[0].abilityTimer).toBeGreaterThan(slow.sim.getUnits()[0].abilityTimer);
  });
  it('Fortune\'s Edge and Gauge Surge change the Miracle Gauge', () => {
    const { sim } = makeSim(['Warrior'], []);
    const base = sim.getGauge().priced(100);
    const fill = sim.getGauge().config().fillPerHit;
    sim.setPartyCards(['fortunes_edge', 'gauge_surge']);
    expect(sim.getGauge().priced(100)).toBeCloseTo(base * (1 - CARD_NUM.edgeDiscount), 6);
    expect(sim.getGauge().config().fillPerHit).toBeCloseTo(fill * (1 + CARD_NUM.surgeGauge), 6);
  });
});

describe('the hero sheet explains a skill with its cards', () => {
  it('lists each card on the skill it changes, and leaves other skills alone', () => {
    const row = data.findClassRow('Warrior')!;
    const plain = heroSkillsWithCards(row, []);
    expect(plain.every((s) => s.cards === undefined)).toBe(true);
    const skills = heroSkillsWithCards(row, ['steel_storm']);
    expect(skills.find((s) => s.id === 'Cleave')!.cards).toEqual(['Steel Storm']);
    expect(skills.find((s) => s.id === 'MeleeStrike')!.cards).toBeUndefined();
  });
});

describe('earning and saving picks in a run', () => {
  const newRm = () => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, gearChoice: true, permanentGear: true, treasureChest: true, cards: true }));
  it('is off by default: no picks, no offer', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
    rm.startRunWithFights(3);
    expect(rm.cardsEnabled()).toBe(false);
    rm.getFlow().grantPick();
    expect(rm.getCardOffer().ids.length).toBe(0);
  });
  it('a pick opens an offer of 3, taking one gives the hero the card in the fight and the sheet', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    rm.getFlow().grantPick(0.15);
    const offer = rm.getCardOffer();
    expect(offer.ids.length).toBe(3);
    expect(offer.waiting).toBe(1);
    const id = offer.ids[0];
    const d = cardDef(id)!;
    expect(rm.pickCard(0)).toBe(true);
    expect(rm.getCardOffer().ids.length).toBe(0);
    expect(rm.cardsOf(d.owner)).toContain(id);
    const unit = rm.getSim()!.getUnits().find((u) => !u.enemy && u.name === d.owner);
    if (unit) expect(unit.cards.has(id)).toBe(true);
    if (d.owner !== '*') expect(rm.heroSkillsFor(d.owner).some((s) => s.cards?.some((n) => n.startsWith(d.name)))).toBe(true);
    expect(rm.pickCard(0)).toBe(false);
  });
  it('clearing rooms, elites, chests and floors earn picks', () => {
    const rm = newRm();
    rm.startRunWithFights(1);
    rm.setCombatSpeed(8);
    for (let t = 0; t < 600 && rm.getFlow().active() && rm.getCardOffer().waiting === 0; t += 1 / 30) {
      rm.tick(1 / 30);
      if (!rm.getFlow().fightPending() && !rm.isAuto()) rm.setAuto(true);
    }
    expect(rm.getCardOffer().waiting).toBeGreaterThan(0);
  });
  it('a saved run keeps its cards, waiting picks and offer', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    rm.getFlow().grantPick(0);
    rm.getFlow().grantPick(0.3);
    const first = rm.getCardOffer().ids[0];
    rm.pickCard(0);
    const offer = [...rm.getCardOffer().ids];
    const cp = rm.getFlow().checkpoint();
    const text = serializeRunSave({ flow: cp, units: [], gauge: 0 });
    const back = parseRunSave(text)!;
    expect(back).toBeDefined();
    expect(back.flow.cards).toEqual(cp.cards);
    const rm2 = newRm();
    rm2.startRunWithFights(3);
    expect(rm2.getFlow().restore(back.flow)).toBe(true);
    expect(rm2.cardsOf(cardDef(first)!.owner)).toContain(first);
    expect(rm2.getCardOffer().ids).toEqual(offer);
    expect(rm2.getCardOffer().waiting).toBe(1);
  });
});

describe('essence text and Shadowstep', () => {
  it('rank numbers read a / b / c with no rank, the value of one rank with a rank, and from to to for a rank-up', () => {
    expect(cardText('shield_bash')).toContain('0.5 s / 0.75 s / 1 s');
    expect(cardText('shield_bash', 1)).toContain('0.5 s');
    expect(cardText('shield_bash', 2)).toContain('0.75 s');
    expect(cardText('shield_bash', 1, 2)).toContain('0.5 s → 0.75 s');
    for (const d of kCardPool) expect(cardText(d.id), d.id).not.toMatch(/[{}]/);
  });
  it('Unseen Strike: Execute puts the Assassin behind its target; one rank', () => {
    const { sim, ids } = makeSim(['Assassin'], []);
    const t = Dummy(sim, 'Grunt', 40, 0, 100000);
    const a = sim.mutableUnit(ids.Assassin)!;
    a.x = 0; a.y = 0; a.moveSpeed = 0;
    sim.setCards(ids.Assassin, ['shadowstep']);
    a.abilityTimer = 0;
    sim.forceCastAbility(ids.Assassin, 'Execute');
    expect(a.x).toBeGreaterThan(sim.getUnit(t)!.x);   // it started on the other side
    expect(cardRanked('shadowstep')).toBe(false);
    expect(cardDef('shadowstep')!.name).toBe('Unseen Strike');
  });
});

describe('Essence pronouns follow the hidden Gender tag', () => {
  it('the holder: Bram reads he/his, Kestra reads she/her', () => {
    expect(cardText('f_hold_the_line', 3, undefined, { self: 'ftr_01' })).toContain('he takes 10% less damage and regains 1% of his health');
    expect(cardText('f_hold_the_line', 3, undefined, { self: 'ftr_02' })).toContain('she takes 10% less damage and regains 1% of her health');
    expect(cardText('f_shield_slam', 1, undefined, { self: 'ftr_01' })).toContain('next to him');
    expect(cardText('f_shield_slam', 1, undefined, { self: 'ftr_03' })).toContain('next to her');
    expect(cardText('a_light_feet', 1, undefined, { self: 'arc_04' })).toContain('she steps');
  });
  it('a synergy partner: Field Medic speaks of the Rogue in the party', () => {
    expect(cardText('s_field_medic', 1, undefined, { self: 'hlr_01', partner: 'rog_04' })).toContain('he attacks');
    expect(cardText('s_field_medic', 1, undefined, { self: 'hlr_04', partner: 'rog_01' })).toContain('she attacks');
  });
  it('no hero known: "he or she", never a raw token', () => {
    expect(cardText('f_hold_the_line')).toContain('he or she takes');
    expect(cardText('f_second_breath')).toContain('his or her max health');
    for (const d of kCardPool) expect(cardText(d.id, 1, undefined, { self: 'ftr_02', partner: 'rog_04' }), d.id).not.toMatch(/[{}]/);
  });
  it('capitals, every form', () => {
    expect(fillPronouns('{He} saw {him}; {his} and {hers}, {himself}.', { self: 'ftr_02' })).toBe('She saw her; her and hers, herself.');
    expect(fillPronouns('{He} saw {him}; {his} and {hers}, {himself}.', { self: 'ftr_01' })).toBe('He saw him; his and his, himself.');
  });
});

describe('older Essences with new rules (Dec 17)', () => {
  const hex = (): CombatConfig => { const c = runConfig(); c.hexMovement = true; return c; };
  it('Ghost: enemies leave the hidden Assassin and return to it when the hide ends', () => {
    const sim = new CombatSim(data, 7, hex());
    const a = sim.addPartyUnit('Assassin'), m = sim.addPartyUnit('Mage');
    sim.startFight();
    const e = Dummy(sim, 'Grunt', 300, 0), weak = Dummy(sim, 'Grunt', 600, 0, 1);
    for (const id of [a, m]) { const u = sim.mutableUnit(id)!; u.moveSpeed = 0; u.stats.setBase(StatId.Damage, 0); u.abilityTimer = -1e9; }
    sim.setCards(a, ['ghost'], new Map([['ghost', 3]]));
    sim.mutableUnit(e)!.target = a;
    sim.step();
    expect(sim.getUnit(e)!.target).toBe(a);
    sim.mutableUnit(a)!.stats.setBase(StatId.Damage, 1000);
    sim.dealDamage(a, weak, 1, 0);
    sim.mutableUnit(a)!.stats.setBase(StatId.Damage, 0);
    expect(sim.getUnit(weak)!.alive).toBe(false);
    expect(sim.getUnit(a)!.hideLeft).toBeCloseTo(CARD_NUM.ghostSeconds, 6);
    StepSeconds(sim, 1);
    expect(sim.getUnit(e)!.target).toBe(m);   // hidden: the enemy turned to the Mage
    StepSeconds(sim, 1.2);
    expect(sim.getUnit(a)!.hideLeft).toBe(0);
    expect(sim.getUnit(e)!.target).toBe(a);   // and came back
  });
  it('Glass Cannon: the Mage takes 30% more damage at every rank', () => {
    const taken = (card: boolean, rank: number): number => {
      const { sim, ids } = makeSim(['Mage'], []);
      const g = Dummy(sim, 'Grunt', 100, 0);
      sim.mutableUnit(g)!.stats.setBase(StatId.Damage, 10);
      if (card) sim.setCards(ids.Mage, ['glass_cannon'], new Map([['glass_cannon', rank]]));
      else sim.setCards(ids.Mage, []);
      const before = sim.getUnit(ids.Mage)!.hp;
      sim.dealDamage(g, ids.Mage, 1, 0);
      return before - sim.getUnit(ids.Mage)!.hp;
    };
    const base = taken(false, 1);
    expect(base).toBeGreaterThan(0);
    for (const rank of [1, 2, 3]) expect(taken(true, rank) / base).toBeCloseTo(1 + CARD_NUM.glassTaken, 6);
    expect(cardText('glass_cannon', 2)).toBe('The Mage deals 30% more damage but takes 30% more damage.');
  });
  it('Twin Greaters: the second spirit cannot be targeted and heals for its share of strength', () => {
    for (const rank of [1, 3]) {
      const { sim, ids } = makeSim(['Summoner', 'Warrior'], []);
      Dummy(sim, 'Grunt', 2000, 0);
      const w = sim.mutableUnit(ids.Warrior)!;
      w.stats.setBase(StatId.Health, 1e6); w.hp = 1000; w.moveSpeed = 0; w.stats.setBase(StatId.Damage, 0);
      sim.setCards(ids.Summoner, ['twin_greaters'], new Map([['twin_greaters', rank]]));
      const heals: number[] = [];
      sim.getBus().subscribe('HealApplied', (ev) => { if (ev.source === ids.Summoner) heals.push(ev.effectiveAmount); });
      expect(sim.forceCastAbility(ids.Summoner, 'GreaterSpirit')).toBe(true);
      const greaters = sim.getUnits().filter((u) => u.summon && u.greater && u.alive);
      expect(greaters.length).toBe(2);
      const share = CARD_NUM.twinPower * [0.5, 0.75, 1][rank - 1];
      expect(greaters.map((u) => u.noTarget)).toEqual([false, true]);
      expect(greaters[1].spiritPower).toBeCloseTo(share, 6);
      StepSeconds(sim, 6);
      const full = Math.max(...heals);   // the first Greater Spirit; the standard spirit heals a third of that
      expect(heals.some((h) => Math.abs(h / full - share) < 1e-3), `rank ${rank}`).toBe(true);
    }
  });
  it('Chain Rush: the enemy a Bloodrush hit dying within 3 s, by anyone, cuts the cooldown; later it does not', () => {
    for (const late of [false, true]) {
      const { sim, ids } = makeSim(['Barbarian', 'Mage'], []);
      const g = Dummy(sim, 'Grunt', 100, 0, 5000);
      const b = sim.mutableUnit(ids.Barbarian)!;
      b.x = 0; b.y = 0;
      sim.mutableUnit(ids.Mage)!.moveSpeed = 0;
      sim.setCards(ids.Barbarian, ['chain_rush'], new Map([['chain_rush', 3]]));
      b.abilityTimer = 0;
      expect(sim.forceCastAbility(ids.Barbarian, 'Bloodrush')).toBe(true);
      for (let i = 0; i < 200 && sim.getUnit(g)!.rushMarkBy !== ids.Barbarian; ++i) sim.step();
      expect(sim.getUnit(g)!.rushMarkBy).toBe(ids.Barbarian);
      expect(sim.getUnit(g)!.alive).toBe(true);
      b.stats.setBase(StatId.Damage, 0); b.abilityTimer = 0;
      if (late) { sim.mutableUnit(ids.Mage)!.stats.setBase(StatId.Damage, 0); StepSeconds(sim, CARD_NUM.chainRushWindow + 0.2); b.abilityTimer = 0; }
      sim.mutableUnit(ids.Mage)!.stats.setBase(StatId.Damage, 1e6);
      sim.dealDamage(ids.Mage, g, 1, 0);
      expect(sim.getUnit(g)!.alive).toBe(false);
      const cd = data.findAbility('Bloodrush')!.Cooldown;
      if (late) expect(b.abilityTimer).toBe(0);
      else expect(b.abilityTimer).toBeCloseTo(cd - CARD_NUM.chainRushLeft, 6);   // Rank III: all of it, down to the 2 s floor
    }
  });
  it('Spirit Burst: Greater Spirit bursts when it is called', () => {
    const { sim, ids } = makeSim(['Summoner'], []);
    const su = sim.mutableUnit(ids.Summoner)!;
    const g = Dummy(sim, 'Grunt', su.x + 150, su.y + 120, 100000);
    sim.setCards(ids.Summoner, ['spirit_burst'], new Map([['spirit_burst', 3]]));
    expect(sim.forceCastAbility(ids.Summoner, 'GreaterSpirit')).toBe(true);
    expect(sim.getUnit(g)!.hp).toBeLessThan(100000);
    const plain = makeSim(['Summoner'], []);
    const g2 = Dummy(plain.sim, 'Grunt', plain.sim.getUnit(plain.ids.Summoner)!.x + 150, plain.sim.getUnit(plain.ids.Summoner)!.y + 120, 100000);
    plain.sim.setCards(plain.ids.Summoner, []);
    plain.sim.forceCastAbility(plain.ids.Summoner, 'GreaterSpirit');
    expect(plain.sim.getUnit(g2)!.hp).toBe(100000);   // without the Essence the call hurts nobody
  });
  it('Soul Siphon: a kill heals the most hurt hero, not the Summoner', () => {
    const { sim, ids } = makeSim(['Summoner', 'Mage'], []);
    const weak = Dummy(sim, 'Grunt', 600, 0, 1);
    const m = sim.mutableUnit(ids.Mage)!, su = sim.mutableUnit(ids.Summoner)!;
    m.hp = sim.maxHp(m) * 0.5; su.hp = sim.maxHp(su) * 0.9;
    sim.setCards(ids.Summoner, ['soul_siphon'], new Map([['soul_siphon', 3]]));
    su.stats.setBase(StatId.Damage, 1000);
    sim.dealDamage(ids.Summoner, weak, 1, 0);
    expect(sim.getUnit(weak)!.alive).toBe(false);
    expect(m.hp).toBeCloseTo(sim.maxHp(m) * (0.5 + CARD_NUM.siphonFraction), 6);
    expect(su.hp).toBeCloseTo(sim.maxHp(su) * 0.9, 6);
  });
  it('no Essence text mentions threat or enemy attention', () => {
    for (const d of kCardPool) for (const rank of [1, 2, 3]) expect(cardText(d.id, rank), d.id).not.toMatch(/threat|attention|aggro/i);
    expect(cardText('bulwark_stance', 3)).toBe('While above 70% health the Warrior takes 10% less damage.');
  });
});
