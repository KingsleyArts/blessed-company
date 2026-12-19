import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from '../combatSim';
import { data } from '../combatTestKit';
import { kTactics, loadTactics, type Tactic } from './data';
import { pickByTactics } from './resolve';
import { kRules, type TacticRules, type TacticUnit } from './rules';

// Stand-in behaviors: the real ones come with the first library.
const rules: TacticRules = {
  conditions: { ...kRules.conditions, Never: () => false },
  selectors: {
    LowestHp: ({ foes }) => [...foes].sort((a, b) => a.hp - b.hp || a.id - b.id)[0],
    Healers: ({ foes }) => foes.find((f) => f.healer),
  },
};
const row = (id: string, over: Record<string, string> = {}): Record<string, string> =>
  ({ Id: id, Channels: 'target', Side: 'both', Trigger: 'Always', Selector: 'LowestHp', ...over });
const book = (...rows: Record<string, string>[]) => loadTactics(rows);
const unit = (id: number, hp: number, over: Partial<TacticUnit> = {}): TacticUnit => ({ id, enemy: false, hp, x: 0, y: 0, healer: false, archer: false, ...over });
const ctx = (...foes: TacticUnit[]) => ({ self: unit(9, 100), foes, allies: [], maxHp: () => 100 });

describe('behavior resolver', () => {
  it('ships only behaviors whose condition and selector exist', () => {
    for (const t of kTactics.values()) expect([!!kRules.conditions[t.trigger], !!kRules.selectors[t.selector]], t.id).toEqual([true, true]);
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
