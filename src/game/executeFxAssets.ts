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

// Warrior Taunt strips (director Nov 29): the Challenge Clang pivots at the Warrior's feet, the Shockwave at its start (drawn facing right), the mark at its bottom centre.
export const kTauntStrips: readonly ExecuteStrip[] = [
  s('taunt_clang', 349, 193, 4, 174.5, 191), s('taunt_shock', 431, 212, 4, 100, 106), s('taunt_mark', 190, 169, 7, 95, 161),
];
export const kTauntStripByKey = new Map(kTauntStrips.map((e) => [e.key, e] as const));
