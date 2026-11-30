import { describe, expect, it } from 'vitest';
import { searingCastFrame, searingImpactFrame, searingTravelFrame } from './searingVfx';

describe('Searing Light VFX timing', () => {
  it('splits a 1.6 s cast into 0.4 s buildup, 0.9 s charge and 0.3 s release', () => {
    expect(searingCastFrame(0, 1.6)).toEqual({ phase: 'buildup', frame: 0 });
    expect(searingCastFrame(0.399 / 1.6, 1.6)).toEqual({ phase: 'buildup', frame: 3 });
    expect(searingCastFrame(0.4 / 1.6, 1.6).phase).toBe('charge');
    expect(searingCastFrame(1.299 / 1.6, 1.6).phase).toBe('charge');
    expect(searingCastFrame(1.3 / 1.6, 1.6)).toEqual({ phase: 'release', frame: 0 });
    expect(searingCastFrame(0.999, 1.6)).toEqual({ phase: 'release', frame: 2 });
  });
  it('the phase shares hold when the cast is faster', () => {
    expect(searingCastFrame(0.24, 0.8).phase).toBe('buildup');
    expect(searingCastFrame(0.26, 0.8).phase).toBe('charge');
    expect(searingCastFrame(0.82, 0.8).phase).toBe('release');
  });
  it('the charge loops three times over 0.9 s', () => {
    const f = (sec: number): number => searingCastFrame(0.25 + sec / 1.6, 1.6).frame;
    expect([f(0), f(0.076), f(0.151), f(0.226), f(0.301)]).toEqual([0, 1, 2, 3, 0]);
  });
  it('the fireball loops four frames at 12 FPS', () => {
    expect([0, 0.09, 0.17, 0.26, 0.34].map((t) => searingTravelFrame(t))).toEqual([0, 1, 2, 3, 0]);
  });
  it('impact plays five frames in 0.25 s then ends', () => {
    expect(searingImpactFrame(0)).toBe(0);
    expect(searingImpactFrame(0.249)).toBe(4);
    expect(searingImpactFrame(0.25)).toBe(-1);
  });
});
