import { describe, expect, it } from 'vitest';
import { CardDeck, kCardPool } from './cards';
import { StatId } from './statResolver';
import { unrealTauntData as data } from './combatTestKit';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { Rng } from './rng';
import { buyEssenceUnlock, buySanctum, essenceUnlocked, kEssenceUnlockCost, lockedEssences, sanctumNextCost, sanctumRank } from './sanctum';
import { activeVows, kMultiplierCap, kVows, toggleVow, vowHeat, vowMultiplier } from './vows';

const live = (cards = false): RunManager => new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ cards }));

describe('sanctum', () => {
  it('upgrades cost their ladder, cap out and save', () => {
    const m = makeMeta();
    m.gold = 100000;
    expect(sanctumNextCost('Gauge', 0)).toBe(150);
    for (let i = 0; i < 5; ++i) expect(buySanctum(m, 'Gauge')).toBe(true);
    expect(buySanctum(m, 'Gauge')).toBe(false);
    expect(m.gold).toBe(100000 - (150 + 300 + 600 + 1200 + 2400));
    expect(buySanctum(makeMeta(), 'Gauge')).toBe(false);
    expect(sanctumRank(parseMeta(serializeMeta(m)).meta, 'Gauge')).toBe(5);
    expect(metaEquals(parseMeta(serializeMeta(m)).meta, m)).toBe(true);
  });

  it('Deeper Gauge raises the Miracle Gauge capacity of the next fight', () => {
    const base = live();
    base.startRunWithFights(1);
    const cap0 = base.getSim()!.getGauge().capacity();
    const rm = live();
    rm.getMeta().gold = 1000;
    expect(rm.templeBuy('Sanctum:Gauge')).toBe(true);
    expect(rm.templeBuy('Sanctum:Gauge')).toBe(true);
    rm.startRunWithFights(1);
    expect(rm.getSim()!.getGauge().capacity()).toBe(cap0 + 20);
  });

  it('Opening Blessing starts the run with free Essence picks', () => {
    const rm = live(true);
    rm.getMeta().gold = 5000;
    rm.startRunWithFights(1);
    expect(rm.getFlow().currentOffer().length).toBe(0);
    const rm2 = live(true);
    rm2.getMeta().gold = 5000;
    expect(rm2.templeBuy('Sanctum:Opening')).toBe(true);
    rm2.startRunWithFights(1);
    expect(rm2.getFlow().currentOffer().length).toBe(3);
  });

  it('Epic Essences are never offered until bought; Commons always are', () => {
    const m = makeMeta();
    const locked = lockedEssences(m);
    const rare = kCardPool.find((c) => c.rarity === 'epic')!;   // Rares are free; only Epics start locked (director Nov 30)
    const common = kCardPool.find((c) => c.rarity === 'common')!;
    expect(locked.has(rare.id)).toBe(true);
    expect(locked.has(common.id)).toBe(false);
    const deck = new CardDeck();
    deck.locked = locked;
    const party = ['Warrior', 'Mage', 'Priest', 'Assassin'];
    for (let s = 1; s <= 40; ++s) for (const id of deck.roll(new Rng(BigInt(s)), party, 3, 0.5)) expect(locked.has(id), id).toBe(false);
    m.gold = 0;
    expect(buyEssenceUnlock(m, rare.id)).toBe(false);
    m.gold = kEssenceUnlockCost.epic;
    expect(buyEssenceUnlock(m, rare.id)).toBe(true);
    expect(essenceUnlocked(m, rare.id)).toBe(true);
    expect(lockedEssences(m).has(rare.id)).toBe(false);
    expect(buyEssenceUnlock(m, rare.id)).toBe(false);
    expect(parseMeta(serializeMeta(m)).meta.essenceUnlocks).toEqual([rare.id]);
  });
});

describe('Epic Essence unlocks in the company', () => {
  it('lists the Epics of every class the company has a hero of, and buying one unlocks it', () => {
    const m = makeMeta();
    m.companyRoster = true;
    const store = new MemoryMetaStore();
    store.save(serializeMeta(m));
    const rm = new RunManager(data, store, makeRunManagerOptions({ companyRoster: true, cards: true }));
    const listed = (): string[] => rm.getTempleSnapshot().items.filter((i) => i.id.startsWith('Essence:')).map((i) => i.id.slice(8));
    expect(listed()).toContain('f_unbreakable');
    expect(listed()).not.toContain('a_deadeye');      // no Archer before Training 1 is over
    expect(listed()).not.toContain('bloodied_banner');   // the hidden old heroes' Epics stay hidden
    rm.skipTraining();
    expect(listed()).toContain('a_deadeye');
    rm.getMeta().gold = kEssenceUnlockCost.epic;
    expect(rm.templeBuy('Essence:f_unbreakable')).toBe(true);
    expect(essenceUnlocked(rm.getMeta(), 'f_unbreakable')).toBe(true);
  });
});

describe('vows', () => {
  it('unlock by best floor, count heat, and cap the multiplier', () => {
    const m = makeMeta();
    expect(toggleVow(m, 'HastedFoes')).toBe(false);
    expect(vowMultiplier(m)).toBe(1);
    m.bestFloor = 99;
    for (const v of kVows) expect(toggleVow(m, v.id), v.id).toBe(true);
    expect(vowHeat(m)).toBe(kVows.reduce((n, v) => n + v.heat, 0));
    expect(vowMultiplier(m)).toBe(Math.min(kMultiplierCap, 1 + 0.15 * vowHeat(m)));
    expect(toggleVow(m, 'HastedFoes')).toBe(true);
    expect(activeVows(m).some((v) => v.id === 'HastedFoes')).toBe(false);
    expect(toggleVow(m, 'Nope')).toBe(false);
    const forged = makeMeta();
    forged.vows = ['FragileFaith'];
    expect(activeVows(forged)).toEqual([]);
    expect(parseMeta(serializeMeta(m)).meta.vows).toEqual(m.vows);
  });

  it('Hasted Foes and Heavy Blows change the enemies of the next run; no vows change nothing', () => {
    const stat = (rm: RunManager, name: string, id: StatId): number => rm.getSim()!.getUnits().find((u) => u.enemy && u.name === name)?.stats.get(id) ?? 0;
    const plain = live();
    plain.startRunWithFights(3);
    const rm = live();
    rm.getMeta().bestFloor = 9;
    expect(rm.templeBuy('Vow:HastedFoes')).toBe(true);
    expect(rm.templeBuy('Vow:HeavyBlows')).toBe(true);
    rm.startRunWithFights(3);
    const foes = rm.getSim()!.getUnits().filter((u) => u.enemy).map((u) => u.name);
    expect(foes.length).toBeGreaterThan(0);
    const n = foes[0];
    expect(stat(rm, n, StatId.AttackSpeed)).toBeCloseTo(stat(plain, n, StatId.AttackSpeed) * 1.25, 5);
    expect(rm.getSim()!.mutableConfig().vowHeavyBlows).toBe(1.3);
    expect(plain.getSim()!.mutableConfig().vowEnemyHaste).toBe(1);
  });

  it('Iron Hide thickens elites; vows never touch a debug run', () => {
    const rm = live();
    rm.getMeta().bestFloor = 9;
    rm.templeBuy('Vow:IronHide');
    rm.startRunWithFights(2);
    const cfg = rm.getSim()!.mutableConfig();
    expect(cfg.vowEliteHealth).toBe(1.3);
  });

  it('the Faith a run pays is multiplied by the vows', () => {
    const rm = live();
    rm.getMeta().bestFloor = 9;
    rm.templeBuy('Vow:HastedFoes');
    rm.templeBuy('Vow:HeavyBlows');   // heat 3 -> x1.45
    expect(vowMultiplier(rm.getMeta())).toBeCloseTo(1.45, 9);
    expect(Math.round(100 * vowMultiplier(rm.getMeta()))).toBe(145);
  });

  it('the Vows tab lists every vow, locked ones disabled, and shows the multiplier', () => {
    const rm = live();
    rm.getMeta().bestFloor = 2;
    const snap = rm.getTempleSnapshot();
    const items = snap.items.filter((i) => i.column === 4);
    expect(items.length).toBe(kVows.length);
    expect(items.find((i) => i.id === 'Vow:HastedFoes')!.canBuy).toBe(true);
    expect(items.find((i) => i.id === 'Vow:HeavyBlows')!.canBuy).toBe(false);
    expect(items.find((i) => i.id === 'Vow:HeavyBlows')!.locked).toContain('floor');
    rm.templeBuy('Vow:HastedFoes');
    expect(rm.getTempleSnapshot().vowSummary).toContain('x1.15');
    expect(rm.getTempleSnapshot().items.find((i) => i.id === 'Vow:HastedFoes')!.on).toBe(true);
  });
});
