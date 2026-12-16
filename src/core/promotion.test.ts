import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { data } from './combatTestKit';
import { awardXp, heroLevel, heroXp, heroXpProgress, kLevelCapBase, kLevelCapPromoted, kPromotedXpScale, xpForLevel } from './heroLevel';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import { heroPath, heroPathIds, kAdvancedClasses, kPromotionFee, kPromotionLevel, pathsOf, promote, promotionRefusal } from './promotion';
import { StatId } from './statResolver';

describe('promotion', () => {
  it('the advanced classes: each is a ClassData row of a basic class, and only roster heroes have paths', () => {
    expect(kPromotionFee).toBe(400);
    for (const a of kAdvancedClasses) {
      expect(data.classes.some((c) => c.Name === a.id), a.id).toBe(true);
      expect(data.classes.some((c) => c.Name === a.baseClass), a.baseClass).toBe(true);
      expect(a.name !== '' && a.blurb !== '', a.id).toBe(true);
    }
    expect(pathsOf('ftr_01').map((a) => a.id)).toEqual(['Warrior', 'Barbarian']);
    expect(pathsOf('hlr_01').map((a) => a.id)).toEqual(['Priest', 'Summoner']);
    expect(pathsOf('cst_01').map((a) => a.id)).toEqual(['Mage']);   // the Stormcaller is not built yet
    expect(pathsOf('rog_01').map((a) => a.id)).toEqual(['Assassin']);   // the Duelist is not built yet
    expect(pathsOf('arc_01')).toEqual([]);   // the Sharpshooter and Trapper are not built yet
    expect(pathsOf('Warrior')).toEqual([]);   // an older hero is not promoted
    expect(pathsOf('Grunt')).toEqual([]);
  });

  it('needs level 10, the fee and an unpromoted hero; it charges once and survives a save', () => {
    const m = makeMeta();
    m.gold = 5000;
    expect(promotionRefusal(m, 'ftr_01', 'Warrior', 9)).toBe('level too low');
    expect(promotionRefusal(m, 'ftr_01', 'Mage', 10)).toBe('no such path');   // another basic class's path
    expect(promotionRefusal(m, 'ftr_01', 'Nope', 10)).toBe('no such path');
    m.gold = kPromotionFee - 1;
    expect(promotionRefusal(m, 'ftr_01', 'Warrior', 10)).toBe('not enough Faith');
    m.gold = 1000;
    expect(promote(m, 'ftr_01', 'Warrior', 10)).toBe('');
    expect(m.gold).toBe(1000 - kPromotionFee);
    expect(promote(m, 'ftr_01', 'Barbarian', 10)).toBe('already promoted');
    expect(heroPath(m, 'ftr_01')?.id).toBe('Warrior');
    expect(heroPath(m, 'ftr_02')).toBeUndefined();   // per hero: a second Fighter still chooses
    const back = parseMeta(serializeMeta(m)).meta;
    expect(heroPath(back, 'ftr_01')?.id).toBe('Warrior');
    expect(metaEquals(back, m)).toBe(true);
    m.heroPath.set('ftr_03', 'Mage');   // a saved path that is not one of the hero's is ignored
    expect(heroPath(m, 'ftr_03')).toBeUndefined();
    expect([...heroPathIds(m)]).toEqual([['ftr_01', 'Warrior']]);
  });

  it('a hero waiting at level 10 earns no XP, and a promoted hero starts its new levels from level 10', () => {
    const m = makeMeta();
    const cap = xpForLevel(kLevelCapBase);
    m.heroXp.set('cst_01', cap - 10);
    expect(awardXp(m, ['cst_01'], ['cst_01'], 500).gained.get('cst_01')).toBe(10);   // only up to level 10
    expect(heroXp(m, 'cst_01')).toBe(cap);
    expect(awardXp(m, ['cst_01'], ['cst_01'], 500).gained.size).toBe(0);
    expect(heroXpProgress(m, 'cst_01')).toEqual({ level: 10, have: 0, need: 0, capped: true });
    m.heroXp.set('cst_01', xpForLevel(15));   // an older save that held XP past level 10
    expect(heroLevel(m, 'cst_01')).toBe(kLevelCapBase);
    m.gold = kPromotionFee;
    expect(promote(m, 'cst_01', 'Mage', heroLevel(m, 'cst_01'))).toBe('');
    expect(heroXp(m, 'cst_01')).toBe(cap);
    expect(heroLevel(m, 'cst_01')).toBe(10);   // no jump on promotion
    expect(awardXp(m, ['cst_01'], ['cst_01'], 500).gained.get('cst_01')).toBe(500);
    m.heroXp.set('cst_01', 1e9);
    expect(heroLevel(m, 'cst_01')).toBe(kLevelCapPromoted);
  });

  it('levels 11 to 20 cost PromotedXpScale times the curve; levels 1 to 10 are unchanged', () => {
    expect(kPromotedXpScale).toBe(6);
    expect(xpForLevel(10)).toBe(1343);
    expect(xpForLevel(11) - xpForLevel(10)).toBe(6 * (Math.round(60 * Math.pow(11, 1.35)) - 1343));
    expect(xpForLevel(20)).toBe(1343 + 6 * (3424 - 1343));
    for (let l = 2; l <= 20; l++) expect(xpForLevel(l), `level ${l}`).toBeGreaterThan(xpForLevel(l - 1));
  });

  it('a promoted hero has the advanced stats, active and passive, and keeps the basic attack, basic passive and personal passive', () => {
    const base = data.findClassRow('ftr_01')!, war = data.findClassRow('ftr_01', 'Warrior')!, barb = data.findClassRow('ftr_01', 'Barbarian')!;
    expect([base.BaseStats.HP, base.AbilityId, base.PassiveId, base.AdvancedPassiveId]).toEqual([250, 'ShieldBrace', 'ShieldWall', undefined]);
    expect([war.BaseStats.HP, war.BaseStats.DefensePct, war.AbilityId, war.PassiveId, war.AdvancedPassiveId]).toEqual([300, 40, 'ShieldBrace', 'ShieldWall', 'Cleave']);   // the Warrior has no active: Shield Brace stays
    expect([barb.BaseStats.HP, barb.AbilityId, barb.AdvancedPassiveId, barb.AutoActionId, barb.KitClass]).toEqual([270, 'Bloodrush', 'PrimalFury', 'FighterSlash', 'BasicFighter']);
    expect(data.findClassRow('ftr_01', 'Nope')).toEqual(base);
    expect(data.findClassRow('BasicFighter')!.BaseStats.HP).toBe(250);   // the shared rows are not changed

    for (const [hero, path, ability, passive] of [['ftr_01', 'Barbarian', 'Bloodrush', 'PrimalFury'], ['hlr_01', 'Priest', 'GroupHeal', 'Mercy'], ['hlr_01', 'Summoner', 'GreaterSpirit', 'StandingSpirit'],
      ['cst_01', 'Mage', 'ArcaneBloom', 'ArcaneMomentum'], ['rog_01', 'Assassin', 'Execute', 'Flanker']]) {
      const cfg = defaultCombatConfig();
      cfg.heroPaths.set(hero, path);
      const sim = new CombatSim(data, 1, cfg);
      const u = sim.getUnit(sim.addPartyUnit(hero))!, plain = new CombatSim(data, 1, defaultCombatConfig()), p = plain.getUnit(plain.addPartyUnit(hero))!;
      const adv = data.findClassRow(path)!;
      expect([u.name, u.advancedClass, u.abilityId, u.passiveId], `${hero} ${path}`).toEqual([hero, path, ability, passive]);
      expect(u.kit).toBe(p.kit);
      expect(u.passives.map((x) => x.row.Id)).toEqual(p.passives.map((x) => x.row.Id));   // basic class passive + personal passive
      expect(u.stats.get(StatId.Health)).toBe(adv.BaseStats.HP);
      expect(u.stats.get(StatId.Damage)).toBe(adv.BaseStats.Damage);
      expect(p.advancedClass).toBe('');
    }
  });

  it('a Healer promoted to Summoner keeps healing with Mend while the spirits fight', () => {
    const cfg = defaultCombatConfig();
    cfg.heroPaths.set('hlr_01', 'Summoner');
    const sim = new CombatSim(data, 3, cfg);
    const h = sim.addPartyUnit('hlr_01'), f = sim.addPartyUnit('ftr_01');
    const foes = ['Grunt', 'Grunt', 'Brute'].map((e) => sim.addEnemy(e, 2));
    let heals = 0, spiritDamage = 0;
    sim.getBus().subscribe('HealApplied', (e) => { if (e.source === h && e.target === f && e.effectiveAmount > 0) ++heals; });
    sim.getBus().subscribe('DamageDealt', (e) => { if (sim.getUnit(e.source)?.summon && foes.includes(e.target)) spiritDamage += e.amount; });
    sim.startFight();
    for (let i = 0; i < 60 * 30; ++i) sim.step();
    expect(sim.getUnits().some((u) => u.summon)).toBe(true);
    expect(heals).toBeGreaterThan(0);
    expect(spiritDamage).toBeGreaterThan(0);
  });

  it('the Heroes screen: locked until level 10, then the advanced class changes the stats and skills', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const sheet = (): ReturnType<RunManager['getHeroes']>[number] => rm.getHeroes().find((h) => h.className === 'ftr_01')!;
    const hp = (): number => parseFloat(sheet().stats.find((s) => s.key === 'Health')!.value);
    rm.getMeta().gold = 5000;
    expect(sheet().promotion.paths.map((p) => p.name)).toEqual(['Warrior', 'Barbarian']);
    expect(sheet().promotion.fee).toBe(400);
    expect(sheet().promotion.canPromote).toBe(false);
    expect(rm.templeBuy('Promote:ftr_01:Warrior')).toBe(false);
    rm.getMeta().heroXp.set('ftr_01', xpForLevel(kPromotionLevel));
    expect(sheet().promotion.canPromote).toBe(true);
    const before = hp(), skillsBefore = sheet().skills.map((s) => s.id);
    expect(rm.templeBuy('Promote:ftr_01:Barbarian')).toBe(true);
    expect(sheet().promotion.chosen).toBe('Barbarian');
    expect(sheet().promotion.canPromote).toBe(false);
    expect(hp()).toBeGreaterThan(before);
    expect(skillsBefore).toContain('ShieldBrace');
    const skills = sheet().skills.map((s) => s.id);
    expect(skills).toContain('Bloodrush');
    expect(skills).toContain('PrimalFury');
    expect(skills).toContain('ShieldWall');
    expect(skills).not.toContain('ShieldBrace');
    expect(rm.getMeta().gold).toBe(5000 - kPromotionFee);
    expect(rm.templeBuy('Promote:ftr_01:Warrior')).toBe(false);
    expect(sheet().level).toBe(10);
  });
});

describe('promotion and Essences', () => {
  it('Essences for a replaced active are offered only while a party hero of that class still has it', async () => {
    const { CardDeck, cardDef } = await import('./cards');
    const deck = new CardDeck();
    const burst = cardDef('c_wide_burst')!, spark = cardDef('c_forked_spark')!;
    expect(deck.eligible(burst, ['cst_01', 'ftr_01'])).toBe(true);
    deck.heroActives.set('cst_01', 'ArcaneBloom');   // Liriel became a Mage
    expect(deck.eligible(burst, ['cst_01', 'ftr_01'])).toBe(false);
    expect(deck.eligible(spark, ['cst_01', 'ftr_01'])).toBe(true);   // her Spark Bolt Essences stay
    expect(deck.eligible(burst, ['cst_01', 'cst_02'])).toBe(true);   // another Caster still has Mana Burst
    deck.heroActives.set('cst_02', 'ArcaneBloom');
    expect(deck.eligible(burst, ['cst_01', 'cst_02'])).toBe(false);
    // Party Essences that work through a replaced active go with it: the owner's side and the partner's side.
    const party = ['cst_01', 'ftr_01', 'hlr_01', 'arc_01', 'rog_01'];
    for (const id of ['s_anvil', 's_mana_tide', 's_slowed_prey', 's_cutthroat']) expect(deck.eligible(cardDef(id)!, party), id).toBe(false);
    for (const id of ['s_grounded_shield', 's_covering_fire', 's_shadow_pin', 's_blessed_brace']) expect(deck.eligible(cardDef(id)!, party), id).toBe(true);
    deck.heroActives.set('ftr_01', 'Bloodrush');
    expect(deck.eligible(cardDef('s_blessed_brace')!, party)).toBe(false);
    deck.heroActives.set('ftr_01', 'ShieldBrace');   // a Warrior keeps Shield Brace
    expect(deck.eligible(cardDef('s_blessed_brace')!, party)).toBe(true);
    deck.heroActives.clear();
    for (const d of [burst, spark, cardDef('s_anvil')!, cardDef('s_shadow_pin')!]) expect(deck.eligible(d, party), d.id).toBe(true);
  });

  it('the run manager tells the deck which actives promoted heroes have', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const m = rm.getMeta();
    m.gold = 5000;
    m.heroXp.set('cst_01', xpForLevel(kPromotionLevel));
    expect(rm.templeBuy('Promote:cst_01:Mage')).toBe(true);
    m.tutorialDone = m.training2Done = true;
    rm.setParty(['cst_01', 'ftr_01']);
    rm.startNewRun(3);
    expect([...rm.getFlow().getDeck().heroActives]).toEqual([['cst_01', 'ArcaneBloom']]);
  });
});
