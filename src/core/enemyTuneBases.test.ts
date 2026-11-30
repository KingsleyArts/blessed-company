// Director Nov 24: the testing menu times every enemy; its shipped numbers come from RunManager.tuneBases.
import { describe, expect, it } from 'vitest';
import { RunManager, MemoryMetaStore, makeRunManagerOptions } from './runManager';
import { data } from './combatTestKit';

describe('enemy timing bases', () => {
  const b = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({})).tuneBases();
  it('gives every enemy its swing time', () => {
    expect(b.enemies.Grunt.swing).toBeCloseTo(1.0, 5);
    expect(b.enemies.Brute.swing).toBeCloseTo(1 / 0.6, 5);
    expect(b.enemies.Champion.swing).toBeCloseTo(2.0, 5);
  });
  it('gives the Champion abilities their shown windup (boss stretch), first use and recovery', () => {
    expect(b.abilities.CrushingStrike.cooldown).toBe(14);
    expect(b.abilities.CrushingStrike.cast).toBeCloseTo(1.8, 5);
    expect(b.abilities.CrushingStrike.opener).toBe(5);
    expect(b.abilities.CrushingStrike.recovery).toBe(1.0);
    expect(b.abilities.SweepingCleave.recovery).toBe(0.8);
    expect(b.abilities.CrushingBlow.cast).toBeCloseTo(1.8, 5);
    expect(b.abilities.BruteTaunt.cooldown).toBe(12);
  });
});

describe('enemy ability opener', () => {
  it('abilityOpener sets the first use of a swing ability', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({}));
    rm.startRunWithFights(1);
    const sim = rm.getSim()!;
    const cfg = sim.mutableConfig();
    const timerAt = (opener: number | undefined): number => {
      if (opener !== undefined) cfg.abilityOpener.set('CrushingBlow', opener);
      const brute = sim.getUnit(sim.addEnemy('Brute', 1))!;
      return brute.extraAbilities.find((x) => x.id === 'CrushingBlow')!.timer;
    };
    const base = timerAt(undefined);
    expect(timerAt(9)).toBeCloseTo(base - 4 - 2, 5)   // 4 s later opener; the second Brute adds the 2 s same-kind stagger;
  });
});
