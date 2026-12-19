import { describe, expect, it } from 'vitest';
import { arcBends, arcPoints } from './intentArcs';

const a = { x: 0, y: 0 }, b = { x: 200, y: 0 };
const middle = (p: { x: number; y: number }[]) => p[Math.floor(p.length / 2)];

describe('intent arcs', () => {
  it('puts two units aiming at each other on opposite sides', () => {
    const there = middle(arcPoints({ from: a, to: b }, 0.12, 18)), back = middle(arcPoints({ from: b, to: a }, 0.12, 18));
    expect(there.y).toBeLessThan(-15);
    expect(back.y).toBeGreaterThan(15);
  });

  it('bows lines at one target apart, the farther one more', () => {
    const bends = arcBends([{ from: { x: -100, y: 0 }, to: b }, { from: a, to: b }, { from: a, to: { x: 0, y: 300 } }]);
    expect(bends[0]).toBeGreaterThan(bends[1]);
    expect(bends[2]).toBeCloseTo(bends[1]);
  });

  it('stops short of both ends and draws nothing between neighbours too close', () => {
    for (const p of arcPoints({ from: a, to: b }, 0.3, 18)) {
      expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeGreaterThanOrEqual(18);
      expect(Math.hypot(p.x - b.x, p.y - b.y)).toBeGreaterThanOrEqual(18);
    }
    expect(arcPoints({ from: a, to: { x: 30, y: 0 } }, 0.12, 18)).toEqual([]);
  });
});
