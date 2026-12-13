// The 20-character starting roster (Phase Two, Dec 9): characters, the five basic class kits and the passive table. Every row is
// written by tools/roster/roster_workbook.py from art/roster/roster.xlsx (the source of truth) into data/CharacterData.csv,
// data/BasicClassData.csv, data/PassiveData.csv and data/SkillText.csv. A character is a hero whose id ("ftr_01") is its unit name:
// CombatData.findClassRow(id) gives its basic class row with the personal passive added. Pure rules code: no Phaser imports.
import { BasicClassData, CharacterData, PassiveData, SkillText } from '../data/generated';

export interface CharacterRow {
  Id: string; Name: string; Gender: 'Female' | 'Male';
  /** Internal basic class id, a ClassData row (BasicFighter...). */
  Class: string;
  Starter: boolean;
  PersonalPassiveId: string;
  /** A recruit joins the pool once this floor has been cleared (0: from the start). */
  UnlockFloor: number;
  /** Relative chance to appear in a standard recruitment offer. */
  Weight: number;
  DefaultParty: boolean;
  Order: number;
}

export type PassiveTrigger = 'FightStart' | 'EveryNthAttack' | 'OnHitTaken' | 'OnceBelowHealth' | 'WhileBelowHealth' | 'AllyBelowHealth' | 'OnKill'
  | 'OnAbilityCast' | 'OnAllyFall' | 'OnHealGiven' | 'Periodic' | 'Aura';
export const kPassiveTriggers: readonly PassiveTrigger[] = ['FightStart', 'EveryNthAttack', 'OnHitTaken', 'OnceBelowHealth', 'WhileBelowHealth',
  'AllyBelowHealth', 'OnKill', 'OnAbilityCast', 'OnAllyFall', 'OnHealGiven', 'Periodic', 'Aura'];

/** A passive: WHEN (trigger, its value, an internal cooldown in seconds) and, in AbilityEffectData rows with AbilityId = Id, WHAT. */
export interface PassiveRow {
  Id: string; Name: string; Kind: 'Class' | 'Personal';
  /** A basic class id for a class passive, a character id for a personal one. */
  Owner: string;
  Trigger: PassiveTrigger; TriggerValue: number; InternalCooldown: number; Text: string;
}

export interface BasicClassRow { Class: string; DisplayName: string; HexReach: number; AutoCastTime: number; AutoWindup: number; Projectile: boolean }
export interface SkillTextRow { Id: string; Name: string; Text: string; Kind: 'attack' | 'ability'; Owner: string }

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
const n = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const b = (v: unknown): boolean => v === true || v === 'true';

export const kCharacters: readonly CharacterRow[] = (CharacterData as readonly Record<string, unknown>[]).map((r) => ({
  Id: str(r.Id), Name: str(r.Name), Gender: str(r.Gender) === 'Male' ? 'Male' : 'Female', Class: str(r.Class), Starter: b(r.Starter),
  PersonalPassiveId: str(r.PersonalPassiveId), UnlockFloor: n(r.UnlockFloor), Weight: r.Weight === undefined || r.Weight === '' ? 1 : n(r.Weight), DefaultParty: b(r.DefaultParty), Order: n(r.Order),
} as CharacterRow)).sort((x, y) => x.Order - y.Order);

export const kPassives: readonly PassiveRow[] = (PassiveData as readonly Record<string, unknown>[]).map((r) => ({
  Id: str(r.Id), Name: str(r.Name), Kind: str(r.Kind) === 'Class' ? 'Class' : 'Personal', Owner: str(r.Owner),
  Trigger: ((kPassiveTriggers as readonly string[]).includes(str(r.Trigger)) ? str(r.Trigger) : 'FightStart') as PassiveTrigger,
  TriggerValue: n(r.TriggerValue), InternalCooldown: n(r.InternalCooldown), Text: str(r.Text),
}));

export const kBasicClasses: readonly BasicClassRow[] = (BasicClassData as readonly Record<string, unknown>[]).map((r) => ({
  Class: str(r.Class), DisplayName: str(r.DisplayName), HexReach: n(r.HexReach), AutoCastTime: n(r.AutoCastTime), AutoWindup: n(r.AutoWindup), Projectile: b(r.Projectile),
}));
/** The basic class ids, in workbook order (BasicFighter ... BasicRogue). */
export const kBasicClassIds: readonly string[] = kBasicClasses.map((c) => c.Class);

export const kSkillTexts: readonly SkillTextRow[] = (SkillText as readonly Record<string, unknown>[]).map((r) => ({
  Id: str(r.Id), Name: str(r.Name), Text: str(r.Text), Kind: str(r.Kind) === 'ability' ? 'ability' : 'attack', Owner: str(r.Owner),
}));

export const kCharacterIds: readonly string[] = kCharacters.map((c) => c.Id);
export const kStarterIds: readonly string[] = kCharacters.filter((c) => c.Starter).map((c) => c.Id);
/** The company's party on a new save (Recruitment sheet DefaultParty). */
export const kDefaultCompanyParty: readonly string[] = kCharacters.filter((c) => c.DefaultParty).map((c) => c.Id);

export const characterById = (id: string): CharacterRow | undefined => kCharacters.find((c) => c.Id === id);
export const isCharacter = (id: string): boolean => characterById(id) !== undefined;
export const basicClassById = (cls: string): BasicClassRow | undefined => kBasicClasses.find((c) => c.Class === cls);
export const passiveById = (id: string): PassiveRow | undefined => kPassives.find((p) => p.Id === id);
export const skillTextById = (id: string): SkillTextRow | undefined => kSkillTexts.find((s) => s.Id === id);
/** The class a character belongs to ('' for anything else). */
export const characterClass = (id: string): string => characterById(id)?.Class ?? '';
/** "Fighter" for BasicFighter or for a Fighter character; '' otherwise. */
export const basicClassLabel = (idOrClass: string): string => basicClassById(characterClass(idOrClass) || idOrClass)?.DisplayName ?? '';
/** Subject pronoun for skill text. */
export const characterPronoun = (id: string): 'he' | 'she' => (characterById(id)?.Gender === 'Male' ? 'he' : 'she');

/** The pronoun forms text can ask for: {he} {him} {his} {hers} {himself}. */
export type PronounForm = 'he' | 'him' | 'his' | 'hers' | 'himself';
const kPronouns: Record<'Male' | 'Female' | 'Unknown', Record<PronounForm, string>> = {
  Male: { he: 'he', him: 'him', his: 'his', hers: 'his', himself: 'himself' },
  Female: { he: 'she', him: 'her', his: 'her', hers: 'hers', himself: 'herself' },
  Unknown: { he: 'he or she', him: 'him or her', his: 'his or her', hers: 'his or hers', himself: 'himself or herself' },
};
/** A pronoun for a roster character, read from its hidden Gender tag; anything that is not a character (a class id, nothing) reads "he or she". */
export function pronounOf(id: string | undefined, form: PronounForm): string {
  const g = id === undefined ? undefined : characterById(id)?.Gender;
  return kPronouns[g ?? 'Unknown'][form];
}
