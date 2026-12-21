// New-player session (Dec 9): the finished basic kits (positional passives, slows, Shadowstep), party slots, recruitment (standard
// offers, direct hire, Renown), save v4 and its migration, and the Training expedition (floor, retry, completion, skip, no exploits).
import { describe, expect, it } from 'vitest';
import { data, Hardy, Place } from './combatTestKit';
import { CombatSim, FightState, defaultCombatConfig, kHexSpacing } from './combatSim';
import { characterById, kCharacters, kStarterIds, passiveById } from './characters';
import { cloneMeta, makeMeta, metaEquals, parseMeta, serializeMeta, type MetaSave } from './metaSave';
import { SpawnPattern } from './placement';
import { kProgression, kTraining2Rooms, kTutorialRooms, renownForPermit } from './progression';
import {
  activeParty, addRenown, checkSlotUnlock, completeTraining2, completeTutorial, drawOffer, drawRefusal, eligibleRecruits, hireDirect, inTraining, partySlots,
  ownedHeroes, pickFromOffer, rollOffer, toggleActiveHero, training2Ready, trainingStage, RosterResult,
} from './roster';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { StatId } from './statResolver';
import { hexCenter } from './hexGrid';

const company = (): MetaSave => { const m = makeMeta(); m.companyRoster = true; m.saveSeed = 12345; return m; };
const trained = (): MetaSave => { const m = company(); completeTraining2(m); return m; };
const hexCfg = () => { const c = defaultCombatConfig(); c.hexMovement = true; return c; };

describe('slows and stuns without an Essence', () => {
  const duel = () => {
    const sim = new CombatSim(data, 3, hexCfg());
    const h = sim.addPartyUnit('ftr_01'), e = sim.addEnemy('Brute', 1);
    sim.startFight();
    Place(sim, h, 0, 0); Place(sim, e, 400, 0);
    return { sim, foe: sim.mutableUnit(e)! };
  };
  it('wear off before the party owns any', () => {
    const { sim, foe } = duel();
    foe.slowLeft = 0.5; foe.slowAmt = 0.3; foe.stunLeft = 0.5; foe.hideLeft = 0.5;
    for (let t = 0; t < 0.6; t += sim.config().dt) sim.step();
    expect([foe.slowLeft, foe.stunLeft, foe.hideLeft]).toEqual([0, 0, 0]);
  });
  it('a stun (Opening Strike rank 10) holds its target still', () => {
    const { sim, foe } = duel();
    foe.stunLeft = 0.5;
    sim.step();   // settles onto its hex
    const x = foe.x, y = foe.y;
    for (let t = 0; t < 0.3; t += sim.config().dt) sim.step();
    expect([foe.x, foe.y]).toEqual([x, y]);
  });
});

describe('basic class kits', () => {
  it('gives every class one basic attack, one active, one class passive; every character one personal passive', () => {
    for (const cls of ['BasicFighter', 'BasicHealer', 'BasicCaster', 'BasicArcher', 'BasicRogue']) {
      const row = data.findClassRow(cls)!;
      expect(row.AutoActionId, cls).not.toBe('');
      expect(data.findAbility(row.AbilityId), cls).toBeDefined();
      expect(passiveById(row.PassiveId)?.Kind, cls).toBe('Class');
    }
    for (const c of kCharacters) expect(passiveById(c.PersonalPassiveId)?.Owner).toBe(c.Id);
  });

  it('Shield Wall: an ally next to the Fighter takes less damage, one two hexes away does not', () => {
    const sim = new CombatSim(data, 1, hexCfg());
    const f = sim.addPartyUnit('ftr_01'), near = sim.addPartyUnit('cst_01'), far = sim.addPartyUnit('arc_01');
    const g = sim.addEnemy('Grunt', 1);
    const p0 = hexCenter({ q: 0, r: 0 }), p1 = hexCenter({ q: -1, r: 0 }), p2 = hexCenter({ q: -2, r: 2 }), pe = hexCenter({ q: 5, r: 0 });
    Place(sim, f, p0.x, p0.y); Place(sim, near, p1.x, p1.y); Place(sim, far, p2.x, p2.y); Place(sim, g, pe.x, pe.y);
    sim.startFight();
    sim.step();
    expect(sim.getUnit(near)!.dmgReduction).toBeCloseTo(0.15);
    expect(sim.getUnit(far)!.dmgReduction).toBe(0);
  });

  it('Steady Aim holds while no enemy is next to the Archer and not while one is', () => {
    const run = (enemyQ: number): number => {
      const sim = new CombatSim(data, 1, hexCfg());
      const a = sim.addPartyUnit('arc_01');
      const g = sim.addEnemy('Grunt', 1);
      const pa = hexCenter({ q: 0, r: 0 }), pe = hexCenter({ q: enemyQ, r: 0 });
      Place(sim, a, pa.x, pa.y); Place(sim, g, pe.x, pe.y);
      const base = sim.getUnit(a)!.stats.get(StatId.Damage);
      sim.startFight();
      sim.step();
      return sim.getUnit(a)!.stats.get(StatId.Damage) / base;
    };
    expect(run(3)).toBeCloseTo(1.2, 3);
    expect(run(1)).toBeCloseTo(1, 3);
  });

  it('Least Effort (Ilan) needs room: bonus alone, none with an ally next to him', () => {
    const run = (adjacent: boolean): number => {
      const sim = new CombatSim(data, 1, hexCfg());
      const i = sim.addPartyUnit('cst_04'), f = sim.addPartyUnit('ftr_01');
      const g = sim.addEnemy('Grunt', 1);
      const pi = hexCenter({ q: 0, r: 0 }), pf = adjacent ? hexCenter({ q: 1, r: 0 }) : hexCenter({ q: 2, r: -2 }), pe = hexCenter({ q: 5, r: 0 });
      Place(sim, i, pi.x, pi.y); Place(sim, f, pf.x, pf.y); Place(sim, g, pe.x, pe.y);
      const base = sim.getUnit(i)!.stats.get(StatId.Damage);
      sim.startFight();
      sim.step();
      return sim.getUnit(i)!.stats.get(StatId.Damage) / base;
    };
    expect(run(false)).toBeCloseTo(1.35, 3);
    expect(run(true)).toBeCloseTo(1, 3);
  });

  it('Soothing Wave waits while the party is healthy and casts once an ally is low', () => {
    const sim = new CombatSim(data, 1, defaultCombatConfig());
    const h = sim.addPartyUnit('hlr_01'), f = sim.addPartyUnit('ftr_01');
    const g = sim.addEnemy('Grunt', 1);
    let casts = 0;
    sim.getBus().subscribe('AbilityCast', (ev) => { if (ev.caster === h) ++casts; });
    sim.startFight();
    for (let i = 0; i < 30 * 20; i++) { sim.step(); for (const u of sim.getUnits()) sim.mutableUnit(u.id)!.hp = sim.maxHp(u); }   // the Grunt too: the fight must last
    expect(sim.getUnit(g)!.alive).toBe(true);
    expect(casts).toBe(0);   // 20 s at full health: past the cooldown, never cast
    sim.mutableUnit(f)!.hp = sim.maxHp(sim.getUnit(f)!) * 0.5;
    for (let i = 0; i < 30 * 2 && casts === 0; i++) sim.step();   // within a heal cast's time
    expect(casts).toBe(1);
    expect(sim.getUnit(f)!.hp).toBeGreaterThan(sim.maxHp(sim.getUnit(f)!) * 0.5);
  });

  it('Mana Burst and Pinning Shot slow their targets', () => {
    for (const [hero, ability] of [['cst_01', 'ManaBurst'], ['arc_01', 'PinningShot']] as const) {
      const sim = new CombatSim(data, 3, hexCfg());
      const h = sim.addPartyUnit(hero);
      const g = sim.addEnemy('Grunt', 1);
      const ph = hexCenter({ q: 0, r: 0 }), pe = hexCenter({ q: 2, r: 0 });
      Place(sim, h, ph.x, ph.y); Place(sim, g, pe.x, pe.y);
      Hardy(sim, g);   // outlasts the hero's own attacks, whatever the shipped health
      sim.startFight();
      sim.step();
      expect(sim.forceCastAbility(h), ability).toBe(true);
      expect(sim.getUnit(g)!.slowLeft, ability).toBeGreaterThan(0);
    }
  });

  it('Shadowstep leaps beside the weakest enemy within 3 hexes, strikes it and keeps it as the target', () => {
    const sim = new CombatSim(data, 2, hexCfg());
    const r = sim.addPartyUnit('rog_01');
    const near = sim.addEnemy('Grunt', 1), weak = sim.addEnemy('Archer', 1);
    const pr = hexCenter({ q: 0, r: 0 }), pn = hexCenter({ q: 1, r: 0 }), pw = hexCenter({ q: 3, r: 0 });
    Place(sim, r, pr.x, pr.y); Place(sim, near, pn.x, pn.y); Place(sim, weak, pw.x, pw.y);
    sim.startFight();
    sim.step();
    sim.mutableUnit(weak)!.hp = 5;   // clearly the weakest
    const hpBefore = sim.getUnit(weak)!.hp;
    expect(sim.forceCastAbility(r)).toBe(true);
    const u = sim.getUnit(r)!, w = sim.getUnit(weak)!;
    expect(Math.hypot(u.x - w.x, u.y - w.y)).toBeLessThan(kHexSpacing * 1.1);
    expect(!w.alive || w.hp < hpBefore).toBe(true);
  });

  it('every active ability fires in an ordinary fight for every class', () => {
    for (const hero of ['ftr_01', 'hlr_01', 'cst_01', 'arc_01', 'rog_01']) {
      let fired = false;
      for (const seed of [1, 2, 3, 4]) {
        const sim = new CombatSim(data, seed, hexCfg());
        sim.addPartyUnit(hero);   // a three-hero party (the real party size), so the hero lives past its first cooldown
        sim.addPartyUnit(hero === 'ftr_01' ? 'hlr_02' : 'ftr_02');
        sim.addPartyUnit(hero === 'hlr_01' || hero === 'ftr_01' ? 'ftr_03' : 'hlr_02');
        for (const e of hero === 'hlr_01' ? ['Brute', 'Brute', 'Brute', 'Brute'] : ['Grunt', 'Grunt', 'Brute', 'Grunt']) Hardy(sim, sim.addEnemy(e, 2), 3);   // the fight outlasts the first cooldown, whatever the shipped health
        sim.getBus().subscribe('AbilityCast', (ev) => { if (sim.getUnit(ev.caster)?.name === hero) fired = true; });
        sim.startFight();
        for (let i = 0; i < 30 * 120 && sim.getState() === FightState.Running; i++) {
          sim.step();
          if (i === 30 * 13) for (const u of sim.getUnits()) if (!u.enemy && u.alive) sim.mutableUnit(u.id)!.hp = sim.maxHp(u) * 0.6;   // the Healer's wave needs someone hurt
        }
        if (fired) break;
      }
      expect(fired, hero).toBe(true);
    }
  });
});

describe('party slots', () => {
  it('starts at three, ignores a saved fourth hero, and opens the fourth slot at its floor', () => {
    const m = trained();
    expect(partySlots(m)).toBe(kProgression.startingSlots);
    m.activeParty = [...kStarterIds];
    expect(activeParty(m).length).toBe(3);
    expect(toggleActiveHero(m, kStarterIds[4])).toBe(RosterResult.PartyFull);
    m.bestFloor = kProgression.fourthSlotFloor;   // reached, not cleared
    expect(checkSlotUnlock(m)).toBe(false);
    m.bestFloor = kProgression.fourthSlotFloor + 1;
    expect(checkSlotUnlock(m)).toBe(true);
    expect(m.notices).toContain('slot4');
    expect(partySlots(m)).toBe(4);
    m.activeParty = [...kStarterIds];
    expect(activeParty(m).length).toBe(4);
    expect(checkSlotUnlock(m)).toBe(false);   // once
  });

  it('fixes the Training party until Training is done', () => {
    const m = company();
    expect(inTraining(m)).toBe(true);
    expect(activeParty(m)).toEqual(kProgression.tutorialParty);
    expect(toggleActiveHero(m, kProgression.tutorialParty[0])).toBe(RosterResult.Locked);
    completeTutorial(m);
    expect(inTraining(m)).toBe(false);
    expect(activeParty(m)).toEqual(kProgression.tutorialParty);
  });

  it('keeps the shipped-heroes mode at four slots and outside Training', () => {
    const m = makeMeta();
    expect(partySlots(m)).toBe(4);
    expect(inTraining(m)).toBe(false);
  });
});

describe('recruitment', () => {
  it('a standard offer shows three distinct characters from three classes, all eligible and unowned', () => {
    const m = trained();
    m.permits = 1;
    expect(drawOffer(m)).toBe('');
    expect(m.permits).toBe(0);
    expect(m.recruitOffer.length).toBe(3);
    expect(new Set(m.recruitOffer).size).toBe(3);
    expect(new Set(m.recruitOffer.map((id) => characterById(id)!.Class)).size).toBe(3);
    for (const id of m.recruitOffer) expect(characterById(id)!.Starter).toBe(false);
  });

  it('a saved offer survives save and load, cannot be redrawn, and the unpicked go back to the pool', () => {
    const m = trained();
    m.permits = 2;
    drawOffer(m);
    const offer = [...m.recruitOffer];
    const back = parseMeta(serializeMeta(m)).meta;
    back.companyRoster = true;
    expect(back.recruitOffer).toEqual(offer);
    expect(drawRefusal(back)).toBe('choose from your offer first');
    expect(pickFromOffer(back, 'nobody')).toBe('not in this offer');
    expect(pickFromOffer(back, offer[1])).toBe('');
    expect(back.recruits).toEqual([offer[1]]);
    expect(eligibleRecruits(back)).toContain(offer[0]);
    expect(eligibleRecruits(back)).toContain(offer[2]);
  });

  it('the same save and roll count give the same offer (no reroll by reloading); the next roll differs', () => {
    const a = trained(), b = trained();
    expect(rollOffer(a)).toEqual(rollOffer(b));
    b.recruitRolls = 1;
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) { b.recruitRolls = i; seen.add(rollOffer(b).join()); }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('offers everyone left when fewer than three remain, and refuses gracefully when nobody is left', () => {
    const m = trained();
    m.recruits = eligibleRecruits(m).slice(0, 13);
    m.permits = 5;
    expect(drawOffer(m)).toBe('');
    expect(m.recruitOffer.length).toBe(2);
    pickFromOffer(m, m.recruitOffer[0]);
    m.permits = 5;
    drawOffer(m);
    expect(m.recruitOffer.length).toBe(1);
    pickFromOffer(m, m.recruitOffer[0]);
    expect(eligibleRecruits(m)).toEqual([]);
    expect(drawRefusal(m)).toBe('no one left to recruit');
    expect(m.recruits.length).toBe(15);
  });

  it('direct hire is deterministic, costs more and waits for an open offer to be settled', () => {
    const m = trained();
    const want = 'rog_04';
    m.permits = kProgression.permitCostDirect - 1;
    expect(hireDirect(m, want)).toBe('not enough permits');
    m.permits = kProgression.permitCostDirect + kProgression.permitCostStandard;
    drawOffer(m);
    expect(hireDirect(m, want)).toBe('choose from your offer first');
    pickFromOffer(m, m.recruitOffer[0]);
    if (m.recruits.includes(want)) return;
    expect(hireDirect(m, want)).toBe('');
    expect(m.recruits).toContain(want);
    expect(kProgression.permitCostDirect).toBeGreaterThan(kProgression.permitCostStandard);
  });

  it('Renown earns permits, each needing more than the last', () => {
    const m = trained();
    const first = renownForPermit(0);
    expect(addRenown(m, first - 1)).toBe(0);
    expect(addRenown(m, 1)).toBe(1);
    expect(m.permits).toBe(kProgression.tutorialPermits + 1);
    expect(renownForPermit(1)).toBeGreaterThan(first);
    expect(addRenown(m, renownForPermit(1) + renownForPermit(2))).toBe(2);
    expect(m.notices).toContain('permit');
  });

  it('Training pays its permits once, at the end of Training 2, whether finished, skipped, or both', () => {
    const m = company();
    expect(trainingStage(m)).toBe(1);
    expect(completeTutorial(m)).toBe(true);
    expect(completeTutorial(m)).toBe(false);
    expect(m.permits).toBe(0);   // Training 1 brings heroes, not the permit
    expect(trainingStage(m)).toBe(2);
    expect(drawRefusal(m)).toBe('finish Training first');
    expect(completeTraining2(m)).toBe(true);
    expect(completeTraining2(m)).toBe(false);
    expect(m.permits).toBe(kProgression.tutorialPermits);
    expect(trainingStage(m)).toBe(0);
    const back = parseMeta(serializeMeta(m)).meta;
    back.companyRoster = true;
    expect(completeTraining2(back)).toBe(false);
    expect(back.permits).toBe(kProgression.tutorialPermits);
    const skipped = company();
    expect(completeTraining2(skipped)).toBe(true);   // a skip from Training 1 ends both
    expect(skipped.tutorialDone && skipped.training2Done).toBe(true);
    expect(skipped.permits).toBe(kProgression.tutorialPermits);
  });

  it('a new company has three heroes; Training 1 brings the other starters; Training 2 waits for a changed party', () => {
    const m = company();
    expect(ownedHeroes(m)).toEqual(kProgression.tutorialParty);
    expect(partySlots(m)).toBe(3);
    completeTutorial(m);
    expect(ownedHeroes(m).length).toBe(kStarterIds.length);
    expect(activeParty(m)).toEqual(kProgression.tutorialParty);
    expect(training2Ready(m)).toBe(false);
    const newcomer = kStarterIds.find((id) => !kProgression.tutorialParty.includes(id))!;
    expect(toggleActiveHero(m, newcomer)).toBe(RosterResult.PartyFull);
    expect(toggleActiveHero(m, kProgression.tutorialParty[2])).toBe(RosterResult.Removed);
    expect(toggleActiveHero(m, newcomer)).toBe(RosterResult.Added);
    expect(training2Ready(m)).toBe(true);
  });
});

describe('save v4', () => {
  it('round-trips every new key and leaves a new save without them', () => {
    const m = trained();
    m.slot4 = true; m.permits = 2; m.renown = 7; m.permitsEarned = 3; m.recruitOffer = ['ftr_02', 'hlr_03']; m.recruitRolls = 4; m.notices = ['slot4'];
    const back = parseMeta(serializeMeta(m));
    back.meta.companyRoster = true;
    expect(back.ok).toBe(true);
    expect(metaEquals(back.meta, m)).toBe(true);
    expect(metaEquals(cloneMeta(m), m)).toBe(true);
    const fresh = serializeMeta(makeMeta());
    for (const k of ['tutorial=', 'training2=', 'permits=', 'slot4=', 'recruitOffer=']) expect(fresh).not.toContain(k);
    const mid = company();
    completeTutorial(mid);
    const midBack = parseMeta(serializeMeta(mid)).meta;
    expect(midBack.tutorialDone && !midBack.training2Done).toBe(true);   // between the two Trainings survives a reload
  });

  it('a v4 save past Training is past Training 2 too (it already had its permit)', () => {
    const v4 = parseMeta('TolMeta=4\nfaith=0\ntutorial=1\ntutorialReward=1\npermits=1\n').meta;
    expect(v4.training2Done).toBe(true);
    expect(v4.permits).toBe(1);
    const fresh4 = parseMeta('TolMeta=4\nfaith=0\n').meta;
    expect(fresh4.tutorialDone || fresh4.training2Done).toBe(false);
    expect(parseMeta(['TolMeta=5', 'training2=1', ''].join(String.fromCharCode(10))).meta.tutorialDone).toBe(true);   // Training 2 done implies Training 1
    expect(kTraining2Rooms.length).toBeGreaterThanOrEqual(2);
    expect(kTutorialRooms.length).toBeGreaterThanOrEqual(2);
  });

  it('migrates a v3 save that has played: Training done with its permits, slot 4 if its floor was cleared; a blank v3 save starts Training', () => {
    const old = parseMeta(`TolMeta=3\nfaith=40\nbestFloor=${kProgression.fourthSlotFloor + 1}\nrecruits=ftr_02\n`).meta;
    expect(old.tutorialDone && old.training2Done && old.tutorialRewarded).toBe(true);
    expect(old.permits).toBe(kProgression.tutorialPermits);
    expect(old.slot4).toBe(true);
    expect(old.recruits).toEqual(['ftr_02']);
    expect(old.gold).toBe(40);
    const blank = parseMeta('TolMeta=3\nfaith=0\n').meta;
    expect(blank.tutorialDone).toBe(false);
    expect(blank.permits).toBe(0);
  });
});

describe('review fixes', () => {
  it('drops unknown or already-hired ids from a saved offer so recruitment never jams', () => {
    const m = parseMeta(['TolMeta=4', 'faith=0', 'tutorial=1', 'recruits=ftr_02', 'recruitOffer=nobody|ftr_02|hlr_03', ''].join(String.fromCharCode(10))).meta;
    expect(m.recruitOffer).toEqual(['hlr_03']);
  });

  it('a reset gets a new save seed (new offers)', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ companyRoster: true }));
    rm.getRecruitView();
    const before = rm.getMeta().saveSeed;
    expect(before).not.toBe(0);
    rm.resetProgressOnly();
    expect(rm.getMeta().saveSeed).not.toBe(0);
    expect(rm.getMeta().saveSeed).not.toBe(before);
  });
});

describe('the Training expedition', () => {
  const liveish = () => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ companyRoster: true, priestFromStart: true, cards: true, shop: true, gearChoice: true, permanentGear: true }));
  const play = (rm: RunManager, seconds: number): void => { rm.setCombatSpeed(8); for (let t = 0; t < seconds && rm.getFlow().active(); t += 1 / 30) rm.tick(1 / 30); };

  it('a new company save starts Training with the Training party on a short floor of curated rooms', () => {
    const rm = liveish();
    expect(rm.inTraining()).toBe(true);
    expect(rm.getParty()).toEqual(kProgression.tutorialParty);
    rm.startNewRun(77);
    expect(rm.isTutorialRun()).toBe(true);
    const f = rm.getFlow();
    expect(f.isTutorial()).toBe(true);
    expect(f.getRun().floor.routeLength).toBe(kTutorialRooms.length);
    expect(f.getRun().party).toEqual(kProgression.tutorialParty);
    const first = f.pendingFightSpec().enemies;
    expect([...first].sort()).toEqual([...kTutorialRooms[0].enemies].sort());
    for (const n of f.getRun().floor.nodes) expect(n.hasReinforcements).toBe(false);
    expect(rm.tutorialView()?.room).toBe(1);
  });

  it('the doors out of each room show the rewards its own row lists (the tips describe them)', () => {
    const rm = liveish();
    rm.startNewRun(77);
    const nodes = rm.getFlow().getRun().floor.nodes;
    const seen = new Set<number>();
    for (const n of nodes) {
      const doors = nodes.filter((x) => x.parent === n.id);
      const listed = kTutorialRooms[n.depth - 1]?.doorRewards ?? [];
      if (listed.length === 0 || doors.length === 0) continue;
      seen.add(n.depth);
      for (const [i, d] of doors.entries()) expect(d.reward, `room ${n.depth} door ${i}`).toBe(listed[i % listed.length]);
    }
    expect([...seen].sort()).toEqual([2, 3, 4]);
  });

  it('a room whose row fills the gauge leaves it full, whatever the fight had filled', () => {
    const rm = liveish();
    rm.startNewRun(77);
    const row = kTutorialRooms.findIndex((r) => r.gaugeAfter >= 1);
    expect(row).toBeGreaterThanOrEqual(0);
    rm.setAuto(true);
    let full = false;
    for (let i = 0; i < 30 * 600 && rm.getFlow().active() && !full; ++i) {
      const before = rm.getFlow().roomsClearedNow();
      rm.tick(1 / 30);
      if (rm.tutorialView()?.phase === 'failed') rm.tutorialRetry();
      if (before === row && rm.getFlow().roomsClearedNow() === row + 1) {
        const g = rm.getSim()!.getGauge();
        expect(g.value()).toBe(g.capacity());
        full = true;
      }
    }
    expect(full).toBe(true);
  });

  it('a lost Training fight waits for a retry with advice, then plays again from full health', () => {
    const rm = liveish();
    rm.startNewRun(5);
    const sim = rm.getSim()!;
    for (const u of sim.getUnits()) { if (!u.enemy) sim.mutableUnit(u.id)!.hp = 1; else Hardy(sim, u.id); }   // the foes outlast one-hit heroes, whatever the shipped health
    play(rm, 30);
    expect(rm.getFlow().active()).toBe(true);
    const v = rm.tutorialView()!;
    expect(v.phase).toBe('failed');
    expect(v.text.length).toBeGreaterThan(20);
    expect(rm.tutorialRetry()).toBe(true);
    const heroes = rm.getSim()!.getUnits().filter((u) => !u.enemy && !u.summon);
    for (const h of heroes) expect(h.hp).toBeCloseTo(rm.getSim()!.maxHp(h));
    expect(rm.getSim()!.getState()).toBe(FightState.Running);
  });

  it('finishing both Trainings (Auto walk) completes each once: starters, then permits and recruitment, nothing else paid', () => {
    const store = new MemoryMetaStore();
    const rm = new RunManager(data, store, makeRunManagerOptions({ companyRoster: true, priestFromStart: true }));
    const pincers = new Set<string>();
    const walk = (): void => {
      rm.setAuto(true);
      let guard = 0;
      while (rm.getFlow().active() && guard++ < 30 * 600) {
        rm.tick(1 / 30);
        const view = rm.tutorialView();
        if (view && rm.getSim()?.getSpawnPattern() === SpawnPattern.Pincer) pincers.add(`${view.stage}:${view.room}`);
        if (view?.phase === 'failed') rm.tutorialRetry();
      }
    };
    rm.startNewRun(11);
    walk();
    let r = rm.getRunResults();
    expect(r.victory && r.tutorial).toBe(true);
    expect(r.trainingStage).toBe(1);
    expect(rm.getMeta().tutorialDone).toBe(true);
    expect(rm.getMeta().permits).toBe(0);
    expect(rm.trainingStage()).toBe(2);
    expect(rm.getHeroes().filter((h) => h.owned).length).toBe(kStarterIds.length);
    expect(rm.getRecruitView().canDraw).toBe(false);
    const newcomer = kStarterIds.find((id) => !kProgression.tutorialParty.includes(id))!;
    expect(rm.training2Ready()).toBe(false);
    expect(rm.setParty([kProgression.tutorialParty[0], kProgression.tutorialParty[1], newcomer])).toBe(true);
    expect(rm.training2Ready()).toBe(true);
    rm.startNewRun(13);
    expect(rm.isTutorialRun()).toBe(true);
    expect(rm.getFlow().getRun().floor.routeLength).toBe(kTraining2Rooms.length);
    expect(rm.getFlow().getRun().party).toContain(newcomer);
    expect(rm.tutorialView()?.stage).toBe(2);
    walk();
    r = rm.getRunResults();
    expect(r.victory && r.tutorial).toBe(true);
    expect(r.trainingStage).toBe(2);
    const m = rm.getMeta();
    expect(m.tutorialDone && m.training2Done).toBe(true);
    expect(m.permits).toBe(kProgression.tutorialPermits);
    expect(m.bestFloor).toBe(0);   // Training is not a floor of the tower
    expect(m.gold).toBe(0);
    expect(m.heroXp.size).toBe(0);
    expect(rm.inTraining()).toBe(false);
    expect(store.load()).toContain('tutorial=1');
    expect(store.load()).toContain('training2=1');
    expect([...pincers]).toEqual(['2:2']);   // one pincer room, in Training 2
    expect(rm.getRecruitView().canDraw).toBe(true);
    rm.startNewRun(12);
    expect(rm.isTutorialRun()).toBe(false);   // the next expedition is a normal one
  });

  it('skipping Training from the Office gives the same start and cannot pay twice', () => {
    const rm = liveish();
    expect(rm.skipTraining()).toBe(true);
    expect(rm.skipTraining()).toBe(false);
    expect(rm.getMeta().permits).toBe(kProgression.tutorialPermits);
    const v = rm.getRecruitView();
    expect(v.canDraw).toBe(true);
    expect(rm.templeBuy('RecruitDraw')).toBe(true);
    expect(rm.getRecruitView().offer.length).toBe(3);
    const pick = rm.getRecruitView().offer[0].id;
    expect(rm.templeBuy(`RecruitPick:${pick}`)).toBe(true);
    expect(rm.getHeroes().find((h) => h.className === pick)!.owned).toBe(true);
    expect(rm.setParty([pick, ...kStarterIds.slice(0, 2)])).toBe(true);
    expect(rm.setParty([pick, ...kStarterIds.slice(0, 3)])).toBe(false);   // three slots
  });

  it('Training never writes permanent gear into the save', () => {
    const rm = liveish();
    rm.startNewRun(3);
    expect(rm.getFlow().getRun().floor.nodes.length).toBeGreaterThan(0);
    const before = JSON.stringify([...rm.getMeta().gearLevels]);
    rm.setAuto(true);
    for (let i = 0; i < 30 * 600 && rm.getFlow().active(); i++) { rm.tick(1 / 30); if (rm.tutorialView()?.phase === 'failed') rm.tutorialRetry(); }
    expect(JSON.stringify([...rm.getMeta().gearLevels])).toBe(before);
  });

  it('an abandoned Training pays nothing and Training stays ahead', () => {
    const rm = liveish();
    rm.startNewRun(3);
    play(rm, 5);
    rm.abandonRun();
    expect(rm.getMeta().tutorialDone).toBe(false);
    expect(rm.getMeta().permits).toBe(0);
    expect(rm.getMeta().gold).toBe(0);
    expect(rm.inTraining()).toBe(true);
  });

  it('a normal expedition earns Renown for what it achieved and can open the fourth slot', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ companyRoster: true, priestFromStart: true }));   // no cards: Auto walks alone
    rm.skipTraining();
    rm.startNewRun(21);
    rm.setAuto(true);
    let guard = 0;
    while (rm.getFlow().active() && guard++ < 30 * 3000) { rm.tick(1 / 30); if (rm.inRecovery()) rm.chooseRecovery(rm.recoveryFallen()[0]?.id); if (rm.getFlow().shopOpen()) rm.closeShop(); }   // Auto waits at a Recovery room or a shop for the player
    const r = rm.getRunResults();
    expect(r.renown).toBeDefined();
    expect(r.renown!.gained).toBeGreaterThanOrEqual(r.roomsCleared * kProgression.renownPerRoom);
    expect(rm.getMeta().slot4).toBe(rm.getMeta().bestFloor > kProgression.fourthSlotFloor);
  });
});
