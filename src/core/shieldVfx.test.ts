import { describe, expect, it } from 'vitest';
import { kShieldNone, shieldFrame, stepShield, type ShieldState } from './shieldVfx';

const run = (s: ShieldState, shielded: boolean, secs: number, step = 0.05): ShieldState => { for (let t = 0; t < secs - 1e-9; t += step) s = stepShield(s, shielded, step); return s; };

describe('Holy Shield bubble phases', () => {
  it('stays off without a shield', () => expect(run(kShieldNone, false, 2)).toEqual(kShieldNone));
  it('casts in, then loops while the shield holds', () => {
    let s = stepShield(kShieldNone, true, 0);
    expect(s.phase).toBe('in');
    s = run(s, true, 0.35);
    expect(s.phase).toBe('loop');
    s = run(s, true, 5);
    expect(s.phase).toBe('loop');
  });
  it('fades out then ends once the shield is gone', () => {
    let s = run(stepShield(kShieldNone, true, 0), true, 1);
    s = stepShield(s, false, 0.05);
    expect(s.phase).toBe('out');
    expect(run(s, false, 0.4)).toEqual(kShieldNone);
  });
  it('removal during cast-in goes straight to fade out', () => {
    let s = run(stepShield(kShieldNone, true, 0), true, 0.1);
    expect(s.phase).toBe('in');
    s = stepShield(s, false, 0.05);
    expect(s.phase).toBe('out');
  });
  it('reapplied during fade out returns to cast in, one bubble', () => {
    let s = stepShield(run(stepShield(kShieldNone, true, 0), true, 1), false, 0.05);
    s = run(s, false, 0.1);
    s = stepShield(s, true, 0.05);
    expect(s).toEqual({ phase: 'in', t: 0 });
  });
  it('refresh while looping does not restart', () => {
    const s = run(stepShield(kShieldNone, true, 0), true, 1);
    expect(stepShield(s, true, 0.05).phase).toBe('loop');
  });
  it('frames stay in range', () => {
    expect(shieldFrame({ phase: 'in', t: 0.299 })).toBe(5);
    expect(shieldFrame({ phase: 'loop', t: 0.79 })).toBe(3);
    expect(shieldFrame({ phase: 'out', t: 0 })).toBe(0);
  });
});
