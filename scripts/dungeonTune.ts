// Tunes each dungeon's enemy health and damage so that a company needs about --cave tries to beat the first and --target tries each later one. Every round plays
// fresh companies through all six dungeons in order with the soak bot (one process each), then raises the multiplier of a dungeon beaten too quickly
// and lowers one beaten too slowly. Nothing is written to data/: the multipliers found are printed.
//   npx tsx scripts/dungeonTune.ts [--cave 10] [--target 7] [--rounds 12] [--chains 8] [--runs 200] [--start <six multipliers>] [--seed 1]
// --rounds 1 only measures the starting multipliers (a confirmation on other seeds).
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { kDungeons } from '../src/core/dungeon';
import { heroLevel } from '../src/core/heroLevel';
import { LiveSoakSession, makeLiveSoakParams } from '../src/core/liveSoak';
import { ownedHeroes } from '../src/core/roster';
import { signatureChoicesOf } from '../src/core/signatureChoice';

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const runs = Number(arg('runs') ?? '200');

interface Clear { run: number; tries: number; level: number; signatures: number; /** Expeditions that got to the boss floor. */ boss: number }
type Chain = Record<string, Clear>;

/** One company: all six in order until each is won once, or the run limit. It holds the first, second or third signature of each hero (by chain). */
function play(chain: number, seed: number, mults: number[]): Chain {
  kDungeons.forEach((d, i) => Object.assign(d, { healthMult: mults[i], damageMult: mults[i] }));
  const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
  const s = new LiveSoakSession(data, makeLiveSoakParams({ seed: seed + chain * 1000, maxRuns: runs, temple: true, placement: 'director', campaign: kDungeons.map((d) => d.id) }));
  const out: Chain = {}, tries = new Map<string, number>(), boss = new Map<string, number>();
  const all = {};
  try {
    s.runAll((r) => {
      const m = s.rm.getMeta();
      tries.set(r.dungeon, (tries.get(r.dungeon) ?? 0) + 1);
      if (r.results.floorReached >= kDungeons.find((d) => d.id === r.dungeon)!.floors) boss.set(r.dungeon, (boss.get(r.dungeon) ?? 0) + 1);
      if (r.results.victory && !out[r.dungeon]) {
        out[r.dungeon] = { run: r.run, boss: boss.get(r.dungeon) ?? 1, tries: tries.get(r.dungeon)!, level: r.levels.reduce((a, b) => a + b, 0) / r.levels.length, signatures: r.party.filter((h) => m.heroSignature.has(h) && heroLevel(m, h) >= 14).length };
        if (Object.keys(out).length === kDungeons.length) throw all;
      }
      for (const h of ownedHeroes(m)) {
        const c = signatureChoicesOf(m, h)[chain % 3];
        if (c && m.heroSignature.get(h) !== c.id) s.rm.templeBuy(`Signature:${h}:${c.id}`);
      }
    });
  } catch (e) { if (e !== all) throw e; }
  for (const d of kDungeons) if (!out[d.id] && tries.has(d.id)) out[d.id] = { run: -1, boss: boss.get(d.id) ?? 0, tries: tries.get(d.id)!, level: 0, signatures: 0 };
  return out;
}

const worker = arg('chain');
if (worker !== undefined) {
  console.log(JSON.stringify(play(Number(worker), Number(arg('seed') ?? '1'), arg('start')!.split(',').map(Number))));
} else {
  const target = Number(arg('target') ?? '7'), cave = Number(arg('cave') ?? '10'), rounds = Number(arg('rounds') ?? '12'), chains = Number(arg('chains') ?? '8'), seed = arg('seed') ?? '1';
  let mults = arg('start')?.split(',').map(Number) ?? kDungeons.map((d) => d.healthMult);
  const file = fileURLToPath(import.meta.url);
  const child = (chain: number): Promise<Chain> => new Promise((resolve, reject) => {
    execFile(process.execPath, ['--import', 'tsx', file, '--chain', String(chain), '--seed', seed, '--runs', String(runs), '--start', mults.join(',')], { maxBuffer: 1 << 24 },
      (err, stdout) => (err ? reject(err) : resolve(JSON.parse(stdout.trim().split('\n').pop()!) as Chain)));
  });
  for (let round = 1; round <= rounds; ++round) {
    const results: Chain[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(chains, Math.max(1, availableParallelism() - 2)) }, async () => {
      while (next < chains) { const c = next++; results[c] = await child(c); }
    }));
    console.log(`round ${round}: multipliers ${mults.join(', ')}`);
    const typical: number[] = [];
    for (const d of kDungeons) {
      const got = results.flatMap((r) => (r[d.id] ? [r[d.id]] : [])), won = got.filter((g) => g.run > 0);
      // Geometric mean: one company that takes very long does not decide the value. A company that never won counts with the tries it had.
      const t = got.length ? Math.exp(got.reduce((a, g) => a + Math.log(g.tries), 0) / got.length) : NaN;
      typical.push(t);
      const avg = (f: (g: Clear) => number): number => won.reduce((a, g) => a + f(g), 0) / Math.max(1, won.length);
      console.log(`  ${d.id.padEnd(15)} beaten by ${won.length}/${chains} | tries typical ${t.toFixed(1)}, average ${(got.reduce((a, g) => a + g.tries, 0) / Math.max(1, got.length)).toFixed(1)}, most ${Math.max(0, ...got.map((g) => g.tries))} | at run ${avg((g) => g.run).toFixed(0)}, party level ${avg((g) => g.level).toFixed(1)}, signatures in party ${avg((g) => g.signatures).toFixed(1)} | boss beaten ${won.length}/${got.reduce((a, g) => a + g.boss, 0)} times it was reached`);
    }
    if (round === rounds) break;
    const step = round <= 6 ? 0.25 : round <= 11 ? 0.1 : 0.05;   // settle as the rounds go on
    mults = mults.map((m, i) => {
      const t = typical[i], want = i === 0 ? cave : target;
      if (!Number.isFinite(t)) return m;   // no company got there: an earlier dungeon has to ease first
      return Math.round(m * (1 + Math.max(-step, Math.min(step, step * Math.log(want / t)))) * 100) / 100;
    });
  }
}
