import { describe, expect, it } from 'vitest';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { loadCombatData } from './combatData';
import { gearLevel } from './gearApply';
import { characterById } from './characters';
import { heroLevel } from './heroLevel';
import { kLiveRules } from './liveRules';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { chosenSignature } from './signatureChoice';
import { GearSlot } from './temple';
import { testStartOf } from './testStart';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;

describe("the Dragon's Sanctum test start", () => {
  it('is refused outside the playtest save', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.skipTraining();
    expect(rm.playtestTestStart('DragonsSanctum')).toBe(false);
  });

  it('clears what an earlier playtest party left behind, and survives a reload', () => {
    const store = new MemoryMetaStore(), rm = new RunManager(data, store, liveRunManagerOptions(1.1));
    rm.setPlaytest(true);
    rm.skipTraining();
    rm.getMeta().sockets.set('ftr_01.Weapon', 2 as never);
    rm.getMeta().vows.push('anything');
    expect(rm.playtestTestStart('DragonsSanctum')).toBe(true);
    const again = new RunManager(data, store, liveRunManagerOptions(1.1));
    const m = again.getMeta();
    expect([m.sockets.size, m.vows.length]).toEqual([0, 0]);
    expect(m.bestFloor).toBeGreaterThan(0);
    expect(m.activeParty).toEqual(testStartOf('DragonsSanctum').map((h) => h.id));
    expect(chosenSignature(m, 'rog_01')?.id).toBe('death_sentence');
  });

  it('gives every hero its level, class, signature, gear and behaviors, and starts in the Sanctum', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.setLiveRules(kLiveRules);
    rm.setPlaytest(true);
    expect(rm.playtestTestStart('DragonsSanctum')).toBe(true);
    const m = rm.getMeta(), party = testStartOf('DragonsSanctum');
    expect(party.length).toBe(4);
    for (const h of party) {
      expect(heroLevel(m, h.id), h.id).toBe(h.level);
      expect(chosenSignature(m, h.id)?.id, h.id).toBe(h.signature);
      expect(gearLevel(m, new Map(), characterById(h.id)!.Class, GearSlot.Weapon), h.id).toBe(h.gear);
      expect(rm.heroActive(h.id), h.id).toEqual(h.behaviors);
    }
    expect(rm.startNewRun(1)).not.toBe(false);
    expect(rm.getFlow().site.id).toBe('DragonsSanctum');
    expect(rm.getFlow().getRun().party.length).toBe(4);
  });
});
