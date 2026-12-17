// Trial: how much does each Essence a promoted hero can be offered change a fight? The same seeded fights are run with and without the
// Essence (ranks I and III) on a hero promoted to the class; the table shows the change in fight length, party health lost and the
// hero's own damage and healing. A balance aid: it measures one Essence alone, not combinations.
// npx tsx scripts/essenceTrial.ts [--seeds 40] [--floor 3] [--class Duelist]
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../src/data/generated';
import { loadCombatData } from '../src/core/combatData';
import { CardDeck, cardDef, kAdvancedOwners, kCardPool } from '../src/core/cards';
import { CombatSim, FightState } from '../src/core/combatSim';
import { applyLevelsToSim, xpForLevel } from '../src/core/heroLevel';
import { kAdvancedClasses } from '../src/core/promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../src/core/runManager';

const argS = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const seeds = Number(argS('seeds', '40')), floor = Number(argS('floor', '3')), only = argS('class', '');
const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;
const kHero: Record<string, string> = { BasicFighter: 'ftr_01', BasicHealer: 'hlr_01', BasicCaster: 'cst_01', BasicArcher: 'arc_01', BasicRogue: 'rog_01' };
const kPacks = [['Grunt', 'Grunt', 'Grunt', 'Archer', 'Brute', 'Shaman'], ['Cutthroat', 'Cutthroat', 'Grunt', 'Grunt', 'Archer', 'Archer'], ['Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Grunt', 'Brute'], ['Brute', 'Brute', 'Shaman', 'Archer', 'Archer']];
const partyOf = (hero: string): string[] => [hero, ...['ftr_01', 'hlr_01', 'cst_01', 'arc_01'].filter((h) => h !== hero).slice(0, 3)];

interface Out { win: number; time: number; lost: number; own: number }
function fight(hero: string, path: string, card: string, rank: number, seed: number, pack: string[]): Out {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const meta = rm.getMeta(), party = partyOf(hero);
  for (const h of party) meta.heroXp.set(h, xpForLevel(10));
  meta.heroPath.set(hero, path);
  const sim = new CombatSim(data, seed, rm.liveCombatConfig());
  const ids = party.map((p) => sim.addPartyUnit(p));
  for (const e of pack) sim.addEnemy(e, floor);
  applyLevelsToSim(sim, meta);
  const cards = card === '' ? ['audit_none'] : ['audit_none', card];
  sim.setCards(ids[0], cards, new Map(cards.map((c) => [c, rank])));
  sim.startFight();
  sim.mutableUnit(ids[0])!.abilityTimer = 999;
  const max = ids.reduce((s, id) => s + sim.maxHp(sim.mutableUnit(id)!), 0);
  sim.runToEnd(30 * 120);
  const us = sim.getUnits();
  const left = ids.reduce((s, id) => s + Math.max(0, us.find((u) => u.id === id)?.hp ?? 0), 0);
  const me = us.find((u) => u.id === ids[0])!;
  return { win: sim.getState() === FightState.Won ? 1 : 0, time: sim.getTime(), lost: (max - left) / max, own: me.damageDone + me.healDone };
}
function mean(hero: string, path: string, card: string, rank: number): Out {
  const t: Out = { win: 0, time: 0, lost: 0, own: 0 }; let n = 0;
  for (const pack of kPacks) for (let seed = 1; seed <= seeds; ++seed) { const o = fight(hero, path, card, rank, seed, pack); t.win += o.win; t.time += o.time; t.lost += o.lost; t.own += o.own; ++n; }
  return { win: t.win / n, time: t.time / n, lost: t.lost / n, own: t.own / n };
}
const pct = (a: number, b: number): string => { const v = (a / b - 1) * 100; return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`; };
const pts = (a: number, b: number): string => { const v = (a - b) * 100; return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`; };

for (const a of kAdvancedClasses) {
  if (only !== '' && a.id !== only) continue;
  const hero = kHero[a.baseClass], party = partyOf(hero);
  const deck = new CardDeck();
  deck.heroClasses = new Map([[hero, a.id]]);
  const row = data.findClassRow(hero, a.id)!;
  deck.heroActives = new Map([[hero, row.AbilityId]]);
  if (row.AutoKit) deck.heroAttacks = new Map([[hero, row.AutoActionId]]);
  const base = mean(hero, a.id, '', 3);
  console.log(`\n${a.id}: no Essence: win ${(base.win * 100).toFixed(0)}%, ${base.time.toFixed(1)} s, party health lost ${(base.lost * 100).toFixed(1)}%`);
  console.log('| Essence | Rarity | Rank | Fight length | Health lost (points) | Hero output | Win (points) |');
  console.log('|---|---|---|---|---|---|---|');
  for (const d of kCardPool.filter((c) => kAdvancedOwners.has(c.owner) && c.owner === a.id && deck.eligible(c, party))) {
    for (const rank of [1, 3]) {
      const m = mean(hero, a.id, d.id, rank);
      console.log(`| ${cardDef(d.id)!.name} | ${d.rarity} | ${rank === 1 ? 'I' : 'III'} | ${pct(m.time, base.time)} | ${pts(m.lost, base.lost)} | ${pct(m.own, base.own)} | ${pts(m.win, base.win)} |`);
    }
  }
}
