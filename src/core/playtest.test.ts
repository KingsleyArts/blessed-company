import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { dungeonCast, dungeonById, kDungeons, kHomeDungeon } from './dungeon';
import { heroLevel } from './heroLevel';
import { defaultLabConfig, kLabEncounters, labPaths, normalizeLab } from './labConfig';
import { labNumberRows } from './labNumbers';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';
import { emptyPlaytestLog, parsePlaytestLog, playtestText, recordPlaytestRun } from './playtestLog';
import { heroPath, pathsOf } from './promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';

const make = (): RunManager => new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));

describe('setting the playtest party by hand', () => {
  it('is refused outside the playtest save', () => {
    const rm = make();
    rm.skipTraining();
    expect(rm.playtestSetLevel(20, {})).toBe(false);
    expect(rm.playtestGiveFaith(400)).toBe(false);
    expect(rm.playtestSkipTraining()).toBe(false);
  });

  it('gives the advanced class from level 10, requires one above it and takes it back below', () => {
    const rm = make();
    rm.setPlaytest(true);
    expect(rm.playtestSkipTraining()).toBe(true);
    const party = rm.getTempleSnapshot().roster.filter((r) => r.active).map((r) => r.className);
    const hero = party[0], second = pathsOf(hero)[1] ?? pathsOf(hero)[0];
    const at = (level: number, paths: Record<string, string> = {}) => {
      expect(rm.playtestSetLevel(level, paths)).toBe(true);
      return [heroLevel(rm.getMeta(), hero), heroPath(rm.getMeta(), hero)?.id];
    };
    expect(at(10)).toEqual([10, undefined]);
    expect(at(10, { [hero]: second.id })).toEqual([10, second.id]);
    expect(at(14)).toEqual([14, pathsOf(hero)[0].id]);
    expect(at(4, { [hero]: second.id })).toEqual([4, undefined]);
  });
});

describe('the playtest log', () => {
  it('keeps each expedition and every level passed, and survives being saved', () => {
    const log = emptyPlaytestLog();
    log.playSeconds = 600;
    log.runSeconds = 500;
    recordPlaytestRun(log, { dungeon: 'InfestedForest', victory: false, floor: 4, xp: 300, heroes: [{ id: 'ftr_01', level: 3 }], levelUps: [{ hero: 'ftr_01', from: 1, to: 3 }] });
    expect(log.levels.map((l) => [l.level, l.at, l.run])).toEqual([[2, 600, 1], [3, 600, 1]]);
    expect([log.runs[0].seconds, log.runSeconds]).toEqual([500, 0]);
    expect(parsePlaytestLog(JSON.stringify(log))).toEqual(log);
    expect(playtestText(log, (id) => id)).toContain('1. Infested Forest: lost on floor 4, 0:08:20, 300 XP. ftr_01 3');
  });

  it('starts empty from nothing or from a damaged save', () => {
    expect(parsePlaytestLog(undefined)).toEqual(emptyPlaytestLog());
    expect(parsePlaytestLog('{not json')).toEqual(emptyPlaytestLog());
    expect(parsePlaytestLog('{"dungeon":"Nowhere","runs":5}').dungeon).toBe(kHomeDungeon.id);
  });

  it('is told about a finished expedition, in the dungeon it was in', () => {
    const session = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1, enemyMult: 0.04 }));
    session.rm.chooseDungeon('ArcaneRuins');
    session.runAll();
    const s = session.rm.getPlaytestSummary()!;
    expect([s.dungeon, s.floor]).toEqual(['ArcaneRuins', 10]);
    expect(s.levelUps.length).toBeGreaterThan(0);
    for (const h of s.heroes) expect(h.level).toBeGreaterThan(1);
  }, 120000);
});

describe('the laboratory in another dungeon', () => {
  it('fields that dungeon\'s enemies in each encounter, with their numbers', () => {
    for (const d of kDungeons) {
      for (const e of kLabEncounters) for (const n of dungeonCast(d, [...e.enemies, ...e.waveEnemies])) expect(data.findEnemy(n), `${d.id} ${e.id}: ${n}`).toBeTruthy();
    }
    const config = { ...defaultLabConfig(), dungeon: 'ForgottenCrypt', encounter: 'cutthroat' };
    const rm = make();
    rm.startLab(config);
    expect(rm.getFlow().site.id).toBe('ForgottenCrypt');
    const crypt = dungeonById('ForgottenCrypt');
    const fielded = rm.getSim()!.getUnits().filter((u) => u.enemy).map((u) => u.name);
    expect([...new Set(fielded)]).toEqual([crypt.melee]);
    // Every dungeon's enemies are listed, each under its own dungeon.
    const all = labNumberRows(data, config, 1.1).filter((r) => r.enemy);
    expect(all.filter((r) => r.section === 'ForgottenCrypt').map((r) => r.id)).toEqual([crypt.melee, crypt.ranged, crypt.heavy, crypt.support]);
    expect(all.filter((r) => r.section === kHomeDungeon.id).map((r) => r.id)).toContain('Grunt');
  });

  it('gives heroes their advanced class, and one to every hero above level 10', () => {
    expect(normalizeLab({ ...defaultLabConfig(), level: 10 }).paths).toEqual({});
    const c = normalizeLab({ ...defaultLabConfig(), level: 15 });
    const paths = labPaths(c);
    expect(Object.keys(paths).sort()).toEqual(c.heroes.map((h) => h.id).sort());
    expect(labPaths(normalizeLab({ ...c, level: 5 }))).toEqual({});   // nothing sticks when the level comes back down
    const rm = make();
    rm.startLab(c);
    for (const h of c.heroes) {
      expect(heroPath(rm.getMeta(), h.id)?.id).toBe(paths[h.id]);
      expect(heroLevel(rm.getMeta(), h.id)).toBe(15);
    }
  });
});
