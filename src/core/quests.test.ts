import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { makeMeta, metaEquals, parseMeta, resetProgress, serializeMeta } from './metaSave';
import { acceptQuest, dropQuest, finishQuests, kQuests, partyRankIndex, questMet, questOffer, questPay, type QuestFacts } from './quests';
import { addLogEntry, kLogKept, readLog } from './guildLog';
import { kProgression } from './progression';
import { kRanks } from './rank';

const facts = (over: Partial<QuestFacts> = {}): QuestFacts => ({ floorReached: 1, cleanFloors: 0, kills: 0, bosses: 0, partyClasses: ['BasicFighter', 'BasicHealer', 'BasicCaster'], ...over });
const top = kRanks.length - 1;
const all = facts({ floorReached: 99, cleanFloors: 99, kills: 9999, bosses: 9, partyClasses: ['BasicHealer', 'BasicCaster'] });

describe('guild requests', () => {
  it('every row is a known kind with a real rank and pays something', () => {
    for (const q of kQuests) {
      expect(['Reach', 'Hunt', 'Flawless', 'SmallParty', 'Class', 'Boss'], q.id).toContain(q.kind);
      expect(kRanks.some((r) => r.id === q.minRank), q.id).toBe(true);
      expect(q.faith + q.renown, q.id).toBeGreaterThan(0);
      expect(questMet(q, all), q.id).toBe(true);
      expect(questMet(q, facts()), q.id).toBe(false);
    }
  });

  it('offers only what the party rank allows, the same until an expedition ends', () => {
    const m = makeMeta();
    m.saveSeed = 7;
    const offer = questOffer(m);
    expect(offer.length).toBe(Math.min(kProgression.questOfferSize, kQuests.filter((q) => q.minRank === 'F').length));
    expect(offer.every((q) => q.minRank === 'F')).toBe(true);
    expect(questOffer(m)).toEqual(offer);
    const seen = new Set<string>();
    m.questRank = top;
    for (let i = 0; i < 40; ++i) { m.questRolls = i; for (const q of questOffer(m)) seen.add(q.id); }
    expect(seen.size).toBe(kQuests.length);
    expect(partyRankIndex([1, 1, 1])).toBe(0);
    expect(partyRankIndex([])).toBe(0);
  });

  it('accepting takes it off the offer, up to the limit; only an offered one can be taken', () => {
    const m = makeMeta();
    m.questRank = top;
    const offer = questOffer(m);
    expect(acceptQuest(m, 'nothing')).not.toBe('');
    for (const q of offer.slice(0, kProgression.questMaxAccepted)) expect(acceptQuest(m, q.id)).toBe('');
    expect(questOffer(m).some((q) => m.quests.includes(q.id))).toBe(false);
    ++m.questRolls;
    const next = questOffer(m)[0];
    if (next) expect(acceptQuest(m, next.id)).not.toBe('');
    expect(dropQuest(m, m.quests[0])).toBe(true);
    expect(dropQuest(m, 'nothing')).toBe(false);
  });

  it('pays a request accepted before the expedition once, and less the next time', () => {
    const m = makeMeta();
    const q = kQuests[0];
    m.quests = [q.id];
    expect(finishQuests(m, [], all, 0)).toEqual([]);   // accepted after the run began
    expect(finishQuests(m, [q.id], facts(), 0)).toEqual([]);   // not met: it stays
    expect(m.quests).toEqual([q.id]);
    expect(finishQuests(m, [q.id], all, 2)).toEqual([{ id: q.id, name: q.name, faith: q.faith, renown: q.renown }]);
    expect(m.quests).toEqual([]);
    expect(finishQuests(m, [q.id], all, 2)).toEqual([]);   // dropped or paid: nothing again
    expect(questPay(m, q).faith).toBe(Math.round(q.faith * kProgression.questRepeatPay));
    expect(m.questRolls).toBe(4);
    expect(m.questRank).toBe(2);
  });

  it('is saved, loaded and wiped with the progress; an old save has none', () => {
    const m = makeMeta();
    m.quests = [kQuests[0].id];
    m.questsDone.set(kQuests[1].id, 2);
    m.questRolls = 3;
    addLogEntry(m, { dungeon: 'GoblinCave', floor: 4, victory: false, rankUps: ['Bram reached rank E: 2 behavior slots, more'], requests: ['First Steps'] });
    const back = parseMeta(serializeMeta(m)).meta;
    expect(metaEquals(back, m)).toBe(true);
    expect(readLog(back)[0]).toEqual({ dungeon: 'GoblinCave', floor: 4, victory: false, rankUps: ['Bram reached rank E: 2 behavior slots, more'], requests: ['First Steps'] });
    expect(serializeMeta(makeMeta())).not.toContain('quest');
    resetProgress(back);
    expect([back.quests, back.questsDone.size, back.questRolls, back.log]).toEqual([[], 0, 0, []]);
  });

  it('keeps only the latest expeditions, newest first', () => {
    const m = makeMeta();
    for (let i = 1; i <= kLogKept + 3; ++i) addLogEntry(m, { dungeon: 'GoblinCave', floor: i, victory: false, rankUps: [], requests: [] });
    expect(readLog(m)).toHaveLength(kLogKept);
    expect(readLog(m)[0].floor).toBe(kLogKept + 3);
  });
});

describe('guild requests in a run', () => {
  const guild = () => {
    const store = new MemoryMetaStore();
    const done = makeMeta();
    Object.assign(done, { tutorialDone: true, training2Done: true, saveSeed: 7 });
    store.save(serializeMeta(done));
    return new RunManager(data, store, makeRunManagerOptions({ companyRoster: true, priestFromStart: true }));
  };

  it('accepts from the board, and an abandoned run changes nothing', () => {
    const rm = guild();
    const board = rm.getQuestBoard();
    expect(board.valid).toBe(true);
    const q = board.offer[0];
    expect(rm.templeBuy(`QuestAccept:${q.id}`)).toBe(true);
    expect(rm.getQuestBoard().accepted.map((x) => x.id)).toEqual([q.id]);
    rm.startRunWithFights(1);
    rm.abandonRun();
    expect(rm.getRunResults().quests).toEqual([]);
    expect(rm.getQuestBoard().accepted.map((x) => x.id)).toEqual([q.id]);
    expect(rm.getArchive().entries).toHaveLength(0);   // given up before any room: it did not happen
    expect(rm.getQuestBoard().offer.map((x) => x.id)).toEqual(board.offer.slice(1).map((x) => x.id));
    expect(rm.templeBuy(`QuestDrop:${q.id}`)).toBe(true);
    expect(rm.getQuestBoard().accepted).toEqual([]);
  });
});
