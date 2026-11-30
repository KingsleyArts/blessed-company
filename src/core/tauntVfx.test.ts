import { describe, expect, it } from 'vitest';
import { kTauntVfx, markFrame, tauntBurstEnd, tauntFrame } from './tauntVfx';

describe('Taunt VFX timing', () => {
  it('clang plays 0 to 0.2 s through all four frames', () => {
    expect(tauntFrame(0, kTauntVfx.clang)).toBe(0);
    expect(tauntFrame(0.19, kTauntVfx.clang)).toBe(3);
    expect(tauntFrame(0.2, kTauntVfx.clang)).toBe(-1);
  });
  it('shockwave starts at 0.1 s and ends at 0.3 s, overlapping the clang', () => {
    expect(tauntFrame(0.09, kTauntVfx.shock)).toBe(-1);
    expect(tauntFrame(0.1, kTauntVfx.shock)).toBe(0);
    expect(tauntFrame(0.29, kTauntVfx.shock)).toBe(3);
    expect(tauntFrame(0.301, kTauntVfx.shock)).toBe(-1);
  });
  it('marks appear at 0.2 s, loop while the Taunt holds, and outro when it ends', () => {
    expect(markFrame(0.19, undefined)).toBe(-1);
    expect(markFrame(0.2, undefined)).toBe(0);
    for (const age of [0.5, 2, 3.9]) expect([2, 3, 4]).toContain(markFrame(age, undefined));
    expect(markFrame(4.0, 4.0)).toBe(4);
    expect(markFrame(4.1, 4.0)).toBe(5);
    expect(markFrame(4.25, 4.0)).toBe(-2);
  });
  it('a Taunt that ends before the mark appears still plays the outro', () => {
    expect(markFrame(0.2, 0.1)).toBe(4);
    expect(markFrame(0.5, 0.1)).toBe(-2);
  });
  it('clang and shockwave finish by 0.3 s', () => expect(tauntBurstEnd()).toBeCloseTo(0.3, 6));
});
