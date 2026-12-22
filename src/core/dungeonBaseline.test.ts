import { describe, expect, it } from 'vitest';
import { installShippedCastTimes } from './castTimes';
import { installChampion, kChampionName } from './championConfig';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, expectRecord } from './combatTestKit';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';

// The control record for the dungeon plan: the Goblin Cave as it played before dungeons became data. These must not move while
// hardcoded names are replaced; re-record them (npm run rerecord) only when balance or a combat rule changes on purpose.
function hashOf(): { add(text: string): void; value(): string } {
  let hash = 2166136261;
  return { add: (t) => { for (let i = 0; i < t.length; ++i) hash = Math.imul(hash ^ t.charCodeAt(i), 16777619) >>> 0; }, value: () => hash.toString(16) };
}

/** The boss with its calls, phases and banner, beside every goblin kind, under the Heavy Blows vow. */
function bossFight(): { hash: string; names: Set<string> } {
  const record = hashOf(), names = new Set<string>();
  for (const seed of [1, 42, 977]) {
    const cfg = defaultCombatConfig();
    installShippedCastTimes(cfg);
    installChampion(cfg);
    cfg.hexMovement = true;
    cfg.vowHeavyBlows = 1.5;
    const party = ['Warrior', 'Priest', 'Mage', 'Assassin'];
    for (const p of party) { cfg.unitStatMult.set(`health:${p}`, 30); cfg.unitStatMult.set(`damage:${p}`, 6); }
    const sim = new CombatSim(data, seed, cfg);
    for (const p of party) sim.addPartyUnit(p);
    for (const e of [kChampionName, 'Grunt', 'Cutthroat', 'Brute', 'Archer', 'Shaman']) sim.addEnemy(e, 4);
    sim.startFight();
    for (let i = 0; i < 6000 && sim.getState() === FightState.Running; ++i) {
      sim.step();
      for (const u of sim.getUnits()) { names.add(u.name); record.add(`${u.id},${u.name},${u.x.toFixed(1)},${u.y.toFixed(1)},${u.target},${u.hp.toFixed(2)},${u.castKind};`); }
    }
    record.add(`${sim.getState()}@${sim.getTime().toFixed(2)}`);
  }
  return { hash: record.value(), names };
}

describe('dungeon control record', () => {
  it('fights the Goblin Champion and its goblins as before', () => {
    const fight = bossFight();
    expect([...fight.names]).toContain('WarBanner');   // the fight got as far as the last phase
    expectRecord('dungeon.goblinBossFight', fight.hash);
  }, 120_000);

  it('plays whole Goblin Cave expeditions as before', () => {
    const record = hashOf();
    // Who is recruited between runs is not seeded, so names are left out, and with them the rank-up lines made from those names (and the guild requests, which a soak never takes).
    record.add(JSON.stringify(new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 8 })).runAll(), (k, v) => (k === 'party' || k === 'levelUps' || k === 'rankUps' || k === 'quests' ? undefined : typeof v === 'bigint' ? String(v) : v)));
    expectRecord('dungeon.goblinExpeditions', record.value());
  }, 240_000);
});
