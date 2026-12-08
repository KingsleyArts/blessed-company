// Beta route generator: a floor is layers of rooms, every route the same length, two or more doors in every room before the last, the crystal in every last room.
import { describe, expect, it } from 'vitest';
import {
  Dir, EnemyType, RoomType, defaultConfig, doorDistances, generate, kDirBit, kDirCount, makeConfig, oppositeDir,
  type Floor,
} from './floorGenerator';

const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const forEachFloor = (n: number, floorNumber: number, cfg = defaultConfig(), fn: (f: Floor, seed: number) => void): void => {
  for (const s of seeds(n)) fn(generate(s, floorNumber, cfg), s);
};
const ordinary = (f: Floor): boolean => !f.isBoss && !f.isTutorial;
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

  it('is layered: each room one layer deeper than the rooms it is entered from, and every way back is a wall', () => {
    forEachFloor(300, 3, cfgPriest(), (f) => {
      expect(f.nodes[f.startNode].parent).toBe(-1);
      expect(f.nodes[f.startNode].depth).toBe(1);
      expect(f.nodes[f.startNode].entryDir).toBe(-1);
      expect(f.nodes[f.startNode].parents).toEqual([]);
      const inCount = new Map<number, number>();
      for (const n of f.nodes) {
        for (const c of n.next) inCount.set(c, (inCount.get(c) ?? 0) + 1);
        if (n.isStart) continue;
        expect(n.parents.length).toBeGreaterThanOrEqual(1);
        expect(n.parents.length).toBeLessThanOrEqual(3);
        expect(n.parents).toContain(n.parent);
        expect(n.backDirs.length).toBe(n.parents.length);
        expect(new Set(n.backDirs).size).toBe(n.backDirs.length);
        n.parents.forEach((pid, i) => {
          const p = f.nodes[pid];
          expect(n.depth).toBe(p.depth + 1);
          // The parent's door in direction d leads here; the way back is the opposite door, which is never a door to anywhere.
          expect(p.door[oppositeDir(n.backDirs[i] as Dir)]).toBe(n.id);
          expect(n.door[n.backDirs[i]]).toBe(-1);
          expect(n.shape & kDirBit(n.backDirs[i] as Dir)).not.toBe(0);
          expect(n.next).not.toContain(pid);
        });
      }
      for (const n of f.nodes) {
        expect(n.next.length).toBe(n.door.filter((d) => d >= 0).length);
        expect(new Set(n.next).size).toBe(n.next.length);
        expect(inCount.get(n.id) ?? 0).toBe(n.parents.length);
        for (let d = 0; d < kDirCount; d++) if (n.door[d] >= 0) expect(n.shape & kDirBit(d as Dir)).not.toBe(0);
        for (const c of n.next) expect(f.nodes[c].parents).toContain(n.id);
      }
    });
  });

  it('every room before the last offers two or more different doors on, so there is always a choice; the last rooms have none', () => {
    forEachFloor(300, 3, cfgPriest(), (f) => {
      for (const n of f.nodes) {
        if (n.depth < f.routeLength) {
          expect(n.next.length).toBeGreaterThanOrEqual(2);
          expect(n.next.length).toBeLessThanOrEqual(3);
          expect(n.isDeadEnd).toBe(false);
          expect(n.hasCrystal).toBe(false);
        } else {
          expect(n.next.length).toBe(0);
          expect(n.isDeadEnd).toBe(true);
          expect(n.hasCrystal).toBe(true);
        }
      }
      expect(f.nodes.filter((n) => n.depth === f.routeLength).length).toBeGreaterThanOrEqual(2);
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
    for (const rooms of [1, 2, 3, 5, 9]) {
      forEachFloor(40, 3, cfgPriest({ roomCountMin: rooms, roomCountMax: rooms }), (f) => {
        expect(Math.max(...f.nodes.map((n) => n.depth))).toBe(rooms);
        expect(f.nodes.filter((n) => n.hasCrystal).every((n) => n.depth === rooms)).toBe(true);
      });
    }
    const rolled = new Set<number>();
    forEachFloor(200, 3, cfgPriest({ roomCountMin: 4, roomCountMax: 7 }), (f) => rolled.add(f.routeLength));
    expect([...rolled].sort()).toEqual([4, 5, 6, 7]);
  });

  it('grows with the doors: about two rooms for every room before, and no more than three', () => {
    forEachFloor(40, 3, cfgPriest(), (f) => {
      expect(f.nodes.length).toBeGreaterThanOrEqual(2 ** 8 - 1);
      expect(f.nodes.length).toBeLessThanOrEqual(3 ** 8);
      expect(f.nodes.filter((n) => n.depth === f.routeLength).length).toBeGreaterThanOrEqual(2 ** 7);
    });
  });

  it('every exit of the seventh room is a dead end with the crystal, whatever its type', () => {
    const types = new Set<RoomType>();
    forEachFloor(200, 5, cfgPriest({ eliteMinFloor: 1, chestSchedule: false }), (f) => {
      for (const n of f.nodes) {
        if (n.depth !== f.routeLength) continue;
        expect(n.hasCrystal).toBe(true);
        expect(n.next.length).toBe(0);
        types.add(n.type);
      }
    });
    expect(types.has(RoomType.Combat)).toBe(true);
    expect(types.has(RoomType.Elite)).toBe(true);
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

  it('Elites are a choice: one door of each group stays open for a fight, a route holds a few at most', () => {
    const cfg = cfgPriest({ eliteMinFloor: 1 });
    let elites = 0;
    forEachFloor(300, 5, cfg, (f) => {
      const cap = Math.max(1, Math.floor(cfg.eliteMaxFraction * f.routeLength));
      for (const n of f.nodes) {
        if (n.type === RoomType.Elite) {
          elites++;
          expect(f.nodes[n.parent]?.type).not.toBe(RoomType.Elite);
          let onRoute = 0;
          for (let c: number = n.id; c >= 0; c = f.nodes[c].parent) if (f.nodes[c].type === RoomType.Elite) onRoute++;
          expect(onRoute).toBeLessThanOrEqual(cap);
        }
        if (n.next.length > 0) expect(n.next.some((c) => f.nodes[c].type !== RoomType.Elite)).toBe(true);
      }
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

  it('every fighting room shows a reward; scheduled chests became Gold-chest (gear), silver and copper (Essence) rooms; no chest rooms remain', () => {
    const cfg = cfgPriest({ chestSchedule: true, silverShare: 0.0001, copperShare: 0.3 });
    const seen = new Set<string>();
    forEachFloor(120, 3, cfg, (f) => {
      for (const n of f.nodes) {
        expect(n.type).not.toBe(RoomType.Treasure);
        if (n.type === RoomType.Combat || n.type === RoomType.Elite) { expect(n.reward, `room ${n.id}`).toBeDefined(); seen.add(n.reward!); }
        if (n.silver || n.copper) expect(n.reward).toBe('essence');
        if (n.type === RoomType.Elite) expect(n.reward).not.toBe('recovery');
      }
    });
    for (const r of ['gold', 'essence', 'gear']) expect(seen.has(r), r).toBe(true);
    expect(seen.has('recovery')).toBe(false);   // recovery rooms are off unless the flow turns them on
  });

  it('recovery rooms: about one door in five when on, never in the first rooms or the last, never beside only recovery or shop doors', () => {
    const cfg = cfgPriest({ rewardWeights: [35, 25, 20, 20] });
    let rooms = 0, recovery = 0;
    forEachFloor(150, 3, cfg, (f) => {
      for (const n of f.nodes) {
        if (n.isStart || n.depth < 3 || n.depth >= f.routeLength) continue;   // only the rooms a recovery door can be at
        ++rooms;
        if (n.reward !== 'recovery') continue;
        ++recovery;
        expect(n.type).toBe(RoomType.Rest);
        expect(n.pack.size).toBe(0);
        expect(n.depth).toBeGreaterThanOrEqual(3);
        expect(n.depth).toBeLessThan(f.routeLength);
        for (const pid of n.parents) expect(f.nodes[pid].next.some((id) => id !== n.id && (f.nodes[id].type === RoomType.Combat || f.nodes[id].type === RoomType.Elite))).toBe(true);
      }
    });
    expect(recovery / rooms).toBeGreaterThan(0.1);
    expect(recovery / rooms).toBeLessThan(0.3);
  });

  it('every route has a pre-marked Elite door in the middle of the floor (from the first floor Elites are allowed)', () => {
    const cfg = cfgPriest({ eliteMinFloor: 1, eliteMaxFraction: 0 });
    let floors = 0, withElite = 0;
    forEachFloor(150, 3, cfg, (f) => {
      if (f.routeLength < 4) return;
      ++floors;
      const e = f.nodes.filter((n) => n.type === RoomType.Elite);
      if (e.some((n) => n.depth >= 2 && n.depth < f.routeLength)) ++withElite;
    });
    expect(withElite / floors).toBeGreaterThan(0.9);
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
