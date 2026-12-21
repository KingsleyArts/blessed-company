// The laboratory's setup carried into whole expeditions (director Dec 21): behaviors, switches and numbers reach every fight of a playtest run.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig, normalizeLab, type LabConfig } from './labConfig';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { parseMeta, serializeMeta } from './metaSave';
import { activeTactics, kLabMaxTactics, liveFormation, partyOrder } from './labConfig';
import { kRanks, nextRank, rankOfLevel } from './rank';
import { xpForLevel } from './heroLevel';
import { characterById } from './characters';
import { ownedHeroes } from './roster';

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
    rm.setLiveRules(rules({ tactics: { BasicRogue: ['bodyguard', 'finish_wounded'], 'Grunt#1': ['hunter'] }, features: { ...defaultLabConfig().features, ...on } }));
    const cfg = rm.liveCombatConfig();
    const rogue = [...cfg.tactics.entries()].find(([k]) => k !== 'Grunt#1');
    expect(rogue?.[1]).toEqual(['bodyguard', 'finish_wounded']);
    expect(cfg.tactics.get('Grunt#1')).toEqual(['hunter']);
    expect([cfg.tacticReassess, cfg.tacticMovement, cfg.tacticHoldHealerException]).toEqual([true, true, true]);

    const off = make();
    off.setLiveRules(rules({ tactics: { BasicRogue: ['bodyguard'], 'Grunt#1': ['hunter'] }, features: { ...defaultLabConfig().features, heroTactics: false, enemyTactics: false } }));
    expect(off.liveCombatConfig().tactics.size).toBe(0);

    const first = make();   // without priority slots only the first behavior applies
    first.setLiveRules(rules({ tactics: { BasicRogue: ['bodyguard', 'finish_wounded'] }, features: { ...defaultLabConfig().features, heroTactics: true, slots: false } }));
    expect([...first.liveCombatConfig().tactics.values()]).toEqual([['bodyguard']]);
  });

  it('applies the lab\'s changed numbers to the run\'s heroes by class', () => {
    const rm = make();
    rm.setLiveRules(rules({ numbers: { 'health:BasicFighter': 2, 'cooldown:ShieldBrace': 0.5 } }));
    const cfg = rm.liveCombatConfig();
    expect([...cfg.unitStatMult.entries()].filter(([k]) => k.startsWith('health:')).map(([, v]) => v)).toContain(2);
    expect(cfg.abilityCooldownMult.get('ShieldBrace')).toBe(0.5);
  });

  it('takes placement from the rules, not from the page', () => {
    const rm = make();
    rm.setLiveRules(rules({ features: { ...defaultLabConfig().features, positioning: false } }));
    rm.setPlacementMode(true);
    expect(rm.getLiveRules()?.features.positioning).toBe(false);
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
    rm.setLiveRules(rules({ numbers: { 'health:BasicFighter': 2 }, features: { ...defaultLabConfig().features, buffs: false } }));
    expect(rm.getLiveRules()).toBeTruthy();
    rm.tuneBases();
    expect(rm.getLiveRules()).toBeTruthy();   // handed back after the shipped read
    expect([...rm.liveCombatConfig().unitStatMult.keys()].some((k) => k.startsWith('health:'))).toBe(true);
  });
});

describe('behaviors picked in the game itself (director Dec 21)', () => {
  const placed = (seed = 5) => {
    const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1 }));
    s.rm.setParty(s.rm.autoParty());
    s.rm.startNewRun(seed);
    return s.rm;
  };

  it('keeps the party\'s picks in the save and puts them on the heroes', () => {
    const rm = placed();
    expect(rm.isPlacing()).toBe(true);
    expect(rm.heroOrder('BasicRogue')[0]).toBe('default');   // nothing in use to begin with
    expect(rm.heroActive('BasicRogue')).toEqual([]);
    expect(rm.heroRank('BasicRogue').id).toBe('F');   // a new hero is F rank: one slot
    expect(rm.heroSlots('BasicRogue')).toBe(1);
    rm.setHeroTactic('BasicRogue', 'bodyguard');
    expect(rm.heroActive('BasicRogue')).toEqual(['bodyguard']);
    const heroTactics = [...rm.getSim()!.config().tactics.entries()].filter(([k]) => !k.includes('#')).map(([, v]) => v);
    expect(heroTactics).toContainEqual(['bodyguard']);
    rm.reorderHeroTactic('BasicRogue', 'finish_wounded', 0);   // dragged to the top: it takes the one slot
    expect(rm.heroActive('BasicRogue')).toEqual(['finish_wounded']);
    expect(rm.heroOrder('BasicRogue').slice(0, 3)).toEqual(['finish_wounded', 'bodyguard', 'default']);
    rm.reorderHeroTactic('BasicRogue', 'finish_wounded', 2);   // dragged to the foot: nothing in use
    expect(rm.heroActive('BasicRogue')).toEqual(['bodyguard']);
    rm.reorderHeroTactic('BasicRogue', 'default', 0);   // Default on top: everything is off
    expect(rm.heroActive('BasicRogue')).toEqual([]);
    const again = parseMeta(serializeMeta(rm.getMeta())).meta;
    expect(again.heroTactics.get('BasicRogue')).toEqual(rm.heroOrder('BasicRogue'));
    rm.setHeroTactic('BasicRogue', '');
    expect(rm.getMeta().heroTactics.has('BasicRogue')).toBe(false);
  });

  it('reads a class\'s rank from its level, and its slots from the rank (data/RankData.csv)', () => {
    expect(kRanks.map((r) => r.id).join('')).toBe('FEDCBAS');
    expect(kRanks.every((r) => r.slots >= 1 && r.slots <= kLabMaxTactics)).toBe(true);
    expect([1, 2, 3, 4, 5, 6, 7, 9, 10, 13, 14, 17, 18, 20].map((l) => rankOfLevel(l).id).join('')).toBe('FFEEDDCCBBAASS');
    expect(rankOfLevel(10).slots).toBe(3);
    expect(nextRank(rankOfLevel(18))).toBeUndefined();
    expect(nextRank(rankOfLevel(1))?.id).toBe('E');
    const rm = placed();
    const rogue = ownedHeroes(rm.getMeta()).find((h) => characterById(h)?.Class === 'BasicRogue')!;
    rm.getMeta().heroXp.set(rogue, xpForLevel(5));   // XP is the hero's, keyed by its id
    expect(rm.heroRank('BasicRogue').id).toBe('D');
    expect(rm.heroSlots('BasicRogue')).toBe(2);
    rm.setHeroTactic('BasicRogue', 'bodyguard');
    rm.setHeroTactic('BasicRogue', 'finish_wounded');
    expect(rm.heroActive('BasicRogue')).toEqual(['bodyguard', 'finish_wounded']);   // two slots at D rank
  });

  it('uses only the first tile when one slot is open, and the open slots top to bottom otherwise', () => {
    const order = ['a', 'b', 'c', 'default', 'd'];
    expect(activeTactics(order, 1)).toEqual(['a']);
    expect(activeTactics(order, 2)).toEqual(['a', 'b']);
    expect(activeTactics(order, 5)).toEqual(['a', 'b', 'c']);
    expect(activeTactics(['default', 'a'], 5)).toEqual([]);
    expect(partyOrder(['b', 'ghost'], ['a', 'b', 'c'])).toEqual(['b', 'default', 'a', 'c']);   // an old save: its picks stay on top
    expect(partyOrder([], ['a', 'b'])).toEqual(['default', 'a', 'b']);
  });

  it('rolls enemy behaviors per fight from the seed, some of them the default', () => {
    const roll = (seed: number) => { const rm = placed(seed); return [...rm.getSim()!.config().tactics.keys()].filter((k) => k.includes('#')); };
    expect(roll(5)).toEqual(roll(5));
    const counts = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => roll(s).length);
    expect(Math.min(...counts)).toBeLessThan(3);   // some enemies keep the default
    expect(Math.max(...counts)).toBeGreaterThan(0);   // and some get a special one
  });
});

describe('the game\'s rooms field the laboratory\'s formations (director Dec 21)', () => {
  const fights = (floor: number, room: 'combat' | 'elite') => {
    const out = new Set<string>();
    for (let roll = 0; roll < 1; roll += 0.05) { const f = liveFormation(room, floor, roll); if (f) out.add(f.id); }
    return [...out].sort();
  };
  it('picks by floor tier and room kind', () => {
    expect(fights(1, 'combat')).toEqual(['melee', 'swarm']);
    expect(fights(4, 'combat')).toEqual(['cutthroat', 'mixed', 'ranged', 'shaman']);
    expect(fights(6, 'combat')).toEqual(['cutthroat', 'mixed', 'ranged', 'shaman']);
    expect(fights(1, 'elite')).toEqual([]);
    expect(fights(5, 'elite')).toEqual(['elite', 'reinforced']);
  });

  it('a live run\'s combat rooms hold a lab formation, dressed for the dungeon; the lab and the bare game keep their packs', () => {
    const rm = make();
    rm.setLiveRules(rules());
    rm.chooseDungeon('InfestedForest');
    rm.setParty(rm.autoParty());
    rm.startNewRun(9);
    const sizes = new Set<number>();
    const spec = rm.getFlow().pendingFightSpec();
    sizes.add(spec.enemies.length);
    expect([3, 6]).toContain(spec.enemies.length);   // a first-floor formation: Small melee pack or Melee swarm
    expect(spec.enemies.every((e) => e !== 'Grunt')).toBe(true);   // the Forest's own melee enemy
    const bare = make();
    bare.setParty(bare.autoParty());
    bare.startNewRun(9);
    expect(bare.getFlow().formations).toBe(false);
  });
});
