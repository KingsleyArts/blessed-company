// The Assassin's Execute art (director Nov 29), cut from the two sheets: horizontal strips, one frame per cell, every frame in a strip the same size.
// Reticles and slashes centre on the frame; the ground effects pivot at (px, py), the middle of the ring at the caster's feet.
export interface ExecuteStrip { key: string; file: string; w: number; h: number; n: number; px: number; py: number }
const s = (name: string, w: number, h: number, n: number, px = w / 2, py = h / 2): ExecuteStrip => ({ key: `fx_${name}`, file: `assets/fx/${name}.png`, w, h, n, px, py });
export const kExecuteStrips: readonly ExecuteStrip[] = [
  s('execute_reticle', 270, 216, 5), s('execute_slash', 232, 167, 7), s('execute_ground', 155, 124, 8, 77.5, 90.5),
  s('dance_reticle', 204, 150, 5), s('dance_slash1', 139, 107, 7), s('dance_slash2', 165, 115, 7), s('dance_slash3', 157, 151, 7), s('dance_ground', 98, 89, 12, 49, 67.5),
];
export const kExecuteStripByKey = new Map(kExecuteStrips.map((e) => [e.key, e] as const));

// Holy Shield (Priestess Mercy) strips: bubble foot ring pivots at (px, py).
export const kShieldStrips: readonly ExecuteStrip[] = [
  s('shield_in', 215, 228, 6, 107.5, 212), s('shield_loop', 220, 238, 4, 110, 224), s('shield_out', 201, 223, 6, 100.5, 208),
];
export const kShieldStripByKey = new Map(kShieldStrips.map((e) => [e.key, e] as const));


// Priestess Searing Light strips (director Nov 29): every pivot is the white core of the star / fireball (the middle of the impact), so frames never jitter.
export const kSearingStrips: readonly ExecuteStrip[] = [
  s('searing_buildup', 211, 163, 4, 103, 87), s('searing_charge', 190, 155, 4, 94, 76), s('searing_release', 282, 134, 3, 202, 70), s('searing_travel', 254, 117, 4, 206, 59), s('searing_impact', 232, 182, 5, 116, 91),
];
export const kSearingStripByKey = new Map(kSearingStrips.map((e) => [e.key, e] as const));

// Mage Arcane Shot strips (director Nov 29): the cast pivots on the star's centre, the bolt on its leading white core, the impact on its middle.
export const kArcaneStrips: readonly ExecuteStrip[] = [
  s('arcane_cast', 273, 289, 6, 136, 132), s('arcane_proj', 259, 143, 6, 190, 72), s('arcane_impact', 242, 224, 6, 121, 112),
];
export const kArcaneStripByKey = new Map(kArcaneStrips.map((e) => [e.key, e] as const));

// Leap landing burst (Shadowstep, Shadow Dance, Light Feet): pivots on the middle of the burst, at the landing spot.
export const kLeapStrips: readonly ExecuteStrip[] = [
  s('leap_impact', 106, 120, 6, 53.0, 60.0),
];
export const kLeapStripByKey = new Map(kLeapStrips.map((e) => [e.key, e] as const));

// Duelist strips: the blade catching a hit (on the Duelist, at each Parry) and the thrust with its duel mark (on the challenged enemy).
export const kDuelistStrips: readonly ExecuteStrip[] = [
  s('rog_01_duelist_parry', 110, 100, 6, 55.0, 50.0), s('rog_01_duelist_challenge', 120, 120, 6, 60.0, 60.0),
];

// Roster basic-class strips (Dec 9, Phase Two): one shared effect per class active ability, played once. 'self' on the caster, 'allies' at every living
// ally's feet, 'target' on the enemy the ability hit first. The healer wave pivots at its ground ring (bottom centre); the rest centre on the frame.
export interface BasicClassFx { ability: string; strip: ExecuteStrip; at: 'self' | 'allies' | 'target'; seconds: number; uuPerPx: number }
export const kBasicClassFx: readonly BasicClassFx[] = [
  { ability: 'ShieldBrace', strip: s('basic_fighter_brace', 95, 120, 6), at: 'self', seconds: 0.5, uuPerPx: 0.9 },
  { ability: 'SoothingWave', strip: s('basic_healer_wave', 60, 110, 6, 30, 108), at: 'allies', seconds: 0.6, uuPerPx: 0.9 },
  { ability: 'ManaBurst', strip: s('basic_caster_burst', 149, 150, 6), at: 'target', seconds: 0.45, uuPerPx: 1.2 },
  { ability: 'PinningShot', strip: s('basic_archer_pin', 117, 110, 5), at: 'target', seconds: 0.4, uuPerPx: 0.9 },
  { ability: 'Backstab', strip: s('basic_rogue_stab', 148, 120, 6), at: 'target', seconds: 0.35, uuPerPx: 0.9 },
  { ability: 'Parry', strip: kDuelistStrips[0], at: 'self', seconds: 0.35, uuPerPx: 0.9 },   // a passive: started by ParryFx, not by a cast
  { ability: 'Challenge', strip: kDuelistStrips[1], at: 'target', seconds: 0.45, uuPerPx: 0.9 },
];
export const kBasicClassFxByAbility = new Map(kBasicClassFx.map((e) => [e.ability, e] as const));

// Roster basic-attack projectiles (director Dec 9): one still sprite per ranged class, drawn pointing right and turned toward the target in flight.
// No cast animation (that waits for the 3D build). Keyed by the unit's basic class (Unit.kit).
export const kBasicProjectiles: ReadonlyMap<string, { key: string; file: string }> = new Map([
  ['BasicHealer', { key: 'fx_basic_healer_proj', file: 'assets/fx/basic_healer_proj.png' }],
  ['BasicCaster', { key: 'fx_basic_caster_proj', file: 'assets/fx/basic_caster_proj.png' }],
  ['BasicArcher', { key: 'fx_basic_archer_proj', file: 'assets/fx/basic_archer_proj.png' }],
]);
