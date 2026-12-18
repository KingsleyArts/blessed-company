import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heroArtId, kPromotedLooks, promotedLook, sideArt } from './heroMotion';

describe('promoted hero art', () => {
  it('is used only by Nadira promoted to Duelist', () => {
    expect(heroArtId('rog_01', 'Duelist')).toBe('rog_01_duelist');
    for (const [hero, path] of [['rog_01', ''], ['rog_01', 'Assassin'], ['rog_02', 'Duelist'], ['Assassin', '']]) {
      expect(heroArtId(hero, path), `${hero} ${path}`).toBe(hero);
      expect(promotedLook(hero, path)).toBeUndefined();
    }
  });

  it('picks the picture for the way she faces', () => {
    const look = promotedLook('rog_01', 'Duelist')!;
    expect(sideArt(look, true)).toBe('rog_01_duelist_right');
    expect(sideArt(look, false)).toBe('rog_01_duelist_left');
  });

  it('has every file, and its standing pictures are anchored under the feet', () => {
    for (const look of kPromotedLooks) {
      for (const f of ['face.webp', 'art.webp', 'ko_left.png', 'ko_right.png']) expect(existsSync(`public/assets/heroes/${look.art}_${f}`), f).toBe(true);
      // The blade reaches forward, so the feet are behind the middle of the picture: right of it facing left, left of it facing right.
      const width = (side: string): number => readFileSync(`public/assets/heroes/${look.art}_sprite_${side}.png`).readUInt32BE(16);
      expect(look.footLeft * width('left')).toBeCloseTo(60.5);
      expect(look.footRight * width('right')).toBeCloseTo(43.5);
    }
  });
});
