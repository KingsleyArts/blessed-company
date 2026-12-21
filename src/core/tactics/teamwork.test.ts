// Behavior step 8: Focus an ally's target, Save for clusters, Emergency healing (director Dec 21).
import { describe, expect, it } from 'vitest';
import { FightState } from '../combatSim';
import { data } from '../combatTestKit';
import { defaultLabConfig } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { kTactics } from './data';
import { kRules, type TacticContext, type TacticUnit } from './rules';

const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster'];

function start(encounter: string, tactics: Record<string, string[]>, seed: number) {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const base = defaultLabConfig();
  rm.startLab({ ...base, seed, encounter, features: { ...base.features, heroTactics: true, slots: true }, tactics });
  return rm;
}
const all = (id: string): Record<string, string[]> => Object.fromEntries(kClasses.map((k) => [k, [id]]));

describe('behavior step 8 data', () => {
  it('has the three behaviors, each on its own channel', () => {
    expect(kTactics.get('focus_ally')?.channels).toEqual(['target']);
    expect(kTactics.get('save_clusters')?.channels).toEqual(['ability']);
    expect(kTactics.get('emergency_heal')?.channels).toEqual(['healing']);
    for (const id of ['focus_ally', 'save_clusters', 'emergency_heal']) expect(kTactics.get(id)?.side).toBe('hero');
  });
});

describe('Focus an ally\'s target', () => {
  it('has heroes follow the nearest ally\'s target, and the preparation lines agree with the fight', () => {
    let followed = 0, shown = 0;
    for (let seed = 1; seed <= 20; ++seed) {
      const rm = start('swarm', all('focus_ally'), seed);
      const sim = rm.getSim()!;
      const lines = sim.heroIntents();
      expect(sim.heroIntents()).toEqual(lines);   // the preview changes nothing
      rm.confirmPlacement();
      sim.step();
      const targets = sim.getUnits().filter((u) => !u.enemy && !u.summon && u.alive).map((u) => [u.id, u.target] as const);
      for (const l of lines) { ++shown; if (targets.find(([id]) => id === l.hero)?.[1] === l.target) ++followed; }
    }
    expect(followed).toBe(shown);   // the lines match the first real targets
  });

  it('puts every hero on one enemy at the start of a fight, where the default spreads them', () => {
    const spread = (id: string | undefined): number => {
      let n = 0;
      for (let seed = 1; seed <= 20; ++seed) {
        const rm = start('swarm', id ? all(id) : {}, seed);
        const sim = rm.getSim()!;
        rm.confirmPlacement();
        sim.step();
        n += new Set(sim.getUnits().filter((u) => !u.enemy && !u.summon && u.alive && u.target >= 0).map((u) => u.target)).size;
      }
      return n;
    };
    expect(spread('focus_ally')).toBeLessThan(spread(undefined));
  });
});

describe('Save for clusters', () => {
  /** Ability casts by the party and the time of the first one, over a fight. */
  function casts(encounter: string, tactics: Record<string, string[]>, seed: number) {
    const rm = start(encounter, tactics, seed);
    const sim = rm.getSim()!;
    let n = 0, first = -1, ticks = 0;
    sim.getBus().subscribe('AbilityCast', (e) => {
      const u = sim.getUnit(e.caster);
      if (u && !u.enemy && !u.summon) { ++n; if (first < 0) first = ticks; }
    });
    rm.confirmPlacement();
    for (; ticks < 12000 && sim.getState() === FightState.Running; ++ticks) sim.step();
    return { n, first, state: sim.getState() };
  }

  it('holds abilities back but never for good: every fight still casts', () => {
    for (let seed = 1; seed <= 10; ++seed) {
      for (const encounter of ['melee', 'swarm', 'ranged', 'shaman']) {
        const held = casts(encounter, all('save_clusters'), seed);
        const free = casts(encounter, {}, seed);
        expect(free.n).toBeGreaterThan(0);
        expect(held.n, `${encounter} seed ${seed}`).toBeGreaterThan(0);
        if (held.first >= 0 && free.first >= 0) expect(held.first).toBeGreaterThanOrEqual(free.first - 1e-9);   // never earlier than without it
      }
    }
  });

  it('casts sooner into a swarm than it waits against a small pack, on average', () => {
    const mean = (encounter: string): number => {
      let sum = 0, n = 0;
      for (let seed = 1; seed <= 12; ++seed) { const c = casts(encounter, all('save_clusters'), seed); if (c.first >= 0) { sum += c.first; ++n; } }
      return sum / Math.max(1, n);
    };
    const free = (encounter: string): number => {
      let sum = 0, n = 0;
      for (let seed = 1; seed <= 12; ++seed) { const c = casts(encounter, {}, seed); if (c.first >= 0) { sum += c.first; ++n; } }
      return sum / Math.max(1, n);
    };
    // The delay it adds is larger where enemies are few and spread than in a swarm.
    expect(mean('melee') - free('melee')).toBeGreaterThanOrEqual(mean('swarm') - free('swarm') - 1e-9);
  });
});

describe('Emergency healing', () => {
  it('has the healer go to the most hurt ally below the line first', () => {
    const rm = start('melee', { BasicHealer: ['emergency_heal'] }, 3);
    const sim = rm.getSim()!;
    rm.confirmPlacement();
    const heroes = sim.getUnits().filter((u) => !u.enemy && !u.summon && u.alive);
    const healer = heroes.find((u) => u.healer)!;
    const hurt = heroes.filter((u) => u !== healer);
    sim.mutableUnit(hurt[0].id)!.hp = sim.maxHp(sim.getUnit(hurt[0].id)!) * 0.3;   // below 35%
    sim.mutableUnit(hurt[1].id)!.hp = sim.maxHp(sim.getUnit(hurt[1].id)!) * 0.1;   // lower still
    const heals: number[] = [];
    sim.getBus().subscribe('HealApplied', (e) => { if (e.source === healer.id && e.kind === 'basic') heals.push(e.target); });
    for (let tick = 0; tick < 120 && heals.length === 0; ++tick) sim.step();
    expect(heals[0]).toBe(hurt[1].id);
  });
});

describe('step 8 rules and review fixes', () => {
  const u = (id: number, x: number, extra: Partial<TacticUnit> = {}): TacticUnit => ({ id, enemy: false, hp: 100, x, y: 0, healer: false, archer: false, target: -1, ...extra });
  const ctx = (self: TacticUnit, foes: TacticUnit[], allies: TacticUnit[]): TacticContext => ({
    self, foes, allies, maxHp: () => 100, distance: (a) => Math.abs(a.x - self.x), ranged: () => false, alone: () => false, hexes: (a, b) => Math.abs(a.x - b.x),
  });

  it('does not count summons or objectives as a pack, nor follow or heal a summon', () => {
    const real = [u(1, 0, { enemy: true }), u(2, 10, { enemy: true })];
    const spirits = [u(3, 20, { enemy: true, summon: true }), u(4, 21, { enemy: true, summon: true }), u(5, 22, { enemy: true, objective: true })];
    expect(kRules.conditions.FoesClustered(ctx(u(9, 0), [...real, ...spirits], []), 3, 2)).toBe(false);   // only two real enemies, far apart
    expect(kRules.conditions.FoesClustered(ctx(u(9, 0), [...real.slice(0, 1), ...spirits], []), 3, 2)).toBe(true);   // one real enemy left: nothing to wait for
    const spirit = u(6, 1, { summon: true, hp: 5, target: 1 });
    const hero = u(7, 5, { hp: 30, target: 2 });
    const self = u(8, 0);
    expect(kRules.selectors.MostHurtBelow(ctx(self, real, [spirit, hero]), 35)).toBe(hero);
    expect(kRules.selectors.AllyTarget(ctx(self, real, [spirit, hero]), 0)).toBe(real[1]);
  });

  it('a hold clock from an earlier fight does not stretch the wait', () => {
    const rm = start('swarm', all('save_clusters'), 5);
    const sim = rm.getSim()!;
    rm.confirmPlacement();
    for (const unit of sim.getUnits()) if (!unit.enemy) unit.holdSince.set('Whatever', 9999);
    for (const unit of sim.getUnits()) sim.resetTransientState(unit);
    expect([...sim.getUnits()].every((unit) => unit.holdSince.size === 0)).toBe(true);
  });
});
