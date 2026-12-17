// Audit: does each advanced class Essence change a fight for a hero promoted to that class? For every Essence a promoted hero can be
// offered, the same seeded fights are run with and without it (Rank III); an Essence that changes nothing in any fight is listed.
// npx tsx scripts/essenceAudit.ts [--seeds 12]
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CardDeck, kAdvancedOwners, kCardPool } from '../src/core/cards';
import { CombatSim } from '../src/core/combatSim';
import { applyLevelsToSim, xpForLevel } from '../src/core/heroLevel';
import { kAdvancedClasses } from '../src/core/promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';

const arg = (n: string, d: number): number => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const seeds = arg('seeds', 12);
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const kHero: Record<string, string> = { BasicFighter: 'ftr_01', BasicHealer: 'hlr_01', BasicCaster: 'cst_01', BasicArcher: 'arc_01', BasicRogue: 'rog_01' };
const kPacks = [['Grunt', 'Grunt', 'Grunt', 'Archer', 'Brute', 'Shaman'], ['Cutthroat', 'Cutthroat', 'Grunt', 'Grunt', 'Archer', 'Archer'], ['Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Brute']];

function signature(hero: string, path: string, card: string, seed: number, pack: string[]): string {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const meta = rm.getMeta(), party = [hero, ...['ftr_01', 'hlr_01', 'cst_01', 'arc_01'].filter((h) => h !== hero).slice(0, 3)];
  for (const h of party) meta.heroXp.set(h, xpForLevel(10));
  meta.heroPath.set(hero, path);
  const sim = new CombatSim(data, seed, rm.liveCombatConfig());
  const ids = party.map((p) => sim.addPartyUnit(p));
  for (const e of pack) sim.addEnemy(e, 2);
  applyLevelsToSim(sim, meta);
  const cards = card === '' ? ['audit_none'] : ['audit_none', card];   // a name no rule knows keeps Essence handling on in both fights
  sim.setCards(ids[0], cards, new Map(cards.map((c) => [c, 3])));
  sim.startFight();
  sim.mutableUnit(ids[0])!.abilityTimer = 999;   // the active is ready from the start, as it is in the later rooms of a floor
  sim.runToEnd(30 * 120);
  return `${sim.getState()}|${sim.getTime().toFixed(2)}|${sim.getUnits().map((u) => `${u.hp.toFixed(1)},${u.damageDone.toFixed(1)},${u.healDone.toFixed(1)}`).join(';')}`;
}

let dead = 0;
for (const a of kAdvancedClasses) {
  const hero = kHero[a.baseClass];
  const deck = new CardDeck();
  deck.heroClasses = new Map([[hero, a.id]]);
  const row = data.findClassRow(hero, a.id)!;
  deck.heroActives = new Map([[hero, row.AbilityId]]);
  if (row.AutoKit) deck.heroAttacks = new Map([[hero, row.AutoActionId]]);
  const party = [hero, ...['ftr_01', 'hlr_01', 'cst_01', 'arc_01'].filter((h) => h !== hero).slice(0, 3)];
  const cards = kCardPool.filter((d) => kAdvancedOwners.has(d.owner) && d.owner === a.id && deck.eligible(d, party));
  const line: string[] = [];
  for (const d of cards) {
    let changed = 0, n = 0;
    for (const pack of kPacks) for (let seed = 1; seed <= seeds; ++seed) { ++n; if (signature(hero, a.id, d.id, seed, pack) !== signature(hero, a.id, '', seed, pack)) ++changed; }
    if (changed === 0) ++dead;
    line.push(`${d.id}${changed === 0 ? ' *** NO EFFECT ***' : ` ${changed}/${n}`}`);
  }
  console.log(`${a.id} (${cards.length}): ${line.join(', ')}`);
}
console.log(dead === 0 ? 'Every Essence changed at least one fight.' : `${dead} Essence(s) changed nothing.`);
