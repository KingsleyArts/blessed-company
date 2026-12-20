// The room's hex grid (director Dec 8): every fighting room is laid out in pointy-top hexes. The party places its heroes on hexes of the
// entry-door third of the room before the fight starts; enemies start on hexes of the rest. Once the fight runs, units move freely as
// before (placement only). Axial coordinates (q, r); world units are the sim's (the room is arenaW x arenaH, centred on the origin).

import { PlacementData } from '../data/generated';

// data/PlacementData.csv (read here, not through placement.ts, which imports this file); the fallbacks are the old code values.
const hexVal = (key: string, fallback: number): number => {
  const r = (PlacementData as readonly Record<string, unknown>[]).find((x) => String(x.Key) === key);
  const v = r === undefined || String(r.Value).trim() === '' ? NaN : Number(r.Value);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};
export const kHexSize = hexVal('HexSize', 110);   // centre to corner
export const kWallRowGap = hexVal('WallRowGap', 30);   // a wall row's centre sits this far inside the top or bottom wall
const kSqrt3 = Math.sqrt(3);

export interface Hex { q: number; r: number }
export const hexKey = (h: Hex): string => `${h.q},${h.r}`;
export const sameHex = (a: Hex, b: Hex): boolean => a.q === b.q && a.r === b.r;

export function hexCenter(h: Hex, size = kHexSize): { x: number; y: number } {
  return { x: size * kSqrt3 * (h.q + h.r / 2), y: size * 1.5 * h.r };
}

/** The hex whose cell contains the world point. */
export function worldToHex(x: number, y: number, size = kHexSize): Hex {
  const qf = ((kSqrt3 / 3) * x - y / 3) / size;
  const rf = ((2 / 3) * y) / size;
  let q = Math.round(qf), r = Math.round(rf);
  const s = Math.round(-qf - rf);
  const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - (-qf - rf));
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };   // adding 0 turns -0 into 0
}

/** The corners of a hex, for drawing. */
export function hexCorners(h: Hex, size = kHexSize): { x: number; y: number }[] {
  const c = hexCenter(h, size);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; ++i) {
    const a = (Math.PI / 180) * (60 * i - 30);
    out.push({ x: c.x + size * Math.cos(a), y: c.y + size * Math.sin(a) });
  }
  return out;
}

export function hexDistance(a: Hex, b: Hex): number {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const kDirs: Hex[] = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];

/** Every hex of a room whose centre lies at least `margin` inside the walls. Row by row, left to right. `wallRows` (director Dec 8) adds the extra row against the top and bottom walls. */
export function roomHexes(arenaW: number, arenaH: number, margin: number, size = kHexSize, wallRows = false): Hex[] {
  const hx = arenaW * 0.5 - margin, hy = arenaH * 0.5 - (wallRows ? kWallRowGap : margin);
  const out: Hex[] = [];
  const rMax = Math.ceil(hy / (size * 1.5)) + 1;
  for (let r = -rMax; r <= rMax; ++r) {
    const qMin = Math.floor(-hx / (size * kSqrt3) - r / 2) - 1, qMax = Math.ceil(hx / (size * kSqrt3) - r / 2) + 1;
    for (let q = qMin; q <= qMax; ++q) {
      const c = hexCenter({ q, r }, size);
      if (Math.abs(c.x) <= hx && Math.abs(c.y) <= hy) out.push({ q, r });
    }
  }
  return out;
}

/** The party's third of the room: the hexes nearest the door it came through (0 North, 1 East, 2 South, 3 West; -1 none = West). */
/** `extraRow` (the laboratory's switch) deepens a North or South zone by one row of hexes. */
export function partyZone(entryDoor: number, arenaW: number, arenaH: number, margin: number, size = kHexSize, extraRow = false): Hex[] {
  const wx = arenaW / 3, wy = arenaH / 3 + (extraRow ? size * 1.5 : 0);
  // Entering from the top or bottom the zone also holds the extra row against that wall.
  return roomHexes(arenaW, arenaH, margin, size, entryDoor === 0 || entryDoor === 2).filter((h) => {
    const c = hexCenter(h, size);
    switch (entryDoor) {
      case 0: return c.y <= -arenaH / 2 + wy;
      case 1: return c.x >= arenaW / 2 - wx;
      case 2: return c.y >= arenaH / 2 - wy;
      default: return c.x <= -arenaW / 2 + wx;
    }
  });
}

/** The free hex nearest the point among `allowed` (ties: first listed), or undefined when none is free. */
export function nearestFreeHex(x: number, y: number, allowed: readonly Hex[], taken: ReadonlySet<string>, size = kHexSize): Hex | undefined {
  let best: Hex | undefined, bd = Infinity;
  for (const h of allowed) {
    if (taken.has(hexKey(h))) continue;
    const c = hexCenter(h, size);
    const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d < bd - 1e-9) { bd = d; best = h; }
  }
  return best;
}

export function hexNeighbours(h: Hex): Hex[] { return kDirs.map((d) => ({ q: h.q + d.q, r: h.r + d.r })); }
