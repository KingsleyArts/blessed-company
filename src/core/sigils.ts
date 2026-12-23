// Sockets and Sigils (Phase 8, director Dec 14; reports/plans/gear-and-sockets-draft.md sections 4 and 5).
// Gear levels are shared by the class; each hero's own weapon or armor at the cap can open a socket (its piece then counts
// SocketLevelCost levels less, and the class may climb that much higher). A socket holds one sigil: a permanent passive effect for that hero. Sigils gain ranks from rooms cleared while socketed;
// the second effect opens at the top rank. Values in data/SigilData.csv and data/GearProgressionData.csv.
import { GearProgressionData, SigilData } from '../data/generated';
import { kBasicClassIds } from './characters';
import { dungeonsOpenFor } from './dungeon';
import { bandCap } from './gearUpgrade';
import type { CombatSim, SigilFx } from './combatSim';
import type { MetaSave } from './metaSave';
import { GearSlot, gearKey, gearOwner, gearSlotName } from './temple';

export interface SigilRow {
  id: string; name: string; slot: GearSlot; dungeon: number;
  value: number; value2: number; value3: number; text: string; rank10Text: string;
  /** The rank-10 effect's own values. */
  top: number; top2: number;
}

const num = (v: unknown, fallback = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
export const kSigils: readonly SigilRow[] = (SigilData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), slot: String(r.Slot) === 'Armor' ? GearSlot.Armor : GearSlot.Weapon, dungeon: num(r.Dungeon, 1),
  value: num(r.Value), value2: num(r.Value2), value3: num(r.Value3), text: String(r.Text ?? ''), rank10Text: String(r.Rank10Text ?? ''),
  top: num(r.Rank10Value), top2: num(r.Rank10Value2),
}));
export const sigilById = (id: string): SigilRow | undefined => kSigils.find((s) => s.id === id);

// ---- copies (director Dec 14): every sigil found is its own copy, "SeveringEdge#2", with its own rooms and rank, so heroes can share a
// type. meta.sigils is keyed by copy; sockets hold copies. Spare copies can be merged into one to raise its rank.
/** The sigil type of a copy id ("SeveringEdge#2" -> "SeveringEdge"). */
export const sigilType = (copy: string): string => { const i = copy.indexOf('#'); return i < 0 ? copy : copy.slice(0, i); };
/** The data row of a copy (or of a bare type id). */
export const rowOf = (copy: string): SigilRow | undefined => sigilById(sigilType(copy));
/** The copies the company owns of a type, in copy order. */
export const copiesOf = (m: MetaSave, type: string): string[] =>
  [...m.sigils.keys()].filter((k) => sigilType(k) === type).sort((a, b) => copyNumber(a) - copyNumber(b));
const copyNumber = (copy: string): number => { const i = copy.indexOf('#'); return i < 0 ? 0 : Number(copy.slice(i + 1)) || 0; };
/** A copy's name for the player: the sigil's name only. Copy numbers are internal (director Dec 15: sigils behave like inventory items). */
export function sigilLabel(_m: MetaSave, copy: string): string {
  return rowOf(copy)?.name ?? copy;
}

const rows = GearProgressionData as readonly Record<string, unknown>[];
const val = (key: string, fallback: number): number => {
  const r = rows.find((x) => String(x.Key) === key);
  const v = r === undefined ? NaN : Number(r.Value);
  return Number.isFinite(v) ? v : fallback;
};
export const kSocket = {
  levelCost: val('SocketLevelCost', 4), perPiece: val('SocketsPerPiece', 1), secondSocketDungeon: val('SecondSocketDungeon', 3),
  roomsPerRank: Math.max(1, val('SigilRoomsPerRank', 20)), maxRank: Math.max(1, val('SigilMaxRank', 10)), rankGrowth: val('SigilRankGrowth', 0.05),
  bossFirstClear: val('SigilBossFirstClear', 1) > 0, bossChance: val('SigilBossChance', 0.25), eliteChance: val('SigilEliteChance', 0.03),
  shopChance: val('ShopSigilChance', 0.1), shopPrice: val('ShopSigilPrice', 250), shopGrowth: val('ShopSigilPriceGrowth', 0),
};

// ---- ranks
export const sigilRank = (rooms: number): number => Math.min(kSocket.maxRank, 1 + Math.floor(Math.max(0, rooms) / kSocket.roomsPerRank));
/** The rank multiplier on a sigil's main values: rank 1 = 1, each rank adds rankGrowth. */
export const rankFactor = (rank: number): number => 1 + kSocket.rankGrowth * (Math.max(1, rank) - 1);
/** Rooms still needed for the next rank (0 at the top). */
export const roomsToNextRank = (rooms: number): number => sigilRank(rooms) >= kSocket.maxRank ? 0 : kSocket.roomsPerRank - (Math.max(0, rooms) % kSocket.roomsPerRank);

/** The player-facing text with the rank's values filled in (a fraction shows as a percent). */
export const sigilText = (s: SigilRow, rank: number): string => fillText(s.text, s, rank);
/** The rank-10 effect's text, with the values it has at the top rank. */
export const sigilRank10Text = (s: SigilRow): string => fillText(s.rank10Text, s, kSocket.maxRank);
function fillText(text: string, s: SigilRow, rank: number): string {
  const f = rankFactor(rank);
  const show = (v: number): string => { const x = v < 1 ? v * 100 : v; return Number.isInteger(Math.round(x * 10) / 10) ? String(Math.round(x)) : (Math.round(x * 10) / 10).toFixed(1); };
  const scaled2 = s.id === 'BulwarkStone' ? s.value2 * f : s.value2;   // the allies' share grows with rank too
  return text.replace('{v}', show(s.value * f)).replace('{v2}', show(scaled2)).replace('{v3}', show(s.value3)).replace('{t}', show(s.top)).replace('{t2}', show(s.top2));
}

// ---- sockets (per hero, director Dec 14): the gear LEVEL is the class's, shared; each hero has its own pieces, sockets and sigils.
// A hero's piece counts SocketLevelCost levels less per socket it has opened, never past the band cap; the class's track may climb
// SocketLevelCost higher for each socket the most-socketed hero of that class has in that slot, so a socketed hero climbs back.
/** How many sockets a piece may have in this build (a second from SecondSocketDungeon). */
export const maxSockets = (dungeonsOpen = 1): number => kSocket.perPiece + (dungeonsOpen >= kSocket.secondSocketDungeon ? 1 : 0);
export const socketKey = (hero: string, slot: GearSlot, n: number): string => `${hero}.${gearSlotName(slot)}.${n}`;
const slotOfSocket = (key: string): GearSlot | undefined => {
  const parts = key.split('.');
  return parts.length < 3 ? undefined : parts[parts.length - 2] === 'Armor' ? GearSlot.Armor : parts[parts.length - 2] === 'Weapon' ? GearSlot.Weapon : undefined;
};
const heroOfSocket = (key: string): string => key.split('.').slice(0, -2).join('.');
export function socketCount(m: MetaSave, hero: string, slot: GearSlot): number {
  let n = 0;
  while (m.sockets.has(socketKey(hero, slot, n + 1))) ++n;
  return n;
}
/** Levels the class's track may climb past the band cap: SocketLevelCost per socket of its most-socketed hero in that slot. */
export function classSocketBonus(m: MetaSave, owner: string, slot: GearSlot): number {
  if (m.sockets.size === 0) return 0;
  const cls = gearOwner(owner);
  let most = 0;
  for (const key of m.sockets.keys()) {
    if (slotOfSocket(key) !== slot || gearOwner(heroOfSocket(key)) !== cls) continue;
    most = Math.max(most, Number(key.split('.').pop()) || 0);
  }
  return most * kSocket.levelCost;
}
/** The class track's cap for a slot: the dungeons' band plus what its heroes' sockets added. */
export const trackCap = (m: MetaSave, owner: string, slot: GearSlot, dungeonsOpen = dungeonsOpenFor(m)): number => bandCap(dungeonsOpen) + classSocketBonus(m, owner, slot);
/** A hero's own piece level: the class level less what this hero's sockets cost, no higher than the band cap. */
export function heroGearLevel(m: MetaSave, hero: string, slot: GearSlot, classLevel: number, dungeonsOpen = dungeonsOpenFor(m)): number {
  const cap = bandCap(dungeonsOpen);
  const lv = Math.max(0, classLevel - socketCount(m, hero, slot) * kSocket.levelCost);
  return Number.isFinite(cap) ? Math.min(cap, lv) : lv;
}
export function canOpenSocket(m: MetaSave, hero: string, slot: GearSlot, dungeonsOpen = dungeonsOpenFor(m)): boolean {
  const classLevel = m.gearLevels.get(gearKey(hero, slot)) ?? 0;
  return socketCount(m, hero, slot) < maxSockets(dungeonsOpen) && classLevel - socketCount(m, hero, slot) * kSocket.levelCost >= bandCap(dungeonsOpen);
}
/** Opens a socket on a hero's piece at the cap. The class level is untouched; this hero's piece counts SocketLevelCost less from now. */
export function openSocket(m: MetaSave, hero: string, slot: GearSlot, dungeonsOpen = dungeonsOpenFor(m)): boolean {
  if (!canOpenSocket(m, hero, slot, dungeonsOpen)) return false;
  m.sockets.set(socketKey(hero, slot, socketCount(m, hero, slot) + 1), '');
  return true;
}
/** The socket a sigil sits in, if any. */
export const socketOf = (m: MetaSave, id: string): string | undefined => [...m.sockets].find(([, v]) => v === id)?.[0];
/** Whether `setSocket(m, key, id)` would accept the copy (owned, right kind, not a type this hero carries in another socket). */
export function setSocketAllowed(m: MetaSave, key: string, id: string): boolean {
  const s = rowOf(id);
  if (!m.sockets.has(key) || !s || !m.sigils.has(id) || slotOfSocket(key) !== s.slot) return false;
  const hero = heroOfSocket(key);
  return ![...m.sockets].some(([k, v]) => k !== key && v !== '' && heroOfSocket(k) === hero && sigilType(v) === sigilType(id));
}
/** Puts an owned sigil in an open socket of its slot type, taking it out of wherever it was (moving is free). '' empties the socket. */
export function setSocket(m: MetaSave, key: string, id: string): boolean {
  if (!m.sockets.has(key)) return false;
  if (id === '') { m.sockets.set(key, ''); return true; }
  if (!setSocketAllowed(m, key, id)) return false;   // one copy of a type per hero: a second would do nothing (effects do not stack)
  const from = socketOf(m, id);
  if (from !== undefined) m.sockets.set(from, '');
  m.sockets.set(key, id);
  return true;
}
/** The sigils a hero carries, with their ranks: what its own weapon and armor sockets hold. */
export function sigilsOf(m: MetaSave, hero: string): { copy: string; row: SigilRow; rank: number }[] {
  const out: { copy: string; row: SigilRow; rank: number }[] = [];
  for (const slot of [GearSlot.Weapon, GearSlot.Armor]) {
    for (let n = 1; n <= socketCount(m, hero, slot); ++n) {
      const id = m.sockets.get(socketKey(hero, slot, n)) ?? '';
      const row = id === '' ? undefined : rowOf(id);
      if (row && row.slot === slot && m.sigils.has(id)) out.push({ copy: id, row, rank: sigilRank(m.sigils.get(id) ?? 0) });
    }
  }
  return out;
}
/** Repairs a loaded save: unknown sigils are dropped; a socket holding an unowned, wrong-kind or already-socketed sigil is emptied;
 *  sockets past what a piece may have, not numbered from 1, or keyed by class (the first Dec 14 layout) are closed. True when anything changed. */
export function cleanSigilSave(m: MetaSave, dungeonsOpen = dungeonsOpenFor(m)): boolean {
  let changed = false;
  for (const id of [...m.sigils.keys()]) {
    if (!rowOf(id)) { m.sigils.delete(id); changed = true; continue; }
    if (id.includes('#')) continue;
    const copy = `${id}#${nextCopy(m, id)}`;   // before copies (Dec 14) a type was owned once: it becomes copy 1
    m.sigils.set(copy, m.sigils.get(id) ?? 0);
    m.sigils.delete(id);
    for (const [k, v] of m.sockets) if (v === id) m.sockets.set(k, copy);
    changed = true;
  }
  const used = new Set<string>();
  for (const key of [...m.sockets.keys()].sort()) {
    const n = Number(key.split('.').pop());
    const slot = slotOfSocket(key);
    const hero = heroOfSocket(key);
    if (slot !== undefined && kBasicClassIds.includes(hero)) {   // the first Dec 14 layout keyed sockets by class and took 4 class levels: give them back
      const g = gearKey(hero, slot);
      if (m.gearLevels.has(g)) m.gearLevels.set(g, Math.min(bandCap(dungeonsOpen), (m.gearLevels.get(g) ?? 0) + kSocket.levelCost));
      m.sockets.delete(key); changed = true; continue;
    }
    if (slot === undefined || !Number.isInteger(n) || n < 1 || n > maxSockets(dungeonsOpen) || (n > 1 && !m.sockets.has(socketKey(hero, slot, n - 1)))) {
      m.sockets.delete(key); changed = true; continue;
    }
    const id = m.sockets.get(key) ?? '';
    if (id === '') continue;
    const row = rowOf(id);
    if (!row || row.slot !== slot || !m.sigils.has(id) || used.has(id)) { m.sockets.set(key, ''); changed = true; continue; }
    used.add(id);
  }
  return changed;
}

// ---- finding sigils
const nextCopy = (m: MetaSave, type: string): number => Math.max(0, ...copiesOf(m, type).map(copyNumber)) + 1;
/** Adds a new copy of a sigil type to the collection (rank 1) and returns its id. */
export function grantSigil(m: MetaSave, type: string): string {
  const copy = `${sigilType(type)}#${nextCopy(m, sigilType(type))}`;
  m.sigils.set(copy, 0);
  return copy;
}
/** Merges copy `from` into copy `into` (same type): `into` keeps its socket and gains `from`'s rooms plus a rank's worth; `from` is gone
 *  (out of its socket first). Only an unsocketed copy can be merged away, so a hero never loses a sigil by surprise. */
export function canMergeSigils(m: MetaSave, into: string, from: string): boolean {
  return into !== from && m.sigils.has(into) && m.sigils.has(from) && sigilType(into) === sigilType(from) && socketOf(m, from) === undefined &&
    sigilRank(m.sigils.get(into) ?? 0) < kSocket.maxRank && sigilRank(m.sigils.get(from) ?? 0) < kSocket.maxRank;   // a finished sigil is worth more on its own
}
export function mergeSigils(m: MetaSave, into: string, from: string): boolean {
  if (!canMergeSigils(m, into, from)) return false;
  m.sigils.set(into, (m.sigils.get(into) ?? 0) + (m.sigils.get(from) ?? 0) + kSocket.roomsPerRank);
  m.sigils.delete(from);
  return true;
}
/** The copy a Merge on `into` would take: the unsocketed copy of the same type with the least progress. */
export function mergeSourceFor(m: MetaSave, into: string): string | undefined {
  return copiesOf(m, sigilType(into)).filter((c) => canMergeSigils(m, into, c))
    .sort((a, b) => (m.sigils.get(a) ?? 0) - (m.sigils.get(b) ?? 0) || copyNumber(b) - copyNumber(a))[0];
}
/** Which sigil type a drop gives: one the company has no copy of from that dungeon's set if any, else any of the set. `pick01` in [0, 1). */
export function pickSigil(m: MetaSave, dungeon: number, pick01: number): string | undefined {
  const set = kSigils.filter((s) => s.dungeon === dungeon);
  const missing = set.filter((s) => copiesOf(m, s.id).length === 0);
  const pool = missing.length > 0 ? missing : set;
  if (pool.length === 0) return undefined;
  return pool[Math.min(pool.length - 1, Math.floor(pick01 * pool.length))].id;
}
/** Whether a cleared room drops a sigil: the first boss clear is sure, later ones and Elites roll. */
export function sigilDrops(m: MetaSave, source: 'boss' | 'elite' | 'shop', roll01: number): boolean {
  if (source === 'shop') return true;   // bought
  if (source === 'boss') return (kSocket.bossFirstClear && m.bossKills <= 1) || roll01 < kSocket.bossChance;
  return roll01 < kSocket.eliteChance;
}
/** Rooms cleared count toward every socketed sigil of the heroes that took part (a sigil sits in one socket, so it counts once). */
export function addSigilRooms(m: MetaSave, heroes: readonly string[], rooms: number): void {
  if (rooms <= 0) return;
  for (const h of new Set(heroes)) for (const { copy } of sigilsOf(m, h)) m.sigils.set(copy, (m.sigils.get(copy) ?? 0) + rooms);
}

/** The rank-scaled values a sigil puts on a hero. */
export function sigilFx(row: SigilRow, rank: number): SigilFx {
  const f = rankFactor(rank);
  return { id: row.id, v: row.value * f, v2: row.id === 'BulwarkStone' ? row.value2 * f : row.value2, v3: row.value3, top: rank >= kSocket.maxRank, t: row.top, t2: row.top2 };
}
/** Gives every hero in the sim the sigils in its own sockets. Idempotent. */
export function applySigilsToSim(sim: CombatSim, m: MetaSave): void {
  for (const u of sim.getUnits()) {
    if (u.enemy || u.summon) continue;
    sim.setSigils(u.id, sigilsOf(m, u.name).map(({ row, rank }) => sigilFx(row, rank)));
  }
}
