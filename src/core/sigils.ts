// Sockets and Sigils (Phase 8, director Dec 14; reports/plans/gear-and-sockets-draft.md sections 4 and 5).
// A class's weapon or armor at its dungeon cap can open a socket: the piece loses SocketLevelCost levels and its cap rises by the same.
// A socket holds one sigil: a permanent passive effect for every hero of that class. Sigils gain ranks from rooms cleared while socketed;
// the second effect opens at the top rank. Values in data/SigilData.csv and data/GearProgressionData.csv.
import { GearProgressionData, SigilData } from '../data/generated';
import { bandCap, kDungeonsOpen } from './gearUpgrade';
import type { CombatSim, SigilFx } from './combatSim';
import type { MetaSave } from './metaSave';
import { GearSlot, gearKey, gearOwner, gearSlotName } from './temple';

export interface SigilRow {
  id: string; name: string; slot: GearSlot; dungeon: number;
  value: number; value2: number; value3: number; text: string; rank10Text: string;
}

const num = (v: unknown, fallback = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
export const kSigils: readonly SigilRow[] = (SigilData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), slot: String(r.Slot) === 'Armor' ? GearSlot.Armor : GearSlot.Weapon, dungeon: num(r.Dungeon, 1),
  value: num(r.Value), value2: num(r.Value2), value3: num(r.Value3), text: String(r.Text ?? ''), rank10Text: String(r.Rank10Text ?? ''),
}));
export const sigilById = (id: string): SigilRow | undefined => kSigils.find((s) => s.id === id);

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
};

// ---- ranks
export const sigilRank = (rooms: number): number => Math.min(kSocket.maxRank, 1 + Math.floor(Math.max(0, rooms) / kSocket.roomsPerRank));
/** The rank multiplier on a sigil's main values: rank 1 = 1, each rank adds rankGrowth. */
export const rankFactor = (rank: number): number => 1 + kSocket.rankGrowth * (Math.max(1, rank) - 1);
/** Rooms still needed for the next rank (0 at the top). */
export const roomsToNextRank = (rooms: number): number => sigilRank(rooms) >= kSocket.maxRank ? 0 : kSocket.roomsPerRank - (Math.max(0, rooms) % kSocket.roomsPerRank);

/** The player-facing text with the rank's values filled in (a fraction shows as a percent). */
export function sigilText(s: SigilRow, rank: number): string {
  const f = rankFactor(rank);
  const show = (v: number): string => { const x = v < 1 ? v * 100 : v; return Number.isInteger(Math.round(x * 10) / 10) ? String(Math.round(x)) : (Math.round(x * 10) / 10).toFixed(1); };
  const scaled2 = s.id === 'BulwarkStone' ? s.value2 * f : s.value2;   // the allies' share grows with rank too
  return s.text.replace('{v}', show(s.value * f)).replace('{v2}', show(scaled2)).replace('{v3}', show(s.value3));
}

// ---- sockets
/** How many sockets a piece may have in this build (a second from SecondSocketDungeon). */
export const maxSockets = (dungeonsOpen = kDungeonsOpen): number => kSocket.perPiece + (dungeonsOpen >= kSocket.secondSocketDungeon ? 1 : 0);
export const socketKey = (owner: string, slot: GearSlot, n: number): string => `${gearOwner(owner)}.${gearSlotName(slot)}.${n}`;
export function socketCount(m: MetaSave, owner: string, slot: GearSlot): number {
  let n = 0;
  while (m.sockets.has(socketKey(owner, slot, n + 1))) ++n;
  return n;
}
/** Levels a piece's cap gains from its open sockets. */
export const socketCapBonus = (m: MetaSave, owner: string, slot: GearSlot): number => socketCount(m, owner, slot) * kSocket.levelCost;
/** The piece's cap: the dungeons' band plus what its sockets added. */
export const pieceCap = (m: MetaSave, owner: string, slot: GearSlot, dungeonsOpen = kDungeonsOpen): number => bandCap(dungeonsOpen) + socketCapBonus(m, owner, slot);
export function canOpenSocket(m: MetaSave, owner: string, slot: GearSlot, dungeonsOpen = kDungeonsOpen): boolean {
  const level = m.gearLevels.get(gearKey(owner, slot)) ?? 0;
  return socketCount(m, owner, slot) < maxSockets(dungeonsOpen) && level >= pieceCap(m, owner, slot, dungeonsOpen);
}
/** Opens a socket on a capped piece: it loses SocketLevelCost levels and its cap rises by the same. */
export function openSocket(m: MetaSave, owner: string, slot: GearSlot, dungeonsOpen = kDungeonsOpen): boolean {
  if (!canOpenSocket(m, owner, slot, dungeonsOpen)) return false;
  const key = gearKey(owner, slot);
  m.gearLevels.set(key, Math.max(0, (m.gearLevels.get(key) ?? 0) - kSocket.levelCost));
  m.sockets.set(socketKey(owner, slot, socketCount(m, owner, slot) + 1), '');
  return true;
}
/** The socket a sigil sits in, if any. */
export const socketOf = (m: MetaSave, id: string): string | undefined => [...m.sockets].find(([, v]) => v === id)?.[0];
const slotOfSocket = (key: string): GearSlot | undefined => {
  const parts = key.split('.');
  return parts.length < 3 ? undefined : parts[parts.length - 2] === 'Armor' ? GearSlot.Armor : parts[parts.length - 2] === 'Weapon' ? GearSlot.Weapon : undefined;
};
/** Puts an owned sigil in an open socket of its slot type, taking it out of wherever it was (moving is free). '' empties the socket. */
export function setSocket(m: MetaSave, key: string, id: string): boolean {
  if (!m.sockets.has(key)) return false;
  if (id === '') { m.sockets.set(key, ''); return true; }
  const s = sigilById(id);
  if (!s || !m.sigils.has(id) || slotOfSocket(key) !== s.slot) return false;
  const from = socketOf(m, id);
  if (from !== undefined) m.sockets.set(from, '');
  m.sockets.set(key, id);
  return true;
}
/** The sigils a class uses, with their ranks: what its weapon and armor sockets hold. */
export function sigilsOf(m: MetaSave, owner: string): { row: SigilRow; rank: number }[] {
  const out: { row: SigilRow; rank: number }[] = [];
  for (const slot of [GearSlot.Weapon, GearSlot.Armor]) {
    for (let n = 1; n <= socketCount(m, owner, slot); ++n) {
      const id = m.sockets.get(socketKey(owner, slot, n)) ?? '';
      const row = id === '' ? undefined : sigilById(id);
      if (row && row.slot === slot && m.sigils.has(id)) out.push({ row, rank: sigilRank(m.sigils.get(id) ?? 0) });
    }
  }
  return out;
}

/** Repairs a loaded save: unknown sigils are dropped; a socket holding an unowned, wrong-kind or already-socketed sigil is emptied;
 *  sockets past what a piece may have, or not numbered from 1, are closed. Returns true when anything changed. */
export function cleanSigilSave(m: MetaSave, dungeonsOpen = kDungeonsOpen): boolean {
  let changed = false;
  for (const id of [...m.sigils.keys()]) if (!sigilById(id)) { m.sigils.delete(id); changed = true; }
  const used = new Set<string>();
  for (const key of [...m.sockets.keys()].sort()) {
    const parts = key.split('.');
    const n = Number(parts[parts.length - 1]);
    const slot = slotOfSocket(key);
    const owner = parts.slice(0, -2).join('.');
    if (slot === undefined || !Number.isInteger(n) || n < 1 || n > maxSockets(dungeonsOpen) || (n > 1 && !m.sockets.has(socketKey(owner, slot, n - 1)))) {
      m.sockets.delete(key); changed = true; continue;
    }
    const id = m.sockets.get(key) ?? '';
    if (id === '') continue;
    const row = sigilById(id);
    if (!row || row.slot !== slot || !m.sigils.has(id) || used.has(id)) { m.sockets.set(key, ''); changed = true; continue; }
    used.add(id);
  }
  return changed;
}

// ---- finding sigils
/** Adds a sigil to the collection; a copy already owned becomes a rank's worth of rooms for it. Returns 'new' or 'rank'. */
export function grantSigil(m: MetaSave, id: string): 'new' | 'rank' {
  if (!m.sigils.has(id)) { m.sigils.set(id, 0); return 'new'; }
  m.sigils.set(id, (m.sigils.get(id) ?? 0) + kSocket.roomsPerRank);
  return 'rank';
}
/** Which sigil a drop gives: one the company lacks from that dungeon's set if any, else any of the set. `pick01` in [0, 1). */
export function pickSigil(m: MetaSave, dungeon: number, pick01: number): string | undefined {
  const set = kSigils.filter((s) => s.dungeon === dungeon);
  const missing = set.filter((s) => !m.sigils.has(s.id));
  const pool = missing.length > 0 ? missing : set;
  if (pool.length === 0) return undefined;
  return pool[Math.min(pool.length - 1, Math.floor(pick01 * pool.length))].id;
}
/** Whether a cleared room drops a sigil: the first boss clear is sure, later ones and Elites roll. */
export function sigilDrops(m: MetaSave, source: 'boss' | 'elite', roll01: number): boolean {
  if (source === 'boss') return (kSocket.bossFirstClear && m.bossKills <= 1) || roll01 < kSocket.bossChance;
  return roll01 < kSocket.eliteChance;
}
/** Rooms cleared count toward every socketed sigil of the classes that took part. */
export function addSigilRooms(m: MetaSave, owners: readonly string[], rooms: number): void {
  if (rooms <= 0) return;
  const seen = new Set<string>();
  for (const o of owners) {
    const g = gearOwner(o);
    if (seen.has(g)) continue;
    seen.add(g);
    for (const { row } of sigilsOf(m, g)) m.sigils.set(row.id, (m.sigils.get(row.id) ?? 0) + rooms);
  }
}

/** The rank-scaled values a sigil puts on a hero. */
export function sigilFx(row: SigilRow, rank: number): SigilFx {
  const f = rankFactor(rank);
  return { id: row.id, v: row.value * f, v2: row.id === 'BulwarkStone' ? row.value2 * f : row.value2, v3: row.value3, top: rank >= kSocket.maxRank };
}
/** Gives every hero in the sim its class's socketed sigils. Idempotent. */
export function applySigilsToSim(sim: CombatSim, m: MetaSave): void {
  for (const u of sim.getUnits()) {
    if (u.enemy || u.summon) continue;
    sim.setSigils(u.id, sigilsOf(m, u.name).map(({ row, rank }) => sigilFx(row, rank)));
  }
}
