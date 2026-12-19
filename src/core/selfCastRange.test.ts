// A self-cast that waits for an enemy reaches past melee in the live run.
import { describe, expect, it } from 'vitest';
import { RunManager, MemoryMetaStore, makeRunManagerOptions } from './runManager';
import { data } from './combatTestKit';
import { defaultCombatConfig } from './combatSim';

describe('self-cast range', () => {
  it('RunManager gives a self-cast that waits for an enemy a reach beyond melee; the default stays at Range', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({}));
    rm.startRunWithFights(1);
    expect(rm.getSim()!.mutableConfig().selfCastRange).toBeGreaterThan(150);
    expect(defaultCombatConfig().selfCastRange).toBe(0);
  });
});
