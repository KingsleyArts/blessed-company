// The 20-character company roster (Dec 9): the data the roster workbook imports, the passive engine's triggers and effects,
// characters as party units, and the company roster mode (owned starters, Faith recruits, saved recruits).
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig, runFightHeadless } from './combatSim';
import { Hardy, data } from './combatTestKit';
import { kCharacters, kDefaultCompanyParty, kPassives, kPassiveTriggers, kStarterIds, characterById, passiveById, skillTextById } from './characters';
import { makeMeta, parseMeta, serializeMeta, cloneMeta, metaEquals } from './metaSave';
import { activeParty, ownedHeroes, hireDirect, hireRefusal, heroPool } from './roster';
import { heroLabel, heroSkills } from './heroSheet';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { statAllowedFor } from './essenceConfig';
import { shippedEssenceConfig } from './essenceConfig';

const kClasses = ['BasicFighter', 'BasicHealer', 'BasicCaster', 'BasicArcher', 'BasicRogue'];

describe('roster data (workbook import)', () => {
  it('has 20 characters: four per class, one starter per class, the gender split from the brief', () => {
    expect(kCharacters.length).toBe(20);
    for (const cls of kClasses) {
      const rows = kCharacters.filter((c) => c.Class === cls);
      expect(rows.length).toBe(4);
      expect(rows.filter((c) => c.Starter).length).toBe(1);
      expect(rows.filter((c) => c.Gender === 'Female').length).toBe(cls === 'BasicArcher' ? 4 : 3);
    }
    expect(kStarterIds.length).toBe(5);
    expect(characterById(kStarterIds.find((id) => characterById(id)!.Class === 'BasicRogue')!)!.Gender).toBe('Female');
  });

  it('gives every character one personal passive, every class one class passive, all with known triggers and effects', () => {
    for (const c of kCharacters) {
      const p = passiveById(c.PersonalPassiveId);
      expect(p, c.Id).toBeDefined();
      expect(p!.Kind).toBe('Personal');
      expect(p!.Owner).toBe(c.Id);
    }
    for (const cls of kClasses) expect(kPassives.filter((p) => p.Kind === 'Class' && p.Owner === cls).length).toBe(1);
    for (const p of kPassives) {
      expect(kPassiveTriggers).toContain(p.Trigger);
      expect(data.effects.some((e) => e.AbilityId === p.Id), p.Id).toBe(true);
      expect(p.Text.length).toBeGreaterThan(0);
    }
  });

  it('gives every class a basic attack, an active ability and text for each', () => {
    for (const cls of kClasses) {
      const row = data.findClassRow(cls)!;
      expect(row).toBeDefined();
      expect(row.AbilityId).not.toBe('');
      expect(data.findAbility(row.AbilityId)).toBeDefined();
      expect(skillTextById(row.AbilityId)?.Text).toBeTruthy();
    }
  });

  it('resolves a character id to its basic class row with its own name and personal passive', () => {
    const row = data.findClassRow('ftr_01')!;
    expect(row.Name).toBe('ftr_01');
    expect(row.KitClass).toBe('BasicFighter');
    expect(row.PersonalPassiveId).toBe(characterById('ftr_01')!.PersonalPassiveId);
    expect(row.BaseStats).toEqual(data.findClassRow('BasicFighter')!.BaseStats);
    expect(data.findClassRow('nobody')).toBeUndefined();
  });
});

const fightLog = (party: string[], enemies: string[], seed = 7, floor = 2): { state: FightState; text: string } => {
  const r = runFightHeadless(data, seed, party, enemies, floor, [], defaultCombatConfig());
  return { state: r.state, text: r.logText };
};

describe('passive engine', () => {
  it('fires every class passive and every personal passive in ordinary fights', () => {
    const seen = new Set<string>();
    const parties = [['ftr_01', 'hlr_01', 'cst_01', 'arc_01'], ['ftr_02', 'hlr_02', 'cst_02', 'arc_02'], ['ftr_03', 'hlr_03', 'cst_03', 'arc_03'],
      ['ftr_04', 'hlr_04', 'cst_04', 'arc_04'], ['rog_01', 'rog_02', 'rog_03', 'rog_04']];
    for (const party of parties) {
      for (const seed of [3, 7, 11]) {
        for (const [enemies, floor] of [[['Grunt', 'Grunt', 'Brute', 'Archer', 'Grunt'], 2], [['Brute', 'Brute', 'Brute', 'Shaman', 'Archer', 'Archer'], 5], [['Brute', 'Brute', 'Brute', 'Brute', 'Shaman', 'Archer', 'Archer'], 8], [['Brute', 'Brute', 'Brute', 'Brute', 'Brute', 'Brute', 'Shaman', 'Archer', 'Archer'], 11]] as const) {
          const { text } = fightLog(party, [...enemies], seed, floor);   // the hard fight drops allies low enough for the low-health triggers
          for (const p of kPassives) if (text.includes(`passive ${p.Name}`)) seen.add(p.Id);
        }
        // A long fight: the enemies' own data health times ten, so every ability is cast more than once whatever the shipped health.
        const sim = new CombatSim(data, seed, defaultCombatConfig());
        for (const c of party) sim.addPartyUnit(c);
        for (const e of ['Grunt', 'Grunt', 'Brute', 'Archer', 'Grunt']) Hardy(sim, sim.addEnemy(e, 2), 10);
        sim.startFight();
        sim.runToEnd();
        const text = sim.getLog().toText();
        for (const p of kPassives) if (text.includes(`passive ${p.Name}`)) seen.add(p.Id);
      }
    }
    // Last Prayer needs an ally to fall; it is checked on its own below. Aura passives are quiet (no log line): newPlayer.test.ts checks them.
    const missing = kPassives.filter((p) => !seen.has(p.Id) && p.Trigger !== 'OnAllyFall' && p.Trigger !== 'Aura').map((p) => p.Id);
    expect(missing).toEqual([]);
  });

  it('OnAllyFall heals the party once when an ally falls (Last Prayer)', () => {
    const sim = new CombatSim(data, 5, defaultCombatConfig());
    const healer = sim.addPartyUnit('hlr_03');
    const ally = sim.addPartyUnit('rog_01');
    for (let i = 0; i < 6; i++) sim.addEnemy('Brute', 4);
    sim.startFight();
    sim.runToEnd();
    const text = sim.getLog().getEntries().map((e) => e.text).join('\n');
    expect(sim.getUnit(healer)).toBeDefined();
    expect(sim.getUnit(ally)).toBeDefined();
    const fired = (text.match(/passive Last Prayer/g) ?? []).length;
    expect(fired).toBeLessThanOrEqual(1);   // internal cooldown 999: once per fight
    const anyFell = !sim.getUnit(ally)!.alive || !sim.getUnit(healer)!.alive;
    expect(anyFell).toBe(true);   // six floor-4 Brutes: the test needs a fall
    if (sim.getUnit(healer)!.alive || !sim.getUnit(ally)!.alive) expect(fired).toBe(1);
  });

  it('Eager Spark (ReduceCooldown at fight start) readies the active ability at once', () => {
    const sim = new CombatSim(data, 1, defaultCombatConfig());
    const id = sim.addPartyUnit('cst_01');
    const other = sim.addPartyUnit('cst_02');
    sim.addEnemy('Grunt', 1);
    sim.startFight();
    sim.step();
    expect(sim.abilityCooldown(id, 0).remaining).toBeLessThan(sim.abilityCooldown(other, 0).remaining);
  });

  it('a killing blow sets off no passive on the unit it kills (Riposte from 0 HP)', () => {
    const sim = new CombatSim(data, 2, defaultCombatConfig());
    const k = sim.addPartyUnit('ftr_02');
    sim.addEnemy('Brute', 3);
    sim.startFight();
    sim.getUnit(k)!.hp = 1;
    for (let i = 0; i < 2000 && sim.getUnit(k)!.alive; i++) sim.step();
    expect(sim.getUnit(k)!.alive).toBe(false);
    expect(sim.getLog().getEntries().some((e) => e.text.includes('passive Riposte'))).toBe(false);
  });

  it('keeps fights deterministic for a seed with roster characters', () => {
    const party = ['ftr_02', 'hlr_02', 'cst_03', 'rog_04'];
    expect(fightLog(party, ['Grunt', 'Brute', 'Shaman']).text).toBe(fightLog(party, ['Grunt', 'Brute', 'Shaman']).text);
  });
});

describe('company roster mode', () => {
  const company = () => { const m = makeMeta(); m.companyRoster = true; return m; };

  it('owns the Training party, the other starters after Training 1, and fields the default party', () => {
    const m = company();
    expect(ownedHeroes(m)).toEqual([...kDefaultCompanyParty]);   // a new company starts with three heroes (director Dec 9)
    m.tutorialDone = true;
    expect(ownedHeroes(m)).toEqual([...kStarterIds].sort((a, b) => kCharacters.findIndex((c) => c.Id === a) - kCharacters.findIndex((c) => c.Id === b)));
    expect(activeParty(m)).toEqual([...kDefaultCompanyParty]);
    expect(kDefaultCompanyParty.length).toBe(3);
    expect(heroPool(m).length).toBe(20);
  });

  it('keeps the shipped heroes when the mode is off', () => {
    const m = makeMeta();
    expect(ownedHeroes(m)).toContain('Warrior');
    expect(ownedHeroes(m)).not.toContain('ftr_01');
  });

  it('hires directly with permits, refuses starters, repeats, short permits and Training not done', () => {
    const m = company();
    const id = kCharacters.find((c) => !c.Starter)!.Id;
    expect(hireRefusal(m, kStarterIds[0])).toBe('not a recruit');
    expect(hireDirect(m, id)).toBe('finish Training first');
    m.tutorialDone = true;
    expect(hireDirect(m, id)).toBe('finish Training first');   // Training 2 too
    m.training2Done = true;
    expect(hireDirect(m, id)).toBe('not enough letters');
    m.permits = 4;
    expect(hireDirect(m, id)).toBe('');
    expect(m.permits).toBe(1);
    expect(ownedHeroes(m)).toContain(id);
    expect(hireDirect(m, id)).toBe('already in the company');
    const off = makeMeta(); off.permits = 99;
    expect(hireRefusal(off, id)).toBe('not a recruit');
  });

  it('saves recruits and reads them back; older saves without the key load with none', () => {
    const m = company();
    m.recruits = ['ftr_02', 'arc_03'];
    const back = parseMeta(serializeMeta(m));
    expect(back.ok).toBe(true);
    expect(back.meta.recruits).toEqual(['ftr_02', 'arc_03']);
    expect(metaEquals(m, cloneMeta(m))).toBe(true);
    expect(serializeMeta(makeMeta())).not.toContain('recruits=');
  });

  it('runs through the run manager: Temple recruit, Heroes sheet labels and skills', () => {
    const store = new MemoryMetaStore();
    const rm = new RunManager(data, store, makeRunManagerOptions({ companyRoster: true, priestFromStart: true }));
    const heroes = rm.getHeroes();
    expect(heroes.length).toBe(20);
    const recruitId = heroes.find((h) => !h.owned)!.className;
    expect(rm.templeBuy(`Recruit:${recruitId}`)).toBe(false);   // Training first, then permits
    rm.getMeta().tutorialDone = true;
    rm.getMeta().training2Done = true;
    rm.getMeta().permits = 3;
    expect(rm.templeBuy(`Recruit:${recruitId}`)).toBe(true);
    expect(rm.getHeroes().find((h) => h.className === recruitId)!.owned).toBe(true);
    expect(store.load()).toContain(`recruits=${recruitId}`);
    expect(heroLabel('ftr_01')).toBe(characterById('ftr_01')!.Name);
    const skills = heroSkills(data.findClassRow('ftr_01')!);
    expect(skills.map((s) => s.id)).toContain(characterById('ftr_01')!.PersonalPassiveId);
    expect(skills.every((s) => s.text !== '')).toBe(true);
  });
});

describe('Essence and level stats for the roster', () => {
  it('lets each character take the class stats its basic class allows', () => {
    const def = (n: string): readonly string[] => shippedEssenceConfig().stats.find((d) => d.name === n)!.classes;
    expect(statAllowedFor(def('HealPower'), 'hlr_01')).toBe(true);
    expect(statAllowedFor(def('CritChance'), 'ftr_01')).toBe(true);
    expect(statAllowedFor(def('CritChance'), 'rog_02')).toBe(true);
    expect(statAllowedFor(def('Range'), 'arc_04')).toBe(true);
    expect(statAllowedFor(def('HealPower'), 'ftr_01')).toBe(false);
    expect(statAllowedFor(def('CritChance'), 'hlr_02')).toBe(false);
    expect(statAllowedFor(def('CritChance'), 'Warrior')).toBe(true);
  });
});
