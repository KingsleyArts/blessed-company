// Roguelite pivot (branch roguelite-cards, director Nov 28): in-run upgrades are CARDS picked 1 of 3 instead of Essence stat ranks.
// A card changes how a hero's attack, ability or passive works; it never adds a flat stat rank. Pure rules code: no Phaser imports.
// DRAFT numbers: every value a card uses lives in the CARD_NUM table below so the numbers are in one place (CardData.csv is the intended
// home once the set is final; kept in code while the set is still moving).
import { Rng } from './rng';
import { characterClass, pronounOf, type PronounForm } from './characters';
import { AdvancedClassData } from '../data/generated';

export type CardKind = 'active' | 'passive' | 'basic' | 'synergy' | 'party';
export type CardRarity = 'common' | 'rare' | 'epic';

export interface CardDef {
  id: string;
  name: string;
  /** The hero the card is attached to ('*' for a party card). Synergy cards belong to the hero whose skill they change. */
  owner: string;
  /** Other classes that must be in the party for the card to be offered (synergy cards). */
  needs: string[];
  kind: CardKind;
  rarity: CardRarity;
  /** The skill id (ClassData AutoActionId / AbilityId / PassiveId) the card changes; '' for party cards. Drives the hero sheet text. */
  skill: string;
  /** One sentence: what the skill does once the card is taken. Read both on the card and in the hero sheet. */
  text: string;
  /** Cards of the same hero that cannot be taken together with this one. */
  vs: string[];
}

const c = (id: string, name: string, owner: string, kind: CardKind, rarity: CardRarity, skill: string, text: string, vs: string[] = [], needs: string[] = []): CardDef =>
  ({ id, name, owner, needs, kind, rarity, skill, text, vs });

/** Every number a card uses (DRAFT). */
export const CARD_NUM = {
  rallyingCryReduction: 0.10, gravityTauntSeconds: 3, gravityPullStop: 170, reprisalRadius: 300,
  steelStormEvery: 2, steelStormRadius: 1.5, bulwarkAbove: 0.7, bulwarkReduction: 0.10,
  lastStandSeconds: 5, shieldBashEvery: 4, shieldBashSeconds: 1, sunderStep: 0.05, sunderMax: 5, sunderSeconds: 6,
  echoDelay: 2, echoFraction: 0.5, wardShield: 0.12, wardSeconds: 10, litanySeconds: 3, martyrFraction: 1,
  graceFraction: 1.5, graceCap: 0.25, lastRitesHp: 0.3, chainFraction: 0.5, gentleReduction: 0.10, gentleSeconds: 3,
  lingerSeconds: 4, lingerFraction: 0.3, twinDelay: 1.5, wideRadius: 1.3, wideCooldown: 1, overStacks: 8,
  surgeShots: 3, surgeSpeed: 0.4, glassDamage: 0.4, glassTaken: 0.3, pierceFraction: 0.6, pierceReach: 260, chainBounceEvery: 4, chainBounceTargets: 3, chainBounceFraction: 0.5,
  coupThreshold: 0.5, coupMult: 2, danceHits: 3, /** Blade Dance: each hit's share of damage at Rank I, II, III. */ danceScale: [1.1, 1.15, 1.2], backstabBonus: 0.6, ghostSeconds: 2,
  quickChance: 0.15, poisonFraction: 0.15, poisonSeconds: 4, poisonMax: 3,
  chainRushLeft: 2, chainRushWindow: 3, rampageHits: 3, /** Rampage: each hit's share of the usual Bloodrush hit at Rank I, II, III. */ rampageScale: [0.4, 0.5, 0.6], draggedSeconds: 1.5, priceBelow: 0.75, priceDrain: 0.005, undyingBelow: 0.25, thickReduction: 0.2,
  cleaveFraction: 0.5, gripStep: 0.04, gripMax: 5,
  twinPower: 0.6, burstFraction: 1.5, burstRadius: 300, bondShare: 0.3, wispFraction: 0.25, siphonFraction: 0.05,
  pullBloomBonus: 0.25, slowFraction: 0.3, slowSeconds: 3, wallShield: 0.3, steelSpeed: 0.2, steelSeconds: 5, mendingFraction: 0.03, mendingSeconds: 3,
  packBonus: 0.4, packSeconds: 5, furyExtend: 5, linkShare: 0.25,
  windHeal: 0.08, veteranCharge: 0.25, edgeDiscount: 0.2, surgeGauge: 0.15, slayerBonus: 0.25, overtimeCdr: 0.35,
} as const;

/** The basic-class Essences' numbers (DRAFT, director Dec 12: the draft pool goes in as written and is tuned in play tests). Each is the full
 *  (Rank III) value; ranks scale it by 50% / 75% / 100% unless a comment says otherwise. Seconds are seconds, fractions are shares. */
export const ESS = {
  // Fighter
  pommelEvery: 4, pommelStun: 1, sweepFraction: 0.5, exposeStep: 0.04, exposeMax: 5, exposeSeconds: 6, paceStep: 0.10, breathHeal: 0.02,
  longBrace: 2, braceTogether: 0.20, slamFraction: 1.0, slamSlow: 0.3, slamSlowSeconds: 2, spikeFraction: 0.2, unbreakableShield: 0.20, unbreakableCdr: 3,
  /** Phalanx: Shield Wall's 15% rises by this much x rank. */ phalanxAdd: 0.05, shoulderBonus: 0.10, holdReduction: 0.10, holdRegen: 0.01, holdAllies: 2,
  /** Wide Wall: allies 2 hexes away get this share of Shield Wall. */ wideWallShare: 0.66, guardianBelow: 0.3, /** Guardian's Oath: 15% + this x rank. */ guardianAdd: 0.15,
  // Healer
  splashFraction: 0.5, steadyBelow: 0.4, steadyBonus: 0.20, moteBonus: 0.5, moteSlow: 0.2, moteSlowSeconds: 1.5, renewalFraction: 0.3, renewalSeconds: 4,
  closeCare: 0.20, /** Watchful Eye: the 70% line rises by this x rank. */ watchfulAdd: 0.10, calmingSlow: 0.30, calmingSeconds: 3, tideDelay: 2, tideFraction: 0.5,
  brimmingCap: 0.10, brimmingSeconds: 4, tidalSpeed: 0.20, tidalSeconds: 5, /** Thick Remedy: 5% + this x rank. */ thickAdd: 0.03, longRemedy: 4,
  backlashFraction: 1.0, touchShield: 0.03, touchSeconds: 4, touchEvery: 4, graceHeal: 0.30,
  // Caster
  forkFraction: 0.6, focusStep: 0.08, focusMax: 5, staticStep: 0.10, staticMax: 3, staticSeconds: 2, quickStudy: 0.15, farHexes: 3, farBonus: 0.20,
  wideBurstFraction: 1.0, afterDelay: 1.5, afterFraction: 0.7, riftSeconds: 4, riftFraction: 0.3, /** Binding Burst: 30% + this x rank, for bindSeconds. */ bindAdd: 0.15, bindSeconds: 3,
  cascadeFraction: 0.8, quickChargeEvery: 3, /** Overload: 60% + this x rank. */ overloadAdd: 0.30, groundSlow: 0.2, groundSeconds: 2, feedback: 1,
  distanceHexes: 2, distanceBonus: 0.20,
  // Archer
  nockEvery: 5, nockFraction: 1.0, pierceFraction: 0.6, markBonus: 0.06, markSeconds: 4, quickDraw: 0.15, crippleSlow: 0.15, crippleSeconds: 1.5, crippleBonus: 0.20,
  deepPin: 2, nailSeconds: 1, volleyFraction: 0.8, finishBelow: 0.4, finishBonus: 0.5, finishCdr: 3, eagleHexes: 3, eagleBonus: 0.20,
  /** Steadier Aim: 20% + this x rank. */ aimAdd: 0.10, composureCrit: 0.10, /** Light Feet: seconds between hops at Rank I, II, III. */ lightFeet: [8, 7, 6], unshaken: 2,
  deadeyeEvery: 4, deadeyeFactor: 0.5,
  // Rogue
  envenomFraction: 0.10, envenomSeconds: 4, envenomMax: 3, flurryEvery: 5, flurryFraction: 1.0, flankBonus: 0.20, openingBonus: 0.25, bloodThief: 0.06,
  longShadowBonus: 0.20, vanish: 1, hamstring: 0.40, hamstringSeconds: 3, twinShadows: 0.8, coupBelow: 0.4, coupBonus: 0.5, adrenaline: 0.20, adrenalineSeconds: 4,
  nearMissWindow: 3, nearMiss: 4, slipAway: 0.30, slipSeconds: 3, spreeStep: 0.20, spreeMax: 3, danceFraction: 1.0,
  // Synergy
  anvil: 0.20, groundedShield: 0.04, groundedSeconds: 4, coveringFire: 0.20, fortifiedFlank: 0.20, blessedBrace: 0.30, manaTide: 2, spotter: 0.20, spotterSeconds: 3,
  fieldMedic: 0.20, slowedPrey: 0.20, cutthroat: 0.20, shadowPin: 0.30,
  // Party
  tightStep: 0.04, tightMax: 2, skirmish: 0.06, eliteHunters: 0.20, firstStrike: 0.20, firstStrikeSeconds: 3, rally: 0.20, wardingStart: 0.08,
} as const;

/** The advanced-class Essences' numbers (DRAFT, director Dec 16: built as drafted in reports/plans/new-advanced-classes.md, tuned to the
 *  balance pass). Lists are the value at Rank I, II, III; single numbers are the full (Rank III) value, scaled 50% / 75% / 100% by rank. */
export const ADVE = {
  // Stormcaller
  longArcJumps: [1, 1, 2], longArcHexes: 1, cleanCurrent: [0.85, 0.92, 1.0], thunderclap: 2, deepShock: [0.15, 0.175, 0.20],
  liveWireHexes: 2, liveWire: 1.0, stormFrontCount: 2, stormFront: 0.80,
  // Sharpshooter
  steadyBreath: 0.4, heartseeker: [0.05, 0.125, 0.20], secondArrow: [5, 6.5, 8], silencing: 4, fartherStill: [0.11, 0.13, 0.15], highGround: 0.6,
  // Trapper
  ironJaws: 1, barbed: 0.30, barbedSeconds: 4, trapLineMax: [3, 3, 4], trapLineCdr: [1.5, 2.25, 3], baitHexes: 2, bait: 2, noWayOut: [0.40, 0.50, 0.60], springLoaded: [2, 3, 4],
  // Duelist
  calledOut: 2, disarm: [0.35, 0.425, 0.50], toTheLastAbove: 0.6, toTheLast: 0.5, quickWrist: [3.5, 3, 2.5], counter: 0.8, unbroken: 0.08,
} as const;

/** Ids of the advanced classes (data/AdvancedClassData.csv): an Essence owned by one belongs to the roster heroes promoted to it. */
export const kAdvancedOwners: ReadonlySet<string> = new Set((AdvancedClassData as readonly Record<string, unknown>[]).map((r) => String(r.Id)));

export const kCardPool: readonly CardDef[] = [
  // ---- Warrior
  c('steel_storm', 'Steel Storm', 'Warrior', 'passive', 'rare', 'Cleave', 'Steel Arc (the Warrior\'s sweep that hits every enemy close by) covers a circle {25%|37.5%|50%} wider. At Rank III it also triggers every 2nd swing instead of every 3rd.'),
  c('bulwark_stance', 'Bulwark Stance', 'Warrior', 'passive', 'common', 'Cleave', 'While above 70% health the Warrior takes {5%|7.5%|10%} less damage.'),
  c('bloodied_banner', 'Bloodied Banner', 'Warrior', 'passive', 'epic', 'Cleave', 'Once per fight, a Warrior who would fall stays up at 1 health for {2.5 s|3.75 s|5 s}.'),
  c('shield_bash', 'Shield Bash', 'Warrior', 'basic', 'common', 'MeleeStrike', 'Every 4th strike stuns the target for {0.5 s|0.75 s|1 s}.'),
  c('sundering_blows', 'Sundering Blows', 'Warrior', 'basic', 'rare', 'MeleeStrike', 'Each strike makes the target take {2.5%|3.75%|5%} more damage from everyone, stacking up to 5 times, for 6 s.'),
  // ---- Priestess
  c('echoing_chorus', 'Echoing Chorus', 'Priest', 'active', 'common', 'GroupHeal', 'Healing Chorus sounds again 2 s later, healing for {25%|37.5%|50%} as much.', ['radiant_ward']),
  c('radiant_ward', 'Radiant Ward', 'Priest', 'active', 'rare', 'GroupHeal', 'Healing Chorus also gives every ally a Mercy shield worth {6%|9%|12%} of their max health, even at full health.', ['echoing_chorus']),
  c('litany', 'Litany', 'Priest', 'active', 'rare', 'GroupHeal', 'Healing Chorus comes back {1.5 s|2.25 s|3 s} sooner for every ally that was below half health when it was cast.'),
  c('overflowing_grace', 'Overflowing Grace', 'Priest', 'passive', 'rare', 'Mercy', 'Mercy turns {75%|112%|150%} of overheal into shield, and the shield can reach {12.5%|19%|25%} of max health.', ['martyrs_mercy']),
  c('martyrs_mercy', 'Martyr\'s Mercy', 'Priest', 'passive', 'rare', 'Mercy', 'A Mercy shield that runs out explodes, hurting the closest enemy for {50%|75%|100%} of what was left in it.', ['overflowing_grace']),
  c('last_rites', 'Last Rites', 'Priest', 'passive', 'epic', 'Mercy', 'Once per floor, the first hero to fall is revived at {15%|22.5%|30%} health.'),
  c('searing_chain', 'Searing Chain', 'Priest', 'basic', 'common', 'HealOrSmite', 'Searing Light jumps to a second enemy for {25%|37.5%|50%} damage.'),
  c('gentle_hands', 'Gentle Hands', 'Priest', 'basic', 'common', 'HealOrSmite', 'Each heal also gives its target {5%|7.5%|10%} less damage taken for 3 s.'),
  // ---- Mage
  c('lingering_bloom', 'Lingering Bloom', 'Mage', 'active', 'rare', 'ArcaneBloom', 'Arcane Bloom leaves a field for 4 s that hurts enemies each second for {15%|22.5%|30%} of Bloom\'s damage.', ['twin_bloom']),
  c('twin_bloom', 'Twin Bloom', 'Mage', 'active', 'rare', 'ArcaneBloom', 'Arcane Bloom strikes the same spot again 1.5 s later for {50%|75%|100%} of its damage.', ['lingering_bloom']),
  c('wide_bloom', 'Wide Bloom', 'Mage', 'active', 'common', 'ArcaneBloom', 'Arcane Bloom covers an area {15%|22.5%|30%} wider, but its cooldown is {0.5 s|0.75 s|1 s} longer.'),
  c('overcharged_momentum', 'Overcharged Momentum', 'Mage', 'passive', 'rare', 'ArcaneMomentum', 'Arcane Momentum can build up to {6|7|8} stacks (normally 5) and no longer resets when the target changes.'),
  c('mana_surge', 'Mana Surge', 'Mage', 'passive', 'common', 'ArcaneMomentum', 'After Arcane Bloom, the Mage\'s next 3 shots come {20%|30%|40%} faster.'),
  c('glass_cannon', 'Glass Cannon', 'Mage', 'passive', 'epic', 'ArcaneMomentum', 'The Mage deals {20%|30%|40%} more damage but takes 30% more damage.'),
  c('piercing_bolt', 'Piercing Bolt', 'Mage', 'basic', 'common', 'RangedBolt', 'Arcane Shot also hits a second enemy behind the target for {30%|45%|60%} damage.', ['chain_lightning']),
  c('chain_lightning', 'Chain Lightning', 'Mage', 'basic', 'rare', 'RangedBolt', 'Every 4th Arcane Shot bounces to {1|2|3} more enemies for {25%|37.5%|50%} damage.', ['piercing_bolt']),
  // ---- Assassin
  c('coup_de_grace', 'Coup de Grace', 'Assassin', 'active', 'rare', 'Execute', 'Execute deals {1.5|1.75|2} times damage to an enemy under 50% health, and comes back at once if it kills.', ['blade_dance']),
  c('shadowstep', 'Unseen Strike', 'Assassin', 'active', 'common', 'Execute', 'Execute teleports the Assassin behind the target.'),
  c('blade_dance', 'Blade Dance', 'Assassin', 'active', 'rare', 'Execute', 'Execute becomes three quick hits on the three weakest enemies, each dealing {110%|115%|120%} of the Assassin\'s damage (a normal Execute deals 300%).', ['coup_de_grace']),
  c('backstab', 'Backstab', 'Assassin', 'passive', 'common', 'Flanker', 'Flanker\'s bonus damage rises from +30% to +{45%|52.5%|60%}.'),
  c('opportunist', 'Opportunist', 'Assassin', 'passive', 'rare', 'Flanker', 'Flanker also applies to enemies that are stunned, slowed or casting, at {50%|75%|100%} of its normal bonus.'),
  c('ghost', 'Ghost', 'Assassin', 'passive', 'epic', 'Flanker', 'After a kill the Assassin cannot be targeted for {1 s|1.5 s|2 s}. Enemies that were attacking the Assassin return to it afterwards.'),
  c('quick_hands', 'Quick Hands', 'Assassin', 'basic', 'common', 'FastMelee', 'Each hit has a {7.5%|11%|15%} chance to give a free extra attack.'),
  c('poisoned_edges', 'Poisoned Edges', 'Assassin', 'basic', 'common', 'FastMelee', 'Hits poison the target for {7.5%|11%|15%} of the hit per second for 4 s, stacking up to 3 times.'),
  // ---- Barbarian
  c('chain_rush', 'Chain Rush', 'Barbarian', 'active', 'rare', 'Bloodrush', 'When the enemy Bloodrush hit dies within 3 s, by anyone\'s hand, Bloodrush\'s remaining cooldown is cut by {50%|75%|100%}, down to a minimum of 2 s.', ['rampage']),
  c('rampage', 'Rampage', 'Barbarian', 'active', 'rare', 'Bloodrush', 'Bloodrush lands as three quick hits on its target, each for {40%|50%|60%} of the usual hit.', ['chain_rush']),
  c('dragged_under', 'Dragged Under', 'Barbarian', 'active', 'common', 'Bloodrush', 'The enemy Bloodrush hits is held in place for {0.75 s|1.1 s|1.5 s}.'),
  c('blood_price', 'Blood Price', 'Barbarian', 'passive', 'rare', 'PrimalFury', 'Primal Fury starts below {62%|69%|75%} health instead of 50%, but the Barbarian loses 0.5% of health every second while it is on.', ['undying_fury']),
  c('undying_fury', 'Undying Fury', 'Barbarian', 'passive', 'epic', 'PrimalFury', 'Below 25% health, Primal Fury is {1.5|1.75|2} times as strong. At Rank III the Barbarian also survives one fatal blow per floor at 1 health.', ['blood_price']),
  c('thick_skin', 'Thick Skin', 'Barbarian', 'passive', 'common', 'PrimalFury', 'Primal Fury also gives {10%|15%|20%} less damage taken.'),
  c('cleaving_swings', 'Cleaving Swings', 'Barbarian', 'basic', 'common', 'MeleeSwing', 'Swings also hit the enemy beside the target for {25%|37.5%|50%} damage.'),
  c('frenzied_grip', 'Frenzied Grip', 'Barbarian', 'basic', 'common', 'MeleeSwing', 'Each swing at the same target adds {2%|3%|4%} attack speed, up to 5 times.'),
  // ---- Summoner
  c('twin_greaters', 'Twin Greaters', 'Summoner', 'active', 'rare', 'GreaterSpirit', 'Greater Spirit calls a second spirit that follows with {30%|45%|60%} of its strength. Enemies cannot target the second spirit.'),
  c('eternal_guardian', 'Eternal Guardian', 'Summoner', 'active', 'rare', 'GreaterSpirit', 'Greater Spirit stays until it is destroyed, and its cooldown only runs once it is gone. (One rank: it does not rank up.)'),
  c('spirit_burst', 'Spirit Burst', 'Summoner', 'active', 'common', 'GreaterSpirit', 'Greater Spirit bursts when it is called and again when it fades, hurting every enemy close by for {75%|112%|150%} damage.'),
  c('bonded_spirit', 'Bonded Spirit', 'Summoner', 'passive', 'common', 'StandingSpirit', 'The standing spirit takes on {15%|22.5%|30%} of the Summoner\'s attack speed.'),
  c('healing_wisp', 'Healing Wisp', 'Summoner', 'passive', 'rare', 'StandingSpirit', 'The standing spirit\'s pulses also hurt the closest enemy for {12.5%|19%|25%} of the heal.'),
  c('legion', 'Legion', 'Summoner', 'passive', 'epic', 'StandingSpirit', 'A second standing spirit follows the party. (One rank: it does not rank up.)'),
  c('piercing_spirit_bolt', 'Piercing Spirit Bolt', 'Summoner', 'basic', 'common', 'SpiritBolt', 'Spirit Bolt also hits a second enemy for {30%|45%|60%} damage.'),
  c('soul_siphon', 'Soul Siphon', 'Summoner', 'basic', 'common', 'SpiritBolt', 'Each enemy the Summoner or the spirits kill heals the most hurt hero for {2.5%|3.75%|5%} of that hero\'s health.'),
  // ---- Synergy
  c('pull_and_bloom', 'Pull and Bloom', 'Mage', 'synergy', 'rare', 'ArcaneBloom', 'Enemies the Warrior has taunted take {12.5%|19%|25%} more damage from Arcane Bloom.', [], ['Warrior']),
  c('frozen_fury', 'Frozen Fury', 'Mage', 'synergy', 'rare', 'ArcaneBloom', 'Arcane Bloom slows enemies the Warrior has taunted by {15%|22.5%|30%} for 3 s.', [], ['Warrior']),
  c('sanctified_steel', 'Sanctified Steel', 'Priest', 'synergy', 'common', 'GroupHeal', 'Healing Chorus gives melee allies {10%|15%|20%} attack speed for 5 s.'),
  c('mending_bloom', 'Mending Bloom', 'Mage', 'synergy', 'rare', 'ArcaneBloom', 'Allies standing in Arcane Bloom\'s area are healed {1.5%|2.25%|3%} of their max health each second for 3 s.', [], ['Priest']),
  c('pack_hunters', 'Pack Hunters', 'Assassin', 'synergy', 'rare', 'Execute', 'An enemy hit by Bloodrush takes {20%|30%|40%} more damage from the Assassin for 5 s.', [], ['Barbarian']),
  c('bonded_fury', 'Bonded Fury', 'Barbarian', 'synergy', 'rare', 'PrimalFury', 'Healing the Barbarian while he is below half health keeps Primal Fury on {2.5 s|3.75 s|5 s} longer.', [], ['Priest']),
  c('spirit_link', 'Spirit Link', 'Summoner', 'synergy', 'rare', 'GreaterSpirit', 'While a Greater Spirit lives it takes {12.5%|19%|25%} of the Warrior\'s incoming damage.', [], ['Warrior']),
  // ---- Party
  c('second_wind', 'Second Wind', '*', 'party', 'common', '', 'After each room every living hero regains {4%|6%|8%} of their health.'),
  c('veteran_tactics', 'Veteran Tactics', '*', 'party', 'common', '', 'Cooldowns start each fight {12.5%|19%|25%} charged.'),
  c('fortunes_edge', 'Fortune\'s Edge', '*', 'party', 'common', '', 'Miracles cost {10%|15%|20%} less gauge.'),
  c('gauge_surge', 'Gauge Surge', '*', 'party', 'rare', '', 'Hits and heals fill the Miracle Gauge {7.5%|11%|15%} faster.'),
  c('menders_instinct', 'Mender\'s Instinct', '*', 'party', 'rare', '', 'Healing abilities start each fight {50%|75%|100%} charged (fully ready at Rank III).'),
  c('boss_slayer', 'Boss Slayer', '*', 'party', 'rare', '', 'The party deals {12.5%|19%|25%} more damage to bosses.'),
  c('overtime', 'Overtime', '*', 'party', 'epic', '', 'Every cooldown recovers {17.5%|26%|35%} faster.'),  // ---- Fighter (basic classes, director Dec 12: the draft pool as written)
  c('f_pommel_strike', 'Pommel Strike', 'BasicFighter', 'basic', 'common', 'FighterSlash', 'Every 4th Sword Slash stuns the target for {0.5 s|0.75 s|1 s}.'),
  c('f_sweeping_cut', 'Sweeping Cut', 'BasicFighter', 'basic', 'common', 'FighterSlash', 'Sword Slash also hits one other enemy next to the Fighter for {25%|37.5%|50%} damage.'),
  c('f_exposing_cuts', 'Exposing Cuts', 'BasicFighter', 'basic', 'rare', 'FighterSlash', 'Each Sword Slash makes the target take {2%|3%|4%} more damage from every hero, stacking up to 5 times, for 6 s.'),
  c('f_measured_pace', 'Measured Pace', 'BasicFighter', 'basic', 'rare', 'FighterSlash', 'Sword Slash is {5%|7.5%|10%} faster for each ally standing next to the Fighter.'),
  c('f_second_breath', 'Second Breath', 'BasicFighter', 'basic', 'common', 'FighterSlash', 'While Shield Brace is up, each Sword Slash heals the Fighter for {1%|1.5%|2%} of {his} max health.'),
  c('f_long_brace', 'Long Brace', 'BasicFighter', 'active', 'common', 'ShieldBrace', 'Shield Brace lasts {1 s|1.5 s|2 s} longer.'),
  c('f_brace_together', 'Brace Together', 'BasicFighter', 'active', 'rare', 'ShieldBrace', 'While Shield Brace is up, every ally next to the Fighter also takes {10%|15%|20%} less damage.'),
  c('f_shield_slam', 'Shield Slam', 'BasicFighter', 'active', 'rare', 'ShieldBrace', 'When Shield Brace starts, the Fighter slams every enemy next to {him} for {50%|75%|100%} damage and slows them by 30% for 2 s.', ['f_spiked_shield']),
  c('f_spiked_shield', 'Spiked Shield', 'BasicFighter', 'active', 'common', 'ShieldBrace', 'While Shield Brace is up, an enemy that hits the Fighter takes {10%|15%|20%} of the Fighter\'s damage back.', ['f_shield_slam']),
  c('f_unbreakable', 'Unbreakable', 'BasicFighter', 'active', 'epic', 'ShieldBrace', 'Shield Brace also gives the Fighter a shield worth {10%|15%|20%} of max health. If the shield is still up when the brace ends, Shield Brace comes back 3 s sooner.'),
  c('f_phalanx', 'Phalanx', 'BasicFighter', 'passive', 'common', 'ShieldWall', 'Shield Wall protects for {17.5%|18.75%|20%} instead of 15%.', ['f_wide_wall']),
  c('f_shoulder_to_shoulder', 'Shoulder to Shoulder', 'BasicFighter', 'passive', 'common', 'ShieldWall', 'Allies next to the Fighter also deal {5%|7.5%|10%} more damage.'),
  c('f_hold_the_line', 'Hold the Line', 'BasicFighter', 'passive', 'rare', 'ShieldWall', 'While two or more allies stand next to the Fighter, {he} takes {5%|7.5%|10%} less damage and regains 1% of {his} health each second.'),
  c('f_wide_wall', 'Wide Wall', 'BasicFighter', 'passive', 'epic', 'ShieldWall', 'Shield Wall also reaches allies 2 hexes away, at {33%|50%|66%} of its strength.', ['f_phalanx']),
  c('f_guardians_oath', 'Guardian\'s Oath', 'BasicFighter', 'passive', 'epic', 'ShieldWall', 'An ally next to the Fighter who is below 30% health takes {22.5%|26%|30%} less damage instead of 15%.'),
  // ---- Healer (basic classes, director Dec 12: the draft pool as written)
  c('h_splash_mend', 'Splash Mend', 'BasicHealer', 'basic', 'common', 'HealerMend', 'Mend also heals the most hurt ally next to its target for {25%|37.5%|50%} as much.'),
  c('h_steady_hands', 'Steady Hands', 'BasicHealer', 'basic', 'common', 'HealerMend', 'Mend heals {10%|15%|20%} more on an ally below 40% health.'),
  c('h_stinging_mote', 'Stinging Mote', 'BasicHealer', 'basic', 'common', 'HealerMend', 'Mend\'s mote of light deals {25%|37.5%|50%} more damage and slows the enemy by 20% for 1.5 s.'),
  c('h_renewal', 'Renewal', 'BasicHealer', 'basic', 'rare', 'HealerMend', 'Mend also heals its target for {15%|22.5%|30%} more over the next 4 s.'),
  c('h_close_care', 'Close Care', 'BasicHealer', 'basic', 'rare', 'HealerMend', 'Mend and Soothing Wave heal allies next to the Healer for {10%|15%|20%} more.'),
  c('h_watchful_eye', 'Watchful Eye', 'BasicHealer', 'active', 'common', 'SoothingWave', 'Soothing Wave waits only until an ally is below {75%|78%|80%} health instead of 70%.'),
  c('h_calming_tide', 'Calming Tide', 'BasicHealer', 'active', 'rare', 'SoothingWave', 'Soothing Wave also slows every enemy next to a hero by {15%|22.5%|30%} for 3 s.'),
  c('h_second_tide', 'Second Tide', 'BasicHealer', 'active', 'rare', 'SoothingWave', 'Soothing Wave washes over the party again 2 s later for {25%|37.5%|50%} as much.', ['h_brimming_wave']),
  c('h_brimming_wave', 'Brimming Wave', 'BasicHealer', 'active', 'rare', 'SoothingWave', 'Healing from Soothing Wave beyond full health becomes a shield worth up to {5%|7.5%|10%} of max health.', ['h_second_tide']),
  c('h_tidal_surge', 'Tidal Surge', 'BasicHealer', 'active', 'epic', 'SoothingWave', 'Soothing Wave also gives every ally {10%|15%|20%} attack speed for 5 s.'),
  c('h_thick_remedy', 'Thick Remedy', 'BasicHealer', 'passive', 'common', 'LingeringRemedy', 'Lingering Remedy\'s shield is worth {6.5%|7.25%|8%} of max health instead of 5%.'),
  c('h_long_remedy', 'Long Remedy', 'BasicHealer', 'passive', 'common', 'LingeringRemedy', 'Lingering Remedy\'s shield lasts {2 s|3 s|4 s} longer.'),
  c('h_backlash', 'Backlash', 'BasicHealer', 'passive', 'rare', 'LingeringRemedy', 'When a Lingering Remedy shield breaks, the enemy that broke it takes {50%|75%|100%} of the shield\'s size as damage.'),
  c('h_remedy_touch', 'Remedy Touch', 'BasicHealer', 'passive', 'rare', 'LingeringRemedy', 'Mend also leaves a Lingering Remedy shield on its target worth {1.5%|2.25%|3%} of max health (once every 4 s per ally).'),
  c('h_saving_grace', 'Saving Grace', 'BasicHealer', 'passive', 'epic', 'LingeringRemedy', 'Once per fight, an ally who would fall is healed for {15%|22.5%|30%} of their max health instead.'),
  // ---- Caster (basic classes, director Dec 12: the draft pool as written)
  c('c_forked_spark', 'Forked Spark', 'BasicCaster', 'basic', 'common', 'SparkBolt', 'Spark Bolt also hits a second enemy next to the target for {30%|45%|60%} damage.', ['c_focused_spark']),
  c('c_focused_spark', 'Focused Spark', 'BasicCaster', 'basic', 'rare', 'SparkBolt', 'Each Spark Bolt on the same target deals {4%|6%|8%} more, stacking up to 5 times; switching target resets it.', ['c_forked_spark']),
  c('c_static', 'Static', 'BasicCaster', 'basic', 'common', 'SparkBolt', 'Spark Bolt slows its target by {5%|7.5%|10%} for 2 s, stacking up to 3 times.'),
  c('c_quick_study', 'Quick Study', 'BasicCaster', 'basic', 'common', 'SparkBolt', 'Spark Bolt casts {7.5%|11%|15%} faster.'),
  c('c_far_sight', 'Far Sight', 'BasicCaster', 'basic', 'rare', 'SparkBolt', 'Spark Bolt deals {10%|15%|20%} more damage to targets 3 or more hexes away.'),
  c('c_wide_burst', 'Wide Burst', 'BasicCaster', 'active', 'common', 'ManaBurst', 'Mana Burst also reaches enemies 2 hexes from the target, which take {50%|75%|100%} of its damage.'),
  c('c_afterburst', 'Afterburst', 'BasicCaster', 'active', 'rare', 'ManaBurst', 'Mana Burst bursts again on the same spot 1.5 s later for {35%|52.5%|70%} of its damage.', ['c_mana_rift']),
  c('c_mana_rift', 'Mana Rift', 'BasicCaster', 'active', 'rare', 'ManaBurst', 'Mana Burst leaves the hexes it hit charged for 4 s; enemies standing there take {15%|22.5%|30%} of its damage each second.', ['c_afterburst']),
  c('c_binding_burst', 'Binding Burst', 'BasicCaster', 'active', 'common', 'ManaBurst', 'Mana Burst slows by {37.5%|41%|45%} instead of 30%, for 3 s.'),
  c('c_cascade', 'Cascade', 'BasicCaster', 'active', 'epic', 'ManaBurst', 'An enemy killed by Mana Burst sets off a smaller burst on every enemy next to it for {40%|60%|80%} damage.'),
  c('c_quick_charge', 'Quick Charge', 'BasicCaster', 'passive', 'rare', 'Overcharge', 'Overcharge bursts on every 3rd Spark Bolt instead of every 4th. (One rank: it does not rank up.)', ['c_overload']),
  c('c_overload', 'Overload', 'BasicCaster', 'passive', 'common', 'Overcharge', 'Overcharge\'s burst deals {75%|82.5%|90%} damage instead of 60%.', ['c_quick_charge']),
  c('c_grounding_charge', 'Grounding Charge', 'BasicCaster', 'passive', 'common', 'Overcharge', 'Overcharge\'s burst slows the enemies it hits by 20% for {1 s|1.5 s|2 s}.'),
  c('c_feedback', 'Feedback', 'BasicCaster', 'passive', 'rare', 'Overcharge', 'Each Overcharge burst brings Mana Burst {0.5 s|0.75 s|1 s} closer.'),
  c('c_arcane_distance', 'Arcane Distance', 'BasicCaster', 'passive', 'rare', 'Overcharge', 'While no enemy is within 2 hexes of the Caster, Spark Bolt and Mana Burst deal {10%|15%|20%} more damage.'),
  c('c_spellweave', 'Spellweave', 'BasicCaster', 'passive', 'epic', 'Overcharge', 'After Mana Burst, the next {2|3|4} Spark Bolts all set off Overcharge.'),
  // ---- Archer (basic classes, director Dec 12: the draft pool as written)
  c('a_double_nock', 'Double Nock', 'BasicArcher', 'basic', 'rare', 'ArrowShot', 'Every 5th Arrow Shot looses a second arrow for {50%|75%|100%} damage.', ['a_piercing_arrow']),
  c('a_piercing_arrow', 'Piercing Arrow', 'BasicArcher', 'basic', 'common', 'ArrowShot', 'Arrow Shot passes through to the enemy behind its target for {30%|45%|60%} damage.', ['a_double_nock']),
  c('a_marked_prey', 'Marked Prey', 'BasicArcher', 'basic', 'common', 'ArrowShot', 'Arrow Shot marks its target: it takes {3%|4.5%|6%} more damage from every hero for 4 s.'),
  c('a_quick_draw', 'Quick Draw', 'BasicArcher', 'basic', 'common', 'ArrowShot', 'Arrow Shot fires {7.5%|11%|15%} faster.'),
  c('a_crippling_shot', 'Crippling Shot', 'BasicArcher', 'basic', 'rare', 'ArrowShot', 'Arrow Shot slows by 15% for 1.5 s, and deals {10%|15%|20%} more to slowed enemies.'),
  c('a_deep_pin', 'Deep Pin', 'BasicArcher', 'active', 'common', 'PinningShot', 'Pinning Shot\'s slow lasts {1 s|1.5 s|2 s} longer.'),
  c('a_nailed_down', 'Nailed Down', 'BasicArcher', 'active', 'rare', 'PinningShot', 'Pinning Shot holds its target in place for {0.5 s|0.75 s|1 s} before the slow starts.'),
  c('a_volley', 'Volley', 'BasicArcher', 'active', 'rare', 'PinningShot', 'Pinning Shot also fires at the next weakest enemy in reach for {40%|60%|80%} damage.', ['a_finishing_shot']),
  c('a_finishing_shot', 'Finishing Shot', 'BasicArcher', 'active', 'rare', 'PinningShot', 'Pinning Shot deals {25%|37.5%|50%} more to an enemy below 40% health, and comes back 3 s sooner if it kills.', ['a_volley']),
  c('a_eagle_eye', 'Eagle Eye', 'BasicArcher', 'active', 'common', 'PinningShot', 'Pinning Shot reaches 1 hex farther and deals {10%|15%|20%} more to enemies 3 or more hexes away.'),
  c('a_steadier_aim', 'Steadier Aim', 'BasicArcher', 'passive', 'common', 'SteadyAim', 'Steady Aim\'s bonus is {25%|27.5%|30%} instead of 20%.'),
  c('a_composure', 'Composure', 'BasicArcher', 'passive', 'rare', 'SteadyAim', 'While Steady Aim is on, the Archer also has {5%|7.5%|10%} more crit chance.'),
  c('a_light_feet', 'Light Feet', 'BasicArcher', 'passive', 'rare', 'SteadyAim', 'When an enemy moves next to the Archer, {he} steps 1 hex away from it (once every {8 s|7 s|6 s}).'),
  c('a_unshaken', 'Unshaken', 'BasicArcher', 'passive', 'common', 'SteadyAim', 'Steady Aim stays on for {1 s|1.5 s|2 s} after an enemy reaches the Archer.'),
  c('a_deadeye', 'Deadeye', 'BasicArcher', 'passive', 'epic', 'SteadyAim', 'While Steady Aim is on, every 4th Arrow Shot is a critical hit with {25%|37.5%|50%} extra crit damage.'),
  // ---- Rogue (basic classes, director Dec 12: the draft pool as written)
  c('r_envenomed', 'Envenomed', 'BasicRogue', 'basic', 'common', 'TwinDaggers', 'Hits poison the target for {5%|7.5%|10%} of the hit each second for 4 s, stacking up to 3 times.'),
  c('r_flurry', 'Flurry', 'BasicRogue', 'basic', 'common', 'TwinDaggers', 'Every 5th hit strikes twice; the second strike deals {50%|75%|100%}.'),
  c('r_flanking_cuts', 'Flanking Cuts', 'BasicRogue', 'basic', 'rare', 'TwinDaggers', 'Twin Daggers deal {10%|15%|20%} more while another hero stands next to the same target.'),
  c('r_opening_cuts', 'Opening Cuts', 'BasicRogue', 'basic', 'common', 'TwinDaggers', 'The first {3|4|5} hits on a new target deal 25% more.'),
  c('r_blood_thief', 'Blood Thief', 'BasicRogue', 'basic', 'rare', 'TwinDaggers', 'Twin Daggers heal the Rogue for {3%|4.5%|6%} of the damage they deal.'),
  c('r_long_shadow', 'Long Shadow', 'BasicRogue', 'active', 'common', 'Backstab', 'Shadowstep reaches enemies up to 4 hexes away and deals {10%|15%|20%} more damage.'),
  c('r_vanish', 'Vanish', 'BasicRogue', 'active', 'rare', 'Backstab', 'After Shadowstep the Rogue cannot be targeted for {0.5 s|0.75 s|1 s}.'),
  c('r_hamstring', 'Hamstring', 'BasicRogue', 'active', 'common', 'Backstab', 'Shadowstep slows its target by {20%|30%|40%} for 3 s.'),
  c('r_twin_shadows', 'Twin Shadows', 'BasicRogue', 'active', 'rare', 'Backstab', 'Shadowstep also strikes one enemy next to the target for {40%|60%|80%} damage.', ['r_coup']),
  c('r_coup', 'Coup', 'BasicRogue', 'active', 'rare', 'Backstab', 'Shadowstep deals {25%|37.5%|50%} more to an enemy below 40% health.', ['r_twin_shadows']),
  c('r_adrenaline', 'Adrenaline', 'BasicRogue', 'passive', 'common', 'Momentum', 'A kill also gives the Rogue {10%|15%|20%} attack speed for 4 s.'),
  c('r_near_miss', 'Near Miss', 'BasicRogue', 'passive', 'rare', 'Momentum', 'When an enemy the Rogue hit in the last 3 s dies to someone else, Shadowstep comes {2 s|3 s|4 s} closer.'),
  c('r_slip_away', 'Slip Away', 'BasicRogue', 'passive', 'rare', 'Momentum', 'After a kill the Rogue takes {15%|22.5%|30%} less damage for 3 s.'),
  c('r_killing_spree', 'Killing Spree', 'BasicRogue', 'passive', 'epic', 'Momentum', 'Each Shadowstep that kills makes the next one deal {10%|15%|20%} more, stacking up to 3 times per fight.', ['r_shadow_dance']),
  c('r_shadow_dance', 'Shadow Dance', 'BasicRogue', 'passive', 'epic', 'Momentum', 'After Momentum makes Shadowstep ready, the next Shadowstep also leaps on to a second enemy and strikes it for {50%|75%|100%}.', ['r_killing_spree']),
  // ---- Synergy (basic classes, director Dec 12: the draft pool as written)
  c('s_anvil', 'Hammer and Anvil', 'BasicCaster', 'synergy', 'rare', 'ManaBurst', 'Mana Burst deals {10%|15%|20%} more to enemies next to the Fighter.', [], ['BasicFighter']),
  c('s_grounded_shield', 'Grounded Shield', 'BasicCaster', 'synergy', 'rare', 'Overcharge', 'An Overcharge burst that hits an enemy next to the Fighter gives the Fighter a shield worth {2%|3%|4%} of max health.', [], ['BasicFighter']),
  c('s_covering_fire', 'Covering Fire', 'BasicArcher', 'synergy', 'rare', 'ArrowShot', 'Arrow Shot deals {10%|15%|20%} more to enemies attacking the Fighter.', [], ['BasicFighter']),
  c('s_fortified_flank', 'Fortified Flank', 'BasicRogue', 'synergy', 'rare', 'TwinDaggers', 'Twin Daggers deal {10%|15%|20%} more to enemies next to the Fighter.', [], ['BasicFighter']),
  c('s_blessed_brace', 'Blessed Brace', 'BasicFighter', 'synergy', 'common', 'ShieldBrace', 'While Shield Brace is up, heals on the Fighter are {15%|22.5%|30%} stronger.', [], ['BasicHealer']),
  c('s_mana_tide', 'Mana Tide', 'BasicHealer', 'synergy', 'common', 'SoothingWave', 'Soothing Wave brings the Caster\'s Mana Burst {1 s|1.5 s|2 s} closer.', [], ['BasicCaster']),
  c('s_spotter', 'Spotter', 'BasicArcher', 'synergy', 'common', 'ArrowShot', 'Arrow Shot deals {10%|15%|20%} more to an enemy hit by the Healer\'s mote in the last 3 s.', [], ['BasicHealer']),
  c('s_field_medic', 'Field Medic', 'BasicHealer', 'synergy', 'rare', 'LingeringRemedy', 'While the Rogue has a Lingering Remedy shield, {p.he} attacks {10%|15%|20%} faster.', [], ['BasicRogue']),
  c('s_slowed_prey', 'Slowed Prey', 'BasicArcher', 'synergy', 'common', 'ArrowShot', 'Arrow Shot deals {10%|15%|20%} more to enemies slowed by Mana Burst.', [], ['BasicCaster']),
  c('s_cutthroat', 'Cutthroat', 'BasicRogue', 'synergy', 'rare', 'TwinDaggers', 'Enemies slowed by Mana Burst take {10%|15%|20%} more damage from Twin Daggers.', [], ['BasicCaster']),
  c('s_shadow_pin', 'Shadow Pin', 'BasicRogue', 'synergy', 'rare', 'Backstab', 'Shadowstep picks an enemy pinned by Pinning Shot first, and deals {15%|22.5%|30%} more to it.', [], ['BasicArcher']),
  // ---- Party (basic classes, director Dec 12: the draft pool as written)
  c('tight_formation', 'Tight Formation', '*', 'party', 'common', '', 'Each hero deals {2%|3%|4%} more damage for every other hero next to them (up to 2).', ['skirmish_line']),
  c('skirmish_line', 'Skirmish Line', '*', 'party', 'common', '', 'A hero with no other hero next to them attacks {3%|4.5%|6%} faster.', ['tight_formation']),
  c('elite_hunters', 'Elite Hunters', '*', 'party', 'rare', '', 'The party deals {10%|15%|20%} more damage to elites.'),
  c('first_strike', 'First Strike', '*', 'party', 'common', '', 'For the first 3 s of each fight, heroes deal {10%|15%|20%} more damage.'),
  c('rally', 'Rally', '*', 'party', 'rare', '', 'The first time a hero falls in a fight, the others attack {10%|15%|20%} faster for the rest of it.'),
  c('warding_start', 'Warding Start', '*', 'party', 'rare', '', 'Every hero starts each fight with a shield worth {4%|6%|8%} of max health.'),
  // ---- Stormcaller (advanced class, Dec 16)
  c('st_long_arc', 'Long Arc', 'Stormcaller', 'active', 'common', 'ArcLightning', 'Arc Lightning jumps {1|1|2} more times and each jump reaches 1 hex farther.'),
  c('st_clean_current', 'Clean Current', 'Stormcaller', 'active', 'rare', 'ArcLightning', 'Each jump deals {85%|92%|100%} of the hit before it instead of 75%.'),
  c('st_thunderclap', 'Thunderclap', 'Stormcaller', 'active', 'rare', 'ArcLightning', 'The last enemy Arc Lightning hits is held in place for {1 s|1.5 s|2 s}.'),
  c('st_deep_shock', 'Deep Shock', 'Stormcaller', 'passive', 'common', 'Shock', 'Shocked enemies take {15%|17.5%|20%} more damage instead of 10%.'),
  c('st_live_wire', 'Live Wire', 'Stormcaller', 'passive', 'rare', 'Shock', 'When a Shocked enemy dies, the nearest enemy within 2 hexes is Shocked and takes {50%|75%|100%} damage.'),
  c('st_storm_front', 'Storm Front', 'Stormcaller', 'passive', 'epic', 'Shock', 'While 2 or more enemies are Shocked, Arc Lightning comes back {40%|60%|80%} faster.'),
  // ---- Sharpshooter
  c('sh_steady_breath', 'Steady Breath', 'Sharpshooter', 'active', 'common', 'AimedShot', 'Aimed Shot takes {0.2 s|0.3 s|0.4 s} less time to aim.'),
  c('sh_heartseeker', 'Heartseeker', 'Sharpshooter', 'active', 'rare', 'AimedShot', 'Aimed Shot is always a critical hit with {5%|12.5%|20%} extra crit damage.'),
  c('sh_second_arrow', 'Second Arrow', 'Sharpshooter', 'active', 'rare', 'AimedShot', 'If Aimed Shot kills, it comes back {5 s|6.5 s|8 s} sooner.'),
  c('sh_silencing_shot', 'Silencing Shot', 'Sharpshooter', 'active', 'epic', 'AimedShot', 'Aimed Shot stops the target\'s cast and its abilities for {2 s|3 s|4 s} (half as long on a boss).'),
  c('sh_farther_still', 'Farther Still', 'Sharpshooter', 'passive', 'common', 'LongSight', 'Long Sight gives {11%|13%|15%} per hex instead of 8%.'),
  c('sh_high_ground', 'High Ground', 'Sharpshooter', 'passive', 'rare', 'LongSight', 'The first Arrow Shot at each new target deals {30%|45%|60%} more.'),
  // ---- Trapper (provisional class)
  c('tr_iron_jaws', 'Iron Jaws', 'Trapper', 'active', 'common', 'SnareTrap', 'Snare Trap holds for {0.5 s|0.75 s|1 s} longer.'),
  c('tr_barbed', 'Barbed', 'Trapper', 'active', 'common', 'SnareTrap', 'A trapped enemy bleeds for {15%|22.5%|30%} damage each second for 4 s.'),
  c('tr_trap_line', 'Trap Line', 'Trapper', 'active', 'rare', 'SnareTrap', 'Up to {3|3|4} traps lie at once and Snare Trap comes back {1.5 s|2.25 s|3 s} sooner.'),
  c('tr_bait', 'Bait', 'Trapper', 'active', 'rare', 'SnareTrap', 'Enemies within 2 hexes of a trap walk toward it for {1 s|1.5 s|2 s} after it is set.'),
  c('tr_no_way_out', 'No Way Out', 'Trapper', 'passive', 'rare', 'Cornered', 'Cornered gives {40%|50%|60%} instead of 25%.'),
  c('tr_spring_loaded', 'Spring-Loaded', 'Trapper', 'passive', 'epic', 'Cornered', 'When a trap is sprung, the Trapper\'s next {2|3|4} Arrow Shots are critical hits.'),
  // ---- Duelist
  c('du_called_out', 'Called Out', 'Duelist', 'active', 'common', 'Challenge', 'Challenge\'s effects last {1 s|1.5 s|2 s} longer.'),
  c('du_disarm', 'Disarm', 'Duelist', 'active', 'rare', 'Challenge', 'The challenged enemy deals {35%|42.5%|50%} less damage instead of 25%.'),
  c('du_to_the_last', 'To the Last', 'Duelist', 'active', 'rare', 'Challenge', 'Challenge deals {25%|37.5%|50%} more to an enemy above 60% health.'),
  c('du_quick_wrist', 'Quick Wrist', 'Duelist', 'passive', 'common', 'Parry', 'Parry is ready every {3.5 s|3 s|2.5 s} instead of every 4 s.'),
  c('du_counter', 'Counter', 'Duelist', 'passive', 'rare', 'Parry', 'When Parry cuts a hit, the attacker takes {40%|60%|80%} damage at once.'),
  c('du_unbroken', 'Unbroken', 'Duelist', 'passive', 'epic', 'Parry', 'While Challenge\'s effects last, each Parry heals the Duelist for {4%|6%|8%} of max health.'),
];

const byId = new Map<string, CardDef>(kCardPool.map((d) => [d.id, d]));
export const cardDef = (id: string): CardDef | undefined => byId.get(id);

export const cardKindLabel = (k: CardKind): string => (k === 'active' ? 'Ability' : k === 'passive' ? 'Passive' : k === 'basic' ? 'Attack' : k === 'synergy' ? 'Synergy' : 'Party');
/** Essence ranks (director Nov 29): every essence is tuned at full power (Rank III) and split into three ranks that are earned during the run. */
export const kMaxRank = 3;
export const cardRankFactor = (rank: number): number => [0.5, 0.75, 1][Math.min(kMaxRank, Math.max(1, Math.round(rank))) - 1];
/** Essences that are pure behaviours with no number worth splitting: one rank, never offered in a rank-up window. */
const kUnranked = new Set(['gravity_well', 'eternal_guardian', 'legion', 'c_quick_charge', 'shadowstep']);
/** Essences kept only so old saves still read: never offered (director: the Miracle Gauge is gone, so these do nothing). */
const kRetired = new Set(['fortunes_edge', 'gauge_surge']);
export const cardRetired = (id: string): boolean => kRetired.has(id);
/** True when `owner` (a hero id, a basic class id, or '*') is in the party: a basic class owner is in it when any of its characters is. */
export function ownerInParty(owner: string, party: readonly string[]): boolean {
  return owner === '*' || party.includes(owner) || party.some((p) => characterClass(p) === owner);
}
export const cardRanked = (id: string): boolean => !kUnranked.has(id);
/** "owner|skill" of every basic class active that has Essences: the skills promotion can take away from a hero. */
const kActiveSkills: ReadonlySet<string> = new Set(kCardPool.filter((d) => d.kind === 'active').map((d) => `${d.owner}|${d.skill}`));
/** The same for basic attacks: an advanced class that brings its own attack (the Summoner) takes the basic one away. */
const kBasicSkills: ReadonlySet<string> = new Set(kCardPool.filter((d) => d.kind === 'basic').map((d) => `${d.owner}|${d.skill}`));
/** Essences filed under another skill that also need the owner's basic attack (their text names it): Essence id -> that attack. */
const kOwnerAttack: Readonly<Record<string, string>> = { h_remedy_touch: 'HealerMend' };
/** Essences filed under the basic attack or the passive that only work with the owner's basic class active (their text names it): Essence id -> that
 *  active. A hero promoted away from that active is not offered them. */
const kOwnerActive: Readonly<Record<string, string>> = {
  f_second_breath: 'ShieldBrace', c_feedback: 'ManaBurst', c_spellweave: 'ManaBurst', r_near_miss: 'Backstab', r_killing_spree: 'Backstab', r_shadow_dance: 'Backstab',
};
/** Synergy Essences that also need the partner class's active or basic attack to work (their text names it): Essence id -> that active. */
const kPartnerActive: Readonly<Record<string, string>> = { s_mana_tide: 'ManaBurst', s_slowed_prey: 'ManaBurst', s_cutthroat: 'ManaBurst', s_shadow_pin: 'PinningShot', s_spotter: 'HealerMend' };
export const cardRankLabel = (rank: number): string => ['I', 'II', 'III'][Math.min(kMaxRank, Math.max(1, rank)) - 1];

/** The description with its rank numbers filled in. Numbers that change with rank are written {Rank I|Rank II|Rank III} in the data: with no rank given they read "a / b / c",
 *  with a rank they show that rank's value, and with `to` as well they show "from -> to" (a rank-up on offer). */
/** Whose pronouns an Essence's text uses: `self` is the hero holding it, `partner` the hero its synergy needs (character ids). */
export interface CardWho { self?: string; partner?: string }
/** Fills the pronoun tokens: {he} {him} {his} {hers} {himself} for the holder, {p.he} and so on for the synergy partner; a capital first letter ({He}) stays capital. */
export function fillPronouns(text: string, who?: CardWho): string {
  return text.replace(/\{(p\.)?(he|him|his|hers|himself|He|Him|His|Hers|Himself)\}/g, (_m, p: string | undefined, f: string) => {
    const word = pronounOf(p ? who?.partner : who?.self, f.toLowerCase() as PronounForm);
    return f[0] === f[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
  });
}
export function cardText(id: string, rank?: number, to?: number, who?: CardWho): string {
  const d = byId.get(id);
  if (!d) return '';
  return fillPronouns(d.text, who).replace(/\{([^{}|]+)\|([^{}|]+)\|([^{}|]+)\}/g, (_m, a: string, b: string, c: string) => {
    const v = [a, b, c];
    if (rank === undefined) return `${a} / ${b} / ${c}`;
    const at = (r: number): string => v[Math.min(kMaxRank, Math.max(1, Math.round(r))) - 1];
    return to !== undefined && to !== rank ? `${at(rank)} \u2192 ${at(to)}` : at(rank);
  });
}

export const cardRarityLabel = (r: CardRarity): string => (r === 'epic' ? 'Epic' : r === 'rare' ? 'Rare' : 'Common');

/** Offer weights (DRAFT, rarity weights 70 / 25 / 5). */
const kRarityWeight: Record<CardRarity, number> = { common: 70, rare: 25, epic: 5 };

/** Cards taken in one run, by owner hero ('*' for party cards), plus the picks waiting and the offer on screen. */
export class CardDeck {
  private taken = new Map<string, string[]>();
  /** Rank (1..3) of each essence taken; an essence without an entry is full power. */
  private ranks = new Map<string, number>();
  /** What the offer on screen is: a new essence, or a rank-up among the ones already owned. */
  offerKind: 'new' | 'rank' = 'new';
  /** Picks earned and not yet made (each opens one offer of 3). */
  pending = 0;
  /** The offer being shown (ids), empty when none. */
  offer: string[] = [];
  /** Essences the Sanctum has not unlocked yet: never offered as new picks (set by the run manager; survives reset). */
  locked = new Set<string>();
  /** Promoted heroes (promotion.ts): hero id -> the active it has now. An Essence for a basic class's active is offered only while a party hero
   *  of that class still has that active (set by the run manager; survives reset). */
  heroActives = new Map<string, string>();
  /** Hero id -> the basic attack that hero has now, for heroes whose advanced class brought its own (the Summoner). */
  heroAttacks = new Map<string, string>();
  /** Promoted heroes: hero id -> its advanced class. The class's Essences are offered to, and used by, the heroes promoted to it. */
  heroClasses = new Map<string, string>();

  reset(): void { this.taken.clear(); this.ranks.clear(); this.pending = 0; this.offer = []; this.offerKind = 'new'; }
  rankOf(id: string): number { return this.ranks.get(id) ?? kMaxRank; }
  /** The ranks of an owner's essences, for the combat sim. */
  ranksOf(owner: string): Map<string, number> { return new Map(this.ownedBy(owner).map((id) => [id, this.rankOf(id)] as [string, number])); }
  /** Owned essences that can still rank up for this party (the owner is in the party, or it is a party essence). */
  rankCandidates(party: readonly string[]): string[] {
    const out: string[] = [];
    for (const [owner, ids] of this.taken) if (this.ownerPresent(owner, party)) for (const id of ids) if (cardRanked(id) && !cardRetired(id) && this.rankOf(id) < kMaxRank) out.push(id);
    return out;
  }
  /** Rolls a rank-up offer of up to `n` distinct owned essences (equal weights). */
  rollRank(rng: Rng, party: readonly string[], n = 3): string[] {
    const pool = this.rankCandidates(party);
    const out: string[] = [];
    while (out.length < n && pool.length > 0) { const k = Math.min(pool.length - 1, Math.floor(rng.nextDouble() * pool.length)); out.push(pool[k]); pool.splice(k, 1); }
    return out;
  }
  has(owner: string, id: string): boolean { return (this.taken.get(owner) ?? []).includes(id); }
  ownedBy(owner: string): readonly string[] { return this.taken.get(owner) ?? []; }
  /** Everything a hero uses: its own Essences plus its basic class's (a class Essence is shared by every character of that class). */
  ownedFor(hero: string): readonly string[] {
    const cls = characterClass(hero);
    if (cls === '' || cls === hero) return this.ownedBy(hero);
    const adv = this.heroClasses.get(hero);
    return [...this.ownedBy(hero), ...this.ownedBy(cls), ...(adv ? this.ownedBy(adv) : [])];
  }
  /** The party heroes promoted to the advanced class `cls`. */
  promotedTo(cls: string, party: readonly string[]): string[] { return party.filter((p) => this.heroClasses.get(p) === cls); }
  /** ownerInParty, plus an advanced class a party hero was promoted to. */
  ownerPresent(owner: string, party: readonly string[]): boolean { return ownerInParty(owner, party) || this.promotedTo(owner, party).length > 0; }
  /** An advanced class's Essence for the roster heroes promoted to it: the class's active and passive Essences, and its basic attack
   *  Essences only for a hero who took that attack (the Summoner). The older classes' synergy Essences name the older heroes and stay out. */
  private advancedOffer(d: CardDef, party: readonly string[]): boolean {
    const holders = this.promotedTo(d.owner, party);
    if (holders.length === 0) return false;
    if (d.kind === 'basic') return holders.some((p) => this.heroAttacks.get(p) === d.skill);
    return d.kind === 'active' || d.kind === 'passive';
  }
  ranksFor(hero: string): Map<string, number> { return new Map(this.ownedFor(hero).map((id) => [id, this.rankOf(id)] as [string, number])); }
  all(): string[] { const out: string[] = []; for (const v of this.taken.values()) out.push(...v); return out; }
  count(): number { return this.all().length; }
  hasId(id: string): boolean { const d = cardDef(id); return !!d && this.has(d.owner, id); }

  /** True when a party hero of basic class `cls` still has the active `skill` (a hero named `cls` itself, an older hero, always does). */
  private classHasActive(cls: string, skill: string, party: readonly string[]): boolean {
    return party.includes(cls) || party.some((p) => characterClass(p) === cls && (this.heroActives.get(p) ?? skill) === skill);
  }
  /** The same for the basic attack `skill`. */
  private classHasAttack(cls: string, skill: string, party: readonly string[]): boolean {
    return party.includes(cls) || party.some((p) => characterClass(p) === cls && (this.heroAttacks.get(p) ?? skill) === skill);
  }
  private classHasSkill(cls: string, skill: string, party: readonly string[]): boolean {
    return kBasicSkills.has(`${cls}|${skill}`) ? this.classHasAttack(cls, skill, party) : this.classHasActive(cls, skill, party);
  }

  /** Whether a card may be offered now for this party. */
  eligible(d: CardDef, party: readonly string[]): boolean {
    if (cardRetired(d.id)) return false;
    if (kAdvancedOwners.has(d.owner) && !party.includes(d.owner)) {   // a roster party: the Essence belongs to the heroes promoted to that class
      if (!this.advancedOffer(d, party)) return false;
      return this.freeToTake(d);
    }
    if (!ownerInParty(d.owner, party)) return false;
    if (d.needs.some((n) => !ownerInParty(n, party))) return false;
    if (kActiveSkills.has(`${d.owner}|${d.skill}`) && !this.classHasActive(d.owner, d.skill, party)) return false;   // its active was replaced by promotion
    if (kBasicSkills.has(`${d.owner}|${d.skill}`) && !this.classHasAttack(d.owner, d.skill, party)) return false;   // its basic attack was replaced (the Summoner)
    const ownerAttack = kOwnerAttack[d.id];
    if (ownerAttack !== undefined && !this.classHasAttack(d.owner, ownerAttack, party)) return false;
    const ownerActive = kOwnerActive[d.id];
    if (ownerActive !== undefined && !this.classHasActive(d.owner, ownerActive, party)) return false;
    const partnerActive = kPartnerActive[d.id];
    if (partnerActive !== undefined && !d.needs.some((n) => this.classHasSkill(n, partnerActive, party))) return false;
    return this.freeToTake(d);
  }
  /** Not owned, not locked, no rival owned, and one Epic per hero. */
  private freeToTake(d: CardDef): boolean {
    if (this.has(d.owner, d.id) || this.locked.has(d.id)) return false;
    const mine = this.ownedBy(d.owner);
    if (d.vs.some((v) => mine.includes(v))) return false;
    if (d.rarity === 'epic' && mine.some((id) => cardDef(id)?.rarity === 'epic')) return false;   // one Epic per hero
    return true;
  }

  /** Rolls an offer of up to `n` distinct cards (rarity-weighted). `rareBonus` shifts weight from Common to Rare and Epic (a chest or boss). */
  roll(rng: Rng, party: readonly string[], n = 3, rareBonus = 0): string[] {
    const pool = kCardPool.filter((d) => this.eligible(d, party));
    const out: string[] = [];
    while (out.length < n && pool.length > 0) {
      let total = 0;
      const w = pool.map((d) => { const x = kRarityWeight[d.rarity] * (d.rarity === 'common' ? 1 - rareBonus : 1 + rareBonus * 2); total += x; return x; });
      let r = rng.nextDouble() * total;
      let k = 0;
      for (; k < pool.length - 1; ++k) { r -= w[k]; if (r < 0) break; }
      out.push(pool[k].id);
      pool.splice(k, 1);
    }
    return out;
  }

  /** Takes the card at `index` of the offer. Returns its id, or '' for a bad index or no offer. */
  take(index: number): string {
    const id = this.offer[index];
    const d = id === undefined ? undefined : cardDef(id);
    if (!d) return '';
    if (this.offerKind === 'rank') {
      this.ranks.set(d.id, Math.min(kMaxRank, this.rankOf(d.id) + 1));
    } else {
      const list = this.taken.get(d.owner) ?? [];
      list.push(d.id);
      this.taken.set(d.owner, list);
      this.ranks.set(d.id, cardRanked(d.id) ? 1 : kMaxRank);   // a new essence starts at Rank I
    }
    this.offer = [];
    this.offerKind = 'new';
    if (this.pending > 0) --this.pending;
    return d.id;
  }

  exportState(): { taken: [string, string[]][]; pending: number; offer: string[]; ranks: [string, number][]; offerKind: 'new' | 'rank' } {
    return { taken: [...this.taken.entries()].map(([k, v]) => [k, [...v]] as [string, string[]]), pending: this.pending, offer: [...this.offer], ranks: [...this.ranks.entries()], offerKind: this.offerKind };
  }
  importState(s: { taken: readonly (readonly [string, readonly string[]])[]; pending: number; offer: readonly string[]; ranks?: readonly (readonly [string, number])[]; offerKind?: 'new' | 'rank' } | undefined): void {
    this.taken = new Map((s?.taken ?? []).map(([k, v]) => [k, [...v]] as [string, string[]]));
    this.ranks = new Map((s?.ranks ?? []).filter(([id, r]) => cardDef(id) !== undefined && Number.isInteger(r) && r >= 1 && r <= kMaxRank).map(([id, r]) => [id, r] as [string, number]));
    this.offerKind = s?.offerKind === 'rank' ? 'rank' : 'new';
    this.pending = s?.pending ?? 0;
    this.offer = [...(s?.offer ?? [])];
  }
}
