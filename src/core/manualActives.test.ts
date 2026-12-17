// Director Dec 8: heroes cast their active abilities by themselves in the run (no Auto switch); a tap still casts one (RunManager.castActives).
import { describe, expect, it } from 'vitest';
import { RunManager, MemoryMetaStore, makeRunManagerOptions } from './runManager';
import { data } from './combatTestKit';
import { defaultCombatConfig } from './combatSim';

describe('manual actives in the run', () => {
  const newRm = () => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
  it('abilities are automatic from the start of a run, with no Auto switch', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    expect(rm.getSim()!.config().autoActives).toBe(true);
  });
});

describe('self-cast range', () => {
  it('RunManager gives a self-cast that waits for an enemy a reach beyond melee; the default stays at Range', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({}));
    rm.startRunWithFights(1);
    expect(rm.getSim()!.mutableConfig().selfCastRange).toBeGreaterThan(150);
    expect(defaultCombatConfig().selfCastRange).toBe(0);
  });
});
