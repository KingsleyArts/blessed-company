// Gameplay Laboratory measurements of one test fight (behavior plan, step 0): what each hero dealt, took and healed (the combat meter's
// totals), how often units changed target and how much of the fight they spent walking. Reads the sim; no rule reads it back.
import { CombatMeter } from './combatMeter';
import type { CombatSim } from './combatSim';
import { kNoUnit, type UnitId } from './eventBus';

export interface LabHeroMetrics {
  name: string; dealt: number; taken: number; healing: number; kills: number;
  /** Times it left a target that was still alive. */
  switches: number;
  /** Share of its time alive spent walking, 0 to 1. */
  moving: number;
}
export interface LabReport { heroes: LabHeroMetrics[]; enemySwitches: number; enemyMoving: number }

interface Watch { target: UnitId; switches: number; alive: number; walking: number; x: number; y: number }

export class LabMetrics {
  private readonly meter = new CombatMeter();
  private readonly watched = new Map<UnitId, Watch>();

  constructor(private readonly sim: CombatSim) { this.meter.watch(sim); }

  /** Call after every sim step. */
  sample(): void {
    for (const u of this.sim.getUnits()) {
      if (u.summon || u.removed || !u.alive) continue;
      let w = this.watched.get(u.id);
      if (!w) { w = { target: kNoUnit, switches: 0, alive: 0, walking: 0, x: u.x, y: u.y }; this.watched.set(u.id, w); }
      ++w.alive;
      // By where it is, not by the step timer: a unit stunned halfway stands still, and a rush moves without a step.
      if (Math.hypot(u.x - w.x, u.y - w.y) > 0.5) ++w.walking;
      w.x = u.x;
      w.y = u.y;
      if (u.target === kNoUnit || u.target === w.target) continue;
      const left = w.target === kNoUnit ? undefined : this.sim.getUnit(w.target);
      if (left && left.alive && !left.removed) ++w.switches;
      w.target = u.target;
    }
  }

  report(): LabReport {
    const share = (walking: number, alive: number): number => (alive > 0 ? walking / alive : 0);
    const rows = new Map(this.meter.rowsBy('dealt').map((r) => [r.unit, r]));
    const heroes: LabHeroMetrics[] = [];
    let enemySwitches = 0, walking = 0, alive = 0;
    for (const u of this.sim.getUnits()) {
      if (u.summon) continue;
      const w = this.watched.get(u.id);
      if (u.enemy) {
        enemySwitches += w?.switches ?? 0;
        walking += w?.walking ?? 0;
        alive += w?.alive ?? 0;
        continue;
      }
      const r = rows.get(u.id);
      heroes.push({ name: u.name, dealt: r?.dealt ?? 0, taken: r?.taken ?? 0, healing: r?.healing ?? 0, kills: r?.kills ?? 0,
        switches: w?.switches ?? 0, moving: share(w?.walking ?? 0, w?.alive ?? 0) });
    }
    return { heroes, enemySwitches, enemyMoving: share(walking, alive) };
  }
}
