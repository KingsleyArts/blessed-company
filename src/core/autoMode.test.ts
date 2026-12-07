// The Auto button's three modes (director, Nov 22): safe, balanced, greedy. The default (no mode) is the Unreal behaviour pinned elsewhere.
import { describe, expect, it } from 'vitest';
import { RoomType } from './floorGenerator';
import { FightResult, RunFlow } from './runFlow';
import { AutoAction, chooseAuto, defaultAutoParams, type AutoMode } from './runAuto';

function win(flow: RunFlow): void {
  const spec = flow.pendingFightSpec();
  const n = spec.enemies.length;
  for (let i = 0; i < n; ++i) flow.onEnemyKilled();
  flow.onFightFinished(FightResult.Won);
}

/** Plays floor 1 with the given mode, instant wins; returns the room types in visit order and whether the floor was fully cleared at the teleport. */
function playFloor(seed: number, mode: AutoMode): { visited: RoomType[]; unvisitedAtTeleport: number; teleported: boolean } {
  const flow = new RunFlow();
  flow.start(seed, true);
  const visited: RoomType[] = [];
  for (let step = 0; step < 400 && flow.active() && flow.getRun().floorNumber === 1; ++step) {
    if (flow.fightPending()) { win(flow); continue; }
    const d = chooseAuto(flow, 1.0, defaultAutoParams(), mode);
    if (d.action === AutoAction.None) break;
    if (d.action === AutoAction.Teleport) {
      const f = flow.currentFloor();
      const left = f.nodes.filter((n) => !n.revealed).length;
      return { visited, unvisitedAtTeleport: left, teleported: true };
    }
    flow.travel(d.step);
    visited.push(flow.currentFloor().nodes[flow.getRun().currentNode].type);
  }
  return { visited, unvisitedAtTeleport: -1, teleported: false };
}

describe('Auto modes', () => {
  it('balanced never teleports past an unvisited Treasure room next door', () => {
    for (let seed = 1; seed <= 30; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      for (let step = 0; step < 400 && flow.active() && flow.getRun().floorNumber === 1; ++step) {
        if (flow.fightPending()) { win(flow); continue; }
        const d = chooseAuto(flow, 1.0, defaultAutoParams(), 'balanced');
        if (d.action === AutoAction.None) break;
        if (d.action === AutoAction.Teleport) {
          const nodes = flow.currentFloor().nodes;
          expect(flow.adjacent().some((a) => nodes[a].type === RoomType.Treasure && !nodes[a].revealed)).toBe(false);
          break;
        }
        flow.travel(d.step);
      }
    }
  });
  it('every mode walks the route: one room per level, then the teleport in the crystal room', () => {
    for (const mode of ['safe', 'balanced', 'greedy'] as AutoMode[]) {
      for (let seed = 1; seed <= 40; ++seed) {
        const r = playFloor(seed, mode);
        expect(r.teleported).toBe(true);
        expect(r.visited.length).toBe(7);   // the start room is the first of the eight
      }
    }
  });

  it('safe takes no more Elites than balanced, and balanced no more than greedy; greedy takes the most Treasure', () => {
    const count = (mode: AutoMode, t: RoomType): number => { let n = 0; for (let seed = 1; seed <= 60; ++seed) n += playFloor(seed, mode).visited.filter((v) => v === t).length; return n; };
    expect(count('safe', RoomType.Elite)).toBeLessThanOrEqual(count('balanced', RoomType.Elite));
    expect(count('balanced', RoomType.Elite)).toBeLessThanOrEqual(count('greedy', RoomType.Elite));
    expect(count('safe', RoomType.Treasure)).toBeLessThanOrEqual(count('greedy', RoomType.Treasure));
  });
});
