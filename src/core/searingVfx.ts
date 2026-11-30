// Priestess Searing Light art (director Nov 29): cast buildup, charge loop, release, a looping fireball in flight, and an impact on the hit.
// Purely cosmetic. The sim's cast (castLeft / castTotal) and its projectile are the only truth; this only says which frame to show.

export interface SearingVfxConfig {
  /** Share of the cast spent in each phase: buildup 0..buildupEnd, charge buildupEnd..chargeEnd, release chargeEnd..1. */
  buildupEnd: number; chargeEnd: number;
  buildupFrames: number; releaseFrames: number; chargeFps: number;
  travelFrames: number; travelFps: number;
  impactFrames: number; impactDuration: number;
  /** World units per source pixel, per animation. */
  uuPerPx: { buildup: number; charge: number; release: number; travel: number; impact: number };
  /** Casting point relative to the Priestess: x forward (mirrored with her facing), y as a share of her sprite height above the feet. Plus tuning offsets in world units. */
  cast: { x: number; heightShare: number };
  /** Visual lift of the fireball above the floor point, as a share of the carrying unit's sprite height. */
  travelHeightShare: number;
  impactHeightShare: number;
}

export const kSearingVfx: SearingVfxConfig = {
  buildupEnd: 0.25, chargeEnd: 0.8125,
  buildupFrames: 4, releaseFrames: 3, chargeFps: 13.33,
  travelFrames: 4, travelFps: 12,
  impactFrames: 5, impactDuration: 0.25,
  uuPerPx: { buildup: 0.5, charge: 0.5, release: 0.5, travel: 0.5, impact: 0.5 },
  cast: { x: 40, heightShare: 0.6 },
  travelHeightShare: 0.55, impactHeightShare: 0.55,
};

export type SearingPhase = 'buildup' | 'charge' | 'release';

/** The casting phase and frame for a cast `progress` (0..1) of `castTotal` seconds. Phases follow the real cast, so a faster or slower cast stretches them. */
export function searingCastFrame(progress: number, castTotal: number, c: SearingVfxConfig = kSearingVfx): { phase: SearingPhase; frame: number } {
  const p = Math.max(0, Math.min(0.999999, progress));
  if (p < c.buildupEnd) return { phase: 'buildup', frame: Math.min(c.buildupFrames - 1, Math.floor((p / c.buildupEnd) * c.buildupFrames)) };
  if (p < c.chargeEnd) return { phase: 'charge', frame: Math.floor((p - c.buildupEnd) * castTotal * c.chargeFps) % 4 };
  return { phase: 'release', frame: Math.min(c.releaseFrames - 1, Math.floor(((p - c.chargeEnd) / (1 - c.chargeEnd)) * c.releaseFrames)) };
}

export const searingTravelFrame = (simTime: number, c: SearingVfxConfig = kSearingVfx): number => Math.floor(Math.max(0, simTime) * c.travelFps) % c.travelFrames;

/** Impact frame `age` s after the hit, or -1 once it is over. */
export function searingImpactFrame(age: number, c: SearingVfxConfig = kSearingVfx): number {
  if (age < 0 || age >= c.impactDuration) return -1;
  return Math.min(c.impactFrames - 1, Math.floor((age / c.impactDuration) * c.impactFrames));
}
