import { describe, expect, it } from 'vitest';
import { hexCenter, hexDistance, hexKey, nearestFreeHex, partyZone, roomHexes, worldToHex } from './hexGrid';

describe('hex grid', () => {
  it('a hex centre maps back to its own hex and the corners stay inside it', () => {
    for (const h of roomHexes(2400, 1400, 150)) {
      const c = hexCenter(h);
      expect(worldToHex(c.x, c.y)).toEqual(h);
      expect(worldToHex(c.x + 20, c.y - 20)).toEqual(h);
    }
  });
  it('neighbouring hexes are one step apart', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 1, r: -1 })).toBe(1);
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
  });
  it('the room has a grid of hexes inside its walls', () => {
    const hs = roomHexes(2400, 1400, 150);
    expect(hs.length).toBeGreaterThan(60);
    for (const h of hs) { const c = hexCenter(h); expect(Math.abs(c.x)).toBeLessThanOrEqual(1050); expect(Math.abs(c.y)).toBeLessThanOrEqual(550); }
  });
  it('the party zone is the third of the room nearest the entry door, with room for a full party', () => {
    for (const door of [-1, 0, 1, 2, 3]) {
      const z = partyZone(door, 2400, 1400, 150);
      expect(z.length).toBeGreaterThanOrEqual(8);
      for (const h of z) {
        const c = hexCenter(h);
        if (door === 0) expect(c.y).toBeLessThanOrEqual(-700 + 1400 / 3);
        else if (door === 2) expect(c.y).toBeGreaterThanOrEqual(700 - 1400 / 3);
        else if (door === 1) expect(c.x).toBeGreaterThanOrEqual(1200 - 800);
        else expect(c.x).toBeLessThanOrEqual(-1200 + 800);
      }
    }
  });
  it('entering from the top or bottom adds the row against that wall; side doors do not', () => {
    const maxY = (door: number) => Math.max(...partyZone(door, 2400, 1400, 150).map((h) => Math.abs(hexCenter(h).y)));
    expect(maxY(0)).toBeGreaterThan(550);   // the wall row sits at about 660
    expect(maxY(2)).toBeGreaterThan(550);
    expect(maxY(1)).toBeLessThanOrEqual(550);
    expect(maxY(3)).toBeLessThanOrEqual(550);
    expect(partyZone(0, 2400, 1400, 150).some((h) => hexCenter(h).y < -600)).toBe(true);
    expect(partyZone(0, 2400, 1400, 150).some((h) => hexCenter(h).y > 600)).toBe(false);   // not the far wall
  });
  it('the nearest free hex skips taken ones', () => {
    const z = partyZone(3, 2400, 1400, 150);
    const first = nearestFreeHex(-800, 0, z, new Set())!;
    const second = nearestFreeHex(-800, 0, z, new Set([hexKey(first)]))!;
    expect(hexKey(second)).not.toBe(hexKey(first));
  });
});
