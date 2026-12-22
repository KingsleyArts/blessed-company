import { describe, expect, it } from 'vitest';
import { data } from '../combatTestKit';
import { hexCenter, hexDistance } from '../hexGrid';
import { defaultLabConfig } from '../labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../runManager';
import { kTactics } from './data';

// The preparation lines must not lie: what an enemy aims at before Start Fight is what it goes for when the fight begins.
const kSeeds = 200;

describe('enemy behaviors in the lab', () => {
  const enemies = [...kTactics.values()].filter((t) => t.side === 'enemy').map((t) => t.id);
  const lineup = ['Grunt#1', 'Grunt#2', 'Brute#1', 'Archer#1', 'Shaman#1'];

  it('previews each enemy\'s first target, behavior by behavior, over many seeds', () => {
    expect(enemies).toEqual(['hunter', 'executioner', 'opportunist', 'guardian']);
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

  it('previews each adventurer\'s first target too', () => {
    for (const t of [...kTactics.values()].filter((x) => x.side === 'hero' && x.signature === '')) {   // a signature behavior needs its signature and never changes a target
      for (let seed = 1; seed <= kSeeds / 4; ++seed) {
        const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
        const base = defaultLabConfig();
        const classes = ['BasicFighter', 'BasicHealer', 'BasicCaster'];
        rm.startLab({ ...base, seed, features: { ...base.features, heroTactics: true }, tactics: Object.fromEntries(classes.map((k) => [k, [t.id]])) });
        const sim = rm.getSim()!;
        expect(sim.getUnits().filter((u) => !u.enemy).map((u) => sim.equippedTactics(u.id).map((x) => x.id))).toEqual([[t.id], [t.id], [t.id]]);
        const preview = new Map(sim.heroIntents().map((i) => [i.hero, i.target]));
        const first = new Map<number, number>();
        sim.getBus().subscribe('TargetChanged', (e) => { if (preview.has(e.unit) && !first.has(e.unit)) first.set(e.unit, e.to); });
        rm.confirmPlacement();
        rm.tick(sim.config().dt * 1.01);
        expect([...first].sort((a, b) => a[0] - b[0]), `${t.id}, seed ${seed}`).toEqual([...preview].sort((a, b) => a[0] - b[0]));
      }
    }
  }, 120_000);

  it('gives each behavior its own picture of the same room', () => {
    const picture = (id: string | undefined, apart: boolean): string => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      const base = defaultLabConfig();
      rm.startLab({ ...base, features: { ...base.features, enemyTactics: true }, tactics: id ? Object.fromEntries(lineup.map((k) => [k, [id]])) : {} });
      if (apart) {   // one hero goes to the rearmost hex more than 2 from the others: farther from the enemies, but alone
        const hero = rm.placementHeroes()[0];
        const others = rm.placementHeroes().slice(1);
        const zone = rm.placementZone().filter((h) => others.every((o) => hexDistance(h, o.hex) > 2)).sort((a, b) => hexCenter(a).x - hexCenter(b).x || a.r - b.r);
        expect(rm.placeHero(hero.name, zone[0])).toBe(true);
      }
      return JSON.stringify(rm.getSim()!.enemyIntents());
    };
    for (const id of ['hunter', 'executioner']) expect(picture(id, false), id).not.toBe(picture(undefined, false));
    // The starting hexes are all within 2 of each other, so nobody is alone and the Opportunist picks as usual.
    expect(picture('opportunist', false)).toBe(picture(undefined, false));
    expect(picture('opportunist', true)).not.toBe(picture(undefined, true));
  });
});
