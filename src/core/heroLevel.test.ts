import { describe, expect, it } from 'vitest';
import { awardXp, expeditionXp, heroLevel, heroXpProgress, kLevelCapBase, levelBonus, levelFromXp, xpForLevel } from './heroLevel';
import { makeMeta } from './metaSave';

describe('hero XP and levels', () => {
  it('the curve: level 10 needs about 670 XP and the cap holds the level with XP banked', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(10)).toBeGreaterThan(650);
    expect(xpForLevel(10)).toBeLessThan(700);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(xpForLevel(10))).toBe(kLevelCapBase);
    expect(levelFromXp(1e6)).toBe(kLevelCapBase);
    expect(levelFromXp(1e6, 20)).toBe(20);
  });
  it('an expedition pays kills, rooms, finished boss floors and a new-best bonus', () => {
    expect(expeditionXp({ kills: 10, roomsCleared: 4, floorReached: 1, victory: false }, false)).toBe(10 + 24);
    expect(expeditionXp({ kills: 10, roomsCleared: 4, floorReached: 3, victory: false }, true)).toBe(10 + 24 + 50 + 20);
    expect(expeditionXp({ kills: 0, roomsCleared: 0, floorReached: 10, victory: true }, false)).toBe(250);
  });
  it('participants get all of it, benched owned heroes a quarter, and level-ups are reported', () => {
    const m = makeMeta();
    const a = awardXp(m, ['Warrior', 'Mage'], ['Warrior', 'Mage', 'Assassin', 'Priest'], 200);
    expect(a.gained.get('Warrior')).toBe(200);
    expect(a.gained.get('Assassin')).toBe(50);
    expect(heroLevel(m, 'Warrior')).toBeGreaterThan(heroLevel(m, 'Assassin'));
    expect(a.levelUps.some((l) => l.className === 'Warrior')).toBe(true);
    expect(awardXp(m, ['Warrior'], ['Warrior'], 0).gained.size).toBe(0);
  });
  it('progress inside a level, and none at the cap', () => {
    const m = makeMeta();
    m.heroXp.set('Mage', xpForLevel(3) + 5);
    const p = heroXpProgress(m, 'Mage');
    expect(p.level).toBe(3);
    expect(p.have).toBe(5);
    expect(p.need).toBe(xpForLevel(4) - xpForLevel(3));
    m.heroXp.set('Mage', 1e6);
    expect(heroXpProgress(m, 'Mage').capped).toBe(true);
  });
  it('level bonuses grow per level above 1', () => {
    expect(levelBonus(1)).toEqual({ damage: 0, health: 0, attackSpeed: 0 });
    expect(levelBonus(10).health).toBeCloseTo(0.27, 6);
  });
});
