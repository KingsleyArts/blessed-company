// FloorGenerator port (FloorGenerator.h/.cpp). Floors are a grid of rooms joined by N/E/S/W doors. Same operation order as
// the C++ so equal seeds give identical floors (golden fixtures in spec-tests/core). Pure rules code: no Phaser imports.
import { Rng, floorSeed as floorSeedOf } from './rng';

export { Rng, floorSeed } from './rng';

// ---------------------------------------------------------------- Types
// Rest is RETIRED (never generated); the value stays so Boss and Exit keep their numbers.
export enum RoomType { Combat = 0, Elite = 1, Treasure = 2, Rest = 3, Boss = 4, Exit = 5, Shop = 6 }
export const kRoomTypeCount = 7;
export const kRollableRoomTypes = 3; // Combat, Elite, Treasure

/** What a room pays for clearing it (beta phase 2, director Dec 7): the door shows it before the party goes in. Elite is a separate modifier on a combat room. */
export type Reward = 'gold' | 'essence' | 'gear' | 'recovery' | 'shop';

export enum EnemyType { Grunt = 0, Brute = 1, Archer = 2, Shaman = 3 }
export const kEnemyTypeCount = 4;

export interface EnemyPack {
  size: number;
  counts: [number, number, number, number]; // indexed by EnemyType; sums to size
}
export const emptyPack = (): EnemyPack => ({ size: 0, counts: [0, 0, 0, 0] });

/** gy grows DOWN the screen: North is gy-1, South is gy+1, East is gx+1, West is gx-1. */
export enum Dir { North = 0, East = 1, South = 2, West = 3 }
export const kDirCount = 4;
export const dirDx = (d: Dir): number => (d === Dir.East ? 1 : d === Dir.West ? -1 : 0);
export const dirDy = (d: Dir): number => (d === Dir.South ? 1 : d === Dir.North ? -1 : 0);
export const oppositeDir = (d: Dir): Dir => ((d + 2) % kDirCount) as Dir;
export const dirName = (d: Dir): string => ['North', 'East', 'South', 'West'][d] ?? '?';

export interface Node {
  id: number;
  gx: number;
  gy: number;
  type: RoomType;
  door: [number, number, number, number]; // neighbour room id behind the N/E/S/W door, -1 = wall
  next: number[]; // ALL adjacent room ids (the doors, in N,E,S,W order)
  pack: EnemyPack;
  hasReinforcements: boolean;
  reinforcements: EnemyPack;
  hasCrystal: boolean;
  revealed: boolean; // VISITED
  known: boolean; // drawn on the map: visited rooms and every room next to a visited room
  isStart: boolean;
  shape: number; // bit d set (1 << Dir) when the room has a door in direction d
  isDeadEnd: boolean;
  /** Route position: 1 for the start room, one more for each room deeper. */
  depth: number;
  /** The room this one is entered from (-1 for the start). Its door is locked behind the party. */
  parent: number;
  /** The first door (Dir) the party can come in by, a wall once inside; -1 for the start room. */
  /** True once the room can no longer be reached (a branch the party did not take): its data is dropped and it is left out of `Floor.live`. */
  pruned?: boolean;
  entryDir: number;
  /** Every room one step shallower with a door into this one (a room can be reached from two doors of the layer before it). */
  parents: number[];
  /** Every door (Dir) that leads back to those rooms: all of them are walls once the party is inside. */
  backDirs: number[];
  /** A Treasure room whose chest is silver (an Essence pick) instead of gold (a weapon or armor upgrade); director Nov 29. */
  silver?: boolean;
  /** What clearing this room pays (undefined for the boss, exit and old saves: they pay as before). Essence rooms with `copper` set offer a rank-up. Recovery rooms are type Rest. */
  reward?: Reward;
  /** A Treasure room whose chest is copper: it opens a rank-up window on Essences the party already owns (director Nov 29). */
  copper?: boolean;
}

export interface Floor {
  number: number;
  seed: bigint; // map-stream seed used for this floor
  isBoss: boolean;
  scaling: number;
  nodes: Node[]; // node id == index; ids are row-major (gy, then gx)
  cols: number;
  rows: number;
  startNode: number;
  crystalNode: number;
  crystalRequiresBossKill: boolean;
  totalEnemies: number;
  killQuota: number;
  roomRoll: number;
  usedFallbackLayout: boolean;
  isTutorial: boolean;
  /** Rooms on every route, start to the last room (the crystal room). */
  routeLength: number;
  /** Ids of the rooms that can still matter (visited, or reachable from the party's room); set by pruneFloor, absent until then. */
  live?: number[];
}

export const kShapeCount = 13;
export const kDirBit = (d: Dir): number => 1 << d;
export const kShapeMasks: readonly number[] = [
  0b1111,
  0b1001, 0b0011, 0b1100, 0b0110, // corners
  0b1011, 0b1110, 0b1101, 0b0111, // three-ways
  0b0001, 0b0010, 0b0100, 0b1000, // dead ends
];
export const kNonDeadEndShapeCount = 9;
export const shapeOpenCount = (mask: number): number => {
  let c = 0;
  for (; mask; mask >>= 1) c += mask & 1;
  return c;
};
export const isValidShapeMask = (mask: number): boolean => kShapeMasks.includes(mask);

// ---------------------------------------------------------------- Config
export interface WeightTier {
  maxFloor: number; // tier applies while floor <= maxFloor
  weights: [number, number, number]; // Combat, Elite, Treasure (raw; normalized at use)
}

export interface Config {
  bossInterval: number;
  scalePerFloor: number;
  bossSpike: number;
  roomCountMin: number;
  roomCountMax: number;
  layoutAttempts: number;
  eliteMaxFraction: number;
  eliteMinFloor: number;
  hasPriest: boolean;
  weightTiers: WeightTier[];
  /** Raw weights for a fighting room's reward: gold, essence, gear, recovery (recovery only where it is allowed). */
  rewardWeights: [number, number, number, number];
  packSizeMin: number[]; // indexed by RoomType
  packSizeMax: number[];
  enemyWeights: number[]; // indexed by EnemyType
  tutorialFloor: number;
  tutorialCrystalMaxDistance: number;
  tutorialRoomCountMin: number;
  tutorialRoomCountMax: number;
  tutorialPackMin: number;
  tutorialPackMax: number;
  combatReinforcementChance: number;
  reinforcementSize: number;
  /** Every Nth floor (not a boss floor) turns one far Combat room into the gold goblin's Shop; 0 = never (the default, so the rule sweeps never see one). */
  shopEvery: number;
  /** Share of Treasure rooms holding a silver chest (Essence); 0 = none (the default). Chosen from the floor seed without touching the map stream. */
  silverShare: number;
  /** Share of the non-silver Treasure rooms holding a copper chest (rank-up). */
  copperShare: number;
  /** Director Nov 29 (Hades pacing): chests are scheduled, not rolled. Rolled Treasure rooms become Combat; each non-boss floor gets silver (new Essence), copper (rank-up) and gold (gear) chests at set depths (no silver on a Shop floor). */
  chestSchedule: boolean;
}

const INT_MAX = 2147483647;

/** Beta: every floor has this many main rooms (the debug menu's Rooms tab changes it for a session). */
export const kRoomsPerFloor = 8;

export function defaultConfig(): Config {
  return {
    bossInterval: 10,
    scalePerFloor: 0.08,
    bossSpike: 1.5,
    roomCountMin: kRoomsPerFloor,
    roomCountMax: kRoomsPerFloor,
    layoutAttempts: 200,
    eliteMaxFraction: 0.2,
    eliteMinFloor: 3,
    hasPriest: false,
    weightTiers: [
      { maxFloor: 2, weights: [55, 10, 15] },
      { maxFloor: INT_MAX, weights: [45, 20, 10] },
    ],
    rewardWeights: [35, 25, 20, 0],
    packSizeMin: [2, 4, 0, 0, 5, 0, 0],
    packSizeMax: [4, 5, 0, 0, 5, 0, 0],
    enemyWeights: [40, 20, 25, 15],
    tutorialFloor: 1,
    tutorialCrystalMaxDistance: 2,
    tutorialRoomCountMin: kRoomsPerFloor,
    tutorialRoomCountMax: kRoomsPerFloor,
    tutorialPackMin: 1,
    tutorialPackMax: 2,
    combatReinforcementChance: 0.3,
    reinforcementSize: 2,
    shopEvery: 0,
    silverShare: 0,
    copperShare: 0,
    chestSchedule: false,
  };
}

/** Default config with overrides (the C++ tests copy-and-modify Config). */
export const makeConfig = (over: Partial<Config> = {}): Config => ({ ...defaultConfig(), ...over });

/** The floor size rolls (testing builds tune them). Counts are main rooms; the generator adds dead-end side rooms on top. */
export interface FloorSize { min: number; max: number; tutorialMin: number; tutorialMax: number }
export const kFloorSizeLow = 1;
export const kFloorSizeHigh = 10;   // every room has two or more doors on, so a floor holds about two to the power of this many rooms

export function floorSizeOf(c: Config): FloorSize {
  return { min: c.roomCountMin, max: c.roomCountMax, tutorialMin: c.tutorialRoomCountMin, tutorialMax: c.tutorialRoomCountMax };
}
export const defaultFloorSize = (): FloorSize => floorSizeOf(defaultConfig());

/** Whole numbers in range, each max at least its min. */
export function normalizeFloorSize(s: FloorSize): FloorSize {
  const c = (v: number): number => Math.min(kFloorSizeHigh, Math.max(kFloorSizeLow, Math.trunc(v)));
  const min = c(s.min);
  const tutorialMin = c(s.tutorialMin);
  return { min, max: Math.max(min, c(s.max)), tutorialMin, tutorialMax: Math.max(tutorialMin, c(s.tutorialMax)) };
}

export function withFloorSize(c: Config, s: FloorSize): Config {
  return { ...c, roomCountMin: s.min, roomCountMax: s.max, tutorialRoomCountMin: s.tutorialMin, tutorialRoomCountMax: s.tutorialMax };
}

// ---------------------------------------------------------------- Simple API
export function isBossFloor(floorNumber: number, cfg: Config = defaultConfig()): boolean {
  return cfg.bossInterval > 0 && floorNumber > 0 && floorNumber % cfg.bossInterval === 0;
}

export function scalingMultiplier(floorNumber: number, cfg: Config = defaultConfig()): number {
  const steps = floorNumber > 1 ? floorNumber - 1 : 0;
  let m = Math.pow(1 + cfg.scalePerFloor, steps);
  if (isBossFloor(floorNumber, cfg)) m *= cfg.bossSpike;
  return m;
}

export function normalizedRoomWeights(floorNumber: number, cfg: Config = defaultConfig()): [number, number, number] {
  const third = 100 / kRollableRoomTypes;
  if (cfg.weightTiers.length === 0) return [third, third, third];
  let tier = cfg.weightTiers[cfg.weightTiers.length - 1];
  for (const t of cfg.weightTiers) {
    if (floorNumber <= t.maxFloor) {
      tier = t;
      break;
    }
  }
  let sum = 0;
  for (const w of tier.weights) sum += w > 0 ? w : 0;
  if (sum <= 0) return [third, third, third];
  return tier.weights.map((x) => ((x > 0 ? x : 0) * 100) / sum) as [number, number, number];
}

// ---------------------------------------------------------------- Layout building
export function rollPack(rng: Rng, mix: ArrayLike<number>, size: number): EnemyPack {
  const p = emptyPack();
  p.size = size;
  for (let i = 0; i < size; i++) p.counts[rng.pickWeighted(mix, kEnemyTypeCount)] += 1;
  return p;
}

// ---------------------------------------------------------------- Helpers
export function doorDistances(floor: Floor, from: number): number[] {
  const n = floor.nodes.length;
  const dist: number[] = new Array<number>(n).fill(-1);
  if (from < 0 || from >= n) return dist;
  const queue = [from];
  dist[from] = 0;
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i];
    for (const v of floor.nodes[u].next) {
      if (v >= 0 && v < n && dist[v] < 0) {
        dist[v] = dist[u] + 1;
        queue.push(v);
      }
    }
  }
  return dist;
}

export function isReachable(floor: Floor, from: number, to: number): boolean {
  const n = floor.nodes.length;
  if (from < 0 || from >= n || to < 0 || to >= n) return false;
  return doorDistances(floor, from)[to] >= 0;
}

export function roomAt(floor: Floor, gx: number, gy: number): number {
  for (const n of floor.nodes) if (n.gx === gx && n.gy === gy) return n.id;
  return -1;
}

export function revealNeighbors(floor: Floor, nodeId: number): void {
  if (nodeId < 0 || nodeId >= floor.nodes.length) return;
  for (const nx of floor.nodes[nodeId].next) if (nx >= 0 && nx < floor.nodes.length) floor.nodes[nx].known = true;
}

/** Fog rule: entering a room marks it visited and known, and marks its neighbours known. */
export function revealNode(floor: Floor, nodeId: number): void {
  if (nodeId < 0 || nodeId >= floor.nodes.length) return;
  const n = floor.nodes[nodeId];
  n.revealed = true;
  n.known = true;
  revealNeighbors(floor, nodeId);
}

/** There is no way back, so every room the party can no longer reach is dead weight on a floor that can hold hundreds. Keeps the rooms
 *  below `from` and the ones already visited; the rest lose their data, their doors and their place on the map. Ids never change. */
export function pruneFloor(f: Floor, from: number): void {
  if (from < 0 || from >= f.nodes.length) return;
  const keep = new Set<number>();
  const stack = [from];
  while (stack.length) {
    const id = stack.pop()!;
    if (keep.has(id)) continue;
    keep.add(id);
    for (const c of f.nodes[id].next) stack.push(c);
  }
  for (const n of f.nodes) if (n.revealed) keep.add(n.id);
  const live: number[] = [];
  for (const n of f.nodes) {
    if (keep.has(n.id)) { live.push(n.id); continue; }
    n.pruned = true;
    n.known = false;
    n.next = [];
    n.door = [-1, -1, -1, -1];
    n.pack = emptyPack();
    n.reinforcements = emptyPack();
    n.hasReinforcements = false;
  }
  for (const id of live) {
    const n = f.nodes[id];
    for (let d = 0; d < 4; ++d) if (n.door[d] >= 0 && f.nodes[n.door[d]].pruned) n.door[d] = -1;
    n.next = n.next.filter((c) => !f.nodes[c].pruned);
  }
  f.live = live;
}

/** The rooms worth looking at: the live ones once the floor has been pruned, all of them before. */
export const liveIds = (f: Floor): readonly number[] => f.live ?? f.nodes.map((n) => n.id);

export const liveNodes = (f: Floor): readonly Node[] => (f.live ? f.live.map((i) => f.nodes[i]) : f.nodes);

/** Click-to-travel: shortest walk passing only through VISITED rooms; the final room may be known but unvisited. Ties broken N,E,S,W. */
export function findPath(floor: Floor, from: number, to: number): number[] {
  const n = floor.nodes.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return [];
  const dest = floor.nodes[to];
  if (!dest.known && !dest.revealed) return [];
  const prev: number[] = new Array<number>(n).fill(-2);
  const queue = [from];
  prev[from] = -1;
  for (let i = 0; i < queue.length && prev[to] === -2; i++) {
    const u = queue[i];
    for (const v of floor.nodes[u].next) {
      if (v < 0 || v >= n || prev[v] !== -2) continue;
      if (v !== to && !floor.nodes[v].revealed) continue;
      prev[v] = u;
      queue.push(v);
    }
  }
  if (prev[to] === -2) return [];
  const path: number[] = [];
  for (let v = to; v !== from; v = prev[v]) path.unshift(v);
  return path;
}

function newNode(): Node {
  return {
    id: 0, gx: 0, gy: 0, type: RoomType.Combat, door: [-1, -1, -1, -1], next: [], pack: emptyPack(),
    hasReinforcements: false, reinforcements: emptyPack(), hasCrystal: false, revealed: false, known: false,
    isStart: false, shape: 0, isDeadEnd: false, depth: 1, parent: -1, entryDir: -1, parents: [], backDirs: [],
  };
}

function newFloor(): Floor {
  return {
    number: 0, seed: 0n, isBoss: false, scaling: 1, nodes: [], cols: 0, rows: 0, startNode: 0, crystalNode: -1,
    crystalRequiresBossKill: false, totalEnemies: 0, killQuota: 0, roomRoll: 0, usedFallbackLayout: false,
    isTutorial: false, routeLength: 0,
  };
}

const kCornerOrThreeWay: readonly number[] = kShapeMasks.slice(1, 9);   // start room shapes: two adjacent doors or three
const kThreeDoorChance = 0.15;   // a room with a third door on

/** Beta route generator. Rooms form a tree: the start room, then every door leads to a different room one step deeper. Every room before the
 *  last layer has two or three doors on (one is never a choice) and one door back, which is a wall once the party is inside, so there is no
 *  way back. Once the room before the last is entered, every exit is a dead end holding the teleport crystal, whatever its room type. The
 *  floor grows with the doors (about two to the power of the rooms deep); only the route the party takes is ever entered.
 */
function buildRoute(f: Floor, rng: Rng, roomCount: number): void {
  const nodes: Node[] = [];
  const make = (parent: Node | undefined, dir: number): Node => {
    const n = newNode();
    n.id = nodes.length;
    if (parent) {
      const back = oppositeDir(dir as Dir);
      n.parent = parent.id;
      n.parents = [parent.id];
      n.depth = parent.depth + 1;
      n.entryDir = back;
      n.backDirs = [back];
      n.shape = kDirBit(back);
      n.gx = parent.gx + dirDx(dir as Dir);
      n.gy = parent.gy + dirDy(dir as Dir);
    }
    nodes.push(n);
    return n;
  };
  const start = make(undefined, 0);
  start.isStart = true;
  const startMask = roomCount <= 1 ? kDirBit(Dir.East) : kCornerOrThreeWay[rng.nextInt(0, kCornerOrThreeWay.length - 1)];
  start.shape = startMask;
  const queue: Node[] = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const n = queue[qi];
    if (n.depth >= roomCount) continue;
    let doors: number[];
    if (n.isStart) doors = [0, 1, 2, 3].filter((d) => (startMask >> d) & 1);
    else {
      const free = [0, 1, 2, 3].filter((d) => d !== n.entryDir);
      for (let i = free.length - 1; i > 0; --i) { const j = rng.nextInt(0, i); [free[i], free[j]] = [free[j], free[i]]; }
      doors = free.slice(0, rng.chance(kThreeDoorChance) ? 3 : 2).sort((x, y) => x - y);
    }
    for (const d of doors) {
      const c = make(n, d);
      n.door[d] = c.id;
      n.next.push(c.id);
      n.shape |= kDirBit(d as Dir);
      queue.push(c);
    }
  }
  for (const n of nodes) n.isDeadEnd = n.depth >= roomCount;
  // Grid positions are only a layout for drawing the room next door; shift them to start at zero.
  const minX = Math.min(...nodes.map((n) => n.gx)), minY = Math.min(...nodes.map((n) => n.gy));
  for (const n of nodes) { n.gx -= minX; n.gy -= minY; }
  f.cols = Math.max(...nodes.map((n) => n.gx)) + 1;
  f.rows = Math.max(...nodes.map((n) => n.gy)) + 1;
  f.nodes = nodes;
  f.startNode = start.id;
  f.routeLength = roomCount;
  revealNode(f, start.id);
}

// ---------------------------------------------------------------- generate
export function generate(runSeed: bigint | number, floorNumber: number, cfg: Config = defaultConfig()): Floor {
  const f = newFloor();
  f.number = floorNumber;
  f.seed = floorSeedOf(runSeed, floorNumber);
  f.isBoss = isBossFloor(floorNumber, cfg);
  f.scaling = scalingMultiplier(floorNumber, cfg);

  const rng = new Rng(f.seed); // map stream only

  if (f.isBoss) {
    // Boss floor: arena (start, door East) and the Exit room beyond it holding the crystal. No roll.
    const arena = newNode();
    arena.isStart = true;
    arena.shape = kDirBit(Dir.East);
    const exitRoom = newNode();
    exitRoom.id = 1;
    exitRoom.gx = 1;
    exitRoom.shape = kDirBit(Dir.West);
    exitRoom.depth = 2;
    exitRoom.parent = 0;
    exitRoom.entryDir = Dir.West;
    exitRoom.isDeadEnd = true;
    arena.door[Dir.East] = 1;
    arena.next.push(1);
    f.nodes = [arena, exitRoom];
    f.cols = 2;
    f.rows = 1;
    f.routeLength = 2;
    revealNode(f, 0);
    arena.type = RoomType.Boss;
    exitRoom.type = RoomType.Exit;
    exitRoom.hasCrystal = true;
    const bi = RoomType.Boss;
    const size = cfg.packSizeMax[bi] <= 0 ? 0 : rng.nextInt(cfg.packSizeMin[bi], cfg.packSizeMax[bi]);
    arena.pack = size > 0 ? rollPack(rng, cfg.enemyWeights, size) : emptyPack();
    f.crystalNode = exitRoom.id;
    f.crystalRequiresBossKill = true;
    f.totalEnemies = size;
    f.killQuota = 0;
    f.roomRoll = 0;
    return f;
  }

  const tutorial = cfg.tutorialFloor > 0 && floorNumber === cfg.tutorialFloor && !cfg.hasPriest;
  f.isTutorial = tutorial;

  // --- 1. Route: how many rooms deep, then the tree of doors
  const rollMin = Math.min(kFloorSizeHigh, Math.max(1, tutorial ? cfg.tutorialRoomCountMin : cfg.roomCountMin));
  const rollMax = Math.min(kFloorSizeHigh, Math.max(rollMin, tutorial ? cfg.tutorialRoomCountMax : cfg.roomCountMax));
  const roll = rng.nextInt(rollMin, rollMax);
  f.roomRoll = roll;
  buildRoute(f, rng, roll);
  const last = (n: Node): boolean => n.depth >= roll;
  for (const n of f.nodes) if (last(n)) n.hasCrystal = true;

  // --- 2. Room types. Rooms are typed shallow to deep, so a room knows its parent and the siblings before it.
  const weights = normalizedRoomWeights(floorNumber, cfg);
  const eliteCap = Math.max(1, Math.floor(cfg.eliteMaxFraction * roll + 1e-9));   // Elites along any one route
  const elitesAllowed = floorNumber >= cfg.eliteMinFloor && !tutorial;
  const routeElites: number[] = new Array<number>(f.nodes.length).fill(0);   // Elites on the route down to and including each room
  f.nodes[f.startNode].type = RoomType.Combat;
  for (const n of f.nodes) {
    if (n.isStart) { routeElites[n.id] = n.type === RoomType.Elite ? 1 : 0; continue; }
    const parent = f.nodes[n.parent];
    const sibs = parent.next.map((id) => f.nodes[id]);
    const before = sibs.slice(0, sibs.indexOf(n));
    let t = rng.pickWeighted(weights, kRollableRoomTypes) as RoomType;
    const lastOfGroup = before.length === sibs.length - 1;
    if (t === RoomType.Elite && (!elitesAllowed || routeElites[parent.id] >= eliteCap || parent.type === RoomType.Elite
      || (lastOfGroup && before.every((b) => b.type === RoomType.Elite)))) t = RoomType.Combat;
    if (t === RoomType.Treasure && (parent.type === RoomType.Treasure || (lastOfGroup && before.every((b) => b.type === RoomType.Treasure)))) t = RoomType.Combat;
    n.type = t;
    routeElites[n.id] = routeElites[parent.id] + (t === RoomType.Elite ? 1 : 0);
  }

  // A choice of rooms: at the given depth, the first Combat room of every group of doors becomes `type`. Used for shops and chests, so
  // the choice is always offered on the way (never hidden down one branch) and never forced.
  const offerAtDepth = (depth: number, apply: (n: Node) => void, avoid: number[] = []): number => {
    // If no door at this depth can take it (every room there is already something else), the next depth down does.
    for (let step = 0; step < roll; step++) {
      const d = 2 + ((depth - 2 + step) % Math.max(1, roll - 2));
      if (avoid.some((u) => Math.abs(u - d) < 2)) continue;   // chests are never in neighbouring rooms
      let any = false;
      for (const p of f.nodes) {
        if (p.depth !== d - 1 || p.next.length < 2 || p.next.some((id) => f.nodes[id].type === RoomType.Treasure || f.nodes[id].type === RoomType.Shop)) continue;   // only where there is a choice; a lone door is never a chest or a shop
        const pick = p.next.map((id) => f.nodes[id]).find((c) => c.type === RoomType.Combat && !last(c));
        if (pick) { apply(pick); any = true; }
      }
      if (any) return d;
    }
    return -1;
  };

  // --- 2b. The shop (director Nov 29): every Nth floor one depth offers the goblin's Shop. Chosen from the floor seed without touching the map stream.
  if (cfg.shopEvery > 0 && floorNumber % cfg.shopEvery === 0 && !tutorial && roll >= 3) {
    const depth = 2 + Number((BigInt(f.seed) * 2654435761n >> 7n) % BigInt(Math.max(1, roll - 2)));
    offerAtDepth(depth, (n) => { n.type = RoomType.Shop; });
  }

  // --- 2c. Silver chests (director Nov 29): a seeded share of the Treasure rooms hold Essence instead of gear.
  if (cfg.silverShare > 0) {
    for (const n of f.nodes) {
      if (n.type !== RoomType.Treasure) continue;
      const h = Number(((BigInt(f.seed) * 2654435761n + BigInt(n.id + 1) * 40503n * 7919n) >> 5n) % 1000n) / 1000;
      if (h < cfg.silverShare) n.silver = true;
      else if (cfg.copperShare > 0) {
        const h2 = Number(((BigInt(f.seed) * 40503n + BigInt(n.id + 1) * 2654435761n * 31n) >> 9n) % 1000n) / 1000;
        if (h2 < cfg.copperShare) n.copper = true;
      }
    }
  }

  // --- 2d. Scheduled chests: rolled Treasure rooms turn into Combat, then each chest is offered at a depth band chosen from the floor seed.
  if (cfg.chestSchedule) {
    for (const n of f.nodes) if (n.type === RoomType.Treasure) { n.type = RoomType.Combat; n.silver = undefined; n.copper = undefined; }
    const shopFloor = f.nodes.some((n) => n.type === RoomType.Shop);
    const metals: ('silver' | 'copper' | 'gold')[] = shopFloor ? ['copper', 'gold'] : ['silver', 'copper', 'gold'];
    const bands = shopFloor ? [0.35, 0.75] : [0.25, 0.55, 0.8];
    const hh = (k: number): number => Number(((BigInt(f.seed) + BigInt(k + 1) * 7919n) * 2654435761n >> 7n) % 1000003n);
    for (let i = metals.length - 1; i > 0; --i) { const j = hh(i) % (i + 1); [metals[i], metals[j]] = [metals[j], metals[i]]; }
    const used: number[] = [];
    bands.forEach((frac, i) => {
      const depth = Math.min(roll - 1, Math.max(2, Math.round(1 + (roll - 1) * frac)));
      if (roll < 3) return;
      const at = offerAtDepth(depth, (n) => {
        n.type = RoomType.Treasure;
        if (metals[i] === 'silver') n.silver = true;
        else if (metals[i] === 'copper') n.copper = true;
      }, used);
      if (at >= 0) used.push(at);
    });
  }

  // --- 2e. Every set of doors keeps an ordinary fight among them: Elites, shops and chests are only ever a choice. (A room reached from two
  // doors was typed by its first parent, so the other parent's doors are checked here.)
  for (const n of f.nodes) {
    if (n.next.length === 0 || n.next.some((id) => f.nodes[id].type === RoomType.Combat)) continue;
    const kids = n.next.map((id) => f.nodes[id]);
    const pick = kids.find((c) => c.type === RoomType.Elite) ?? kids.find((c) => c.type === RoomType.Treasure) ?? kids[0];
    if (pick) { pick.type = RoomType.Combat; pick.silver = undefined; pick.copper = undefined; }
  }

  // --- 2f. Rewards (director Dec 7, Hades-style): every door shows the reward behind it, and every room is a fight except Recovery and
  // the Shop. Elite is a modifier on a fighting room. Chests are gone: a chest room becomes a fight paying gear (gold chest) or an Essence
  // (silver, copper). Rolled on its own stream so the map stream and the packs are untouched.
  for (const n of f.nodes) {
    if (n.type === RoomType.Treasure) { n.type = RoomType.Combat; n.reward = n.silver || n.copper ? 'essence' : 'gear'; }
    else if (n.type === RoomType.Shop) n.reward = 'shop';
  }
  if (elitesAllowed && roll >= 3) {   // one pre-marked Elite door on every route, somewhere in the middle of the floor
    const h = Number(((BigInt(f.seed) * 40503n + 977n) * 2654435761n >> 9n) % 1000003n);
    const lo = Math.max(2, Math.ceil(roll * 0.3)), hi = Math.min(roll - 1, Math.max(lo, Math.floor(roll * 0.7)));
    const eliteOk = (n: Node): boolean => {   // the same rules as a rolled Elite: not under an Elite, within the route cap, and a fight left beside it
      if (n.parents.some((pid) => f.nodes[pid].type === RoomType.Elite)) return false;
      const below = (m: Node): number => m.next.reduce((best, id) => (f.nodes[id].depth > m.depth ? Math.max(best, (f.nodes[id].type === RoomType.Elite ? 1 : 0) + below(f.nodes[id])) : best), 0);
      if (n.parents.some((pid) => routeElites[pid] + 1 + below(n) > eliteCap)) return false;
      return n.parents.every((pid) => f.nodes[pid].next.some((id) => id !== n.id && f.nodes[id].type === RoomType.Combat));
    };
    offerAtDepth(lo + (h % (hi - lo + 1)), (n) => { if (eliteOk(n)) n.type = RoomType.Elite; });
  }
  const rewardRng = new Rng(f.seed ^ 0x2545f4914f6cdd1dn);
  const fights = (n: Node): boolean => n.type === RoomType.Combat || n.type === RoomType.Elite;
  for (const n of f.nodes) {
    if (n.reward !== undefined || !fights(n)) continue;
    if (n.isStart) { n.reward = 'gold'; continue; }
    const sibs = n.parents.flatMap((pid) => f.nodes[pid].next.map((id) => f.nodes[id])).filter((o) => o.id !== n.id);
    const taken = sibs.map((o) => o.reward);
    const recoveryOk = !tutorial && n.type === RoomType.Combat && n.depth >= 3 && !last(n)
      && n.parents.every((pid) => f.nodes[pid].type !== RoomType.Rest)
      && n.parents.every((pid) => f.nodes[pid].next.some((id) => id !== n.id && fights(f.nodes[id])));
    let pick: Reward = 'gold';
    for (let tries = 0; tries < 4; ++tries) {
      const r = rewardRng.pickWeighted(cfg.rewardWeights, 4);
      pick = (['gold', 'essence', 'gear', 'recovery'] as const)[r];
      if (pick === 'recovery' && !recoveryOk) continue;
      if (!taken.includes(pick)) break;   // doors on offer differ when they can
    }
    if (pick === 'recovery' && !recoveryOk) pick = 'gold';
    n.reward = pick;
    if (pick === 'recovery') n.type = RoomType.Rest;
    else if (pick === 'essence' && rewardRng.chance(cfg.copperShare)) n.copper = true;
  }

  // --- 3. Enemy packs and reinforcement waves
  const mix = tutorial ? [1, 0, 0, 0] : cfg.enemyWeights;
  f.totalEnemies = 0;
  for (const n of f.nodes) {
    let lo = cfg.packSizeMin[n.type];
    let hi = cfg.packSizeMax[n.type];
    if (tutorial && n.type === RoomType.Combat) {
      lo = cfg.tutorialPackMin;
      hi = cfg.tutorialPackMax;
    }
    const size = hi <= 0 ? 0 : rng.nextInt(lo, hi);
    n.pack = size > 0 ? rollPack(rng, mix, size) : emptyPack();

    n.hasReinforcements = false;
    n.reinforcements = emptyPack();
    if (n.type === RoomType.Elite) n.hasReinforcements = true;
    else if (n.type === RoomType.Combat && !n.isStart && !tutorial) n.hasReinforcements = rng.chance(cfg.combatReinforcementChance);
    if (n.hasReinforcements && cfg.reinforcementSize > 0) n.reinforcements = rollPack(rng, mix, cfg.reinforcementSize);
    else n.hasReinforcements = false;
    f.totalEnemies += n.pack.size + n.reinforcements.size;
  }

  // --- 4. The teleport crystal is in every last room (already set); there is no one crystal room, so crystalNode stays -1.
  f.killQuota = 0;   // beta: floors end by reaching the last room, not by a kill count
  return f;
}
