import { describe, expect, it } from 'vitest';
import { characterClass } from './characters';
import { data } from './combatTestKit';
import { hexDistance } from './hexGrid';
import { LiveSoakSession, makeLiveSoakParams, type LiveSoakRecord } from './liveSoak';

const floors = (rs: LiveSoakRecord[]): string => rs.map((r) => `F${r.results.floorReached}`).join(' ');

describe('live soak (the game\'s own RunManager and options, director Dec 14)', () => {
  it('plays whole runs to the end, the same for the same seeds, and uses the live systems', () => {
    const a = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 8 })).runAll();
    const b = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 8 })).runAll();
    expect(floors(a)).toBe(floors(b));
    expect(a.every((r) => !r.stuck && !!r.results.outcome)).toBe(true);
    expect(a.reduce((n, r) => n + r.essencesTaken, 0)).toBeGreaterThan(0);
    expect(a.reduce((n, r) => n + r.buffsUsed, 0)).toBeGreaterThan(0);
    expect(a.reduce((n, r) => n + r.shopBuys, 0)).toBeGreaterThan(0);
    expect(a[a.length - 1].owned).toBeGreaterThan(5);   // recruitment between runs
    expect(floors(a)).toBe('F3 F2 F2 F2 F3 F3 F5 F9');   // pin: re-record when balance or the bot changes on purpose
  });

  it('places the Fighter nearer the enemies than the Healer, from the first fight', () => {
    const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1 }));
    const rm = s.rm;
    rm.setParty(rm.autoParty());
    rm.startNewRun(5);
    expect(rm.isPlacing()).toBe(true);   // the run's first fight
    (s as unknown as { place(): void }).place();
    const enemies = rm.placementEnemies();
    const near = (cls: string): number => {
      const h = rm.placementHeroes().find((x) => characterClass(x.name) === cls)!.hex;
      return Math.min(...enemies.map((e) => hexDistance(h, e)));
    };
    expect(near('BasicFighter')).toBeLessThan(near('BasicHealer'));
  });
});
