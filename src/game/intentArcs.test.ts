import { describe, expect, it } from 'vitest';
import { arcBends, arcPoints, crowding } from './intentArcs';

const a = { x: 0, y: 0 }, b = { x: 200, y: 0 };
const middle = (p: { x: number; y: number }[]) => p[Math.floor(p.length / 2)];

describe('intent arcs', () => {
  it('puts two units aiming at each other on opposite sides', () => {
    const there = middle(arcPoints({ from: a, to: b }, 0.12, 18)), back = middle(arcPoints({ from: b, to: a }, 0.12, 18));
    expect(there.y).toBeLessThan(-15);
    expect(back.y).toBeGreaterThan(15);
  });

  it('keeps the arcs apart in a crowded layout (the director\'s screenshot of Dec 19)', () => {
    const fighter = { x: 440, y: 440 }, front = { x: 840, y: 262 };
    const lines = [
      ...[{ x: 1135, y: 175 }, { x: 1105, y: 240 }, { x: 985, y: 440 }, { x: 1000, y: 600 }, front].map((from) => ({ from, to: fighter })),
      ...[{ x: 270, y: 305 }, { x: 250, y: 440 }, fighter].map((from) => ({ from, to: front })),
    ];
    const bends = arcBends(lines, 16, 18), paths = lines.map((l, i) => arcPoints(l, bends[i], 18));
    lines.forEach((line, i) => lines.forEach((other, k) => {
      if (i !== k) expect(crowding(paths[i], line, paths[k], other, 9), `lines ${i} and ${k}`).toBeLessThan(0.08);
    }));
    expect(Math.max(...bends.map(Math.abs))).toBeLessThanOrEqual(0.33);
  });

  it('leaves a line on its own gently curved', () => {
    expect(arcBends([{ from: a, to: b }], 16, 18)).toEqual([0.06]);
  });

  it('stops short of both ends and draws nothing between neighbours too close', () => {
    for (const p of arcPoints({ from: a, to: b }, 0.3, 18)) {
      expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeGreaterThanOrEqual(18);
      expect(Math.hypot(p.x - b.x, p.y - b.y)).toBeGreaterThanOrEqual(18);
    }
    expect(arcPoints({ from: a, to: { x: 30, y: 0 } }, 0.12, 18)).toEqual([]);
  });
});
