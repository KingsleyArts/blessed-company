// The gear limit follows the dungeons a company has opened, and a dungeon fills only its own band (director Dec 23).
import { describe, expect, it } from 'vitest';
import { dungeonNumber, dungeonsOpenFor, kDungeons } from './dungeon';
import { makeMeta } from './metaSave';
import { heroGearLevel, maxSockets, trackCap } from './sigils';
import { GearSlot } from './temple';

describe('gear limit by dungeons opened', () => {
  it('rises by one band per dungeon opened', () => {
    const m = makeMeta();
    expect(dungeonsOpenFor(m)).toBe(1);
    expect(trackCap(m, 'ftr_01', GearSlot.Weapon)).toBe(20);
    expect(heroGearLevel(m, 'ftr_01', GearSlot.Weapon, 30)).toBe(20);
    m.dungeonsWon.push(kDungeons[0].id);
    expect(dungeonsOpenFor(m)).toBe(2);
    expect(trackCap(m, 'ftr_01', GearSlot.Weapon)).toBe(40);
    expect(heroGearLevel(m, 'ftr_01', GearSlot.Weapon, 30)).toBe(30);
  });
  it('reaches every dungeon, and the second socket from the third', () => {
    const m = makeMeta();
    for (const d of kDungeons) m.dungeonsWon.push(d.id);
    expect(dungeonsOpenFor(m)).toBe(kDungeons.length);
    expect(maxSockets(dungeonsOpenFor(m))).toBe(2);
    expect(dungeonNumber(kDungeons[2].id)).toBe(3);
  });
});
