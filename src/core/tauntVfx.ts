// Warrior Taunt art (director Nov 29): Challenge Clang on the Warrior, a directional Shockwave, and a Taunted Mark over every enemy it pulled.
// Purely cosmetic: Taunt itself still lands at once in the sim; the marks just appear `mark.delay` seconds into the sequence.

export interface TauntAnim { delay: number; duration: number; frames: number }
export interface TauntVfxConfig {
  clang: TauntAnim & { uuPerPx: number; offset: { x: number; y: number } };
  /** offset.x is toward the Warrior's facing (mirrored with the sprite), offset.y is the height above his feet. */
  shock: TauntAnim & { uuPerPx: number; offset: { x: number; y: number } };
  /** The Taunted Mark lasts as long as the enemy is held on the Warrior (director Nov 29): intro, a bobbing loop, then an outro once the Taunt ends.
   *  gap: world-unit lift above the enemy's head before the configurable vertical offset. */
  mark: { delay: number; uuPerPx: number; gap: number; intro: { frames: number[]; duration: number }; loop: { frames: number[]; step: number }; outro: { frames: number[]; duration: number } };
}

export const kTauntVfx: TauntVfxConfig = {
  clang: { delay: 0, duration: 0.2, frames: 4, uuPerPx: 0.9, offset: { x: 0, y: 0 } },
  shock: { delay: 0.1, duration: 0.2, frames: 4, uuPerPx: 0.9, offset: { x: 20, y: 80 } },
  mark: { delay: 0.2, uuPerPx: 0.5, gap: 4, intro: { frames: [0, 1, 2], duration: 0.24 }, loop: { frames: [3, 2, 3, 4], step: 0.12 }, outro: { frames: [4, 5, 6], duration: 0.24 } },
};

/** The frame an animation shows `age` seconds after the sequence began, or -1 before it starts / after it ends. */
export function tauntFrame(age: number, a: TauntAnim): number {
  const t = age - a.delay;
  if (t < 0 || t >= a.duration) return -1;
  return Math.min(a.frames - 1, Math.floor((t / a.duration) * a.frames));
}

/** When the Clang and Shockwave are both done (marks last longer, for as long as the Taunt holds). */
export const tauntBurstEnd = (c: TauntVfxConfig = kTauntVfx): number => Math.max(c.clang.delay + c.clang.duration, c.shock.delay + c.shock.duration);

/** The mark's frame `age` s into the sequence. `outAt` = the age its Taunt ended (undefined while it holds). -1 = not started yet, -2 = finished. */
export function markFrame(age: number, outAt: number | undefined, c: TauntVfxConfig = kTauntVfx): number {
  const m = c.mark, t = age - m.delay;
  if (t < 0) return -1;
  if (outAt !== undefined && age >= outAt) {
    const o = age - Math.max(outAt, m.delay);
    return o >= m.outro.duration ? -2 : m.outro.frames[Math.min(m.outro.frames.length - 1, Math.floor((o / m.outro.duration) * m.outro.frames.length))];
  }
  if (t < m.intro.duration) return m.intro.frames[Math.min(m.intro.frames.length - 1, Math.floor((t / m.intro.duration) * m.intro.frames.length))];
  return m.loop.frames[Math.floor((t - m.intro.duration) / m.loop.step) % m.loop.frames.length];
}
