// Signature trial (guild rank plan, Phase 5): the same fights with the Ranger (level 14, A rank) on no signature and on each of its three, so the picks
// can be compared. Fights use the game's own fight configuration (RunManager.liveCombatConfig); the other heroes are level 10, no gear or Essences.
//   npx tsx scripts/signatureTrial.ts [--seeds 40] [--floors 4,6] [--mult 1.1] [--hero arc_01 --path Ranger]   (ftr_01 with Warrior or Barbarian for the Fighters)
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CombatSim, FightState, kHexSpacing } from '../src/core/combatSim';
import { applyLevelsToSim, xpForLevel } from '../src/core/heroLevel';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';
import { signaturesOf } from '../src/core/signature';

function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const seeds = Math.max(1, Number(arg('seeds') ?? '40')), mult = Number(arg('mult') ?? '1.1');
const floors = (arg('floors') ?? '4,6').split(',').map(Number);
const kPacks: [string, string[]][] = [
  ['mixed', ['Grunt', 'Grunt', 'Grunt', 'Archer', 'Brute', 'Shaman']],
  ['swarm', ['Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Cutthroat', 'Archer']],
  ['heavy', ['Brute', 'Brute', 'Shaman', 'Grunt', 'Grunt']],
  ['boss', ['Champion']],
  ['boss+escort', ['Champion', 'Grunt', 'Grunt', 'Archer']],
  ['treant', ['AncientTreant', 'Grunt', 'Brute', 'Shaman']],
];
const only = arg('packs')?.split(',');
const hero = arg('hero') ?? 'arc_01', path = arg('path') ?? 'Ranger';
const party = [hero, ...['arc_01', 'ftr_01', 'hlr_01', 'cst_01'].filter((h) => h !== hero)];

function trial(signature: string, enemies: string[], floor: number): { wins: number; seconds: number; hpLeft: number; casts: number } {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(mult));
  const meta = rm.getMeta();
  for (const h of party) meta.heroXp.set(h, xpForLevel(h === hero ? 14 : 10));
  meta.heroPath.set(hero, path);
  if (signature !== '') meta.heroSignature.set(hero, signature);
  const c = { wins: 0, seconds: 0, hpLeft: 0, casts: 0 };
  for (let seed = 1; seed <= seeds; ++seed) {
    const sim = new CombatSim(data, seed, rm.liveCombatConfig());
    const ids = party.map((p) => sim.addPartyUnit(p));
    for (const e of enemies) sim.addEnemy(e, floor);
    applyLevelsToSim(sim, meta);
    const foes = sim.getUnits().filter((u) => u.enemy), rally = sim.partyRallyPoint();
    const cx = foes.reduce((t, u) => t + u.x, 0) / foes.length, cy = foes.reduce((t, u) => t + u.y, 0) / foes.length;
    const d = Math.hypot(cx - rally.x, cy - rally.y) || 1, fx = (cx - rally.x) / d, fy = (cy - rally.y) / d;
    ids.forEach((id, i) => {
      const u = sim.mutableUnit(id)!, front = i === 0 ? sim.getUnit(id)!.kit === 'BasicFighter' : i === 1 && hero !== 'ftr_01', side = (i - 1.5) * kHexSpacing, ahead = front ? 2 * kHexSpacing : 0;
      u.x = rally.x + fx * ahead - fy * side; u.y = rally.y + fy * ahead + fx * side;
    });
    sim.startFight();
    const state = sim.runToEnd(30 * 240), us = ids.map((id) => sim.getUnit(id)!);
    if (state === FightState.Won) { ++c.wins; c.seconds += sim.getTime(); c.hpLeft += us.reduce((s, u) => s + (u.alive ? u.hp / sim.maxHp(u) : 0), 0) / us.length; }
  }
  return c;
}

console.log(`signature trial: ${seeds} seeds per cell, ${path} level 14, others level 10, enemy mult ${mult}`);
console.log(`${'pack'.padEnd(7)} ${'floor'.padStart(5)} ${'signature'.padEnd(15)} ${'wins'.padStart(5)} ${'time'.padStart(6)} ${'hp left'.padStart(8)}`);
for (const [name, enemies] of kPacks.filter(([n]) => !only || only.includes(n))) for (const f of floors) for (const s of (arg('sigs') ? arg('sigs')!.split(',') : ['', ...signaturesOf(path).map((x) => x.id)])) {
  const r = trial(s, enemies, f);
  console.log(`${name.padEnd(7)} ${String(f).padStart(5)} ${(s || '(none)').padEnd(15)} ${`${Math.round(100 * r.wins / seeds)}%`.padStart(5)} ${(r.wins ? r.seconds / r.wins : 0).toFixed(1).padStart(6)} ${`${r.wins ? Math.round(100 * r.hpLeft / r.wins) : 0}%`.padStart(8)}`);
}
