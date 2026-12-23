// Soak with signatures on: the live soak bot plays whole runs with level-14 parties holding each of the thirty signatures (and, as a control, none),
// then one long natural campaign shows when a fresh company first reaches the signature rank. Reports crashes, stuck runs, long fights, bad
// numbers and how often each signature is cast.
//   npx tsx scripts/signatureSoak.ts [--seeds 10] [--gear 0] [--mult 1.1] [--campaign 200] [--chains 3]
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { FightState, type CombatSim } from '../src/core/combatSim';
import { characterClass, kCharacterIds } from '../src/core/characters';
import { heroLevel, xpForLevel } from '../src/core/heroLevel';
import { pathsOf } from '../src/core/promotion';
import { kSignatures } from '../src/core/signature';
import { signatureChoicesOf, chosenSignature } from '../src/core/signatureChoice';
import { signatureBehaviors } from '../src/core/behaviorPool';
import { ownedHeroes } from '../src/core/roster';
import { LiveSoakSession, makeLiveSoakParams } from '../src/core/liveSoak';

function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const seeds = Math.max(1, Number(arg('seeds') ?? '10')), gear = Number(arg('gear') ?? '0'), mult = Number(arg('mult') ?? '1.1');
const campaignRuns = Number(arg('campaign') ?? '200'), chains = Number(arg('chains') ?? '3');
const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster', 'BasicArcher', 'BasicRogue'];
const heroes = kClasses.map((c) => kCharacterIds.find((id) => characterClass(id) === c)!);
const sigByAbility = new Map([...kSignatures.values()].map((s) => [s.abilityId, s.id]));

interface Tally { fights: number; casts: number; fightsWithCast: number }
const perSignature = new Map<string, Tally>();
const problems: string[] = [];
let fights = 0, longest = 0, longFights = 0, unfinished = 0;

/** Watches every fight the session plays: casts per signature, fight length, health that is not a number. */
function watch(s: LiveSoakSession, where: string): () => void {
  const rm = s.rm, tick = rm.tick.bind(rm);
  const seen = new WeakSet<CombatSim>();
  let sim: CombatSim | undefined, casts = new Map<string, number>(), holders: string[] = [], done = true, t = 0;
  const close = (): void => {
    if (done || !sim) return;
    done = true; ++fights;
    longest = Math.max(longest, t); if (t > 90) ++longFights;
    if (sim.getState() === FightState.Running) ++unfinished;
    if (sim.getUnits().some((u) => !Number.isFinite(u.hp) || !Number.isFinite(u.x) || !Number.isFinite(u.y))) problems.push(`${where}: a unit has a health or position that is not a number`);
    for (const id of holders) {
      const x = perSignature.get(id) ?? { fights: 0, casts: 0, fightsWithCast: 0 }, n = casts.get(id) ?? 0;
      ++x.fights; x.casts += n; if (n > 0) ++x.fightsWithCast;
      perSignature.set(id, x);
    }
  };
  // One sim can hold several fights in turn, so a fight is each stretch of ticks in which the sim is running.
  const look = (): void => {
    const now = rm.getSim() ?? undefined;
    if (!now) return close();
    if (!seen.has(now)) {
      seen.add(now);
      now.getBus().subscribe('AbilityCast', (e) => { const id = sigByAbility.get(e.abilityId); if (id) casts.set(id, (casts.get(id) ?? 0) + 1); });
    }
    if (now !== sim) close();
    if (now.getState() !== FightState.Running) return close();
    if (done) {
      sim = now; done = false; t = 0; casts = new Map();
      holders = [...rm.getFlow().getRun().party].flatMap((h) => chosenSignature(rm.getMeta(), h)?.id ?? []);
    }
  };
  rm.tick = (dt: number): void => { look(); tick(dt); if (!done) t += dt; look(); };
  return close;
}

/** Gives each party hero with a signature choice its n-th one (and switches on that signature's behavior, when it has one). */
function pickSignatures(s: LiveSoakSession, ids: readonly string[], n: number): void {
  const rm = s.rm;
  for (const h of ids) {
    const options = signatureChoicesOf(rm.getMeta(), h);
    const pick = options[n % Math.max(1, options.length)];
    if (!pick || rm.getMeta().heroSignature.get(h) === pick.id) continue;
    if (!rm.templeBuy(`Signature:${h}:${pick.id}`)) { problems.push(`${h}: could not choose ${pick.id}`); continue; }
    for (const b of signatureBehaviors(pick.id)) {
      rm.setHeroTactic(h, b);
      if (!rm.heroActive(h).includes(b)) problems.push(`${h}: behavior ${b} did not switch on`);
    }
  }
}

const t0 = Date.now();
console.log(`signature soak: ${seeds} runs per setup, level 14, gear ${gear}, enemy mult ${mult}, director placement`);
console.log('signature pick | runs | wins | avg floor | stuck');
for (const n of [-1, 0, 1, 2]) {   // -1: no signature (the control)
  let runs = 0, wins = 0, floorSum = 0, stuck = 0;
  for (let path = 0; path < 2; ++path) for (let out = 0; out < heroes.length; ++out) {
    const party = heroes.filter((_, i) => i !== out);
    for (let seed = 1; seed <= seeds; ++seed) {
      const where = `pick ${n} path ${path + 1} without ${kClasses[out]} seed ${seed}`;
      try {
        const s = new LiveSoakSession(data, makeLiveSoakParams({ seed, maxRuns: 1, enemyMult: mult, noSigils: true, party, placement: 'director' }));
        const m = s.rm.getMeta();
        m.tutorialDone = m.training2Done = true; m.slot4 = true;
        for (const c of kClasses) for (const k of ['Weapon', 'Armor']) m.gearLevels.set(`${c}.${k}`, gear);
        for (const id of party) {
          if (!m.recruits.includes(id)) m.recruits.push(id);
          m.heroXp.set(id, xpForLevel(14));
          m.heroPath.set(id, pathsOf(id).filter((a) => !a.provisional)[path].id);
        }
        if (n >= 0) pickSignatures(s, party, n);
        const close = watch(s, where);
        const [r] = s.runAll();
        close();
        ++runs; if (r.results.victory) ++wins; floorSum += r.results.floorReached; if (r.stuck) { ++stuck; problems.push(`${where}: run stuck`); }
      } catch (e) { problems.push(`${where}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' / ')}`); }
    }
  }
  console.log(`${n < 0 ? 'none' : `#${n + 1}`} | ${runs} | ${wins} | ${(floorSum / runs).toFixed(2)} | ${stuck}`);
}

console.log('\nsignature | fights carried | fights with a cast | casts per fight');
for (const s of kSignatures.values()) {
  const x = perSignature.get(s.id);
  console.log(x ? `${s.advancedClass} ${s.name} | ${x.fights} | ${Math.round(100 * x.fightsWithCast / x.fights)}% | ${(x.casts / x.fights).toFixed(2)}` : `${s.advancedClass} ${s.name} | never carried`);
}
console.log(`\nfights ${fights} | longest ${longest.toFixed(1)} s | over 90 s ${longFights} | left unfinished ${unfinished}`);

console.log(`\nnatural campaign: ${chains} fresh companies, ${campaignRuns} runs each, Sanctum spending on, signature chosen as soon as one opens`);
for (let c = 0; c < chains; ++c) {
  const where = `campaign ${c + 1}`;
  try {
    const s = new LiveSoakSession(data, makeLiveSoakParams({ seed: 1 + c * 1000, maxRuns: campaignRuns, enemyMult: mult, temple: true, placement: 'director' }));
    const m = s.rm.getMeta();
    let at10 = 0, at14 = 0, firstWin = 0, stuck = 0, wins = 0;
    const close = watch(s, where);
    s.runAll((r) => {
      const top = Math.max(...m.recruits.map((id) => heroLevel(m, id)));
      if (!at10 && top >= 10) at10 = r.run;
      if (!at14 && top >= 14) at14 = r.run;
      if (r.results.victory) { ++wins; if (!firstWin) firstWin = r.run; }
      if (r.stuck) ++stuck;
      pickSignatures(s, ownedHeroes(m), c);
    });
    close();
    console.log(`company ${c + 1}: first win run ${firstWin || '-'} (wins ${wins}) | level 10 run ${at10 || '-'} | level 14 run ${at14 || '-'} | top level at end ${Math.max(...m.recruits.map((id) => heroLevel(m, id)))} | promoted ${m.heroPath.size} | with a signature ${m.heroSignature.size} | stuck ${stuck}`);
  } catch (e) { problems.push(`${where}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' / ')}`); }
}

console.log(`\nproblems: ${problems.length}`);
for (const p of [...new Set(problems)].slice(0, 30)) console.log(`  ${p}`);
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
