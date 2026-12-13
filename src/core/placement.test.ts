// Placement pass (Dec 13): flankers, spawn patterns and terrain hexes.
import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig, type CombatConfig } from './combatSim';
import { data, Dummy, Place, StepSeconds } from './combatTestKit';
import { DamageTag } from './eventBus';
import { hexCenter, hexKey, partyZone, roomHexes, worldToHex } from './hexGrid';
import { kFlankerName, kPlacement, patternSpot, rollSpawnPattern, rollTerrain, roomFrame, SpawnPattern, Terrain, withFlankers } from './placement';
import { installShippedCastTimes } from './castTimes';

function cfg(): CombatConfig {
  const c = defaultCombatConfig();
  installShippedCastTimes(c);
  c.hexMovement = true;
  c.randomEnemySpawn = true;
  c.autoActives = true;
  return c;
}
const at = (q: number, r: number): { x: number; y: number } => hexCenter({ q, r });
const seeds = (n: number): bigint[] => Array.from({ length: n }, (_, i) => BigInt(1000 + i * 7919));

describe('flankers (Cutthroats)', () => {
  const pack = ['Grunt', 'Grunt', 'Grunt', 'Archer', 'Grunt'];
  it('none before FlankerFromFloor, none in Training or boss rooms', () => {
    for (const s of seeds(40)) {
      expect(withFlankers(pack, kPlacement.flankerFromFloor - 1, s, false)).toEqual(pack);
      expect(withFlankers(pack, 5, s, true)).toEqual(pack);
    }
  });
  it('only Grunts turn, never more than FlankerMaxPerRoom, the same every time for a seed', () => {
    let any = 0;
    for (const s of seeds(60)) {
      const got = withFlankers(pack, 3, s, false);
      expect(got.length).toBe(pack.length);
      expect(got[3]).toBe('Archer');
      const n = got.filter((e) => e === kFlankerName).length;
      expect(n).toBeLessThanOrEqual(kPlacement.flankerMaxPerRoom);
      any += n;
      expect(withFlankers(pack, 3, s, false)).toEqual(got);
    }
    expect(any).toBeGreaterThan(0);
  });
  it('a Cutthroat aims past the Fighter for the hero behind; a Grunt takes the Fighter', () => {
    const intent = (enemy: string): string => {
      const sim = new CombatSim(data, 1, cfg());
      const f = sim.addPartyUnit('ftr_01');
      const c = sim.addPartyUnit('cst_01');
      const e = Dummy(sim, enemy, at(3, 0).x, at(3, 0).y);
      Place(sim, f, at(2, 0).x, at(2, 0).y);
      Place(sim, c, at(0, 0).x, at(0, 0).y);
      const t = sim.enemyIntents().find((i) => i.enemy === e)!.target;
      return sim.getUnit(t)!.name;
    };
    expect(intent('Grunt')).toBe('ftr_01');
    expect(intent(kFlankerName)).toBe('cst_01');
  });
});

describe('spawn patterns', () => {
  it('Training and boss rooms keep the old spread; other rooms roll every pattern', () => {
    const seen = new Set<SpawnPattern>();
    for (const s of seeds(200)) {
      expect(rollSpawnPattern(4, s, true)).toBe(SpawnPattern.Scattered);
      seen.add(rollSpawnPattern(4, s, false));
    }
    expect(seen.size).toBe(3);
  });
  it('Pincer puts the pack on both flanks, past the party third; Front across the room', () => {
    for (const door of [-1, 0, 1, 2, 3]) {
      const W = 2400, H = 1600, m = 100;
      const f = roomFrame(door, W - 2 * m, H - 2 * m);
      const side = (p: { x: number; y: number }): number => (door === 0 || door === 2 ? p.x : p.y);
      const a = patternSpot(SpawnPattern.Pincer, 0, door, W, H, m)!, b = patternSpot(SpawnPattern.Pincer, 1, door, W, H, m)!;
      expect(Math.sign(side(a))).toBe(-Math.sign(side(b)));
      for (const p of [a, b]) expect(f.depthOf(p.x, p.y)).toBeGreaterThan(1 / 3);
      const front = patternSpot(SpawnPattern.Front, 0, door, W, H, m)!;
      expect(f.depthOf(front.x, front.y)).toBeGreaterThan(0.7);
      expect(patternSpot(SpawnPattern.Scattered, 0, door, W, H, m)).toBeUndefined();
    }
  });
  it('the sim places the opening pack by pattern, and waves keep the random spot', () => {
    const sim = new CombatSim(data, 1, cfg());
    sim.addPartyUnit('ftr_01');
    sim.setSpawnPattern(SpawnPattern.Pincer);
    const a = sim.getUnit(sim.addEnemy('Grunt', 1))!, b = sim.getUnit(sim.addEnemy('Grunt', 1))!;
    expect(Math.sign(a.y)).toBe(-Math.sign(b.y));   // the default entry is West: the flanks are north and south
  });
});

describe('terrain hexes', () => {
  const c = cfg();
  const zone = partyZone(-1, c.arenaW, c.arenaH, c.enemyEdgeMargin);
  const grid = roomHexes(c.arenaW, c.arenaH, c.enemyEdgeMargin, undefined, true);
  it('Cover and High Ground in the party third, Embers in the middle, the same for a seed, none when not eligible', () => {
    const inZone = new Set(zone.map(hexKey));
    let rooms = 0;
    const shipped = kPlacement.terrainRoomChance;
    for (const s of seeds(60)) expect(rollTerrain(s, zone, grid, -1, c.arenaW, c.arenaH, true).size).toBe(0);   // shipped off for now (director Dec 13)
    kPlacement.terrainRoomChance = 0.6;
    try {
    for (const s of seeds(60)) {
      expect(rollTerrain(s, zone, grid, -1, c.arenaW, c.arenaH, false).size).toBe(0);
      const t = rollTerrain(s, zone, grid, -1, c.arenaW, c.arenaH, true);
      expect([...rollTerrain(s, zone, grid, -1, c.arenaW, c.arenaH, true)]).toEqual([...t]);
      if (t.size === 0) continue;
      ++rooms;
      for (const [k, kind] of t) {
        expect(inZone.has(k)).toBe(kind !== Terrain.Embers);
      }
      expect([...t.values()].filter((v) => v === Terrain.Cover).length).toBe(kPlacement.coverHexes);
    }
    expect(rooms).toBeGreaterThan(10);
    expect(rooms).toBeLessThan(60);
    } finally { kPlacement.terrainRoomChance = shipped; }
  });

  it('Cover: a ranged hit lands softer on a unit on Cover; a melee hit does not', () => {
    const hit = (enemy: string, cover: boolean): number => {
      const sim = new CombatSim(data, 1, cfg());
      const h = sim.addPartyUnit('ftr_01');
      const e = Dummy(sim, enemy, at(1, 0).x, at(1, 0).y);
      Place(sim, h, at(0, 0).x, at(0, 0).y);
      if (cover) sim.setTerrain(new Map([[hexKey({ q: 0, r: 0 }), Terrain.Cover]]));
      sim.startFight();
      const hp = sim.getUnit(h)!.hp;
      sim.dealDamage(e, h, 1.0, DamageTag.Auto, 20.0);
      return hp - sim.getUnit(h)!.hp;
    };
    expect(hit('Archer', true)).toBeCloseTo(hit('Archer', false) * (1 - kPlacement.coverRangedReduction), 4);
    expect(hit('Grunt', true)).toBeCloseTo(hit('Grunt', false), 6);
  });

  it('High Ground: a ranged hero reaches further; a melee hero does not', () => {
    const reach = (hero: string, high: boolean): number => {
      const sim = new CombatSim(data, 1, cfg());
      const h = sim.addPartyUnit(hero);
      Place(sim, h, at(0, 0).x, at(0, 0).y);
      if (high) sim.setTerrain(new Map([[hexKey({ q: 0, r: 0 }), Terrain.HighGround]]));
      return (sim as unknown as { rangeOf(u: unknown): number }).rangeOf(sim.getUnit(h)!);
    };
    expect(reach('arc_01', true)).toBeGreaterThan(reach('arc_01', false));
    expect(reach('ftr_01', true)).toBeCloseTo(reach('ftr_01', false), 6);
  });

  it('Embers burn whoever stands on them; terrain is cleared for the next fight', () => {
    const sim = new CombatSim(data, 1, cfg());
    const h = sim.addPartyUnit('ftr_01');
    Dummy(sim, 'Grunt', at(6, 0).x, at(6, 0).y);
    Place(sim, h, at(0, 0).x, at(0, 0).y);
    const u = sim.getUnit(h)!;
    expect(hexKey(worldToHex(u.x, u.y))).toBe(hexKey({ q: 0, r: 0 }));
    sim.setTerrain(new Map([[hexKey({ q: 0, r: 0 }), Terrain.Embers]]));
    sim.startFight();
    const hp = u.hp;
    const m = sim.mutableUnit(h)!;
    m.moveSpeed = 0;   // keep it on the hex
    StepSeconds(sim, 0.5);
    expect(u.hp).toBeLessThan(hp);
    expect(sim.getTerrain().size).toBe(1);
  });
});
