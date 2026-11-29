// Director Nov 28: a Treasure room holds a chest the heroes walk to and open; every chest is guarded (guards must fall first, director Nov 29).
import { describe, expect, it } from 'vitest';
import { RoomType } from './floorGenerator';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { data } from './combatTestKit';

function tickUntil(rm: RunManager, done: () => boolean, seconds = 400): void {
  for (let t = 0; t < seconds && !done() && rm.getFlow().active(); t += 1 / 30) rm.tick(1 / 30);
}

/** A run whose first room is cleared and whose first neighbour has been made a Treasure room, entered by the party. */
function enterTreasure(seed: number, chest: boolean): RunManager {
  const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, gearChoice: true, permanentGear: true, treasureChest: chest }));
  rm.startRunWithFights(seed);
  rm.setCombatSpeed(8);
  tickUntil(rm, () => !rm.getFlow().fightPending());
  const flow = rm.getFlow();
  const floor = flow.currentFloor();
  const here = floor.nodes[flow.currentNode()];
  const dir = here.door.findIndex((d) => d >= 0);
  floor.nodes[here.door[dir]].type = RoomType.Treasure;
  expect(rm.moveDirection(dir)).toBe(true);
  return rm;
}

describe('treasure chest rooms', () => {
  it('pay on entry when the option is off (parity)', () => {
    const rm = enterTreasure(3, false);
    expect(rm.getFlow().fightPending()).toBe(false);
    expect(rm.getPendingGear().length).toBe(1);
    expect(rm.chestInfo()).toBeUndefined();
  });

  it('the upgrade comes only after the party has walked to the chest and opened it; guards must fall first', () => {
    let guarded = 0, open = 0;
    for (let seed = 1; seed <= 30; ++seed) {
      const rm = enterTreasure(seed, true);
      const flow = rm.getFlow();
      const node = flow.currentNode();
      expect(rm.getPendingGear().length, `seed ${seed}: no upgrade on entry`).toBe(0);
      expect(flow.isCleared(node)).toBe(false);
      if (flow.fightPending()) {
        ++guarded;
        expect(flow.chestWaiting()).toBe(false);
        tickUntil(rm, () => !flow.fightPending());
        if (!flow.active()) continue;   // the party wiped; nothing to check
      } else {
        ++open;
      }
      expect(flow.chestWaiting() || rm.chestInfo()?.phase !== 'none', `seed ${seed}: the chest waits`).toBe(true);
      expect(rm.getPendingGear().length).toBe(0);
      expect(rm.chestInfo()!.open).toBe(false);
      tickUntil(rm, () => flow.isCleared(node), 60);
      expect(flow.isCleared(node), `seed ${seed}: opened`).toBe(true);
      expect(rm.getPendingGear().length, `seed ${seed}: the upgrade arrives`).toBe(1);
      expect(rm.chestInfo()!.open).toBe(true);
    }
    expect(guarded).toBe(30);   // every chest has guards
    expect(open).toBe(0);
  });

  it('the party stands at the chest when it opens', () => {
    for (let seed = 1; seed <= 30; ++seed) {
      const rm = enterTreasure(seed, true);
      const flow = rm.getFlow();
      if (flow.fightPending()) { tickUntil(rm, () => !flow.fightPending()); if (!flow.active()) continue; }
      tickUntil(rm, () => rm.chestInfo()?.phase === 'talk', 30);
      const c = rm.chestInfo()!;
      for (const u of rm.getSim()!.getUnits()) {
        if (u.enemy || u.summon || u.removed || !u.alive) continue;
        expect(Math.abs(u.y - c.y)).toBeLessThan(300);
        expect(Math.abs(u.x - c.x)).toBeLessThan(500);
      }
      return;
    }
  });
});
