// A dungeon is data (data/DungeonData.csv): which enemy row fills each role the floor generator deals in, and how the place looks.
// The floor generator, the combat rules and the expedition are the same everywhere. Pure rules code.
import { DungeonData } from '../data/generated';
import { EnemyType } from './floorGenerator';

export interface Dungeon {
  id: string; name: string; themeId: number;
  melee: string; heavy: string; ranged: string; support: string;
  /** Takes the place of some melee enemies ('' = this dungeon has none). */
  flanker: string;
  boss: string; bossMinions: readonly string[];
  /** Floors in an expedition here; the boss holds the last. */
  floors: number;
  /** Enemy health and damage here, on top of the floor growth and the game's enemy multiplier (balance pass, data/DungeonData.csv). */
  healthMult: number; damageMult: number;
  /** Enemy attack rate here, with each hit's damage divided by it: more, smaller hits for the same damage per second. */
  haste: number;
  /** Expedition XP paid here, as a multiple; and the hero level past which this dungeon pays no more XP (stops farming the early dungeons). */
  xpMult: number; xpLevelLimit: number;
}

/** A number cell, or `fallback` when the cell is missing or not a number (a deliberate 0 stays 0). */
const num = (v: unknown, fallback: number): number => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? fallback : Number(v));

export const kDungeons: readonly Dungeon[] = (DungeonData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), themeId: Number(r.ThemeId),
  melee: String(r.Melee), heavy: String(r.Heavy), ranged: String(r.Ranged), support: String(r.Support), flanker: String(r.Flanker ?? ''),
  boss: String(r.Boss), bossMinions: Array.isArray(r.BossMinions) ? r.BossMinions.map(String) : String(r.BossMinions).split('|'),
  floors: Number(r.Floors),
  healthMult: num(r.EnemyHealthMult, 1), damageMult: num(r.EnemyDamageMult, 1), haste: num(r.EnemyHaste, 1),
  xpMult: num(r.XpMult, 1), xpLevelLimit: num(r.XpLevelLimit, 10),
}));
/** Where Training and every expedition without another choice take place. */
export const kHomeDungeon: Dungeon = kDungeons[0];
export const dungeonById = (id: string): Dungeon => kDungeons.find((d) => d.id === id) ?? kHomeDungeon;

/** The enemy row that fills the generator's role in this dungeon. */
export function dungeonEnemy(d: Dungeon, type: EnemyType): string {
  switch (type) {
    case EnemyType.Grunt: return d.melee;
    case EnemyType.Brute: return d.heavy;
    case EnemyType.Archer: return d.ranged;
    case EnemyType.Shaman: return d.support;
  }
}

/** A list of first-dungeon enemy names (a laboratory encounter) as another dungeon fields it: the same roles, its own enemies. A
 *  dungeon with no flanker sends its melee enemy in the flanker's place. */
export function dungeonCast(d: Dungeon, names: readonly string[]): string[] {
  if (d.id === kHomeDungeon.id) return [...names];
  const h = kHomeDungeon;
  const cast = new Map([[h.melee, d.melee], [h.heavy, d.heavy], [h.ranged, d.ranged], [h.support, d.support], [h.boss, d.boss], [h.flanker || 'Cutthroat', d.flanker || d.melee]]);
  return names.map((n) => cast.get(n) ?? n);
}
