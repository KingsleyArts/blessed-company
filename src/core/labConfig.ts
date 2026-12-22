// Gameplay Laboratory (developer builds only): what one test fight is made of. Encounters live in data/LabData.csv. Pure rules code.
import { LabData } from '../data/generated';
import { characterById, kCharacters } from './characters';
import { kDungeons, kHomeDungeon } from './dungeon';
import { kLevelCapBase, kLevelCapPromoted } from './heroLevel';
import { pathsOf } from './promotion';
import { levelHasUnlock } from './rank';
import { kSignatures, signaturesOf } from './signature';
import { kDisabledTactics, kTactics } from './tactics/data';
import { rollSpawnPattern } from './placement';
import { Rng } from './rng';

export interface LabEncounter { id: string; name: string; floor: number; enemies: string[]; waveEnemies: string[]; waveSeconds: number;
  /** Where the game itself uses it (director Dec 21): in 'combat' rooms, in 'elite' rooms, or nowhere (empty). */
  live: string }

const list = (v: unknown): string[] => String(v ?? '').split('|').filter((x) => x !== '');

export const kLabEncounters: readonly LabEncounter[] = (LabData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), floor: Number(r.Floor) || 1,
  enemies: list(r.Enemies), waveEnemies: list(r.WaveEnemies), waveSeconds: Number(r.WaveSeconds) || 0, live: String(r.Live ?? ''),
}));

/** The formation a room of the game itself fields (director Dec 21): one of the laboratory's encounters for that kind of room that fits the floor,
 *  by the room's own roll. Floors 1-2 use the first tier, 3-4 the next, 5 and up that one and the next. Undefined when none fits (the room keeps its pack). */
export function liveFormation(room: 'combat' | 'elite', floor: number, roll: number, flanker = true): LabEncounter | undefined {   // a dungeon with no flanker skips the ambush: it would be one more melee pack
  const pool = kLabEncounters.filter((e) => e.live === room && (flanker || !e.enemies.includes('Cutthroat')) && (floor >= 5 ? e.floor >= 3 : floor >= 3 ? e.floor === 3 : e.floor === 1));
  return pool.length ? pool[Math.floor(roll * pool.length) % pool.length] : undefined;
}

export interface LabFeatures { positioning: boolean; intents: boolean; wagers: boolean; buffs: boolean; heroTactics: boolean; enemyTactics: boolean;
  /** Behaviors may leave a living target; combat intent lines for each side. */
  reassess: boolean; heroLines: boolean; enemyLines: boolean;
  /** A fourth row of placement hexes when the party comes in from the North or South. */
  extraRow: boolean;
  /** Positioning behaviors move their units differently. */
  movementTactics: boolean;
  /** Hold the front does not wait while an enemy healer lives. */
  holdHealerException: boolean;
  /** Every equipped behavior applies, in priority order; off, only the first. */
  slots: boolean }
/** Which currencies a test fight shows in the top bar (director, Dec 19); all off unless switched on. */
export const kLabCurrencies = ['gold', 'gems', 'faith', 'renown', 'permits'] as const;
export type LabCurrency = typeof kLabCurrencies[number];
const labCurrencies = (on: unknown): Record<LabCurrency, boolean> => {
  const o = (on && typeof on === 'object' ? on : {}) as Partial<Record<LabCurrency, unknown>>;
  return { gold: o.gold === true, gems: o.gems === true, faith: o.faith === true, renown: o.renown === true, permits: o.permits === true };
};
/** The side of the room the adventurers come in from; 'random' rolls one from the test's seed, so a retry keeps it. */
export const kLabEntries = ['north', 'south', 'east', 'west', 'random'] as const;
export type LabEntry = typeof kLabEntries[number];
/** A test hero. An object so that settings (behaviour rules) can be added without breaking saved configurations. */
export interface LabHero { id: string }

export interface LabConfig {
  encounter: string;
  seed: number;
  level: number;
  /** The dungeon whose enemies fill the encounter's roles. */
  dungeon: string;
  /** The advanced class picked for a hero (by hero id). labPaths says what each hero fights as. */
  paths: Record<string, string>;
  /** The signature picked for a hero (by hero id); it counts only at the level of A rank and above, and only if it belongs to the hero's advanced class. */
  signatures: Record<string, string>;
  /** 3 or 4 different characters. */
  heroes: LabHero[];
  features: LabFeatures;
  /** Behaviors equipped, in priority order: a hero class, an enemy name, or "<enemy>#<n>" for the n-th of that name. Used only while
   *  that side's switch is on. */
  tactics: Record<string, string[]>;
  currencies: Record<LabCurrency, boolean>;
  /** Seconds a combat intent line or a behavior icon stays up before it fades. */
  lineSeconds: number;
  /** Buff gauge at the start of the fight. */
  gauge: number;
  entry: LabEntry;
  /** New seed also picks a different encounter. */
  randomEncounter: boolean;
  /** New seed also gives every enemy a random behavior. */
  randomBehaviors: boolean;
  /** Changed numbers, as multipliers of the shipped value (a hero's <unit> is its class): "health:<unit>", "damage:<unit>", "cooldown:<ability>",
   *  "heal:<hero>" (the health share below which a healer heals instead of attacking),
   *  "range:<unit>" (attack reach in hexes),
   *  "size:<unit>" and "size:all" (how large the sprite is drawn; looks only). A multiplier, so a
   *  change still holds when the hero level or the encounter's floor moves. */
  numbers: Record<string, number>;
  /** Changed cast times. "attack:<kit>" (damage), "healcast:<kit>" and "ability:<name>" are seconds (0 = instant); "all" multiplies every cast and windup. */
  castTimes: Record<string, number>;
  /** The floor the fight is on (enemy scaling and spawn pattern); 0 = the encounter's own. */
  floor: number;
  /** Enemy growth per floor above the first, in percent. Left out = the shipped growth. */
  healthPerFloor?: number;
  damagePerFloor?: number;
}

/** The advanced class each hero fights as: the one picked, and above level 10 (which only an advanced class reaches) its first
 *  for a hero with none picked. A hero not listed fights as its basic class. */
export function labPaths(config: LabConfig): Record<string, string> {
  const out = { ...config.paths };
  if (config.level > kLevelCapBase) for (const h of config.heroes) { const first = pathsOf(h.id)[0]; if (first && !out[h.id]) out[h.id] = first.id; }
  return out;
}

export const kLabMaxFloor = 10;
export function labFloor(config: LabConfig): number {
  return config.floor || kLabEncounters.find((e) => e.id === config.encounter)!.floor;
}

export const kLabMinHeroes = 3;
export const kLabMaxHeroes = 4;
/** Behavior slots of the highest guild rank planned. */
export const kLabMaxTactics = 5;

/** The signatures really in use by the laboratory's heroes of one basic class: the right advanced class, at the level that brings them. */
export function labSignatureIds(c: Pick<LabConfig, 'heroes' | 'paths' | 'signatures' | 'level'>, cls: string): Set<string> {
  const out = new Set<string>();
  if (!levelHasUnlock(c.level, 'Signature')) return out;
  const paths = labPaths(c as LabConfig);
  for (const h of c.heroes) {
    const id = c.signatures[h.id], path = paths[h.id];
    if (characterById(h.id)?.Class === cls && id && path && signaturesOf(path).some((s) => s.id === id)) out.add(id);
  }
  return out;
}

/** A behavior list with `id` added at the bottom, or taken out if it was in it. A full list takes no more. */
export function toggleTactic(list: readonly string[], id: string): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length < kLabMaxTactics ? [...list, id] : [...list];
}

/** A behavior list with `id` one place higher in priority (`by` -1) or lower (+1). */
export function moveTactic(list: readonly string[], id: string, by: -1 | 1): string[] {
  const out = [...list], i = out.indexOf(id), j = i + by;
  if (i >= 0 && j >= 0 && j < out.length) [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The game's behavior column (director Dec 21): every behavior a hero can have, in the order the player set, with 'default' as a tile of its
 *  own. The ones above 'default' are the active ones, the first `slots` of them are used, highest first; 'default' and everything under it is off. */
export const kDefaultTile = 'default';

/** The full column for a stored order: unknown ids dropped, 'default' placed under the stored (active) ones when the save never had it, and
 *  every other behavior of `all` added at the bottom. */
export function partyOrder(stored: readonly string[], all: readonly string[]): string[] {
  const known = new Set([...all, kDefaultTile]);
  const out: string[] = [];
  for (const id of stored) if (known.has(id) && !out.includes(id)) out.push(id);
  if (!out.includes(kDefaultTile)) out.push(kDefaultTile);
  for (const id of all) if (!out.includes(id)) out.push(id);
  return out;
}

/** The behaviors in use: those above 'default', the first `slots` of them. */
export function activeTactics(order: readonly string[], slots: number): string[] {
  const i = order.indexOf(kDefaultTile);
  return (i < 0 ? [...order] : order.slice(0, i)).slice(0, Math.max(1, slots));
}

export type LabPresetId = 'combat' | 'tactical';
export const kLabPresets: readonly { id: LabPresetId; name: string; features: LabFeatures }[] = [
  { id: 'combat', name: 'Combat Only', features: { positioning: false, intents: false, wagers: false, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false } },
  { id: 'tactical', name: 'Tactical Sandbox', features: { positioning: true, intents: true, wagers: false, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false } },
];

export const defaultLabConfig = (): LabConfig => ({
  encounter: 'mixed', seed: 42, level: 5, dungeon: kHomeDungeon.id, paths: {}, signatures: {}, gauge: 0, entry: 'west', randomEncounter: false, randomBehaviors: false, lineSeconds: 2, numbers: {}, castTimes: {}, floor: 0,
  heroes: [{ id: 'ftr_01' }, { id: 'hlr_01' }, { id: kCharacters.find((c) => c.Class === 'BasicCaster')!.Id }],
  features: { ...kLabPresets[1].features },
  currencies: labCurrencies(undefined),
  tactics: {},
});

/** Any input (a saved or hand-edited configuration) turned into a valid one. Intent lines and wagers need positioning: without the
 *  placement pause there is nowhere to show them. */
export function normalizeLab(raw: unknown): LabConfig {
  const d = defaultLabConfig();
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<LabConfig>;
  const int = (v: unknown, def: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.trunc(v))) : def);
  const known = new Set(kCharacters.map((c) => c.Id));
  const heroes: LabHero[] = [];
  for (const h of Array.isArray(o.heroes) ? o.heroes : []) {
    if (h && known.has(h.id) && !heroes.some((x) => x.id === h.id) && heroes.length < kLabMaxHeroes) heroes.push({ id: h.id });
  }
  for (const c of [...d.heroes, ...kCharacters.map((x) => ({ id: x.Id }))]) {
    if (heroes.length >= kLabMinHeroes) break;
    if (!heroes.some((x) => x.id === c.id)) heroes.push({ id: c.id });
  }
  const f = (o.features ?? d.features) as Partial<LabFeatures>;
  const positioning = f.positioning === true;
  const numbers: Record<string, number> = {};
  for (const [k, v] of Object.entries(o.numbers ?? {})) {
    if (/^(health|damage|cooldown|heal|range|size):./.test(k) && typeof v === 'number' && Number.isFinite(v) && Math.abs(v - 1) > 1e-6) {
      // Hero numbers are per class (director, Dec 19); an older configuration's per-character change moves to the class.
      const [kind, name] = k.split(':');
      numbers[kind === 'cooldown' ? k : `${kind}:${characterById(name)?.Class ?? name}`] = Math.min(20, Math.max(0.05, v));
    }
  }
  const castTimes: Record<string, number> = {};
  for (const [k, v] of Object.entries(o.castTimes ?? {})) {
    if (/^(all$|(attack|healcast|ability):.)/.test(k) && typeof v === 'number' && Number.isFinite(v)) castTimes[k] = Math.min(10, Math.max(0, v));
  }
  const level = int(o.level, d.level, 1, kLevelCapPromoted);
  const paths: Record<string, string> = {};
  for (const h of heroes) {
    const picked = pathsOf(h.id).find((a) => a.id === o.paths?.[h.id]);
    if (picked) paths[h.id] = picked.id;
  }
  const signatures: Record<string, string> = {};
  for (const h of heroes) {
    const s = o.signatures?.[h.id];
    if (typeof s === 'string' && kSignatures.has(s)) signatures[h.id] = s;
  }
  const growth: Pick<LabConfig, 'healthPerFloor' | 'damagePerFloor'> = {};
  for (const k of ['healthPerFloor', 'damagePerFloor'] as const) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) growth[k] = Math.min(200, Math.max(-50, v));
  }
  const tactics: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(o.tactics ?? {})) {
    const live = labSignatureIds({ heroes, paths, signatures, level }, k);   // a signature behavior goes with its signature
    const usable = (id: string): boolean => { const s = kTactics.get(id)?.signature; return !s || live.has(s); };
    const ids = Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === 'string' && !kDisabledTactics.has(id) && usable(id)))].slice(0, kLabMaxTactics) : [];
    if (ids.length) tactics[k] = ids;
  }
  return {
    ...growth,
    tactics,
    floor: int(o.floor, 0, 0, kLabMaxFloor),
    numbers,
    castTimes,
    encounter: kLabEncounters.some((e) => e.id === o.encounter) ? o.encounter! : d.encounter,
    seed: int(o.seed, d.seed, 1, 2147483646),
    level,
    dungeon: kDungeons.some((x) => x.id === o.dungeon) ? o.dungeon! : d.dungeon,
    paths,
    signatures,
    gauge: int(o.gauge, d.gauge, 0, 100),
    lineSeconds: int(o.lineSeconds, d.lineSeconds, 1, 10),
    entry: kLabEntries.includes(o.entry as LabEntry) ? o.entry! : d.entry,
    heroes,
    randomEncounter: o.randomEncounter === true,
    randomBehaviors: o.randomBehaviors === true,
    currencies: labCurrencies(o.currencies),
    features: { positioning, intents: positioning && f.intents === true, wagers: positioning && f.wagers === true, buffs: f.buffs === true,
      heroTactics: f.heroTactics === true, enemyTactics: f.enemyTactics === true,
      reassess: f.reassess === true, heroLines: f.heroLines === true, enemyLines: f.enemyLines === true, extraRow: positioning && f.extraRow === true,
      movementTactics: f.movementTactics === true, holdHealerException: f.holdHealerException === true,
      slots: f.slots === true },
  };
}

/** The door the party comes in by: 0 North, 1 East, 2 South, 3 West. West is -1, the rally point a run starts at. */
export function labEntryDoor(c: LabConfig): number {
  const door = { north: 0, east: 1, south: 2, west: -1 } as const;
  if (c.entry !== 'random') return door[c.entry];
  const rng = new Rng(BigInt(c.seed) ^ 0x3c6ef372fe94f82bn);
  return [0, 1, 2, -1][Math.min(3, Math.floor(rng.nextDouble() * 4))];
}

/** What New seed changes: the seed, and with "random encounter" on a different encounter too, on its own floor. */
export function nextLabTest(c: LabConfig, random: () => number): LabConfig {
  let next = c;
  if (c.randomEncounter) {
    const others = kLabEncounters.filter((e) => e.id !== c.encounter);
    next = { ...c, encounter: others[Math.floor(random() * others.length)].id, floor: 0 };
  }
  return { ...next, seed: nextLabSeed(c, random, labFloor(next)) };
}

/** A new seed whose enemies stand in a different formation from the current one's. `random` is Math.random on the page;
 *  `floor` is the one the new seed is used on. */
export function nextLabSeed(c: LabConfig, random: () => number, floor = labFloor(c)): number {
  const now = rollSpawnPattern(labFloor(c), BigInt(c.seed), false);
  let seed = c.seed;
  for (let i = 0; i < 100; ++i) {
    seed = 1 + Math.floor(random() * 999999);
    if (rollSpawnPattern(floor, BigInt(seed), false) !== now) break;
  }
  return seed;
}
