// Baseline numbers of the Gameplay Laboratory's encounters (behavior plan, step 0), to compare later steps against.
//   npm run lab-baseline            prints the table
//   npm run lab-baseline -- --out reports/plans/behavior-baseline.md   also writes it
import { writeFileSync } from 'node:fs';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { defaultLabConfig, kLabEncounters } from '../src/core/labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv);
if (!data) {
  console.error('lab-baseline: cannot load data/*.csv (run `npm run data` first)');
  process.exit(2);
}
const kSeeds = 20;
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const rows = ['| Encounter | Won | Seconds | Heroes standing | Damage dealt | Damage taken | Healing | Hero target changes | Enemy target changes | Heroes walking | Enemies walking |',
  '|---|---|---|---|---|---|---|---|---|---|---|'];
for (const e of kLabEncounters) {
  const runs: NonNullable<ReturnType<RunManager['getLabResult']>>[] = [];
  for (let seed = 1; seed <= kSeeds; ++seed) {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.startLab({ ...defaultLabConfig(), encounter: e.id, seed });
    if (rm.isPlacing()) rm.confirmPlacement();
    for (let i = 0; i < 20000 && !rm.getLabResult(); ++i) rm.tick(0.1);
    runs.push(rm.getLabResult()!);
  }
  const hero = (f: (h: NonNullable<(typeof runs)[number]['metrics']>['heroes'][number]) => number): number => mean(runs.map((r) => r.metrics!.heroes.reduce((a, h) => a + f(h), 0)));
  rows.push(`| ${e.name} | ${runs.filter((r) => r.won).length}/${kSeeds} | ${mean(runs.map((r) => r.seconds)).toFixed(1)} | ${mean(runs.map((r) => r.heroes.filter((h) => h.hp > 0).length)).toFixed(1)} of ${runs[0].heroes.length} | ${hero((h) => h.dealt).toFixed(0)} | ${hero((h) => h.taken).toFixed(0)} | ${hero((h) => h.healing).toFixed(0)} | ${hero((h) => h.switches).toFixed(1)} | ${mean(runs.map((r) => r.metrics!.enemySwitches)).toFixed(1)} | ${Math.round(100 * hero((h) => h.moving) / runs[0].heroes.length)}% | ${Math.round(100 * mean(runs.map((r) => r.metrics!.enemyMoving)))}% |`);
}
const table = rows.join('\n');
console.log(table);
const out = process.argv.indexOf('--out');
if (out >= 0) writeFileSync(process.argv[out + 1], `# Lab baseline: fights with no behaviors\n\nDefault lab setup (three heroes, level and floor as shipped), default starting hexes, seeds 1 to ${kSeeds} per encounter. Regenerate with \`npm run lab-baseline -- --out reports/plans/behavior-baseline.md\`.\n\n${table}\n`);
