// Beta phase 2 (director Dec 7): rooms show their reward before the party goes in; Elite doubles it; Recovery rooms replace the free revive.
import { describe, expect, it } from 'vitest';
import { CombatSim } from './combatSim';
import { data } from './combatTestKit';
import { RoomType, type Reward } from './floorGenerator';
import { EntryKind, FightResult, RunFlow } from './runFlow';
import { botRecovery, fallenHeroes, kRecoveryHealFraction, kRecoveryReviveFraction, recoveryRoom } from './runSim';

/** A flow with its start room cleared and the first neighbour made a fight room with the given reward. Returns the room entered. */
function intoRoom(reward: Reward, elite: boolean, cards = false): { flow: RunFlow; id: number } {
  const flow = new RunFlow();
  if (cards) flow.setCardMode(true);
  flow.start(5, true, 1);
  flow.onFightFinished(FightResult.Won);
  flow.consumeGoldDelta();
  const n = flow.currentFloor().nodes[flow.adjacent()[0]];
  n.type = elite ? RoomType.Elite : RoomType.Combat;
  n.reward = reward;
  n.copper = undefined;
  expect(flow.travel(n.id).kind).toBe(EntryKind.Fight);
  return { flow, id: n.id };
}
const gearOf = (f: RunFlow): number => f.getPendingGear().length + f.consumeGearDrops().length;

describe('reward rooms', () => {
  it('a Gold room pays gold, an Elite one twice as much, other rewards pay none', () => {
    const c = new RunFlow().config();
    const a = intoRoom('gold', false); const g0 = a.flow.getRun().gold; a.flow.onFightFinished(FightResult.Won);
    expect(a.flow.getRun().gold - g0).toBe(c.goldCombat * c.goldRoomMult);
    const b = intoRoom('gold', true); const g1 = b.flow.getRun().gold; b.flow.onFightFinished(FightResult.Won);
    expect(b.flow.getRun().gold - g1).toBe(c.goldCombat * c.goldRoomMult * 2);
    for (const r of ['essence', 'gear'] as const) {
      const x = intoRoom(r, false); const g = x.flow.getRun().gold; x.flow.onFightFinished(FightResult.Won);
      expect(x.flow.getRun().gold, r).toBe(g);
    }
  });
  it('a Gear room drops a piece (an Elite one two) and a Gold room none', () => {
    const one = intoRoom('gear', false); one.flow.onFightFinished(FightResult.Won);
    expect(gearOf(one.flow)).toBe(1);
    const two = intoRoom('gear', true); two.flow.onFightFinished(FightResult.Won);
    expect(gearOf(two.flow)).toBe(2);
    const none = intoRoom('gold', true); none.flow.onFightFinished(FightResult.Won);
    expect(gearOf(none.flow)).toBe(0);
  });
  it('an Essence room offers an Essence pick, rarer from an Elite room', () => {
    const plain = intoRoom('essence', false, true); const p0 = plain.flow.getDeck().pending; plain.flow.onFightFinished(FightResult.Won);
    expect(plain.flow.getDeck().pending - p0).toBe(1);
    const elite = intoRoom('essence', true, true); elite.flow.onFightFinished(FightResult.Won);
    expect(elite.flow.getDeck().pending).toBeGreaterThanOrEqual(1);
    const other = intoRoom('gold', false, true); const o0 = other.flow.getDeck().pending; other.flow.onFightFinished(FightResult.Won);
    expect(other.flow.getDeck().pending).toBe(o0);
  });
});

describe('Recovery rooms', () => {
  function intoRecovery(on: boolean): { flow: RunFlow; id: number } {
    const flow = new RunFlow();
    flow.setRecoveryMode(on);
    flow.start(5, true, 1);
    flow.onFightFinished(FightResult.Won);
    const n = flow.currentFloor().nodes[flow.adjacent()[0]];
    n.type = RoomType.Rest; n.reward = 'recovery'; n.pack = { size: 0, counts: [0, 0, 0, 0] };
    return { flow, id: n.id };
  }
  it('stay open until the party chooses: no fight, doors shut until then', () => {
    const { flow, id } = intoRecovery(true);
    expect(flow.travel(id).kind).toBe(EntryKind.Recovery);
    expect(flow.inRecovery()).toBe(true);
    expect(flow.fightPending()).toBe(false);
    expect(flow.isCleared(id)).toBe(false);
    expect(flow.finishRecovery()).toBe(true);
    expect(flow.isCleared(id)).toBe(true);
    expect(flow.inRecovery()).toBe(false);
    expect(flow.finishRecovery()).toBe(false);
  });
  it('are plain empty rooms with the mode off', () => {
    const { flow, id } = intoRecovery(false);
    expect(flow.travel(id).kind).toBe(EntryKind.Passed);
    expect(flow.isCleared(id)).toBe(true);
  });
  it('revive one fallen hero at half health, or heal every living hero by half', () => {
    const s = new CombatSim(data, 3);
    const w = s.addPartyUnit('Warrior'), m = s.addPartyUnit('Mage'), p = s.addPartyUnit('Priest');
    s.addEnemy('Grunt', 1);
    s.startFight();
    s.mutableUnit(m)!.alive = false; s.mutableUnit(m)!.hp = 0;
    s.mutableUnit(w)!.hp = 10;
    expect(fallenHeroes(s)).toEqual([m]);
    expect(recoveryRoom(s, m)).toBe(true);
    expect(s.getUnit(m)!.alive).toBe(true);
    expect(s.getUnit(m)!.hp).toBeCloseTo(kRecoveryReviveFraction * s.maxHp(s.getUnit(m)!), 6);
    expect(s.getUnit(w)!.hp).toBe(10);   // a revive heals no one else
    const before = s.getUnit(w)!.hp;
    recoveryRoom(s);
    expect(s.getUnit(w)!.hp).toBeCloseTo(Math.min(s.maxHp(s.getUnit(w)!), before + kRecoveryHealFraction * s.maxHp(s.getUnit(w)!)), 6);
    expect(s.getUnit(p)!.alive).toBe(true);
    s.mutableUnit(p)!.alive = false;
    botRecovery(s);   // the bot revives first when someone is down
    expect(s.getUnit(p)!.alive).toBe(true);
  });
});
