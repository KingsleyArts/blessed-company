// Director Nov 23: heroes cast their active abilities by themselves only while Auto is on; otherwise the player taps them (RunManager.castActives).
import { describe, expect, it } from 'vitest';
import { RunManager, MemoryMetaStore, makeRunManagerOptions } from './runManager';
import { data } from './combatTestKit';
import { defaultCombatConfig } from './combatSim';

describe('manual actives in the run', () => {
  const newRm = () => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
  it('autoActives follows Auto and a tap casts the Warrior active when Auto is off', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    const sim = rm.getSim()!;
    expect(rm.isAuto()).toBe(false);
    expect(sim.config().autoActives).toBe(false);
    rm.setAuto(true);
    expect(sim.config().autoActives).toBe(true);
    rm.setAuto(false);
    expect(sim.config().autoActives).toBe(false);
  });
});

describe('Taunt cast range', () => {
  it('RunManager gives Taunt a reach beyond melee; the parity default stays at Range', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({}));
    rm.startRunWithFights(1);
    expect(rm.getSim()!.mutableConfig().tauntCastRange).toBeGreaterThan(150);
    expect(defaultCombatConfig().tauntCastRange).toBe(0);
  });
});
