import { kCharacterIds } from '../core/characters';
import { EnemyData } from '../data/generated';
// Code-only hero animation (director, Nov 20: "step 1" of the cut-scope animation plan). The chibi sprite is the only drawn frame; the
// motion that makes it read as acting comes from small offsets, tints and turns computed here: an idle bob, a hop while walking, a lunge
// toward the target when a hit lands, a white flash and a knock-back when hit, a gold glow while casting, a red pulse when weak, lying
// down grey when knocked out, and victory hops. Pure maths so it can be tested; unitView applies the result to the sprite.

/** Tuning, in world units (uu) and seconds. */
export const kHeroMotion = {
  /** Sprite size: world units per sprite pixel. A 72 px sprite stands about as tall as the old sphere plus a head. */
  uuPerPx: 3.6,
  bobUu: 4, bobHz: 0.8,
  hopUu: 16, hopHz: 3.5,
  lungeUu: 45, lungeSeconds: 0.22,
  knockUu: 14, knockSeconds: 0.16,
  flashSeconds: 0.09,
  castHopUu: 10, castSeconds: 0.35,
  /** Below this share of max HP the hero pulses red and sags (the "weak" pose, in code). */
  weakFraction: 0.25,
  koSeconds: 0.3,
  victoryHopUu: 22, victoryHz: 1.6,
};

/** Sprite pixels to sink a hero's picture below its foot point, for sprites whose feet are not at the bottom edge (the Warrior's sword
 *  tip hangs about 6 px below his boots, so he floated above his shadow). */
export const kHeroFootDropPx: Record<string, number> = { Warrior: 6 };

/** Testing-only sprite sizes from the pause menu's tuning panel (Sprites tab): an overall multiplier for the party and for enemies, and
 *  one per unit name. 1 everywhere = the shipped sizes. Saved with the other tuning values until the director locks them in. */
/** An enemy's drawn size: its SpriteSize in data/EnemyData.csv (the lab's baseline button writes it), else that of the enemy it is built on. */
const enemyRows = EnemyData as readonly Record<string, unknown>[];
const rowSize = (name: string, depth = 0): number | undefined => {
  const r = enemyRows.find((x) => String(x.Name) === name);
  const own = r === undefined ? 0 : Number(r.SpriteSize);
  return own > 0 ? own : r !== undefined && depth < 4 && String(r.Base ?? '') !== '' ? rowSize(String(r.Base), depth + 1) : undefined;
};
const kEnemySizes: Readonly<Record<string, number>> = Object.fromEntries(enemyRows.flatMap((r) => { const s = rowSize(String(r.Name)); return s === undefined ? [] : [[String(r.Name), s]]; }));
export const spriteSizes = { party: 1, enemy: 1, unit: { Warrior: 1.3, Mage: 1.05, Assassin: 1.1, Barbarian: 1.25, ...kEnemySizes } as Record<string, number> };
/** The shipped unit sizes (director Nov 30 playtest), kept apart because the testing menu overwrites spriteSizes.unit. */
export const kShippedUnitSizes: Readonly<Record<string, number>> = { ...spriteSizes.unit };
export const unitSpriteSize = (name: string): number => spriteSizes.unit[name] ?? 1;
/** A boss stands this much larger than its sprite's normal size (the Goblin Champion). */
export const kBossSpriteScale = 1.5;

/** What happened to one hero recently, as clocks counting up since each event (99 = long ago). */
export interface HeroFx {
  lunge: number; lungeDir: number;
  knock: number; knockDir: number;
  flash: number;
  cast: number;
  /** Time since the hero was knocked out (99 while alive is fine; it is read only when dead). */
  ko: number;
}

export const newHeroFx = (): HeroFx => ({ lunge: 99, lungeDir: 1, knock: 99, knockDir: -1, flash: 99, cast: 99, ko: 99 });

export interface HeroPose {
  /** Offsets in world units: x along the room, lift up from the floor. */
  dx: number;
  lift: number;
  /** Vertical squash (1 = none). */
  scaleY: number;
  /** Degrees; a knocked-out hero lies down. */
  angle: number;
  /** 'flash' draws the sprite solid white. */
  tint: number;
  flash: boolean;
  alpha: number;
}

export interface HeroState {
  time: number;
  alive: boolean;
  moving: boolean;
  /** Casting or winding up an ability or heal. */
  casting: boolean;
  hpFraction: number;
  won: boolean;
  faceRight: boolean;
}

const pulse = (age: number, len: number): number => (age >= 0 && age < len ? Math.sin((Math.PI * age) / len) : 0);
const mixColor = (a: number, b: number, t: number): number => {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

export function heroPose(s: HeroState, fx: HeroFx, m = kHeroMotion): HeroPose {
  if (!s.alive) {
    const k = Math.min(1, Math.max(0, fx.ko / m.koSeconds));
    return { dx: 0, lift: 0, scaleY: 1, angle: (s.faceRight ? -90 : 90) * k, tint: 0x7a7a86, flash: false, alpha: 1 - 0.2 * k };
  }
  let lift = 0;
  if (s.won) lift = m.victoryHopUu * Math.abs(Math.sin(Math.PI * m.victoryHz * s.time));
  else if (s.moving) lift = m.hopUu * Math.abs(Math.sin(Math.PI * m.hopHz * s.time));
  else lift = m.bobUu * (0.5 + 0.5 * Math.sin(2 * Math.PI * m.bobHz * s.time));
  lift += m.castHopUu * pulse(fx.cast, m.castSeconds);
  const dx = m.lungeUu * pulse(fx.lunge, m.lungeSeconds) * fx.lungeDir + m.knockUu * pulse(fx.knock, m.knockSeconds) * fx.knockDir;
  const weak = s.hpFraction < m.weakFraction;
  let tint = 0xffffff;
  if (s.casting) tint = mixColor(0xffffff, 0xffe27a, 0.35 + 0.25 * Math.sin(2 * Math.PI * 3 * s.time));
  else if (weak) tint = mixColor(0xffffff, 0xff6a6a, 0.3 + 0.3 * Math.sin(2 * Math.PI * 1.5 * s.time));
  return { dx, lift, scaleY: weak && !s.won ? 0.9 : 1, angle: 0, tint, flash: fx.flash < m.flashSeconds, alpha: 1 };
}

/** Enemies drawn as one still pixel sprite (director's art, Nov 20). The Grunt keeps its animated sprite set. The art faces right. */
export const kEnemySpriteNames = ['Archer', 'Brute', 'Shaman', 'Champion',
  // the later dungeons' enemies (director's lineups, Dec 20; cut by art/enemies/slice_lineups.py). No knocked-out art yet: they tip over.
  'DireWolf', 'GiantSpider', 'ForestTreant', 'FaeSpirit', 'AncientTreant',
  'SkeletonWarrior', 'SkeletonArcher', 'Revenant', 'Necromancer', 'Lich',
  'AnimatedArmor', 'ArcaneSentinel', 'FlameElemental', 'RunicConstruct', 'ArcaneGuardian',
  'KoboldWarrior', 'KoboldSorcerer', 'DragonkinKnight', 'Drake', 'AncientDragon',
  'ReefRaider', 'NagaArcher', 'SpinedCrab', 'TideSinger', 'Hydra'] as const;
export const enemyTextureKey = (name: string): string => `enemy_${name}`;
/** Knocked-out sprites for the still enemies (director's sheet, Nov 22); they replace the code-only tip-over. The Grunt keeps its animated Dead clip. */
export const kEnemyKoNames = ['Archer', 'Brute', 'Shaman', 'Champion'] as const;
export const enemyKoTextureKey = (name: string): string => `enemy_ko_${name}`;
/** The way each knocked-out sprite is drawn, which sets the flip so the corpse falls the way its unit was facing (a corpse keeps its side). */
export const kEnemyKoFacesLeft: Record<string, boolean> = { Archer: true, Shaman: true, Brute: false, Champion: false };

/** The heroes that have a combat sprite (all six since the Barbarian and Summoner came online, Nov 21). */
export const kHeroSpriteClasses: readonly string[] = ['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', ...kCharacterIds];   // + the 20 roster characters (Dec 9)
export const heroTextureKey = (cls: string): string => `hero_${cls}`;
/** Heroes with a knocked-out sprite (the director's sheets, Nov 21; Warrior, Mage and Priest Dec 5): it replaces the code-only tip-over.
 *  All are drawn facing right, as the standing sprites are. */
export const kHeroKoClasses: readonly string[] = ['Warrior', 'Mage', 'Priest', 'Barbarian', 'Assassin', 'Summoner', ...kCharacterIds];
export const heroKoTextureKey = (cls: string): string => `hero_ko_${cls}`;
/** Hero KO sprites drawn facing LEFT (head on the left). Every other hero KO is drawn facing right; this sets the flip so the body falls the way the
 *  hero was facing. Empty: every roster KO is head-right since Dec 9 (head-left art is mirrored in the file instead). */
export const kHeroKoFacesLeft: Readonly<Record<string, boolean>> = {};
/** The Summoner's spirits: the standard (weapon) spirit and the greater spirit. */
export const kSpiritTextures = ['standard', 'greater'] as const;
export const spiritTextureKey = (greater: boolean): string => (greater ? 'spirit_greater' : 'spirit_standard');
/** Which way the chibi art (heroes and the still enemies) faces as drawn. It faces right (director, Nov 20: with `true` the heroes attacked with their backs turned),
 *  so it is mirrored only when the hero looks left. */
export const kSpriteFacesLeft = false;
/** A roster hero's own look once promoted to a class. The art is asymmetrical: a left and a right picture, never flipped. `footLeft` and
 *  `footRight` are where the middle of the feet sits across each standing picture (0 to 1), since the drawn blade pushes it off centre. */
export interface PromotedLook { hero: string; path: string; art: string; footLeft: number; footRight: number }
export const kPromotedLooks: readonly PromotedLook[] = [
  { hero: 'rog_01', path: 'Duelist', art: 'rog_01_duelist', footLeft: 60.5 / 106, footRight: 43.5 / 103 },
];
export const promotedLook = (hero: string, path: string): PromotedLook | undefined => kPromotedLooks.find((l) => l.hero === hero && l.path === path);
/** The name a hero's art files go by (`path` is the advanced class it was promoted to, '' before promotion). */
export const heroArtId = (hero: string, path: string): string => promotedLook(hero, path)?.art ?? hero;
/** One side of a promoted look: the suffix of its sprite and KO textures and files. */
export const sideArt = (look: PromotedLook, faceRight: boolean): string => `${look.art}_${faceRight ? 'right' : 'left'}`;
/** A hero's portrait (256 px face from their character sheet), shown in the in-run HUD. */
export const heroFaceKey = (cls: string): string => `hero_face_${cls}`;
