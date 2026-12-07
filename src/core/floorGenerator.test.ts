// Beta route generator: a floor is a tree of rooms, one path per route, every route the same length, the crystal in every last room.
import { describe, expect, it } from 'vitest';
import {
  Dir, EnemyType, RoomType, defaultConfig, doorDistances, generate, kDirBit, kDirCount, kRouteNodeCap, makeConfig, oppositeDir,
  shapeOpenCount, type Floor,
} from './floorGenerator';

const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const forEachFloor = (n: number, floorNumber: number, cfg = defaultConfig(), fn: (f: Floor, seed: number) => void): void => {
  for (const s of seeds(n)) fn(generate(s, floorNumber, cfg), s);
};
const ordinary = (f: Floor): boolean => !f.isBoss && !f.isTutorial && !f.isRescueLayout;
const cfgPriest = (over = {}) => makeConfig({ hasPriest: true, ...over });

describe('route generator', () => {
  it('is deterministic and keeps the seed', () => {
    const a = generate(7, 3, cfgPriest());
    const b = generate(7, 3, cfgPriest());
    expect(JSON.stringify(a, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).toBe(JSON.stringify(b, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));
    expect(generate(8, 3, cfgPriest()).nodes.length === a.nodes.length && JSON.stringify(generate(8, 3, cfgPriest()).nodes.map((n) => n.shape)) === JSON.stringify(a.nodes.map((n) => n.shape))).toBe(false);
  });

  it('ships eight rooms on every route', () => {
    forEachFloor(300, 3, cfgPriest(), (f) => {
      expect(f.routeLength).toBe(8);
      expect(f.roomRoll).toBe(8);
    });
  });

  it('is a tree: one parent each, depth one more than the parent, one locked door in, no way back', () => {
    forEachFloor(300, 3, cfgPriest(), (f) => {
      expect(f.nodes[f.startNode].parent).toBe(-1);
      expect(f.nodes[f.startNode].depth).toBe(1);
      expect(f.nodes[f.startNode].entryDir).toBe(-1);
      const childCount = new Map<number, number>();
      for (const n of f.nodes) {
        if (n.isStart) continue;
        const p = f.nodes[n.parent];
        expect(n.depth).toBe(p.depth + 1);
        // The parent's door in direction d leads here, and the way back is the opposite door, which is never a door to anywhere.
        expect(p.door[oppositeDir(n.entryDir as Dir)]).toBe(n.id);
        expect(n.door[n.entryDir]).toBe(-1);
        expect(n.shape & kDirBit(n.entryDir as Dir)).not.toBe(0);
        expect(n.next).not.toContain(n.parent);
        childCount.set(p.id, (childCount.get(p.id) ?? 0) + 1);
      }
      for (const n of f.nodes) {
        expect(n.next.length).toBe(n.door.filter((d) => d >= 0).length);
        expect(childCount.get(n.id) ?? 0).toBe(n.next.length);
        for (let d = 0; d < kDirCount; d++) if (n.door[d] >= 0) expect(n.shape & kDirBit(d as Dir)).not.toBe(0);
        for (const c of n.next) expect(f.nodes[c].parent).toBe(n.id);
      }
    });
  });

  it('has no dead ends before the last room, and the last rooms have no door on', () => {
    forEachFloor(300, 3, cfgPriest(), (f) => {
      for (const n of f.nodes) {
        if (n.depth < f.routeLength) {
          expect(n.next.length).toBeGreaterThanOrEqual(1);
          expect(n.next.length).toBeLessThanOrEqual(3);
          expect(n.isDeadEnd).toBe(false);
          expect(n.hasCrystal).toBe(false);
        } else {
          expect(n.next.length).toBe(0);
          expect(n.isDeadEnd).toBe(true);
          expect(n.hasCrystal).toBe(true);
          expect(shapeOpenCount(n.shape)).toBe(1);
        }
      }
      expect(f.nodes.some((n) => n.depth === f.routeLength)).toBe(true);
    });
  });

  it('every room is reached by walking on from the start, and nothing leads to an earlier room', () => {
    forEachFloor(120, 4, cfgPriest(), (f) => {
      const dist = doorDistances(f, f.startNode);
      for (const n of f.nodes) {
        expect(dist[n.id]).toBe(n.depth - 1);
        const back = doorDistances(f, n.id);
        for (const o of f.nodes) if (o.depth <= n.depth && o.id !== n.id) expect(back[o.id]).toBe(-1);
      }
    });
  });

  it('the setting changes the length of every route', () => {
    for (const rooms of [1, 2, 3, 5, 12]) {
      forEachFloor(40, 3, cfgPriest({ roomCountMin: rooms, roomCountMax: rooms }), (f) => {
        expect(Math.max(...f.nodes.map((n) => n.depth))).toBe(rooms);
        expect(f.nodes.filter((n) => n.hasCrystal).every((n) => n.depth === rooms)).toBe(true);
      });
    }
    const rolled = new Set<number>();
    forEachFloor(200, 3, cfgPriest({ roomCountMin: 4, roomCountMax: 7 }), (f) => rolled.add(f.routeLength));
    expect([...rolled].sort()).toEqual([4, 5, 6, 7]);
  });

  it('stays small: the room count is capped', () => {
    let biggest = 0;
    forEachFloor(300, 3, cfgPriest({ roomCountMin: 12, roomCountMax: 12 }), (f) => { biggest = Math.max(biggest, f.nodes.length); });
    expect(biggest).toBeLessThanOrEqual(2 * kRouteNodeCap);
  });

  it('the boss floor is the arena and the crystal room behind it', () => {
    const f = generate(5, 10, cfgPriest());
    expect(f.isBoss).toBe(true);
    expect(f.nodes.length).toBe(2);
    expect(f.nodes[0].type).toBe(RoomType.Boss);
    expect(f.nodes[1].type).toBe(RoomType.Exit);
    expect(f.nodes[1].hasCrystal).toBe(true);
    expect(f.crystalRequiresBossKill).toBe(true);
    expect(f.nodes[1].door[Dir.West]).toBe(-1);
  });

  it('floor 1 without the Priest is a Grunt-only tutorial: no Elites, no waves, small packs', () => {
    const cfg = defaultConfig();
    forEachFloor(200, 1, cfg, (f) => {
      expect(f.isTutorial).toBe(true);
      expect(f.nodes.some((n) => n.type === RoomType.Elite)).toBe(false);
      for (const n of f.nodes) {
        expect(n.hasReinforcements).toBe(false);
        expect(n.pack.counts[EnemyType.Grunt]).toBe(n.pack.size);
        if (n.type === RoomType.Combat) expect(n.pack.size >= cfg.tutorialPackMin && n.pack.size <= cfg.tutorialPackMax).toBe(true);
      }
    });
  });

  it('the rescue floor sends the start room through one door to the rescue Elite', () => {
    const cfg = defaultConfig();
    forEachFloor(200, cfg.rescueFloor, cfg, (f) => {
      expect(f.isRescueLayout).toBe(true);
      const start = f.nodes[f.startNode];
      expect(start.next.length).toBe(1);
      expect(start.pack.size).toBe(0);
      const r = f.nodes[start.next[0]];
      expect(r.isRescueRoom).toBe(true);
      expect(r.type).toBe(RoomType.Elite);
      expect(f.rescueNode).toBe(r.id);
      expect(f.nodes.filter((n) => n.isRescueRoom).length).toBe(1);
    });
  });

  it('Elites are a choice: never the last room, one door of each group stays open for a fight, a route holds a few at most', () => {
    const cfg = cfgPriest({ eliteMinFloor: 1 });
    let elites = 0;
    forEachFloor(300, 5, cfg, (f) => {
      const cap = Math.max(1, Math.floor(cfg.eliteMaxFraction * f.routeLength));
      for (const n of f.nodes) {
        if (n.type === RoomType.Elite) {
          elites++;
          expect(n.depth).toBeLessThan(f.routeLength);
          expect(f.nodes[n.parent]?.type).not.toBe(RoomType.Elite);
          let onRoute = 0;
          for (let c: number = n.id; c >= 0; c = f.nodes[c].parent) if (f.nodes[c].type === RoomType.Elite) onRoute++;
          expect(onRoute).toBeLessThanOrEqual(cap);
        }
        if (n.next.length > 0) expect(n.next.some((c) => f.nodes[c].type !== RoomType.Elite)).toBe(true);
      }
      for (const n of f.nodes) if (n.depth === f.routeLength) expect(n.type).toBe(RoomType.Combat);
    });
    expect(elites).toBeGreaterThan(0);
  });

  it('a shop floor offers the goblin at one depth, never in the last room, always beside another door', () => {
    const cfg = cfgPriest({ shopEvery: 1 });
    let shops = 0, withShop = 0;
    forEachFloor(200, 3, cfg, (f) => {
      const depths = new Set(f.nodes.filter((n) => n.type === RoomType.Shop).map((n) => n.depth));
      expect(depths.size).toBeLessThanOrEqual(1);
      if (depths.size === 1) withShop++;
      for (const n of f.nodes) if (n.type === RoomType.Shop) { shops++; expect(n.depth).toBeLessThan(f.routeLength); }
    });
    expect(shops).toBeGreaterThan(0);
    expect(withShop).toBeGreaterThan(150);   // a floor of lone corridors may have no choice to offer it at
  });

  it('scheduled chests are offered along the route (one gold, one copper, one silver), never forced and never in the last room', () => {
    const cfg = cfgPriest({ chestSchedule: true, silverShare: 0.0001 });
    let silver = 0, copper = 0, gold = 0;
    forEachFloor(120, 3, cfg, (f) => {
      const t = f.nodes.filter((n) => n.type === RoomType.Treasure);
      expect(t.length).toBeGreaterThan(0);
      silver += t.filter((n) => n.silver).length;
      copper += t.filter((n) => n.copper).length;
      gold += t.filter((n) => !n.silver && !n.copper).length;
      for (const n of t) expect(n.depth).toBeLessThan(f.routeLength);
      for (const n of f.nodes) if (n.next.length > 0) expect(n.next.some((c) => f.nodes[c].type !== RoomType.Treasure)).toBe(true);
    });
    expect(silver).toBeGreaterThan(0);
    expect(copper).toBeGreaterThan(0);
    expect(gold).toBeGreaterThan(0);
  });

  it('fog: entering the start room shows the rooms through its doors and no others', () => {
    forEachFloor(60, 3, cfgPriest(), (f) => {
      const start = f.nodes[f.startNode];
      expect(start.revealed).toBe(true);
      for (const n of f.nodes) expect(n.known).toBe(n.isStart || start.next.includes(n.id));
    });
  });

  it('packs match the room type: fights have enemies, chests and the Exit none, enemies add up', () => {
    forEachFloor(100, 3, cfgPriest(), (f) => {
      let total = 0;
      for (const n of f.nodes) {
        if (n.type === RoomType.Treasure) expect(n.pack.size).toBe(0);
        else if (!n.isStart) expect(n.pack.size).toBeGreaterThan(0);
        total += n.pack.size + n.reinforcements.size;
      }
      expect(f.totalEnemies).toBe(total);
      expect(ordinary(f)).toBe(true);
    });
  });
});
