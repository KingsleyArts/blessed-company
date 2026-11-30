// Mage Arcane Shot art (director Nov 29): a six-frame cast that follows the real cast progress, a looping bolt in flight, and an impact on the hit.
// Purely cosmetic. The sim's cast (castLeft / castTotal) and its projectile are the only truth; this only says which frame to show.

export interface ArcaneVfxConfig {
  /** Cast progress (0..1) at which each of the six casting frames begins. */
  castStarts: readonly number[];
  projFrames: number; impactFrames: number;
  /** World units per source pixel. */
  uuPerPx: { cast: number; proj: number; impact: number };
  /** Casting point relative to the Mage: x forward (mirrored with her facing), y as a share of her sprite height above the feet; tuning offsets are added in world units. */
  cast: { x: number; heightShare: number };
  travelHeightShare: number; impactHeightShare: number;
}

export const kArcaneVfx: ArcaneVfxConfig = {
  castStarts: [0, 0.15, 0.325, 0.525, 0.725, 0.9],
  projFrames: 6, impactFrames: 6,
  uuPerPx: { cast: 0.4, proj: 0.4, impact: 0.4 },
  cast: { x: 40, heightShare: 0.6 },
  travelHeightShare: 0.55, impactHeightShare: 0.55,
};
/** Playback rates (frames per second) of the bolt loop and the impact; the cast has none, it follows the cast bar. */
export const kArcaneFps = { proj: 15, impact: 20 };

export function arcaneCastFrame(progress: number, c: ArcaneVfxConfig = kArcaneVfx): number {
  let f = 0;
  for (let i = 0; i < c.castStarts.length; ++i) if (progress >= c.castStarts[i]) f = i;
  return f;
}
export const arcaneProjFrame = (simTime: number, fps: number, c: ArcaneVfxConfig = kArcaneVfx): number => Math.floor(Math.max(0, simTime) * fps) % c.projFrames;
/** Impact frame `age` s after the hit, or -1 once it is over. */
export function arcaneImpactFrame(age: number, fps: number, c: ArcaneVfxConfig = kArcaneVfx): number {
  const f = Math.floor(age * fps);
  return age < 0 || f >= c.impactFrames ? -1 : f;
}
