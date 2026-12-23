// MetaSave port (Core/MetaSave.h): permanent (cross-run) data and its plain text serializer. Pure rules code: no Phaser imports.
// Format: one "key=value" per line, first real line "TolMeta=<version>". Unknown keys and blank / '#' lines are ignored; an
// unreadable value keeps its default and adds a warning. A file without the header is rejected (fresh meta, ok == false).
// The browser store (localStorage) lives outside src/core and uses serializeMeta / parseMeta unchanged.
import { cTrim, parseLongStrict, strtod } from './cstd';
import { fmtF } from './printf';
import { legacyIsEmpty, legacyRefund, makeLegacy } from './legacyBlessings';
import { kProgression } from './progression';
import { characterById, kCharacters } from './characters';
import { kSignatures } from './signature';
import { questById } from './quests';
import { kLogKept } from './guildLog';

export interface MetaSave {
  /** Permanent currency, shown as FAITH, saved as "faith" (v1: "gold"). */
  gold: number;
  /** The party's own money (Gold wallet, v2). */
  partyGold: number;
  priestUnlocked: boolean;
  bestFloor: number;
  /** Best floor in each dungeon after the first, by dungeon id (`bestFloor` is the first dungeon's: it gates unlocks and vows). */
  dungeonBest: Map<string, number>;
  /** The dungeons whose expedition was won, and the one picked for the next expedition ('' = the first). */
  dungeonsWon: string[];
  dungeonSite: string;
  /** "Warrior.Weapon" -> Temple level. Iterated in sorted key order (std::map) when it matters. */
  gearLevels: Map<string, number>;
  /** Hero XP by class (v3; levels are read from it, see heroLevel.ts). */
  heroXp: Map<string, number>;
  /** Tier 1 stats unlocked with Faith (kept in v3: they now grow with hero level). */
  unlockedStats: string[];
  /** Class -> promotion branch id (v3, see promotion.ts). */
  heroPath: Map<string, string>;
  /** Adventurer behaviors the player picked, by basic class, highest priority first (live game, director Dec 21). */
  heroTactics: Map<string, string[]>;
  /** Behaviors a hero learned beyond its two starters (director Dec 21), by hero id. */
  heroKnown: Map<string, string[]>;
  /** Hero id -> the signature it chose (signature.ts); absent means none. Validated when it is used, against the hero's advanced class and rank. */
  heroSignature: Map<string, string>;
  /** Sanctum upgrade ranks, unlocked Rare and Epic Essence ids, and the Vows chosen for the next expedition (v3). */
  sanctum: Map<string, number>;
  essenceUnlocks: string[];
  vows: string[];
  activeParty: string[];
  /** Roster characters recruited in the Temple (Dec 9; the starters are owned without being listed). Saved only when not empty. */
  recruits: string[];
  /** Guild requests: the accepted ones, how often each was met, and the expeditions finished (which redraws the offer). */
  quests: string[];
  questsDone: Map<string, number>;
  questRolls: number;
  questRank: number;
  /** The last expeditions, newest first, for the Archive (see guildLog.ts). */
  log: string[];
  /** Not saved: the run manager sets it from its options. True = the roster is the 20 characters (live game); false = the shipped heroes (tests, soaks). */
  companyRoster: boolean;
  // ---- New-player progression (v4, Dec 9). Company roster only; ignored by the shipped-heroes mode.
  /** Training 1 (the fixed-party expedition) was finished or skipped: the other starters join and party choice opens. */
  tutorialDone: boolean;
  /** Training 2 (change the party, then a short expedition; v5, Dec 9) was finished or skipped: normal expeditions and recruitment open. */
  training2Done: boolean;
  /** Training's permits were paid (once per save, at the end of Training 2 or on a skip). */
  tutorialRewarded: boolean;
  /** The fourth expedition slot is unlocked for good. */
  slot4: boolean;
  /** Recruitment permits held, Renown toward the next one, and permits earned from Renown so far (each needs more). */
  permits: number;
  renown: number;
  permitsEarned: number;
  /** The standard offer drawn and not yet chosen from (character ids; saved so reloading cannot reroll it). */
  recruitOffer: string[];
  /** Offers drawn so far and this save's seed: together they seed the next offer. */
  recruitRolls: number;
  saveSeed: number;
  /** Things to tell the player in the Office once: 'tutorial', 'slot4', 'permit'. */
  notices: string[];
  masterVolume: number;
  defaultSpeed: number;
  // ---- Sockets and Sigils (Phase 8, director Dec 14).
  /** Owned sigil id -> rooms cleared while socketed (its rank comes from this, see sigils.ts). */
  sigils: Map<string, number>;
  /** Open sockets: "BasicFighter.Weapon.1" -> the sigil id in it, '' when empty. */
  sockets: Map<string, string>;
  /** Times the company has beaten the dungeon boss (the first clear pays a sure sigil). */
  bossKills: number;
}

export function makeMeta(): MetaSave {
  return {
    gold: 0, partyGold: 0, priestUnlocked: false, bestFloor: 0, dungeonBest: new Map(), dungeonsWon: [], dungeonSite: '', gearLevels: new Map(), heroXp: new Map(), unlockedStats: [], heroPath: new Map(), heroTactics: new Map(), heroKnown: new Map(), heroSignature: new Map(), sanctum: new Map(), essenceUnlocks: [], vows: [],
    activeParty: [], recruits: [], companyRoster: false, masterVolume: 1.0, defaultSpeed: 1,
    tutorialDone: false, training2Done: false, tutorialRewarded: false, slot4: false, permits: 0, renown: 0, permitsEarned: 0, recruitOffer: [], recruitRolls: 0, saveSeed: 0, notices: [],
    sigils: new Map(), sockets: new Map(), bossKills: 0, quests: [], questsDone: new Map(), questRolls: 0, questRank: 0, log: [],
  };
}

export function cloneMeta(m: MetaSave): MetaSave {
  return {
    ...m, dungeonBest: new Map(m.dungeonBest), dungeonsWon: [...m.dungeonsWon], gearLevels: new Map(m.gearLevels), heroXp: new Map(m.heroXp), unlockedStats: [...m.unlockedStats], heroPath: new Map(m.heroPath), heroTactics: new Map([...m.heroTactics].map(([k, v]) => [k, [...v]])), heroKnown: new Map([...m.heroKnown].map(([k, v]) => [k, [...v]])), heroSignature: new Map(m.heroSignature), sanctum: new Map(m.sanctum), essenceUnlocks: [...m.essenceUnlocks], vows: [...m.vows], activeParty: [...m.activeParty], recruits: [...m.recruits],
    recruitOffer: [...m.recruitOffer], notices: [...m.notices], sigils: new Map(m.sigils), sockets: new Map(m.sockets), quests: [...m.quests], questsDone: new Map(m.questsDone), log: [...m.log],
  };
}

/** Wipes progress (gold, Priest unlock, best floor, Temple buys, party); settings stay. */
export function resetProgress(m: MetaSave): void {
  m.gold = 0;
  m.partyGold = 0;
  m.activeParty = [];
  m.recruits = [];
  m.tutorialDone = false;
  m.training2Done = false;
  m.tutorialRewarded = false;
  m.slot4 = false;
  m.permits = 0;
  m.renown = 0;
  m.permitsEarned = 0;
  m.recruitOffer = [];
  m.recruitRolls = 0;
  m.saveSeed = 0;
  m.notices = [];
  m.priestUnlocked = false;
  m.bestFloor = 0;
  m.dungeonBest = new Map();
  m.dungeonsWon = [];
  m.dungeonSite = '';
  m.gearLevels = new Map();
  m.sigils = new Map();
  m.sockets = new Map();
  m.bossKills = 0;
  m.heroXp = new Map();
  m.unlockedStats = [];
  m.heroPath = new Map();
  m.heroTactics = new Map();
  m.heroKnown = new Map();
  m.heroSignature = new Map();
  m.sanctum = new Map();
  m.essenceUnlocks = [];
  m.vows = [];
  m.quests = [];
  m.questsDone = new Map();
  m.questRolls = 0;
  m.questRank = 0;
  m.log = [];
}

/** std::map's order (byte-wise for ASCII keys). */
export const sortedKeys = (m: ReadonlyMap<string, number>): string[] => [...m.keys()].sort();

const mapsEqual = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean =>
  a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const arraysEqual = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

export function metaEquals(a: MetaSave, b: MetaSave): boolean {
  return arraysEqual(a.quests, b.quests) && mapsEqual(a.questsDone, b.questsDone) && a.questRolls === b.questRolls && a.questRank === b.questRank && arraysEqual(a.log, b.log) && a.gold === b.gold && a.partyGold === b.partyGold && a.priestUnlocked === b.priestUnlocked && a.bestFloor === b.bestFloor && mapsEqual(a.dungeonBest, b.dungeonBest) && arraysEqual(a.dungeonsWon, b.dungeonsWon) && a.dungeonSite === b.dungeonSite &&
    mapsEqual(a.gearLevels, b.gearLevels) && mapsEqual(a.heroXp, b.heroXp) && a.masterVolume === b.masterVolume && a.defaultSpeed === b.defaultSpeed &&
    arraysEqual(a.activeParty, b.activeParty) && arraysEqual(a.recruits, b.recruits) && arraysEqual(a.unlockedStats, b.unlockedStats) &&
    mapsEqual(a.sanctum, b.sanctum) && arraysEqual(a.essenceUnlocks, b.essenceUnlocks) && arraysEqual(a.vows, b.vows) &&
    a.heroPath.size === b.heroPath.size && [...a.heroPath].every(([k, v]) => b.heroPath.get(k) === v) &&
    a.heroSignature.size === b.heroSignature.size && [...a.heroSignature].every(([k, v]) => b.heroSignature.get(k) === v) &&
    a.heroKnown.size === b.heroKnown.size && [...a.heroKnown].every(([k, v]) => b.heroKnown.get(k)?.join('+') === v.join('+')) &&
    a.heroTactics.size === b.heroTactics.size && [...a.heroTactics].every(([k, v]) => b.heroTactics.get(k)?.join('+') === v.join('+')) &&
    a.tutorialDone === b.tutorialDone && a.training2Done === b.training2Done && a.tutorialRewarded === b.tutorialRewarded && a.slot4 === b.slot4 && a.permits === b.permits && a.renown === b.renown &&
    a.permitsEarned === b.permitsEarned && arraysEqual(a.recruitOffer, b.recruitOffer) && a.recruitRolls === b.recruitRolls && a.saveSeed === b.saveSeed &&
    arraysEqual(a.notices, b.notices) && a.bossKills === b.bossKills && mapsEqual(a.sigils, b.sigils) &&
    a.sockets.size === b.sockets.size && [...a.sockets].every(([k, v]) => b.sockets.get(k) === v);
}

/** v4 (Dec 9): the new-player keys. A v3 file is migrated on load (see migrateV3). v5 (Dec 9): Training 2 (a v4 save past Training is past both). */
export const kMetaVersion = 5;
export const kMetaMaxGold = 2000000000;

export function serializeMeta(m: MetaSave): string {
  let out = `TolMeta=${kMetaVersion}\n`;
  out += `faith=${m.gold}\n`;
  out += `partyGold=${m.partyGold}\n`;
  out += `priestUnlocked=${m.priestUnlocked ? '1' : '0'}\n`;
  out += `bestFloor=${m.bestFloor}\n`;
  if (m.dungeonBest.size > 0) out += `dungeonBest=${sortedKeys(m.dungeonBest).map((k) => `${k}:${m.dungeonBest.get(k)}`).join('|')}\n`;
  if (m.dungeonsWon.length > 0) out += `dungeonsWon=${m.dungeonsWon.join('|')}\n`;
  if (m.dungeonSite !== '') out += `dungeonSite=${m.dungeonSite}\n`;
  out += `activeParty=${m.activeParty.join('|')}\n`;
  if (m.recruits.length > 0) out += `recruits=${m.recruits.join('|')}\n`;
  // v4 keys, written only when they differ from a new save (so old fixtures keep their exact text).
  if (m.tutorialDone) out += 'tutorial=1\n';
  if (m.training2Done) out += 'training2=1\n';
  if (m.tutorialRewarded) out += 'tutorialReward=1\n';
  if (m.slot4) out += 'slot4=1\n';
  if (m.permits > 0) out += `permits=${m.permits}\n`;
  if (m.renown > 0) out += `renown=${m.renown}\n`;
  if (m.permitsEarned > 0) out += `permitsEarned=${m.permitsEarned}\n`;
  if (m.recruitOffer.length > 0) out += `recruitOffer=${m.recruitOffer.join('|')}\n`;
  if (m.recruitRolls > 0) out += `recruitRolls=${m.recruitRolls}\n`;
  if (m.saveSeed !== 0) out += `saveSeed=${m.saveSeed}\n`;
  if (m.notices.length > 0) out += `notices=${m.notices.join('|')}\n`;
  const levels = (key: string, mp: ReadonlyMap<string, number>): void => {
    const parts: string[] = [];
    for (const k of sortedKeys(mp)) {
      const v = mp.get(k)!;
      if (v > 0) parts.push(`${k}:${v}`);
    }
    out += `${key}=${parts.join('|')}\n`;
  };
  levels('gearLevels', m.gearLevels);
  levels('heroXp', m.heroXp);
  levels('sanctum', m.sanctum);
  if (m.sigils.size > 0) out += `sigils=${sortedKeys(m.sigils).map((k) => `${k}:${m.sigils.get(k)}`).join('|')}\n`;
  if (m.sockets.size > 0) out += `sockets=${[...m.sockets.keys()].sort().map((k) => `${k}:${m.sockets.get(k) || '-'}`).join('|')}\n`;
  if (m.bossKills > 0) out += `bossKills=${m.bossKills}\n`;
  if (m.quests.length > 0) out += `quests=${m.quests.join('|')}\n`;
  if (m.questsDone.size > 0) out += `questsDone=${sortedKeys(m.questsDone).map((k) => `${k}:${m.questsDone.get(k)}`).join('|')}\n`;
  if (m.questRolls > 0) out += `questRolls=${m.questRolls}\n`;
  if (m.questRank > 0) out += `questRank=${m.questRank}\n`;
  if (m.log.length > 0) out += `log=${m.log.join('|')}\n`;
  out += `cardUnlocks=${m.essenceUnlocks.join('|')}
`;
  out += `vows=${m.vows.join('|')}
`;
  out += `heroPath=${[...m.heroPath].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${v}`).join('|')}\n`;
  if (m.heroSignature.size > 0) out += `heroSignature=${[...m.heroSignature].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${v}`).join('|')}\n`;
  if (m.heroKnown.size > 0) out += `heroKnown=${[...m.heroKnown].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${v.join('+')}`).join('|')}\n`;
  if (m.heroTactics.size > 0) out += `heroTactics=${[...m.heroTactics].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${v.join('+')}`).join('|')}\n`;
  out += `unlockedStats=${m.unlockedStats.join('|')}
`;
  out += `masterVolume=${fmtF(m.masterVolume, 4)}\n`;
  out += `defaultSpeed=${m.defaultSpeed}\n`;
  return out;
}

/** A save from before the new-player keys (v3 or older). A save that has played (any floor, XP or recruit) counts as past the
 *  Training expedition and gets its permits, so nobody loses the first recruitment; the fourth slot opens if its floor was already
 *  cleared. A save that never played starts with Training like a new one. Nothing already in the save is removed. */
export function migrateV3(m: MetaSave, notes: string[] = []): void {
  const played = m.bestFloor > 0 || m.heroXp.size > 0 || m.recruits.length > 0;
  if (played && !m.tutorialDone) {
    m.tutorialDone = true;
    m.training2Done = true;
    if (!m.tutorialRewarded) { m.tutorialRewarded = true; m.permits += kProgression.tutorialPermits; }
    notes.push('older save: Training marked done, its recruitment letters granted');
  }
  if (!m.slot4 && m.bestFloor > kProgression.fourthSlotFloor) {
    m.slot4 = true;
    notes.push('older save: fourth party slot unlocked by its best floor');
  }
}

export interface MetaParseResult {
  meta: MetaSave;
  ok: boolean;
  warnings: string[];
}

const fresh = (): MetaParseResult => ({ meta: makeMeta(), ok: false, warnings: [] });

/** Splits on '|' and trims each cell (empty cells dropped by the callers). */
const cells = (val: string): string[] => val.split('|').map(cTrim);

export function parseMeta(text: string): MetaParseResult {
  const r: MetaParseResult = { meta: makeMeta(), ok: false, warnings: [] };
  let header = false;
  let version = kMetaVersion;
  const legacy = makeLegacy();
  for (const raw of text.split('\n')) {
    const line = cTrim(raw);
    if (line === '' || line[0] === '#') continue;
    const eq = line.indexOf('=');
    if (eq < 0) {
      if (!header) return fresh();
      r.warnings.push(`ignored line without '=': ${line.slice(0, 40)}`);
      continue;
    }
    const key = cTrim(line.slice(0, eq));
    const val = cTrim(line.slice(eq + 1));
    if (!header) {
      const v = parseLongStrict(val);
      if (key !== 'TolMeta' || v === undefined || v < 1) return fresh();
      header = true;
      version = v;
      if (v > kMetaVersion) r.warnings.push('file is from a newer version; unknown keys ignored');
      continue;
    }
    const bad = (name: string): void => {
      r.warnings.push(`bad ${name}: ${val.slice(0, 24)}`);
    };
    if (key === 'partyGold') {
      let iv = parseLongStrict(val);
      if (iv === undefined) { bad('partyGold'); continue; }
      if (iv < 0 || iv > kMetaMaxGold) { r.warnings.push('partyGold out of range, clamped'); iv = iv < 0 ? 0 : kMetaMaxGold; }
      r.meta.partyGold = iv;
    } else if (key === 'faith' || key === 'gold') {
      let iv = parseLongStrict(val);
      if (iv === undefined) { bad('faith'); continue; }
      if (iv < 0 || iv > kMetaMaxGold) { r.warnings.push('gold out of range, clamped'); iv = iv < 0 ? 0 : kMetaMaxGold; }
      r.meta.gold = iv;
    } else if (key === 'priestUnlocked') {
      const iv = parseLongStrict(val);
      if (iv === undefined || (iv !== 0 && iv !== 1)) { bad('priestUnlocked'); continue; }
      r.meta.priestUnlocked = iv === 1;
    } else if (key === 'bestFloor') {
      let iv = parseLongStrict(val);
      if (iv === undefined) { bad('bestFloor'); continue; }
      if (iv < 0 || iv > 100000) { r.warnings.push('bestFloor out of range, clamped'); iv = iv < 0 ? 0 : 100000; }
      r.meta.bestFloor = iv;
    } else if (key === 'dungeonsWon') {
      for (const t of cells(val)) if (t !== '' && !r.meta.dungeonsWon.includes(t)) r.meta.dungeonsWon.push(t);
    } else if (key === 'dungeonSite') {
      r.meta.dungeonSite = val;
    } else if (key === 'dungeonBest') {
      for (const t of cells(val)) { const [k, v] = t.split(':'); const n = parseLongStrict(v ?? ''); if (k && n !== undefined && n > 0) r.meta.dungeonBest.set(k, Math.min(n, 100000)); else if (t !== '') bad('dungeonBest'); }
    } else if (key === 'cardUnlocks') {
      for (const t of cells(val)) if (t !== '' && !r.meta.essenceUnlocks.includes(t)) r.meta.essenceUnlocks.push(t);
    } else if (key === 'vows') {
      for (const t of cells(val)) if (t !== '' && !r.meta.vows.includes(t)) r.meta.vows.push(t);
    } else if (key === 'heroPath') {
      for (const t of cells(val)) { const [k, v] = t.split(':'); if (k && v) r.meta.heroPath.set(k, v === 'Trapper' ? 'Ranger' : v); }   // the Trapper (testing builds only) became the Ranger, Dec 22
    } else if (key === 'heroSignature') {
      for (const t of cells(val)) { const [k, v] = t.split(':'); if (k && v && characterById(k) && kSignatures.has(v)) r.meta.heroSignature.set(k, v); }
    } else if (key === 'heroKnown') {
      for (const t of cells(val)) { const [k, v] = t.split(':'); const ids = (v ?? '').split('+').filter((x) => x !== '').slice(0, 24); if (k && characterById(k) && ids.length) r.meta.heroKnown.set(k, ids); }
    } else if (key === 'heroTactics') {
      const byClass = new Map<string, string[]>();
      for (const t of cells(val)) {
        const [k, v] = t.split(':'); const ids = (v ?? '').split('+').filter((x) => x !== '').slice(0, 24);
        if (!k || !ids.length) continue;
        if (characterById(k)) r.meta.heroTactics.set(k, ids);   // a hero's own column (director Dec 21: behaviors belong to the hero, not the class)
        else byClass.set(k, ids);   // an older save kept one column per basic class: every hero of that class starts with a copy
      }
      for (const [cls, ids] of byClass) for (const c of kCharacters) if (c.Class === cls && !r.meta.heroTactics.has(c.Id)) r.meta.heroTactics.set(c.Id, [...ids]);
    } else if (key === 'unlockedStats') {
      for (const t of cells(val)) if (t !== '' && !r.meta.unlockedStats.includes(t)) r.meta.unlockedStats.push(t);
    } else if (key === 'recruits') {
      for (const t of cells(val)) if (t !== '' && !r.meta.recruits.includes(t)) r.meta.recruits.push(t);
    } else if (key === 'recruitOffer') {
      for (const t of cells(val)) if (t !== '' && !r.meta.recruitOffer.includes(t) && r.meta.recruitOffer.length < 8) r.meta.recruitOffer.push(t);
    } else if (key === 'notices') {
      for (const t of cells(val)) if (t !== '' && !r.meta.notices.includes(t)) r.meta.notices.push(t);
    } else if (key === 'tutorial' || key === 'training2' || key === 'tutorialReward' || key === 'slot4') {
      const iv = parseLongStrict(val);
      if (iv === undefined || (iv !== 0 && iv !== 1)) { bad(key); continue; }
      if (key === 'tutorial') r.meta.tutorialDone = iv === 1;
      else if (key === 'training2') r.meta.training2Done = iv === 1;
      else if (key === 'tutorialReward') r.meta.tutorialRewarded = iv === 1;
      else r.meta.slot4 = iv === 1;
    } else if (key === 'permits' || key === 'renown' || key === 'permitsEarned' || key === 'recruitRolls' || key === 'saveSeed') {
      let iv = parseLongStrict(val);
      if (iv === undefined) { bad(key); continue; }
      const cap = key === 'saveSeed' ? 2147483647 : 1000000;
      if (iv < 0 || iv > cap) { r.warnings.push(`${key} out of range, clamped`); iv = iv < 0 ? 0 : cap; }
      if (key === 'permits') r.meta.permits = iv;
      else if (key === 'renown') r.meta.renown = iv;
      else if (key === 'permitsEarned') r.meta.permitsEarned = iv;
      else if (key === 'recruitRolls') r.meta.recruitRolls = iv;
      else r.meta.saveSeed = iv;
    } else if (key === 'activeParty') {
      for (const t of cells(val)) if (t !== '' && r.meta.activeParty.length < 8) r.meta.activeParty.push(t);
    } else if (key === 'gearLevels' || key === 'heroXp' || key === 'sanctum' || key === 'partyLuck' || key === 'statLevels') {
      const dst = key === 'gearLevels' ? r.meta.gearLevels : key === 'heroXp' ? r.meta.heroXp : key === 'sanctum' ? r.meta.sanctum : key === 'partyLuck' ? legacy.partyLuck : legacy.statLevels;
      for (const t of cells(val)) {
        if (t === '') continue;
        const colon = t.lastIndexOf(':');
        let lv = colon <= 0 ? undefined : parseLongStrict(t.slice(colon + 1));
        if (lv === undefined) {
          r.warnings.push(`bad ${key} entry: ${t.slice(0, 24)}`);
          continue;
        }
        const cap = key === 'statLevels' || key === 'heroXp' ? 100000 : 1000;
        if (lv < 0 || lv > cap) { r.warnings.push(`${key} level out of range, clamped`); lv = lv < 0 ? 0 : cap; }
        dst.set(t.slice(0, colon), lv);
      }
    } else if (key === 'sigils' || key === 'sockets') {
      for (const t of cells(val)) {
        if (t === '') continue;
        const colon = t.lastIndexOf(':');
        if (colon <= 0) { r.warnings.push(`bad ${key} entry: ${t.slice(0, 24)}`); continue; }
        const k = t.slice(0, colon), v = t.slice(colon + 1);
        if (key === 'sockets') { r.meta.sockets.set(k, v === '-' ? '' : v); continue; }
        let xp = parseLongStrict(v);
        if (xp === undefined) { r.warnings.push(`bad sigils entry: ${t.slice(0, 24)}`); continue; }
        if (xp < 0 || xp > 100000) { r.warnings.push('sigil rooms out of range, clamped'); xp = xp < 0 ? 0 : 100000; }
        r.meta.sigils.set(k, xp);
      }
    } else if (key === 'quests') {
      for (const t of cells(val)) if (questById(t) && !r.meta.quests.includes(t)) r.meta.quests.push(t);
    } else if (key === 'questsDone') {
      for (const t of cells(val)) { const [k, v] = t.split(':'); const n = parseLongStrict(v ?? ''); if (k && n !== undefined && n > 0) r.meta.questsDone.set(k, Math.min(n, 100000)); else if (t !== '') bad('questsDone'); }
    } else if (key === 'questRolls') {
      const iv = parseLongStrict(val);
      if (iv === undefined || iv < 0) { bad(key); continue; }
      r.meta.questRolls = Math.min(1000000, iv);
    } else if (key === 'questRank') {
      const iv = parseLongStrict(val);
      if (iv === undefined || iv < 0) { bad(key); continue; }
      r.meta.questRank = Math.min(100, iv);
    } else if (key === 'log') {
      for (const t of cells(val)) if (t !== '' && r.meta.log.length < kLogKept) r.meta.log.push(t);
    } else if (key === 'bossKills') {
      const iv = parseLongStrict(val);
      if (iv === undefined || iv < 0) { bad(key); continue; }
      r.meta.bossKills = Math.min(1000000, iv);
    } else if (key === 'masterVolume') {
      const p = strtod(val);
      if (val === '' || p === undefined || p.end !== val.length || Number.isNaN(p.value)) { bad('masterVolume'); continue; }
      r.meta.masterVolume = p.value < 0 ? 0 : p.value > 1 ? 1 : p.value;
    } else if (key === 'defaultSpeed') {
      const iv = parseLongStrict(val);
      if (iv === undefined || (iv !== 1 && iv !== 2 && iv !== 4)) { bad('defaultSpeed'); continue; }
      r.meta.defaultSpeed = iv;
    }
    // unknown keys: ignored on purpose (forward compatibility)
  }
  if (!header) return fresh();
  if (version < 3 && !legacyIsEmpty(legacy)) {   // the stat blessings are gone: give back what they cost
    r.meta.gold = Math.min(kMetaMaxGold, r.meta.gold + legacyRefund(legacy));
    r.warnings.push('stat blessings refunded as Guild Marks');
  }
  // A saved offer keeps only real recruits not hired yet (a damaged or hand-edited save could otherwise block recruitment for good).
  r.meta.recruitOffer = r.meta.recruitOffer.filter((id) => { const c = characterById(id); return !!c && !c.Starter && !r.meta.recruits.includes(id); });
  if (version < 4) migrateV3(r.meta);   // not a warning: nothing was wrong with the file
  if (version < 5 && r.meta.tutorialDone) r.meta.training2Done = true;   // a v4 save past Training already had its permit: no second Training
  if (r.meta.training2Done) r.meta.tutorialDone = true;   // Training 2 comes after Training 1 (a hand-edited file could say otherwise)
  r.ok = true;
  return r;
}
