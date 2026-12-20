import { describe, expect, it } from 'vitest';
import { kDungeons } from '../core/dungeon';
import { kThemes } from './roomTheme';

describe('dungeon looks', () => {
  it('every dungeon names a room look that exists', () => {
    for (const d of kDungeons) expect(kThemes[d.themeId], d.id).toBeDefined();
  });
});
