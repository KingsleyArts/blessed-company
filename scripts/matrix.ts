// Balance pass (phase 5): how well parties of different makeup do in each dungeon at a fixed hero level. The soak bot plays whole
// expeditions (no gear, no Sanctum spending), so a party's results differ only by who is in it.
//   npm run matrix -- --dungeons GoblinCave:5:6,InfestedForest:8:12,ForgottenCrypt:10:18 --runs 6
// Options: --dungeons id:level:gear,... (hero level and gear level at the start of each run; default the first three at levels 5, 8, 10), --runs N per cell (default 6), --mult X (1.1),
//          --only 0,3,6 (party numbers from kAll, in order; 8 and 9 and 10 to 16 are the four-hero ones), --json <file>
import { readFileSync, writeFileSync } from 'node:fs';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { LiveSoakSession, makeLiveSoakParams } from '../src/core/liveSoak';
import { characterById, kCharacters } from '../src/core/characters';

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv);
if (!data) { console.error('matrix: cannot load data/*.csv (run `npm run data` first)'); process.exit(2); }

const cls = (c: string, n = 0): string => kCharacters.filter((x) => x.Class === c)[n].Id;
const F = cls('BasicFighter'), F2 = cls('BasicFighter', 1), H = cls('BasicHealer'), H2 = cls('BasicHealer', 1), C = cls('BasicCaster'), A = cls('BasicArcher'), R = cls('BasicRogue');
/** The parties tried: name, heroes. */
const kAll: [string, string[]][] = [
  ['Fighter Healer Caster', [F, H, C]], ['Fighter Healer Archer', [F, H, A]], ['Fighter Healer Rogue', [F, H, R]],
  ['Fighter Caster Archer (no healer)', [F, C, A]], ['Healer Caster Archer (no front)', [H, C, A]], ['Fighter Rogue Caster (no healer)', [F, R, C]],
  ['Two Fighters Healer', [F, F2, H]], ['Fighter Two Healers', [F, H, H2]], ['Fighter Healer Caster Archer', [F, H, C, A]], ['Fighter Healer Caster Rogue', [F, H, C, R]],
  // Four-hero parties (the real size once the fourth slot is open)
  ['4: Two Fighters Healer Caster', [F, F2, H, C]], ['4: Fighter Healer Archer Rogue', [F, H, A, R]], ['4: Fighter Two Healers Caster', [F, H, H2, C]],
  ['4: Fighter Caster Archer Rogue (no healer)', [F, C, A, R]], ['4: Two Fighters Caster Archer (no healer)', [F, F2, C, A]], ['4: Healer Caster Archer Rogue (no front)', [H, C, A, R]],
  ['4: Two Fighters Healer Archer', [F, F2, H, A]],
];
const only = arg('only');
const kParties = only ? kAll.filter((_, i) => only.split(',').includes(String(i))) : kAll;
const cells = (arg('dungeons') ?? 'GoblinCave:5:6,InfestedForest:8:12,ForgottenCrypt:10:18').split(',').map((x) => { const [d, l, g] = x.split(':'); return { dungeon: d, level: Number(l), gear: Number(g ?? '0') }; });
const labFile = arg('lab');
const rules = labFile ? JSON.parse(readFileSync(labFile, 'utf-8')) : undefined;   // the laboratory's setup: behaviors, switches, numbers
const runs = Number(arg('runs') ?? '6'), mult = Number(arg('mult') ?? '1.1');
const result: Record<string, unknown>[] = [];
console.log(`matrix: ${kParties.length} parties x ${cells.map((c) => `${c.dungeon} at level ${c.level} gear ${c.gear}`).join(', ')}, ${runs} runs each, no gear`);
const t0 = Date.now();
const head = ['party'.padEnd(36), ...cells.map((c) => `${c.dungeon.slice(0, 9)}@${c.level} won/floor/killer`.padEnd(34))].join(' ');
console.log(head);
for (const [name, heroes] of kParties) {
  const row: string[] = [name.padEnd(36)];
  for (const cell of cells) {
    const session = new LiveSoakSession(data, makeLiveSoakParams({ seed: 7, maxRuns: runs, enemyMult: mult, noBuy: false, temple: false, noSigils: true, campaign: [cell.dungeon], party: heroes, level: cell.level, gear: cell.gear, rogueBack: process.argv.includes('--rogue-back'), placement: process.argv.includes('--bot-placement') ? 'bot' : 'director', formations: !process.argv.includes('--no-formations'), rules }));
    const rs = session.runAll();
    const won = rs.filter((r) => r.results.victory).length, floor = rs.reduce((a, r) => a + r.results.floorReached, 0) / rs.length;
    const kills = new Map<string, number>();
    for (const r of rs) if (!r.results.victory && r.results.killerName) kills.set(r.results.killerName, (kills.get(r.results.killerName) ?? 0) + 1);
    const top = [...kills.entries()].sort((a, b) => b[1] - a[1])[0];
    row.push(`${won}/${runs} ${floor.toFixed(1)} ${top ? `${top[0]}x${top[1]}` : ''}`.padEnd(34));
    result.push({ party: name, heroes: heroes.map((h) => characterById(h)?.Name), dungeon: cell.dungeon, level: cell.level, gear: cell.gear, won, runs, floor, killers: Object.fromEntries(kills) });
  }
  console.log(row.join(' '));
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
const out = arg('json');
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
