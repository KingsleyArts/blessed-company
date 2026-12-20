// Intent lines during a fight (behavior plan, step 4): when a unit takes up a new target, the same curved arc as in preparation shows
// for a moment, then fades. One line per unit. Display only: nothing here is read back by the rules.
import type Phaser from 'phaser';
import type { CombatSim, Unit } from '../core/combatSim';
import { arcBends, arcPoints, type IntentLine, type Point } from './intentArcs';

/** How long a line or a behavior icon takes to fade once its time is up. */
export const kIntentFadeSeconds = 0.8;
export const kEnemyIntentColour = 0xff594c, kHeroIntentColour = 0x66b2ff;

/** One arc with its arrowhead. */
export function drawIntentArc(g: Phaser.GameObjects.Graphics, line: IntentLine, bend: number, colour: number, alpha: number, S: number): void {
  const path = arcPoints(line, bend, 18 * S);
  if (path.length === 0) return;
  g.lineStyle(2.5 * S, colour, 0.85 * alpha);
  g.beginPath();
  g.moveTo(path[0].x, path[0].y);
  for (const p of path.slice(1)) g.lineTo(p.x, p.y);
  g.strokePath();
  const end = path[path.length - 1], before = path[path.length - 2];
  const len = Math.max(1e-6, Math.hypot(end.x - before.x, end.y - before.y)), ux = (end.x - before.x) / len, uy = (end.y - before.y) / len;
  g.fillStyle(colour, 0.9 * alpha);
  g.fillTriangle(end.x, end.y, end.x - ux * 11 * S - uy * 6 * S, end.y - uy * 11 * S + ux * 6 * S, end.x - ux * 11 * S + uy * 6 * S, end.y - uy * 11 * S - ux * 6 * S);
}

export class CombatLines {
  private sim: CombatSim | undefined;
  /** By the unit that changed target; `bend` is chosen once, so a line does not jump while units walk. */
  private lines = new Map<number, { to: number; at: number; bend: number | undefined }>();

  private watch(sim: CombatSim): void {
    if (this.sim === sim) return;
    this.sim = sim;
    this.lines.clear();
    sim.getBus().subscribe('TargetChanged', (ev) => {
      if (this.sim !== sim) return;
      const u = sim.getUnit(ev.unit);
      // The first picks of a fight were shown in preparation; a unit arriving mid-fight has not been shown yet.
      if (!u || u.summon || (ev.from < 0 && u.spawnTime <= 0 && sim.getTime() < 2 * sim.config().dt)) return;
      this.lines.set(ev.unit, { to: ev.to, at: sim.getTime(), bend: undefined });
    });
  }

  draw(g: Phaser.GameObjects.Graphics, sim: CombatSim, screen: (u: Unit) => Point, show: { hero: boolean; enemy: boolean }, seconds: number, S: number): void {
    this.watch(sim);
    const live: { line: IntentLine; entry: { bend: number | undefined }; enemy: boolean; alpha: number }[] = [];
    for (const [id, entry] of this.lines) {
      const from = sim.getUnit(id), to = sim.getUnit(entry.to);
      const alpha = Math.min(1, 1 - (sim.getTime() - entry.at - seconds) / kIntentFadeSeconds);
      if (!from?.alive || !to?.alive || from.removed || to.removed || alpha <= 0) { this.lines.delete(id); continue; }
      if (from.enemy ? show.enemy : show.hero) live.push({ line: { from: screen(from), to: screen(to) }, entry, enemy: from.enemy, alpha });
    }
    if (live.some((l) => l.entry.bend === undefined)) {
      const bends = arcBends(live.map((l) => l.line), 16 * S, 18 * S);
      live.forEach((l, i) => { l.entry.bend ??= bends[i]; });
    }
    for (const l of live) drawIntentArc(g, l.line, l.entry.bend!, l.enemy ? kEnemyIntentColour : kHeroIntentColour, l.alpha, S);
  }
}
