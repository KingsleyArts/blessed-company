import { describe, expect, it } from 'vitest';
import { CombatSim, kHexSpacing, type SigilFx } from './combatSim';
import { kNoUnit } from './eventBus';
import { Dummy, Freeze, Place, StepSeconds, data } from './combatTestKit';
import { upgradeChance } from './gearUpgrade';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import {
  addSigilRooms, canOpenSocket, classSocketBonus, cleanSigilSave, grantSigil, heroGearLevel, kSigils, kSocket, maxSockets, openSocket, pickSigil, rankFactor,
  setSocket, sigilById, sigilDrops, sigilFx, sigilRank, sigilRank10Text, sigilText, sigilsOf, socketKey, trackCap, canMergeSigils, mergeSigils, mergeSourceFor, sigilLabel,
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
  it('has the ten first-dungeon sigils, five per slot, and rank values', () => {
    expect(kSigils.length).toBe(10);
    expect(kSigils.filter((x) => x.slot === GearSlot.Weapon).length).toBe(5);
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
    expect(setSocket(m, a, 'SeveringEdge#1')).toBe(false);   // not owned
    const [se, cs, bw] = ['SeveringEdge', 'ChainSpark', 'BulwarkStone'].map((id) => grantSigil(m, id));
    expect(se).toBe('SeveringEdge#1');
    expect(setSocket(m, a, bw)).toBe(false);   // armor sigil in a weapon socket
    expect(setSocket(m, a, se)).toBe(true);
    expect(setSocket(m, b, cs)).toBe(true);
    expect(sigilsOf(m, 'rog_01').map((x) => x.row.id)).toEqual(['SeveringEdge']);
    expect(sigilsOf(m, 'rog_02').map((x) => x.row.id)).toEqual(['ChainSpark']);
    expect(sigilsOf(m, 'rog_03')).toEqual([]);
    addSigilRooms(m, ['rog_01', 'rog_01', 'ftr_01'], 5);
    expect(m.sigils.get(se)).toBe(5);
    expect(m.sigils.get(cs)).toBe(0);
    expect(setSocket(m, b, se)).toBe(true);
    expect(m.sockets.get(a)).toBe('');
  });

  it('save and load keep sigils, sockets and boss clears', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Armor', 20);
    openSocket(m, 'rog_01', GearSlot.Armor);
    const r = grantSigil(m, 'Rooted');
    m.sigils.set(r, 33);
    setSocket(m, socketKey('rog_01', GearSlot.Armor, 1), r);
    m.gearLevels.set('BasicCaster.Weapon', 20);
    openSocket(m, 'cst_01', GearSlot.Weapon);
    m.bossKills = 3;
    const back = parseMeta(serializeMeta(m));
    expect(back.ok).toBe(true);
    expect(metaEquals(back.meta, m)).toBe(true);
    expect(back.meta.sockets.get(socketKey('cst_01', GearSlot.Weapon, 1))).toBe('');
  });

  it('a loaded save is repaired: unknown sigils, wrong-kind or doubled sigils, extra sockets, class-keyed sockets; old single sigils become copy 1', () => {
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
    expect([...m.sigils]).toEqual([['Rooted#1', 0]]);
    expect([...m.sockets].sort()).toEqual([['rog_01.Armor.1', 'Rooted#1'], ['rog_01.Weapon.1', ''], ['rog_02.Armor.1', '']]);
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
    expect(grantSigil(m, 'ChainSpark')).toBe('ChainSpark#2');   // a copy is its own sigil now (director Dec 14)
    expect(m.sigils.get('ChainSpark#2')).toBe(0);
  });
});

const rowOfId = (c: string): string => c.split('#')[0];

describe('shop sigils (Phase 8, DRAFT chance and price)', () => {
  it('a floor whose goblin has a sigil sells it for gold; buying it adds it to the company', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const chance = kSocket.shopChance;
    kSocket.shopChance = 1;
    try {
      const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
      rm.skipTraining();
      expect(rm.startRunWithFights(5)).toBe(true);
      expect(rm.getFlow().debugEnterShop()).toBe(true);   // the flow's own helper: not a debug run, so it pays out
      rm.openShop();
      const stock = rm.getShopStock();
      const i = stock.findIndex((x) => x.kind === 'sigil');
      expect(i).toBeGreaterThanOrEqual(0);
      expect(stock[i].currency).toBe('gold');
      expect(rm.buyShopItem(i)).toBe(true);
      expect(rm.getFlow().getDeck().pending).toBe(0);   // a Sigil is not an Essence pick
      rm.tick(1 / 60);
      expect(rm.getMeta().sigils.size).toBe(1);
      expect(rm.getShopStock()[i].sold).toBe(true);
      kSocket.shopChance = 0;
      expect(rm.getShopStock().some((x) => x.kind === 'sigil')).toBe(false);
    } finally { kSocket.shopChance = chance; }
  });
});

describe('sigil text', () => {
  it('fills every placeholder of both texts, for every sigil', () => {
    for (const s of kSigils) {
      expect(sigilText(s, 1), s.id).not.toMatch(/[{}]/);
      expect(sigilRank10Text(s), s.id).not.toMatch(/[{}]/);
    }
    expect(sigilRank10Text(sigilById('VanguardsCall')!)).toBe('Also +10% attack speed while it holds.');
    expect(sigilRank10Text(sigilById('OpeningStrike')!)).toBe('It also stuns for 1 s.');
  });
});

describe('copies and merging (director Dec 14)', () => {
  it('two heroes carry the same sigil type; a spare copy merges in for its progress plus a rank', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Weapon', 20);
    openSocket(m, 'rog_01', GearSlot.Weapon);
    openSocket(m, 'rog_02', GearSlot.Weapon);
    const [c1, c2, c3] = [0, 1, 2].map(() => grantSigil(m, 'SeveringEdge'));
    expect([c1, c2, c3]).toEqual(['SeveringEdge#1', 'SeveringEdge#2', 'SeveringEdge#3']);
    expect(setSocket(m, socketKey('rog_01', GearSlot.Weapon, 1), c1)).toBe(true);
    expect(setSocket(m, socketKey('rog_02', GearSlot.Weapon, 1), c2)).toBe(true);
    expect(sigilsOf(m, 'rog_01')[0].row.id).toBe('SeveringEdge');
    expect(sigilsOf(m, 'rog_02')[0].row.id).toBe('SeveringEdge');
    expect(sigilLabel(m, c2)).toBe('Severing Edge');   // copy numbers stay internal (director Dec 15)
    expect(mergeSourceFor(m, c1)).toBe(c3);   // the socketed c2 is never taken
    m.sigils.set(c3, 7);
    expect(mergeSigils(m, c1, c3)).toBe(true);
    expect(m.sigils.get(c1)).toBe(7 + kSocket.roomsPerRank);
    expect(sigilRank(m.sigils.get(c1)!)).toBe(2);
    expect(m.sigils.has(c3)).toBe(false);
    expect(mergeSourceFor(m, c1)).toBeUndefined();
    expect(mergeSigils(m, c1, c2)).toBe(false);   // c2 is in a socket
    expect(canMergeSigils(m, c1, grantSigil(m, 'ChainSpark'))).toBe(false);   // another type
    expect(grantSigil(m, 'SeveringEdge')).toBe('SeveringEdge#3');   // numbering continues after the highest copy
  });

  it('a hero carries one copy of a type (a second would not stack)', () => {
    const m = makeMeta();
    m.gearLevels.set('BasicRogue.Weapon', 20);
    m.gearLevels.set('BasicRogue.Armor', 20);
    openSocket(m, 'rog_01', GearSlot.Weapon);
    const c1 = grantSigil(m, 'SeveringEdge'), c2 = grantSigil(m, 'SeveringEdge');
    expect(setSocket(m, socketKey('rog_01', GearSlot.Weapon, 1), c1)).toBe(true);
    m.sockets.set(socketKey('rog_01', GearSlot.Weapon, 2), '');   // as if a second weapon socket were open (dungeon 3)
    expect(setSocket(m, socketKey('rog_01', GearSlot.Weapon, 2), c2)).toBe(false);
  });

  it('Merge in the Office takes two taps, and any other action cancels the first', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const store = new MemoryMetaStore();
    const m0 = makeMeta();
    const c1 = grantSigil(m0, 'Rooted');
    grantSigil(m0, 'Rooted');
    store.save(serializeMeta(m0));
    const rm = new RunManager(data, store, { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    const card = () => rm.getTempleSnapshot().items.find((i) => i.id === `MergeSigil:${c1}`);
    expect(card()?.action).toBe('Merge');
    expect(card()?.label).toBe('Rooted x2');
    // tapping a socket steps once per type and rank: two equal spare Rooted are one choice, then empty
    rm.getMeta().gearLevels.set('BasicRogue.Armor', 20);
    expect(openSocket(rm.getMeta(), 'rog_01', GearSlot.Armor)).toBe(true);
    const sk = socketKey('rog_01', GearSlot.Armor, 1);
    expect(rowOfId(rm.nextSigilFor(sk))).toBe('Rooted');
    rm.setSigilSocket(sk, rm.nextSigilFor(sk));
    expect(rm.nextSigilFor(sk)).toBe('');
    rm.setSigilSocket(sk, '');   // two unsocketed copies at one rank stack on one card, no numbers
    expect(rm.getTempleSnapshot().items.filter((i) => i.column === 6)).toHaveLength(1);
    expect(rm.templeBuy(`MergeSigil:${c1}`)).toBe(true);
    expect(card()?.action).toBe('Confirm');
    expect(rm.getMeta().sigils.size).toBe(2);
    rm.templeBuy('Notice:none');   // anything else disarms it
    expect(card()?.action).toBe('Merge');
    rm.templeBuy(`MergeSigil:${c1}`);
    rm.templeBuy(`MergeSigil:${c1}`);
    expect([...rm.getMeta().sigils]).toEqual([[c1, kSocket.roomsPerRank]]);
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

  it('Severing Edge counts per enemy: hits on others in between do not lose the count (review Dec 16)', () => {
    const { s, w } = arena();
    const a = Dummy(s, 'Grunt', 100, 0, 1000), b = Dummy(s, 'Grunt', 100, 100, 1000);
    s.setSigils(w, [fx('SeveringEdge')]);
    for (let i = 0; i < 4; ++i) { s.dealDamage(w, a, 1, 0, 1); s.dealDamage(w, b, 1, 0, 1); }
    expect(s.getUnit(a)!.sg.wounds.length).toBe(1);
    expect(s.getUnit(b)!.sg.wounds.length).toBe(1);
    for (let i = 0; i < 20; ++i) s.dealDamage(w, a, 1, 0, 1);
    expect(s.getUnit(a)!.sg.wounds.length).toBe(1);   // below rank 10 a new wound replaces the old one
    s.setSigils(w, [fx('SeveringEdge', 10)]);
    for (let i = 0; i < 20; ++i) s.dealDamage(w, a, 1, 0, 1);
    expect(s.getUnit(a)!.sg.wounds.length).toBe(sigilById('SeveringEdge')!.top);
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

  it("Vanguard's Call: +10% damage while no ally stands between the hero and the nearest enemy; rank 10 adds attack speed", () => {
    const { s, w } = arena();
    const e = Dummy(s, 'Grunt', 3 * kHexSpacing, 0);
    const plain = s.dealDamage(w, e, 1, 0);
    s.setSigils(w, [fx('VanguardsCall', 10)]);
    const speed0 = s.getUnit(w)!.stats.get(StatId.AttackSpeed);
    s.startFight();
    StepSeconds(s, 0.1);
    expect(s.dealDamage(w, e, 1, 0) / plain).toBeCloseTo(1 + 0.1 * rankFactor(10), 5);
    expect(s.getUnit(w)!.stats.get(StatId.AttackSpeed) / speed0).toBeCloseTo(1.1, 5);
    const ally = s.addPartyUnit('Mage');
    Place(s, ally, 1.5 * kHexSpacing, 0.2 * kHexSpacing);   // in front, near the line
    Freeze(s, ally);
    StepSeconds(s, 0.1);
    expect(s.dealDamage(w, e, 1, 0) / plain).toBeCloseTo(1, 5);
    expect(s.getUnit(w)!.stats.get(StatId.AttackSpeed) / speed0).toBeCloseTo(1, 5);
    Place(s, ally, 1.5 * kHexSpacing, 2 * kHexSpacing);   // off to the side: not between
    StepSeconds(s, 0.1);
    expect(s.dealDamage(w, e, 1, 0) / plain).toBeCloseTo(1 + 0.1 * rankFactor(10), 5);
  });

  it('Lifeward: health this hero is healed shields the nearest ally for 25% of it (twice as long at rank 10)', () => {
    const { s, w } = arena();
    const near = s.addPartyUnit('Mage'), far = s.addPartyUnit('Mage');
    Place(s, near, kHexSpacing, 0);
    Place(s, far, 4 * kHexSpacing, 0);
    s.setSigils(w, [fx('Lifeward')]);
    const u = s.mutableUnit(w)!;
    u.hp = u.hp - 500;
    const healed = s.applyHeal(w, w, 100);
    expect(healed).toBeGreaterThan(0);
    expect(s.getUnit(near)!.mercyShield).toBeCloseTo(0.25 * healed, 5);
    expect(s.getUnit(near)!.mercyLeft).toBeCloseTo(3, 5);
    expect(s.getUnit(far)!.mercyShield).toBe(0);
    s.mutableUnit(near)!.mercyOwner = w;   // as if a Priest's shield had been there: Lifeward's bigger shield is its own
    s.mutableUnit(near)!.mercyShield = 0;
    u.hp = u.hp - 500;
    s.applyHeal(w, w, 100);
    expect(s.getUnit(near)!.mercyOwner).toBe(kNoUnit);
    s.setSigils(w, [fx('Lifeward', 10)]);
    u.hp = u.hp - 500;
    s.applyHeal(w, w, 100);
    expect(s.getUnit(near)!.mercyLeft).toBeCloseTo(6, 5);
  });

  it('Lifeward answers potions and the Group Heal buff, and never shortens a running shield (review Dec 16)', () => {
    const { s, w } = arena();
    const near = s.addPartyUnit('Mage');
    Place(s, near, kHexSpacing, 0);
    Freeze(s, near);
    Dummy(s, 'Grunt', 2000, 0);
    s.setSigils(w, [fx('Lifeward')]);
    const u = s.mutableUnit(w)!, n = s.mutableUnit(near)!;
    u.hp = 0.4 * s.maxHp(u);
    expect(s.applyInstantBuff('GroupHeal', 0.1)).toBe(true);   // before the fight: the heal lands, no shield is carried in
    expect(n.mercyShield).toBe(0);
    s.startFight();
    u.hp = 0.5 * s.maxHp(u);
    expect(s.applyInstantBuff('GroupHeal', 0.1)).toBe(true);
    expect(n.mercyShield).toBeCloseTo(0.25 * 0.1 * s.maxHp(u), 5);
    n.mercyShield = 1; n.mercyLeft = 18;
    u.hp = 0.2 * s.maxHp(u);
    s.potions = 1;
    StepSeconds(s, 0.05);
    expect(s.potionsUsed).toBe(1);
    expect(n.mercyShield).toBeCloseTo(0.25 * s.potionHeal * s.maxHp(u), 3);
    expect(n.mercyLeft).toBeGreaterThan(17);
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
  it('Office cards: gear shows the bonus a hero can have, a socket offers only what it can take, and a rank 10 spare is not merged away (review Dec 16)', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const store = new MemoryMetaStore();
    const m0 = makeMeta();
    m0.recruits = ['rog_01', 'rog_02'];
    m0.gearLevels.set('BasicRogue.Weapon', 24);
    openSocket(m0, 'rog_01', GearSlot.Weapon);
    openSocket(m0, 'rog_02', GearSlot.Weapon);
    const only = grantSigil(m0, 'ChainSpark');
    setSocket(m0, socketKey('rog_01', GearSlot.Weapon, 1), only);
    const low = grantSigil(m0, 'Rooted'), top = grantSigil(m0, 'Rooted');
    m0.sigils.set(top, kSocket.roomsPerRank * (kSocket.maxRank - 1));
    expect(mergeSourceFor(m0, low)).toBeUndefined();
    store.save(serializeMeta(m0));
    const rm = new RunManager(data, store, { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    const item = (id: string) => rm.getTempleSnapshot().items.find((i) => i.id === id)!;
    expect(item('Gear:BasicRogue:0').detail).toBe('Damage +100%. Level 24/24 (cap). Levels past 20 make up for sockets');
    expect(item(`Socket:${socketKey('rog_01', GearSlot.Weapon, 1)}`).action).toBe('Change');
    const empty = item(`Socket:${socketKey('rog_02', GearSlot.Weapon, 1)}`);
    expect(empty.canBuy).toBe(false);
    expect(empty.detail).toContain('is on another hero');
    // an armed Merge does not outlive a run
    grantSigil(rm.getMeta(), 'Rooted');
    rm.templeBuy(`MergeSigil:${low}`);
    expect(item(`MergeSigil:${low}`).action).toBe('Confirm');
    rm.startNewRun(5);
    rm.abandonRun();
    expect(item(`MergeSigil:${low}`).action).toBe('Merge');
  });

  it('the shop test room pays nothing into the save (review Dec 16)', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.getMeta().bestFloor = 10;
    rm.getMeta().vows = ['NoShop'];   // the Vow does not close the test room
    const before = serializeMeta(rm.getMeta());
    rm.armShopRoom();
    rm.startNewRun(5);
    expect(rm.inShop()).toBe(true);
    const flow = rm.getFlow();
    flow.openShop();
    for (let i = 0; i < 8; ++i) rm.buyShopItem(i);
    rm.abandonRun();
    expect(serializeMeta(rm.getMeta())).toBe(before);
    rm.startNewRun(5);   // the next run is a normal one
    expect(rm.getFlow().permanentGear()).toBeTruthy();
  });

  it("the floor 10 test loadout's levels come on top of capped gear (review Dec 16)", async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.getMeta().gearLevels.set('BasicFighter.Weapon', 20);
    rm.armFloor10();   // its gear is +8
    rm.startNewRun(5);
    expect(rm.gearSlotLevel('ftr_01', GearSlot.Weapon)).toBe(28);
  });

  it('two Rogues share the class level but carry their own sockets, sigils and piece level', async () => {
    const { MemoryMetaStore, RunManager, liveRunManagerOptions } = await import('./runManager');
    const store = new MemoryMetaStore();
    const m0 = makeMeta();
    m0.recruits = ['rog_01', 'rog_02'];
    m0.gearLevels.set('BasicRogue.Weapon', 20);
    const se2 = ['SeveringEdge', 'ChainSpark'].map((id) => grantSigil(m0, id))[0];
    openSocket(m0, 'rog_01', GearSlot.Weapon);
    setSocket(m0, socketKey('rog_01', GearSlot.Weapon, 1), se2);
    store.save(serializeMeta(m0));
    const rm = new RunManager(data, store, { ...liveRunManagerOptions(1.1), shop: true });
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
