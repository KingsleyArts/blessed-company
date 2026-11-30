// Roguelite pivot (branch roguelite-cards, director Nov 28): in-run upgrades are CARDS picked 1 of 3 instead of Essence stat ranks.
// A card changes how a hero's attack, ability or passive works; it never adds a flat stat rank. Pure rules code: no Phaser imports.
// DRAFT numbers: every value a card uses lives in the CARD_NUM table below so the numbers are in one place (CardData.csv is the intended
// home once the set is final; kept in code while the set is still moving).
import { Rng } from './rng';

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
  steelStormEvery: 2, steelStormRadius: 1.5, bulwarkAbove: 0.7, bulwarkReduction: 0.10, bulwarkThreat: 1.2,
  lastStandSeconds: 5, shieldBashEvery: 4, shieldBashSeconds: 1, sunderStep: 0.05, sunderMax: 5, sunderSeconds: 6,
  echoDelay: 2, echoFraction: 0.5, wardShield: 0.08, wardSeconds: 10, litanySeconds: 3, martyrFraction: 2,
  graceFraction: 1.5, graceCap: 0.25, lastRitesHp: 0.3, chainFraction: 0.5, gentleReduction: 0.10, gentleSeconds: 3,
  lingerSeconds: 4, lingerFraction: 0.4, twinDelay: 1.5, wideRadius: 1.3, wideCooldown: 1, overStacks: 8,
  surgeShots: 3, surgeSpeed: 0.4, glassDamage: 0.4, glassThreat: 2.5, pierceFraction: 0.6, pierceReach: 260, chainBounceEvery: 4, chainBounceTargets: 3, chainBounceFraction: 0.5,
  coupThreshold: 0.3, coupMult: 2, shadowThreatCut: 0.10, danceHits: 3, danceScale: 1.2, backstabBonus: 0.6, ghostSeconds: 2,
  quickChance: 0.15, poisonFraction: 0.15, poisonSeconds: 4, poisonMax: 3,
  chainRushLeft: 2, rampageHits: 3, rampageScale: 0.8, draggedSeconds: 1.5, priceBelow: 0.75, priceDrain: 0.01, undyingBelow: 0.25, thickReduction: 0.2,
  cleaveFraction: 0.5, gripStep: 0.04, gripMax: 5,
  twinPower: 0.6, burstFraction: 1.5, burstRadius: 300, bondShare: 0.3, wispFraction: 0.25, siphonFraction: 0.05,
  pullBloomBonus: 0.25, slowFraction: 0.3, slowSeconds: 3, wallShield: 0.3, steelSpeed: 0.2, steelSeconds: 5, mendingFraction: 0.03, mendingSeconds: 3,
  packBonus: 0.4, packSeconds: 5, furyExtend: 5, linkShare: 0.25,
  windHeal: 0.08, veteranCharge: 0.25, edgeDiscount: 0.2, surgeGauge: 0.15, slayerBonus: 0.25, overtimeCdr: 0.35,
} as const;

export const kCardPool: readonly CardDef[] = [
  // ---- Warrior
  c('rallying_cry', 'Rallying Cry', 'Warrior', 'active', 'common', 'Taunt', 'While Taunt lasts, every ally takes {5%|7.5%|10%} less damage.', ['iron_reprisal']),
  c('iron_reprisal', 'Iron Reprisal', 'Warrior', 'active', 'rare', 'Taunt', 'Damage the Warrior takes during Taunt is stored. When Taunt ends, a shockwave hits every enemy close by for {50%|75%|100%} of the stored damage.', ['rallying_cry']),
  c('steel_storm', 'Steel Storm', 'Warrior', 'passive', 'rare', 'Cleave', 'Steel Arc (the Warrior\'s sweep that hits every enemy close by) covers a circle {25%|37.5%|50%} wider. At Rank III it also triggers every 2nd swing instead of every 3rd.'),
  c('bulwark_stance', 'Bulwark Stance', 'Warrior', 'passive', 'common', 'Cleave', 'While above 70% health the Warrior takes {5%|7.5%|10%} less damage and draws {10%|15%|20%} more enemy attention.'),
  c('bloodied_banner', 'Bloodied Banner', 'Warrior', 'passive', 'epic', 'Cleave', 'Once per fight, when the Warrior would fall he stays up at 1 health for {2.5 s|3.75 s|5 s}. From Rank II, Taunt is also ready again.'),
  c('shield_bash', 'Shield Bash', 'Warrior', 'basic', 'common', 'MeleeStrike', 'Every 4th strike stuns the target for {0.5 s|0.75 s|1 s}.'),
  c('sundering_blows', 'Sundering Blows', 'Warrior', 'basic', 'rare', 'MeleeStrike', 'Each strike makes the target take {2.5%|3.75%|5%} more damage from everyone, stacking up to 5 times, for 6 s.'),
  // ---- Priestess
  c('echoing_chorus', 'Echoing Chorus', 'Priest', 'active', 'common', 'GroupHeal', 'Healing Chorus sounds again 2 s later, healing for {25%|37.5%|50%} as much.', ['radiant_ward']),
  c('radiant_ward', 'Radiant Ward', 'Priest', 'active', 'rare', 'GroupHeal', 'Healing Chorus also gives every ally a Mercy shield worth {4%|6%|8%} of their max health, even at full health.', ['echoing_chorus']),
  c('litany', 'Litany', 'Priest', 'active', 'rare', 'GroupHeal', 'Healing Chorus comes back {1.5 s|2.25 s|3 s} sooner for every ally that was below half health when it was cast.'),
  c('overflowing_grace', 'Overflowing Grace', 'Priest', 'passive', 'rare', 'Mercy', 'Mercy turns {75%|112%|150%} of overheal into shield, and the shield can reach {12.5%|19%|25%} of max health.', ['martyrs_mercy']),
  c('martyrs_mercy', 'Martyr\'s Mercy', 'Priest', 'passive', 'rare', 'Mercy', 'A Mercy shield that runs out explodes, hurting the closest enemy for {100%|150%|200%} of what was left in it.', ['overflowing_grace']),
  c('last_rites', 'Last Rites', 'Priest', 'passive', 'epic', 'Mercy', 'Once per floor, the first hero to fall is revived at {15%|22.5%|30%} health.'),
  c('searing_chain', 'Searing Chain', 'Priest', 'basic', 'common', 'HealOrSmite', 'Searing Light jumps to a second enemy for {25%|37.5%|50%} damage.'),
  c('gentle_hands', 'Gentle Hands', 'Priest', 'basic', 'common', 'HealOrSmite', 'Each heal also gives its target {5%|7.5%|10%} less damage taken for 3 s.'),
  // ---- Mage
  c('lingering_bloom', 'Lingering Bloom', 'Mage', 'active', 'rare', 'ArcaneBloom', 'Arcane Bloom leaves a field for 4 s that hurts enemies each second for {20%|30%|40%} of Bloom\'s damage.', ['twin_bloom']),
  c('twin_bloom', 'Twin Bloom', 'Mage', 'active', 'rare', 'ArcaneBloom', 'Arcane Bloom strikes the same spot again 1.5 s later for {50%|75%|100%} of its damage.', ['lingering_bloom']),
  c('wide_bloom', 'Wide Bloom', 'Mage', 'active', 'common', 'ArcaneBloom', 'Arcane Bloom covers an area {15%|22.5%|30%} wider, but its cooldown is {0.5 s|0.75 s|1 s} longer.'),
  c('overcharged_momentum', 'Overcharged Momentum', 'Mage', 'passive', 'rare', 'ArcaneMomentum', 'Arcane Momentum can build up to {6|7|8} stacks (normally 5) and no longer resets when the target changes, only when Arcane Bloom is cast.'),
  c('mana_surge', 'Mana Surge', 'Mage', 'passive', 'common', 'ArcaneMomentum', 'After Arcane Bloom, her next 3 shots come {20%|30%|40%} faster.'),
  c('glass_cannon', 'Glass Cannon', 'Mage', 'passive', 'epic', 'ArcaneMomentum', 'The Mage deals {20%|30%|40%} more damage but draws {1.75|2.1|2.5} times the enemy attention.'),
  c('piercing_bolt', 'Piercing Bolt', 'Mage', 'basic', 'common', 'RangedBolt', 'Arcane Shot also hits a second enemy behind the target for {30%|45%|60%} damage.', ['chain_lightning']),
  c('chain_lightning', 'Chain Lightning', 'Mage', 'basic', 'rare', 'RangedBolt', 'Every 4th Arcane Shot bounces to {1|2|3} more enemies for {25%|37.5%|50%} damage.', ['piercing_bolt']),
  // ---- Assassin
  c('coup_de_grace', 'Coup de Grace', 'Assassin', 'active', 'rare', 'Execute', 'Execute deals {1.5|1.75|2} times damage to an enemy under 30% health, and comes back at once if it kills.', ['blade_dance']),
  c('shadowstep', 'Shadowstep', 'Assassin', 'active', 'common', 'Execute', 'Execute teleports the Assassin behind the target and generates no threat. It also cuts the threat she already has on every enemy by {10%|20%|30%}.'),
  c('blade_dance', 'Blade Dance', 'Assassin', 'active', 'rare', 'Execute', 'Execute becomes three quick hits on the three weakest enemies, each dealing {60%|90%|120%} of the Assassin\'s damage (a normal Execute deals 300%).', ['coup_de_grace']),
  c('backstab', 'Backstab', 'Assassin', 'passive', 'common', 'Flanker', 'Flanker\'s bonus damage rises from +30% to +{45%|52.5%|60%}.'),
  c('opportunist', 'Opportunist', 'Assassin', 'passive', 'rare', 'Flanker', 'Flanker also applies to enemies that are stunned, slowed or casting, at {50%|75%|100%} of its normal bonus.'),
  c('ghost', 'Ghost', 'Assassin', 'passive', 'epic', 'Flanker', 'After a kill the Assassin cannot be targeted for {1 s|1.5 s|2 s}.'),
  c('quick_hands', 'Quick Hands', 'Assassin', 'basic', 'common', 'FastMelee', 'Each hit has a {7.5%|11%|15%} chance to give a free extra attack.'),
  c('poisoned_edges', 'Poisoned Edges', 'Assassin', 'basic', 'common', 'FastMelee', 'Hits poison the target for {7.5%|11%|15%} of the hit per second for 4 s, stacking up to 3 times.'),
  // ---- Barbarian
  c('chain_rush', 'Chain Rush', 'Barbarian', 'active', 'rare', 'Bloodrush', 'A Bloodrush kill cuts Bloodrush\'s remaining cooldown by {50%|75%|100%}, down to a minimum of 2 s.', ['rampage']),
  c('rampage', 'Rampage', 'Barbarian', 'active', 'rare', 'Bloodrush', 'Bloodrush lands as three quick hits on its target, each for {40%|60%|80%} of the usual hit.', ['chain_rush']),
  c('dragged_under', 'Dragged Under', 'Barbarian', 'active', 'common', 'Bloodrush', 'The enemy Bloodrush hits is held in place for {0.75 s|1.1 s|1.5 s}.'),
  c('blood_price', 'Blood Price', 'Barbarian', 'passive', 'rare', 'PrimalFury', 'Primal Fury starts below {62%|69%|75%} health instead of 50%, but the Barbarian loses 1% of his health every second while it is on.', ['undying_fury']),
  c('undying_fury', 'Undying Fury', 'Barbarian', 'passive', 'epic', 'PrimalFury', 'Below 25% health, Primal Fury is {1.5|1.75|2} times as strong. At Rank III the Barbarian also survives one fatal blow per floor at 1 health.', ['blood_price']),
  c('thick_skin', 'Thick Skin', 'Barbarian', 'passive', 'common', 'PrimalFury', 'Primal Fury also gives {10%|15%|20%} less damage taken.'),
  c('cleaving_swings', 'Cleaving Swings', 'Barbarian', 'basic', 'common', 'MeleeSwing', 'Swings also hit the enemy beside the target for {25%|37.5%|50%} damage.'),
  c('frenzied_grip', 'Frenzied Grip', 'Barbarian', 'basic', 'common', 'MeleeSwing', 'Each swing at the same target adds {2%|3%|4%} attack speed, up to 5 times.'),
  // ---- Summoner
  c('twin_greaters', 'Twin Greaters', 'Summoner', 'active', 'rare', 'GreaterSpirit', 'Greater Spirit calls a second spirit that follows with {30%|45%|60%} of its strength.'),
  c('eternal_guardian', 'Eternal Guardian', 'Summoner', 'active', 'rare', 'GreaterSpirit', 'Greater Spirit stays until it is destroyed, and its cooldown only runs once it is gone. (One rank: it does not rank up.)'),
  c('spirit_burst', 'Spirit Burst', 'Summoner', 'active', 'common', 'GreaterSpirit', 'Greater Spirit explodes when it fades, hurting every enemy close by for {75%|112%|150%} damage.'),
  c('bonded_spirit', 'Bonded Spirit', 'Summoner', 'passive', 'common', 'StandingSpirit', 'The standing spirit takes on {15%|22.5%|30%} of the Summoner\'s attack speed.'),
  c('healing_wisp', 'Healing Wisp', 'Summoner', 'passive', 'rare', 'StandingSpirit', 'The standing spirit\'s pulses also hurt the closest enemy for {12.5%|19%|25%} of the heal.'),
  c('legion', 'Legion', 'Summoner', 'passive', 'epic', 'StandingSpirit', 'A second standing spirit follows the party. (One rank: it does not rank up.)'),
  c('piercing_spirit_bolt', 'Piercing Spirit Bolt', 'Summoner', 'basic', 'common', 'SpiritBolt', 'Spirit Bolt also hits a second enemy for {30%|45%|60%} damage.'),
  c('soul_siphon', 'Soul Siphon', 'Summoner', 'basic', 'common', 'SpiritBolt', 'Enemies the Summoner or her spirits kill restore {2.5%|3.75%|5%} of her health.'),
  // ---- Synergy
  c('gravity_well', 'Gravity Well', 'Warrior', 'synergy', 'rare', 'Taunt', 'Taunt drags every enemy in toward the Warrior and packs them tight, ready for Arcane Bloom; the forced aggro lasts 3 s instead of 4. (One rank: it does not rank up.)', [], ['Mage']),
  c('pull_and_bloom', 'Pull and Bloom', 'Mage', 'synergy', 'rare', 'ArcaneBloom', 'Enemies the Warrior has taunted take {12.5%|19%|25%} more damage from Arcane Bloom.', [], ['Warrior']),
  c('frozen_fury', 'Frozen Fury', 'Mage', 'synergy', 'rare', 'ArcaneBloom', 'Arcane Bloom slows enemies the Warrior has taunted by {15%|22.5%|30%} for 3 s.', [], ['Warrior']),
  c('shield_wall', 'Shield Wall', 'Warrior', 'synergy', 'rare', 'Taunt', 'Taunt gives the Warrior a Mercy shield worth {15%|22.5%|30%} of his max health.', [], ['Priest']),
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
  c('overtime', 'Overtime', '*', 'party', 'epic', '', 'Every cooldown recovers {17.5%|26%|35%} faster.'),
];

const byId = new Map<string, CardDef>(kCardPool.map((d) => [d.id, d]));
export const cardDef = (id: string): CardDef | undefined => byId.get(id);

export const cardKindLabel = (k: CardKind): string => (k === 'active' ? 'Ability' : k === 'passive' ? 'Passive' : k === 'basic' ? 'Attack' : k === 'synergy' ? 'Synergy' : 'Party');
/** Essence ranks (director Nov 29): every essence is tuned at full power (Rank III) and split into three ranks that are earned during the run. */
export const kMaxRank = 3;
export const cardRankFactor = (rank: number): number => [0.5, 0.75, 1][Math.min(kMaxRank, Math.max(1, Math.round(rank))) - 1];
/** Essences that are pure behaviours with no number worth splitting: one rank, never offered in a rank-up window. */
const kUnranked = new Set(['gravity_well', 'eternal_guardian', 'legion']);
export const cardRanked = (id: string): boolean => !kUnranked.has(id);
export const cardRankLabel = (rank: number): string => ['I', 'II', 'III'][Math.min(kMaxRank, Math.max(1, rank)) - 1];

/** The description with its rank numbers filled in. Numbers that change with rank are written {Rank I|Rank II|Rank III} in the data: with no rank given they read "a / b / c",
 *  with a rank they show that rank's value, and with `to` as well they show "from -> to" (a rank-up on offer). */
export function cardText(id: string, rank?: number, to?: number): string {
  const d = byId.get(id);
  if (!d) return '';
  return d.text.replace(/\{([^{}|]+)\|([^{}|]+)\|([^{}|]+)\}/g, (_m, a: string, b: string, c: string) => {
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

  reset(): void { this.taken.clear(); this.ranks.clear(); this.pending = 0; this.offer = []; this.offerKind = 'new'; }
  rankOf(id: string): number { return this.ranks.get(id) ?? kMaxRank; }
  /** The ranks of an owner's essences, for the combat sim. */
  ranksOf(owner: string): Map<string, number> { return new Map(this.ownedBy(owner).map((id) => [id, this.rankOf(id)] as [string, number])); }
  /** Owned essences that can still rank up for this party (the owner is in the party, or it is a party essence). */
  rankCandidates(party: readonly string[]): string[] {
    const out: string[] = [];
    for (const [owner, ids] of this.taken) if (owner === '*' || party.includes(owner)) for (const id of ids) if (cardRanked(id) && this.rankOf(id) < kMaxRank) out.push(id);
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
  all(): string[] { const out: string[] = []; for (const v of this.taken.values()) out.push(...v); return out; }
  count(): number { return this.all().length; }
  hasId(id: string): boolean { const d = cardDef(id); return !!d && this.has(d.owner, id); }

  /** Whether a card may be offered now for this party. */
  eligible(d: CardDef, party: readonly string[]): boolean {
    if (d.owner !== '*' && !party.includes(d.owner)) return false;
    if (d.needs.some((n) => !party.includes(n))) return false;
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
