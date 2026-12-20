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
}

export const kDungeons: readonly Dungeon[] = (DungeonData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), themeId: Number(r.ThemeId),
  melee: String(r.Melee), heavy: String(r.Heavy), ranged: String(r.Ranged), support: String(r.Support), flanker: String(r.Flanker ?? ''),
  boss: String(r.Boss), bossMinions: Array.isArray(r.BossMinions) ? r.BossMinions.map(String) : String(r.BossMinions).split('|'),
  floors: Number(r.Floors),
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
