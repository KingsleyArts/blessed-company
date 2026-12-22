// Signature behavior trial (guild rank plan, Phase 6): the same fights with each signature behavior off and on, on the same seeds. The hero with the
// signature is level 14, the others level 10, no gear or Essences; the fight configuration is the game's own (RunManager.liveCombatConfig).
//   npx tsx scripts/signatureBehaviorTrial.ts [--seeds 40] [--floors 6] [--mult 1.1] [--only bastion_back,mark_healer]
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CombatSim, FightState, kHexSpacing } from '../src/core/combatSim';
import { applyLevelsToSim, xpForLevel } from '../src/core/heroLevel';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';
import { kSignatures } from '../src/core/signature';
import { kTactics } from '../src/core/tactics/data';

function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const seeds = Math.max(1, Number(arg('seeds') ?? '40')), mult = Number(arg('mult') ?? '1.1');
const floors = (arg('floors') ?? '6').split(',').map(Number);
const kPacks: [string, string[]][] = [
  ['mixed', ['Grunt', 'Grunt', 'Grunt', 'Archer', 'Brute', 'Shaman']],
  ['swarm', ['Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Cutthroat', 'Archer']],
  ['heavy', ['Brute', 'Brute', 'Shaman', 'Grunt', 'Grunt']],
  ['boss', ['Champion']],
  ['boss+escort', ['Champion', 'Grunt', 'Grunt', 'Archer']],
  ['treant', ['AncientTreant', 'Grunt', 'Brute', 'Shaman']],
  ['casters', ['Brute', 'Shaman', 'Shaman', 'Archer', 'Archer']],
  ['small', ['Grunt', 'Grunt', 'Brute']],
  ['divers', ['Cutthroat', 'Cutthroat', 'Cutthroat', 'Archer', 'Archer']],
];
const only = arg('only')?.split(',');
// Tuning: --set value=60,radius=2,hold=8 changes the tried behavior's numbers; --counter 0.15 the hit size Perfect Counter blocks.
for (const [k, v] of (arg('set') ?? '').split(',').filter((x) => x !== '').map((x) => x.split('='))) {
  for (const id of only ?? []) Object.assign(kTactics.get(id)!, { [k === 'value' ? 'triggerValue' : k === 'radius' ? 'triggerRadius' : k === 'hold' ? 'holdSeconds' : k]: Number.isNaN(Number(v)) ? v : Number(v) });
}
if (arg('counter')) data.findEffect('PerfectCounter_1')!.Stat = `Counter@${arg('counter')}`;
const kBase: Record<string, string> = { Warrior: 'ftr_01', Barbarian: 'ftr_01', Priest: 'hlr_01', Summoner: 'hlr_01', Mage: 'cst_01', Stormcaller: 'cst_01', Sharpshooter: 'arc_01', Ranger: 'arc_01', Assassin: 'rog_01', Duelist: 'rog_01' };

function trial(behavior: string, withBehavior: boolean, enemies: string[], floor: number): { wins: number; seconds: number; hpLeft: number; casts: number } {
  const t = kTactics.get(behavior)!, path = t.classes[0], hero = kBase[path];
  const party = [hero, ...['ftr_01', 'hlr_01', 'cst_01', 'arc_01'].filter((h) => h !== hero)].slice(0, 4);
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(mult));
  const meta = rm.getMeta();
  for (const h of party) meta.heroXp.set(h, xpForLevel(h === hero ? 14 : 10));
  meta.heroPath.set(hero, path);
  meta.heroSignature.set(hero, t.signature);
  const c = { wins: 0, seconds: 0, hpLeft: 0, casts: 0 };
  const ability = kSignatures.get(t.signature)!.abilityId;
  for (let seed = 1; seed <= seeds; ++seed) {
    const cfg = rm.liveCombatConfig();
    cfg.tactics.delete(hero);
    if (behavior !== '' && withBehavior) cfg.tactics.set(hero, [behavior]);
    const sim = new CombatSim(data, seed, cfg);
    const ids = party.map((p) => sim.addPartyUnit(p));
    for (const e of enemies) sim.addEnemy(e, floor);
    applyLevelsToSim(sim, meta);
    const foes = sim.getUnits().filter((u) => u.enemy), rally = sim.partyRallyPoint();
    const cx = foes.reduce((s, u) => s + u.x, 0) / foes.length, cy = foes.reduce((s, u) => s + u.y, 0) / foes.length;
    const d = Math.hypot(cx - rally.x, cy - rally.y) || 1, fx = (cx - rally.x) / d, fy = (cy - rally.y) / d;
    ids.forEach((id, i) => {
      const u = sim.mutableUnit(id)!, melee = ['BasicFighter', 'BasicRogue'].includes(sim.getUnit(id)!.kit), side = (i - 1.5) * kHexSpacing, ahead = melee ? 2 * kHexSpacing : 0;
      u.x = rally.x + fx * ahead - fy * side; u.y = rally.y + fy * ahead + fx * side;
    });
    sim.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === ability) ++c.casts; });
    sim.startFight();
    const state = sim.runToEnd(30 * 240), us = ids.map((id) => sim.getUnit(id)!);
    if (state === FightState.Won) { ++c.wins; c.seconds += sim.getTime(); c.hpLeft += us.reduce((s, u) => s + (u.alive ? u.hp / sim.maxHp(u) : 0), 0) / us.length; }
  }
  return c;
}

const show = (r: { wins: number; seconds: number; hpLeft: number; casts: number }): string => `${(r.casts / seeds).toFixed(1)}x ${String(Math.round(100 * r.wins / seeds)).padStart(3)}% ${(r.wins ? r.seconds / r.wins : 0).toFixed(1).padStart(5)}s ${String(r.wins ? Math.round(100 * r.hpLeft / r.wins) : 0).padStart(3)}%hp`;
console.log(`signature behavior trial: ${seeds} seeds per cell, hero level 14, others 10, enemy mult ${mult}; casts a fight, wins, fight seconds, party health left: off | on`);
for (const t of [...kTactics.values()].filter((x) => x.signature !== '' && (!only || only.includes(x.id)))) {
  console.log(`\n${t.id} (${kSignatures.get(t.signature)!.name}, ${t.classes[0]})`);
  for (const [name, enemies] of kPacks) for (const f of floors) console.log(`  ${name.padEnd(12)} ${String(f)}  ${show(trial(t.id, false, enemies, f))}  |  ${show(trial(t.id, true, enemies, f))}`);
}
