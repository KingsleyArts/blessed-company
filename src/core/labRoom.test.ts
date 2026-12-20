import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig } from './labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';

describe('laboratory room', () => {
  const room = (seed: number) => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.startLab({ ...defaultLabConfig(), seed });
    const flow = rm.getFlow(), sim = rm.getSim()!;
    return {
      look: JSON.stringify([String(flow.getRun().seed), flow.currentNode(), flow.currentFloor().nodes[flow.currentNode()].shape, [...sim.getTerrain()]]),
      enemies: JSON.stringify(sim.getUnits().filter((u) => u.enemy).map((u) => [u.x, u.y])),
    };
  };

  it('stays the same from seed to seed while the enemies can move', () => {
    const rooms = [42, 7, 1000, 123456, 999999].map(room);
    expect(new Set(rooms.map((r) => r.look)).size).toBe(1);
    expect(new Set(rooms.map((r) => r.enemies)).size).toBeGreaterThan(1);
  });
});
