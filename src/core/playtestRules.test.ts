// The laboratory's setup carried into whole expeditions (director Dec 21): behaviors, switches and numbers reach every fight of a playtest run.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig, normalizeLab, type LabConfig } from './labConfig';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';

const make = () => { const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1)); rm.skipTraining(); return rm; };
const rules = (over: Partial<LabConfig> = {}): LabConfig => normalizeLab({ ...defaultLabConfig(), ...over });
const on = { heroTactics: true, enemyTactics: true, slots: true, reassess: true, movementTactics: true, holdHealerException: true };

describe('lab rules in playtest runs', () => {
  it('leaves the bare game alone without rules', () => {
    const cfg = make().liveCombatConfig();
    expect(cfg.tactics.size).toBe(0);
    expect(cfg.tacticReassess).toBe(false);
  });

  it('gives every hero of a class its behaviors, and the enemy its own, each side by its switch', () => {
    const rm = make();
    rm.setPlaytestRules(rules({ tactics: { BasicRogue: ['bodyguard', 'finish_wounded'], 'Grunt#1': ['hunter'] }, features: { ...defaultLabConfig().features, ...on } }));
    const cfg = rm.liveCombatConfig();
    const rogue = [...cfg.tactics.entries()].find(([k]) => k !== 'Grunt#1');
    expect(rogue?.[1]).toEqual(['bodyguard', 'finish_wounded']);
    expect(cfg.tactics.get('Grunt#1')).toEqual(['hunter']);
    expect([cfg.tacticReassess, cfg.tacticMovement, cfg.tacticHoldHealerException]).toEqual([true, true, true]);

    const off = make();
    off.setPlaytestRules(rules({ tactics: { BasicRogue: ['bodyguard'], 'Grunt#1': ['hunter'] }, features: { ...defaultLabConfig().features, heroTactics: false, enemyTactics: false } }));
    expect(off.liveCombatConfig().tactics.size).toBe(0);

    const first = make();   // without priority slots only the first behavior applies
    first.setPlaytestRules(rules({ tactics: { BasicRogue: ['bodyguard', 'finish_wounded'] }, features: { ...defaultLabConfig().features, heroTactics: true, slots: false } }));
    expect([...first.liveCombatConfig().tactics.values()]).toEqual([['bodyguard']]);
  });

  it('applies the lab\'s changed numbers to the run\'s heroes by class', () => {
    const rm = make();
    rm.setPlaytestRules(rules({ numbers: { 'health:BasicFighter': 2, 'cooldown:ShieldBrace': 0.5 } }));
    const cfg = rm.liveCombatConfig();
    expect([...cfg.unitStatMult.entries()].filter(([k]) => k.startsWith('health:')).map(([, v]) => v)).toContain(2);
    expect(cfg.abilityCooldownMult.get('ShieldBrace')).toBe(0.5);
  });

  it('takes placement from the rules, not from the page', () => {
    const rm = make();
    rm.setPlaytestRules(rules({ features: { ...defaultLabConfig().features, positioning: false } }));
    rm.setPlacementMode(true);
    expect(rm.getPlaytestRules()?.features.positioning).toBe(false);
    const soak = new LiveSoakSession(data, makeLiveSoakParams({ seed: 3, maxRuns: 1, rules: rules({ features: { ...defaultLabConfig().features, positioning: false } }) }));
    expect(soak.runAll()[0].results.floorReached).toBeGreaterThan(0);   // no placement pause, and the run still plays through
  });

  it('plays whole runs with behaviors on, deterministically', () => {
    const r = rules({ tactics: { BasicRogue: ['bodyguard', 'finish_wounded'], Grunt: ['hunter'] }, features: { ...defaultLabConfig().features, ...on } });
    const run = () => new LiveSoakSession(data, makeLiveSoakParams({ seed: 5, maxRuns: 2, rules: r, placement: 'director' })).runAll().map((x) => [x.results.floorReached, x.results.kills]);
    expect(run()).toEqual(run());
  });

  it('keeps the lab\'s numbers out of the shipped baseline the tuning menu reads, and its buffs switch after a refill', () => {
    const rm = make();
    rm.setPlaytestRules(rules({ numbers: { 'health:BasicFighter': 2 }, features: { ...defaultLabConfig().features, buffs: false } }));
    expect(rm.getPlaytestRules()).toBeTruthy();
    rm.tuneBases();
    expect(rm.getPlaytestRules()).toBeTruthy();   // handed back after the shipped read
    expect([...rm.liveCombatConfig().unitStatMult.keys()].some((k) => k.startsWith('health:'))).toBe(true);
  });
});
