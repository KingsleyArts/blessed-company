import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig, kLabEntries, labEntryDoor, labFloor, nextLabSeed, nextLabTest, normalizeLab } from './labConfig';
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

describe('laboratory random encounter', () => {
  const rolls = () => { let r = 0.4321; return () => (r = (r * 9301 + 0.49297) % 1); };

  it('keeps the encounter on New seed unless switched on', () => {
    const c = { ...defaultLabConfig(), floor: 4 };
    const next = nextLabTest(c, rolls());
    expect([next.encounter, next.floor]).toEqual([c.encounter, 4]);
    expect(next.seed).not.toBe(c.seed);
    expect(normalizeLab({ ...c, randomEncounter: 'yes' }).randomEncounter).toBe(false);
  });

  it('picks a different encounter and formation on every New seed', () => {
    const random = rolls();
    let c = normalizeLab({ ...defaultLabConfig(), randomEncounter: true });
    const seen = new Set<string>();
    for (let i = 0; i < 80; ++i) {
      const next = nextLabTest(c, random);
      expect(next.encounter).not.toBe(c.encounter);
      expect(next.floor).toBe(0);
      expect(rollSpawnPattern(labFloor(next), BigInt(next.seed), false)).not.toBe(rollSpawnPattern(labFloor(c), BigInt(c.seed), false));
      seen.add(next.encounter);
      c = next;
    }
    expect(seen.size).toBeGreaterThan(5);
  });
});
