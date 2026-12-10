// Roster port (Core/Roster.h): which heroes are owned and which go on the next expedition (draft rules, Nov 18).
// Four heroes are owned (director, Nov 21: unlock them all for the prototype; Barbarian and Summoner locked Nov 30 until tuned; how heroes are earned is decided later). The default party is
// Warrior, Mage and Priestess (the Priestess joins it once granted; see runManager.grantStartingPriest). Up to kActiveSlots (four since Nov 28) active, at least one.
import type { MetaSave } from './metaSave';
import { characterById, kCharacterIds, kDefaultCompanyParty, kStarterIds } from './characters';
import { kProgression, renownForPermit, type ProgressionConfig } from './progression';
import { Rng } from './rng';

/** The shipped-heroes mode's party size (tests, soaks). The company roster uses partySlots(). */
export const kActiveSlots = 4;
/** Heroes per expedition for this save: the company starts with StartingPartySlots and gains the fourth slot at its milestone. */
export const partySlots = (m: MetaSave, c: ProgressionConfig = kProgression): number => (m.companyRoster ? (m.slot4 ? c.maxSlots : c.startingSlots) : kActiveSlots);
/** Training 1 (company roster, not yet done): the party is fixed to the Training party. */
export const inTraining = (m: MetaSave): boolean => m.companyRoster && !m.tutorialDone;
/** Which Training the next expedition is (director Dec 9): 1 = the fixed-party Training, 2 = change the party and take a short
 *  expedition, 0 = Training is over (or the shipped-heroes mode). */
export const trainingStage = (m: MetaSave): 0 | 1 | 2 => (!m.companyRoster ? 0 : !m.tutorialDone ? 1 : !m.training2Done ? 2 : 0);
/** Both Trainings are over: recruitment opens. */
export const trainingOver = (m: MetaSave): boolean => trainingStage(m) === 0;
export const rosterPriestClass = (): string => 'Priest';

export const kAllHeroes = ['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', 'Dragoon'];
/** Heroes held back until they are tuned (director Nov 30): not pickable, not in Auto Party. How heroes are earned is revisited after the course. */
export const kLockedHeroes: readonly string[] = ['Barbarian', 'Summoner'];
export const heroLockNote = 'Locked: still being tuned';
export function ownedHeroes(_m: MetaSave): string[] {
  if (_m.companyRoster) {   // a new company has only the Training party; the other starters join when Training 1 is over (director Dec 9)
    const starters = _m.tutorialDone ? kStarterIds : kStarterIds.filter((id) => kProgression.tutorialParty.includes(id));
    return kCharacterIds.filter((id) => starters.includes(id) || _m.recruits.includes(id));
  }
  return kAllHeroes.filter((h) => !kLockedHeroes.includes(h));
}
/** Every hero the roster screens list, in order: the 20 characters (company roster) or the shipped heroes. */
export const heroPool = (m: MetaSave): readonly string[] => (m.companyRoster ? kCharacterIds : kAllHeroes);

// ------------------------------------------------------------------ recruitment (new-player session, Dec 9)
// Permits buy recruits: a standard offer (OfferSize candidates from different classes, pick one; saved, so a reload cannot reroll it)
// or a direct hire of one chosen character (dearer, deterministic). Permits come from Training once and from Renown, which every
// expedition earns from what it achieved (rooms, elites, floors, new best floors, bosses, victory); each permit needs more Renown.

/** The floor a character's recruitment needs cleared, and whether this save has cleared it (best floor reached is one deeper). */
export const recruitUnlocked = (m: MetaSave, id: string): boolean => { const c = characterById(id); return !!c && (c.UnlockFloor <= 0 || m.bestFloor > c.UnlockFloor); };
export const recruitLockText = (id: string): string => { const c = characterById(id); return c && c.UnlockFloor > 0 ? `Clear Floor ${c.UnlockFloor} to meet them` : ''; };

/** Recruits that can be offered or hired now: not starters, not in the company, unlock met. */
export function eligibleRecruits(m: MetaSave): string[] {
  if (!m.companyRoster) return [];
  return kCharacterIds.filter((id) => !characterById(id)!.Starter && !m.recruits.includes(id) && recruitUnlocked(m, id));
}
/** Recruits not in the company yet, eligible or not (the pool the player works toward). */
export const unrecruited = (m: MetaSave): string[] => kCharacterIds.filter((id) => !characterById(id)!.Starter && !m.recruits.includes(id));

export type RecruitRefusal = '' | 'not a recruit' | 'already in the company' | 'not met yet' | 'not enough permits' | 'finish Training first'
  | 'choose from your offer first' | 'no one left to recruit' | 'no offer to choose from' | 'not in this offer';

/** Why a standard offer cannot be drawn now ('' when it can). */
export function drawRefusal(m: MetaSave, c: ProgressionConfig = kProgression): RecruitRefusal {
  if (!m.companyRoster) return 'not a recruit';
  if (!trainingOver(m)) return 'finish Training first';
  if (m.recruitOffer.length > 0) return 'choose from your offer first';
  if (eligibleRecruits(m).length === 0) return 'no one left to recruit';
  if (m.permits < c.permitCostStandard) return 'not enough permits';
  return '';
}

/** Rolls a standard offer: up to OfferSize distinct eligible characters, by Weight, each from a class not yet in the offer while
 *  any such class is left (so the first offer shows three different classes). Deterministic from the save seed and the roll count. */
export function rollOffer(m: MetaSave, c: ProgressionConfig = kProgression): string[] {
  const pool = eligibleRecruits(m);
  const rng = new Rng((BigInt(m.saveSeed >>> 0) << 20n) ^ BigInt(m.recruitRolls + 1) * 0x9e3779b1n);
  const out: string[] = [];
  const size = Math.min(c.offerSize, pool.length);
  while (out.length < size) {
    const left = pool.filter((id) => !out.includes(id));
    const fresh = left.filter((id) => !out.some((o) => characterById(o)!.Class === characterById(id)!.Class));
    const from = fresh.length > 0 ? fresh : left;
    out.push(from[rng.pickWeighted(from.map((id) => Math.max(0.0001, characterById(id)!.Weight)))]);
  }
  return out;
}

/** Spends the permits and saves the new offer in the meta. The caller saves the meta. */
export function drawOffer(m: MetaSave, c: ProgressionConfig = kProgression): RecruitRefusal {
  const why = drawRefusal(m, c);
  if (why !== '') return why;
  m.recruitOffer = rollOffer(m, c);
  m.recruitRolls += 1;
  m.permits -= c.permitCostStandard;
  return '';
}

/** Takes one character from the saved offer into the company; the others go back to the pool. */
export function pickFromOffer(m: MetaSave, id: string): RecruitRefusal {
  if (m.recruitOffer.length === 0) return 'no offer to choose from';
  if (!m.recruitOffer.includes(id)) return 'not in this offer';
  if (m.recruits.includes(id)) return 'already in the company';
  m.recruits.push(id);
  m.recruitOffer = [];
  return '';
}

/** Why `id` cannot be hired directly now ('' when it can). */
export function hireRefusal(m: MetaSave, id: string, c: ProgressionConfig = kProgression): RecruitRefusal {
  const ch = characterById(id);
  if (!m.companyRoster || !ch || ch.Starter) return 'not a recruit';
  if (m.recruits.includes(id)) return 'already in the company';
  if (!trainingOver(m)) return 'finish Training first';
  if (!recruitUnlocked(m, id)) return 'not met yet';
  if (m.recruitOffer.length > 0) return 'choose from your offer first';
  if (m.permits < c.permitCostDirect) return 'not enough permits';
  return '';
}
/** Pays PermitCostDirect permits and adds `id` to the company. The caller saves the meta. */
export function hireDirect(m: MetaSave, id: string, c: ProgressionConfig = kProgression): RecruitRefusal {
  const why = hireRefusal(m, id, c);
  if (why !== '') return why;
  m.permits -= c.permitCostDirect;
  m.recruits.push(id);
  return '';
}

/** Adds Renown; every time it reaches the next permit's need, a permit is earned (and the need grows). Returns permits earned. */
export function addRenown(m: MetaSave, amount: number, c: ProgressionConfig = kProgression): number {
  if (amount <= 0) return 0;
  m.renown += Math.round(amount);
  let got = 0;
  while (m.renown >= renownForPermit(m.permitsEarned, c)) {
    m.renown -= renownForPermit(m.permitsEarned, c);
    m.permitsEarned += 1;
    m.permits += 1;
    got += 1;
  }
  if (got > 0 && !m.notices.includes('permit')) m.notices.push('permit');
  return got;
}

/** Training 1 is over: the other starters join and party choice opens; Training 2 is next. True when it just ended. */
export function completeTutorial(m: MetaSave): boolean {
  if (!m.companyRoster || m.tutorialDone) return false;
  m.activeParty = activeParty(m);   // the Training party stays as the party until the player changes it (Training 2 asks them to)
  m.tutorialDone = true;
  return true;
}

/** Training 2 is over (and so Training 1): normal expeditions and recruitment open, and Training's permits are paid, once per save.
 *  True when it just ended. */
export function completeTraining2(m: MetaSave, c: ProgressionConfig = kProgression): boolean {
  if (!m.companyRoster || m.training2Done) return false;
  completeTutorial(m);
  m.training2Done = true;
  if (!m.tutorialRewarded) {
    m.tutorialRewarded = true;
    m.permits += c.tutorialPermits;
    if (!m.notices.includes('tutorial')) m.notices.push('tutorial');
  }
  return true;
}

/** Training 2 asks the player to change the party: it may begin once the party holds a hero who was not in Training 1. */
export const training2Ready = (m: MetaSave): boolean => activeParty(m).some((h) => !kProgression.tutorialParty.includes(h));

/** The fourth slot unlocks for good once the company's best floor is past FourthSlotFloor. True when it just unlocked. */
export function checkSlotUnlock(m: MetaSave, c: ProgressionConfig = kProgression): boolean {
  if (!m.companyRoster || m.slot4 || c.maxSlots <= c.startingSlots || m.bestFloor <= c.fourthSlotFloor) return false;
  m.slot4 = true;
  if (!m.notices.includes('slot4')) m.notices.push('slot4');
  return true;
}

export const rosterOwns = (m: MetaSave, hero: string): boolean => ownedHeroes(m).includes(hero);

/** The saved party cleaned up: unowned and duplicates dropped, capped, default when empty. */
export function activeParty(m: MetaSave): string[] {
  const out: string[] = [];
  const slots = partySlots(m);
  if (inTraining(m)) return kProgression.tutorialParty.filter((h) => rosterOwns(m, h)).slice(0, slots);
  for (const h of m.activeParty) {
    if (out.length >= slots) break;
    if (rosterOwns(m, h) && !out.includes(h)) out.push(h);
  }
  if (out.length === 0 && m.companyRoster) {
    out.push(...kDefaultCompanyParty.filter((h) => rosterOwns(m, h)).slice(0, slots));
  } else if (out.length === 0) {
    out.push('Warrior', 'Mage');
    if (m.priestUnlocked) out.push(rosterPriestClass()); // the Priestess starts every game; soaks without her keep the Warrior + Mage start
  }
  return out;
}

export const rosterIsActive = (m: MetaSave, hero: string): boolean => activeParty(m).includes(hero);

export enum RosterResult { Added, Removed, NotOwned, PartyFull, LastHero, /** Training: the party is fixed. */ Locked }

export function toggleActiveHero(m: MetaSave, hero: string): RosterResult {
  if (!rosterOwns(m, hero)) return RosterResult.NotOwned;
  if (inTraining(m)) return RosterResult.Locked;
  const v = activeParty(m);
  const i = v.indexOf(hero);
  if (i >= 0) {
    if (v.length <= 1) return RosterResult.LastHero;
    v.splice(i, 1);
    m.activeParty = v;
    return RosterResult.Removed;
  }
  if (v.length >= partySlots(m)) return RosterResult.PartyFull;
  v.push(hero);
  m.activeParty = v;
  return RosterResult.Added;
}
