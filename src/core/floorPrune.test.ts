// Branches the party cannot take any more are dropped: there is no way back, and floors can hold hundreds of rooms.
import { describe, expect, it } from 'vitest';
import { defaultConfig, generate, liveNodes, pruneFloor, revealNode } from './floorGenerator';

describe('floor pruning', () => {
  it('entering_a_room_drops_the_branches_beside_it', () => {
    const f = generate(7n, 1, defaultConfig());
    const total = f.nodes.length;
    const start = f.nodes[f.startNode];
    const [keep, other] = start.next;
    f.nodes[keep].revealed = true;
    revealNode(f, keep);
    pruneFloor(f, keep);
    expect(f.live!.length).toBeLessThan(total / 2 + 2);
    expect(f.nodes[other].pruned).toBe(true);
    expect(f.nodes[other].next).toEqual([]);
    expect(f.nodes[other].known).toBe(false);
    expect(f.nodes[f.startNode].next).toEqual([keep]);
    expect(f.nodes[f.startNode].door.includes(other)).toBe(false);
    expect(liveNodes(f).every((n) => !n.pruned)).toBe(true);
    // The way ahead is untouched, down to the crystal rooms.
    expect(liveNodes(f).some((n) => n.hasCrystal)).toBe(true);
  });
  it('a_second_move_prunes_again', () => {
    const f = generate(7n, 1, defaultConfig());
    let cur = f.startNode;
    let last = f.nodes.length;
    for (let i = 0; i < 4; ++i) {
      cur = f.nodes[cur].next[0];
      revealNode(f, cur);
      pruneFloor(f, cur);
      expect(f.live!.length).toBeLessThan(last);
      last = f.live!.length;
    }
  });
});
