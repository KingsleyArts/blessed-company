import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig, kLabEntries, labEntryDoor, labFloor, nextLabSeed, normalizeLab } from './labConfig';
import { rollSpawnPattern } from './placement';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';

describe('laboratory entry side and new seed', () => {
  it('puts the adventurers on the chosen side of the room', () => {
    const where = (entry: (typeof kLabEntries)[number]) => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      rm.startLab({ ...defaultLabConfig(), entry });
      const heroes = rm.getSim()!.getUnits().filter((u) => !u.enemy);
      const mean = (f: (u: { x: number; y: number }) => number) => heroes.reduce((s, u) => s + f(u), 0) / heroes.length;
      return { x: mean((u) => u.x), y: mean((u) => u.y), door: rm.getPartyEntry() };
    };
    const n = where('north'), s = where('south'), e = where('east'), w = where('west');
    expect([n.door, e.door, s.door, w.door]).toEqual([0, 1, 2, -1]);
    expect(n.y).toBeLessThan(s.y);
    expect(w.x).toBeLessThan(e.x);
  });

  it('keeps a random side for the same seed and reaches all four', () => {
    const c = { ...defaultLabConfig(), entry: 'random' as const };
    const doors = Array.from({ length: 60 }, (_, i) => labEntryDoor({ ...c, seed: i + 1 }));
    expect(new Set(doors)).toEqual(new Set([-1, 0, 1, 2]));
    expect(labEntryDoor(c)).toBe(labEntryDoor({ ...c }));
    expect(normalizeLab({ ...c, entry: 'up' }).entry).toBe('west');
  });

  it('gives a different formation on every new seed, on floors with and without pincers', () => {
    for (const floor of [1, 3, 9]) {
      let c = { ...defaultLabConfig(), floor };
      let r = 0.1234;
      for (let i = 0; i < 40; ++i) {
        const next = { ...c, seed: nextLabSeed(c, () => (r = (r * 9301 + 0.49297) % 1)) };
        expect(rollSpawnPattern(labFloor(next), BigInt(next.seed), false), `floor ${floor}`).not.toBe(rollSpawnPattern(labFloor(c), BigInt(c.seed), false));
        c = next;
      }
    }
  });
});
