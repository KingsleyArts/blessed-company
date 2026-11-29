// Measurement: how often a Brute's Crushing Blow lands on a non-tank hero and kills it, by floor, with different Health / Threat upgrades.
//   npx tsx scripts/brute-blow.ts   (Warrior+Assassin+Mage+Priest vs 2 Brutes + 2 Grunts, shipped cast times, 60 seeds)
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CombatSim, defaultCombatConfig } from '../src/core/combatSim';
import { installShippedCastTimes } from '../src/core/castTimes';
import { ModKind, ModSource, StatId } from '../src/core/statResolver';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const kSeeds = process.env.DBG ? 1 : 60;
interface Variant { name: string; healthRanks: number; threatRanks: number }
const variants: Variant[] = [
  { name: 'no upgrades', healthRanks: 0, threatRanks: 0 },
  { name: 'Health +5 ranks', healthRanks: 5, threatRanks: 0 },
  { name: 'Health +10 ranks', healthRanks: 10, threatRanks: 0 },
  { name: 'Health +20 ranks', healthRanks: 20, threatRanks: 0 },
  { name: 'tank Threat +10 ranks', healthRanks: 0, threatRanks: 10 },
  { name: 'tank Threat +20 ranks', healthRanks: 0, threatRanks: 20 },
];
const floors = process.env.DBG ? [3] : [1, 2, 3, 4, 5, 6, 7, 8];

for (const v of variants) {
  console.log(`\n== ${v.name} ==  floor: blows/fight on a non-tank | kill share | fights where a non-tank died to a blow | blows on tank/fight`);
  for (const floor of floors) {
    let withTank = 0, redirects = 0, dmg = 0, nBlows = 0, nonTank = 0, kills = 0, tank = 0, fightsWithKill = 0;
    for (let seed = 1; seed <= kSeeds; ++seed) {
      const cfg = defaultCombatConfig();
      installShippedCastTimes(cfg);
      cfg.swingAbilities = ['CrushingBlow']; if (!process.env.NOREDIR) { cfg.swingRedirect = new Map([['CrushingBlow', 0.6]]); cfg.swingBodyguard = new Map([['CrushingBlow', Number(process.env.GUARD ?? 600)]]); }
      cfg.tauntCastRange = 450; cfg.holdCooldowns = true; cfg.flankerBonus = 0.3; cfg.randomEnemySpawn = true; cfg.autoActives = true;
      cfg.passiveSwingEvery = new Map([['Cleave', 3]]); cfg.lowHealthPassives = new Map([['PrimalFury', 0.5]]);
      cfg.momentum = { perStack: 0.05, max: 5 }; cfg.mercy = { fraction: 1.0, capFraction: 0.15, seconds: 10 };
      const sim = new CombatSim(data, seed, cfg);
      const ids = ['Warrior', 'Assassin', 'Mage', 'Priest'].map((n) => sim.addPartyUnit(n));
      for (const e of ['Brute', 'Brute', 'Grunt', 'Grunt']) sim.addEnemy(e, floor);
      for (const id of ids) {
        const u = sim.mutableUnit(id)!;
        if (v.healthRanks) u.stats.addModifier(StatId.Health, ModKind.Percent, 0.15 * v.healthRanks, ModSource.GoldUpgrade);
        u.hp = sim.maxHp(u);
        if (v.threatRanks && u.name === 'Warrior') u.stats.addModifier(StatId.Threat, ModKind.Percent, 0.15 * v.threatRanks, ModSource.GoldUpgrade);
      }
      let killed = false;
      const pending = new Map<number, number>();
      sim.getBus().subscribe('DamageDealt', (ev) => {
        if (ev.ability !== 'CrushingBlow') return;
        const t = sim.getUnit(ev.target)!;
        if (t.name === 'Warrior') { ++tank; return; }
        ++nonTank;
        if (sim.getUnit(ids[0])!.alive) ++withTank;
        pending.set(ev.target, sim.getTime());
        dmg += ev.amount; ++nBlows;
      });
      sim.getBus().subscribe('UnitDied', (ev) => { const at = pending.get(ev.unit); if (at !== undefined && sim.getTime() - at < 0.05) { ++kills; killed = true; } });
      if (process.env.DBG) sim.getBus().subscribe('DamageDealt', (ev) => console.log('DMG', ev.ability, sim.getUnit(ev.source)?.name, '->', sim.getUnit(ev.target)?.name, ev.amount.toFixed(0)));
      sim.startFight();
      sim.runToEnd();
      redirects += (sim.getLog().toText().match(/taken by/g) ?? []).length;
      if (killed) ++fightsWithKill;
    }
    const f = (n: number): string => (n / kSeeds).toFixed(2);
    console.log(`F${floor}: ${f(nonTank)} | ${nonTank ? Math.round((100 * kills) / nonTank) + '%' : '-'} | ${Math.round((100 * fightsWithKill) / kSeeds)}% | ${f(tank)} | tank alive on ${nonTank ? Math.round((100 * withTank) / nonTank) : '-'}% | redirects/fight ${(redirects / kSeeds).toFixed(2)} | avg blow ${nBlows ? Math.round(dmg / nBlows) : '-'}`);
  }
}
