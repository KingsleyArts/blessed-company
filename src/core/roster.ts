// Roster port (Core/Roster.h): which heroes are owned and which go on the next expedition (draft rules, Nov 18).
// Four heroes are owned (director, Nov 21: unlock them all for the prototype; Barbarian and Summoner locked Nov 30 until tuned; how heroes are earned is decided later). The default party is
// Warrior, Mage and Priestess (the Priestess joins it once granted; see runManager.grantStartingPriest). Up to kActiveSlots (four since Nov 28) active, at least one.
import type { MetaSave } from './metaSave';
import { characterById, kCharacterIds, kDefaultCompanyParty, kStarterIds } from './characters';

export const kActiveSlots = 4;
export const rosterPriestClass = (): string => 'Priest';

export const kAllHeroes = ['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', 'Dragoon'];
/** Heroes held back until they are tuned (director Nov 30): not pickable, not in Auto Party. How heroes are earned is revisited after the course. */
export const kLockedHeroes: readonly string[] = ['Barbarian', 'Summoner'];
export const heroLockNote = 'Locked: still being tuned';
export function ownedHeroes(_m: MetaSave): string[] {
  if (_m.companyRoster) return kCharacterIds.filter((id) => kStarterIds.includes(id) || _m.recruits.includes(id));
  return kAllHeroes.filter((h) => !kLockedHeroes.includes(h));
}
/** Every hero the roster screens list, in order: the 20 characters (company roster) or the shipped heroes. */
export const heroPool = (m: MetaSave): readonly string[] => (m.companyRoster ? kCharacterIds : kAllHeroes);

export type RecruitRefusal = '' | 'not a recruit' | 'already in the company' | 'not enough Faith';
/** Why `id` cannot be recruited now ('' when it can): company roster only, a character that is not a starter, not yet recruited, Faith enough. */
export function recruitRefusal(m: MetaSave, id: string): RecruitRefusal {
  const c = characterById(id);
  if (!m.companyRoster || !c || c.Starter) return 'not a recruit';
  if (m.recruits.includes(id)) return 'already in the company';
  if (m.gold < c.RecruitCost) return 'not enough Faith';
  return '';
}
/** Pays the character's RecruitCost in Faith and adds them to the company. The caller saves the meta. */
export function recruit(m: MetaSave, id: string): RecruitRefusal {
  const why = recruitRefusal(m, id);
  if (why !== '') return why;
  m.gold -= characterById(id)!.RecruitCost;
  m.recruits.push(id);
  return '';
}

export const rosterOwns = (m: MetaSave, hero: string): boolean => ownedHeroes(m).includes(hero);

/** The saved party cleaned up: unowned and duplicates dropped, capped, default when empty. */
export function activeParty(m: MetaSave): string[] {
  const out: string[] = [];
  for (const h of m.activeParty) {
    if (out.length >= kActiveSlots) break;
    if (rosterOwns(m, h) && !out.includes(h)) out.push(h);
  }
  if (out.length === 0 && m.companyRoster) {
    out.push(...kDefaultCompanyParty.filter((h) => rosterOwns(m, h)).slice(0, kActiveSlots));
  } else if (out.length === 0) {
    out.push('Warrior', 'Mage');
    if (m.priestUnlocked) out.push(rosterPriestClass()); // the Priestess starts every game; soaks without her keep the Warrior + Mage start
  }
  return out;
}

export const rosterIsActive = (m: MetaSave, hero: string): boolean => activeParty(m).includes(hero);

export enum RosterResult { Added, Removed, NotOwned, PartyFull, LastHero }

export function toggleActiveHero(m: MetaSave, hero: string): RosterResult {
  if (!rosterOwns(m, hero)) return RosterResult.NotOwned;
  const v = activeParty(m);
  const i = v.indexOf(hero);
  if (i >= 0) {
    if (v.length <= 1) return RosterResult.LastHero;
    v.splice(i, 1);
    m.activeParty = v;
    return RosterResult.Removed;
  }
  if (v.length >= kActiveSlots) return RosterResult.PartyFull;
  v.push(hero);
  m.activeParty = v;
  return RosterResult.Added;
}
