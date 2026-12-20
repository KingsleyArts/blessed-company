import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { data } from '../core/combatTestKit';
import { kEnemySpriteNames } from '../game/heroMotion';

describe('enemy variants', () => {
  const variants = data.enemies.filter((e) => e.Base !== '');

  it('fight like their base', () => {
    expect(variants.length).toBeGreaterThanOrEqual(26);
    for (const v of variants) {
      const b = data.findEnemy(v.Base)!;
      const { Name, Base, DisplayName, Art, Notes, ...rest } = v as typeof v & { Notes?: string };
      expect(b, `${Name}: ${Base}`).toBeDefined();
      for (const [k, val] of Object.entries(rest)) expect(val, `${Name}.${k} (${DisplayName}, ${Art}, ${Notes ?? ''})`).toEqual(b[k as keyof typeof b]);
    }
  });

  it('have a sprite that is loaded and on disk', () => {
    for (const v of variants.filter((e) => e.Art !== 'Grunt')) {
      expect(kEnemySpriteNames as readonly string[], v.Name).toContain(v.Art);
      expect(existsSync(`public/assets/enemies/${v.Art.toLowerCase()}_sprite.png`), v.Art).toBe(true);
    }
  });
});
