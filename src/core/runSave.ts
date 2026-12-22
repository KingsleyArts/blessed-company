// Run saves (director, Nov 19: closing the app ended the run). A save is taken at safe moments only: the start of a run or floor,
// after a room is entered without a fight, and after a fight is won. Closing the app mid-fight resumes at the last one, so the party
// walks back into that fight. The text is JSON with a version; 64-bit values are written as decimal strings. Pure rules code.
import type { FloorSize } from './floorGenerator';
import type { FlowCheckpoint } from './runFlow';
import type { ActiveBuff, BuffOffer } from './buffs';

export const kRunSaveVersion = 1;

/** One party unit's condition at the save. */
export interface SavedUnit { name: string; hp: number; alive: boolean }

export interface RunCheckpoint {
  flow: FlowCheckpoint;
  /** Party units at the save; empty means "as a new run starts" (full health), used before the first fight has made any units. */
  units: SavedUnit[];
  gauge: number;
  /** Group buffs (Dec 8): the three on offer, the ones running, and the offer generator's state. Absent in older saves. */
  groupBuffs?: { offers: (BuffOffer | null)[]; active: ActiveBuff[]; rng: bigint };
  /** The best floor when the run began and whether it pays Renown (Dec 9). Absent in older saves. */
  bestAtStart?: number;
  renownOk?: boolean;
  /** Guild requests accepted when the run began, and the first floor on which a hero was knocked out (0: none). */
  quests?: { ids: string[]; downFloor: number };
  /** The last formation per entry side: [side, [hero, q, r][]][]. Absent in older saves. */
  formations?: SavedFormations;
}

export type SavedFormations = [number, [string, number, number][]][];

type Json = Record<string, unknown>;

export function serializeRunSave(cp: RunCheckpoint): string {
  const f = cp.flow;
  return JSON.stringify({
    v: kRunSaveVersion,
    flow: { ...f, seed: f.seed.toString(), gearRng: f.gearRng.toString(), ...(f.sigilRng === undefined ? {} : { sigilRng: f.sigilRng.toString() }), ...(f.cards ? { cards: { ...f.cards, rng: f.cards.rng.toString() } } : {}) },
    units: cp.units,
    gauge: cp.gauge,
    ...(cp.bestAtStart !== undefined ? { bestAtStart: cp.bestAtStart } : {}),
    ...(cp.renownOk !== undefined ? { renownOk: cp.renownOk } : {}),
    ...(cp.quests ? { quests: cp.quests } : {}),
    ...(cp.formations?.length ? { formations: cp.formations } : {}),
    ...(cp.groupBuffs ? { groupBuffs: { ...cp.groupBuffs, rng: cp.groupBuffs.rng.toString() } } : {}),
  });
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isQuests = (x: unknown): x is { ids: string[]; downFloor: number } => {
  const q = x as { ids?: unknown; downFloor?: unknown } | undefined;
  return !!q && Array.isArray(q.ids) && q.ids.every((i) => typeof i === 'string') && isNum(q.downFloor);
};
const isInt = (x: unknown): x is number => Number.isInteger(x);
const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
const isStr = (x: unknown): x is string => typeof x === 'string';
const isIntList = (x: unknown): x is number[] => Array.isArray(x) && x.every(isInt);
const isPairList = (x: unknown): x is [string, number][] =>
  Array.isArray(x) && x.every((p) => Array.isArray(p) && p.length === 2 && isStr(p[0]) && isNum(p[1]));

const isFormations = (x: unknown): x is SavedFormations =>
  Array.isArray(x) && x.every((s) => Array.isArray(s) && s.length === 2 && isInt(s[0]) && Array.isArray(s[1])
    && s[1].every((h: unknown) => Array.isArray(h) && h.length === 3 && isStr(h[0]) && isInt(h[1]) && isInt(h[2])));

function u64Text(x: unknown): bigint | undefined {
  if (!isStr(x) || !/^\d{1,20}$/.test(x)) return undefined;
  const v = BigInt(x);
  return v < 2n ** 64n ? v : undefined;
}

/** A saved floor size: absent in older saves (undefined), null when damaged. */
function floorSizeField(x: unknown): FloorSize | undefined | null {
  if (x === undefined) return undefined;
  if (typeof x !== 'object' || x === null) return null;
  const s = x as Json;
  if (!isInt(s.min) || !isInt(s.max) || !isInt(s.tutorialMin) || !isInt(s.tutorialMax)) return null;
  if (s.min < 1 || s.max < s.min || s.tutorialMin < 1 || s.tutorialMax < s.tutorialMin) return null;
  return { min: s.min, max: s.max, tutorialMin: s.tutorialMin, tutorialMax: s.tutorialMax };
}

/** Parses a run save; undefined when it is missing, from another version, or damaged in any way. */
export function parseRunSave(text: string | undefined): RunCheckpoint | undefined {
  if (!text) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Json;
  if (r.v !== kRunSaveVersion || typeof r.flow !== 'object' || r.flow === null) return undefined;
  const f = r.flow as Json;
  const seed = u64Text(f.seed);
  const gearRng = u64Text(f.gearRng);
  if (seed === undefined || gearRng === undefined) return undefined;
  const sigilRng = f.sigilRng === undefined ? undefined : u64Text(f.sigilRng);   // Phase 8; older saves have none
  if (!isInt(f.floorNumber) || !isInt(f.currentNode) || !isNum(f.gold) || !isNum(f.essence)) return undefined;
  if (!Array.isArray(f.party) || !f.party.every(isStr)) return undefined;
  if (!isIntList(f.revealed) || !isIntList(f.known) || !isIntList(f.cleared)) return undefined;
  if (!isBool(f.crystalFound) || !isBool(f.bossKilled)) return undefined;
  if (!isInt(f.floorKills) || !isInt(f.runKills) || !isInt(f.roomsCleared) || !isNum(f.essenceEarned) || !isNum(f.essenceSpent)) return undefined;
  if (!isPairList(f.dungeonGear)) return undefined;
  let pendingGear: { slot: number; suggested: string; party?: boolean; sure?: boolean }[] | undefined;
  if (f.pendingGear !== undefined) {
    if (!Array.isArray(f.pendingGear)) return undefined;
    pendingGear = [];
    for (const p of f.pendingGear as unknown[]) {
      if (typeof p !== 'object' || p === null) return undefined;
      const pj = p as Json;
      if (!isInt(pj.slot) || !isStr(pj.suggested)) return undefined;
      pendingGear.push({ slot: pj.slot, suggested: pj.suggested, ...(pj.party === true ? { party: true } : {}), ...(pj.sure === true ? { sure: true } : {}) });
    }
  }
  let cards: FlowCheckpoint['cards'];
  if (f.cards !== undefined) {
    const cj = f.cards as Json;
    const rng = typeof cj === 'object' && cj !== null ? u64Text(cj.rng) : undefined;
    if (typeof cj !== 'object' || cj === null || rng === undefined || !Array.isArray(cj.taken) || !Array.isArray(cj.bonus) || !Array.isArray(cj.offer)) return undefined;
    if (!(cj.bonus as unknown[]).every(isNum) || !(cj.offer as unknown[]).every(isStr)) return undefined;
    const taken: [string, string[]][] = [];
    for (const t of cj.taken as unknown[]) {
      if (!Array.isArray(t) || t.length !== 2 || !isStr(t[0]) || !Array.isArray(t[1]) || !t[1].every(isStr)) return undefined;
      taken.push([t[0], [...(t[1] as string[])]]);
    }
    const ranks: [string, number][] = [];
    if (Array.isArray(cj.ranks)) for (const r of cj.ranks as unknown[]) { if (!Array.isArray(r) || r.length !== 2 || !isStr(r[0]) || !isInt(r[1])) return undefined; ranks.push([r[0], r[1]]); }
    const kinds = Array.isArray(cj.kinds) ? (cj.kinds as unknown[]).map((k) => (k === 'rank' ? 'rank' : 'new') as 'new' | 'rank') : undefined;
    cards = { taken, bonus: [...(cj.bonus as number[])], offer: [...(cj.offer as string[])], rng, ranks, ...(kinds ? { kinds } : {}), ...(cj.offerKind === 'rank' ? { offerKind: 'rank' as const } : {}) };
  }
  if (f.shopSold !== undefined && (!Array.isArray(f.shopSold) || !(f.shopSold as unknown[]).every(isInt))) return undefined;
  if (f.gems !== undefined && !isInt(f.gems)) return undefined;
  if (f.potions !== undefined && !isInt(f.potions)) return undefined;
  if (f.buffs !== undefined && !isPairList(f.buffs)) return undefined;
  if (!Array.isArray(f.sidebar)) return undefined;
  const sidebar: FlowCheckpoint['sidebar'] = [];
  for (const c of f.sidebar as unknown[]) {
    if (typeof c !== 'object' || c === null) return undefined;
    const cj = c as Json;
    if (!isStr(cj.className) || !isPairList(cj.ranks)) return undefined;
    sidebar.push({ className: cj.className, ranks: cj.ranks.map(([k, v]) => [k, v] as [string, number]) });
  }
  const floorSize = floorSizeField(f.floorSize);
  if (floorSize === null) return undefined;
  if (f.priestStartTutorial !== undefined && !isBool(f.priestStartTutorial)) return undefined;
  if (!Array.isArray(r.units) || !isNum(r.gauge)) return undefined;
  const units: SavedUnit[] = [];
  for (const u of r.units as unknown[]) {
    if (typeof u !== 'object' || u === null) return undefined;
    const uj = u as Json;
    if (!isStr(uj.name) || !isNum(uj.hp) || !isBool(uj.alive)) return undefined;
    units.push({ name: uj.name, hp: uj.hp, alive: uj.alive });
  }
  let gb: RunCheckpoint['groupBuffs'];
  if (r.groupBuffs !== undefined) {
    const g = r.groupBuffs as Json;
    const okOffer = (o: unknown): boolean => typeof o === 'object' && o !== null && isStr((o as Json).id) && isInt((o as Json).power) && isInt((o as Json).rooms);
    if (typeof g === 'object' && g !== null && Array.isArray(g.offers) && Array.isArray(g.active) && isStr(g.rng)
      && (g.offers as unknown[]).every((o) => o === null || okOffer(o)) && (g.active as unknown[]).every((o) => okOffer(o) && isInt((o as Json).left))) {
      gb = { offers: g.offers as (BuffOffer | null)[], active: g.active as ActiveBuff[], rng: BigInt(g.rng) };
    }
  }
  return {
    flow: {
      ...(floorSize ? { floorSize } : {}),
      ...(isStr(f.site) ? { site: f.site } : {}),
      ...(f.priestStartTutorial === undefined ? {} : { priestStartTutorial: f.priestStartTutorial }),
      seed, gearRng, ...(sigilRng === undefined ? {} : { sigilRng }),
      floorNumber: f.floorNumber, currentNode: f.currentNode, party: [...(f.party as string[])], gold: f.gold, essence: f.essence,
      revealed: f.revealed, known: f.known, cleared: f.cleared,
      crystalFound: f.crystalFound, bossKilled: f.bossKilled, floorKills: f.floorKills, runKills: f.runKills, roomsCleared: f.roomsCleared,
      essenceEarned: f.essenceEarned, essenceSpent: f.essenceSpent,
      sidebar, dungeonGear: f.dungeonGear.map(([k, v]) => [k, v] as [string, number]),
      ...(pendingGear && pendingGear.length > 0 ? { pendingGear } : {}),
      ...(cards ? { cards } : {}),
      ...(Array.isArray(f.shopSold) && f.shopSold.length > 0 ? { shopSold: [...(f.shopSold as number[])] } : {}),
      ...(isInt(f.gems) && f.gems > 0 ? { gems: f.gems } : {}),
      ...(isInt(f.potions) && f.potions > 0 ? { potions: f.potions } : {}),
      ...(isInt(f.elitesCleared) && f.elitesCleared > 0 ? { elitesCleared: f.elitesCleared } : {}),
      ...(isInt(f.bossesCleared) && f.bossesCleared > 0 ? { bossesCleared: f.bossesCleared } : {}),
      ...(isPairList(f.buffs) && f.buffs.length > 0 ? { buffs: f.buffs.map(([k, v]) => [k, v] as [string, number]) } : {}),
    },
    units,
    gauge: r.gauge,
    ...(gb ? { groupBuffs: gb } : {}),
    ...(isInt(r.bestAtStart) && r.bestAtStart >= 0 ? { bestAtStart: r.bestAtStart } : {}),
    ...(isBool(r.renownOk) ? { renownOk: r.renownOk } : {}),
    ...(isQuests(r.quests) ? { quests: { ids: [...r.quests.ids], downFloor: r.quests.downFloor } } : {}),
    ...(isFormations(r.formations) ? { formations: r.formations } : {}),
  };
}
