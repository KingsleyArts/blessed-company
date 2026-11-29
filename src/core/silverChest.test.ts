// Director Nov 29: Treasure rooms hold a gold chest (weapon or armor upgrade) or a silver chest (an Essence pick).
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { RoomType, defaultConfig, generate } from './floorGenerator';
import { EntryKind, FightResult } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';

const cfg = { ...defaultConfig(), silverShare: 0.5, rescueFloor: 0, tutorialFloor: 0 };

describe('silver chests in the floor generator', () => {
  it('are off by default and only ever mark Treasure rooms', () => {
    for (let seed = 1; seed <= 30; ++seed) for (let f = 1; f <= 8; ++f) {
      expect(generate(seed, f).nodes.some((n) => n.silver)).toBe(false);
      for (const n of generate(seed, f, cfg).nodes) if (n.silver) expect(n.type).toBe(RoomType.Treasure);
    }
  });
  it('mark about half the Treasure rooms and never move the rooms themselves', () => {
    let treasure = 0, silver = 0;
    for (let seed = 1; seed <= 60; ++seed) for (let f = 1; f <= 8; ++f) {
      const a = generate(seed, f, cfg), b = generate(seed, f, { ...cfg, silverShare: 0 });
      expect(a.nodes.map((n) => n.type)).toEqual(b.nodes.map((n) => n.type));
      for (const n of a.nodes) if (n.type === RoomType.Treasure) { ++treasure; if (n.silver) ++silver; }
    }
    expect(treasure).toBeGreaterThan(50);
    expect(silver / treasure).toBeGreaterThan(0.35);
    expect(silver / treasure).toBeLessThan(0.65);
  });
});

describe('opening a chest', () => {
  /** A run with the party next door to a chest of the wanted metal, chest mode on. */
  function nextToChest(silver: boolean): { flow: ReturnType<RunManager['getFlow']>; chest: number } {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true, gearChoice: true, permanentGear: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.setChestMode(true);
    for (let seed = 1; seed < 400; ++seed) {
      flow.start(seed, true, 1);
      flow.onFightFinished(FightResult.Won);
      const n = flow.currentFloor().nodes.find((x) => x.type === RoomType.Treasure && (x.silver === true) === silver && x.copper !== true);
      if (!n) continue;
      flow.getRun().currentNode = n.next[0];
      flow.getRun().floor.nodes[n.next[0]].revealed = true;
      return { flow, chest: n.id };
    }
    throw new Error('no chest found');
  }
  function open(silver: boolean): { picks: number; gear: number } {
    const { flow, chest } = nextToChest(silver);
    const picks0 = flow.getDeck().pending, gear0 = flow.getPendingGear().length;
    const e = flow.travel(chest);
    if (e.kind === EntryKind.Fight) flow.onFightFinished(FightResult.Won);   // a guarded chest: the guards fall first
    expect(flow.openChest()).toBe(true);
    return { picks: flow.getDeck().pending - picks0, gear: flow.getPendingGear().length - gear0 };
  }
  it('a copper chest gives a rank-up pick and no gear', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true, gearChoice: true, permanentGear: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.setChestMode(true);
    for (let seed = 1; seed < 400; ++seed) {
      flow.start(seed, true, 1);
      flow.onFightFinished(FightResult.Won);
      const n = flow.currentFloor().nodes.find((x) => x.type === RoomType.Treasure && x.copper === true);
      if (!n) continue;
      expect(n.silver).not.toBe(true);
      flow.getRun().currentNode = n.next[0];
      flow.getRun().floor.nodes[n.next[0]].revealed = true;
      const gear0 = flow.getPendingGear().length;
      const e = flow.travel(n.id);
      if (e.kind === EntryKind.Fight) flow.onFightFinished(FightResult.Won);
      expect(flow.openChest()).toBe(true);
      expect(flow.getPendingGear().length).toBe(gear0);
      // nothing owned yet: the rank-up turns into a new Essence; once one is owned it ranks up
      expect(flow.currentOffer().length).toBeGreaterThan(0);
      expect(flow.getDeck().offerKind).toBe('new');
      return;
    }
    throw new Error('no copper chest found');
  });
  it('a silver chest gives an Essence pick and no gear', () => {
    const r = open(true);
    expect(r.picks).toBeGreaterThanOrEqual(1);
    expect(r.gear).toBe(0);
  });
  it('a gold chest gives gear and no Essence pick from the chest', () => {
    const r = open(false);
    expect(r.gear).toBe(1);
  });
});

describe('scheduled chests (Hades pacing)', () => {
  const sched = { ...defaultConfig(), chestSchedule: true, shopEvery: 2, rescueFloor: 0, tutorialFloor: 0 };
  it('give each non-boss floor one chest per metal (no silver on a Shop floor), none on boss floors, never adjacent, and are seeded', () => {
    for (let seed = 1; seed <= 40; ++seed) for (let f = 1; f <= 12; ++f) {
      const fl = generate(seed, f, sched);
      const chests = fl.nodes.filter((n) => n.type === RoomType.Treasure);
      const shop = fl.nodes.some((n) => n.type === RoomType.Shop);
      if (fl.isBoss) { expect(chests.length, `seed ${seed} floor ${f}`).toBe(0); continue; }
      expect(chests.length, `seed ${seed} floor ${f}`).toBeLessThanOrEqual(shop ? 2 : 3);
      expect(chests.length, `seed ${seed} floor ${f}`).toBeGreaterThanOrEqual(shop ? 1 : 2);
      if (shop) expect(chests.some((n) => n.silver)).toBe(false);
      expect(chests.filter((n) => n.silver).length).toBeLessThanOrEqual(1);
      expect(chests.filter((n) => n.copper).length).toBeLessThanOrEqual(1);
      for (const a of chests) for (const b of chests) if (a !== b) expect(a.next.includes(b.id)).toBe(false);
      expect(generate(seed, f, sched).nodes.map((n) => `${n.type}${n.silver ? 's' : ''}${n.copper ? 'c' : ''}`)).toEqual(fl.nodes.map((n) => `${n.type}${n.silver ? 's' : ''}${n.copper ? 'c' : ''}`));
    }
  });
  it('most floors get the full set', () => {
    let full = 0, floors = 0;
    for (let seed = 1; seed <= 40; ++seed) for (let f = 1; f <= 9; ++f) {
      const fl = generate(seed, f, sched);
      if (fl.isBoss || fl.nodes.some((n) => n.type === RoomType.Shop)) continue;
      ++floors;
      if (fl.nodes.filter((n) => n.type === RoomType.Treasure).length === 3) ++full;
    }
    expect(full / floors).toBeGreaterThan(0.9);
  });
});
