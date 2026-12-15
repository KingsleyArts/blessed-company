import { describe, expect, it } from 'vitest';
import { CombatSim, kHexSpacing, type SigilFx } from './combatSim';
import { Dummy, Freeze, Place, StepSeconds, data } from './combatTestKit';
import { upgradeChance } from './gearUpgrade';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import {
  addSigilRooms, canOpenSocket, classSocketBonus, cleanSigilSave, grantSigil, heroGearLevel, kSigils, kSocket, maxSockets, openSocket, pickSigil, rankFactor,
  setSocket, sigilById, sigilDrops, sigilFx, sigilRank, sigilText, sigilsOf, socketKey, trackCap,
} from './sigils';
import { ModSource, StatId } from './statResolver';
import { GearSlot } from './temple';

const fx = (id: string, rank = 1): SigilFx => sigilFx(sigilById(id)!, rank);

/** A Warrior at the origin (no crits, frozen) and frozen dummies; nothing runs until a test steps. */
function arena(): { s: CombatSim; w: number } {
  const s = new CombatSim(data, 1);
  const w = s.addPartyUnit('Warrior');
  const u = s.mutableUnit(w)!;
  u.stats.setBase(StatId.CritChance, 0);
  u.stats.setBase(StatId.DefensePercent, 0);
  Place(s, w, 0, 0);
  Freeze(s, w);
  return { s, w };
}

describe('sigil data and ranks (director Dec 14)', () => {
  it('has the eight first-dungeon sigils, four per slot, and rank values', () => {
    expect(kSigils.length).toBe(8);
    expect(kSigils.filter((x) => x.slot === GearSlot.Weapon).length).toBe(4);
    expect(sigilRank(0)).toBe(1);
    expect(sigilRank(kSocket.roomsPerRank)).toBe(2);
    expect(sigilRank(99999)).toBe(kSocket.maxRank);
    expect(rankFactor(10)).toBeCloseTo(1 + 9 * kSocket.rankGrowth);
    expect(sigilText(sigilById('SeveringEdge')!, 1)).toBe('Every 4th hit on the same enemy opens a wound: 3% of its max health per second for 4 s.');
    expect(fx('OpeningStrike', 10).top).toBe(true);
  });
});

describe('sockets (per hero; the gear level is the class\'s, director Dec 14)', () => {
  it('open at the cap on one hero only: that hero counts 4 levels less, the class may climb 4 higher, other heroes keep the cap', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Weapon', 19);
    expect(canOpenSocket(m, 'rog_01', GearSlot.Weapon)).toBe(false);
    m.gearLevels.set('BasicRogue.Weapon', 20);
    expect(openSocket(m, 'rog_01', GearSlot.Weapon)).toBe(true);
    expect(m.gearLevels.get('BasicRogue.Weapon')).toBe(20);   // the class level is untouched
    expect(heroGearLevel(m, 'rog_01', GearSlot.Weapon, 20)).toBe(16);
    expect(heroGearLevel(m, 'rog_02', GearSlot.Weapon, 20)).toBe(20);
    expect(trackCap(m, 'rog_02', GearSlot.Weapon)).toBe(24);
    expect(trackCap(m, 'ftr_01', GearSlot.Weapon)).toBe(20);
    expect(heroGearLevel(m, 'rog_01', GearSlot.Weapon, 24)).toBe(20);   // climbed back
    expect(heroGearLevel(m, 'rog_02', GearSlot.Weapon, 24)).toBe(20);   // no higher than the band
    expect(canOpenSocket(m, 'rog_02', GearSlot.Weapon)).toBe(true);
    expect(maxSockets()).toBe(1);
    m.gearLevels.set('BasicRogue.Weapon', 24);
    expect(canOpenSocket(m, 'rog_01', GearSlot.Weapon)).toBe(false);
    expect(maxSockets(3)).toBe(2);
    expect(classSocketBonus(m, 'rog_03', GearSlot.Weapon)).toBe(4);
    // the climb back: the sure range and the cap move up with the socket
    expect(upgradeChance(20, 10, undefined, 1, 4)).toBe(1);
    expect(upgradeChance(23, 10, undefined, 1, 4)).toBeGreaterThan(0);
    expect(upgradeChance(24, 10, undefined, 1, 4)).toBe(0);
  });

  it('two heroes of one class carry different sigils; moving one is free and empties its old socket', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Weapon', 20);
    openSocket(m, 'rog_01', GearSlot.Weapon);
    openSocket(m, 'rog_02', GearSlot.Weapon);
    const a = socketKey('rog_01', GearSlot.Weapon, 1), b = socketKey('rog_02', GearSlot.Weapon, 1);
    expect(setSocket(m, a, 'SeveringEdge')).toBe(false);   // not owned
    for (const id of ['SeveringEdge', 'ChainSpark', 'BulwarkStone']) grantSigil(m, id);
    expect(setSocket(m, a, 'BulwarkStone')).toBe(false);   // armor sigil in a weapon socket
    expect(setSocket(m, a, 'SeveringEdge')).toBe(true);
    expect(setSocket(m, b, 'ChainSpark')).toBe(true);
    expect(sigilsOf(m, 'rog_01').map((x) => x.row.id)).toEqual(['SeveringEdge']);
    expect(sigilsOf(m, 'rog_02').map((x) => x.row.id)).toEqual(['ChainSpark']);
    expect(sigilsOf(m, 'rog_03')).toEqual([]);
    addSigilRooms(m, ['rog_01', 'rog_01', 'ftr_01'], 5);
    expect(m.sigils.get('SeveringEdge')).toBe(5);
    expect(m.sigils.get('ChainSpark')).toBe(0);
    expect(setSocket(m, b, 'SeveringEdge')).toBe(true);
    expect(m.sockets.get(a)).toBe('');
  });

  it('save and load keep sigils, sockets and boss clears', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Armor', 20);
    openSocket(m, 'rog_01', GearSlot.Armor);
    grantSigil(m, 'Rooted');
    m.sigils.set('Rooted', 33);
    setSocket(m, socketKey('rog_01', GearSlot.Armor, 1), 'Rooted');
    m.gearLevels.set('BasicCaster.Weapon', 20);
    openSocket(m, 'cst_01', GearSlot.Weapon);
    m.bossKills = 3;
    const back = parseMeta(serializeMeta(m));
    expect(back.ok).toBe(true);
    expect(metaEquals(back.meta, m)).toBe(true);
    expect(back.meta.sockets.get(socketKey('cst_01', GearSlot.Weapon, 1))).toBe('');
  });

  it('a loaded save is repaired: unknown sigils, wrong-kind or doubled sigils, extra sockets and class-keyed sockets', () => {
    const m = makeMeta();
    m.sigils.set('Gone', 5);
    m.sigils.set('Rooted', 0);
    m.sockets.set('rog_01.Weapon.1', 'Rooted');   // armor sigil in a weapon socket
    m.sockets.set('rog_01.Armor.1', 'Rooted');
    m.sockets.set('rog_02.Armor.1', 'Rooted');   // the same sigil twice
    m.sockets.set('rog_02.Armor.2', '');   // past one socket a piece
    m.sockets.set('BasicFighter.Weapon.1', '');   // the first layout keyed sockets by class (and took 4 class levels)
    m.gearLevels.set('BasicFighter.Weapon', 16);
    expect(cleanSigilSave(m)).toBe(true);
    expect(m.sigils.has('Gone')).toBe(false);
    expect(m.gearLevels.get('BasicFighter.Weapon')).toBe(20);
    expect([...m.sockets].sort()).toEqual([['rog_01.Armor.1', 'Rooted'], ['rog_01.Weapon.1', ''], ['rog_02.Armor.1', '']]);
    expect(cleanSigilSave(m)).toBe(false);
  });
});

describe('finding sigils', () => {
  it('the first boss clear is sure, later ones and Elites roll; a missing sigil comes first; a copy is rank progress', () => {
    const m = makeMeta();
    m.bossKills = 1;
    expect(sigilDrops(m, 'boss', 0.99)).toBe(true);
    m.bossKills = 2;
    expect(sigilDrops(m, 'boss', 0.99)).toBe(false);
    expect(sigilDrops(m, 'boss', kSocket.bossChance - 0.01)).toBe(true);
    expect(sigilDrops(m, 'elite', kSocket.eliteChance + 0.01)).toBe(false);
    for (const x of kSigils) if (x.id !== 'Rooted') grantSigil(m, x.id);
    expect(pickSigil(m, 1, 0.99)).toBe('Rooted');
    expect(grantSigil(m, 'ChainSpark')).toBe('rank');
    expect(m.sigils.get('ChainSpark')).toBe(kSocket.roomsPerRank);
  });
});

describe('sigil effects in combat', () => {
  it('Opening Strike: the first hit of the fight lands +60%', () => {
    const { s, w } = arena();
    const e = Dummy(s, 'Grunt', 100, 0);
    s.setSigils(w, [fx('OpeningStrike')]);
    const first = s.dealDamage(w, e, 1, 0), second = s.dealDamage(w, e, 1, 0);
    expect(first / second).toBeCloseTo(1.6, 5);
  });

  it("Hunter's Mark: the first target takes +8% from the whole party", () => {
    const { s, w } = arena();
    const p = s.addPartyUnit('Mage');
    s.mutableUnit(p)!.stats.setBase(StatId.CritChance, 0);
    const marked = Dummy(s, 'Grunt', 100, 0), plain = Dummy(s, 'Grunt', 100, 100);
    s.setSigils(w, [fx('HuntersMark')]);
    s.dealDamage(w, marked, 1, 0);
    expect(s.dealDamage(p, marked, 1, 0) / s.dealDamage(p, plain, 1, 0)).toBeCloseTo(1.08, 5);
  });

  it('Severing Edge: every 4th hit on one enemy opens a wound of 3% max health a second', () => {
    const { s, w } = arena();
    const e = Dummy(s, 'Grunt', 100, 0, 1000);
    s.setSigils(w, [fx('SeveringEdge')]);
    for (let i = 0; i < 3; ++i) s.dealDamage(w, e, 1, 0, 1);
    expect(s.getUnit(e)!.sg.wounds.length).toBe(0);
    s.dealDamage(w, e, 1, 0, 1);
    expect(s.getUnit(e)!.sg.wounds).toEqual([{ src: w, dps: 30, left: 4 }]);
  });

  it('Chain Spark: a kill arcs half the killing blow to the nearest enemy within 2 hexes', () => {
    const { s, w } = arena();
    const a = Dummy(s, 'Grunt', 100, 0, 40), b = Dummy(s, 'Grunt', 100 + kHexSpacing, 0), far = Dummy(s, 'Grunt', 100 + 5 * kHexSpacing, 0);
    for (const id of [a, b, far]) s.mutableUnit(id)!.stats.setBase(StatId.DefensePercent, 0);
    s.setSigils(w, [fx('ChainSpark')]);
    s.dealDamage(w, a, 1, 0, 40);
    expect(s.getUnit(a)!.alive).toBe(false);
    expect(s.getUnit(b)!.hp).toBeCloseTo(100000 - 20, 5);
    expect(s.getUnit(far)!.hp).toBe(100000);
  });

  it('Bulwark Stone: its wearer takes 8% less and an adjacent ally 4% less', () => {
    const { s, w } = arena();
    const ally = s.addPartyUnit('Mage');
    s.mutableUnit(ally)!.stats.setBase(StatId.DefensePercent, 0);
    Place(s, ally, kHexSpacing, 0);
    const e = s.addEnemy('Grunt', 1);
    s.mutableUnit(e)!.stats.setBase(StatId.CritChance, 0);
    const plainW = s.dealDamage(e, w, 1, 0), plainA = s.dealDamage(e, ally, 1, 0);
    s.setSigils(w, [fx('BulwarkStone')]);
    expect(s.dealDamage(e, w, 1, 0) / plainW).toBeCloseTo(0.92, 5);
    expect(s.dealDamage(e, ally, 1, 0) / plainA).toBeCloseTo(0.96, 5);
  });

  it('Rooted and Second Wind work over time; Last Rally answers an adjacent ally falling', () => {
    const { s, w } = arena();
    const ally = s.addPartyUnit('Mage');
    Place(s, ally, kHexSpacing, 0);
    Freeze(s, ally);
    Dummy(s, 'Grunt', 2000, 0);
    const e = s.addEnemy('Grunt', 1);
    const eu = s.mutableUnit(e)!;
    eu.stats.setBase(StatId.CritChance, 0);
    eu.moveSpeed = 0; eu.x = 2000; eu.y = 400;
    s.setSigils(w, [fx('Rooted'), fx('SecondWind'), fx('LastRally')]);
    const plain = s.dealDamage(e, w, 1, 0);
    s.startFight();
    const u = s.mutableUnit(w)!;
    u.hp = 0.2 * s.maxHp(u);
    StepSeconds(s, 2.5);
    expect(u.sg.stillFor).toBeGreaterThanOrEqual(2);
    expect(s.dealDamage(e, w, 1, 0) / plain).toBeCloseTo(0.88, 5);
    expect(u.sg.windUsed).toBe(true);
    expect(u.hp / s.maxHp(u)).toBeGreaterThan(0.4);   // 20% plus most of the 30% over 3 s
    s.debugKill(ally);
    expect(u.sg.rallyLeft).toBeCloseTo(6, 5);
    expect(s.dealDamage(w, e, 1, 0, 100)).toBeGreaterThan(0);
  });
});

describe('in the live game', () => {
  it('two Rogues share the class level but carry their own sockets, sigils and piece level', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const store = new MemoryMetaStore();
    const m0 = makeMeta();
    m0.recruits = ['rog_01', 'rog_02'];
    m0.gearLevels.set('BasicRogue.Weapon', 20);
    for (const id of ['SeveringEdge', 'ChainSpark']) grantSigil(m0, id);
    openSocket(m0, 'rog_01', GearSlot.Weapon);
    setSocket(m0, socketKey('rog_01', GearSlot.Weapon, 1), 'SeveringEdge');
    store.save(serializeMeta(m0));
    const rm = new RunManager(data, store, liveRunManagerOptions(1.1));
    rm.skipTraining();
    rm.setParty(['rog_01', 'rog_02', 'hlr_01']);
    rm.startNewRun(5);
    const sim = rm.getSim()!;
    const u = (id: string) => sim.getUnits().find((x) => x.name === id)!;
    expect(u('rog_01').sigils.map((f) => f.id)).toEqual(['SeveringEdge']);
    expect(u('rog_02').sigils).toEqual([]);
    const gear = (id: string): number => {   // the gear's own Damage modifier: the stat with only it, over the bare base
      const only = u(id).stats.clone();
      const bare = u(id).stats.clone();
      bare.removeBySource(ModSource.Gear);
      for (let src = 0; src <= ModSource.Sigil; ++src) if (src !== ModSource.Gear) only.removeBySource(src);
      return only.get(StatId.Damage) / bare.getBase(StatId.Damage);
    };
    expect(gear('rog_01')).toBeCloseTo(1.8, 5);   // +80%: 16 levels
    expect(gear('rog_02')).toBeCloseTo(2.0, 5);   // +100%: 20 levels
    // the in-run panel shows each hero's own piece; only the socketed Rogue can still gain from a class level
    expect(rm.gearSlotLevel('rog_01', GearSlot.Weapon)).toBe(16);
    expect(rm.gearSlotLevel('rog_02', GearSlot.Weapon)).toBe(20);
    expect(rm.gearUpgradeChance('rog_01', GearSlot.Weapon)).toBeGreaterThan(0);
    expect(rm.gearUpgradeChance('rog_02', GearSlot.Weapon)).toBe(0);
    const flow = rm.getFlow() as unknown as { pendingGear: unknown[] };
    flow.pendingGear.push({ slot: GearSlot.Weapon, suggested: 'rog_02' });
    expect(rm.assignPendingGear('rog_02')).toBe(false);   // at its cap while rog_01 can gain
    expect(rm.assignPendingGear('rog_01')).toBe(true);
  });
});
