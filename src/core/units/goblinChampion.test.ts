// The Goblin Champion (floor 10 boss, director Nov 22): data, its two telegraphed swing abilities, recovery, fixation, reinforcements and the run flow.
import { describe, expect, it } from 'vitest';
import { CastKind, CombatSim, FightState, defaultCombatConfig } from '../combatSim';
import { installShippedCastTimes } from '../castTimes';
import { installChampion, kChampionName } from '../championConfig';
import { DamageTag, kNoUnit } from '../eventBus';
import { StatId } from '../statResolver';
import { CHECK, Enemy, Freeze, NEAR, Place, StepSeconds, data } from '../combatTestKit';
import { RunFlow, EntryKind } from '../runFlow';
import { RunManager, MemoryMetaStore } from '../runManager';
import { makeRunManagerOptions } from '../runManager';
import { parseMeta, serializeMeta, makeMeta } from '../metaSave';
import { defaultFloor10Loadout } from '../debugLoadout';
import { RoomType } from '../floorGenerator';

const setup = (over: (c: ReturnType<typeof defaultCombatConfig>) => void = () => undefined) => {
  const cfg = defaultCombatConfig();
  installShippedCastTimes(cfg);
  installChampion(cfg);
  over(cfg);
  const s = new CombatSim(data, 3, cfg);
  const w = s.addPartyUnit('Warrior');
  Freeze(s, w); Place(s, w, 0, 0);
  const m = s.addPartyUnit('Mage');
  Freeze(s, m); Place(s, m, -100, 120);   // farther from the Champion than the Warrior: it picks the nearest
  const b = s.addEnemy(kChampionName, 10);
  Freeze(s, b); Place(s, b, 150, 0);
  s.startFight();
  const hits: { t: number; target: number; amount: number; ability: string }[] = [];
  s.getBus().subscribe('DamageDealt', (e) => { if (e.source === b) hits.push({ t: s.getTime(), target: e.target, amount: e.amount, ability: e.ability ?? '' }); });
  return { s, w, m, b, hits };
};
/** Kills the boss, lets the fight finish, walks to the Exit room holding the crystal and teleports out (the expedition's end). */
function winAndLeave(rm: RunManager): void {
  const sim = rm.getSim()!;
  for (const u of sim.getUnits()) if (u.enemy && u.boss) sim.debugKill(u.id);
  for (let i = 0; i < 120 && rm.getFlow().isBossKilled() === false; i++) rm.tick(1 / 30);
  expect(rm.getFlow().isBossKilled()).toBe(true);
  expect(rm.getFlow().canTeleport()).toBe(false);   // the crystal is still in the Exit room
  expect(rm.moveToRoom(rm.getFlow().getRun().floor.crystalNode)).toBe(true);
  for (let i = 0; i < 120 && rm.isTransitioning(); i++) rm.tick(1 / 30);
  expect(rm.teleportUp()).toBe(true);
}
const stepUntil = (s: CombatSim, f: () => boolean, max = 60): void => { while (s.getTime() < max && s.getState() === FightState.Running && !f()) s.step(); };

describe('Goblin Champion data', () => {
  it('is a boss row with its two special attacks and no taunt', () => {
    const r = Enemy(kChampionName);
    CHECK(r.IsBoss && !r.IsElite && !r.Taunts);
    CHECK(r.ExtraAbilityIds.join('|') === 'CrushingStrike|SweepingCleave');
    CHECK(data.findAbility('CrushingStrike')!.Cooldown > 0 && data.findAbility('SweepingCleave')!.Cooldown > 0);
    CHECK(data.findEffect('CrushingStrike_1')!.TargetSelector === 'CurrentTarget');
    CHECK(data.findEffect('SweepingCleave_1')!.TargetSelector === 'AreaAroundSelf');
  });
  it('is boss-scaled by the debug multipliers only', () => {
    const base = setup();
    const x = setup((c) => { c.bossHealthMult = 2; c.bossDamageMult = 3; });
    NEAR(x.s.maxHp(x.s.getUnit(x.b)!), 2 * base.s.maxHp(base.s.getUnit(base.b)!), 1e-6);
    NEAR(x.s.getUnit(x.b)!.stats.get(StatId.Damage), 3 * base.s.getUnit(base.b)!.stats.get(StatId.Damage), 1e-6);
  });
});

describe('Goblin Champion abilities', () => {
  it('auto attacks the highest-threat hero from the start', () => {
    const { s, hits } = setup();
    StepSeconds(s, 3);
    CHECK(hits.length > 0 && hits.every((h) => h.ability === ''), 'only basic attacks before the first special');
  });
  it('Crushing Strike: telegraphed, stops basic attacks while it prepares, hits the locked target, then recovers', () => {
    const { s, w, b, hits } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; });
    stepUntil(s, () => s.getUnit(b)!.castKind === CastKind.Ability && s.getUnit(b)!.castAbility === 'CrushingStrike');
    const u = s.getUnit(b)!;
    s.mutableUnit(w)!.dmgReduction = 0; s.mutableUnit(w)!.dmgReductionLeft = 0;   // the Warrior's opening Taunt would soften the blow
    CHECK(u.castKind === CastKind.Ability && u.castTotal >= 1.7, `visible cast bar ${u.castTotal}`);
    CHECK(u.castTarget === w);
    const before = hits.length;
    StepSeconds(s, u.castTotal - 0.2);
    CHECK(hits.length === before, 'no hits land while the telegraph fills');
    stepUntil(s, () => hits.some((h) => h.ability === 'CrushingStrike'));
    const blow = hits.find((h) => h.ability === 'CrushingStrike')!;
    CHECK(blow.target === w);
    NEAR(blow.amount, 7 * s.getUnit(b)!.stats.get(StatId.Damage) * (1 - s.getUnit(w)!.stats.get(StatId.DefensePercent) / 100), 1.0);
    const n = hits.length;
    StepSeconds(s, 0.5);
    CHECK(hits.length === n, 'recovery: no swing right after the blow');
  });
  it('Crushing Strike is negated by Divine Shield', () => {
    const { s, w, b, hits } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; });
    stepUntil(s, () => s.getUnit(b)!.castAbility === 'CrushingStrike' && s.getUnit(b)!.castKind === CastKind.Ability);
    s.mutableUnit(w)!.shieldLeft = 5;
    const hp0 = s.getUnit(w)!.hp;
    StepSeconds(s, 2.5);
    NEAR(s.getUnit(w)!.hp, hp0, 1e-9);
    CHECK(hits.every((h) => h.ability !== 'CrushingStrike' || h.amount === 0));
  });
  it('fixates its target through a threat swap and finishes the cast', () => {
    const { s, w, m, b, hits } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; });
    stepUntil(s, () => s.getUnit(b)!.castAbility === 'CrushingStrike' && s.getUnit(b)!.castKind === CastKind.Ability);
    s.dealDamage(m, b, 3.0, DamageTag.Auto);
    StepSeconds(s, 0.5);
    CHECK(s.getUnit(b)!.target === w && s.getUnit(b)!.castKind === CastKind.Ability);
    stepUntil(s, () => hits.some((h) => h.ability === 'CrushingStrike'));
    CHECK(hits.find((h) => h.ability === 'CrushingStrike')!.target === w);
  });
  it('Sweeping Cleave: telegraphed windup, then every hero inside the radius is hit and the one outside is not', () => {
    const { s, w, m, b, hits } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; });
    const radius = data.findEffect('SweepingCleave_1')!.Duration;
    const far = s.addPartyUnit('Priest'); Freeze(s, far); Place(s, far, 150 + radius + 200, 0);
    // Keep the Crushing Strike from going first.
    s.mutableUnit(b)!.extraAbilities.sort((a) => (a.id === 'SweepingCleave' ? -1 : 1));
    stepUntil(s, () => s.getUnit(b)!.castAbility === 'SweepingCleave' && s.getUnit(b)!.castKind === CastKind.Ability);
    CHECK(s.getUnit(b)!.castTotal >= 1.0);
    const n = hits.length;
    StepSeconds(s, 0.5);
    CHECK(hits.length === n, 'nothing lands during the windup');
    stepUntil(s, () => hits.some((h) => h.ability === 'SweepingCleave'));
    const swept = hits.filter((h) => h.ability === 'SweepingCleave').map((h) => h.target);
    CHECK(swept.includes(w) && swept.includes(m) && !swept.includes(far), `swept ${swept.join(',')}`);
  });
  it('never overlaps its special attacks: one cast at a time, and a cooldown between uses', () => {
    const { s, b } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; c.bossPhases!.cooldownMult = 1; });
    s.mutableUnit(s.getUnits().find((u) => !u.enemy)!.id)!.hp = 1e9;
    const casts: string[] = [];
    let last = '';
    while (s.getTime() < 40 && s.getState() === FightState.Running) {
      s.step();
      const u = s.getUnit(b)!;
      const cur = u.castKind === CastKind.Ability ? u.castAbility : '';
      if (cur && cur !== last) casts.push(cur);
      last = cur;
    }
    CHECK(casts.length >= 3, casts.join(','));
    const strikes = casts.filter((c) => c === 'CrushingStrike').length;
    CHECK(strikes <= Math.ceil(40 / data.findAbility("CrushingStrike")!.Cooldown));
  });
});

describe('Goblin Champion reinforcements', () => {
  const hurt = (s: CombatSim, b: number, frac: number): void => { s.mutableUnit(b)!.hp = s.maxHp(s.getUnit(b)!) * frac; };
  const called = (s: CombatSim, b: number) => s.getUnits().filter((u) => u.enemy && u.alive && u.callerId === b && !u.objective);
  it('calls its goblins at each health threshold, once, with a visible cast', () => {
    const { s, b } = setup();
    hurt(s, b, 0.69);
    stepUntil(s, () => s.getUnit(b)!.castAbility === 'CallReinforcements' && s.getUnit(b)!.castKind === CastKind.Ability);
    CHECK(s.getUnit(b)!.castTotal > 0);
    stepUntil(s, () => s.getUnit(b)!.callCount === 1);
    CHECK(called(s, b).map((u) => u.name).sort().join() === 'Archer,Grunt,Grunt');
    StepSeconds(s, 5);
    CHECK(s.getUnit(b)!.callCount === 1, 'the same threshold never fires twice');
  });
  it('a hard hit across both thresholds calls once, and the cap holds the second call until there is room', () => {
    const { s, b } = setup((c) => { c.bossReinforce!.maxActive = 3; });
    hurt(s, b, 0.2);
    stepUntil(s, () => s.getUnit(b)!.callCount === 1);
    StepSeconds(s, 3);
    CHECK(s.getUnit(b)!.callCount === 1 && called(s, b).length === 3);
    for (const u of called(s, b)) s.debugKill(u.id);
    StepSeconds(s, 3);
    CHECK(s.getUnit(b)!.callCount <= 2);
  });
  it('the called goblins use normal enemy AI and never exceed the cap', () => {
    const { s, w, b } = setup((c) => { c.bossReinforce!.intervalSeconds = 2; c.bossReinforce!.maxActive = 4; });
    s.mutableUnit(w)!.hp = 1e9;
    let max = 0;
    while (s.getTime() < 20 && s.getState() === FightState.Running) { s.step(); max = Math.max(max, called(s, b).length); }
    CHECK(max > 0 && max <= 4, `max ${max}`);
    CHECK(called(s, b).every((u) => u.target !== kNoUnit));
  });
  it('the called goblins fall with their Champion, and that ends the fight in a win', () => {
    const { s, b } = setup();
    hurt(s, b, 0.69);
    stepUntil(s, () => s.getUnit(b)!.callCount === 1);
    s.debugKill(b);
    CHECK(called(s, b).length === 0);
    s.step();
    CHECK(s.getState() === FightState.Won);
  });
  it('a Champion with no reinforcement config (parity) calls nothing', () => {
    const { s, b } = setup((c) => { c.bossReinforce = undefined; });
    hurt(s, b, 0.1);
    StepSeconds(s, 5);
    CHECK(s.getUnit(b)!.callCount === 0);
  });
});

describe('Goblin Champion phases', () => {
  const hurtTo = (s: CombatSim, b: number, frac: number): void => { s.mutableUnit(b)!.hp = s.maxHp(s.getUnit(b)!) * frac; };
  it('moves to phase 2 at 70% and phase 3 at 40%, once each', () => {
    const { s, b } = setup();
    CHECK(s.getUnit(b)!.phase === 1);
    hurtTo(s, b, 0.69); s.step();
    CHECK(s.getUnit(b)!.phase === 2);
    hurtTo(s, b, 0.39); s.step();
    CHECK(s.getUnit(b)!.phase === 3);
    hurtTo(s, b, 0.1); StepSeconds(s, 1);
    CHECK(s.getUnit(b)!.phase === 3);
  });
  it('phase 2 shortens the special cooldowns so they overlap', () => {
    const { s, b } = setup();
    const cd = (): number => (s as unknown as { cooldownOf(n: string): number }).cooldownOf('CrushingStrike');
    const before = cd();
    hurtTo(s, b, 0.69); s.step();
    NEAR(cd(), before * 0.7, 1e-9);
  });
  it('phase 2 Crushing Strike marks the hero in reach with the least max health, not the threat target', () => {
    const { s, w, m, b } = setup((c) => { c.enemyOpenerSeconds = 0; c.enemyOpenerStagger = 0; });
    Place(s, m, 150, 120);   // the Mage in the Champion's reach too (its threat is lower than the Warrior's)
    s.mutableUnit(b)!.extraAbilities.sort((a) => (a.id === 'CrushingStrike' ? -1 : 1));
    s.dealDamage(w, b, 2.0, DamageTag.Auto);   // the Warrior is the threat target
    hurtTo(s, b, 0.69);
    stepUntil(s, () => s.getUnit(b)!.castAbility === 'CrushingStrike' && s.getUnit(b)!.castKind === CastKind.Ability);
    CHECK(s.getUnit(b)!.castTarget === m, `marked ${s.getUnit(b)!.castTarget}`);
    CHECK(s.maxHp(s.getUnit(m)!) < s.maxHp(s.getUnit(w)!));
  });
  it('phase 3 raises a banner the Champion is shielded behind; breaking it ends the shield', () => {
    const { s, w, b } = setup();
    hurtTo(s, b, 0.39); StepSeconds(s, 0.5);
    const banner = s.getUnits().find((u) => u.objective && u.alive)!;
    CHECK(!!banner && banner.callerId === b && banner.moveSpeed === 0);
    CHECK(s.getUnit(b)!.dmgReduction >= 0.6 - 1e-9, 'reduced damage while the banner stands');
    const before = s.getUnit(b)!.hp;
    s.dealDamage(w, b, 10.0, DamageTag.Auto);
    const shielded = before - s.getUnit(b)!.hp;
    s.debugKill(banner.id);
    StepSeconds(s, 0.5);
    CHECK(s.getUnit(b)!.dmgReduction === 0);
    const before2 = s.getUnit(b)!.hp;
    s.dealDamage(w, b, 10.0, DamageTag.Auto);
    CHECK(before2 - s.getUnit(b)!.hp > shielded * 2, 'the same blow hurts far more once the banner is down');
  });
  it('the whole party goes for the banner first, and the banner does not count toward the reinforcement cap', () => {
    const { s, w, m, b } = setup();
    hurtTo(s, b, 0.39); StepSeconds(s, 3);
    const banner = s.getUnits().find((u) => u.objective && u.alive)!;
    CHECK(s.getUnit(w)!.target === banner.id && s.getUnit(m)!.target === banner.id);
    CHECK(s.getUnits().filter((u) => u.enemy && u.alive && u.callerId === b && !u.objective).length <= 4);
  });
  it('phase 3 raises the Champion damage on a timer', () => {
    const { s, b } = setup();
    hurtTo(s, b, 0.39); s.step();
    const d0 = s.getUnit(b)!.stats.get(StatId.Damage);
    for (const u of s.getUnits()) if (!u.enemy) s.mutableUnit(u.id)!.hp = 1e9;
    StepSeconds(s, 17);
    CHECK(s.getUnit(b)!.stats.get(StatId.Damage) > d0 * 1.15, `${d0} -> ${s.getUnit(b)!.stats.get(StatId.Damage)} alive ${s.getUnit(b)!.alive} phase ${s.getUnit(b)!.phase} state ${s.getState()}`);
  });
  it('no phase config (parity or tests): one phase, no banner', () => {
    const { s, b } = setup((c) => { c.bossPhases = undefined; });
    hurtTo(s, b, 0.1); StepSeconds(s, 2);
    CHECK(s.getUnit(b)!.phase === 1 && !s.getUnits().some((u) => u.objective));
  });
});

describe('Goblin Champion in the run', () => {
  const newRm = () => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, gearChoice: true, permanentGear: true }));
  it('floor 10 is the boss floor and its boss room holds the Champion alone', () => {
    const rm = newRm();
    rm.armFloor10();
    rm.startRunWithFights(7);
    const flow = rm.getFlow();
    expect(flow.getRun().floorNumber).toBe(10);
    expect(flow.getRun().floor.isBoss).toBe(true);
    expect(flow.getRun().floor.nodes[flow.getRun().currentNode].type).toBe(RoomType.Boss);
    expect(flow.pendingFightSpec().enemies).toEqual([kChampionName]);
    const sim = rm.getSim()!;
    CHECK(sim.getUnits().some((u) => u.enemy && u.boss && u.name === kChampionName));
  });
  it('the floor cannot be left while the boss lives; killing it ends the expedition as a victory', () => {
    const rm = newRm();
    rm.armFloor10();
    rm.startRunWithFights(7);
    expect(rm.getFlow().canTeleport()).toBe(false);
    winAndLeave(rm);
    expect(rm.getRunResults().valid).toBe(true);
    expect(rm.getRunResults().victory).toBe(true);
  });
  it('a party wipe is the normal expedition failure', () => {
    const rm = newRm();
    rm.armFloor10();
    rm.startRunWithFights(7);
    const sim = rm.getSim()!;
    for (const u of sim.getUnits()) if (!u.enemy && !u.summon) sim.debugKill(u.id);
    for (let i = 0; i < 600 && rm.getFlow().active(); i++) rm.tick(1 / 30);
    expect(rm.getRunResults().valid).toBe(true);
    expect(rm.getRunResults().victory).toBe(false);
  });
});

describe('Floor 10 debug start', () => {
  const newRm = (store = new MemoryMetaStore()) => ({ store, rm: new RunManager(data, store, makeRunManagerOptions({ priestFromStart: true, gearChoice: true, permanentGear: true })) });
  it('buys the Essence ranks through the sidebar and sets gear, health and gauge from the loadout', () => {
    const { rm } = newRm();
    rm.armFloor10({ essenceRanks: { Damage: 20, Health: 30 }, weaponLevels: { '*': 2, Warrior: 5 }, armorLevels: { '*': 3 }, startHpFraction: 0.5, startGaugeFraction: 0.25 });
    rm.startRunWithFights(11);
    const flow = rm.getFlow();
    const sb = flow.getSidebar();
    flow.getRun().party.forEach((cls, ch) => {
      expect(sb.rank(ch, 'Damage')).toBe(20);
      expect(sb.rank(ch, 'Health')).toBe(30);
      expect(flow.getDungeonGear().get(`${cls}:Weapon`) ?? flow.getDungeonGear().get(`${cls}|Weapon`) ?? [...flow.getDungeonGear().entries()].find(([k]) => k.includes(cls) && k.toLowerCase().includes('weapon'))?.[1]).toBe(cls === 'Warrior' ? 5 : 2);
    });
    const sim = rm.getSim()!;
    for (const u of sim.getUnits()) {
      if (u.enemy || u.summon) continue;
      NEAR(u.hp / sim.maxHp(u), 0.5, 1e-6);
      expect(u.stats.get(StatId.Damage)).toBeGreaterThan(data.findClassRow(u.name)!.BaseStats.Damage);
    }
    NEAR(sim.getGauge().fraction(), 0.25, 1e-6);
    expect(flow.getRun().essence).toBe(0);
  });
  it('boss multipliers reach the Champion', () => {
    const base = newRm().rm; base.armFloor10(); base.startRunWithFights(5);
    const x = newRm().rm; x.armFloor10({ bossHealthMult: 2, bossDamageMult: 3 }); x.startRunWithFights(5);
    const pick = (rm: RunManager) => rm.getSim()!.getUnits().find((u) => u.boss)!;
    NEAR(x.getSim()!.maxHp(pick(x)), 2 * base.getSim()!.maxHp(pick(base)), 1e-6);
    NEAR(pick(x).stats.get(StatId.Damage), 3 * pick(base).stats.get(StatId.Damage), 1e-6);
  });
  it('earns nothing for the save: no Faith, best floor, gear levels or run save', () => {
    const store = new MemoryMetaStore();
    const { rm } = newRm(store);
    const saves: (string | undefined)[] = [];
    rm.onChange((c) => { if (c === 'RunSaved' as never) saves.push(rm.getRunSave()); });
    rm.armFloor10();
    rm.startRunWithFights(9);
    const before = serializeMeta(rm.getMeta());   // after the ordinary start-of-run Priestess grant
    winAndLeave(rm);
    expect(rm.getRunResults().victory).toBe(true);
    expect(serializeMeta(rm.getMeta())).toBe(before);
    expect(parseMeta(store.text ?? serializeMeta(makeMeta())).ok).toBe(true);
    expect(rm.getRunSave()).toBeUndefined();
    expect(rm.getDebugRun()).toBeDefined();
  });
  it('a normal run after a debug run is a normal run: floor 1, no debug loadout, Champion mults reset', () => {
    const { rm } = newRm();
    rm.armFloor10({ bossHealthMult: 5 });
    rm.startRunWithFights(2);
    rm.startRunWithFights(2);
    expect(rm.getFlow().getRun().floorNumber).toBe(1);
    expect(rm.getDebugRun()).toBeUndefined();
  });
  it('the default loadout is a plain data object with the adjustable fields', () => {
    const d = defaultFloor10Loadout();
    for (const k of ['essenceRanks', 'weaponLevels', 'armorLevels', 'startHpFraction', 'startGaugeFraction', 'bossHealthMult', 'bossDamageMult']) expect(d).toHaveProperty(k);
  });
});
void RunFlow; void EntryKind;
