// Class trial (balance pass, Dec 16): the same fights with one hero unpromoted, on its first advanced class and on its second, so the paths
// can be compared with each other and with the basic class. Fights use the game's own fight configuration (RunManager.liveCombatConfig) with
// every hero at the same level and no gear, Essences, buffs or sigils, so only the class changes.
//   npx tsx scripts/classTrial.ts [--seeds 60] [--level 10] [--class BasicCaster] [--mult 1.1]
// For each enemy pack the first floor is the highest one the unpromoted party still wins at least 55% of the time, and the pack is fought
// again one floor harder, so differences show at both ends.
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CombatSim, FightState, kHexSpacing } from '../src/core/combatSim';
import { applyLevelsToSim, xpForLevel } from '../src/core/heroLevel';
import { pathsOf } from '../src/core/promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';

function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const seeds = Math.max(1, Number(arg('seeds') ?? '60')), level = Math.max(1, Number(arg('level') ?? '10')), mult = Number(arg('mult') ?? '1.1');
const only = arg('class');

const kPacks: [string, string[]][] = [
  ['mixed', ['Grunt', 'Grunt', 'Grunt', 'Archer', 'Brute', 'Shaman']],
  ['flankers', ['Cutthroat', 'Cutthroat', 'Grunt', 'Grunt', 'Archer', 'Archer']],
  ['heavy', ['Brute', 'Brute', 'Shaman', 'Grunt', 'Grunt']],
  ['swarm', ['Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Cutthroat', 'Archer']],
  ['boss', ['Champion']],
];
const kHeroes: [string, string, string[]][] = [   // basic class, the hero under test, the rest of the party
  ['BasicFighter', 'ftr_01', ['hlr_01', 'cst_01', 'arc_01']],
  ['BasicHealer', 'hlr_01', ['ftr_01', 'cst_01', 'arc_01']],
  ['BasicCaster', 'cst_01', ['ftr_01', 'hlr_01', 'arc_01']],
  ['BasicArcher', 'arc_01', ['ftr_01', 'hlr_01', 'cst_01']],
  ['BasicRogue', 'rog_01', ['ftr_01', 'hlr_01', 'cst_01']],
];

interface Cell { wins: number; seconds: number; hpLeft: number; share: number; dps: number; taken: number; heal: number; deaths: number; heroDeaths: number }

function trial(hero: string, rest: string[], path: string, enemies: string[], floor: number): Cell {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(mult));
  const meta = rm.getMeta(), party = [hero, ...rest];
  for (const h of party) meta.heroXp.set(h, xpForLevel(level));
  if (path !== '') meta.heroPath.set(hero, path);
  const c: Cell = { wins: 0, seconds: 0, hpLeft: 0, share: 0, dps: 0, taken: 0, heal: 0, deaths: 0, heroDeaths: 0 };
  for (let seed = 1; seed <= seeds; ++seed) {
    const sim = new CombatSim(data, seed, rm.liveCombatConfig());
    const ids = party.map((p) => sim.addPartyUnit(p));
    for (const e of enemies) sim.addEnemy(e, floor);
    applyLevelsToSim(sim, meta);
    formUp(sim, ids);
    sim.startFight();
    const state = sim.runToEnd(30 * 240);
    const us = ids.map((id) => sim.getUnit(id)!), me = us[0], t = Math.max(1, sim.getTime());
    const spirits = sim.getUnits().filter((u) => u.summon && u.owner === me.id).reduce((s, u) => s + u.damageDone, 0);
    const total = us.reduce((s, u) => s + u.damageDone, 0) + sim.getUnits().filter((u) => u.summon && !u.enemy).reduce((s, u) => s + u.damageDone, 0);
    if (state === FightState.Won) { ++c.wins; c.seconds += t; c.hpLeft += us.reduce((s, u) => s + (u.alive ? u.hp / sim.maxHp(u) : 0), 0) / us.length; }
    c.share += total > 0 ? (me.damageDone + spirits) / total : 0;
    c.dps += (me.damageDone + spirits) / t;
    c.taken += me.damageTaken / t;
    c.heal += me.healDone / t;
    c.deaths += us.filter((u) => !u.alive).length;
    c.heroDeaths += me.alive ? 0 : 1;
  }
  return c;
}

/** A plain formation, as a player would place it: Fighters and Rogues two hexes toward the enemies, the others behind them at the rally point. */
function formUp(sim: CombatSim, ids: number[]): void {
  const foes = sim.getUnits().filter((u) => u.enemy);
  const rally = sim.partyRallyPoint();
  const cx = foes.reduce((t, u) => t + u.x, 0) / Math.max(1, foes.length), cy = foes.reduce((t, u) => t + u.y, 0) / Math.max(1, foes.length);
  const d = Math.hypot(cx - rally.x, cy - rally.y) || 1, fx = (cx - rally.x) / d, fy = (cy - rally.y) / d;
  const front = ids.filter((id) => ['BasicFighter', 'BasicRogue'].includes(sim.getUnit(id)!.kit)), back = ids.filter((id) => !front.includes(id));
  const line = (list: number[], ahead: number): void => list.forEach((id, i) => {
    const u = sim.mutableUnit(id)!, side = (i - (list.length - 1) / 2) * kHexSpacing;
    u.x = rally.x + fx * ahead - fy * side;
    u.y = rally.y + fy * ahead + fx * side;
  });
  line(front, 2 * kHexSpacing);
  line(back, 0);
}

const pct = (v: number): string => `${(v * 100).toFixed(0)}%`.padStart(5);
const f1 = (v: number): string => v.toFixed(1).padStart(6);
console.log(`class trial: ${seeds} seeds per cell, heroes at level ${level}, enemy mult ${mult}, no gear or Essences`);
for (const [cls, hero, rest] of kHeroes) {
  if (only && only !== cls) continue;
  const variants = ['', ...pathsOf(hero).map((a) => a.id)];
  console.log(`\n== ${cls} (${hero} with ${rest.join(', ')})`);
  console.log(`${'pack'.padEnd(9)} ${'floor'.padStart(5)} ${'class'.padEnd(13)} ${'wins'.padStart(5)} ${'time'.padStart(6)} ${'hp left'.padStart(7)} ${'share'.padStart(5)} ${'dps'.padStart(6)} ${'taken/s'.padStart(7)} ${'heal/s'.padStart(6)} ${'falls'.padStart(5)} ${'party falls'.padStart(11)}`);
  const sum = new Map<string, { wins: number; n: number; dps: number; hp: number; time: number }>();
  for (const [name, enemies] of kPacks) {
    let floor = 1;
    for (let f = 12; f >= 1; --f) { if (trial(hero, rest, '', enemies, f).wins / seeds >= 0.55) { floor = f; break; } }
    for (const [step, v] of [0, 1].flatMap((d) => variants.map((x) => [d, x] as [number, string]))) {   // that floor, then one floor harder
      const c = trial(hero, rest, v, enemies, floor + step), w = Math.max(1, c.wins);
      console.log(`${name.padEnd(9)} ${String(floor + step).padStart(5)} ${(v === '' ? '(unpromoted)' : v).padEnd(13)} ${pct(c.wins / seeds)} ${f1(c.seconds / w)} ${pct(c.hpLeft / w).padStart(7)} ${pct(c.share / seeds)} ${f1(c.dps / seeds)} ${f1(c.taken / seeds).padStart(7)} ${f1(c.heal / seeds)} ${pct(c.heroDeaths / seeds)} ${(c.deaths / seeds).toFixed(2).padStart(11)}`);
      const s = sum.get(v) ?? { wins: 0, n: 0, dps: 0, hp: 0, time: 0 };
      s.wins += c.wins / seeds; s.dps += c.dps / seeds; s.hp += c.hpLeft / w; s.time += c.seconds / w; ++s.n;
      sum.set(v, s);
    }
  }
  for (const [v, s] of sum) console.log(`  average ${(v === '' ? '(unpromoted)' : v).padEnd(13)} wins ${pct(s.wins / s.n)}  time ${f1(s.time / s.n)}  hp left ${pct(s.hp / s.n)}  dps ${f1(s.dps / s.n)}`);
}
