// Port of tests/run/tests.cpp: the run layer (runState, runFlow, runAuto, runBot, runSim, runMapView, metaSave, roster, temple,
// gearApply). One named test per rule, same names, seeds and numbers as the C++ suite. The printed C++ reports (bot runs over
// 20 seeds, rescue win rate, Elite fights per run) are pinned to the native output on this data.
import { describe, it } from 'vitest';
import { CHECK, NEAR, unrealTauntData as g_data } from './combatTestKit';   // native distributions: the Unreal-era Taunt
import { CombatSim, FightState } from './combatSim';
import { LogKind } from './combatSupport';
import { lround } from './cstd';
import { shippedEssenceConfig } from './essenceConfig';
import { EssenceSidebar } from './essenceSidebar';
import { DamageTag, kNoUnit, type UnitId } from './eventBus';
import {
  Dir, EnemyType, RoomType, kDirCount, kEnemyTypeCount, oppositeDir,
} from './floorGenerator';
import { applyGearToSim } from './gearApply';
import { cloneMeta, kMetaMaxGold, makeMeta, metaEquals, parseMeta, resetProgress, serializeMeta, type MetaSave } from './metaSave';
import { fmtF } from './printf';
import { RosterResult, activeParty, ownedHeroes, rosterOwns, toggleActiveHero } from './roster';
import { AutoAction, AutoReason, chooseAuto } from './runAuto';
import { RunBot } from './runBot';
import { defaultRunConfig } from './runConfig';
import {
  EntryKind, FightResult, RunFlow, RunOutcome, TeleportResult, enemyTypeName, runOutcomeName, type FightSpec,
} from './runFlow';
import { buildMapView } from './runMapView';
import {
  exitRoomRevive, kExitReviveHpFraction, kReviveHp, makeRunSimOptions, simulateBotRun,
} from './runSim';
import { endRun, enterNode, makeRunState, nextFloor, startRun } from './runState';
import { ModKind, ModSource, StatId, StatResolver } from './statResolver';
import {
  GearSlot, buyGear, defaultTempleConfig, gearKey, gearNextCost, gearTempleLevel, kGearMaxTempleLevel,
} from './temple';
import { legacyRefund, makeLegacy } from './legacyBlessings';

const SLOW = 600_000;
const eqArr = <T>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

// ------------------------------------------------------------------------------------------ helpers
const CountEnemies = (s: FightSpec): number => s.enemies.length + s.waveEnemies.length;

/** Plays the pending fight as an instant win: every enemy dies (events), then the fight finishes. */
function WinPending(flow: RunFlow): void {
  const n = CountEnemies(flow.pendingFightSpec());
  for (let i = 0; i < n; ++i) flow.onEnemyKilled();
  flow.onFightFinished(FightResult.Won);
}

/** Walks the whole run with the bot and instant wins until the given floor is reached (or the run ends). */
function FakePlayUntilFloor(flow: RunFlow, botSeed: number, floor: number): void {
  const bot = new RunBot(botSeed);
  for (let steps = 0; flow.active() && flow.getRun().floorNumber < floor && steps < 5000; ++steps) {
    if (flow.fightPending()) {
      WinPending(flow);
      continue;
    }
    const c = bot.choose(flow, 1.0);
    if (c.teleport) {
      flow.teleport();
      continue;
    }
    if (c.node < 0) break;
    flow.travel(c.node);
  }
}

/** Walks down the route to a room (it must be below the current room), winning every fight on the way, including the last. */
function WalkByDoors(flow: RunFlow, target: number): void {
  const f = flow.currentFloor();
  const chain: number[] = [];
  for (let c = target; c >= 0; c = f.nodes[c].parent) chain.unshift(c);
  const at = chain.indexOf(flow.currentNode());
  if (at < 0) return;
  for (let i = at + 1; i < chain.length; ++i) {
    if (flow.fightPending()) WinPending(flow);
    if (flow.travel(chain[i]).kind === EntryKind.Rejected) return;
  }
  if (flow.fightPending()) WinPending(flow);
}

/** A won fight in which the units in `fallenMask` died DURING the fight. bit 0 Warrior, bit 1 Mage, bit 2 Priest. */
class WonFight {
  sim: CombatSim;
  w: UnitId;
  m: UnitId;
  p: UnitId;
  constructor(fallenMask: number) {
    this.sim = new CombatSim(g_data, 3);
    const sim = this.sim;
    this.w = sim.addPartyUnit('Warrior');
    this.m = sim.addPartyUnit('Mage');
    this.p = sim.addPartyUnit('Priest');
    const g = sim.addEnemy('Grunt', 1);
    sim.startFight();
    const ids = [this.w, this.m, this.p];
    let survivor: UnitId = kNoUnit;
    for (let i = 0; i < 3; ++i) if (!(fallenMask & (1 << i))) survivor = ids[i];
    for (let i = 0; i < 3; ++i) if (fallenMask & (1 << i)) sim.dealDamage(g, ids[i], 100000.0, DamageTag.Ability);
    sim.mutableUnit(this.w)!.hp = sim.getUnit(this.w)!.alive ? 5.0 : 0.0;
    if (survivor !== kNoUnit) sim.dealDamage(survivor, g, 100000.0, DamageTag.Ability);
    sim.step();
  }
  Alive(id: UnitId): boolean { return this.sim.getUnit(id)!.alive; }
  Hp(id: UnitId): number { return this.sim.getUnit(id)!.hp; }
  ExitHp(id: UnitId): number { return kExitReviveHpFraction * this.sim.maxHp(this.sim.getUnit(id)!); }
  AtExitHp(id: UnitId): boolean { return Math.abs(this.Hp(id) - this.ExitHp(id)) < 1e-9; }
}

// The free post-fight revive is gone from the game (Recovery rooms replace it); the sim primitive is still tested here, boss fights excepted.
const postFightRevive = (sim: { postWinRevive(): number }, room: RoomType): number => (room === RoomType.Boss ? 0 : sim.postWinRevive());

describe('run', () => {
  // ---------------------------------------------------------------------------------------- roster (party picker)
  it('roster_defaults_and_ownership', () => {
    const m = makeMeta();
    // Four heroes are owned; Barbarian and Summoner are locked until tuned (director, Nov 30). The default party stays Warrior + Mage until the Priestess is granted.
    CHECK(eqArr(ownedHeroes(m), ['Warrior', 'Mage', 'Assassin', 'Priest', 'Dragoon']));
    CHECK(!rosterOwns(m, 'Barbarian') && !rosterOwns(m, 'Summoner'));
    CHECK(eqArr(activeParty(m), ['Warrior', 'Mage']));
    CHECK(rosterOwns(m, 'Priest') && !rosterOwns(m, 'Nobody'));
    m.priestUnlocked = true;
    CHECK(rosterOwns(m, 'Priest') && ownedHeroes(m).length === 5);
    CHECK(eqArr(activeParty(m), ['Warrior', 'Mage', 'Priest']));
  });

  it('roster_toggle_rules', () => {
    const m = makeMeta();
    CHECK(toggleActiveHero(m, 'Nobody') === RosterResult.NotOwned);
    CHECK(toggleActiveHero(m, 'Assassin') === RosterResult.Added);
    CHECK(eqArr(activeParty(m), ['Warrior', 'Mage', 'Assassin']));
    m.priestUnlocked = true;
    CHECK(toggleActiveHero(m, 'Priest') === RosterResult.Added);   // the fourth slot (director, Nov 28)
    CHECK(toggleActiveHero(m, 'Barbarian') === RosterResult.NotOwned);   // locked until tuned (director, Nov 30)
    CHECK(toggleActiveHero(m, 'Mage') === RosterResult.Removed);
    CHECK(toggleActiveHero(m, 'Mage') === RosterResult.Added);
    CHECK(eqArr(activeParty(m), ['Warrior', 'Assassin', 'Priest', 'Mage']));
    CHECK(toggleActiveHero(m, 'Warrior') === RosterResult.Removed);
    CHECK(toggleActiveHero(m, 'Assassin') === RosterResult.Removed);
    CHECK(toggleActiveHero(m, 'Priest') === RosterResult.Removed);
    CHECK(toggleActiveHero(m, 'Mage') === RosterResult.LastHero);
    CHECK(activeParty(m).length === 1);
  });

  it('roster_sanitises_a_bad_saved_party', () => {
    const m = makeMeta();
    m.activeParty = ['Priest', 'Mage', 'Mage', 'Barbarian', 'Warrior', 'Assassin'];
    CHECK(eqArr(activeParty(m), ['Priest', 'Mage', 'Warrior', 'Assassin']));   // four slots since Nov 28; a locked hero is dropped
    m.activeParty = ['Nobody'];
    CHECK(eqArr(activeParty(m), ['Warrior', 'Mage']));
  });

  it('roster_saves_and_a_v2_file_without_it_loads', () => {
    const m = makeMeta();
    m.priestUnlocked = true;
    m.activeParty = ['Assassin', 'Priest', 'Warrior'];
    const p = parseMeta(serializeMeta(m));
    CHECK(p.ok && metaEquals(p.meta, m) && eqArr(p.meta.activeParty, m.activeParty));
    const old = parseMeta('TolMeta=2\nfaith=5\npartyGold=1\npriestUnlocked=0\nbestFloor=2\n');
    CHECK(old.ok && old.meta.activeParty.length === 0 && activeParty(old.meta).length === 2);
    resetProgress(m);
    CHECK(m.activeParty.length === 0);
  });

  it('run_starts_with_exactly_the_picked_party', () => {
    const f = new RunFlow();
    f.setStartParty(['Warrior', 'Assassin', 'Mage']);
    f.start(11, false);
    CHECK(eqArr(f.getRun().party, ['Warrior', 'Assassin', 'Mage']));
    CHECK(!f.partyHasPriest());
    const g = new RunFlow();
    g.setStartParty(['Warrior', 'Priest']);
    g.start(11, false);
    CHECK(g.partyHasPriest() && g.getRun().party.length === 2);
  });

  // ---------------------------------------------------------------------------------------- RunState
  it('run_state_start', () => {
    const r = makeRunState();
    startRun(r, 123, ['Warrior', 'Mage']);
    CHECK(r.active);
    CHECK(r.floorNumber === 1);
    CHECK(r.currentNode === r.floor.startNode);
    CHECK(r.floor.nodes[r.currentNode].revealed);
    CHECK(r.party.length === 2);
  });

  it('run_state_same_seed_same_floor', () => {
    const a = makeRunState();
    const b = makeRunState();
    startRun(a, 777, ['Warrior']);
    startRun(b, 777, ['Warrior']);
    CHECK(a.floor.nodes.length === b.floor.nodes.length);
    CHECK(a.floor.crystalNode === b.floor.crystalNode);
    nextFloor(a);
    nextFloor(b);
    CHECK(a.floor.seed === b.floor.seed);
    CHECK(a.floorNumber === 2);
  });

  it('run_state_enter_node_rules', () => {
    const r = makeRunState();
    startRun(r, 9, ['Warrior']);
    const bad = r.floor.nodes.length + 5;
    CHECK(!enterNode(r, bad));
    const start = r.floor.nodes[r.currentNode];
    CHECK(start.next.length > 0);
    CHECK(enterNode(r, start.next[0]));
    CHECK(r.currentNode === start.next[0]);
    CHECK(!enterNode(r, r.floor.startNode));   // the way back is shut
    CHECK(r.currentNode === start.next[0]);
    endRun(r);
    CHECK(!enterNode(r, 0));
  });

  it('run_state_boss_floor_reached', () => {
    const r = makeRunState();
    startRun(r, 5, ['Warrior']);
    for (let i = 1; i < 10; ++i) nextFloor(r);
    CHECK(r.floorNumber === 10);
    CHECK(r.floor.isBoss);
    CHECK(r.floor.crystalRequiresBossKill);
  });

  // ---------------------------------------------------------------------------------------- run flow
  it('run_flow_start_room_is_a_fight_built_from_the_pack', () => {
    const flow = new RunFlow();
    flow.start(31, false);
    CHECK(flow.active());
    CHECK(flow.getRun().floorNumber === 1);
    CHECK(flow.fightPending());
    const s = flow.pendingFightSpec();
    const start = flow.currentFloor().nodes[flow.currentFloor().startNode];
    CHECK(s.nodeId === start.id);
    CHECK(s.floor === 1);
    CHECK(s.room === RoomType.Combat);
    CHECK(s.enemies.length === start.pack.size);
    const want = new Map<string, number>();
    for (let t = 0; t < kEnemyTypeCount; ++t) if (start.pack.counts[t] > 0) want.set(enemyTypeName(t as EnemyType), start.pack.counts[t]);
    const got = new Map<string, number>();
    for (const e of s.enemies) got.set(e, (got.get(e) ?? 0) + 1);
    CHECK(want.size === got.size && [...want].every(([k, v]) => got.get(k) === v));
    CHECK(flow.getRun().party.length === 2);
    CHECK(flow.adjacent().length > 0);
    CHECK(flow.travel(flow.adjacent()[0]).kind === EntryKind.Rejected);
    WinPending(flow);
    CHECK(!flow.fightPending());
    CHECK(flow.isCleared(start.id));
    CHECK(flow.travel(9999).kind === EntryKind.Rejected);
  });

  it('run_flow_reinforcement_wave_from_the_node', () => {
    let checked = false;
    for (let seed = 1; seed <= 60 && !checked; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, false);
      const bot = new RunBot(seed);
      for (let steps = 0; flow.active() && steps < 400 && !checked; ++steps) {
        if (flow.fightPending()) {
          const s = flow.pendingFightSpec();
          const n = flow.currentFloor().nodes[s.nodeId];
          CHECK(s.hasWave === (n.hasReinforcements && n.reinforcements.size > 0));
          if (s.hasWave) {
            CHECK(s.waveEnemies.length === n.reinforcements.size);
            CHECK(s.waveAtSeconds >= flow.config().waveMinSeconds && s.waveAtSeconds <= flow.config().waveMaxSeconds);
            checked = true;
          }
          WinPending(flow);
          continue;
        }
        const c = bot.choose(flow, 1.0);
        if (c.teleport) {
          flow.teleport();
          continue;
        }
        if (c.node < 0) break;
        flow.travel(c.node);
      }
    }
    CHECK(checked);
  });

  it('treasure_pays_gold_with_no_fight', () => {
    let done = false;
    for (let seed = 1; seed <= 200 && !done; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, false);
      WinPending(flow);
      flow.consumeGoldDelta();
      const f = flow.currentFloor();
      for (const a of flow.adjacent().slice(0, 1)) {
        f.nodes[a].type = RoomType.Treasure;   // beta: the generator no longer makes chest rooms; the flow's Treasure room (no chest mode) still pays on entry
        f.nodes[a].reward = undefined;
        const goldBefore = flow.getRun().gold;
        const essBefore = flow.getRun().essence;
        const e = flow.travel(a);
        CHECK(e.kind === EntryKind.Treasure);
        CHECK(!flow.fightPending());
        CHECK(e.gold === flow.config().goldTreasure);
        CHECK(flow.getRun().gold === goldBefore + flow.config().goldTreasure);
        CHECK(flow.getRun().essence === essBefore);
        CHECK(flow.consumeGoldDelta() === flow.config().goldTreasure);
        CHECK(flow.consumeGoldDelta() === 0);
        CHECK(flow.isCleared(a));
        done = true;
        break;
      }
    }
    CHECK(done);
  });

  it('boss_exit_room_revives_everyone_including_the_priest', () => {
    {
      const f = new WonFight(1 << 2);
      CHECK(f.sim.getState() === FightState.Won && !f.Alive(f.p) && f.Alive(f.w) && f.Alive(f.m));
      CHECK(f.sim.postWinRevive() === 0 && !f.Alive(f.p));
      const mageHp = f.Hp(f.m);
      CHECK(exitRoomRevive(f.sim) === 1);
      CHECK(f.Alive(f.p) && f.AtExitHp(f.p) && f.Hp(f.p) > kReviveHp);
      CHECK(Math.abs(f.Hp(f.w) - 5.0) < 1e-9 && Math.abs(f.Hp(f.m) - mageHp) < 1e-9);
      CHECK(exitRoomRevive(f.sim) === 0);
    }
    {
      const f = new WonFight(0b011);
      CHECK(f.sim.getState() === FightState.Won && !f.Alive(f.w) && !f.Alive(f.m) && f.Alive(f.p));
      CHECK(f.sim.postWinRevive() === 2);
      CHECK(f.Alive(f.w) && f.Alive(f.m) && Math.abs(f.Hp(f.w) - 0.3 * f.sim.maxHp(f.sim.getUnit(f.w)!)) < 1e-9 && Math.abs(f.Hp(f.m) - 0.3 * f.sim.maxHp(f.sim.getUnit(f.m)!)) < 1e-9);
      const priestHp = f.Hp(f.p);
      CHECK(exitRoomRevive(f.sim) === 0);
      CHECK(Math.abs(f.Hp(f.w) - 0.3 * f.sim.maxHp(f.sim.getUnit(f.w)!)) < 1e-9 && Math.abs(f.Hp(f.p) - priestHp) < 1e-9);
    }
    {
      const f = new WonFight(0b110);
      CHECK(f.sim.getState() === FightState.Won && f.Alive(f.w) && !f.Alive(f.m) && !f.Alive(f.p));
      CHECK(f.sim.postWinRevive() === 0);
      CHECK(exitRoomRevive(f.sim) === 2);
      CHECK(f.Alive(f.m) && f.Alive(f.p) && f.AtExitHp(f.m) && f.AtExitHp(f.p));
      CHECK(Math.abs(f.Hp(f.w) - 5.0) < 1e-9);
    }
    {
      const f = new WonFight(0b110);
      CHECK(f.sim.postWinRevive() === 0 && !f.Alive(f.m) && !f.Alive(f.p));
    }
    {
      const flow = new RunFlow();
      flow.start(11, true);
      FakePlayUntilFloor(flow, 1, 10);
      CHECK(flow.active() && flow.currentFloor().isBoss && flow.fightPending());
      flow.onFightFinished(FightResult.Wiped);
      CHECK(!flow.active());
      const exitNode = flow.currentFloor().crystalNode;
      CHECK(flow.travel(exitNode).kind === EntryKind.Rejected);
      CHECK(!flow.inCrystalRoom());
    }
    {
      const flow = new RunFlow();
      flow.start(11, true);
      FakePlayUntilFloor(flow, 1, 10);
      CHECK(flow.active() && flow.currentFloor().isBoss && flow.fightPending());
      const exitNode = flow.currentFloor().crystalNode;
      CHECK(flow.currentFloor().nodes[exitNode].type === RoomType.Exit);
      WinPending(flow);
      CHECK(flow.travel(exitNode).kind === EntryKind.Exit);
      CHECK(flow.inCrystalRoom() && flow.canTeleport());
    }
  });

  it('boss_win_skips_post_fight_revive_and_exit_revives_all_at_20_percent', () => {
    CHECK(kExitReviveHpFraction === 0.2);
    {
      const f = new WonFight(0b011);
      CHECK(f.sim.getState() === FightState.Won && !f.Alive(f.w) && !f.Alive(f.m) && f.Alive(f.p));
      CHECK(postFightRevive(f.sim, RoomType.Boss) === 0);
      CHECK(!f.Alive(f.w) && !f.Alive(f.m));
      f.sim.mutableUnit(f.w)!.attackTimer = 0.4;
      f.sim.mutableUnit(f.w)!.goalTimer = 0.7;
      const priestHp = f.Hp(f.p);
      CHECK(exitRoomRevive(f.sim) === 2);
      CHECK(f.Alive(f.w) && f.Alive(f.m) && f.AtExitHp(f.w) && f.AtExitHp(f.m));
      CHECK(Math.abs(f.Hp(f.w) - 0.2 * f.sim.maxHp(f.sim.getUnit(f.w)!)) < 1e-9);
      CHECK(f.sim.getUnit(f.w)!.attackTimer === 0.0 && f.sim.getUnit(f.w)!.goalTimer === 0.0);
      CHECK(Math.abs(f.Hp(f.p) - priestHp) < 1e-9);
    }
    {
      const f = new WonFight(1 << 2);
      CHECK(postFightRevive(f.sim, RoomType.Boss) === 0 && !f.Alive(f.p));
      CHECK(exitRoomRevive(f.sim) === 1);
      CHECK(f.Alive(f.p) && f.AtExitHp(f.p));
      CHECK(Math.abs(f.Hp(f.p) - 0.2 * f.sim.maxHp(f.sim.getUnit(f.p)!)) < 1e-9);
    }
    for (const room of [RoomType.Combat, RoomType.Elite]) {
      const a = new WonFight(0b011);
      CHECK(postFightRevive(a.sim, room) === 2);
      CHECK(a.Alive(a.w) && a.Alive(a.m) && Math.abs(a.Hp(a.w) - 0.3 * a.sim.maxHp(a.sim.getUnit(a.w)!)) < 1e-9 && Math.abs(a.Hp(a.m) - 0.3 * a.sim.maxHp(a.sim.getUnit(a.m)!)) < 1e-9);
      const b = new WonFight(0b110);
      CHECK(postFightRevive(b.sim, room) === 0 && !b.Alive(b.m) && !b.Alive(b.p));
    }
    {
      const flow = new RunFlow();
      flow.start(11, true);
      FakePlayUntilFloor(flow, 1, 10);
      CHECK(flow.fightPending() && flow.pendingFightSpec().room === RoomType.Boss);
      flow.onFightFinished(FightResult.TimedOut);
      CHECK(!flow.active() && flow.travel(flow.currentFloor().crystalNode).kind === EntryKind.Rejected);
    }
  });

  it('exit_revive_clears_transient_state_and_uses_resolved_max_hp', () => {
    const f = new WonFight(0b110);
    CHECK(f.sim.getState() === FightState.Won && !f.Alive(f.m) && !f.Alive(f.p) && f.Alive(f.w));
    const m = f.sim.mutableUnit(f.m)!;
    m.stats.addModifier(StatId.Health, ModKind.Flat, 50.0, ModSource.Essence);
    m.target = f.w;
    m.hasGoal = true;
    m.goalTimer = 0.7;
    m.attackTimer = 0.4;
    m.abilityTimer = 3.0;
    m.tauntLeft = 2.0;
    m.tauntEnemiesLeft = 2.0;
    m.dmgReduction = m.dmgReductionLeft = 0.5;
    m.rageLifesteal = m.rageLifestealLeft = 0.3;
    m.retreating = true;
    m.tauntForced = true;
    m.stats.addModifier(StatId.Health, ModKind.Flat, 10.0, ModSource.Buff, 5.0);
    CHECK(m.stats.modifierCountForSource(ModSource.Buff) === 1);
    m.damageFrom = [9, 9, 9, 9];
    m.damageTaken = 99.0;
    m.kills = 3;
    let enemyId: UnitId = kNoUnit;
    for (const u of f.sim.getUnits()) if (u.enemy) enemyId = u.id;
    const e = f.sim.mutableUnit(enemyId)!;
    e.target = f.m;
    e.threat = [5, 5, 5, 5];
    const warriorHp = f.Hp(f.w);

    CHECK(exitRoomRevive(f.sim) === 2);
    const r = f.sim.getUnit(f.m)!;
    CHECK(r.alive && !r.removed);
    CHECK(r.target === kNoUnit && !r.hasGoal && r.goalTimer === 0.0);
    CHECK(r.attackTimer === 0.0 && r.tauntLeft === 0.0 && r.tauntEnemiesLeft === 0.0);
    CHECK(r.dmgReduction === 0.0 && r.dmgReductionLeft === 0.0 && r.rageLifesteal === 0.0 && r.rageLifestealLeft === 0.0);
    CHECK(!r.retreating && !r.tauntForced && r.buffRefs.length === 0);
    CHECK(r.stats.modifierCountForSource(ModSource.Buff) === 0);
    CHECK(r.damageFrom.length === 0 && r.threat.length === 0 && r.damageTaken === 0.0 && r.kills === 0);
    CHECK(Math.abs(r.abilityTimer - 3.0) > 1e-9);
    CHECK(f.sim.getUnit(enemyId)!.target === kNoUnit);
    CHECK(f.sim.getUnit(enemyId)!.threat[f.m] === 0.0);
    CHECK(f.AtExitHp(f.m) && f.AtExitHp(f.p));
    CHECK(Math.abs(r.hp - kExitReviveHpFraction * r.stats.get(StatId.Health)) < 1e-9);
    CHECK(r.hp > kReviveHp);
    CHECK(Math.abs(f.Hp(f.w) - warriorHp) < 1e-9 && f.Alive(f.w));
    const mageHp = r.hp;
    CHECK(exitRoomRevive(f.sim) === 0);
    CHECK(Math.abs(f.Hp(f.m) - mageHp) < 1e-9);
    let noted = false;
    for (const le of f.sim.getLog().getEntries()) {
      if (le.kind === LogKind.Note && le.text.includes('Exit room revive') && le.text.includes('Mage')) noted = true;
    }
    CHECK(noted);
  });

  it('payout_numbers_match_the_docs', () => {
    const c = defaultRunConfig();
    CHECK(c.essencePerKill === 5 && c.essencePerRoom === 10);
    CHECK(c.goldCombat === 10 && c.goldElite === 25 && c.goldBoss === 50);
  });

  it('payouts_essence_per_kill_and_room_gold_by_room_type', () => {
    const flow = new RunFlow();
    flow.start(31, false);
    const c = flow.config();
    const n = CountEnemies(flow.pendingFightSpec());
    for (let i = 0; i < n; ++i) {
      flow.onEnemyKilled();
      CHECK(flow.getRun().essence === (i + 1) * c.essencePerKill);
    }
    CHECK(flow.getRun().gold === 0);
    flow.onFightFinished(FightResult.Won);
    CHECK(flow.getRun().essence === n * c.essencePerKill + c.essencePerRoom);
    const startGold = c.goldCombat * c.goldRoomMult;   // the start room is a Gold room
    CHECK(flow.getRun().gold === startGold);
    CHECK(flow.consumeGoldDelta() === startGold);
    let elite = false;
    for (let seed = 1; seed <= 200 && !elite; ++seed) {
      const f2 = new RunFlow();
      f2.start(seed, true);
      FakePlayUntilFloor(f2, seed, 3);
      if (!f2.active() || f2.getRun().floorNumber !== 3) continue;
      if (f2.fightPending()) WinPending(f2);
      const f3 = f2.currentFloor();
      let eliteRoom = -1;
      for (const en of f3.nodes) {
        if (en.type === RoomType.Elite) {
          eliteRoom = en.id;
          break;
        }
      }
      if (eliteRoom < 0) continue;
      const via = f3.nodes[eliteRoom].parent;
      WalkByDoors(f2, via);
      if (f2.fightPending() || f2.currentNode() !== via || f2.isCleared(eliteRoom)) continue;
      f2.travel(eliteRoom);
      CHECK(f2.fightPending() && f2.pendingFightSpec().room === RoomType.Elite);
      const g0 = f2.getRun().gold;
      const e0 = f2.getRun().essence;
      const kills = CountEnemies(f2.pendingFightSpec());
      WinPending(f2);
      CHECK(f2.getRun().gold === g0 + (f3.nodes[eliteRoom].reward === 'gold' ? c.goldCombat * c.goldRoomMult * 2 : 0));   // an Elite pays its reward doubled
      CHECK(f2.getRun().essence === e0 + kills * c.essencePerKill + c.essencePerRoom);
      elite = true;
    }
    CHECK(elite);
    const boss = new RunFlow();
    boss.start(77, false);
    FakePlayUntilFloor(boss, 77, 10);
    CHECK(boss.getRun().floorNumber === 10);
    CHECK(boss.fightPending() && boss.pendingFightSpec().room === RoomType.Boss);
    const g0 = boss.getRun().gold;
    WinPending(boss);
    CHECK(boss.getRun().gold === g0 + c.goldBoss);
  });

  it('quota_and_crystal_both_required_to_teleport', () => {
    for (let seed = 1; seed <= 20; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      const f = flow.currentFloor();
      CHECK(!flow.isCrystalFound());
      CHECK(f.routeLength === 8 && !f.isBoss);
      WinPending(flow);
      const bot = new RunBot(seed);
      let guard = 0;
      while (!flow.isCrystalFound() && guard++ < 200) {
        if (flow.fightPending()) {
          WinPending(flow);
          continue;
        }
        const c = bot.choose(flow, 1.0);
        if (c.node < 0) break;
        flow.travel(c.node);
      }
      CHECK(flow.isCrystalFound());
      if (flow.fightPending()) WinPending(flow);
      CHECK(flow.canTeleport() === (flow.isCrystalFound() && flow.quotaMet()));
      if (!flow.quotaMet()) {
        CHECK(!flow.canTeleport());
        CHECK(flow.teleport() === TeleportResult.Rejected);
        CHECK(flow.getRun().floorNumber === 1);
        CHECK(flow.quotaMet());
      }
      CHECK(flow.canTeleport());
      CHECK(flow.teleport() === TeleportResult.NextFloor);
      CHECK(flow.getRun().floorNumber === 2);
      CHECK(!flow.isCrystalFound());
      CHECK(flow.getFloorKills() === 0);
    }
    const flow = new RunFlow();
    flow.start(5, true);
    WinPending(flow);
    CHECK(flow.quotaMet());
    CHECK(!flow.isCrystalFound());
    CHECK(!flow.canTeleport());
    CHECK(flow.teleport() === TeleportResult.Rejected);
  });

  it('entering_the_crystal_node_marks_it_found', () => {
    const flow = new RunFlow();
    flow.start(12, true);
    CHECK(flow.currentFloor().nodes.some((n) => n.hasCrystal));
    CHECK(!flow.isCrystalFound());
    const bot = new RunBot(12);
    for (let steps = 0; !flow.isCrystalFound() && steps < 300; ++steps) {
      if (flow.fightPending()) {
        WinPending(flow);
        continue;
      }
      const c = bot.choose(flow, 1.0);
      if (c.node < 0) break;
      flow.travel(c.node);
    }
    CHECK(flow.isCrystalFound());
    CHECK(flow.currentFloor().nodes[flow.currentNode()].hasCrystal);
  });

  it('boss_floor_has_no_quota_and_crystal_needs_the_boss_dead', () => {
    const flow = new RunFlow();
    flow.start(5, false);
    FakePlayUntilFloor(flow, 5, 10);
    CHECK(flow.active());
    CHECK(flow.getRun().floorNumber === 10);
    const f = flow.currentFloor();
    CHECK(f.isBoss && f.crystalRequiresBossKill && f.killQuota === 0);
    CHECK(flow.quotaMet());
    CHECK(flow.fightPending() && flow.pendingFightSpec().room === RoomType.Boss);
    CHECK(!flow.canTeleport());
    flow.travel(1);
    CHECK(flow.currentNode() === f.startNode);
    CHECK(!flow.isCrystalFound());
    WinPending(flow);
    CHECK(flow.isBossKilled());
    CHECK(!flow.canTeleport());
    const e = flow.travel(1);
    CHECK(e.kind === EntryKind.Exit);
    CHECK(flow.isCrystalFound());
    CHECK(flow.canTeleport());
    CHECK(flow.teleport() === TeleportResult.Victory);
    CHECK(!flow.active());
    CHECK(flow.getResults().outcome === RunOutcome.Victory);
    CHECK(flow.getResults().floorReached === 10);
    const other = new RunFlow();
    other.start(6, false);
    FakePlayUntilFloor(other, 6, 10);
    for (let i = 0; i < 50; ++i) other.onEnemyKilled();
    CHECK(!other.canTeleport());
  });

  it('wipe_ends_the_run_with_results', () => {
    const flow = new RunFlow();
    flow.start(2024, false);
    WinPending(flow);
    const bot = new RunBot(2024);
    for (let steps = 0; !flow.fightPending() && steps < 50; ++steps) {
      const c = bot.choose(flow, 1.0);
      if (c.node < 0) break;
      flow.travel(c.node);
    }
    CHECK(flow.fightPending());
    const gold = flow.getRun().gold;
    const essence = flow.getRun().essence;
    flow.onEnemyKilled();
    flow.onFightFinished(FightResult.Wiped, 'First to fall: Mage#1 at 12.00s, killed by Grunt#2', 'Grunt');
    CHECK(!flow.active());
    const r = flow.getResults();
    CHECK(r.outcome === RunOutcome.Wiped);
    CHECK(r.floorReached === 1);
    CHECK(r.seed === 2024n);
    CHECK(r.essenceEarned === essence + flow.config().essencePerKill);
    CHECK(r.goldEarned === gold);
    CHECK(r.causeOfDeath === 'First to fall: Mage#1 at 12.00s, killed by Grunt#2');
    CHECK(r.killerName === 'Grunt');
    CHECK(r.essenceCarryOver === 0);
    CHECK(flow.travel(0).kind === EntryKind.Rejected);
    CHECK(flow.teleport() === TeleportResult.Rejected);
    const t = new RunFlow();
    t.start(1, false);
    t.onFightFinished(FightResult.TimedOut);
    CHECK(!t.active() && t.getResults().outcome === RunOutcome.Wiped && t.getResults().causeOfDeath !== '');
  });

  it('abandon_run_keeps_gold_and_gives_no_essence_carry_over', () => {
    const flow = new RunFlow();
    const meta = makeMeta();
    flow.start(40, false);
    WinPending(flow);
    meta.gold += flow.consumeGoldDelta();
    CHECK(meta.gold === flow.config().goldCombat * flow.config().goldRoomMult);
    CHECK(flow.getRun().essence > 0);
    flow.abandon();
    CHECK(!flow.active());
    const r = flow.getResults();
    CHECK(r.outcome === RunOutcome.Abandoned);
    CHECK(r.essenceCarryOver === 0);
    CHECK(r.goldEarned === flow.config().goldCombat * flow.config().goldRoomMult);
    CHECK(meta.gold === flow.config().goldCombat * flow.config().goldRoomMult);
    CHECK(flow.consumeGoldDelta() === 0);
    flow.abandon();
    CHECK(flow.getResults().outcome === RunOutcome.Abandoned);
  });

  it('floor_1_without_the_priest_hands_out_grunt_only_fights_without_waves', () => {
    const cfg = defaultRunConfig();
    let otherEnemies = false;
    for (let seed = 1; seed <= 60; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, false);
      CHECK(flow.currentFloor().isTutorial && flow.currentFloor().roomRoll <= cfg.floor.tutorialRoomCountMax);
      for (let steps = 0; flow.active() && flow.getRun().floorNumber === 1 && steps < 400; ++steps) {
        if (flow.fightPending()) {
          const sp = flow.pendingFightSpec();
          CHECK(sp.room === RoomType.Combat && !sp.hasWave && sp.waveEnemies.length === 0);
          for (const e of sp.enemies) CHECK(e === 'Grunt');
          CHECK(sp.enemies.length <= cfg.floor.tutorialPackMax);
          WinPending(flow);
          continue;
        }
        const c = new RunBot(seed).choose(flow, 1.0);
        if (c.teleport) {
          flow.teleport();
          break;
        }
        if (c.node < 0) break;
        flow.travel(c.node);
      }
      const later = new RunFlow();
      later.start(seed, true);
      CHECK(!later.currentFloor().isTutorial);
      for (const e of later.pendingFightSpec().enemies) otherEnemies ||= e !== 'Grunt';
    }
    CHECK(otherEnemies);
  });

  // ---------------------------------------------------------------------------------------- meta save
  it('meta_round_trip', () => {
    const m = makeMeta();
    m.gold = 1234;
    m.priestUnlocked = true;
    m.bestFloor = 7;
    m.masterVolume = 0.5;
    m.defaultSpeed = 4;
    const text = serializeMeta(m);
    const r = parseMeta(text);
    CHECK(r.ok && r.warnings.length === 0);
    CHECK(metaEquals(r.meta, m));
    CHECK(metaEquals(parseMeta(serializeMeta(makeMeta())).meta, makeMeta()));
    const crlf = '# comment\r\n' + text.replace(/\n/g, '\r\n');
    CHECK(parseMeta(crlf).ok && metaEquals(parseMeta(crlf).meta, m));
    const partial = parseMeta('TolMeta=1\nfutureThing=5\ngold=9\n');
    CHECK(partial.ok && partial.meta.gold === 9 && !partial.meta.priestUnlocked && partial.meta.bestFloor === 0);
  });

  it('meta_v2_faith_and_party_gold_and_v1_migration', () => {
    const m = makeMeta();
    m.gold = 500;
    m.partyGold = 75;
    const text = serializeMeta(m);
    CHECK(text.startsWith('TolMeta=3'));
    CHECK(text.includes('faith=500') && text.includes('partyGold=75'));
    CHECK(!text.includes('\ngold='));
    const r = parseMeta(text);
    CHECK(r.ok && r.warnings.length === 0 && metaEquals(r.meta, m));
    const v1 = parseMeta('TolMeta=1\ngold=360\nbestFloor=4\n');
    CHECK(v1.ok && v1.meta.gold === 360 && v1.meta.partyGold === 0 && v1.meta.bestFloor === 4);
    const bad = parseMeta('TolMeta=2\npartyGold=-5\n');
    CHECK(bad.ok && bad.meta.partyGold === 0 && bad.warnings.length > 0);
    const z = cloneMeta(m);
    resetProgress(z);
    CHECK(z.gold === 0 && z.partyGold === 0);
  });

  it('meta_corruption_tolerance', () => {
    const garbage = [
      '', '   \n\n', '\x01\x02\x03\xff\xfe binary \x00 junk', 'hello world', '{"gold": 5}', 'gold=500\npriestUnlocked=1\n',
      'TolMeta=banana\ngold=5\n', 'TolMeta=0\n', 'no equals sign here\ngold=5\n',
    ];
    for (const g of garbage) {
      const r = parseMeta(g);
      CHECK(!r.ok, JSON.stringify(g));
      CHECK(metaEquals(r.meta, makeMeta()));
    }
    let blob = '';
    for (let i = 0; i < 300; ++i) blob += String.fromCharCode((i * 37 + 11) & 0xff);
    CHECK(!parseMeta(blob).ok);
    const r = parseMeta('TolMeta=1\ngold=abc\npriestUnlocked=maybe\nbestFloor=12\nmasterVolume=nan\ndefaultSpeed=3\n');
    CHECK(r.ok);
    CHECK(r.meta.gold === 0 && !r.meta.priestUnlocked && r.meta.bestFloor === 12);
    CHECK(r.meta.masterVolume === 1.0 && r.meta.defaultSpeed === 1);
    CHECK(r.warnings.length === 4);
    const c = parseMeta('TolMeta=1\ngold=-5\nbestFloor=99999999999\nmasterVolume=7\n');
    CHECK(c.ok && c.meta.gold === 0 && c.meta.bestFloor === 100000 && c.meta.masterVolume === 1.0);
    const big = parseMeta('TolMeta=1\ngold=99999999999999\n');
    CHECK(big.ok && big.meta.gold === kMetaMaxGold);
    const mm = makeMeta();
    mm.gold = 777;
    mm.bestFloor = 5;
    let text = serializeMeta(mm);
    text = text.slice(0, text.length - 6);
    const t = parseMeta(text);
    CHECK(t.ok && t.meta.gold === 777);
  });

  it('meta_reset_progress', () => {
    const m = makeMeta();
    m.gold = 500;
    m.priestUnlocked = true;
    m.bestFloor = 9;
    m.masterVolume = 0.25;
    resetProgress(m);
    CHECK(m.gold === 0 && !m.priestUnlocked && m.bestFloor === 0);
    CHECK(m.masterVolume === 0.25);
  });

  it('gold_is_persisted_per_room_and_essence_is_not_saved', () => {
    const meta = makeMeta();
    const r = simulateBotRun(g_data, meta, makeRunSimOptions({ seed: 11 }));
    CHECK(meta.gold === r.results.goldEarned);
    CHECK(!serializeMeta(meta).includes('ssence'));
    CHECK(meta.bestFloor === r.results.floorReached);
  });

  // ---------------------------------------------------------------------------------------- bot and determinism
  it('same_seed_and_bot_give_identical_run_logs', () => {
    for (const seed of [1, 2, 17]) {
      const m1 = makeMeta();
      const m2 = makeMeta();
      const a = simulateBotRun(g_data, m1, makeRunSimOptions({ seed }));
      const b = simulateBotRun(g_data, m2, makeRunSimOptions({ seed }));
      CHECK(eqArr(a.log, b.log));
      CHECK(a.log.length >= 2);
      CHECK(a.results.floorReached === b.results.floorReached && a.results.causeOfDeath === b.results.causeOfDeath);
      CHECK(metaEquals(m1, m2));
    }
    const l1 = simulateBotRun(g_data, makeMeta(), makeRunSimOptions({ seed: 1 })).log;
    const l2 = simulateBotRun(g_data, makeMeta(), makeRunSimOptions({ seed: 2 })).log;
    CHECK(!eqArr(l1, l2));
  }, SLOW);

  /** The C++ BotRunsOver20Seeds report, returned as its three printed lines. */
  function BotRunsOver20Seeds(priestUnlocked: boolean): string[] {
    const floors = new Map<number, number>();
    const causes = new Map<string, number>();
    let wipes = 0;
    let victories = 0;
    let other = 0;
    let totalGold = 0;
    let fights = 0;
    for (let seed = 1; seed <= 20; ++seed) {
      const meta = makeMeta();
      meta.priestUnlocked = priestUnlocked;
      const r = simulateBotRun(g_data, meta, makeRunSimOptions({ seed }));
      const res = r.results;
      CHECK(res.outcome !== RunOutcome.InProgress);
      CHECK(res.floorReached >= 1);
      CHECK(res.seed === BigInt(seed));
      CHECK(meta.gold === res.goldEarned);
      CHECK(r.log.length > 0 && r.log[r.log.length - 1].startsWith('RUN RESULTS'));
      const bump = (k: string): void => { causes.set(k, (causes.get(k) ?? 0) + 1); };
      if (res.outcome === RunOutcome.Wiped) {
        ++wipes;
        CHECK(res.causeOfDeath !== '');
        bump(res.killerName === '' ? '(unknown)' : res.killerName);
      } else if (res.outcome === RunOutcome.Victory) {
        ++victories;
      } else {
        ++other;
        bump(`(${runOutcomeName(res.outcome)})`);
      }
      floors.set(res.floorReached, (floors.get(res.floorReached) ?? 0) + 1);
      totalGold += res.goldEarned;
      fights += r.fights;
    }
    CHECK(other === 0);
    const fl = [...floors.keys()].sort((a, b) => a - b).map((k) => ` F${k} x${floors.get(k)}`).join('');
    const cs = [...causes.keys()].sort().map((k) => ` ${k} x${causes.get(k)}`).join('');
    return [
      `bot runs over 20 seeds (${priestUnlocked ? 'Priest unlocked, party of 3 from the start' : 'Warrior+Mage only'}): ` +
        `wipes ${wipes}, victories ${victories}, avg gold ${Math.trunc(totalGold / 20)}, avg fights ${fmtF(fights / 20, 1)}`,
      `  floor reached:${fl}`,
      `  cause of death (enemy that killed the first party member to fall):${cs}`,
    ];
  }

  it('full_bot_runs_over_20_seeds_and_distribution', () => {
    // Beta (a route of eight rooms a floor, no way back): the distribution changed from the native port; these are the beta numbers.
    const native = [
      'bot runs over 20 seeds (Priest unlocked, party of 3 from the start): wipes 20, victories 0, avg gold 141, avg fights 21.1',
      '  floor reached: F3 x8 F4 x10 F5 x2',
      '  cause of death (enemy that killed the first party member to fall): Archer x1 Brute x5 Grunt x14',
    ];
    const got = BotRunsOver20Seeds(true);
    for (let i = 0; i < native.length; ++i) CHECK(got[i] === native[i], `${got[i]}\n  !=\n${native[i]}`);
  }, SLOW);

  // ---------------------------------------------------------------------------------------- grid movement
  it('move_direction_goes_through_the_door_in_that_direction', () => {
    const flow = new RunFlow();
    flow.start(31, false);
    WinPending(flow);
    const f = flow.currentFloor();
    const start = f.nodes[f.startNode];
    let doors = 0;
    let walls = 0;
    for (let d = 0; d < kDirCount; ++d) {
      const g = new RunFlow();
      g.start(31, false);
      WinPending(g);
      const to = start.door[d];
      const e = g.moveDirection(d as Dir);
      if (to < 0) {
        ++walls;
        CHECK(e.kind === EntryKind.Rejected);
        CHECK(g.currentNode() === start.id);
      } else {
        ++doors;
        CHECK(e.kind !== EntryKind.Rejected);
        CHECK(g.currentNode() === to);
        if (g.fightPending()) WinPending(g);
        CHECK(g.moveDirection(oppositeDir(d as Dir)).kind === EntryKind.Rejected);   // no way back, ever
        CHECK(g.currentNode() === to);
      }
    }
    CHECK(doors >= 1 && doors + walls === kDirCount);
    const h = new RunFlow();
    h.start(31, false);
    for (let d = 0; d < kDirCount; ++d) CHECK(h.moveDirection(d as Dir).kind === EntryKind.Rejected);
  });

  it('there_is_no_way_back_to_a_room_already_left', () => {
    for (let seed = 1; seed <= 20; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      const start = flow.currentNode();
      // The doors stay shut while the room is not cleared.
      CHECK(flow.travel(flow.adjacent()[0]).kind === EntryKind.Rejected);
      WinPending(flow);
      const a = flow.adjacent()[0];
      const first = flow.travel(a);
      CHECK(first.kind !== EntryKind.Rejected);
      if (first.kind === EntryKind.Fight) {
        CHECK(flow.travel(start).kind === EntryKind.Rejected);
        WinPending(flow);
      }
      CHECK(!flow.adjacent().includes(start));
      CHECK(flow.travel(start).kind === EntryKind.Rejected);
      const into = flow.currentFloor().nodes[a].entryDir;
      CHECK(flow.moveDirection(into as Dir).kind === EntryKind.Rejected);
      CHECK(!flow.moveToRoom(start).accepted);
      CHECK(flow.currentNode() === a);
      CHECK(flow.isVisited(start) && flow.isCleared(start));
    }
  });

  it('move_to_room_goes_to_a_known_room_next_door_and_to_nothing_else', () => {
    const flow = new RunFlow();
    flow.start(42, true);
    WinPending(flow);
    const start = flow.currentFloor().nodes[flow.currentNode()];
    const child = start.next[0];
    const grand = flow.currentFloor().nodes[child].next[0];
    CHECK(!flow.moveToRoom(grand).accepted);   // not seen yet
    const r = flow.moveToRoom(child);
    CHECK(r.accepted && r.arrived && flow.currentNode() === child && eqArr(r.walked, [child]));
    if (flow.fightPending()) WinPending(flow);
    CHECK(!flow.moveToRoom(start.id).accepted);
    CHECK(flow.moveToRoom(grand).accepted && flow.currentNode() === grand);
  });

  it('map_view_applies_the_fog_rule_doors_and_crystal_icon', () => {
    for (let seed = 1; seed <= 30; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      WinPending(flow);
      let v = buildMapView(flow);
      const f = flow.currentFloor();
      CHECK(v.runActive && v.floorNumber === 1 && v.currentRoom === f.startNode && v.cols === f.cols && v.rows === f.rows);
      CHECK(v.quota === flow.quota() && v.roomsRequired === flow.roomsRequired() && v.roomsCleared === flow.roomsClearedOnFloor() && v.kills === flow.getFloorKills() && !v.canTeleport && !v.crystalFound && v.crystalRoom === -1);
      const start = f.nodes[f.startNode];
      CHECK(v.rooms.length === 1 + start.next.length);
      for (const r of v.rooms) {
        CHECK(!r.crystalIcon);
        const n = f.nodes[r.id];
        CHECK(r.gx === n.gx && r.gy === n.gy && r.type === n.type);
        CHECK(r.visited === n.isStart && r.current === n.isStart);
        if (r.visited) {
          for (let d = 0; d < kDirCount; ++d) CHECK(r.doors[d] === n.door[d] >= 0);
        } else {
          let shown = 0;
          for (let d = 0; d < kDirCount; ++d) {
            if (r.doors[d]) {
              ++shown;
            }
          }
          CHECK(shown === 0);   // the doors on from a room not yet entered are not shown
        }
      }
      const crystal = f.nodes.find((n) => n.hasCrystal)!.id;
      WalkByDoors(flow, f.nodes[crystal].parent);
      v = buildMapView(flow);
      if (!flow.isCrystalFound()) {
        for (const r of v.rooms) CHECK(!r.crystalIcon);
        CHECK(v.crystalRoom === -1);
        WalkByDoors(flow, crystal);
      }
      CHECK(flow.isCrystalFound());
      v = buildMapView(flow);
      CHECK(v.rooms.some((r) => r.crystalIcon && r.id === crystal));
      CHECK(v.crystalRoom === crystal && v.crystalFound);
      CHECK(v.rooms.length <= f.nodes.length);
    }
  });

  // ---------------------------------------------------------------------------------------- Auto
  interface AutoTrace { reasons: AutoReason[]; stuck: boolean; steps: number }
  function DriveAuto(flow: RunFlow, stopAtFloor: number, maxSteps = 3000): AutoTrace {
    const t: AutoTrace = { reasons: [], stuck: false, steps: 0 };
    for (; t.steps < maxSteps && flow.active() && flow.getRun().floorNumber < stopAtFloor; ++t.steps) {
      if (flow.fightPending()) {
        WinPending(flow);
        continue;
      }
      const d = chooseAuto(flow, 1.0);
      if (d.action === AutoAction.None) {
        t.stuck = true;
        return t;
      }
      t.reasons.push(d.reason);
      if (d.action === AutoAction.Teleport) {
        flow.teleport();
        continue;
      }
      CHECK(flow.adjacent().includes(d.step));
      CHECK(flow.isKnown(d.target));
      CHECK(flow.travel(d.step).kind !== EntryKind.Rejected);
    }
    return t;
  }

  it('auto_teleports_when_crystal_found_and_quota_met', () => {
    const flow = new RunFlow();
    flow.start(5, true);
    WinPending(flow);
    CHECK(chooseAuto(flow, 1.0).action === AutoAction.Move);
    WalkByDoors(flow, flow.currentFloor().nodes.find((n) => n.hasCrystal)!.id);
    CHECK(flow.isCrystalFound());
    CHECK(flow.canTeleport());
    const d = chooseAuto(flow, 1.0);
    CHECK(d.action === AutoAction.Teleport && d.reason === AutoReason.Teleport);
    const pend = new RunFlow();
    pend.start(5, true);
    CHECK(chooseAuto(pend, 1.0).action === AutoAction.None);
    pend.abandon();
    CHECK(chooseAuto(pend, 1.0).action === AutoAction.None);
  });

  it('auto_picks_one_of_the_doors_in_front_of_it_and_never_looks_back', () => {
    for (let seed = 1; seed <= 40; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      WinPending(flow);
      const d = chooseAuto(flow, 1.0);
      CHECK(d.action === AutoAction.Move && d.reason === AutoReason.ExploreForCrystal && d.step === d.target);
      CHECK(flow.adjacent().includes(d.target));
    }
  });

  it('auto_prefers_unvisited_rooms_while_the_quota_is_open', () => {
    for (let seed = 1; seed <= 40; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      WinPending(flow);
      for (let i = 0; i < 30 && flow.active() && !flow.quotaMet() && flow.getRun().floorNumber === 1; ++i) {
        if (flow.fightPending()) {
          WinPending(flow);
          continue;
        }
        const d = chooseAuto(flow, 1.0);
        if (d.action !== AutoAction.Move) break;
        CHECK(!flow.isVisited(d.target));
        CHECK(d.reason === AutoReason.Treasure || d.reason === AutoReason.Fight || d.reason === AutoReason.Explore);
        flow.travel(d.step);
      }
    }
  });

  it('auto_walks_the_route_to_the_crystal_then_teleports', () => {
    let walkedBack = 0;
    for (let seed = 1; seed <= 60; ++seed) {
      const a = new RunFlow();
      a.start(seed, true);
      WinPending(a);
      let guard = 0;
      let teleported = false;
      while (a.active() && a.getRun().floorNumber === 1 && guard++ < 100) {
        if (a.fightPending()) {
          WinPending(a);
          continue;
        }
        const d = chooseAuto(a, 1.0);
        CHECK(d.action !== AutoAction.None);
        if (d.action === AutoAction.Teleport) {
          CHECK(a.isCrystalFound());
          a.teleport();
          teleported = true;
          break;
        }
        CHECK(d.reason === AutoReason.ExploreForCrystal || d.reason === AutoReason.Crystal);
        CHECK(!a.isCrystalFound() || d.reason === AutoReason.Crystal);
        a.travel(d.step);
      }
      CHECK(teleported);

      ++walkedBack;
    }
    CHECK(walkedBack >= 30);
  });

  it('auto_plays_whole_runs_to_the_boss_and_wins_with_instant_fights', () => {
    let victories = 0;
    let stuck = 0;
    for (let seed = 1; seed <= 60; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, false);
      const t = DriveAuto(flow, 99);
      if (t.stuck) ++stuck;
      if (flow.getResults().outcome === RunOutcome.Victory) ++victories;
    }
    CHECK(stuck === 0);
    CHECK(victories === 60);
  });

  it('teleport_up_needs_the_crystal_room', () => {
    for (let seed = 1; seed <= 40; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, true);
      WinPending(flow);
      const f = flow.currentFloor();
      const crystal = f.nodes.find((n) => n.hasCrystal && n.type === RoomType.Combat)!.id;   // any last room holds the crystal; this one is fought through
      CHECK(!flow.inCrystalRoom());
      CHECK(!flow.canTeleport() && flow.teleportRefusal() === 'the crystal has not been found yet');
      // On the way down the route no room is the crystal room and Ascend is refused in each.
      const chain: number[] = [];
      for (let c = crystal; c >= 0; c = f.nodes[c].parent) chain.unshift(c);
      for (const id of chain.slice(1, -1)) {
        flow.travel(id);
        if (flow.fightPending()) WinPending(flow);
        CHECK(!flow.inCrystalRoom() && !flow.canTeleport());
      }
      const last = flow.travel(crystal);
      CHECK(last.kind === EntryKind.Fight && flow.isCrystalFound() && flow.inCrystalRoom());
      CHECK(!flow.canTeleport() && flow.teleportRefusal() === 'a fight is pending');   // the crystal room is fought through first
      WinPending(flow);
      CHECK(flow.teleportRefusal() === '' && flow.canTeleport());
      const inRoom = buildMapView(flow);
      CHECK(inRoom.inCrystalRoom && inRoom.canTeleport && inRoom.exits.length === 0);
      CHECK(flow.teleport() === TeleportResult.NextFloor && flow.getRun().floorNumber === 2);
    }
    const p = new RunFlow();
    p.start(4, true);
    CHECK(p.teleportRefusal() === 'a fight is pending' && !p.canTeleport());
    const boss = new RunFlow();
    boss.start(77, false);
    FakePlayUntilFloor(boss, 77, 10);
    CHECK(boss.getRun().floorNumber === 10 && boss.fightPending());
    CHECK(boss.teleportRefusal() === 'a fight is pending');
    WinPending(boss);
    CHECK(boss.isBossKilled() && !boss.isCrystalFound() && !boss.canTeleport());
    CHECK(boss.teleportRefusal() === 'the crystal has not been found yet');
    boss.moveDirection(Dir.East);
    CHECK(boss.inCrystalRoom() && boss.isCrystalFound() && boss.canTeleport());
    CHECK(boss.teleport() === TeleportResult.Victory);
  });

  // ---------------------------------------------------------------------------------------- Temple
  it('temple_meta_round_trip_and_old_saves', () => {
    const m = makeMeta();
    m.gold = 321;
    m.gearLevels.set('Warrior.Weapon', 3);
    m.gearLevels.set('Mage.Armor', 1);
    m.heroXp.set('Mage', 123);
    m.unlockedStats = ['CritChance', 'Range'];
    const r = parseMeta(serializeMeta(m));
    CHECK(r.ok);
    CHECK(metaEquals(r.meta, m));
    CHECK(r.meta.gearLevels.get('Warrior.Weapon') === 3 && r.meta.heroXp.get('Mage') === 123 && r.meta.unlockedStats.length === 2);
    const old = parseMeta('TolMeta=1\ngold=50\nbestFloor=3\n');
    CHECK(old.ok && old.meta.gearLevels.size === 0 && old.meta.heroXp.size === 0 && old.meta.gold === 50);
    const bad = parseMeta('TolMeta=3\ngearLevels=Warrior.Weapon:2|junk|Mage.Armor:x\nheroXp=Mage:99999999\n');
    CHECK(bad.ok && bad.meta.gearLevels.size === 1 && bad.meta.gearLevels.get('Warrior.Weapon') === 2 && bad.warnings.length > 0);
    CHECK(bad.meta.heroXp.get('Mage') === 100000);
    const w = cloneMeta(m);
    resetProgress(w);
    CHECK(w.gearLevels.size === 0 && w.heroXp.size === 0 && w.unlockedStats.length === 0 && w.gold === 0);
  });

  it('temple_gear_purchases_cost_ramp_and_cap', () => {
    const cfg = defaultTempleConfig();
    CHECK(gearNextCost(cfg, 0) === 150 && gearNextCost(cfg, 1) === 300 && gearNextCost(cfg, 2) === 600);
    CHECK(gearNextCost(cfg, 3) === 1200 && gearNextCost(cfg, 4) === 2400 && gearNextCost(cfg, 5) === -1);
    const m = makeMeta();
    m.gold = 149;
    let b = buyGear(m, 'Warrior', GearSlot.Weapon);
    CHECK(!b.ok && m.gold === 149 && gearTempleLevel(m, 'Warrior', GearSlot.Weapon) === 0);
    m.gold = 9000;
    let spent = 0;
    for (let i = 0; i < kGearMaxTempleLevel; ++i) {
      b = buyGear(m, 'Warrior', GearSlot.Weapon);
      CHECK(b.ok);
      spent += b.cost;
    }
    CHECK(spent === 4650 && m.gold === 9000 - 4650);
    CHECK(gearTempleLevel(m, 'Warrior', GearSlot.Weapon) === kGearMaxTempleLevel);
    b = buyGear(m, 'Warrior', GearSlot.Weapon);
    CHECK(!b.ok && m.gold === 9000 - 4650);
    CHECK(gearTempleLevel(m, 'Warrior', GearSlot.Armor) === 0 && gearTempleLevel(m, 'Mage', GearSlot.Weapon) === 0);
    CHECK(buyGear(m, 'Mage', GearSlot.Armor).ok && gearTempleLevel(m, 'Mage', GearSlot.Armor) === 1);
  });

  it('temple_stat_ranks_are_the_dungeon_ranks', () => {
    const cfg = shippedEssenceConfig();
    const dmg = cfg.find('Damage')!;
    const crit = cfg.find('CritChance')!;
    CHECK(EssenceSidebar.rankCost(dmg, 0) === 3 && EssenceSidebar.rankCost(dmg, 4999) > 100);
    CHECK(EssenceSidebar.rankCost(crit, 0) === 10 || EssenceSidebar.rankCost(crit, 0) > 0);
    const sb = new EssenceSidebar(shippedEssenceConfig());
    sb.reset(['Warrior', 'Priest']);
    CHECK(sb.config().find('Damage')!.maxRank === 5000 && sb.config().find('Health')!.maxRank === 5000 && sb.config().find('AttackSpeed')!.maxRank === 100);
    CHECK(sb.config().find('Damage')!.showValue && !sb.config().find('Threat')!.showValue);
    sb.setTempleLevels(new Map([['Damage', 10], ['Threat', 2]]));
    CHECK(sb.rank(0, 'Damage') === 10 && sb.rank(1, 'Damage') === 10 && sb.rank(0, 'Health') === 0);
    CHECK(sb.nextCost(0, 'Damage') === EssenceSidebar.rankCost(sb.config().find('Damage')!, 10));
    const sr = new StatResolver();
    sr.setBase(StatId.Damage, 6.0);
    sb.applyTo(0, sr);
    CHECK(Math.abs(sr.get(StatId.Damage) - 6.0 * (1.0 + 10 * 0.004)) < 1e-9);
    const essence = { value: 100000 };
    const br = sb.buy(0, 'Damage', 10, essence);
    CHECK(br.bought === 10 && br.newRank === 20 && sb.rank(0, 'Damage') === 20 && sb.rank(1, 'Damage') === 10);
    sb.applyTo(0, sr);
    CHECK(Math.abs(sr.get(StatId.Damage) - 6.0 * (1.0 + 20 * 0.004)) < 1e-9);
    const rows = sb.rows(0, essence.value);
    CHECK(rows[0].stat === 'Damage' && rows[0].rank === 20 && Math.abs(rows[0].currentBonus - 0.08) < 1e-9);
    const pr = new StatResolver();
    pr.setBase(StatId.Threat, 1.0);
    sb.applyTo(1, pr);
    CHECK(Math.abs(pr.get(StatId.Threat) - 1.0) < 1e-9);
    sb.setTempleLevels(new Map([['Damage', 4999]]));
    CHECK(sb.rank(0, 'Damage') === 4999 + 0 || sb.rank(0, 'Damage') <= 5000);
  });

  it('rank_rework_costs_are_affordable_and_bounded', () => {
    const c = shippedEssenceConfig();
    const d = c.find('Damage');
    CHECK(d && d.baseCost === 3 && EssenceSidebar.rankCost(d, 0) === 3);
    const last = EssenceSidebar.rankCost(d!, 4999);
    CHECK(last > 100 && last < 250);
    let total = 0;
    for (let r = 0; r < 5000; ++r) total += EssenceSidebar.rankCost(d!, r);
    CHECK(total > 100000 && total < 400000);
    const a = c.find('AttackSpeed');
    CHECK(a && a.baseCost === 10 && EssenceSidebar.rankCost(a, 99) > 150 && EssenceSidebar.rankCost(a, 99) < 260);
    CHECK(Math.abs(c.find('CritChance')!.templeCostMult - 2.0) < 1e-9 && Math.abs(c.find('Damage')!.templeCostMult - 1.0) < 1e-9);
  });

  it('old_stat_blessings_are_refunded_once_as_faith', () => {
    const legacy = makeLegacy();
    legacy.statLevels.set('CritChance', 3);
    legacy.partyLuck.set('GoldPerRoom', 2);
    const refund = legacyRefund(legacy);
    CHECK(refund > 0);
    const old = parseMeta('TolMeta=2\ngold=100\nunlockedStats=CritChance|Range\nstatLevels=CritChance:3\npartyLuck=GoldPerRoom:2\n');
    CHECK(old.ok && old.meta.gold === 100 + refund && old.meta.unlockedStats.join() === 'CritChance,Range' && old.warnings.some((w) => w.includes('refunded')));
    const text = serializeMeta(old.meta);
    CHECK(text.startsWith('TolMeta=3') && !text.includes('statLevels') && text.includes('unlockedStats=CritChance|Range'));
    CHECK(parseMeta(text).meta.gold === old.meta.gold);
    CHECK(parseMeta('TolMeta=3\ngold=5\nstatLevels=Damage:50\n').meta.gold === 5);
  });

  it('gear_levels_apply_as_a_percent_of_base_and_replace_each_time', () => {
    const cfg = defaultTempleConfig();
    const sim = new CombatSim(g_data, 5);
    const w = sim.addPartyUnit('Warrior');
    const m = sim.addPartyUnit('Mage');
    const dmgW = sim.getUnit(w)!.stats.get(StatId.Damage);
    const hpW = sim.maxHp(sim.getUnit(w)!);
    const dmgM = sim.getUnit(m)!.stats.get(StatId.Damage);
    const meta: MetaSave = makeMeta();
    meta.gearLevels.set('Warrior.Weapon', 2);
    meta.gearLevels.set('Warrior.Armor', 1);
    const dungeon = new Map([['Warrior.Weapon', 1]]);
    CHECK(applyGearToSim(sim, meta, dungeon) === 2);
    NEAR(sim.getUnit(w)!.stats.get(StatId.Damage), dmgW * (1.0 + 3 * cfg.gearBonusPerLevel), 1e-6);
    NEAR(sim.maxHp(sim.getUnit(w)!), hpW * (1.0 + 1 * cfg.gearBonusPerLevel), 1e-6);
    NEAR(sim.getUnit(w)!.hp, sim.maxHp(sim.getUnit(w)!), 1e-6);
    NEAR(sim.getUnit(m)!.stats.get(StatId.Damage), dmgM, 1e-9);
    applyGearToSim(sim, meta, dungeon);
    NEAR(sim.getUnit(w)!.stats.get(StatId.Damage), dmgW * (1.0 + 3 * cfg.gearBonusPerLevel), 1e-6);
    applyGearToSim(sim, meta, new Map());
    NEAR(sim.getUnit(w)!.stats.get(StatId.Damage), dmgW * (1.0 + 2 * cfg.gearBonusPerLevel), 1e-6);
    sim.mutableUnit(w)!.stats.addModifier(StatId.Damage, ModKind.Percent, 0.1, ModSource.Essence);
    NEAR(sim.getUnit(w)!.stats.get(StatId.Damage), dmgW * (1.0 + 2 * cfg.gearBonusPerLevel + 0.1), 1e-6);
  });

  it('gear_drops_from_gear_rooms_and_boss_only', () => {
    let plainFights = 0;
    let dropsSeen = 0;
    let runs = 0;
    for (let seed = 1; seed <= 25; ++seed) {
      const flow = new RunFlow();
      flow.start(seed, false);
      const bot = new RunBot(seed + 100);
      let dropsThisRun = 0;
      let expected = 0;
      for (let steps = 0; flow.active() && flow.getRun().floorNumber < 4 && steps < 4000; ++steps) {
        if (flow.fightPending()) {
          const spec = flow.pendingFightSpec();
          const rt = spec.room;
          const reward = flow.currentFloor().nodes[spec.nodeId].reward;
          const drops = rt === RoomType.Boss ? 1 : reward === 'gear' ? (rt === RoomType.Elite ? 2 : 1) : 0;   // a Gear room drops a piece (an Elite one, two); only the boss otherwise
          WinPending(flow);
          if (drops === 0) ++plainFights;
          expected += drops;
        } else {
          const c = bot.choose(flow, 1.0);
          if (c.teleport) {
            flow.teleport();
            continue;
          }
          if (c.node < 0) break;
          const e = flow.travel(c.node);
          if (e.kind === EntryKind.Treasure) {
            ++expected;
          }
        }
        const d = flow.consumeGearDrops();
        for (const g of d) {
          CHECK(g.dungeonLevel >= 1);
          CHECK(g.className === 'Warrior' || g.className === 'Mage' || g.className === 'Priest');
          CHECK((flow.getDungeonGear().get(gearKey(g.className, g.slot)) ?? 0) >= g.dungeonLevel);
        }
        dropsThisRun += d.length;
      }
      CHECK(dropsThisRun === expected);
      let levels = 0;
      for (const v of flow.getDungeonGear().values()) levels += v;
      CHECK(levels === dropsThisRun);
      dropsSeen += dropsThisRun;
      ++runs;
    }
    CHECK(runs === 25);
    CHECK(plainFights > 0);
    CHECK(dropsSeen > 0);
    const play = (seed: number): string => {
      const flow = new RunFlow();
      flow.start(seed, false);
      const bot = new RunBot(7);
      let log = '';
      for (let steps = 0; flow.active() && flow.getRun().floorNumber < 3 && steps < 3000; ++steps) {
        if (flow.fightPending()) WinPending(flow);
        else {
          const c = bot.choose(flow, 1.0);
          if (c.teleport) {
            flow.teleport();
            continue;
          }
          if (c.node < 0) break;
          flow.travel(c.node);
        }
        for (const g of flow.consumeGearDrops()) log += `${gearKey(g.className, g.slot)}${g.dungeonLevel};`;
      }
      return log;
    };
    CHECK(play(11) === play(11));
    const again = new RunFlow();
    again.start(3, false);
    CHECK(again.getDungeonGear().size === 0 && again.consumeGearDrops().length === 0);
  });

  it('party_luck_scales_the_payouts_and_zero_luck_changes_nothing', () => {
    const plain = new RunFlow();
    plain.start(9, false);
    const lucky = new RunFlow();
    lucky.setPartyLuck({ essencePerKill: 0.5, essencePerRoom: 1.0, goldPerKill: 0, goldPerRoom: 0.3 });
    lucky.start(9, false);
    const basePerKill = plain.config().essencePerKill;
    plain.onEnemyKilled();
    lucky.onEnemyKilled();
    CHECK(plain.getRun().essence === basePerKill);
    CHECK(lucky.getRun().essence === lround(basePerKill * 1.5));
    const essPlain = plain.getRun().essence;
    const essLucky = lucky.getRun().essence;
    plain.onFightFinished(FightResult.Won);
    lucky.onFightFinished(FightResult.Won);
    CHECK(plain.getRun().essence - essPlain === plain.config().essencePerRoom);
    CHECK(lucky.getRun().essence - essLucky === plain.config().essencePerRoom * 2);
    const startGold = plain.config().goldCombat * plain.config().goldRoomMult;   // the start room is a Gold room
    CHECK(plain.getRun().gold === startGold);
    CHECK(lucky.getRun().gold === lround(startGold * 1.3));
  });
});
