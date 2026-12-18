import Phaser from 'phaser';
import { artKeys, kThemes } from '../ui/roomTheme';
import { enemyKoTextureKey, enemyTextureKey, heroFaceKey, heroKoTextureKey, heroTextureKey, kEnemyKoNames, kEnemySpriteNames, kHeroKoClasses, kHeroSpriteClasses, kPromotedLooks, kSpiritTextures, sideArt, spiritTextureKey } from './heroMotion';
import { goblinFrames } from './unitView';
import { kExecuteStrips, kShieldStrips, kSearingStrips, kArcaneStrips, kLeapStrips, kBasicClassFx, kBasicProjectiles, kDuelistStrips } from './executeFxAssets';

/** Loads what exists of the optional art and music (public/assets/vendor, copied by `npm run assets`), then starts the run scene.
 *  Missing files are skipped: the goblin falls back to a cube and the game plays silent. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const w = this.scale.width, h = this.scale.height;
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear().fillStyle(0xdcae5a, 1).fillRect(w * 0.3, h * 0.5 - 4, w * 0.4 * p, 8);
    });
    this.load.on('loaderror', (f: Phaser.Loader.File) => console.info(`optional asset missing: ${f.src}`));
    const base = `${import.meta.env.BASE_URL}assets/vendor/`;
    for (const frames of Object.values(goblinFrames)) {
      for (const f of frames) this.load.image(`gob_${f}`, `${base}goblin_grunt/${f}.png`);
    }
    for (const cls of kHeroSpriteClasses) {
      this.load.image(heroTextureKey(cls), `${import.meta.env.BASE_URL}assets/heroes/${cls.toLowerCase()}_sprite.png`);
    }
    for (const cls of kHeroKoClasses) this.load.image(heroKoTextureKey(cls), `${import.meta.env.BASE_URL}assets/heroes/${cls.toLowerCase()}_ko.png`);
    for (const look of kPromotedLooks) {   // a promoted hero's own art: sprite and KO for each side, and a face
      for (const art of [sideArt(look, false), sideArt(look, true)]) {
        const side = art.slice(look.art.length);   // _left / _right
        this.load.image(heroTextureKey(art), `${import.meta.env.BASE_URL}assets/heroes/${look.art}_sprite${side}.png`);
        this.load.image(heroKoTextureKey(art), `${import.meta.env.BASE_URL}assets/heroes/${look.art}_ko${side}.png`);
      }
      this.load.image(heroFaceKey(look.art), `${import.meta.env.BASE_URL}assets/heroes/${look.art}_face.webp`);
    }
    for (const k of kSpiritTextures) this.load.image(spiritTextureKey(k === 'greater'), `${import.meta.env.BASE_URL}assets/heroes/spirit_${k}.png`);
    for (const cls of kHeroSpriteClasses) {   // every hero with a sprite has a face (the roster characters included)
      this.load.image(heroFaceKey(cls), `${import.meta.env.BASE_URL}assets/heroes/${cls.toLowerCase()}_face.webp`);
    }
    // Room tile sets: key cave_floor_a -> assets/env/cave/floor_a.png.
    for (const t of kThemes) {
      if (!t.art) continue;
      for (const key of artKeys(t.art)) {
        const [set, ...rest] = key.split('_');
        this.load.image(key, `${import.meta.env.BASE_URL}assets/env/${set}/${rest.join('_')}.png`);
      }
    }
    for (const k of ['closed', 'open']) this.load.image(`chest_${k}`, `${import.meta.env.BASE_URL}assets/env/chest/${k}.png`);
    for (const k of ['closed', 'open']) this.load.image(`chest_copper_${k}`, `${import.meta.env.BASE_URL}assets/env/chest/copper_${k}.png`);   // the copper chest: rank-up
    for (const k of ['closed', 'open']) this.load.image(`chest_silver_${k}`, `${import.meta.env.BASE_URL}assets/env/chest/silver_${k}.png`);   // the silver chest: Essence
    for (const k of ['crystal_idle', 'crystal_ready', 'crystal_charge']) this.load.image(`npc_${k}`, `${import.meta.env.BASE_URL}assets/npc/${k}.png`);   // the teleport crystal's three states
    this.load.spritesheet('fx_group_heal', `${import.meta.env.BASE_URL}assets/fx/group_heal.png`, { frameWidth: 384, frameHeight: 415 });   // the Priestess's Healing Chorus, 8 frames left to right, top to bottom
    this.load.spritesheet('fx_arcane_bloom', `${import.meta.env.BASE_URL}assets/fx/arcane_bloom.png`, { frameWidth: 384, frameHeight: 430 });   // Arcane Bloom, 8 frames left to right, top to bottom
    for (const e of [...kExecuteStrips, ...kShieldStrips, ...kSearingStrips, ...kArcaneStrips, ...kLeapStrips, ...kBasicClassFx.map((f) => f.strip)]) this.load.spritesheet(e.key, `${import.meta.env.BASE_URL}${e.file}`, { frameWidth: e.w, frameHeight: e.h });   // Execute: reticle, slash(es) and ground effect, base and Blade Dance
    for (const p of kBasicProjectiles.values()) this.load.image(p.key, `${import.meta.env.BASE_URL}${p.file}`);   // roster basic-attack projectiles
    for (const k of ['goblin_shop', 'anvil']) this.load.image(`npc_${k}`, `${import.meta.env.BASE_URL}assets/npc/${k}.png`);   // the gold goblin shopkeeper (an NPC, never an enemy) and her anvil
    for (const name of kEnemySpriteNames) {
      this.load.image(enemyTextureKey(name), `${import.meta.env.BASE_URL}assets/enemies/${name.toLowerCase()}_sprite.png`);
    }
    for (const name of kEnemyKoNames) {
      this.load.image(enemyKoTextureKey(name), `${import.meta.env.BASE_URL}assets/enemies/${name.toLowerCase()}_ko.png`);
    }
  }

  create(): void {
    // Pixel sprites stay crisp when scaled up.
    for (const key of [...kHeroSpriteClasses.map(heroTextureKey), ...kHeroKoClasses.map(heroKoTextureKey), ...kSpiritTextures.map((k) => spiritTextureKey(k === 'greater')), ...kEnemySpriteNames.map(enemyTextureKey), ...kEnemyKoNames.map(enemyKoTextureKey), ...kPromotedLooks.flatMap((l) => [sideArt(l, false), sideArt(l, true)].flatMap((a) => [heroTextureKey(a), heroKoTextureKey(a)])), ...kDuelistStrips.map((e) => e.key)]) {
      if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    for (const k of ['chest_closed', 'chest_open', 'chest_silver_closed', 'chest_silver_open', 'chest_copper_closed', 'chest_copper_open', 'npc_goblin_shop', 'npc_anvil', 'npc_crystal_idle', 'npc_crystal_ready', 'npc_crystal_charge', 'fx_group_heal', 'fx_arcane_bloom', ...kExecuteStrips.map((e) => e.key), ...kShieldStrips.map((e) => e.key), ...kSearingStrips.map((e) => e.key), ...kArcaneStrips.map((e) => e.key), ...kLeapStrips.map((e) => e.key)]) if (this.textures.exists(k)) this.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.scene.start('Run');
  }
}
