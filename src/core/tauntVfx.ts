// Warrior Taunt art (director Nov 29): a Taunted Mark over every enemy it pulled (the Clang and Shockwave were dropped to be redone).
// Purely cosmetic: Taunt itself still lands at once in the sim; the marks just appear `mark.delay` seconds into the sequence.

export interface TauntVfxConfig {
  /** The Taunted Mark lasts as long as the enemy is held on the Warrior (director Nov 29): intro, a bobbing loop, then an outro once the Taunt ends.
   *  gap: world-unit lift above the enemy's head before the configurable vertical offset. */
  mark: { delay: number; uuPerPx: number; gap: number; intro: { frames: number[]; duration: number }; loop: { frames: number[]; step: number }; outro: { frames: number[]; duration: number } };
}

export const kTauntVfx: TauntVfxConfig = {
  mark: { delay: 0.2, uuPerPx: 0.5, gap: 4, intro: { frames: [0, 1, 2], duration: 0.24 }, loop: { frames: [3, 2, 3, 4], step: 0.12 }, outro: { frames: [4, 5, 6], duration: 0.24 } },
};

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
