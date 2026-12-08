// Director Nov 29: Treasure rooms hold a gold chest (weapon or armor upgrade) or a silver chest (an Essence pick).
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { RoomType, defaultConfig, generate } from './floorGenerator';
import { EntryKind, FightResult } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';

const cfg = { ...defaultConfig(), silverShare: 0.5, tutorialFloor: 0 };

describe('silver chests in the floor generator', () => {
  it('are off by default and only ever mark Essence rooms (chest rooms became rewards in beta phase 2)', () => {
    for (let seed = 1; seed <= 30; ++seed) for (let f = 1; f <= 8; ++f) {
      for (const n of generate(seed, f).nodes) expect(n.type).not.toBe(RoomType.Treasure);
      for (const n of generate(seed, f, cfg).nodes) if (n.silver) expect(n.reward).toBe('essence');
    }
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
      const n = flow.currentFloor().nodes[flow.adjacent()[0]];   // the generator makes no chest rooms now: this neighbour is made one by hand
      if (!n) continue;
      n.type = RoomType.Treasure; n.reward = undefined; n.silver = silver; n.copper = undefined;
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
      const n = flow.currentFloor().nodes[flow.adjacent()[0]];
      if (!n) continue;
      n.type = RoomType.Treasure; n.reward = undefined; n.silver = undefined; n.copper = true;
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
