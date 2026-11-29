// Priestess Mercy "Holy Shield" bubble (director Nov 29). Purely cosmetic: the sim's `mercyShield` is the only truth, this only says which animation
// phase a hero's bubble is in. Flow: none -> in -> loop -> out -> none. Removed while casting in: straight to out. Reapplied while fading: back to in.

export type ShieldPhase = 'none' | 'in' | 'loop' | 'out';
export interface ShieldState { phase: ShieldPhase; t: number }

export interface ShieldVfxConfig {
  castIn: number; maintain: number; fadeOut: number;
  inFrames: number; loopFrames: number; outFrames: number;
  /** World units per source pixel, and the offset of the bubble's foot ring from the hero's feet (world units). */
  uuPerPx: number;
  offset: { x: number; y: number };
  opacity: number;
}

export const kShieldVfx: ShieldVfxConfig = {
  castIn: 0.3, maintain: 0.8, fadeOut: 0.3,
  inFrames: 6, loopFrames: 4, outFrames: 6,
  uuPerPx: 0.9, offset: { x: 0, y: 0 }, opacity: 1,
};

export const kShieldNone: ShieldState = { phase: 'none', t: 0 };

/** Advance one hero's bubble by `dt` seconds (sim time while a fight runs) given whether the real shield is up. */
export function stepShield(s: ShieldState, shielded: boolean, dt: number, c: ShieldVfxConfig = kShieldVfx): ShieldState {
  switch (s.phase) {
    case 'none': return shielded ? { phase: 'in', t: 0 } : s;
    case 'in': {
      if (!shielded) return { phase: 'out', t: 0 };
      const t = s.t + dt;
      return t >= c.castIn ? { phase: 'loop', t: (t - c.castIn) % c.maintain } : { phase: 'in', t };
    }
    case 'loop': return shielded ? { phase: 'loop', t: (s.t + dt) % c.maintain } : { phase: 'out', t: 0 };
    case 'out': {
      if (shielded) return { phase: 'in', t: 0 };
      const t = s.t + dt;
      return t >= c.fadeOut ? kShieldNone : { phase: 'out', t };
    }
  }
}

/** Frame index of the current phase's strip. */
export function shieldFrame(s: ShieldState, c: ShieldVfxConfig = kShieldVfx): number {
  const f = (t: number, len: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor((t / len) * n)));
  return s.phase === 'in' ? f(s.t, c.castIn, c.inFrames) : s.phase === 'loop' ? f(s.t, c.maintain, c.loopFrames) : f(s.t, c.fadeOut, c.outFrames);
}
