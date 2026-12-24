import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { data } from '../core/combatTestKit';
import { kEnemySpriteNames } from '../game/heroMotion';

/** Variants whose special differs from their base's: their own attack, or none where the base has one (the Goblin Shaman's War Chant). */
/** Variants with numbers of their own too (Dragon's Sanctum, director Dec 23). */
const kOwnStats = ['KoboldWarrior', 'KoboldSorcerer', 'DragonkinKnight', 'Drake', 'AncientDragon'];
const kOwnSpecial = ['DireWolf', 'GiantSpider', 'ForestTreant', 'FaeSpirit', 'AncientTreant', 'Necromancer', 'TideSinger', 'RunicConstruct'];

describe('enemy variants', () => {
  const variants = data.enemies.filter((e) => e.Base !== '');

  it('fight like their base, apart from their special attack', () => {
    expect(variants.length).toBeGreaterThanOrEqual(26);
    for (const v of variants.filter((e) => !kOwnStats.includes(e.Name))) {
      const b = data.findEnemy(v.Base)!;
      const { Name, Base, DisplayName, Art, Notes, ...rest } = v as typeof v & { Notes?: string };
      expect(b, `${Name}: ${Base}`).toBeDefined();
      // Specials are each dungeon's own (director Dec 23); everything else still matches the base.
      const special = kOwnSpecial.includes(Name) ? ['AbilityId', 'ExtraAbilityIds'] : [];
      for (const [k, val] of Object.entries(rest)) if (!special.includes(k)) expect(val, `${Name}.${k} (${DisplayName}, ${Art}, ${Notes ?? ''})`).toEqual(b[k as keyof typeof b]);
    }
  });

  it('have a sprite that is loaded and on disk', () => {
    for (const v of variants.filter((e) => e.Art !== 'Grunt')) {
      expect(kEnemySpriteNames as readonly string[], v.Name).toContain(v.Art);
      expect(existsSync(`public/assets/enemies/${v.Art.toLowerCase()}_sprite.png`), v.Art).toBe(true);
    }
  });
});
