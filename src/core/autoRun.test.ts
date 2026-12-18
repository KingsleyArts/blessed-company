// The soak bot (autoRun.ts): fast regression pins of our own soak output. The Unreal parity anchor (3164 runs, ~35 s) is in
// autoRun.parity.test.ts, which `npm test` runs and `npm run test:fast` skips.
import { describe, expect, it } from 'vitest';
import { AutoRunSession, botVisitTemple, makeAutoRunParams, type AutoRunRecord } from './autoRun';
import { pinnedSoakData as data } from './combatTestKit';
import { makeMeta } from './metaSave';
import { RunOutcome } from './runFlow';
import { GearSlot, gearTempleLevel } from './temple';

const floors = (rs: AutoRunRecord[]): string => {
  const m = new Map<number, number>();
  for (const r of rs) m.set(r.results.floorReached, (m.get(r.results.floorReached) ?? 0) + 1);
  return [...m.keys()].sort((a, b) => a - b).map((k) => `F${k} x${m.get(k)}`).join(' ');
};

describe('autoRun soak bot', () => {
  // Soak pins re-recorded Nov 21 after the caster rework (cast-bound Mage and Priestess, projectiles): was F1 x17 F2 x21 F3 x2 and
  // F1 x2 F2 x5 F3 x1 F4 x8 F5 x6 F6 x8 F7 x5 F8 x4 F9 x1 (mean floor 1.63 / 5.03, now 1.48 / 5.18).
  it('nobuy_40_runs_floor_1_usually_fails', () => {
    const rs = new AutoRunSession(data, makeAutoRunParams({ maxRuns: 40, noBuy: true })).runAll();
    expect(rs.length).toBe(40);
    expect(floors(rs)).toBe('F1 x5 F2 x21 F3 x14');   // Dec 17 pacing trial: enemy health halved, damage +38% a floor (was F1 x16 F2 x17 F3 x7)
    for (const r of rs) expect(r.results.outcome).toBe(RunOutcome.Wiped);
    expect(rs.map((r) => r.seed)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it('same_params_same_records', () => {
    const p = makeAutoRunParams({ maxRuns: 8, temple: true });
    const a = new AutoRunSession(data, p).runAll();
    const b = new AutoRunSession(data, p).runAll();
    expect(a).toEqual(b);
  });

  it('xp_carries_between_runs_even_without_the_temple', () => {
    // Hero XP is earned win or lose, so run 1 is the same as a one-run soak from the same seed but later runs start with levelled heroes.
    const all = new AutoRunSession(data, makeAutoRunParams({ maxRuns: 6 })).runAll();
    const first = new AutoRunSession(data, makeAutoRunParams({ maxRuns: 1 })).runAll();
    expect(first[0].results).toEqual(all[0].results);
    const sixth = new AutoRunSession(data, makeAutoRunParams({ maxRuns: 1, seed: 6 })).runAll();
    expect(sixth[0].results).not.toEqual(all[5].results);
  });

  it('temple_bot_buys_the_cheapest_item_first', () => {
    const m = makeMeta();
    m.gold = 160;
    const v = botVisitTemple(m);
    // Gear level 1 costs 150 Faith: the cheapest item (the stat blessings were removed Nov 30).
    expect(v.bought).toBe(1);
    expect(gearTempleLevel(m, 'Warrior', GearSlot.Weapon) + gearTempleLevel(m, 'Warrior', GearSlot.Armor) + gearTempleLevel(m, 'Mage', GearSlot.Weapon) + gearTempleLevel(m, 'Mage', GearSlot.Armor)).toBe(1);
    expect(m.gold).toBe(10);
    const rich = makeMeta();
    rich.gold = 0;
    expect(botVisitTemple(rich).bought).toBe(0);
    expect(gearTempleLevel(rich, 'Warrior', GearSlot.Weapon)).toBe(0);
  });

  it('temple_soak_climbs', () => {
    const rs = new AutoRunSession(data, makeAutoRunParams({ maxRuns: 40, temple: true })).runAll();
    expect(floors(rs)).toBe('F1 x1 F2 x20 F3 x18 F4 x1');   // Dec 17 pacing trial (was F1 x16 F2 x14 F3 x10)
    expect(rs.findIndex((r) => r.results.floorReached >= 3) + 1).toBe(15);   // Dec 17 pacing trial: 16 -> 15. 25 -> 16 with enemies x1.17 a floor (Dec 14). Dec 8: run 5 before the Warrior's damage rose (run 1), and run 3 once units walk hex to hex; 16 -> 25 with Cutthroats from floor 2 (Dec 13)
  });
});
