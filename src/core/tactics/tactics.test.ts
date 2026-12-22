import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from '../combatSim';
import { hexCenter } from '../hexGrid';
import { data } from '../combatTestKit';
import { kTactics, loadTactics, type Tactic } from './data';
import { kPositionRules } from './positions';
import { pickByTactics } from './resolve';
import { kRules, type TacticRules, type TacticUnit } from './rules';

// Stand-in behaviors: the real ones come with the first library.
const rules: TacticRules = {
  ...kRules,
  conditions: { ...kRules.conditions, Never: () => false },
  selectors: {
    LowestHp: ({ foes }) => [...foes].sort((a, b) => a.hp - b.hp || a.id - b.id)[0],
    Healers: ({ foes }) => foes.find((f) => f.healer),
  },
};
const row = (id: string, over: Record<string, string> = {}): Record<string, string> =>
  ({ Id: id, Channels: 'target', Side: 'both', Trigger: 'Always', Selector: 'LowestHp', ...over });
const book = (...rows: Record<string, string>[]) => loadTactics(rows);
const unit = (id: number, hp: number, over: Partial<TacticUnit> = {}): TacticUnit => ({ id, enemy: false, hp, x: 0, y: 0, healer: false, archer: false, target: -1, ...over });
const ctx = (...foes: TacticUnit[]) => ({ self: unit(9, 100), foes, allies: [], maxHp: () => 100,
  distance: (u: TacticUnit) => Math.abs(u.x), ranged: (u: TacticUnit) => u.archer, alone: (u: TacticUnit) => u.healer, hexes: (a: TacticUnit, b: TacticUnit) => Math.abs(a.x - b.x) });

describe('behavior resolver', () => {
  it('ships only behaviors whose condition and selector exist', () => {
    for (const t of kTactics.values()) expect([!!kRules.conditions[t.trigger],
      !(t.channels.includes('target') || t.channels.includes('healing')) || !!kRules.selectors[t.selector], !t.channels.includes('position') || !!kPositionRules[t.position]], t.id).toEqual([true, true, true]);
  });

  it('takes the first behavior in order that applies, else leaves it to the default', () => {
    const all = book(row('off', { Trigger: 'Never' }), row('heal', { Selector: 'Healers' }), row('low'),
      row('cast', { Channels: 'ability' }), row('foe', { Side: 'enemy' }));
    const list = (...ids: string[]): Tactic[] => ids.map((id) => all.get(id)!);
    const foes = [unit(1, 50), unit(2, 80, { healer: true })];
    expect(pickByTactics(list('off', 'cast', 'foe', 'heal', 'low'), 'target', ctx(...foes), rules)).toMatchObject({ tactic: 'heal', unit: { id: 2 } });
    expect(pickByTactics(list('low', 'heal'), 'target', ctx(...foes), rules)).toMatchObject({ tactic: 'low', unit: { id: 1 } });
    expect(pickByTactics(list('heal'), 'target', ctx(foes[0]), rules)).toBeUndefined();
  });
});

describe('enemy behaviors', () => {
  const pick = (selector: string, ...foes: TacticUnit[]) => kRules.selectors[selector](ctx(...foes), 0)?.id;

  it('Hunter takes the nearest ranged hero, and none when there is none', () => {
    expect(pick('NearestRanged', unit(1, 50, { x: 10 }), unit(2, 50, { x: 90, archer: true }), unit(3, 50, { x: 40, archer: true }))).toBe(3);
    expect(pick('NearestRanged', unit(1, 50))).toBeUndefined();
  });

  it('Executioner takes the lowest share of health, and the frailest when the shares are equal', () => {
    expect(pick('LowestHealth', unit(1, 90), unit(2, 40), unit(3, 60))).toBe(2);
    const full = { ...ctx(unit(1, 280), unit(2, 129)), maxHp: (u: TacticUnit) => u.hp };
    expect(kRules.selectors.LowestHealth(full, 0)?.id).toBe(2);
  });

  it('Opportunist takes a hero standing alone', () => {
    expect(pick('NearestAlone', unit(1, 50, { x: 5 }), unit(2, 50, { x: 20, healer: true }))).toBe(2);
    expect(pick('NearestAlone', unit(1, 50))).toBeUndefined();
  });
});

describe('hero behaviors', () => {
  const pick = (selector: string, value: number, allies: TacticUnit[], ...foes: TacticUnit[]) => kRules.selectors[selector]({ ...ctx(...foes), allies }, value)?.id;

  it('takes the nearest archer or healer, and none when there is none', () => {
    const foes = [unit(1, 50, { x: 5 }), unit(2, 50, { x: 90, archer: true }), unit(3, 50, { x: 40, archer: true }), unit(4, 50, { healer: true, x: 70 })];
    expect(pick('NearestArcher', 0, [], ...foes)).toBe(3);
    expect(pick('NearestHealer', 0, [], ...foes)).toBe(4);
    expect(pick('NearestArcher', 0, [], foes[0])).toBeUndefined();
    expect(pick('NearestHealer', 0, [], foes[0])).toBeUndefined();
  });

  it('Rescue takes the nearest attacker of the most hurt ally below the line', () => {
    const allies = [unit(7, 40), unit(8, 20)];
    const foes = [unit(1, 50, { x: 5, target: 7 }), unit(2, 50, { x: 90, target: 8 }), unit(3, 50, { x: 40, target: 8 })];
    expect(pick('AllyAttacker', 50, allies, ...foes)).toBe(3);
    expect(pick('AllyAttacker', 50, [unit(5, 10), ...allies], ...foes)).toBe(3);   // nobody attacks the worst hurt
    expect(pick('AllyAttacker', 10, allies, ...foes)).toBeUndefined();
    expect(pick('AllyAttacker', 50, [unit(7, 90), unit(8, 100)], ...foes)).toBeUndefined();
  });
});

describe('Opportunist in a fight', () => {
  it('counts a hero as alone only with no ally within 2 hexes', () => {
    const cfg = defaultCombatConfig();
    cfg.hexMovement = true;
    cfg.tactics = new Map([['Grunt', ['opportunist']]]);
    const sim = new CombatSim(data, 1, cfg);
    const near = sim.getUnit(sim.addPartyUnit('Warrior'))!, other = sim.getUnit(sim.addPartyUnit('Mage'))!;
    const grunt = sim.getUnit(sim.addEnemy('Grunt', 1))!;
    const put = (u: { x: number; y: number }, q: number, r: number): void => { Object.assign(u, hexCenter({ q, r })); };
    const target = (): number => sim.enemyIntents()[0].target;
    put(grunt, 8, 0);
    put(near, 3, 0);
    put(other, 1, 0);   // 2 hexes apart: company, so the nearest
    expect(target()).toBe(near.id);
    put(near, 4, 0);    // 3 hexes apart: both alone, the nearest of them
    put(other, 1, 0);
    expect(target()).toBe(near.id);
    const third = sim.getUnit(sim.addPartyUnit('Priest'))!;
    put(third, 6, 0);   // closest to the grunt and 2 from the first: only the far one is alone
    expect(target()).toBe(other.id);
  });
});

describe('wager enemies', () => {
  it('take no behavior and leave the numbering of the others alone', () => {
    const cfg = defaultCombatConfig();
    cfg.hexMovement = true;
    cfg.tactics = new Map([['Grunt#2', ['hunter']]]);
    const sim = new CombatSim(data, 1, cfg);
    sim.addPartyUnit('Warrior');
    sim.addEnemy('Grunt', 1);
    sim.scheduleWave(0.1, ['Grunt'], 1, true);
    sim.scheduleWave(0.2, ['Grunt'], 1);
    sim.startFight();
    while (!sim.finished() && sim.getTime() < 0.5) sim.step();
    const grunts = sim.getUnits().filter((u) => u.name === 'Grunt');
    expect(grunts.map((u) => sim.equippedTactics(u.id).map((t) => t.id))).toEqual([[], [], ['hunter']]);
  });
});

describe('behaviors in a fight', () => {
  const make = (equipped: Record<string, string[]>) => {
    const cfg = defaultCombatConfig();
    cfg.hexMovement = true;
    cfg.tactics = new Map(Object.entries(equipped));
    cfg.tacticBook = { tactics: book(row('low')), rules };
    const sim = new CombatSim(data, 1, cfg);
    const heroes = [sim.addPartyUnit('Warrior'), sim.addPartyUnit('Mage')];
    const enemies = [sim.addEnemy('Grunt', 1), sim.addEnemy('Grunt', 1)];
    return { sim, heroes, enemies };
  };

  it('previews the same target the fight then takes, and says which behavior chose it', () => {
    const plain = make({});
    const tactical = make({ 'Grunt#2': ['low'] });
    const preview = (f: ReturnType<typeof make>) => new Map(f.sim.enemyIntents().map((i) => [i.enemy, i.target]));
    const [first, second] = tactical.enemies;
    const mage = tactical.heroes[1];   // the lower health of the two
    expect(preview(tactical).get(second)).toBe(mage);
    expect(preview(tactical).get(first)).toBe(preview(plain).get(first));
    const changes: string[] = [];
    const fired: string[] = [];
    tactical.sim.getBus().subscribe('TargetChanged', (e) => changes.push(`${e.unit}>${e.to}:${e.cause}`));
    tactical.sim.getBus().subscribe('TacticFired', (e) => fired.push(`${e.unit}:${e.tactic}`));
    tactical.sim.startFight();
    tactical.sim.step();
    expect(changes).toContain(`${second}>${mage}:low`);
    expect(changes).toContain(`${first}>${preview(plain).get(first)}:`);
    expect(fired).toEqual([`${second}:low`]);
  });
});
