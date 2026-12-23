// Balance pass (phase 5): the pace of the early game. A fresh company plays the dungeons in order with the soak bot; each run goes to the
// first dungeon it has not yet won. Prints, for several chains of runs, where heroes reach level 10 and when the first advanced class appears.
//   npm run campaign -- --chains 6 --runs 24 --dungeons GoblinCave,InfestedForest,ForgottenCrypt
// Options: --chains N (default 6, seeds 1000 apart), --runs N per chain (default 24), --dungeons a,b,c (default the first three),
//          --lab file.json (the laboratory's setup, the localStorage value of 'blessed-company.lab'), --mult X (enemy multiplier, default 1.1), --promote 0|1|2 (default 1), --verbose (every run), --json <file>,
//          --signatures 1|2|3 (choose each hero's first, second or third signature as soon as it may; default none, as the bot never did)
import { readFileSync, writeFileSync } from 'node:fs';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { LiveSoakSession, makeLiveSoakParams, type LiveSoakRecord } from '../src/core/liveSoak';
import { kDungeons } from '../src/core/dungeon';
import { heroLevel } from '../src/core/heroLevel';
import { signatureChoicesOf } from '../src/core/signatureChoice';
import { ownedHeroes } from '../src/core/roster';

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const flag = (name: string): boolean => process.argv.includes(`--${name}`);
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv);
if (!data) { console.error('campaign: cannot load data/*.csv (run `npm run data` first)'); process.exit(2); }

const labFile = arg('lab');
const rules = labFile ? JSON.parse(readFileSync(labFile, 'utf-8')) : undefined;   // the laboratory's saved setup (localStorage 'blessed-company.lab'): behaviors, switches, numbers
const chains = Number(arg('chains') ?? '6'), runs = Number(arg('runs') ?? '24');
const dungeons = (arg('dungeons') ?? kDungeons.slice(0, 3).map((d) => d.id).join(',')).split(',');
const promote = (Math.max(0, Math.min(2, Number(arg('promote') ?? '1'))) | 0) as 0 | 1 | 2;
const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const f = (n: number, d = 1): string => (Number.isFinite(n) ? n.toFixed(d) : '-');

interface Chain { records: LiveSoakRecord[]; firstL10: number; firstPromoted: number; clearedAt: Record<string, number> }
const all: Chain[] = [];
const t0 = Date.now();
for (let c = 0; c < chains; ++c) {
  const session = new LiveSoakSession(data, makeLiveSoakParams({ seed: 1 + c * 1000, maxRuns: runs, enemyMult: Number(arg('mult') ?? '1.1'), temple: true, promotePath: promote, campaign: dungeons, placement: process.argv.includes('--bot-placement') ? 'bot' : 'director', formations: !process.argv.includes('--no-formations'), shop: process.argv.includes('--shop'), rules }));
  const pick = Number(arg('signatures') ?? '0');
  const records = session.runAll(() => {
    if (pick <= 0) return;
    const m = session.rm.getMeta();
    for (const h of ownedHeroes(m)) {
      const s = signatureChoicesOf(m, h)[pick - 1];
      if (s && m.heroSignature.get(h) !== s.id) session.rm.templeBuy(`Signature:${h}:${s.id}`);
    }
  });
  const chain: Chain = { records, firstL10: -1, firstPromoted: -1, clearedAt: {} };
  { const m = session.rm.getMeta(), company = [...m.heroXp.keys()]; console.log(`chain ${c + 1} ends with top level ${Math.max(...company.map((h) => heroLevel(m, h)))}, ${m.heroPath.size} promoted, ${m.heroSignature.size} with a signature`); }
  for (const r of records) {
    if (chain.firstL10 < 0 && r.levels.some((l) => l >= 10)) chain.firstL10 = r.run;
    if (chain.firstPromoted < 0 && r.promoted > 0) chain.firstPromoted = r.run;
    if (r.results.victory && chain.clearedAt[r.dungeon] === undefined) chain.clearedAt[r.dungeon] = r.run;
  }
  all.push(chain);
  if (flag('verbose')) for (const r of records) console.log(`chain ${c + 1} run ${r.run} ${r.dungeon} floor ${r.results.floorReached}${r.results.victory ? ' WON' : ''} xp ${r.results.xp.gained} levels ${r.levels.join('/')} promoted ${r.promoted} faith ${r.faithAfterRun}`);
}
console.log(`campaign: ${chains} chains x ${runs} runs, dungeons ${dungeons.join(' > ')}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const d of dungeons) {
  const rs = all.flatMap((c) => c.records.filter((r) => r.dungeon === d));
  const won = all.map((c) => c.clearedAt[d]).filter((x): x is number => x !== undefined);
  const attempts = all.map((c) => { const first = c.clearedAt[d]; return c.records.filter((r) => r.dungeon === d && (first === undefined || r.run <= first)).length; });
  console.log(`${d}: ${rs.length} runs, average floor ${f(mean(rs.map((r) => r.results.floorReached)))}, won ${rs.filter((r) => r.results.victory).length}; cleared in ${won.length}/${chains} chains at run ${f(mean(won))} (attempts to first clear ${f(mean(attempts))}); average party level after its runs ${f(mean(rs.map((r) => mean(r.levels))))}`);
}
const l10 = all.map((c) => c.firstL10).filter((x) => x > 0), pro = all.map((c) => c.firstPromoted).filter((x) => x > 0);
console.log(`first hero at level 10: run ${f(mean(l10))} (${l10.length}/${chains} chains); first advanced class: run ${f(mean(pro))} (${pro.length}/${chains} chains)`);
for (const [i, c] of all.entries()) console.log(`chain ${i + 1}: level 10 at run ${c.firstL10 > 0 ? c.firstL10 : '-'} (dungeon ${c.records[c.firstL10 - 1]?.dungeon ?? '-'}), advanced class at run ${c.firstPromoted > 0 ? c.firstPromoted : '-'} (dungeon ${c.records[c.firstPromoted - 1]?.dungeon ?? '-'}), cleared ${dungeons.map((d) => `${d.slice(0, 6)}@${c.clearedAt[d] ?? '-'}`).join(' ')}`);
const out = arg('json');
if (out) writeFileSync(out, JSON.stringify(all.map((c) => c.records.map((r) => ({ run: r.run, dungeon: r.dungeon, floor: r.results.floorReached, victory: r.results.victory, xp: r.results.xp.gained, levels: r.levels, promoted: r.promoted, faith: r.faithAfterRun, gear: r.econ.gearAvg }))), null, 1));
