// Warrior Taunt art (director Nov 29): Challenge Clang on the Warrior, a directional Shockwave, and a Taunted Mark over every enemy it pulled.
// Purely cosmetic: Taunt itself still lands at once in the sim; the marks just appear `mark.delay` seconds into the sequence.

export interface TauntAnim { delay: number; duration: number; frames: number }
export interface TauntVfxConfig {
  clang: TauntAnim & { uuPerPx: number; offset: { x: number; y: number } };
  /** offset.x is toward the Warrior's facing (mirrored with the sprite), offset.y is the height above his feet. */
  shock: TauntAnim & { uuPerPx: number; offset: { x: number; y: number } };
  /** gap: world-unit lift above the enemy's head before the configurable vertical offset. */
  mark: TauntAnim & { uuPerPx: number; gap: number };
}

export const kTauntVfx: TauntVfxConfig = {
  clang: { delay: 0, duration: 0.2, frames: 4, uuPerPx: 0.9, offset: { x: 0, y: 0 } },
  shock: { delay: 0.1, duration: 0.2, frames: 4, uuPerPx: 0.9, offset: { x: 20, y: 80 } },
  mark: { delay: 0.2, duration: 0.56, frames: 7, uuPerPx: 0.5, gap: 4 },
};

/** The frame an animation shows `age` seconds after the sequence began, or -1 before it starts / after it ends. */
export function tauntFrame(age: number, a: TauntAnim): number {
  const t = age - a.delay;
  if (t < 0 || t >= a.duration) return -1;
  return Math.min(a.frames - 1, Math.floor((t / a.duration) * a.frames));
}

export const tauntEnd = (c: TauntVfxConfig = kTauntVfx): number => Math.max(c.clang.delay + c.clang.duration, c.shock.delay + c.shock.duration, c.mark.delay + c.mark.duration);
