import { describe, expect, it } from 'vitest';
import { FightState } from '../combatSim';
import { data } from '../combatTestKit';
import { hexKey, worldToHex, type Hex } from '../hexGrid';
import { defaultLabConfig, kLabEncounters } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { kTactics } from './data';
import { kPositionRules, type PositionUnit } from './positions';

const kSeeds = 40;
const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster'];
const unit = (q: number, over: Partial<PositionUnit> = {}): PositionUnit => ({ hex: { q, r: 0 }, healer: false, archer: false, melee: true, inReach: false, ...over });
const at = (q: number): Hex => ({ q, r: 0 });

describe('position rules', () => {
  it('Hold the front waits only while melee enemies are coming and none has arrived', () => {
    const hold = (...foes: PositionUnit[]) => kPositionRules.HoldLine(unit(0), [], foes, 6, false)?.(at(1));
    expect(hold(unit(4))).toBe(false);
    expect(hold(unit(4), unit(1, { inReach: true }))).toBeUndefined();
    expect(hold(unit(9))).toBeUndefined();
    expect(hold(unit(4, { melee: false }))).toBeUndefined();
    const excepted = (healer: boolean) => kPositionRules.HoldLine(unit(0), [], [unit(4), unit(9, { healer, melee: false })], 6, true)?.(at(1));
    expect([excepted(true), excepted(false)]).toEqual([undefined, false]);
  });

  it('Stay near allies keeps within range of one, and only closes in when already apart', () => {
    const near = kPositionRules.StayNear(unit(0), [unit(2)], [], 2, false)!;
    expect([near(at(1)), near(at(4)), near(at(-1))]).toEqual([true, true, false]);
    const apart = kPositionRules.StayNear(unit(0), [unit(5)], [], 2, false)!;
    expect([apart(at(1)), apart(at(-1))]).toEqual([true, false]);
    expect(kPositionRules.StayNear(unit(0), [], [], 2, false)).toBeUndefined();
  });

  it('Guardian stays by a healer, else an archer, else moves freely', () => {
    const by = (...allies: PositionUnit[]) => kPositionRules.BesideWard(unit(0), allies, [], 1, false)?.(at(1));
    expect(by(unit(1, { healer: true }), unit(-5, { archer: true }))).toBe(true);
    expect(by(unit(-1, { archer: true }))).toBe(false);
    expect(by(unit(1))).toBeUndefined();
  });
});

/** Every fight of one encounter with `tactic` on one side: outcomes, share of unit time spent walking, and steps straight back. */
function fights(encounter: string, tactic: string | undefined, side: 'hero' | 'enemy', who: readonly string[] = kClasses, reassess = true) {
  let walking = 0, alive = 0, wins = 0, hp = 0, back = 0, running = 0;
  for (let seed = 1; seed <= kSeeds; ++seed) {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const base = defaultLabConfig();
    const keys = side === 'hero' ? who : ['Grunt', 'Cutthroat', 'Brute'];
    rm.startLab({ ...base, seed, encounter, features: { ...base.features, heroTactics: side === 'hero', enemyTactics: side === 'enemy', movementTactics: !!tactic, reassess },
      tactics: tactic ? Object.fromEntries(keys.map((k) => [k, [tactic]])) : {} });
    const sim = rm.getSim()!;
    rm.confirmPlacement();
    const trail = new Map<number, { hex: string; before: string; at: number }>();
    for (let tick = 0; tick < 20000 && sim.getState() === FightState.Running; ++tick) {
      sim.step();
      for (const u of sim.getUnits()) {
        if (u.enemy !== (side === 'enemy') || !u.alive || u.removed || u.summon) continue;
        ++alive;
        if (u.hexStepLeft > 0) ++walking;
        const hex = hexKey(worldToHex(u.x, u.y)), was = trail.get(u.id);
        if (!was) trail.set(u.id, { hex, before: '', at: sim.getTime() });
        else if (was.hex !== hex) {
          if (hex === was.before && sim.getTime() - was.at < 1 && sim.equippedTactics(u.id).length > 0) ++back;   // only units the behavior moves
          trail.set(u.id, { hex, before: was.hex, at: sim.getTime() });
        }
      }
    }
    if (sim.getState() === FightState.Running) ++running;
    if (sim.getState() === FightState.Won) ++wins;
    const party = sim.getUnits().filter((u) => !u.enemy && !u.summon);
    hp += party.reduce((a, u) => a + u.hp, 0) / party.reduce((a, u) => a + sim.maxHp(u), 0);
  }
  return { walk: walking / alive, wins, hp: hp / kSeeds, back, running };
}

describe('positioning behaviors in the lab', () => {
  it('end every fight, do not wobble and stay within their walking limit', () => {
    for (const t of [...kTactics.values()].filter((x) => x.channels.includes('position'))) {
      const side = t.side === 'enemy' ? 'enemy' : 'hero';
      let extra = 0;
      for (const e of kLabEncounters) {
        const base = fights(e.id, undefined, side), with_ = fights(e.id, t.id, side);
        process.stdout.write(`${t.id} ${e.id}: wins ${base.wins}->${with_.wins} hp ${(base.hp * 100).toFixed(0)}->${(with_.hp * 100).toFixed(0)} walk ${(base.walk * 100).toFixed(1)}->${(with_.walk * 100).toFixed(1)} back ${base.back}->${with_.back}\n`);
        expect(with_.running, `${t.id}, ${e.id}`).toBe(0);
        expect(with_.back, `${t.id}, ${e.id}`).toBe(0);
        extra += with_.walk - base.walk;
      }
      expect(extra / kLabEncounters.length, t.id).toBeLessThanOrEqual(t.maxExtraWalk);
    }
  }, 300_000);

  it('Guardian still comes to the rescue with mid-fight switching off', () => {
    const off = fights('shaman', undefined, 'enemy', kClasses, false), on = fights('shaman', 'guardian', 'enemy', kClasses, false);
    // At the shipped health this fight is won every time either way, so the wins alone cannot tell them apart: the party's health at the end can.
    expect([on.wins, on.hp]).not.toEqual([off.wins, off.hp]);
  }, 60_000);
});
