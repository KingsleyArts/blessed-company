// npm run rerecord: replays every control-record test with its assertion off, writes src/core/controlRecords.json and prints
// name / old / new / changed|unchanged for each record. See expectRecord in src/core/combatTestKit.ts.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const jsonPath = join(root, 'src', 'core', 'controlRecords.json');
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
const files = walk(join(root, 'src')).filter((f) => f.endsWith('.test.ts') && readFileSync(f, 'utf8').includes('expectRecord(')).map((f) => f.slice(root.length + 1).replace(/\\/g, '/'));

const outDir = mkdtempSync(join(tmpdir(), 'rerecord-'));
const run = spawnSync('npx', ['vitest', 'run', '--reporter=dot', ...files], { stdio: 'inherit', shell: true, env: { ...process.env, RERECORD_DIR: outDir } });

const old: Record<string, string | number> = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
const fresh: Record<string, string | number> = {};
for (const f of readdirSync(outDir)) fresh[decodeURIComponent(f.replace(/\.json$/, ''))] = JSON.parse(readFileSync(join(outDir, f), 'utf8'));
rmSync(outDir, { recursive: true, force: true });

const merged: Record<string, string | number> = { ...old, ...fresh };
const names = Object.keys(merged).sort();
let changed = 0;
console.log('\ncontrol records');
for (const n of names) {
  const had = n in old, got = n in fresh;
  const state = !got ? 'not recomputed' : !had ? 'NEW' : old[n] === fresh[n] ? 'unchanged' : 'CHANGED';
  if (state === 'CHANGED' || state === 'NEW') ++changed;
  console.log(`${n}\n    old: ${had ? old[n] : '-'}\n    new: ${got ? fresh[n] : '-'}\n    ${state}`);
}
const sorted = Object.fromEntries(names.map((n) => [n, merged[n]]));
writeFileSync(jsonPath, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`\n${changed} of ${names.length} records changed${run.status ? ' (vitest reported failures: see above; records its tests never reached are kept as they were)' : ''}.`);
process.exit(0);
