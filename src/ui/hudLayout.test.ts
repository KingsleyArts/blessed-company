// HUD rectangles: the Training tip must not cover the portraits or Ascend (browser pass, Dec 16).
import { describe, expect, it } from 'vitest';
import { Rect, coachArea, computeLayout } from './hudLayout';

const overlap = (a: Rect, b: Rect): boolean => a.x < b.right() && b.x < a.right() && a.y < b.bottom() && b.y < a.bottom();

describe('coachArea', () => {
  it('clears every portrait and the Ascend button on desktop, tablet and phone screens', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768], [812, 375], [375, 812]]) for (const n of [3, 4]) {
      const L = computeLayout(w, h, n), c = coachArea(L);
      for (const s of L.slots) expect(overlap(c, s.whole), `${w}x${h} party ${n}`).toBe(false);
      expect(overlap(c, L.ascend), `${w}x${h} party ${n} ascend`).toBe(false);
      expect(c.w).toBeGreaterThanOrEqual(Math.min(360, w));
    }
  });
});
