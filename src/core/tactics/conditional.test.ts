// Conditional target behaviors (director Dec 22): they apply only sometimes, so the behaviors under them in the column are reached.
import { describe, expect, it } from 'vitest';
import { eligibleList } from '../behaviorPool';
import { CastKind, FightState } from '../combatSim';
import { data } from '../combatTestKit';
import { defaultLabConfig, kLabEncounters } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { rankOfLevel } from '../rank';
import { kTactics } from './data';
import { pickByTactics } from './resolve';
import { kRules, type TacticContext, type TacticUnit } from './rules';

const u = (id: number, x: number, hpShare = 1, extra: Partial<TacticUnit> = {}): TacticUnit => ({ id, enemy: false, hp: 100 * hpShare, x, y: 0, healer: false, archer: false, target: -1, ...extra });
const ctx = (foes: TacticUnit[], allies: TacticUnit[] = []): TacticContext => {
  const self = u(99, 0);
  return { self, foes, allies, maxHp: () => 100, distance: (a) => Math.abs(a.x - self.x), ranged: (a) => a.archer, alone: (a, h) => !foes.some((o) => o !== a && Math.abs(o.x - a.x) <= h), hexes: (a, b) => Math.abs(a.x - b.x) };
};
const pick = (ids: string[], c: TacticContext) => pickByTactics(ids.map((i) => kTactics.get(i)!), 'target', c, kRules)?.tactic;

describe('conditional behaviors', () => {
  it('exist, on the hero side and only for the classes that use them', () => {
    for (const id of ['finish_weak', 'straggler', 'break_pack', 'guard_back_line']) { expect(kTactics.get(id)?.side).toBe('hero'); expect(kTactics.get(id)?.channels).toEqual(['target']); }
    const F = rankOfLevel(1);
    expect(eligibleList('BasicHealer', F)).toEqual(['stay_near', 'emergency_heal']);
    expect(eligibleList('BasicRogue', F)).toEqual(expect.arrayContaining(['finish_weak', 'straggler', 'guard_back_line']));
    expect(eligibleList('BasicFighter', F)).toContain('guard_back_line');
    expect(eligibleList('BasicCaster', F)).toEqual(expect.arrayContaining(['finish_weak', 'break_pack']));
  });

  it('Finish the weak applies only while an enemy is below the line, then the next behavior is reached', () => {
    const hurt = [u(1, 5, 0.8), u(2, 8, 0.2), u(3, 3, 0.9)];
    expect(pick(['finish_weak', 'finish_wounded'], ctx(hurt))).toBe('finish_weak');
    expect(kRules.selectors.NearestBelow(ctx(hurt), 30, 0)?.id).toBe(2);
    const healthy = [u(1, 5, 0.8), u(2, 8, 0.5)];
    expect(kRules.selectors.NearestBelow(ctx(healthy), 30, 0)).toBeUndefined();
    expect(pick(['finish_weak', 'finish_wounded'], ctx(healthy))).toBe('finish_wounded');
  });

  it('Pick off the straggler applies only while an enemy stands apart', () => {
    expect(kRules.selectors.NearestAlone(ctx([u(1, 2), u(2, 3), u(3, 12)]), 2, 0)?.id).toBe(3);
    expect(kRules.selectors.NearestAlone(ctx([u(1, 2), u(2, 3), u(3, 4)]), 2, 0)).toBeUndefined();
  });

  it('Break up the pack picks the most crowded enemy of a pack of three (the nearest on a tie) and nothing otherwise', () => {
    const pack = [u(1, 4), u(2, 5), u(3, 6), u(4, 20)];
    expect(kRules.selectors.MostCrowded(ctx(pack), 3, 2)?.id).toBe(1);
    expect(kRules.conditions.FoesClustered(ctx(pack), 3, 2)).toBe(true);
    const spread = [u(1, 4), u(2, 9), u(3, 15), u(4, 20)];
    expect(kRules.conditions.FoesClustered(ctx(spread), 3, 2)).toBe(false);
    expect(pick(['break_pack', 'finish_wounded'], ctx(spread))).toBe('finish_wounded');
  });

  it('Guard the back line applies only while someone attacks the healer', () => {
    const healer = u(7, 1, 1, { healer: true });
    const attacker = u(1, 5, 1, { target: 7 });
    expect(kRules.selectors.WardAttacker(ctx([attacker, u(2, 3)], [healer]), 0, 0)?.id).toBe(1);
    expect(kRules.selectors.WardAttacker(ctx([u(2, 3, 1, { target: 99 })], [healer]), 0, 0)).toBeUndefined();
  });
});

describe('conditional behaviors switch targets mid-fight (director Dec 22)', () => {
  it('watch for the moment the condition turns true, and leave only a target that does not already fit', () => {
    const c = ctx([u(1, 5, 0.2), u(2, 8, 0.9), u(3, 12)]);
    expect(kRules.watches.FoeBelow(c, 30)).toEqual([1]);
    expect(kRules.watches.FoeAlone(c, 2)).toEqual([1, 2, 3]);
    expect(kRules.watches.FoeInPack(ctx([u(1, 4), u(2, 5), u(3, 6), u(4, 20)]), 3, 2)).toEqual([1, 2, 3]);
    expect(kRules.better.NearestBelow(c, c.foes[0], c.foes[1], 30, 0.1)).toBe(true);    // the held enemy is healthy: leave it
    expect(kRules.better.NearestBelow(c, c.foes[0], u(9, 3, 0.1), 30, 0.1)).toBe(false);   // it is already weak: stay
    expect(kRules.better.NearestAlone(c, c.foes[2], u(4, 4), 2, 0.1)).toBe(true);
    const pack = ctx([u(1, 4), u(2, 5), u(3, 6), u(4, 20)]);
    expect(kRules.better.MostCrowded(pack, pack.foes[0], pack.foes[3], 3, 0.1, 2)).toBe(true);
    expect(kRules.better.MostCrowded(pack, pack.foes[3], pack.foes[0], 3, 0.1, 2)).toBe(false);
    for (const id of ['finish_weak', 'straggler', 'break_pack', 'guard_back_line']) {
      const k = kTactics.get(id)!;
      expect(k.reassess, id).toBe(true);
      expect(kRules.watches[k.reassessWhen], id).toBeTruthy();
      expect(kRules.better[k.selector], id).toBeTruthy();
    }
  });

  it('switch in real fights, after the commit time, never during a cast, and the same way twice', () => {
    const run = (seed: number, encounter: string) => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      const base = defaultLabConfig();
      rm.startLab({ ...base, seed, encounter, features: { ...base.features, heroTactics: true, reassess: true },
        tactics: { BasicFighter: ['guard_back_line'], BasicCaster: ['finish_weak', 'break_pack'], BasicHealer: ['stay_near'] } });
      const sim = rm.getSim()!, since = new Map<number, number>(), out: string[] = [];
      sim.getBus().subscribe('TargetChanged', (e) => {
        if (e.switched) {
          const k = kTactics.get(e.cause);
          expect(sim.getTime() - (since.get(e.unit) ?? 0), e.cause).toBeGreaterThanOrEqual((k?.commitSeconds ?? 0) - 1e-6);
          expect(sim.getUnit(e.unit)!.castKind, e.cause).toBe(CastKind.None);
          out.push(e.cause);
        }
        since.set(e.unit, sim.getTime());
      });
      rm.confirmPlacement();
      sim.runToEnd(20000);
      expect(sim.getState()).not.toBe(FightState.Running);
      return out;
    };
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; ++seed) {
      const enc = kLabEncounters[seed % kLabEncounters.length].id;
      const a = run(seed, enc);
      expect(run(seed, enc)).toEqual(a);
      for (const c of a) seen.add(c);
    }
    expect([...seen].every((c) => ['guard_back_line', 'finish_weak', 'break_pack'].includes(c))).toBe(true);
    expect(seen.size).toBeGreaterThan(0);
  }, 120_000);
});

describe('advanced class behaviors (Dec 22 drafts)', () => {
  it('Take on the toughest goes for the enemy with the most health; Strike the distracted for one fighting an ally', () => {
    const c = ctx([u(1, 5, 0.5), u(2, 9, 1), u(3, 3, 0.9)]);
    expect(kRules.selectors.MostHealth(c, 0)?.id).toBe(2);
    const ally = u(7, 1);
    const busy = ctx([u(1, 5, 1, { target: 7 }), u(2, 3, 1, { target: 99 }), u(3, 8, 1, { target: 7 })], [ally]);
    expect(kRules.selectors.NearestEngaged(busy, 0)?.id).toBe(1);
    expect(kRules.selectors.NearestEngaged(ctx([u(2, 3, 1, { target: 99 })], [ally]), 0)).toBeUndefined();
    expect(kRules.selectors.NearestEngaged(ctx([u(4, 3, 1, { target: 8 })], [u(8, 1, 1, { summon: true })]), 0)).toBeUndefined();   // a spirit being attacked is not an ally to avenge
    expect(kTactics.get('duel_toughest')?.classes).toEqual(['Duelist', 'Barbarian', 'Mage']);
    expect(kTactics.get('strike_distracted')?.classes).toEqual(['Assassin']);
    expect(kTactics.get('duel_toughest')?.minRank).toBe('B');
  });
});

describe('advanced class behaviors for the other paths (Dec 22 drafts)', () => {
  it('Shoot the farthest and the mend behaviors pick the right unit', () => {
    const c = ctx([u(1, 3), u(2, 9), u(3, 6)]);
    expect(kRules.selectors.Farthest(c, 0)?.id).toBe(2);
    const front = u(11, 1, 0.3), back = u(12, 2, 0.2, { archer: true });
    const heal = ctx([], [front, back]);
    expect(kRules.selectors.MostHurtFront(heal, 80)?.id).toBe(11);
    expect(kRules.selectors.MostHurtBack(heal, 70)?.id).toBe(12);
    expect(kRules.selectors.MostHurtBack(ctx([], [u(13, 2, 0.9, { archer: true })]), 70)).toBeUndefined();
  });
  it('each is open to its advanced class and no other', () => {
    const only = (id: string): string => kTactics.get(id)!.classes.join('|');
    expect(only('cleave_crowd')).toBe('Warrior');
    expect(only('shoot_farthest')).toBe('Sharpshooter|Ranger');
    expect(only('mend_front')).toBe('Priest');
    expect(only('mend_back')).toBe('Priest|Summoner');
    expect(only('mend_weakest')).toBe('Summoner');
    expect(kTactics.get('duel_toughest')!.classes).toEqual(['Duelist', 'Barbarian', 'Mage']);
    expect(kTactics.get('finish_weak')!.classes).toContain('Barbarian');
    for (const id of ['cleave_crowd', 'shoot_farthest', 'mend_front', 'mend_back', 'mend_weakest']) expect(kTactics.get(id)!.minRank).toBe('B');
  });
});
