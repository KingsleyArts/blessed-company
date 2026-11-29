// Assassin Execute sequences (director Nov 29): the base strike and the Blade Dance three-hit combo are timed in the sim, so damage lands on the
// impact frame of each slash and the view only draws what the sim announces. Every number here is tuning; nothing below is hardcoded in the logic.

export interface ExecuteStrike {
  /** Seconds after the cast lands when this slash begins. */
  start: number;
  /** Seconds after the cast lands when its damage is applied (the slash's strongest frame). */
  impact: number;
  /** Multiplier on the strike's normal damage (1 = the ability's configured value). */
  damage: number;
}

export interface ExecuteSeqConfig {
  /** Whole sequence, seconds: the caster's ground effect runs this long. */
  duration: number;
  strikes: readonly ExecuteStrike[];
  /** Most distinct enemies marked; further strikes go back to the marked ones (A,B,C / A,B,A / A,A,A). */
  maxTargets: number;
  /** A strike whose target died picks another (a marked survivor first), keeping its time and slash. */
  reassign: boolean;
}

export interface ExecuteVfxConfig {
  /** Reticle: seconds to open (frames 1..5), seconds to fade after the last strike lands on that enemy. */
  reticleExpand: number;
  reticleFade: number;
  /** One slash: seconds to play its 7 frames; the impact lands on this 1-based frame (informational: `impact` above is what the sim uses). */
  slashDuration: number;
  impactFrame: number;
  /** World units per source pixel, per animation (the two sheets were drawn at different sizes). */
  uuPerPx: { reticle: number; slash: number; ground: number };
  /** Height above the unit's feet where reticle and slash centre (world units), and the extra offset of the ground effect. */
  centerHeight: number;
  groundOffset: { x: number; y: number };
  opacity: { reticle: number; slash: number; ground: number };
  /** How long leftovers take to fade when a sequence is cancelled (no enemy left, caster down, fight over). */
  cancelFade: number;
}

export const kExecuteBase: ExecuteSeqConfig = {
  duration: 0.8,
  strikes: [{ start: 0.2, impact: 0.4, damage: 1 }],
  maxTargets: 1,
  reassign: true,
};

/** Blade Dance: three hits spread over the weakest enemies. Each strike's damage is the card's `danceScale` times its rank, unchanged by this table. */
export const kExecuteCombo: ExecuteSeqConfig = {
  duration: 1.2,
  strikes: [{ start: 0.15, impact: 0.35, damage: 1 }, { start: 0.4, impact: 0.6, damage: 1 }, { start: 0.65, impact: 0.85, damage: 1 }],
  maxTargets: 3,
  reassign: true,
};

export const kExecuteVfxBase: ExecuteVfxConfig = {
  reticleExpand: 0.2, reticleFade: 0.1, slashDuration: 0.35, impactFrame: 5,
  uuPerPx: { reticle: 1.15, slash: 1.7, ground: 2.0 },
  centerHeight: 110, groundOffset: { x: 0, y: 0 },
  opacity: { reticle: 1, slash: 1, ground: 0.95 },
  cancelFade: 0.15,
};
export const kExecuteVfxCombo: ExecuteVfxConfig = {
  ...kExecuteVfxBase,
  uuPerPx: { reticle: 1.64, slash: 1.9, ground: 3.5 },
};

/** Which enemy each strike goes to: 3+ marked -> A,B,C; 2 -> A,B,A; 1 -> A,A,A (`marked` is in priority order, A first). */
export function distributeStrikes(marked: readonly number[], strikes: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < strikes; ++i) out.push(marked.length === 0 ? -1 : i < marked.length ? marked[i] : marked[0]);
  return out;
}
