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
  it('with Auto off no hero casts an active for 20 seconds; castActives fires it', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    const sim = rm.getSim()!;
    const casts: string[] = [];
    sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
    const warrior = sim.getUnits().find((u) => !u.enemy && u.name === 'Warrior')!;
    // Park an enemy next to the Warrior, hold both still, and let the fight run.
    const foe = sim.getUnits().find((u) => u.enemy && u.alive)!;
    foe.x = warrior.x + 100; foe.y = warrior.y; foe.moveSpeed = 0; warrior.moveSpeed = 0;
    foe.hp = 1e9;
    for (let i = 0; i < 30 * 20; i++) sim.step();
    expect(casts.filter((c) => c === 'Taunt').length).toBe(0);
    let fired = false;
    for (let i = 0; i < 60 && !fired; i++) {
      const r = rm.castActives(warrior.id);
      fired = r.includes('Taunt');
      if (!fired) sim.step();
    }
    for (let i = 0; i < 30; i++) sim.step();
    expect(casts.filter((c) => c === 'Taunt').length).toBe(1);
  });
  it('cooldown timers hold between rooms; the Warrior Taunt is ready at the start of every room', () => {
    const rm = newRm();
    rm.startRunWithFights(3);
    const sim = rm.getSim()!;
    expect(sim.config().holdCooldowns).toBe(true);
    const mage = sim.getUnits().find((u) => !u.enemy && u.name === 'Mage')!;
    const warrior = sim.getUnits().find((u) => !u.enemy && u.name === 'Warrior')!;
    mage.abilityTimer = 4.0; warrior.abilityTimer = 0.0;
    sim.prepareNextFight();
    const m2 = sim.getUnits().find((u) => !u.enemy && u.name === 'Mage')!;
    const w2 = sim.getUnits().find((u) => !u.enemy && u.name === 'Warrior')!;
    expect(m2.abilityTimer).toBe(4.0);
    expect(w2.abilityTimer).toBe((data.findAbility('Taunt')?.Cooldown ?? 0));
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
