import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { FightState } from './combatSim';
import { MemoryMetaStore, RunManager } from './runManager';
import { kWagers, rollWager } from './wagers';

const start = (seed: number, on = true): RunManager => {
  const rm = new RunManager(data, new MemoryMetaStore());
  rm.setPlacementMode(true);
  rm.setWagerMode(on);
  rm.startRunWithFights(seed);
  return rm;
};
/** The first seed whose opening fight offers this wager. */
const offering = (id: string): RunManager => {
  for (let seed = 1; seed < 200; ++seed) { const rm = start(seed); if (rm.wagerOffer()?.wager.id === id) return rm; }
  throw new Error(`no seed offers ${id}`);
};
const health = (rm: RunManager): number[] => rm.getSim()!.getUnits().filter((u) => u.enemy).map((u) => u.hp);
const finish = (rm: RunManager): void => {
  for (let i = 0; i < 4000 && rm.getSim()!.getState() === FightState.Running; ++i) rm.tick(0.1);
  rm.tick(0.1);
};

describe('room wagers (trial, Dec 18)', () => {
  it('reads the four wagers from data, with their numbers in the text', () => {
    expect(kWagers.map((w) => w.id)).toEqual(['hardened', 'reinforced', 'dry_belt', 'clock']);
    expect(kWagers[0].text).toBe('Enemies have 25% more health');
  });

  it('offers Dry Belt only with a potion, and the same wager for the same seed', () => {
    for (let s = 1n; s < 100n; ++s) expect(rollWager(s, false)!.id).not.toBe('dry_belt');
    expect(rollWager(5n, true)).toEqual(rollWager(5n, true));
  });

  it('is not offered with the switch off', () => {
    expect(start(7, false).wagerOffer()).toBeUndefined();
  });

  it('Hardened raises enemy health only when taken, and pays on a win', () => {
    const rm = offering('hardened');
    const before = health(rm);
    rm.toggleWager();
    rm.toggleWager();
    expect(rm.wagerOffer()!.taken).toBe(false);
    rm.toggleWager();
    rm.confirmPlacement();
    health(rm).forEach((hp, i) => expect(hp).toBeCloseTo(before[i] * 1.25, 4));
    finish(rm);
    expect(rm.getSim()!.getState()).toBe(FightState.Won);
    expect(rm.lastGearDropText).toContain('Wager won: Hardened, +8 gold');
  });

  it('a refused wager changes nothing', () => {
    const rm = offering('hardened');
    const before = health(rm);
    rm.confirmPlacement();
    expect(health(rm)).toEqual(before);
    finish(rm);
    expect(rm.lastGearDropText).not.toContain('Wager');
  });

  it('Reinforced brings one more Grunt', () => {
    const count = (take: boolean): number => {
      const rm = offering('reinforced');
      if (take) rm.toggleWager();
      rm.confirmPlacement();
      for (let i = 0; i < 60; ++i) rm.tick(0.1);
      return rm.getSim()!.getUnits().filter((u) => u.enemy).length;
    };
    expect(count(true)).toBe(count(false) + 1);
  });
});
