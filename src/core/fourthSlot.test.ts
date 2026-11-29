// Director Nov 28: the fourth party slot is open (kActiveSlots = 4).
import { describe, expect, it } from 'vitest';
import { data, Place } from './combatTestKit';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { activeParty, kActiveSlots } from './roster';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';

describe('the fourth party slot', () => {
  it('the roster allows four heroes and a saved party of four survives cleanup', () => {
    expect(kActiveSlots).toBe(4);
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
    rm.getMeta().activeParty = ['Warrior', 'Priest', 'Mage', 'Barbarian', 'Assassin'];
    expect(activeParty(rm.getMeta())).toEqual(['Warrior', 'Priest', 'Mage', 'Barbarian']);
  });
  it('a run starts with four heroes and plays on, with cards', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, treasureChest: true, cards: true }));
    rm.getMeta().activeParty = ['Warrior', 'Priest', 'Mage', 'Assassin'];
    rm.startRunWithFights(4);
    const heroes = rm.getSim()!.getUnits().filter((u) => !u.enemy && !u.summon);
    expect(heroes.map((u) => u.name)).toEqual(['Warrior', 'Priest', 'Mage', 'Assassin']);
    rm.setCombatSpeed(8);
    for (let t = 0; t < 120 && rm.getFlow().active(); t += 1 / 30) rm.tick(1 / 30);
    expect(rm.getFlow().getRun().party.length).toBe(4);
  });
});

describe('first floors and Execute reach (director Nov 28)', () => {
  it('card mode has no tutorial floor', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true }));
    rm.startRunWithFights(1);
    expect(rm.getFlow().getRun().floor.isTutorial).toBe(false);
  });
  it('Execute reaches past melee range only with the reach multiplier', () => {
    const strike = (mult: number): boolean => {
      const cfg = defaultCombatConfig();
      if (mult !== 1) cfg.abilityReachMult = new Map([['Execute', mult]]);
      const s = new CombatSim(data, 1, cfg);
      const a = s.addPartyUnit('Assassin');
      const g = s.addEnemy('Grunt', 1);
      Place(s, a, 0, 0);
      Place(s, g, 190, 0);
      s.startFight();
      return s.forceCastAbility(a);
    };
    expect(strike(1)).toBe(false);
    expect(strike(1.4)).toBe(true);
  });
});
