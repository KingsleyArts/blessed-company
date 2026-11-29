// Director Nov 29: the Assassin's Execute is a timed sequence. Base: one slash, damage at 0.40 s. Blade Dance: three slashes (0.35 / 0.60 / 0.85 s) over A,B,C / A,B,A / A,A,A.
import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { DamageTag, type ExecuteFx } from './eventBus';
import { Dummy, StepSeconds, data } from './combatTestKit';
import { distributeStrikes } from './executeSeq';

function setup(foes: number, cards: string[] = []): { sim: CombatSim; a: number; foes: number[]; fx: ExecuteFx[]; hits: { t: number; target: number }[]; cast: () => number } {
  const cfg = defaultCombatConfig();
  cfg.executeSequence = true;
  const sim = new CombatSim(data, 7, cfg);
  const a = sim.addPartyUnit('Assassin');
  const u = sim.mutableUnit(a)!;
  u.x = 0; u.y = 0; u.moveSpeed = 0;
  const ids: number[] = [];
  for (let i = 0; i < foes; ++i) { const d = Dummy(sim, 'Grunt', 40 + 12 * i, 20 * i - 20, 100000 + i * 1000); ids.push(d); }   // A (index 0) is the weakest
  sim.setCards(a, cards);
  sim.startFight();
  const fx: ExecuteFx[] = [];
  const hits: { t: number; target: number }[] = [];
  sim.getBus().subscribe('ExecuteFx', (ev) => fx.push({ ...ev }));
  sim.getBus().subscribe('DamageDealt', (ev) => { if (ev.source === a && (ev.tags & DamageTag.Ability) !== 0) hits.push({ t: sim.getTime(), target: ev.target }); });
  return { sim, a, foes: ids, fx, hits, cast: () => { u.abilityTimer = 0; sim.forceCastAbility(a, 'Execute'); return sim.getTime(); } };
}

describe('strike distribution', () => {
  it('goes A,B,C with three or more, A,B,A with two, A,A,A with one', () => {
    expect(distributeStrikes([1, 2, 3], 3)).toEqual([1, 2, 3]);
    expect(distributeStrikes([1, 2], 3)).toEqual([1, 2, 1]);
    expect(distributeStrikes([1], 3)).toEqual([1, 1, 1]);
  });
});

describe('base Execute', () => {
  it('hits only one enemy, once, at 0.40 s, and announces start / slash / impact / end', () => {
    const s = setup(3);
    const t0 = s.cast();
    expect(s.hits.length).toBe(0);   // nothing lands on the cast itself
    StepSeconds(s.sim, 1.0);
    expect(s.hits.length).toBe(1);
    expect(s.hits[0].t - t0).toBeGreaterThan(0.36);
    expect(s.hits[0].t - t0).toBeLessThan(0.46);
    expect(s.fx.map((e) => e.phase)).toEqual(['start', 'slash', 'impact', 'end']);
    expect(s.fx[0].combo).toBe(false);
    expect(s.fx[0].plan.length).toBe(1);
  });
  it('a second cast during the sequence waits for it to end (no overlap)', () => {
    const s = setup(1);
    s.cast();
    StepSeconds(s.sim, 0.2);
    s.cast();
    StepSeconds(s.sim, 2.5);
    expect(s.fx.filter((e) => e.phase === 'start').length).toBe(2);
    expect(s.hits.length).toBe(2);
    expect(s.hits[1].t - s.hits[0].t).toBeGreaterThan(0.7);
  });
});

describe('Blade Dance (the upgraded Execute)', () => {
  for (const [foes, want] of [[3, [0, 1, 2]], [2, [0, 1, 0]], [1, [0, 0, 0]], [5, [0, 1, 2]]] as [number, number[]][]) {
    it(`${foes} enemies: strikes at 0.35 / 0.60 / 0.85 s on ${want.join(',')}`, () => {
      const s = setup(foes, ['blade_dance']);
      const t0 = s.cast();
      StepSeconds(s.sim, 1.4);
      expect(s.hits.map((h) => h.target)).toEqual(want.map((i) => s.foes[i]));
      s.hits.forEach((h, i) => expect(Math.abs(h.t - t0 - [0.35, 0.6, 0.85][i])).toBeLessThan(0.05));
      expect(s.fx[0].combo).toBe(true);
      expect(new Set(s.fx[0].plan).size).toBe(Math.min(3, foes));
      expect(s.fx.at(-1)?.phase).toBe('end');
    });
  }
});

describe('targets dying mid-sequence', () => {
  it('a marked enemy that dies before its strike hands it to a marked survivor, keeping the slash', () => {
    const s = setup(3, ['blade_dance']);
    s.cast();
    StepSeconds(s.sim, 0.3);
    const b = s.sim.mutableUnit(s.foes[1])!; b.hp = 0; b.alive = false;   // B dies before strike 2 (starts at 0.40)
    StepSeconds(s.sim, 1.1);
    expect(s.hits.length).toBe(3);
    expect(s.hits.some((h) => h.target === s.foes[1])).toBe(false);
    const slash2 = s.fx.find((e) => e.phase === 'slash' && e.index === 1)!;
    expect(slash2.target).not.toBe(s.foes[1]);
    expect(s.foes).toContain(slash2.target);
  });
  it('with every enemy gone the rest is cancelled: no more damage, and the end says cancelled', () => {
    const s = setup(2, ['blade_dance']);
    s.cast();
    StepSeconds(s.sim, 0.5);   // strike 1 landed
    const n = s.hits.length;
    for (const id of s.foes) { const u = s.sim.mutableUnit(id)!; u.hp = 0; u.alive = false; }
    StepSeconds(s.sim, 1.0);
    expect(s.hits.length).toBe(n);
    const end = s.fx.filter((e) => e.phase === 'end');
    expect(end.length).toBe(1);
    expect(end[0].cancelled).toBe(true);
  });
});
