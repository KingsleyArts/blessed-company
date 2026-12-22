// Guild requests (director Dec 22; reports/plans/guild-quests-draft-dec22.md): goals an ordinary expedition can meet. The board offers a
// few, a new set after each finished expedition; an accepted request stays until it is met or dropped, and pays Faith and Renown (less
// each time it has been done). A request counts only for expeditions started after it was accepted. Values in data/QuestData.csv and
// ProgressionData.csv (all DRAFT). Pure rules code: no Phaser imports.
import { QuestData } from '../data/generated';
import type { MetaSave } from './metaSave';
import { kRanks, rankOfLevel } from './rank';
import { kProgression } from './progression';

export type QuestKind = 'Reach' | 'Hunt' | 'Flawless' | 'SmallParty' | 'Class' | 'Boss';
export interface Quest { id: string; name: string; kind: QuestKind; value: number; extra: string; minRank: string; faith: number; renown: number; text: string }

export const kQuests: readonly Quest[] = (QuestData as readonly Record<string, unknown>[]).map((r) => ({
  id: String(r.Id), name: String(r.Name), kind: String(r.Kind) as QuestKind, value: Number(r.Value) || 1, extra: String(r.Extra ?? ''),
  minRank: String(r.MinRank), faith: Number(r.Faith) || 0, renown: Number(r.Renown) || 0, text: String(r.Text),
}));
export const questById = (id: string): Quest | undefined => kQuests.find((q) => q.id === id);

/** What the run recorded, for checking a request. */
export interface QuestFacts {
  floorReached: number;
  /** Floors cleared before any hero was knocked out. */
  cleanFloors: number;
  kills: number;
  bosses: number;
  /** The basic class of each hero on the expedition. */
  partyClasses: readonly string[];
}

export function questMet(q: Quest, f: QuestFacts): boolean {
  switch (q.kind) {
    case 'Reach': return f.floorReached >= q.value;
    case 'Hunt': return f.kills >= q.value;
    case 'Flawless': return f.cleanFloors >= q.value;
    case 'SmallParty': return f.floorReached >= q.value && f.partyClasses.length <= Number(q.extra || 1);
    case 'Class': return f.floorReached >= q.value && q.extra.split('|').every((c) => (c.startsWith('!') ? !f.partyClasses.includes(c.slice(1)) : f.partyClasses.includes(c)));
    case 'Boss': return f.bosses >= q.value;
    default: return false;
  }
}

/** The average guild rank of the party (by index, rounded down): what the board may offer. */
export function partyRankIndex(levels: readonly number[]): number {
  if (levels.length === 0) return 0;
  const sum = levels.reduce((a, l) => a + kRanks.findIndex((r) => r.id === rankOfLevel(l).id), 0);
  return Math.floor(sum / levels.length);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; ++i) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
}

/** The requests on offer now. The draw depends only on the save's seed, how many expeditions have finished and the party's rank when the
 *  last one did (kept in the save), so neither reloading nor changing the party changes it; an accepted one leaves the offer and nothing replaces it until the next expedition. */
export function questOffer(m: MetaSave): Quest[] {
  return kQuests.filter((q) => kRanks.findIndex((r) => r.id === q.minRank) <= m.questRank)
    .sort((a, b) => hash(`${m.saveSeed}|${m.questRolls}|${a.id}`) - hash(`${m.saveSeed}|${m.questRolls}|${b.id}`))
    .slice(0, kProgression.questOfferSize)
    .filter((q) => !m.quests.includes(q.id));
}

/** Accepts an offered request; '' on success, else why not. */
export function acceptQuest(m: MetaSave, id: string): string {
  if (!questOffer(m).some((q) => q.id === id)) return 'not on offer';
  if (m.quests.length >= kProgression.questMaxAccepted) return 'too many accepted';
  m.quests.push(id);
  return '';
}

export function dropQuest(m: MetaSave, id: string): boolean {
  if (!m.quests.includes(id)) return false;
  m.quests = m.quests.filter((q) => q !== id);
  return true;
}

/** What a request pays this company now: the full pay the first time, a share after that. */
export function questPay(m: MetaSave, q: Quest): { faith: number; renown: number } {
  const share = (m.questsDone.get(q.id) ?? 0) > 0 ? kProgression.questRepeatPay : 1;
  return { faith: Math.round(q.faith * share), renown: Math.round(q.renown * share) };
}

export interface MetQuest { id: string; name: string; faith: number; renown: number }

/** Ends an expedition for the board: the accepted requests it met (of those accepted before it began) leave the accepted list, and the
 *  offer changes, drawn for `rankIndex`, the rank of the party that went. The caller pays them. */
export function finishQuests(m: MetaSave, atStart: readonly string[], f: QuestFacts, rankIndex: number): MetQuest[] {
  const met: MetQuest[] = [];
  for (const id of atStart) {
    const q = questById(id);
    if (!q || !m.quests.includes(id) || !questMet(q, f)) continue;
    met.push({ id, name: q.name, ...questPay(m, q) });
    m.questsDone.set(id, (m.questsDone.get(id) ?? 0) + 1);
    dropQuest(m, id);
  }
  ++m.questRolls;
  m.questRank = rankIndex;
  return met;
}
