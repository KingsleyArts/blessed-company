import { describe, expect, it } from 'vitest';
import { markFrame } from './tauntVfx';

describe('Taunt VFX timing', () => {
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
});
