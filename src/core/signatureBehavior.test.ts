// Signature behaviors (reports/plans/signature-behavior-drafts-dec22.md): each changes when its signature fires or whom it aims at.
import { describe, expect, it } from 'vitest';
import { eligibleList, signatureBehaviors } from './behaviorPool';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import type { UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { defaultLabConfig, normalizeLab } from './labConfig';
import { kRanks } from './rank';
import { kSignatures } from './signature';
import { kTactics } from './tactics/data';
import { kRules } from './tactics/rules';

type At = [string, number, number?];
const at = (sim: CombatSim, id: UnitId, q: number, r = 0): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
const setup = (hero: string, path: string, sig: string, behavior: string, heroHex: number, foes: At[], mates: At[] = []) => {
  const c = defaultCombatConfig();
  c.hexMovement = true;
  c.heroPaths = new Map([[hero, path]]);
  c.heroSignatures = new Map([[hero, sig]]);
  if (behavior) c.tactics.set(hero, [behavior]);
  const sim = new CombatSim(data, 2, c);
  const h = sim.addPartyUnit(hero);
  const allies = mates.map(([id]) => sim.addPartyUnit(id));
  const ids = foes.map(([name]) => sim.addEnemy(name, 3));
  at(sim, h, heroHex);
  mates.forEach(([, q, r], i) => at(sim, allies[i], q, r ?? 0));
  foes.forEach(([, q, r], i) => at(sim, ids[i], q, r ?? 0));
  for (const id of ids) { Freeze(sim, id); Hardy(sim, id, 30); sim.mutableUnit(id)!.attackTimer = -1e9; }
  for (const m of allies) { Freeze(sim, m); sim.mutableUnit(m)!.attackTimer = -1e9; sim.mutableUnit(m)!.abilityId = ''; }
  const me = sim.mutableUnit(h)!;
  me.attackTimer = -1e9;
  me.abilityId = '';
  me.extraAbilities = me.extraAbilities.filter((x) => x.id === me.signatureAbility);
  const casts: { id: string; x: number; y: number }[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push({ id: e.abilityId, x: e.x ?? 0, y: e.y ?? 0 }));
  sim.startFight();
  const run = (seconds: number): boolean => {
    const t0 = sim.getTime();
    while (sim.getTime() - t0 < seconds && sim.getState() === FightState.Running) sim.step();
    return casts.length > 0;
  };
  const health = (id: UnitId, share: number): void => { sim.mutableUnit(id)!.hp = share * sim.maxHp(sim.getUnit(id)!); };
  return { sim, h, allies, ids, casts, run, health };
};

describe('the table', () => {
  const mine = [...kTactics.values()].filter((t) => t.signature !== '');
  it('six are on, each tied to a signature of its own advanced class', () => {
    expect(mine.length).toBe(6);
    expect(new Set(mine.map((t) => t.classes.join())).size).toBe(6);
    for (const t of mine) {
      expect(t.channels, t.id).toEqual(['signature']);
      expect(kSignatures.get(t.signature)?.advancedClass, t.id).toBe(t.classes[0]);
      expect(kRules.conditions[t.trigger], t.id).toBeDefined();
      expect(signatureBehaviors(t.signature)).toEqual([t.id]);
    }
  });
  it('is never a pick from the pool', () => {
    for (const t of mine) expect(eligibleList(['BasicFighter', t.classes[0]], kRanks[kRanks.length - 1])).not.toContain(t.id);
  });
});

// The skipped ones are switched off in TacticData (Disabled): they never beat the default in the measured fights.
describe('each changes its signature', () => {
  it('Bastion for the back: a ranged ally at 40% health', () => {
    for (const [behavior, fires] of [['', false], ['bastion_back', true]] as const) {
      const s = setup('ftr_01', 'Warrior', 'last_bastion', behavior, 1, [['Grunt', 4]], [['hlr_01', -2]]);
      s.health(s.allies[0], 0.4);
      expect(s.run(2), behavior).toBe(fires);
    }
  });
  it('Save the frenzy: waits at 65% health, fires under 60%', () => {
    for (const [behavior, share, fires] of [['', 0.65, true], ['save_frenzy', 0.65, false], ['save_frenzy', 0.3, true]] as const) {
      const s = setup('ftr_01', 'Barbarian', 'blood_frenzy', behavior, 1, [['Grunt', 4]]);
      s.health(s.h, share);
      expect(s.run(2), `${behavior} ${share}`).toBe(fires);
    }
  });
  it.skip('Shelter the back line: the sanctuary moves from the front to the ranged ally', () => {
    for (const [behavior, under] of [['', 'front'], ['shelter_back', 'back']] as const) {
      const s = setup('hlr_01', 'Priest', 'divine_sanctuary', behavior, -3, [['Grunt', 4]], [['ftr_01', 1], ['cst_01', -6]]);
      s.health(s.allies[0], 0.5);
      s.health(s.allies[1], 0.6);
      expect(s.run(2)).toBe(true);
      expect(s.casts[0].x, behavior).toBeCloseTo(s.sim.getUnit(under === 'front' ? s.allies[0] : s.allies[1])!.x, 3);
    }
  });
  it('Divine Sanctuary goes to the hurt ally when its own line is healthy', () => {
    for (const [behavior, hurt] of [['', 1]] as const) {
      const s = setup('hlr_01', 'Priest', 'divine_sanctuary', behavior, -3, [['Grunt', 4]], [['ftr_01', 1], ['cst_01', -6]]);
      s.health(s.allies[hurt], 0.5);
      expect(s.run(2)).toBe(true);
      expect(s.casts[0].x, behavior).toBeCloseTo(s.sim.getUnit(s.allies[hurt])!.x, 3);
    }
  });
  it.skip('Legion for the swarm: 3 enemies are not enough, 5 are', () => {
    const three: At[] = [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2]];
    expect(setup('hlr_01', 'Summoner', 'spirit_legion', '', -3, three).run(2)).toBe(true);
    expect(setup('hlr_01', 'Summoner', 'spirit_legion', 'legion_swarm', -3, three).run(2)).toBe(false);
    expect(setup('hlr_01', 'Summoner', 'spirit_legion', 'legion_swarm', -3, [...three, ['Grunt', 2, 1], ['Grunt', 3]]).run(2)).toBe(true);
  });
  it('Wait for the crowd: Meteorfall wants five, or all that are left', () => {
    const foes: At[] = [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2], ['Grunt', 9]];
    expect(setup('cst_01', 'Mage', 'meteorfall', '', -3, foes).run(2)).toBe(true);
    expect(setup('cst_01', 'Mage', 'meteorfall', 'wait_crowd', -3, foes).run(2)).toBe(false);
    expect(setup('cst_01', 'Mage', 'meteorfall', 'wait_crowd', -3, foes.slice(0, 3)).run(2)).toBe(true);
  });
  it('Bind the casters: only a Shocked healer or archer sets it off', () => {
    for (const [behavior, shocked, fires] of [['', [1, 2, 3], true], ['bind_casters', [1, 2, 3], false], ['bind_casters', [0], true]] as const) {
      const s = setup('cst_01', 'Stormcaller', 'stormbind', behavior, -3, [['Shaman', 1], ['Grunt', 2], ['Grunt', 3], ['Grunt', 4]]);
      for (const i of shocked) s.sim.mutableUnit(s.ids[i])!.shockLeft = 30;
      expect(s.run(2), `${behavior} ${shocked}`).toBe(fires);
    }
  });
  it.skip('Keep it for the big one: a healer alone does not draw the shot', () => {
    expect(setup('arc_01', 'Sharpshooter', 'deadeye', '', -3, [['Shaman', 1], ['Grunt', 2]]).run(3)).toBe(true);
    expect(setup('arc_01', 'Sharpshooter', 'deadeye', 'keep_big', -3, [['Shaman', 1], ['Grunt', 2]]).run(3)).toBe(false);
    expect(setup('arc_01', 'Sharpshooter', 'deadeye', 'keep_big', -3, [['Champion', 1], ['Grunt', 2]]).run(3)).toBe(true);
  });
  it('Mark the healer: the mark goes past the boss', () => {
    for (const [behavior, marked] of [['', 0], ['mark_healer', 1]] as const) {
      const s = setup('arc_01', 'Ranger', 'hunters_mark', behavior, -3, [['Champion', 1], ['Shaman', 3]]);
      expect(s.run(2)).toBe(true);
      expect(s.ids.map((id) => s.sim.getUnit(id)!.ess.markLeft > 0), behavior).toEqual([marked === 0, marked === 1]);
    }
  });
  it('Mark the healer: with no healer or archer left, the mark goes on as usual', () => {
    const s = setup('arc_01', 'Ranger', 'hunters_mark', 'mark_healer', -3, [['Champion', 1]]);
    expect(s.run(2)).toBe(true);
    expect(s.sim.getUnit(s.ids[0])!.ess.markLeft).toBeGreaterThan(0);
  });
  it('the laboratory keeps a signature behavior only with its signature', () => {
    const base = { ...defaultLabConfig(), level: 14, tactics: { BasicFighter: ['bastion_back'] } };
    const hero = base.heroes.find((h) => h.id.startsWith('ftr'))!.id;
    const on = normalizeLab({ ...base, paths: { [hero]: 'Warrior' }, signatures: { [hero]: 'last_bastion' } });
    expect(on.tactics.BasicFighter).toEqual(['bastion_back']);
    expect(normalizeLab({ ...on, signatures: { [hero]: 'aegis_domain' } }).tactics.BasicFighter).toBeUndefined();
    expect(normalizeLab({ ...on, level: 10 }).tactics.BasicFighter).toBeUndefined();
  });
  it.skip('Sentence the back line: with no healer or archer left, it is used as usual', () => {
    const s = setup('rog_01', 'Assassin', 'death_sentence', 'sentence_back', -1, [['Grunt', 1]]);
    s.health(s.ids[0], 0.3);
    expect(s.run(2)).toBe(true);
  });
  it('Deadeye readies Aimed Shot', () => {
    const s = setup('arc_01', 'Sharpshooter', 'deadeye', '', -3, [['Champion', 2]]);
    s.sim.mutableUnit(s.h)!.abilityId = 'AimedShot';
    const before = s.sim.getUnit(s.ids[0])!.hp;
    s.run(3);
    expect(s.sim.getUnit(s.ids[0])!.hp).toBeLessThan(before);
    expect(s.sim.getUnit(s.h)!.sureShot).toBe(0);
  });
  it.skip('Sentence the back line: the healer at 45% over the grunt at 30%', () => {
    for (const [behavior, victim] of [['', 0], ['sentence_back', 1]] as const) {
      const s = setup('rog_01', 'Assassin', 'death_sentence', behavior, -1, [['Grunt', 1], ['Shaman', 3]]);
      s.health(s.ids[0], 0.3); s.health(s.ids[1], 0.45);
      const before = s.ids.map((id) => s.sim.getUnit(id)!.hp);
      s.run(5);
      expect(s.ids.map((id, i) => s.sim.getUnit(id)!.hp < before[i]), behavior).toEqual([victim === 0, victim === 1]);
    }
  });
  it('Wait for the swing: the big enemy must be next to the Duelist', () => {
    expect(setup('rog_01', 'Duelist', 'perfect_counter', '', 0, [['Champion', 12]]).run(1)).toBe(true);
    expect(setup('rog_01', 'Duelist', 'perfect_counter', 'wait_swing', 0, [['Champion', 12]]).run(1)).toBe(false);
    expect(setup('rog_01', 'Duelist', 'perfect_counter', 'wait_swing', 0, [['Champion', 1]]).run(2)).toBe(true);
  });
});
