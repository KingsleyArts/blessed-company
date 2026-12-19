import { describe, expect, it } from 'vitest';
import { data } from '../combatTestKit';
import { defaultLabConfig } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { kTactics } from './data';

// The preparation lines must not lie: what an enemy aims at before Start Fight is what it goes for when the fight begins.
const kSeeds = 200;

describe('enemy behaviors in the lab', () => {
  const enemies = [...kTactics.values()].filter((t) => t.side === 'enemy').map((t) => t.id);
  const lineup = ['Grunt#1', 'Grunt#2', 'Brute#1', 'Archer#1', 'Shaman#1'];

  it('previews each enemy\'s first target, behavior by behavior, over many seeds', () => {
    expect(enemies).toEqual(['hunter', 'executioner', 'opportunist']);
    for (const id of enemies) {
      let lines = 0;
      for (let seed = 1; seed <= kSeeds; ++seed) {
        const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
        const base = defaultLabConfig();
        rm.startLab({ ...base, seed, features: { ...base.features, enemyTactics: true }, tactics: Object.fromEntries(lineup.map((k) => [k, [id]])) });
        const sim = rm.getSim()!;
        const preview = new Map(sim.enemyIntents().map((i) => [i.enemy, i.target]));
        const first = new Map<number, number>();
        sim.getBus().subscribe('TargetChanged', (e) => { if (preview.has(e.unit) && !first.has(e.unit)) first.set(e.unit, e.to); });
        rm.confirmPlacement();
        rm.tick(sim.config().dt * 1.01);
        expect([...first].sort((a, b) => a[0] - b[0]), `${id}, seed ${seed}`).toEqual([...preview].sort((a, b) => a[0] - b[0]));
        lines += preview.size;
      }
      expect(lines).toBeGreaterThan(kSeeds);
    }
  }, 120_000);

  it('gives each behavior its own picture of the same room', () => {
    const picture = (id: string | undefined): string => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      const base = defaultLabConfig();
      rm.startLab({ ...base, features: { ...base.features, enemyTactics: true }, tactics: id ? Object.fromEntries(lineup.map((k) => [k, [id]])) : {} });
      return JSON.stringify(rm.getSim()!.enemyIntents());
    };
    const plain = picture(undefined);
    for (const id of enemies) expect(picture(id), id).not.toBe(plain);
  });
});
