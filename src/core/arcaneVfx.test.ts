import { describe, expect, it } from 'vitest';
import { arcaneCastFrame, arcaneImpactFrame, arcaneProjFrame, kArcaneFps } from './arcaneVfx';

describe('Arcane Shot VFX timing', () => {
  it('casting frames follow cast progress', () => {
    const at = (p: number): number => arcaneCastFrame(p);
    expect([0, 0.14, 0.15, 0.32, 0.325, 0.52, 0.525, 0.72, 0.725, 0.89, 0.9, 0.999].map(at)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  it('a 2.0 s cast puts frame 6 at 1.8 s and frame 4 at 1.05 s', () => {
    expect(arcaneCastFrame(1.8 / 2)).toBe(5);
    expect(arcaneCastFrame(1.05 / 2)).toBe(3);
  });
  it('the bolt loops six frames at 15 FPS (0.4 s)', () => {
    expect([0, 0.07, 0.34, 0.4].map((t) => arcaneProjFrame(t, kArcaneFps.proj))).toEqual([0, 1, 5, 0]);
  });
  it('impact plays six frames in 0.3 s then ends', () => {
    expect(arcaneImpactFrame(0, kArcaneFps.impact)).toBe(0);
    expect(arcaneImpactFrame(0.29, kArcaneFps.impact)).toBe(5);
    expect(arcaneImpactFrame(0.3, kArcaneFps.impact)).toBe(-1);
  });
});
