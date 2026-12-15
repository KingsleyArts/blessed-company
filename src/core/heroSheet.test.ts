// The Heroes screen's sheets (Nov 19): the stats shown are the stats a hero starts a fight with (class base + Temple blessings +
// Temple gear), Crit Factor starts at 150% once unlocked, and the party rules hold.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { heroStatLines } from './heroSheet';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';

describe('hero sheets', () => {
  it('a new save shows the class base stats, crit stats locked, and who is owned', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const heroes = rm.getHeroes();
    expect(heroes.map((h) => h.className)).toEqual(['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', 'Dragoon']);
    const w = heroes[0];
    expect(w.stats.map((s) => [s.key, s.value])).toEqual([
      ['Health', '300'], ['Damage', '9'], ['AttackSpeed', '1.00/s'], ['DefensePct', '40%'], ['CritChance', 'Locked'], ['CritFactor', 'Locked'],
    ]);
    expect(w.role).toBe('Tank');
    expect(w.skills.map((s) => s.name)).toEqual(['Sword Strike', 'Steel Arc']);   // Steel Arc (the Cleave rows) is the passive since Nov 23
    expect(heroes.filter((h) => h.owned).map((h) => h.className)).toEqual(['Warrior', 'Mage', 'Assassin', 'Priest', 'Dragoon']);   // Barbarian and Summoner are locked until tuned (Nov 30)
    expect(heroes.filter((h) => !h.owned).map((h) => h.note)).toEqual(['Locked: still being tuned', 'Locked: still being tuned']);
    expect(heroes.find((h) => h.className === 'Barbarian')!.role).toBe('Tank');
    expect(heroes.find((h) => h.className === 'Summoner')!.role).toBe('Healer');
  });

  it('hero levels: XP shows on the sheet and a level adds a little Damage, Health and Attack Speed', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const w0 = rm.getHeroes().find((h) => h.className === 'Warrior')!;
    expect(w0.level).toBe(1);
    expect(w0.xp.have).toBe(0);
    expect(w0.xp.need).toBeGreaterThan(0);
    rm.getMeta().heroXp.set('Warrior', 100000);
    const w1 = rm.getHeroes().find((h) => h.className === 'Warrior')!;
    expect(w1.level).toBeGreaterThan(1);
    const dmg = (h: typeof w0): number => parseFloat(h.stats.find((s) => s.key === 'Damage')!.value);
    expect(dmg(w1)).toBeGreaterThan(dmg(w0));
  });

  it('an unlocked stat is bought with Faith and grows with hero level', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const crit = (): number => parseFloat(rm.getHeroes().find((h) => h.className === 'Warrior')!.stats.find((s) => s.key === 'CritChance')!.value);
    rm.getMeta().gold = 300;
    expect(rm.getTempleSnapshot().items.some((i) => i.id === 'Stat:CritChance')).toBe(true);
    expect(rm.templeBuy('Stat:CritChance')).toBe(true);
    expect(rm.getMeta().gold).toBe(0);
    expect(rm.templeBuy('Stat:CritChance')).toBe(false);
    expect(rm.getTempleSnapshot().items.some((i) => i.id === 'Stat:CritChance')).toBe(false);
    const level1 = crit();
    rm.getMeta().heroXp.set('Warrior', 100000);
    expect(crit()).toBeGreaterThan(level1);
    // a class that cannot use the stat gains nothing from it
    const pCrit = (): string => rm.getHeroes().find((h) => h.className === 'Priest')!.stats.find((s) => s.key === 'CritChance')!.value;
    const before = pCrit();
    rm.getMeta().heroXp.set('Priest', 100000);
    expect(pCrit()).toBe(before);
  });

  it('with the company roster the Sanctum names the basic classes and hides unlocks no basic class can use, and Range (director Dec 14)', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ companyRoster: true }));
    rm.getMeta().gold = 1e6;
    const items = rm.getTempleSnapshot().items;
    const detail = (stat: string): string | undefined => items.find((i) => i.id === `Stat:${stat}`)?.detail;
    expect(detail('CritChance')).toBe('Grows with hero level for Fighter, Caster, Archer, Rogue');
    expect(detail('HealPower')).toBe('Grows with hero level for Healer');
    expect(detail('DefensePct')).toBe('Grows with hero level for every class');
    expect(detail('SpiritDamage')).toBeUndefined();
    expect(detail('SpiritDuration')).toBeUndefined();
    expect(detail('Range')).toBeUndefined();   // reach is whole hexes; the Range stat does not change it
    expect(rm.templeBuy('Stat:SpiritDamage')).toBe(false);
    expect(rm.templeBuy('Stat:Range')).toBe(false);
    expect(rm.getMeta().gold).toBe(1e6);
  });

  it('the sheet equals the hero at the start of a real fight, after levels and gear', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    rm.getMeta().gold = 1e9;
    rm.getMeta().heroXp.set('Warrior', 400);
    rm.getMeta().heroXp.set('Mage', 250);
    for (const id of ['Gear:Warrior:0', 'Gear:Warrior:1', 'Gear:Mage:0', 'Gear:Assassin:1']) expect(rm.templeBuy(id), id).toBe(true);
    expect(rm.setParty(['Warrior', 'Mage', 'Assassin'])).toBe(true);
    const sheets = rm.getHeroes();
    rm.startRunWithFights(4);
    const sim = rm.getSim()!;
    const unlocked = (): boolean => false;
    for (const u of sim.getUnits().filter((x) => !x.enemy && !x.summon)) {
      const sheet = sheets.find((h) => h.className === u.name)!;
      expect(heroStatLines(u.stats, unlocked), u.name).toEqual(sheet.stats);
    }
  });

  it('party rules: 1 to 4 owned heroes, no repeats; Auto Party takes a tank, a healer, then damage', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    expect(rm.setParty([])).toBe(false);
    expect(rm.setParty(['Warrior', 'Warrior'])).toBe(false);
    expect(rm.setParty(['Warrior', 'Barbarian'])).toBe(false);   // locked
    expect(rm.setParty(['Warrior', 'Assassin'])).toBe(true);
    expect(rm.setParty(['Warrior', 'Mage', 'Assassin', 'Priest'])).toBe(true);   // four slots
    expect(rm.setParty(['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian'])).toBe(false);
    expect(rm.setParty(['Nobody'])).toBe(false);
    expect(rm.setParty(['Assassin'])).toBe(true);
    expect(rm.getHeroes().filter((h) => h.active).map((h) => h.className)).toEqual(['Assassin']);
    // One hero per role first: a tank, a healer, a ranged damage dealer (not two tanks).
    expect(rm.autoParty()).toEqual(['Warrior', 'Priest', 'Mage', 'Assassin']);
  });
});
