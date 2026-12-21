import { describe, expect, it } from 'vitest';
import { CastKind, FightState } from '../combatSim';
import { Hardy, data } from '../combatTestKit';
import { defaultLabConfig, kLabEncounters } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { kTactics } from './data';

// Leaving a living target mid-fight: only for a clearly better one, never inside the commit time or during a cast.
const kSeeds = 200;
const kHeroes = ['guard_ally', 'finish_wounded'];
const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster'];

function fight(seed: number, encounter: string, reassess: boolean) {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const base = defaultLabConfig();
  rm.startLab({ ...base, seed, encounter,
    features: { ...base.features, heroTactics: true, enemyTactics: true, reassess },
    tactics: Object.fromEntries([...kClasses.map((k, i) => [k, [kHeroes[(seed + i) % 2]]]), ['Grunt', ['hunter']], ['Archer', ['executioner']]]) });
  const sim = rm.getSim()!;
  const since = new Map<number, number>();
  const switches: { unit: number; cause: string; held: number; casting: boolean; fromShare: number; toShare: number }[] = [];
  const share = (id: number): number => { const u = sim.getUnit(id)!; return u.hp / sim.maxHp(u); };
  sim.getBus().subscribe('TargetChanged', (e) => {
    if (e.switched) switches.push({ unit: e.unit, cause: e.cause, held: sim.getTime() - since.get(e.unit)!, casting: sim.getUnit(e.unit)!.castKind !== CastKind.None,
      fromShare: share(e.from), toShare: share(e.to) });
    since.set(e.unit, sim.getTime());
  });
  rm.confirmPlacement();
  sim.runToEnd(20000);
  return { switches, seconds: sim.getTime(), state: sim.getState() };
}

describe('reassessment', () => {
  it('holds the switch rules over many seeds, for every behavior that reassesses', () => {
    const seen = new Set<string>();
    let cap = 0;
    for (let seed = 1; seed <= kSeeds; ++seed) {
      const encounter = kLabEncounters[seed % kLabEncounters.length].id;
      const r = fight(seed, encounter, true);
      const per = new Map<number, number>();
      for (const s of r.switches) {
        const t = kTactics.get(s.cause)!, at = `${encounter}, seed ${seed}, ${s.cause}`;
        seen.add(s.cause);
        per.set(s.unit, (per.get(s.unit) ?? 0) + 1);
        expect(t.reassess, at).toBe(true);
        expect(s.held, at).toBeGreaterThanOrEqual(t.commitSeconds - 1e-6);
        expect(s.casting, at).toBe(false);
        if (t.selector === 'LowestHealth') expect(s.fromShare - s.toShare, at).toBeGreaterThanOrEqual(t.switchMargin - 1e-6);
      }
      cap = Math.max(cap, ...per.values());
      expect(r.state, `${encounter}, seed ${seed}`).not.toBe(FightState.Running);
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['finish_wounded', 'guard_ally']));
    expect(cap).toBeLessThanOrEqual(6);
  }, 120_000);

  it('never leaves a living target when the switch is off, and repeats itself when on', () => {
    for (let seed = 1; seed <= 10; ++seed) {
      expect(fight(seed, 'reinforced', false).switches).toEqual([]);
      expect(fight(seed, 'reinforced', true)).toEqual(fight(seed, 'reinforced', true));
    }
  }, 120_000);

  /** A fight a few seconds in, with `who` carrying `tactic`. */
  function midFight(who: string, tactic: string, side: 'heroTactics' | 'enemyTactics') {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const base = defaultLabConfig();
    rm.startLab({ ...base, encounter: 'ranged', features: { ...base.features, [side]: true, reassess: true }, tactics: { [who]: [tactic] } });
    const sim = rm.getSim()!;
    rm.confirmPlacement();
    for (const u of sim.getUnits()) if (u.enemy) Hardy(sim, u.id);   // a fight that is still going a few seconds in, whatever the shipped health
    for (let i = 0; i < Math.round(3 / sim.config().dt); ++i) sim.step();
    const self = sim.getUnits().find((u) => sim.equippedTactics(u.id).length > 0)!;
    // A switch waits for the cast in hand, so the hurt unit is kept hurt (and alive) until then.
    const expectSwitch = (to: (target: number) => boolean, hurt: number, share: number): void => {
      const low = sim.getUnit(hurt)!;
      for (let i = 0; i < Math.round(10 / sim.config().dt) && !to(self.target); ++i) { low.hp = share * sim.maxHp(low); sim.step(); }
      expect(to(self.target), `${tactic} is on ${self.target}`).toBe(true);
    };
    const others = (enemy: boolean) => sim.getUnits().filter((u) => u.enemy === enemy && u.alive && u.id !== self.id && u.id !== self.target);
    return { sim, self, others, expectSwitch };
  }

  it('Executioner leaves its hero when another drops low', () => {
    const f = midFight('Archer', 'executioner', 'enemyTactics');
    const low = f.others(false)[0];
    f.expectSwitch((t) => t === low.id, low.id, 0.2);
  });

  it('Finish the wounded leaves its enemy when another drops low', () => {
    const f = midFight('BasicCaster', 'finish_wounded', 'heroTactics');
    const low = f.others(true)[0];
    f.expectSwitch((t) => t === low.id, low.id, 0.2);
  });

  it('Rescue turns on whoever is attacking a hurt ally', () => {
    const f = midFight('BasicCaster', 'guard_ally', 'heroTactics');
    const attacker = f.others(true).find((e) => e.target !== f.self.id && f.sim.getUnit(e.target)?.target !== undefined)!;
    const hurt = attacker.target;
    f.expectSwitch((t) => f.sim.getUnit(t)?.target === hurt, hurt, 0.3);
  });

  it('a lower behavior does not take a unit off a target a higher one holds', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const base = defaultLabConfig();
    rm.startLab({ ...base, encounter: 'ranged', features: { ...base.features, heroTactics: true, reassess: true }, tactics: { BasicCaster: ['focus_ranged', 'finish_wounded'] } });
    const sim = rm.getSim()!;
    rm.confirmPlacement();
    for (const u of sim.getUnits()) if (u.enemy) Hardy(sim, u.id, 4);   // the held Archer outlives the wait, whatever the shipped health
    for (let i = 0; i < Math.round(3 / sim.config().dt); ++i) sim.step();
    const self = sim.getUnits().find((u) => sim.equippedTactics(u.id).length > 0)!;
    const held = self.target, low = sim.getUnits().find((u) => u.enemy && u.name === 'Grunt')!;
    expect(sim.getUnit(held)!.archer).toBe(true);
    for (let i = 0; i < Math.round(8 / sim.config().dt) && sim.getUnit(held)!.alive; ++i) {
      low.hp = 0.2 * sim.maxHp(low);
      sim.step();
      if (sim.getUnit(held)!.alive) expect(self.target).toBe(held);
    }
  });

  it('a target taken up by other means starts the commit time over', () => {
    const f = midFight('BasicCaster', 'finish_wounded', 'heroTactics');
    const [low, moved] = f.others(true);
    f.self.target = moved.id;   // as a leap does: no event
    const from = f.sim.getTime();
    f.expectSwitch((t) => t === low.id, low.id, 0.2);
    expect(f.sim.getTime() - from).toBeGreaterThanOrEqual(2);
  });

  it('Bodyguard goes for whoever attacks an ally, however healthy', () => {
    const f = midFight('BasicCaster', 'bodyguard', 'heroTactics');
    const guarding = (): boolean => {
      const ward = f.sim.getUnit(f.sim.getUnit(f.self.target)?.target ?? -1);
      return !!ward && !ward.enemy && ward.id !== f.self.id;
    };
    for (let i = 0; i < Math.round(10 / f.sim.config().dt) && !guarding(); ++i) f.sim.step();
    expect(guarding()).toBe(true);
  });
});
