import { describe, expect, it } from 'vitest';
import { FightState } from '../combatSim';
import { Hardy, data } from '../combatTestKit';
import { hexKey, worldToHex } from '../hexGrid';
import { defaultLabConfig, kLabEncounters, kLabMaxTactics, moveTactic, normalizeLab, toggleTactic } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';

const kSeeds = 20;
const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster'];

/** `sturdy`: the enemies' own data health times this, for a fight long enough for the order of two behaviors to matter. */
function fight(encounter: string, list: string[], seed: number, slots = true, sturdy = 1) {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const base = defaultLabConfig();
  rm.startLab({ ...base, seed, encounter, features: { ...base.features, heroTactics: true, movementTactics: true, reassess: true, slots },
    tactics: Object.fromEntries(kClasses.map((k) => [k, list])) });
  const sim = rm.getSim()!;
  rm.confirmPlacement();
  if (sturdy !== 1) for (const u of sim.getUnits()) if (u.enemy) Hardy(sim, u.id, sturdy);
  let back = 0, shared = 0;
  const trail = new Map<number, { hex: string; before: string; at: number }>();
  for (let tick = 0; tick < 20000 && sim.getState() === FightState.Running; ++tick) {
    sim.step();
    const stood = new Set<string>();
    for (const u of sim.getUnits()) {
      if (!u.alive || u.removed || u.summon) continue;
      if (u.hexStepLeft <= 0) {
        const at = hexKey(worldToHex(u.x, u.y));
        if (stood.has(at)) ++shared;
        stood.add(at);
      }
      if (u.enemy) continue;
      const hex = hexKey(worldToHex(u.x, u.y)), was = trail.get(u.id);
      if (!was) trail.set(u.id, { hex, before: '', at: sim.getTime() });
      else if (was.hex !== hex) {
        if (hex === was.before && sim.getTime() - was.at < 1) ++back;
        trail.set(u.id, { hex, before: was.hex, at: sim.getTime() });
      }
    }
  }
  const hp = sim.getUnits().reduce((a, u) => a + (u.alive ? u.hp : 0), 0);
  return { key: `${sim.getState()} ${sim.getTime().toFixed(2)} ${hp.toFixed(2)}`, running: sim.getState() === FightState.Running, won: sim.getState() === FightState.Won, back, shared };
}

describe('behavior slots', () => {
  it('adds, removes and reorders, holding no more than the limit', () => {
    expect(toggleTactic(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleTactic(['a', 'b'], 'a')).toEqual(['b']);
    const full = Array.from({ length: kLabMaxTactics }, (_, i) => `t${i}`);
    expect(toggleTactic(full, 'x')).toEqual(full);
    expect(moveTactic(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveTactic(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(normalizeLab({ features: { slots: true } }).features.slots).toBe(true);
  });

  it('applies only the first slot with priority slots off', () => {
    for (let seed = 1; seed <= 5; ++seed) expect(fight('mixed', ['focus_ranged', 'focus_healers'], seed, false).key).toBe(fight('mixed', ['focus_ranged'], seed).key);
  });

  it('changes outcomes when two that disagree swap places, without wobbling or shared hexes', () => {
    // The last number: how much sturdier than its data health the enemies are made, for a pair that needs a longer fight to show.
    const pairs: [string, string, string, number][] = [['focus_ranged', 'focus_healers', 'mixed', 1], ['guard_ally', 'focus_healers', 'shaman', 4],
      ['bodyguard', 'finish_wounded', 'cutthroat', 1], ['hold_front', 'stay_near', 'cutthroat', 1]];
    for (const [a, b, encounter, sturdy] of pairs) {
      let differ = 0;
      const wins = [0, 0];
      for (let seed = 1; seed <= kSeeds; ++seed) {
        const runs = [fight(encounter, [a, b], seed, true, sturdy), fight(encounter, [b, a], seed, true, sturdy)];
        if (runs[0].key !== runs[1].key) ++differ;
        // Never straight back is a positioning promise: targeting alone chases as the default AI does, which now and then turns round.
        const held = a === 'hold_front' || a === 'stay_near';
        runs.forEach((r, i) => { wins[i] += r.won ? 1 : 0; expect([r.running, held ? r.back : 0, r.shared], `${a}+${b} ${i} seed ${seed}`).toEqual([false, 0, 0]); });
      }
      process.stdout.write(`${a} / ${b} in ${encounter}: ${differ}/${kSeeds} fights differ; wins ${wins[0]} with ${a} first, ${wins[1]} with ${b} first\n`);
      expect(differ, `${a}+${b}`).toBeGreaterThan(0);
    }
  }, 300_000);

  it('ends every fight with five slots filled', () => {
    for (const e of kLabEncounters) {
      const r = fight(e.id, ['bodyguard', 'hold_front', 'stay_near', 'focus_healers', 'finish_wounded'], 1);
      expect([r.running, r.back, r.shared], e.id).toEqual([false, 0, 0]);
    }
  }, 120_000);
});
