import { describe, expect, it } from 'vitest';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { loadCombatData } from './combatData';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';
import { dungeonChoices, dungeonOpen, kDungeons, kHomeDungeon, pickedDungeon } from './dungeon';
import { makeMeta, parseMeta, serializeMeta } from './metaSave';

const [first, second, third] = kDungeons;

describe('dungeon picker: each dungeon opens once the one before it is won', () => {
  it('a new company has only the first', () => {
    const m = makeMeta();
    expect(kDungeons.filter((d) => dungeonOpen(m, d.id)).map((d) => d.id)).toEqual([kHomeDungeon.id]);
    expect(pickedDungeon(m).id).toBe(first.id);
  });

  it('a win opens the next one only', () => {
    const m = makeMeta();
    m.dungeonsWon = [first.id];
    expect(dungeonOpen(m, second.id)).toBe(true);
    expect(dungeonOpen(m, third.id)).toBe(false);
    expect(dungeonChoices(m, () => 0).find((c) => c.id === third.id)!.needs).toBe(second.name);
  });

  it('a save from before wins were recorded counts its boss kill', () => {
    const m = makeMeta();
    m.bossKills = 1;
    expect(dungeonOpen(m, second.id)).toBe(true);
  });

  it('a pick that is not open, or unknown, falls back to the first', () => {
    const m = makeMeta();
    for (const id of [third.id, 'NoSuchPlace']) { m.dungeonSite = id; expect(pickedDungeon(m).id).toBe(first.id); }
  });

  it('wins and the pick survive a save', () => {
    const m = makeMeta();
    m.dungeonsWon = [first.id];
    m.dungeonSite = second.id;
    const back = parseMeta(serializeMeta(m)).meta;
    expect([back.dungeonsWon, back.dungeonSite]).toEqual([[first.id], second.id]);
  });

  it('winning an expedition opens the next dungeon, which can then be picked', () => {
    const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
    const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 25, temple: true, placement: 'director' }));
    expect(s.rm.selectDungeon(second.id)).toBe(false);
    let wins = 0;
    s.runAll((run) => {
      if (run.results.victory) ++wins;
      expect(s.rm.getMeta().dungeonsWon).toEqual(wins > 0 ? [first.id] : []);
    });
    expect(wins).toBeGreaterThan(0);
    expect(s.rm.selectDungeon(second.id)).toBe(true);
    expect(s.rm.getDungeonChoices().find((c) => c.picked)!.id).toBe(second.id);
  }, 120_000);
});
