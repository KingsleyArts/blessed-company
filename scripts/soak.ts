// Headless soak bot on a fresh in-memory save. By default the live game (src/core/liveSoak.ts); --legacy runs the tol.AutoRun
// instant loop of the Unreal build (src/core/autoRun.ts).
//   npm run soak -- --runs 40            (the live game: RunManager, roster, Essences, placement, shop, buffs; mult 1.1)
//   npm run soak -- --legacy --runs 40 --mult 1.3   (the old Unreal-port bot)
// Options: --runs N (default 40), --mult X (enemy Health/Damage multiplier, default 1.1 live, 1.3 legacy), --seed N (first seed, default 1),
//          --nobuy (live: no buffs, shop or Sanctum; legacy: no sidebar buys), --temple (live: Sanctum buys; legacy: BotVisitTemple),
//          --cast-times 0|1 (default 1, the shipped Unreal default), --fullheal (debug: full party after every win),
//          --nosave (live: spend gold instead of saving for shop sigils), --socket-fee N, --move-fee N (live, trial only: Faith the bot pays),
//          --promote 0|1|2 (live, with --temple: never promote, or each hero's first or second advanced class; default 1),
//          --provisional (live: provisional advanced classes are offered too, so --promote 2 makes Archers Trappers),
//          --quiet (summary only), --json <file> (write every run record).
import { writeFileSync } from 'node:fs';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { AutoRunSession, makeAutoRunParams, type AutoRunRecord } from '../src/core/autoRun';
import { loadCombatData } from '../src/core/combatData';
import { runOutcomeName } from '../src/core/runFlow';
import { LiveSoakSession, makeLiveSoakParams, type LiveSoakRecord } from '../src/core/liveSoak';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv);
if (!data) {
  console.error('soak: cannot load data/*.csv (run `npm run data` first)');
  process.exit(2);
}
const combatData = data;
const legacy = flag('legacy');
if (!legacy) runLive();
else runLegacy();

/** The default (director Dec 14): the game's own RunManager, options and placement pause, with a simple player bot (src/core/liveSoak.ts). */
function runLive(): void {
  const params = makeLiveSoakParams({
    seed: Math.max(1, Number(arg('seed') ?? '1')),   // 0 would make RunManager pick a random seed
    maxRuns: Math.max(1, Number(arg('runs') ?? '40')),
    enemyMult: Number(arg('mult') ?? '1.1'),
    castTimes: (arg('cast-times') ?? '1') !== '0',
    noBuy: flag('nobuy'),
    temple: flag('temple'),
    noSigils: flag('nosigils'),
    saveForSigils: !flag('nosave'),
    promotePath: (Math.max(0, Math.min(2, Number(arg('promote') ?? '1'))) | 0) as 0 | 1 | 2,
    provisional: flag('provisional'),
    socketFee: Number(arg('socket-fee') ?? '0'),
    sigilMoveFee: Number(arg('move-fee') ?? '0'),
  });
  const quiet = flag('quiet');
  const mode = [`mult ${params.enemyMult}`, `cast times ${params.castTimes ? 'on' : 'off'}`, params.noBuy ? 'nobuy' : 'buffs and shop',
    params.temple ? 'sanctum' : 'no sanctum', params.noSigils ? 'no sigils' : 'sigils', params.saveForSigils ? 'saves for shop sigils' : 'no saving',
    ...(params.socketFee > 0 || params.sigilMoveFee > 0 ? [`trial fees: socket ${params.socketFee}, move ${params.sigilMoveFee}`] : [])].join(', ');
  console.log(`soak (live game): ${params.maxRuns} runs from seed ${params.seed} (${mode}), fresh company after Training`);
  const t0 = Date.now();
  const session = new LiveSoakSession(combatData, params);
  const records = session.runAll((r: LiveSoakRecord) => {
    if (quiet) return;
    const res = r.results;
    console.log(`run ${String(r.run).padStart(3)} seed ${r.seed}: ${res.outcome}${r.stuck ? ' (STUCK)' : ''} on floor ${res.floorReached}, ` +
      `${res.roomsCleared} rooms, ${r.essencesTaken} essences, ${r.buffsUsed} buffs, ${r.shopsVisited} shops (${r.shopBuys} buys, ${r.shopSigils} sigils), ${r.recoveries} recoveries, party ${r.party.join(' ')}, ` +
      `faith ${r.faithAfterRun}, owned ${r.owned}${res.killerName ? `, killed by ${res.killerName}` : ''}`);
  });
  const n = records.length;
  const floors = new Map<number, number>();
  for (const r of records) floors.set(r.results.floorReached, (floors.get(r.results.floorReached) ?? 0) + 1);
  const killers = new Map<string, number>();
  for (const r of records) if (r.results.killerName) killers.set(r.results.killerName, (killers.get(r.results.killerName) ?? 0) + 1);
  const firstReach = (floor: number): string => { const r = records.find((x) => x.results.floorReached >= floor); return r ? `run ${r.run}` : 'never'; };
  const avg = (f: (r: LiveSoakRecord) => number): string => (records.reduce((s, r) => s + f(r), 0) / n).toFixed(1);
  console.log('');
  console.log(`floor reached: ${[...floors.keys()].sort((a, b) => a - b).map((k) => `F${k} x${floors.get(k)}`).join(' ')}`);
  console.log(`victories ${records.filter((r) => r.results.victory).length} | stuck ${records.filter((r) => r.stuck).length} | ` +
    `avg rooms ${avg((r) => r.results.roomsCleared)} | avg essences ${avg((r) => r.essencesTaken)} | avg buffs ${avg((r) => r.buffsUsed)}`);
  console.log(`avg shops ${avg((r) => r.shopsVisited)} (buys ${avg((r) => r.shopBuys)}) | avg recoveries ${avg((r) => r.recoveries)} ` +
    '(the door bot does not seek Shop or Recovery rooms, so these are lower than a player\'s)');
  console.log(`killed by: ${[...killers].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).join(' ')}`);
  console.log(`first run to reach floor 3: ${firstReach(3)} | floor 4 (fourth slot): ${firstReach(4)} | floor 5: ${firstReach(5)} | floor 10: ${firstReach(10)}`);
  const firstSigil = records.find((r) => r.sigilsFound > 0), firstSocket = records.find((r) => r.socketsOpen > 0);
  const sm = session.rm.getMeta();
  console.log(`sigils: found ${records.reduce((x, r) => x + r.sigilsFound, 0)} (${records.reduce((x, r) => x + r.shopSigils, 0)} bought; first on run ${firstSigil ? firstSigil.run : '-'}), owned ${sm.sigils.size} ` +
    `[${[...sm.sigils].map(([k, v]) => `${k} ${v} rooms`).join(', ')}] | sockets open ${sm.sockets.size} (first after run ${firstSocket ? firstSocket.run : '-'})`);
  printEconomy(records);
  console.log(`company at the end: ${session.rm.getRecruitView().owned} heroes, faith ${session.rm.getMeta().gold}, best floor ${session.rm.getMeta().bestFloor} | ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const jsonPath = arg('json');
  if (jsonPath) {
    writeFileSync(jsonPath, JSON.stringify({ params, records: records.map((r) => ({ ...r, results: { ...r.results, seed: String(r.results.seed) } })) }, null, 2));
  }
}

/** The old Unreal-port bot (--legacy): the shipped six classes, stat Essences, no placement, shop or buffs. Kept for A/B and the old pins. */
function runLegacy(): void {
  const params = makeAutoRunParams({
    seed: Number(arg('seed') ?? '1'),
    maxRuns: Math.max(1, Number(arg('runs') ?? '40')),
    enemyMult: Number(arg('mult') ?? '1.3'),
    castTimes: (arg('cast-times') ?? '1') !== '0',
    noBuy: flag('nobuy'),
    temple: flag('temple'),
    fullHeal: flag('fullheal'),
  });
  const quiet = flag('quiet');
  const mode = [
    `mult ${params.enemyMult}`, `cast times ${params.castTimes ? 'on' : 'off'}`, params.noBuy ? 'nobuy' : 'sidebar buys',
    params.temple ? 'temple' : 'no temple', ...(params.fullHeal ? ['fullheal'] : []),
  ].join(', ');
  console.log(`soak: ${params.maxRuns} runs from seed ${params.seed} (${mode}), fresh save`);
  
  const t0 = Date.now();
  const session = new AutoRunSession(combatData, params);
  const records = session.runAll((r: AutoRunRecord) => {
    if (quiet) return;
    const res = r.results;
    let line = `run ${String(r.run).padStart(3)} seed ${r.seed}: ${runOutcomeName(res.outcome)} on floor ${res.floorReached}, ` +
      `${r.fights} fights, gold ${res.essenceEarned}, faith +${res.goldEarned} = ${r.faithAfterRun}` +
      `${res.killerName ? `, killed by ${res.killerName}` : ''}`;
    if (r.temple) line += ` | temple: bought ${r.temple.bought}, faith left ${r.temple.faithLeft}, gear ${r.temple.gear}`;
    console.log(line);
  });
  
  const n = records.length;
  const floors = new Map<number, number>();
  for (const r of records) floors.set(r.results.floorReached, (floors.get(r.results.floorReached) ?? 0) + 1);
  const pct = (k: number): string => `${Math.round((100 * k) / n)}%`;
  const f1 = floors.get(1) ?? 0;
  const f2 = floors.get(2) ?? 0;
  const f3up = n - f1 - f2;
  const firstReach = (floor: number): string => {
    const r = records.find((x) => x.results.floorReached >= floor);
    return r ? `run ${r.run}` : 'never';
  };
  const best = Math.max(0, ...records.map((r) => r.results.floorReached));
  const victories = records.filter((r) => runOutcomeName(r.results.outcome) === 'Victory').length;
  console.log('');
  console.log(`floor reached: ${[...floors.keys()].sort((a, b) => a - b).map((k) => `F${k} x${floors.get(k)}`).join(' ')}`);
  console.log(`floor 1 ${f1} (${pct(f1)}) | floor 2 ${f2} (${pct(f2)}) | floor 3+ ${f3up} (${pct(f3up)}) | best ${best} | victories ${victories}`);
  console.log(`first run to reach floor 3: ${firstReach(3)} | floor 5: ${firstReach(5)} | floor 10: ${firstReach(10)}`);
  console.log(`meta at the end: faith ${session.meta.gold}, best floor ${session.meta.bestFloor} | ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  
  const jsonPath = arg('json');
  if (jsonPath) {
    const out = records.map((r) => ({
      run: r.run, seed: r.seed, outcome: runOutcomeName(r.results.outcome), floor: r.results.floorReached, fights: r.fights,
      gold: r.results.essenceEarned, faith: r.results.goldEarned, faithAfterRun: r.faithAfterRun,
      killer: r.results.killerName, temple: r.temple,
    }));
    writeFileSync(jsonPath, JSON.stringify({ params, records: out }, null, 2));
  }
}

/** The economy review (Dec 15): income by floor, shop and Temple spending, from the live soak's per-run tallies. */
function printEconomy(records: LiveSoakRecord[]): void {
  const n = records.length;
  const perFloor = (pick: (r: LiveSoakRecord) => number[]): string => {
    const out: string[] = [];
    for (let f = 0; f < 10; ++f) {
      const on = records.filter((r) => pick(r).length > f);
      if (on.length > 0) out.push(`F${f + 1} ${(on.reduce((a, r) => a + pick(r)[f], 0) / on.length).toFixed(0)}`);
    }
    return out.join(' ');
  };
  const sumBy = (pick: (r: LiveSoakRecord) => Record<string, number>): string => {
    const t = new Map<string, number>();
    for (const r of records) for (const [k, v] of Object.entries(pick(r))) t.set(k, (t.get(k) ?? 0) + v);
    return [...t].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / n).toFixed(0)}`).join(', ') || '-';
  };
  const avg = (f: (r: LiveSoakRecord) => number): string => (records.reduce((a, r) => a + f(r), 0) / n).toFixed(1);
  console.log(`economy: gold earned by floor (runs on it) ${perFloor((r) => r.econ.goldByFloor)}`);
  console.log(`economy: gems earned by floor ${perFloor((r) => r.econ.gemsByFloor)} | gems lost at run end avg ${avg((r) => r.econ.gemsLeft)}`);
  console.log(`economy: shop gold per run ${sumBy((r) => r.econ.shopGold)} | shop gems per run ${sumBy((r) => r.econ.shopGems)}`);
  console.log(`economy: Faith spent per run ${sumBy((r) => r.econ.templeSpend)} | permits per run ${avg((r) => r.econ.permitsEarned)} | ` +
    `class gear avg at runs 10/20/40/60 ${[10, 20, 40, 60].map((k) => records[k - 1]?.econ.gearAvg.toFixed(1) ?? '-').join('/')}`);
}
