// The Heroes screen's hero sheets (director's mockup, Nov 19): every hero the game has, whether it is owned and in the party, and
// the stats it would start a fight with: the class base plus hero level plus Temple gear (in-run Essence is not included).
// The numbers are read from a party unit built exactly as a fight builds it, so the screen cannot drift from combat. Hero levels
// were cut on Nov 19 and came back on Nov 30 (heroLevel.ts). Pure rules code: no Phaser imports.
import { cardDef, cardRankLabel, cardRanked, cardText, type CardWho } from './cards';
import type { ClassDataRow } from './dataTypes';
import { basicClassLabel, characterById, passiveById, skillTextById } from './characters';
import { StatId, type StatResolver } from './statResolver';

/** Every hero on the Heroes screen, in display order. Barbarian and Summoner have no way to be obtained yet (shown locked). */
export const kHeroOrder = ['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner'] as const;

export interface HeroStatLine {
  key: string;
  label: string;
  /** Formatted for the screen: "250", "1.00/s", "40%", "150%". */
  value: string;
  /** The stat is not unlocked in the Temple yet (shown as "Locked"). */
  locked: boolean;
}

export interface HeroSkill {
  id: string; name: string; text: string; kind: 'attack' | 'ability' | 'passive';
  /** Roguelite cards that change this skill (names) and what each one makes it do now, in the same order. Absent when none. */
  cards?: string[];
  extra?: string[];
}

export interface HeroSheet {
  className: string;
  /** Shown name ("Priestess" for the Priest class). */
  label: string;
  /** "Tank", "Healer", "Melee damage"... */
  role: string;
  owned: boolean;
  active: boolean;
  /** Why it cannot be picked ("Not owned yet"), empty when owned. */
  note: string;
  /** Hero level and XP progress (XP replaced the Temple's stat blessings, Nov 30): `have` of `need` XP into the level, none at the cap. */
  level: number;
  xp: { have: number; need: number; capped: boolean };
  stats: HeroStatLine[];
  skills: HeroSkill[];
  /** Roster recruits (company roster): the Faith it costs to recruit this character (0 when owned or not a recruit) and whether it can be bought now. */
  recruitCost?: number;
  canRecruit?: boolean;
  /** Promotion: the advanced classes this hero can become (shown locked from level 1 so the choice is a goal), the chosen one, and what it costs. */
  promotion: HeroPromotion;
  /** Signatures (A rank): what the hero may choose from now (empty before promotion and A rank) and the one chosen ('' for none). */
  signatures: { options: { id: string; name: string; text: string; behavior: boolean }[]; chosen: string; atLevel: number };
  /** Guild rank (read from the level) and the basic class id ('' for a shipped hero). */
  rank: string;
  basicClass: string;
  /** The hero's behavior column and what it can still learn (empty when heroes have no behaviors). */
  behaviors: HeroBehaviors;
}

export interface HeroBehaviors {
  /** Slots used at once and how many behaviors the rank lets the hero know. */
  slots: number;
  available: number;
  /** The column, top to bottom. `on`: in use. `learned`: can be forgotten (a starter cannot). The 'default' tile is one of the rows. */
  rows: { id: string; name: string; text: string; on: boolean; learned: boolean }[];
  /** What could be learned now, and how many picks are open. */
  options: { id: string; name: string; text: string }[];
  pending: number;
}

export interface HeroPromotion {
  paths: { id: string; name: string; blurb: string }[];
  /** Id of the advanced class taken, '' before promotion. */
  chosen: string;
  /** Hero level needed, the Faith fee, and whether it can be bought right now (level reached, not promoted, enough Faith). */
  atLevel: number;
  fee: number;
  canPromote: boolean;
}

/** Shown name: a roster character's name, "Priestess" for the Priest class, a basic class's display name, else the class. */
export function heroLabel(className: string): string {
  const c = characterById(className);
  if (c) return c.Name;
  return className === 'Priest' ? 'Priestess' : basicClassLabel(className) || className;
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'Tank': return 'Tank';
    case 'Healer': return 'Healer';
    case 'MeleeDPS': return 'Melee damage';
    case 'RangedDPS': return 'Ranged damage';
    case 'Support': return 'Support';
  }
  return role;
}

/** Auto Party's order of preference: a tank, a healer, then damage, then support. */
export function rolePriority(role: string): number {
  switch (role) {
    case 'Tank': return 0;
    case 'Healer': return 1;
    case 'RangedDPS': return 2;
    case 'MeleeDPS': return 3;
    case 'Support': return 4;
  }
  return 5;
}

/** Player-facing names and one-line descriptions for the abilities and attacks in AbilityData / ClassData (no numbers, so they cannot
 *  drift from the tuning). Unknown ids fall back to the id itself. */
const kSkillText: Record<string, [string, string]> = {
  MeleeStrike: ['Sword Strike', 'A steady melee attack.'],
  HealOrSmite: ['Searing Light', 'A cast that heals the most hurt ally the moment it finishes, or sends a bolt of light at an enemy when no one needs healing.'],
  FastMelee: ['Twin Blades', 'Quick melee attacks.'],
  MeleeSwing: ['Axe Swing', 'A strong melee attack.'],
  SpiritBolt: ['Spirit Bolt', "A ranged bolt of spirit energy: the cast takes a moment, then the green bolt flies to the target. Meanwhile the Summoner's spirit heals the most hurt ally."],
  RangedBolt: ['Arcane Shot', 'A ranged magic attack: the cast takes a moment, then the bolt flies to the target.'],
  Cleave: ['Steel Arc', 'Every third swing also strikes every enemy close by.'],
  Mercy: ['Mercy', 'Healing that goes beyond what an ally is missing becomes a shield that soaks damage for a few seconds.'],
  GroupHeal: ['Healing Chorus', 'Heals the whole party.'],
  Execute: ['Execute', 'A heavy strike on the weakest enemy.'],
  Rage: ['Rage', 'No longer cast (see Primal Fury). Attacks faster and heals from the damage dealt for a few seconds.'],
  Bloodrush: ['Bloodrush', 'Rushes an enemy, preferring one attacking a vulnerable ally, and lands a powerful blow.'],
  GreaterSpirit: ['Greater Spirit', 'Calls a powerful healing spirit for a while, beside the spirit that always heals alongside.'],
  Fireball: ['Fireball', 'No longer used (see Arcane Bloom). Burns the target and the enemies around it.'],
  PrimalFury: ['Primal Fury', 'Below half health the Barbarian attacks faster and heals from the damage he deals.'],
  Flanker: ['Flanker', 'Deals extra damage to an enemy that is attacking a different hero.'],
  StandingSpirit: ['Standing Spirit', 'A small spirit is always at her side, healing the most hurt ally.'],
  ArcaneMomentum: ['Arcane Momentum', 'Each Arcane Shot at the same target as the last deals more damage, up to a limit; a new target starts over.'],
  ArcaneBloom: ['Arcane Bloom', 'A bloom of arcane force strikes the thickest cluster of enemies in range.'],
};

export function skillOf(id: string, kind: HeroSkill['kind']): HeroSkill {
  const t = kSkillText[id];
  if (t) return { id, name: t[0], text: t[1], kind };
  const r = skillTextById(id) ?? passiveById(id);   // roster kits and passives carry their text in data (roster workbook)
  return { id, name: r ? r.Name : id, text: r ? r.Text : '', kind };
}

/** The class's attack, its ability and any extra abilities (ClassData AutoActionId, AbilityId, ExtraAbilityIds). */
export function heroSkills(row: ClassDataRow): HeroSkill[] {
  const out: HeroSkill[] = [];
  if (row.AutoActionId !== '') out.push(skillOf(row.AutoActionId, 'attack'));
  if (row.AbilityId !== '') out.push(skillOf(row.AbilityId, 'ability'));
  for (const x of row.ExtraAbilityIds) if (x !== '') out.push(skillOf(x, 'ability'));
  if (row.PassiveId !== '') out.push(skillOf(row.PassiveId, 'passive'));
  if (row.AdvancedPassiveId) out.push(skillOf(row.AdvancedPassiveId, 'passive'));   // a promoted hero's advanced class passive
  if (row.PersonalPassiveId) out.push(skillOf(row.PersonalPassiveId, 'passive'));   // a roster character's own passive
  return out;
}

/** The skills as they stand with the cards taken: each skill the cards change lists them with what the skill does because of each. */
export function heroSkillsWithCards(row: ClassDataRow, taken: readonly string[], rankOf?: (id: string) => number, whoOf?: (id: string) => CardWho): HeroSkill[] {
  const list = heroSkills(row);
  for (const s of list) {
    const mine = taken.map((id) => cardDef(id)).filter((d) => d !== undefined && d.skill === s.id && d.owner !== '*');
    if (mine.length > 0) {
      const tag = (d: NonNullable<typeof mine[number]>): string => (rankOf && cardRanked(d.id) ? ` ${cardRankLabel(rankOf(d.id))}` : '');
      s.cards = mine.map((d) => `${d!.name}${tag(d!)}`);
      s.extra = mine.map((d) => cardText(d!.id, rankOf ? rankOf(d!.id) : undefined, undefined, whoOf?.(d!.id)));
    }
  }
  return list;
}

/** The six stat lines of the mockup, read from a party unit's resolved stats. `unlocked(stat)` says whether a Temple stat is unlocked. */
export function heroStatLines(stats: StatResolver, unlocked: (stat: string) => boolean): HeroStatLine[] {
  const g = (s: StatId): number => stats.get(s);
  const whole = (v: number): string => Math.round(v).toLocaleString('en-US');
  const pct = (v: number, digits: number): string => `${(Math.round(v * 10 ** digits) / 10 ** digits).toFixed(digits)}%`;
  const line = (key: string, label: string, value: string, lockKey?: string): HeroStatLine => {
    const locked = lockKey !== undefined && !unlocked(lockKey);
    return { key, label, value: locked ? 'Locked' : value, locked };
  };
  return [
    line('Health', 'Health', whole(g(StatId.Health))),
    line('Damage', 'Damage', (Math.round(g(StatId.Damage) * 10) / 10).toString()),
    line('AttackSpeed', 'Attack Speed', `${g(StatId.AttackSpeed).toFixed(2)}/s`),
    line('DefensePct', 'Defense', pct(g(StatId.DefensePercent), 0)),
    line('CritChance', 'Crit Chance', pct(g(StatId.CritChance) * 100, 1), 'CritChance'),
    // Crit Factor starts at 150% of normal damage once unlocked (director, Nov 19; CombatConfig baseCritFactor).
    line('CritFactor', 'Crit Factor', pct(g(StatId.CritFactor) * 100, 0), 'CritFactor'),
  ];
}
