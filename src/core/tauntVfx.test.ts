import { describe, expect, it } from 'vitest';
import { kTauntVfx, tauntEnd, tauntFrame } from './tauntVfx';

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
  it('marks appear at 0.2 s and finish at 0.76 s', () => {
    expect(tauntFrame(0.19, kTauntVfx.mark)).toBe(-1);
    expect(tauntFrame(0.2, kTauntVfx.mark)).toBe(0);
    expect(tauntFrame(0.75, kTauntVfx.mark)).toBe(6);
    expect(tauntFrame(0.761, kTauntVfx.mark)).toBe(-1);
    expect(tauntEnd()).toBeCloseTo(0.76, 6);
  });
});
