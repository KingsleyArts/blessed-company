// Hex-locked movement (director Dec 8): units stand on hexes, walk hex to hex, reach a whole number of hexes, and ranged units stand their ground.
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig, kHexSpacing, type CombatConfig } from './combatSim';
import { Hardy, data } from './combatTestKit';
import { StatId } from './statResolver';
import { hexCenter, hexDistance, hexKey, worldToHex } from './hexGrid';

const hexCfg = (over: (c: CombatConfig) => void = () => undefined): CombatConfig => {
  const c = defaultCombatConfig();
  c.hexMovement = true;
  over(c);
  return c;
};
const at = (s: CombatSim, id: number, q: number, r: number): void => {
  const u = s.mutableUnit(id)!, c = hexCenter({ q, r });
  u.x = c.x;
  u.y = c.y;
};
const hexOf = (s: CombatSim, id: number) => { const u = s.getUnit(id)!; return worldToHex(u.x, u.y); };

describe('hex movement', () => {
  it('a unit walks one hex in the hex spacing over its move speed, and stops when its target is in reach', () => {
    const s = new CombatSim(data, 1, hexCfg());
    const w = s.addPartyUnit('Warrior');
    const g = s.addEnemy('Grunt', 1);
    s.mutableUnit(g)!.moveSpeed = 0;
    at(s, w, -6, 0);
    at(s, g, 0, 0);
    s.startFight();
    const speed = s.getUnit(w)!.moveSpeed;
    for (let i = 0; i < 40 && s.getUnit(w)!.hexStepLeft === 0; ++i) s.step();
    expect(s.getUnit(w)!.hexStepLeft).toBeGreaterThan(0);   // the first step has begun
    let t = 0;
    while (s.getUnit(w)!.hexStepLeft > 0) { s.step(); t += s.config().dt; }
    // one hex takes the hex spacing over the unit's speed
    expect(Math.abs(t - kHexSpacing / speed)).toBeLessThan(0.07);
    while (s.getTime() < 20 && (hexDistance(hexOf(s, w), hexOf(s, g)) > 1 || s.getUnit(w)!.hexStepLeft > 0)) s.step();
    expect(hexDistance(hexOf(s, w), hexOf(s, g))).toBe(1);
    const x = s.getUnit(w)!.x;
    for (let i = 0; i < 60; ++i) s.step();
    expect(s.getUnit(w)!.x).toBe(x);   // engaged: it holds
  });

  it('every unit sits on a hex centre when it is not mid-step, and no two share a hex', () => {
    const s = new CombatSim(data, 3, hexCfg());
    for (const c of ['Warrior', 'Mage', 'Priest']) s.addPartyUnit(c);
    for (const e of ['Grunt', 'Grunt', 'Brute', 'Archer']) s.addEnemy(e, 1);
    s.startFight();
    for (let i = 0; i < 30 * 60 && s.getState() === FightState.Running; ++i) {
      s.step();
      const seen = new Set<string>();
      for (const u of s.getUnits()) {
        if (!u.alive || u.summon) continue;
        const h = worldToHex(u.hexStepLeft > 0 ? u.hexToX : u.x, u.hexStepLeft > 0 ? u.hexToY : u.y);
        expect(seen.has(hexKey(h)), `tick ${i}: ${u.name} shares ${hexKey(h)}`).toBe(false);
        seen.add(hexKey(h));
        if (u.hexStepLeft === 0) { const c = hexCenter(h); expect(Math.hypot(u.x - c.x, u.y - c.y)).toBeLessThan(1.01); }
      }
    }
    expect(s.getState()).not.toBe(FightState.Running);
  });

  it('a ranged hero reaches 3 hexes by default, and the testing menu range changes it', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 3, r: 0 })).toBe(3);
    // Reach is read through the same rule the sim uses: a whole number of hexes, a hair over the spacing.
    const sim = new CombatSim(data, 1, hexCfg((c) => c.hexRange.set('Mage', 5)));
    const m = sim.addPartyUnit('Mage');
    const g = sim.addEnemy('Grunt', 1);
    sim.mutableUnit(m)!.moveSpeed = 0;
    sim.mutableUnit(g)!.moveSpeed = 0;
    at(sim, m, 0, 0);
    at(sim, g, 5, 0);
    sim.startFight();
    for (let i = 0; i < 90; ++i) sim.step();
    expect(sim.getUnit(g)!.hp).toBeLessThan(sim.maxHp(sim.getUnit(g)!));   // 5 hexes with the raised range
    const sim2 = new CombatSim(data, 1, hexCfg());
    const m2 = sim2.addPartyUnit('Mage');
    const g2 = sim2.addEnemy('Grunt', 1);
    sim2.mutableUnit(m2)!.moveSpeed = 0;
    sim2.mutableUnit(g2)!.moveSpeed = 0;
    at(sim2, m2, 0, 0);
    at(sim2, g2, 4, 0);
    sim2.startFight();
    for (let i = 0; i < 90; ++i) sim2.step();
    expect(sim2.getUnit(g2)!.hp).toBe(sim2.maxHp(sim2.getUnit(g2)!));   // 4 hexes is out of the default 3
  });

  it('a ranged unit stands its ground: it does not back away from a melee enemy that reaches it', () => {
    const s = new CombatSim(data, 1, hexCfg());
    const m = s.addPartyUnit('Mage');
    const g = s.addEnemy('Grunt', 1);
    at(s, m, 0, 0);
    at(s, g, 1, 0);
    s.startFight();
    const start = hexOf(s, m);
    for (let i = 0; i < 30 * 4; ++i) s.step();
    expect(hexKey(hexOf(s, m))).toBe(hexKey(start));
  });

  it('is deterministic', () => {
    const run = (): string => {
      const s = new CombatSim(data, 9, hexCfg());
      for (const c of ['Warrior', 'Mage', 'Priest']) s.addPartyUnit(c);
      for (const e of ['Grunt', 'Archer', 'Shaman']) s.addEnemy(e, 1);
      s.startFight();
      s.runToEnd();
      return `${s.getState()} ${s.getTime().toFixed(3)} ${s.getUnits().map((u) => `${Math.round(u.x)},${Math.round(u.y)},${Math.round(u.hp)}`).join(' ')}`;
    };
    expect(run()).toBe(run());
  });

  it('a Warrior never swings at a bystander while its own target is out of reach', () => {
    const s = new CombatSim(data, 1, hexCfg());
    const w = s.addPartyUnit('Warrior');
    const far = s.addEnemy('Grunt', 1), near = s.addEnemy('Archer', 1);
    for (const id of [w, far, near]) s.mutableUnit(id)!.moveSpeed = 0;
    at(s, w, 0, 0);
    at(s, near, 1, 0);    // adjacent
    at(s, far, -4, 0);    // farther, but the Warrior is made to want this one
    s.startFight();
    const nearHp = s.getUnit(near)!.hp;
    for (let i = 0; i < 6; ++i) {
      s.step();
      s.mutableUnit(w)!.target = far;   // pin its choice: the sticky rule keeps it
    }
    for (let i = 0; i < 30; ++i) { s.mutableUnit(w)!.target = far; s.step(); }
    expect(s.getUnit(near)!.hp).toBe(nearHp);
  });

  it('a unit boxed out of its target gives it up after a moment and takes another', () => {
    const s = new CombatSim(data, 1, hexCfg());
    const w = s.addPartyUnit('Warrior');
    const far = s.addEnemy('Brute', 1);
    const ring = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([q, r]) => {
      const g = s.addEnemy('Grunt', 1);
      at(s, g, q, r);
      s.mutableUnit(g)!.moveSpeed = 0;
      s.mutableUnit(g)!.stats.setBase(StatId.Damage, 0);   // they only block
      Hardy(s, g, 100);   // and they stay standing for the whole wait, whatever the shipped health
      return g;
    });
    s.mutableUnit(far)!.moveSpeed = 0;
    at(s, far, 0, 0);
    at(s, w, -6, 0);
    s.startFight();
    s.mutableUnit(w)!.target = far;   // locked on the Brute in the middle of the ring
    let gaveUp = -1;
    for (let i = 0; i < 30 * 8; ++i) {
      s.step();
      const t = s.getUnit(w)!.target;
      if (t !== far && t !== -1 && gaveUp < 0) gaveUp = s.getTime();
    }
    expect(gaveUp).toBeGreaterThan(0.9);   // not at once: a second of being boxed out first
    expect(ring).toContain(s.getUnit(w)!.target);
  });

  it('a card that widens an area ability adds a whole hex in hex mode', () => {
    const s = new CombatSim(data, 1, hexCfg());
    const m = s.addPartyUnit('Mage');
    s.addEnemy('Grunt', 1);
    s.startFight();
    const plain = s.areaRadiusOf('ArcaneBloom');
    s.setCards(m, ['wide_bloom']);
    expect(s.areaRadiusOf('ArcaneBloom')).toBeCloseTo(plain + kHexSpacing * 1.001, 3);
  });
});
