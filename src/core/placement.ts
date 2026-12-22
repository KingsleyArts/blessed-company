// Placement pressure (Dec 13 placement pass): what makes a room ask for more than "tank in front". Three parts, every number in
// data/PlacementData.csv (DRAFT, tuned in playtest):
//  - Flankers: some Grunts become Cutthroats, fast goblins that walk past the frontline for the backline (EnemyData TargetRule).
//  - Spawn patterns: the opening pack stands across the room (Front), on both of the party's flanks (Pincer), or anywhere (Scattered).
//  - Terrain hexes: Cover (less damage from ranged attackers), High Ground (a ranged unit reaches further), Embers (burn whoever stands there).
// Pure rules code: no Phaser imports.
import { PlacementData } from '../data/generated';
import { hexCenter, hexKey, type Hex } from './hexGrid';
import { Rng } from './rng';

const rows = PlacementData as readonly Record<string, unknown>[];
const val = (key: string, fallback: number): number => {
  const r = rows.find((x) => String(x.Key) === key);
  const v = r === undefined || String(r.Value).trim() === '' ? NaN : Number(r.Value);
  return Number.isFinite(v) ? v : fallback;
};

/** A value that must be above zero (a size, a share or a reach): zero, negative or blank falls back. */
const pos = (key: string, fallback: number): number => { const v = val(key, fallback); return v > 0 ? v : fallback; };

export const kPlacement = {
  flankerFromFloor: val('FlankerFromFloor', 2),
  flankerChance: val('FlankerChance', 0.35),
  flankerMaxPerRoom: val('FlankerMaxPerRoom', 2),
  flankerFrontlinePull: val('FlankerFrontlinePull', 0.25),
  spawnWeights: [val('SpawnFrontWeight', 50), val('SpawnPincerWeight', 30), val('SpawnScatterWeight', 20)] as const,   // Front, Pincer, Scattered
  pincerFromFloor: val('PincerFromFloor', 1),
  /** The one Training room with enemies on both flanks, so the warning is seen there (director Dec 19); stage 0 = none. */
  trainingPincerStage: val('TrainingPincerStage', 2),
  trainingPincerRoom: val('TrainingPincerRoom', 2),
  terrainRoomChance: val('TerrainRoomChance', 0.6),
  coverHexes: val('CoverHexes', 2),
  highGroundHexes: val('HighGroundHexes', 1),
  emberHexes: val('EmberHexes', 2),
  coverRangedReduction: val('CoverRangedReduction', 0.3),
  highGroundRangeBonus: val('HighGroundRangeBonus', 1),
  emberDamagePerSecond: val('EmberDamagePerSecond', 0.03),
  /** Hex mode (director Dec 8): how far inside the room's walls enemies stand and the hex grid ends (world units). */
  enemyEdgeMargin: pos('EnemyEdgeMargin', 150),
  /** The Brute's Crushing Blow: share of the target's max health it hits for, before defense (director Dec 8, PLACEHOLDER). */
  crushingBlowHealthShare: pos('CrushingBlowHealthShare', 0.25),
  /** Reach in whole hexes for units that shoot from a distance; any unit not listed reaches 1 (director Dec 8; Archer a placeholder). */
  hexReach: {
    Mage: pos('HexReachMage', 3), Priest: pos('HexReachPriest', 3), Summoner: pos('HexReachSummoner', 3),
    Archer: pos('HexReachArcher', 3), Shaman: pos('HexReachShaman', 2),
  } as Readonly<Record<string, number>>,
  /** Area radius in whole hexes by ability id; an ability not listed is 1. */
  abilityHexRadius: { SweepingCleave: pos('AbilityHexRadiusSweepingCleave', 2), ArrowTempest: pos('AbilityHexRadiusArrowTempest', 2), TitanCleave: pos('AbilityHexRadiusTitanCleave', 2), AegisDomain: pos('AbilityHexRadiusAegisDomain', 2), DivineSanctuary: pos('AbilityHexRadiusDivineSanctuary', 2), SuppressingVolley: pos('AbilityHexRadiusSuppressingVolley', 2), AstralConvergence: pos('AbilityHexRadiusAstralConvergence', 3), Meteorfall: pos('AbilityHexRadiusMeteorfall', 2), ManaSingularity: pos('AbilityHexRadiusManaSingularity', 3) } as Readonly<Record<string, number>>,
  /** Cast reach in whole hexes for abilities that reach past a plain swing (Execute 1: the adjacent ring). */
  abilityHexReach: { Execute: pos('AbilityHexReachExecute', 1) } as Readonly<Record<string, number>>,
};

export const kFlankerName = 'Cutthroat';
export const kGruntName = 'Grunt';

export enum SpawnPattern { Front = 0, Pincer = 1, Scattered = 2 }
export const spawnPatternName = (p: SpawnPattern): string => (p === SpawnPattern.Pincer ? 'Pincer' : p === SpawnPattern.Scattered ? 'Scattered' : 'Front');
/** One line for the placement banner: where the enemies stand. */
export const spawnPatternHint = (p: SpawnPattern): string =>
  p === SpawnPattern.Pincer ? 'Pincer: enemies on both flanks' : '';

export enum Terrain { Cover = 1, HighGround = 2, Embers = 3 }
export const terrainName = (t: Terrain): string => (t === Terrain.Cover ? 'Cover' : t === Terrain.HighGround ? 'High Ground' : 'Embers');
export const terrainHint = (t: Terrain): string =>
  t === Terrain.Cover ? `Cover: ${Math.round(kPlacement.coverRangedReduction * 100)}% less damage from ranged attacks`
    : t === Terrain.HighGround ? `High Ground: ranged heroes reach ${kPlacement.highGroundRangeBonus} hex further`
      : `Embers: lose ${Math.round(kPlacement.emberDamagePerSecond * 1000) / 10}% health a second`;

/** A room's own stream for the placement rolls, apart from the fight's combat stream (adding them changes no fight). */
const layoutRng = (fightSeed: bigint, salt: bigint): Rng => new Rng(BigInt.asUintN(64, fightSeed ^ salt));

/** Some Grunts of the opening pack become Cutthroats (never in Training, never on the boss floor's Champion fight). */
export function withFlankers(enemies: readonly string[], floor: number, fightSeed: bigint, training: boolean,
  melee: string = kGruntName, flanker: string = kFlankerName): string[] {
  if (training || flanker === '' || floor < kPlacement.flankerFromFloor || kPlacement.flankerMaxPerRoom <= 0) return [...enemies];
  const rng = layoutRng(fightSeed, 0x5f1a2c3b4d5e6f70n);
  let n = 0;
  return enemies.map((e) => {
    if (e !== melee || n >= kPlacement.flankerMaxPerRoom) return e;
    if (rng.nextDouble() >= kPlacement.flankerChance) return e;
    ++n;
    return flanker;
  });
}

/** The room's spawn pattern. Training and boss rooms (`plain`) keep the old spread, Scattered (RunFlow makes one Training room a Pincer). */
export function rollSpawnPattern(floor: number, fightSeed: bigint, plain: boolean): SpawnPattern {
  if (plain) return SpawnPattern.Scattered;
  const rng = layoutRng(fightSeed, 0x2b7e151628aed2a6n);
  const w = [...kPlacement.spawnWeights];
  if (floor < kPlacement.pincerFromFloor) w[SpawnPattern.Pincer] = 0;
  const total = w.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) return SpawnPattern.Front;
  let x = rng.nextDouble() * total;
  for (let i = 0; i < w.length; ++i) { x -= Math.max(0, w[i]); if (x < 0) return i as SpawnPattern; }
  return SpawnPattern.Front;
}

/** Room-local frame for an entry door (0 North, 1 East, 2 South, 3 West; -1 the default, West): `depth` 0 at the party's wall to 1 at
 *  the far wall, `side` -1..1 across. */
export function roomFrame(entryDoor: number, arenaW: number, arenaH: number): { toWorld: (depth: number, side: number) => { x: number; y: number }; depthOf: (x: number, y: number) => number } {
  const hw = arenaW * 0.5, hh = arenaH * 0.5;
  switch (entryDoor) {
    case 0: return { toWorld: (d, s) => ({ x: s * hw, y: -hh + d * arenaH }), depthOf: (_x, y) => (y + hh) / arenaH };
    case 1: return { toWorld: (d, s) => ({ x: hw - d * arenaW, y: s * hh }), depthOf: (x) => (hw - x) / arenaW };
    case 2: return { toWorld: (d, s) => ({ x: s * hw, y: hh - d * arenaH }), depthOf: (_x, y) => (hh - y) / arenaH };
    default: return { toWorld: (d, s) => ({ x: -hw + d * arenaW, y: s * hh }), depthOf: (x) => (x + hw) / arenaW };
  }
}

/** Where an enemy of the opening pack stands, by pattern; undefined for Scattered (the sim's random spot). `slot` is its place in the pack. */
export function patternSpot(p: SpawnPattern, slot: number, entryDoor: number, arenaW: number, arenaH: number, margin: number): { x: number; y: number } | undefined {
  if (p === SpawnPattern.Scattered) return undefined;
  const f = roomFrame(entryDoor, arenaW - 2 * margin, arenaH - 2 * margin);
  if (p === SpawnPattern.Pincer) {
    const flank = slot % 2 === 0 ? 1 : -1, row = Math.floor(slot / 2);
    return f.toWorld(0.42 + 0.14 * (row % 3), flank * (0.88 - 0.12 * Math.floor(row / 3)));
  }
  const lane = [0, 0.4, -0.4, 0.8, -0.8][slot % 5];
  return f.toWorld(Math.min(0.97, 0.8 + 0.1 * Math.floor(slot / 5)), lane);
}

/** A room's terrain hexes: Cover and High Ground among the party's hexes (toward the front of its third), Embers in the middle of
 *  the room; none in Training or boss rooms. Only the seed and the room decide them (not where units happen to stand), so a resumed
 *  run gets the same hexes; the run keeps units off Embers when it snaps them. */
export function rollTerrain(fightSeed: bigint, zone: readonly Hex[], grid: readonly Hex[], entryDoor: number, arenaW: number, arenaH: number,
  eligible: boolean): Map<string, Terrain> {
  const out = new Map<string, Terrain>();
  if (!eligible) return out;
  const rng = layoutRng(fightSeed, 0x6a09e667f3bcc908n);
  if (rng.nextDouble() >= kPlacement.terrainRoomChance) return out;
  const f = roomFrame(entryDoor, arenaW, arenaH);
  const depth = (h: Hex): number => { const c = hexCenter(h); return f.depthOf(c.x, c.y); };
  const inZone = new Set(zone.map(hexKey));
  const pick = (pool: Hex[], n: number, kind: Terrain): void => {
    const free = pool.filter((h) => !out.has(hexKey(h)));
    for (let i = 0; i < n && free.length > 0; ++i) {
      const k = Math.min(free.length - 1, Math.floor(rng.nextDouble() * free.length));
      out.set(hexKey(free[k]), kind);
      free.splice(k, 1);
    }
  };
  const front = zone.filter((h) => depth(h) >= 0.16);   // the front half of the party's third
  pick(front.length > 0 ? front : [...zone], kPlacement.coverHexes, Terrain.Cover);
  pick([...zone], kPlacement.highGroundHexes, Terrain.HighGround);
  const middle = grid.filter((h) => !inZone.has(hexKey(h)) && depth(h) >= 0.36 && depth(h) <= 0.62);
  pick(middle, kPlacement.emberHexes, Terrain.Embers);
  return out;
}
