// The combat HUD (UI/TolHud.cpp) drawn on the canvas: top bar (floor, room, Faith and Essence), pause / speed, the three miracle
// buttons and the Miracle Gauge, the mini-map with fog, the arrow pad and Teleport, the Essence menu, the portrait strip, the gear toast
// and (paused, testing builds) the tuning menu. Every rectangle comes from hudLayout.ts; clicks hit-test the same rectangles.
import { hexCenter, hexCorners, hexKey, kHexSize, sameHex, worldToHex, type Hex } from '../core/hexGrid';
import Phaser from 'phaser';
import { CastKind, FightState, defaultCombatConfig, kDefaultAbilityHexRadius, kDefaultAbilityHexReach, kDefaultHexRange, type CombatSim, type Unit } from '../core/combatSim';
import { Terrain, kPlacement, spawnPatternHint, terrainHint, terrainName } from '../core/placement';
import { RoomType, type Reward } from '../core/floorGenerator';
import { StatId } from '../core/statResolver';
import { trainingStage } from '../core/roster';
import { arcBends, type IntentLine } from './intentArcs';
import { CombatLines, drawIntentArc, kEnemyIntentColour, kHeroIntentColour } from './combatLines';
import { buffDef, buffLine, buffTierName, kBuffMaxActive } from '../core/buffs';
import { kTuneEnemyAbilities, type FloorSnapshot, type RunManager, type SidebarSnapshot, type TuneBases } from '../core/runManager';
import { shippedPhases, shippedReinforcements } from '../core/championConfig';
import { kLabMaxTactics, labFloor } from '../core/labConfig';
import { amountLabel, amountValue, formatBonusChange, formatBuyButton, formatCount, formatValueChange, roomLabel, statDisplayName } from '../core/uiText';
import {
  type EssenceLayout, kVisibleEssenceRows, Rect, UiState, computeEssenceLayout, computeLayout, cooldownFraction,
  fillFraction, portraitAt, type Layout,
} from '../ui/hudLayout';
import { gearChanceText, gearPanelChance, gearPanelTitle } from '../ui/gearPanel';
import { TextPool, box, classColor, fitScale, kBaseFontPx, kTextDim, kTextLight, lin, outline } from './draw';
import { HudGraphics, type IconName, blueGem, faithStar, goldGem, icon, kHud, ornatePanel, plate, poly, statIcon, stud, wing } from './hudStyle';
import { themeById } from '../ui/roomTheme';
import { roomHaze, type RoomView } from './roomView';
import { PauseMenu, kControlLines, type PauseAction } from '../ui/pauseMenu';
import { cardDef, cardKindLabel, cardRankLabel, cardRanked, cardRarityLabel, cardText, kMaxRank, type CardRarity } from '../core/cards';
import { heroLabel, type HeroSkill } from '../core/heroSheet';
import { basicClassLabel, characterById } from '../core/characters';
import { GearSlot } from '../core/temple';
import { readability } from './combatText';
import { heroArtId, heroFaceKey, kShippedUnitSizes, spriteSizes } from './heroMotion';
import { heroPath } from '../core/promotion';
import { loadTuning, saveTuning } from './localStore';
import { kVfxShipped, spriteTuning, vfxScale, type UnitView } from './unitView';

export interface HudOptions {
  testing: boolean;
  /** The pause menu's Settings page: the music volume (0 to 1). */
  volume?: { get: () => number; set: (v: number) => void };
  /** The pause menu's Quit: the scene saves and goes back to the title screen. */
  quit?: () => void;
  /** The laboratory: units can be clicked, and the side panel gets an Enemies tab. */
  /** The game itself: the party's behaviors can be picked during preparation (director Dec 21). */
  party?: {
    sheet: (id: number) => UnitSheet | undefined;
    pick: (cls: string, tactic: string, raise?: boolean) => void;
    /** Drops a behavior on tile `to` (0 is the top) of the class's column. */
    reorder: (cls: string, tactic: string, to: number) => void;
    /** The column top to bottom ('default' is a tile too) and how many of the tiles above it are in use. */
    column: (cls: string) => { order: string[]; slots: number; rank: string; learn: { options: string[]; pending: number } };
    /** The hero learns one of the behaviors open to it (an open pick at its rank). */
    learn: (cls: string, tactic: string) => void;
  };
  inspect?: {
    /** True during a test fight. */
    on: () => boolean;
    sheet: (id: number) => UnitSheet | undefined;
    /** Equips a behavior ('' = default): an enemy's one, or adds it to or removes it from an adventurer's slots; `raise` moves it one
     *  slot up instead. The preparation restarts with the change. */
    pick: (key: string, tactic: string, raise?: boolean) => void;
    /** Gives every enemy a random behavior and restarts the preparation. */
    randomize: () => void;
  };
}
/** How dark the pause menu makes the screen (0 to 1); the Tuning menu's "Pause screen darkening" row sets it. */
export const pauseDim = { alpha: 0.6 };

/** A tuning row. `id` is what the saved values are keyed by, so keep ids stable; `tab`: 0 heroes, 1 enemies, 2 party and miracles, 3 room
 *  and readability. */
interface TuneDef {
  id: string; name: string; step: number; min: number; max: number; tab: number; /** The unit whose block the row sits in (tabs 0 and 1). */ unit?: string;
  /** An absolute row (director, Nov 22): the value is shown and saved in real numbers (damage, HP, seconds); `base` is the shipped number and the
   *  sim gets value / base (or base / value when `inverse`, for a time that divides a speed). Min and max are absolute too. */
  abs?: { base: () => number; inverse?: boolean; dec: number };
}
/** The shipped numbers of the absolute rows, read from a scratch sim when the menu first opens. */
let tuneBase: TuneBases | undefined;
const heroBase = (cls: string): TuneBases['heroes'][string] | undefined => tuneBase?.heroes[cls];
const enemyBase = (name: string): TuneBases['enemies'][string] | undefined => tuneBase?.enemies[name];
const abilityBase = (id: string): TuneBases['abilities'][string] | undefined => tuneBase?.abilities[id];
/** Tabs: heroes and enemies show one unit's block at a time (pick the unit under the tabs); the rest hold the shared rows. */
const kTuneTabs = ['Heroes', 'Enemies', 'Party and miracles', 'Room and readability', 'Warrior'];
const kTuneUnits: string[][] = [['Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner'], ['All enemies', 'Grunt', 'Cutthroat', 'Archer', 'Brute', 'Shaman', 'Champion']];
const kAllEnemies = 'All enemies';
/** [class, basic attack name] for every hero (heroSheet kHeroOrder); the unit names the sim keys its multipliers by. */
const kTuneHeroes: [string, string][] = [['Warrior', 'Sword Strike'], ['Mage', 'Arcane Shot'], ['Assassin', 'Twin Blades'], ['Priest', 'Searing Light'],
  ['Barbarian', 'Axe Swing'], ['Summoner', 'Spirit Bolt']];
const kCastBound = ['Mage', 'Priest', 'Summoner'];
/** [AbilityData id, shown name, owner hero, has a cast time, what its strength row measures] for every hero ability. */
const kTuneEnemyNames = ['Grunt', 'Cutthroat', 'Archer', 'Brute', 'Shaman', 'Champion'];
/** The shipped Cutthroat pull toward frontline heroes (PlacementData FlankerFrontlinePull), kept because the menu overwrites kPlacement. */
const kShippedFlankPull = kPlacement.flankerFrontlinePull;
const kEnemyAbilityNames: Record<string, string> = { CrushingBlow: 'Crushing Blow', CrushingStrike: 'Crushing Strike', SweepingCleave: 'Sweeping Cleave' };
const kTuneAbilities: [string, string, string, boolean, string][] = [['SpiritHeal', 'Spirit healing', 'Summoner', false, 'healing per pulse (HP)'], ['Cleave', 'Steel Arc', 'Warrior', true, 'damage per enemy'], ['ArcaneBloom', 'Arcane Bloom', 'Mage', false, 'damage per enemy'], ['Execute', 'Execute', 'Assassin', true, 'damage'],
  ['GroupHeal', 'Healing Chorus', 'Priest', false, 'heal per ally (HP)'], ['PrimalFury', 'Primal Fury', 'Barbarian', false, 'attack speed bonus below half health (0.30 = +30%; lifesteal scales with it)'],
  ['Bloodrush', 'Bloodrush', 'Barbarian', false, 'damage'], ['GreaterSpirit', 'Greater Spirit', 'Summoner', true, 'healing per pulse (HP)']];
// The first ten rows are read by position in tunePush (and keep their order); every row is saved by id.
const kTune: TuneDef[] = [
  { id: 'enemyMult', name: 'Enemy health and damage x', step: 0.1, min: 0.3, max: 4, tab: 1, unit: kAllEnemies },
  { id: 'castTime', name: 'Master cast time scale x (on top of the seconds set per ability; 0 = instant)', step: 0.25, min: 0, max: 3, tab: 2 },
  { id: 'partyHeal', name: 'Party healing x', step: 0.1, min: 0, max: 3, tab: 2 },
  { id: 'gaugeFill', name: 'Miracle gauge fill per hit', step: 0.05, min: 0.05, max: 2, tab: 2 },
  { id: 'miracleCost', name: 'Buff gauge costs x', step: 0.25, min: 0.25, max: 3, tab: 2 },
  { id: 'smiteRadius', name: '(unused)', step: 1, min: 0, max: 1, tab: 9 },
  { id: 'hurtSeconds', name: 'Hurt sprite shows for (s)', step: 0.05, min: 0.05, max: 1.5, tab: 1, unit: kAllEnemies },
  { id: 'hurtCooldown', name: 'Hurt sprite cooldown (s between flinches)', step: 0.25, min: 0, max: 5, tab: 1, unit: kAllEnemies },
  { id: 'enemySprites', name: 'All enemy sprites x', step: 0.05, min: 0.5, max: 2, tab: 1, unit: kAllEnemies },
  { id: 'partySprites', name: 'All party sprites x', step: 0.05, min: 0.5, max: 2, tab: 2 },
  ...['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', 'Grunt', 'Cutthroat', 'Archer', 'Brute', 'Shaman', 'Champion'].map((n) => ({
    id: `size:${n}`, name: 'Size x', step: 0.05, min: 0.3, max: 3, tab: kTuneUnits[0].includes(n) ? 0 : 1, unit: n,
  })),
  // Hex reach (director Dec 8): how many hexes each unit attacks from (the shipped values are in combatSim kDefaultHexRange; melee units reach 1).
  ...['Warrior', 'Mage', 'Assassin', 'Priest', 'Barbarian', 'Summoner', 'Grunt', 'Cutthroat', 'Archer', 'Brute', 'Shaman', 'Champion'].map((n) => ({
    id: `hexRange:${n}`, name: 'Reach (hexes)', step: 1, min: 1, max: 6, tab: n === 'Warrior' ? 4 : kTuneUnits[0].includes(n) ? 0 : 1, unit: n === 'Warrior' ? undefined : n,
  })),
  // Area radius in hexes (director Dec 8): the ring of hexes each area ability covers (shipped values in combatSim kDefaultAbilityHexRadius; 1 = the adjacent hexes).
  ...([['Cleave', 'Steel Arc', 'Warrior', 0], ['ArcaneBloom', 'Arcane Bloom', 'Mage', 0], ['SweepingCleave', 'Sweeping Cleave', 'Champion', 1]] as [string, string, string, number][]).map(([id, name, owner, tab]) => ({
    id: `hexRadius:${id}`, name: `${name} radius (hexes)`, step: 1, min: 1, max: 6, tab, unit: owner,
  } as TuneDef)),
  { id: 'hazeDepth', name: 'Room haze depth (share of view)', step: 0.02, min: 0, max: 0.5, tab: 3 },
  { id: 'hazeAlpha', name: 'Room haze darkness at edge', step: 0.05, min: 0, max: 1, tab: 3 },
  { id: 'pauseDim', name: 'Pause screen darkening', step: 0.05, min: 0, max: 1, tab: 3 },
  { id: 'teleportDelay', name: 'Teleport delay (s the crystal charges after Ascend)', step: 0.1, min: 0, max: 5, tab: 3 },
  { id: 'roomWagers', name: 'Room wagers (1 on, 0 off)', step: 1, min: 0, max: 1, tab: 3 },
  // Size of each sprite effect (director Nov 29), x the shipped size.
  { id: 'vfx:chorus', name: 'Healing Chorus size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  { id: 'vfx:bloom', name: 'Arcane Bloom size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  { id: 'vfx:execReticle', name: 'Execute targeting reticle size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  { id: 'vfx:execSlash', name: 'Execute slash size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  { id: 'vfx:shield', name: 'Holy Shield size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  { id: 'vfx:searingBuildup', name: 'Priestess - Searing Light VFX: Cast Buildup scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:searingCharge', name: 'Priestess - Searing Light VFX: Cast Charge scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:searingRelease', name: 'Priestess - Searing Light VFX: Cast Release scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:searingTravel', name: 'Priestess - Searing Light VFX: Projectile Travel scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:searingImpact', name: 'Priestess - Searing Light VFX: Impact scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:searingCastX', name: 'Priestess - Searing Light VFX: Casting horizontal offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:searingCastY', name: 'Priestess - Searing Light VFX: Casting vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:searingProjX', name: 'Priestess - Searing Light VFX: Projectile horizontal offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:searingProjY', name: 'Priestess - Searing Light VFX: Projectile vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:searingImpactY', name: 'Priestess - Searing Light VFX: Impact vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneCast', name: 'Mage - Arcane Shot VFX: Casting scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:arcaneProj', name: 'Mage - Arcane Shot VFX: Projectile scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:arcaneImpact', name: 'Mage - Arcane Shot VFX: Impact scale', step: 0.05, min: 0.25, max: 3, tab: 3 },
  { id: 'vfx:arcaneCastX', name: 'Mage - Arcane Shot VFX: Casting horizontal offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneCastY', name: 'Mage - Arcane Shot VFX: Casting vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneProjX', name: 'Mage - Arcane Shot VFX: Projectile horizontal offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneProjY', name: 'Mage - Arcane Shot VFX: Projectile vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneImpactY', name: 'Mage - Arcane Shot VFX: Impact vertical offset', step: 1, min: -100, max: 100, tab: 3 },
  { id: 'vfx:arcaneProjFps', name: 'Mage - Arcane Shot VFX: Projectile animation FPS', step: 1, min: 4, max: 40, tab: 3 },
  { id: 'vfx:arcaneImpactFps', name: 'Mage - Arcane Shot VFX: Impact animation FPS', step: 1, min: 4, max: 40, tab: 3 },
  { id: 'vfx:execGround', name: 'Execute caster ground effect size x', step: 0.05, min: 0.3, max: 3, tab: 3 },
  // Readability switches (director, Nov 20: pile-ups): 1 on, 0 off; shown as On / Off.
  { id: 'show:merge', name: 'Merge combat numbers (one total per unit, heals to the side)', step: 1, min: 0, max: 1, tab: 3 },
  { id: 'show:bars', name: 'Fewer health bars (enemies just hit, heroes when low; thinner)', step: 1, min: 0, max: 1, tab: 3 },
  { id: 'show:rings', name: 'Rings under feet (gold party, red enemies)', step: 1, min: 0, max: 1, tab: 3 },
  // Appended after the positional rows. Searing Light heals while the most hurt ally is below this share of max HP.
  { id: 'smiteThreshold', name: 'Heals below (ally HP share; above it, she casts Searing Light)', step: 0.05, min: 0, max: 1, tab: 0, unit: 'Priest' },
  // The Warrior tab (director Dec 7): his base stats. Damage, swing time, size and Steel Arc rows are moved here below.
  { id: 'warHp', name: 'Health', step: 10, min: 1, max: 5000, tab: 4, abs: { base: () => heroBase('Warrior')?.health ?? 1, dec: 0 } },
  { id: 'warDef', name: 'Defense (%)', step: 1, min: 0, max: 90, tab: 4, abs: { base: () => heroBase('Warrior')?.defensePct ?? 0, dec: 0 } },
  { id: 'executeReach', name: 'Execute reach (hexes)', step: 1, min: 1, max: 6, tab: 0, unit: 'Assassin' },
  // Enemy growth per floor, health and damage apart (director Nov 22): each floor multiplies by this (shipped: data/EnemyScalingData.csv FloorGrowth for both, 1.17 since Dec 14).
  { id: 'floorHealth', name: 'Enemy health growth per floor (x each floor)', step: 0.01, min: 1, max: 1.6, tab: 1, unit: kAllEnemies },
  { id: 'floorDamage', name: 'Enemy damage growth per floor (x each floor)', step: 0.01, min: 1, max: 1.6, tab: 1, unit: kAllEnemies },
  // Heroes' basic attack / heal and abilities in real numbers, each in its hero's block (director Nov 22). Adding a hero or an ability: add it to
  // these two lists (and to kTuneAbilityOwners) so it is tunable. Damage is the class's base Damage (no gear, essence or blessings) before defense.
  ...kTuneHeroes.flatMap(([cls, attack]) => [
    { id: `atkDmg:${cls}`, name: `${attack} damage per hit`, step: 0.5, min: 0, max: 1000, tab: 0, unit: cls, abs: { base: () => heroBase(cls)?.damage ?? 1, dec: 1 } },
    { id: `atkSwing:${cls}`, name: `${attack} ${kCastBound.includes(cls) ? 'cast time (s)' : 'swing time (s)'}`, step: 0.05, min: 0.05, max: 20, tab: 0, unit: cls, abs: { base: () => heroBase(cls)?.swing ?? 1, inverse: true, dec: 2 } },
    ...(cls === 'Priest' ? [
      { id: 'healAmt:Priest', name: 'Heal amount (HP)', step: 0.5, min: 0, max: 1000, tab: 0, unit: cls, abs: { base: () => heroBase(cls)?.heal ?? 1, dec: 1 } },
      { id: 'healCast:Priest', name: 'Heal cast time (s)', step: 0.05, min: 0.05, max: 20, tab: 0, unit: cls, abs: { base: () => heroBase(cls)?.cast || 1, inverse: true, dec: 2 } },
    ] : []),
  ]),
  ...kTuneAbilities.flatMap(([id, name, owner, cast, what]) => [
    { id: `abVal:${id}`, name: `${name} ${what}`, step: id === 'PrimalFury' ? 0.05 : 0.5, min: 0, max: 1000, tab: 0, unit: owner, abs: { base: () => abilityBase(id)?.power ?? 1, dec: id === 'PrimalFury' ? 2 : 1 } },
    ...(id === 'SpiritHeal' ? [] : [{ id: `abCd:${id}`, name: `${name} cooldown (s)`, step: 0.5, min: 0.5, max: 120, tab: 0, unit: owner, abs: { base: () => abilityBase(id)?.cooldown ?? 1, dec: 1 } }]), // the standard spirit has no cooldown
    ...(cast ? [{ id: `abCastS:${id}`, name: `${name} cast time (s, 0 = instant)`, step: 0.05, min: 0, max: 20, tab: 0, unit: owner, abs: { base: () => abilityBase(id)?.cast ?? 1, dec: 2 } }] : []),
  ]),
  // Enemy timing (director Nov 24): every enemy's swing time, and its abilities' cooldown, windup, first use and recovery. Absolute seconds like the hero rows.
  ...kTuneEnemyNames.map((n) => ({
    id: `atkSwing:${n}`, name: n === 'Shaman' ? 'Attack and heal time (s)' : 'Swing time (s)', step: 0.05, min: 0.05, max: 20, tab: 1, unit: n, abs: { base: () => enemyBase(n)?.swing ?? 1, inverse: true, dec: 2 },
  } as TuneDef)),
  ...kTuneEnemyAbilities.flatMap(([id, owner]) => {
    const name = kEnemyAbilityNames[id] ?? id;
    const hasCast = ['CrushingBlow', 'CrushingStrike', 'SweepingCleave'].includes(id);
    const hasRecovery = id === 'CrushingStrike' || id === 'SweepingCleave';
    return [
      { id: `abCd:${id}`, name: `${name} cooldown (s)`, step: 0.5, min: 0.5, max: 120, tab: 1, unit: owner, abs: { base: () => abilityBase(id)?.cooldown ?? 1, dec: 1 } },
      ...(hasCast ? [{ id: `abCastS:${id}`, name: `${name} windup (s, 0 = instant)`, step: 0.05, min: 0, max: 20, tab: 1, unit: owner, abs: { base: () => abilityBase(id)?.cast ?? 1, dec: 2 } }] : []),
      ...(hasCast ? [{ id: `abOpen:${id}`, name: `${name} first use (s into fight)`, step: 0.5, min: 0, max: 60, tab: 1, unit: owner, abs: { base: () => abilityBase(id)?.opener ?? 0, dec: 1 } }] : []),
      ...(hasRecovery ? [{ id: `abRec:${id}`, name: `${name} recovery (s)`, step: 0.1, min: 0, max: 10, tab: 1, unit: owner, abs: { base: () => abilityBase(id)?.recovery ?? 0, dec: 1 } }] : []),
    ] as TuneDef[];
  }),
  { id: 'flankPull', name: 'Pull toward frontline heroes x (lower: walks past the tank for the backline)', step: 0.05, min: 0, max: 1, tab: 1, unit: 'Cutthroat' },
  { id: 'blowPct:CrushingBlow', name: 'Crushing Blow damage (share of target max health, before defense)', step: 0.05, min: 0.05, max: 1, tab: 1, unit: 'Brute' },
  { id: 'rcCast', name: 'Call Reinforcements cast time (s)', step: 0.1, min: 0, max: 10, tab: 1, unit: 'Champion', abs: { base: () => shippedReinforcements().castSeconds, dec: 1 } },
  { id: 'rcEvery', name: 'Reinforcements also every (s, 0 = health marks only)', step: 1, min: 0, max: 120, tab: 1, unit: 'Champion', abs: { base: () => shippedReinforcements().intervalSeconds, dec: 0 } },
  { id: 'enrageEvery', name: 'Phase 3 enrage step every (s)', step: 0.5, min: 1, max: 60, tab: 1, unit: 'Champion', abs: { base: () => shippedPhases().enrageEverySeconds, dec: 1 } },
];
// The Warrior has a tab of his own: every row of his block moves there.
for (const d of kTune) if (d.unit === 'Warrior') { d.tab = 4; d.unit = undefined; }
/** Where a row sits in its unit's block: attack, then abilities in list order, then size. */
const tuneOrder = (d: TuneDef): number => {
  const [kind, key] = d.id.split(':');
  if (d.id === 'warHp') return 5.1;
  if (d.id === 'warDef') return 5.2;
  if (kind === 'atkDmg') return 0;
  if (kind === 'blowPct') return 10 + (kTuneAbilities.length + kTuneEnemyAbilities.findIndex((a) => a[0] === key)) * 5 + 0.5;
  if (kind === 'hexRadius') {
    const at = kTuneAbilities.findIndex((a) => a[0] === key);
    return 10 + (at >= 0 ? at : kTuneAbilities.length + kTuneEnemyAbilities.findIndex((a) => a[0] === key)) * 5 + 0.5;   // right under that ability's strength row
  }
  if (kind === 'hexRange') return 0.5;   // Reach (hexes) sits second so it shows without scrolling
  if (kind === 'healAmt') return 2;
  if (kind === 'healCast') return 3;
  if (kind === 'atkSwing') return 1;
  if (d.id === 'flankPull') return 1.5;
  if (d.id === 'smiteThreshold') return 4;
  if (d.id === 'rcCast') return 160;
  if (d.id === 'rcEvery') return 161;
  if (d.id === 'enrageEvery') return 162;
  if (kind === 'abVal' || kind === 'abCd' || kind === 'abCastS' || kind === 'abOpen' || kind === 'abRec') {
    const at = kTuneAbilities.findIndex((a) => a[0] === key);
    const slot = ['abVal', 'abCd', 'abCastS', 'abOpen', 'abRec'].indexOf(kind);
    return 10 + (at >= 0 ? at : kTuneAbilities.length + kTuneEnemyAbilities.findIndex((a) => a[0] === key)) * 5 + slot;
  }
  if (kind === 'size') return 99;
  return 5;
};
const tuneRow = (id: string): number => kTune.findIndex((d) => d.id === id);

/** The icon and colour of each ability's tile (placeholder glyphs from the HUD's icon set until there is art). */
const kAbilityIcons: Record<string, [IconName, number]> = {
  Cleave: ['swords', 0xffb070], GroupHeal: ['cross', 0xf1ece4], Execute: ['sword', 0xff7a7a],
  Rage: ['crit', 0xff8040], Bloodrush: ['crit', 0xff8040], Fireball: ['sun', 0xffa040], ArcaneBloom: ['sun', 0xc690ff], GreaterSpirit: ['heart', 0x9cf0c0],
};

type Hit = { rect: Rect; action: () => void; prio: number };

export class Hud {
  readonly ui = new UiState();
  private g: Phaser.GameObjects.Graphics;
  private hits: Hit[] = [];
  private mouse = { x: -1, y: -1 };
  /** Hex placement: the hero picked up (by a click or a drag) and whether the button is still down. */
  private placeSel: { name: string; down: boolean; x: number; y: number; dragged: boolean } | undefined;
  private snap!: FloorSnapshot;
  private side: SidebarSnapshot | undefined;
  private previewCost: number[] = [];
  private previewBought: number[] = [];
  private sideDirty = true;
  private sideTimer = 0;
  private flashRow = -1;
  /** Essence menu scroll: the first stat row shown, the layout last drawn (for the wheel and the thumb) and a thumb drag in progress. */
  private essScroll = 0;
  /** Card mode: the hero panel's first skill entry shown, its rectangle (for the wheel) and the skills last read (rebuilt when the cards change). */
  private skillFirst = 0;
  private skillPanel: Rect | undefined;
  private skillCache: { key: string; list: HeroSkill[] } = { key: '', list: [] };
  private essFor = -1;
  private essLayout: EssenceLayout | undefined;
  /** Tuning menu scroll: the first row line shown, the layout last drawn (for the wheel), a press that may become a swipe, and a scrollbar thumb drag. */
  private tuneFirst = 0;
  private tuneLayout: { panel: Rect; first: number; maxFirst: number; vis: number; lineH: number; track?: Rect; thumb?: Rect } | undefined;
  private tunePress: { y0: number; first0: number; moved: boolean; act?: () => void } | undefined;
  private tuneThumb: { y0: number; first0: number } | undefined;
  private essPress: { stat: string | undefined; y0: number; scroll0: number; moved: boolean } | undefined;
  private flashAge = 9;
  private flashRefused = false;
  private tuneTab = 0;
  /** The unit shown on the Heroes and Enemies tabs (an index into kTuneUnits). */
  private tuneUnit = [0, 0];
  /** Frames and badges drawn over the hero face images (depth 510), under the text (600). */
  private gTop: Phaser.GameObjects.Graphics;
  /** The placement hex grid: under the units normally (depth 120), over them while a hero is picked up (depth 430). */
  private gGridLo: Phaser.GameObjects.Graphics;
  private gGridHi: Phaser.GameObjects.Graphics;
  private readonly combatLines = new CombatLines();
  private scene: Phaser.Scene;
  private faces = new Map<string, Phaser.GameObjects.Image>();
  private facesUsed = new Set<string>();
  private tuneValue: number[] = [];
  private copiedLeft = 0;
  private tuneTouched = false;
  private tuneInit = false;
  /** Juice (director Dec 1): the gauge pulses while full and flashes the moment it fills; a fresh card offer pops in. Display only. */
  private gaugeWasFull = false;
  private gaugeFlashAt = -10;
  private offerKey = '';
  private offerAt = -10;
  private readonly calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  private resetArmedLeft = 0;
  /** Set while a DOM overlay (results card, Temple) covers the room: the HUD skips the room-area hit boxes. */
  overlayOpen = false;
  /** Set while the Temple is up with no run in progress: the HUD draws nothing (the Temple page covers the screen). */
  preRun = false;
  /** The pause menu: darkened screen, a box in the middle with the options, and a bar that explains the selected one. */
  private menu: PauseMenu;
  private gPause: Phaser.GameObjects.Graphics;
  private pauseTexts: TextPool;
  private wasPaused = false;
  private viewW = 0;
  private viewH = 0;
  layout!: Layout;
  scale = 1;

  constructor(scene: Phaser.Scene, private readonly rm: RunManager, private readonly room: RoomView, private readonly units: UnitView,
    private readonly texts: TextPool, private readonly opts: HudOptions) {
    this.g = scene.add.existing(new HudGraphics(scene)).setDepth(500);
    this.gTop = scene.add.existing(new HudGraphics(scene)).setDepth(520);
    this.gGridLo = scene.add.existing(new HudGraphics(scene)).setDepth(120);
    this.gGridHi = scene.add.existing(new HudGraphics(scene)).setDepth(430);
    this.scene = scene;
    this.menu = new PauseMenu(opts.testing);
    this.gPause = scene.add.existing(new HudGraphics(scene)).setDepth(700);
    this.pauseTexts = new TextPool(scene, 710, (scene.registry.get('dpr') as number) ?? 1);
    rm.onChange(() => { this.sideDirty = true; });
  }

  private sim(): CombatSim | undefined { return this.rm.getSim(); }

  private party(): Unit[] {
    const sim = this.sim();
    if (!sim) return [];
    return sim.getUnits().filter((u) => !u.enemy && !u.summon && !u.removed).slice(0, 6);
  }

  // ------------------------------------------------------------------------------------------ per frame
  update(dt: number, w: number, h: number): void {
    this.snap = this.rm.getFloorSnapshot();
    this.viewW = w;
    this.viewH = h;
    if (this.ui.paused && !this.wasPaused) this.menu.open();
    this.wasPaused = this.ui.paused;
    const party = this.party();
    this.ui.clampSelection(party.length);
    this.layout = computeLayout(w, h, party.length);
    this.scale = Math.min(1.5, Math.max(0.6, h / 1080));
    this.resetArmedLeft = Math.max(0, this.resetArmedLeft - dt);
    this.copiedLeft = Math.max(0, this.copiedLeft - dt);
    if (this.opts.testing && !this.tuneInit) this.tuneClick('init');
    this.flashAge += dt;
    this.refreshSidebar(dt);
    // The HUD owns the combat speed (0 while paused).
    this.rm.setCombatSpeed(this.ui.effectiveSpeed());
    this.rm.setPaused(this.ui.paused);
    this.tunePush();
    // Smite aim ring follows the pointer over the room.
    this.units.smiteAim = undefined;
  }

  draw(): void {
    this.pauseTexts.begin();
    this.gPause.clear();
    this.drawHud();
    this.drawPauseMenu();
    this.pauseTexts.end();
  }

  private drawHud(): void {
    const g = this.g;
    g.clear();
    this.gTop.clear();
    this.gGridLo.clear();
    this.gGridHi.clear();
    this.units.raisedHero = undefined;
    this.facesUsed.clear();
    this.hits = [];
    const L = this.layout;
    const S = this.scale;
    // The pre-run Temple is a full-screen page with its own currencies (director, Nov 19): the HUD draws nothing under it.
    if (this.preRun) {
      this.hideUnusedFaces();
      return;
    }
    if (this.opts.testing && this.menuOpen() && this.menu.page === 'tuning') {   // the tuning menu is a page of its own: nothing else is drawn behind it
      this.tuneLayout = undefined;
      this.drawTune(L, S);
      this.hideUnusedFaces();
      return;
    }
    this.drawTopBar(L, S);
    this.drawButtons(L, S);
    this.drawBossBar(L, S);
    this.drawBuffs(L, S);
    this.drawRoomIndicator(L, S);
    this.drawExitMarkers(S);
    this.drawHeroInfo(L, S);
    this.drawRoomControls(L, S);
    this.tuneLayout = undefined;
    this.drawPortraits(L, S);
    this.drawGearToast(L, S);
    const picking = this.drawCardPick(L, S);
    if (!picking) this.drawGearChoice(L, S);
    this.drawTerrain(S);
    if (!picking && this.rm.getPendingGear().length === 0) { this.drawShop(L, S); this.drawRecovery(L, S); this.drawPlacement(L, S); }
    this.drawCombatLines(S);
    this.drawSelection(S);
    this.hideUnusedFaces();
  }

  private hideUnusedFaces(): void {
    for (const [k, im] of this.faces) if (!this.facesUsed.has(k) && im.visible) im.setVisible(false);
  }

  /** Shows a hero's face in `r`; false when the art is not loaded (the caller draws the class initial). */
  private face(slot: string, cls: string, r: Rect, dead: boolean): boolean {
    const key = heroFaceKey(heroArtId(cls, heroPath(this.rm.getMeta(), cls)?.id ?? ''));
    if (!this.scene.textures.exists(key)) return false;
    let im = this.faces.get(slot);
    if (!im) {
      im = this.scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(510);
      this.faces.set(slot, im);
    }
    if (im.texture.key !== key) im.setTexture(key);
    im.setPosition(r.x, r.y).setDisplaySize(r.w, r.h).setVisible(true);
    if (dead) im.setTint(0x55505c); else im.clearTint();
    this.facesUsed.add(slot);
    return true;
  }

  // ------------------------------------------------------------------------------------------ input
  pointerMove(x: number, y: number): void {
    this.mouse = { x, y };
    const td = this.tileDrag;
    if (td && !td.moved && Math.hypot(x - td.x, y - td.y) > 8 * this.scale) td.moved = true;
    const held = this.placeSel;
    if (held?.down && !held.dragged && Math.hypot(x - held.x, y - held.y) > 8 * this.scale) held.dragged = true;
    const TL = this.tuneLayout;
    if (TL && this.tuneThumb && TL.track && TL.thumb && TL.maxFirst > 0) {   // dragging the scrollbar thumb
      const span = Math.max(1, TL.track.h - TL.thumb.h);
      this.tuneFirst = Math.max(0, Math.min(TL.maxFirst, Math.round(this.tuneThumb.first0 + ((y - this.tuneThumb.y0) / span) * TL.maxFirst)));
    }
    const tp = this.tunePress;
    if (TL && tp) {   // a swipe over the rows scrolls them with the finger; a press that never moved is a tap
      if (!tp.moved && Math.abs(y - tp.y0) > 8 * this.scale && TL.maxFirst > 0) tp.moved = true;
      if (tp.moved) this.tuneFirst = Math.max(0, Math.min(TL.maxFirst, Math.round(tp.first0 - (y - tp.y0) / Math.max(1, TL.lineH))));
    }
    const p = this.essPress, E = this.essLayout;
    if (!p || !E) return;
    // A swipe on the Essence menu (finger or mouse) scrolls its rows with the finger; a press that never moved is a tap.
    if (!p.moved && Math.abs(y - p.y0) > 8 * this.scale) p.moved = true;
    if (p.moved) this.essScroll = Math.max(0, Math.min(E.maxFirst, p.scroll0 - (y - p.y0) / Math.max(1, E.slotH)));
  }
  pointerUp(x?: number, y?: number): void {
    if (x !== undefined && y !== undefined) this.pointerMove(x, y);   // the release point counts as a last move
    const td = this.tileDrag;
    this.tileDrag = undefined;
    const g = this.tileGeo;
    if (td?.learn && !td.moved && performance.now() - td.since < 450 && this.rm.behaviorsEditable()) this.opts.party?.learn(td.cls, td.id);   // a tap on a behavior to learn
    else if (td?.moved && !td.learn && g && g.cls === td.cls && this.rm.behaviorsEditable()) {
      const to = Math.max(0, Math.min(g.n - 1, Math.round((this.mouse.y - td.grab - g.top) / g.step)));
      this.opts.party?.reorder(td.cls, td.id, to);
    }
    this.placementUp();
    const tp = this.tunePress;
    this.tunePress = undefined;
    this.tuneThumb = undefined;
    if (tp && !tp.moved) tp.act?.();   // tuning buttons act on release so a swipe that starts on one does not press it
    const p = this.essPress;
    this.essPress = undefined;
    if (p && !p.moved && p.stat !== undefined) this.buy(p.stat);   // buying waits for the release so a swipe over a button does not buy
  }
  /** The mouse wheel over the Essence menu scrolls its stat rows; true when it was used. */
  wheel(x: number, y: number, deltaY: number): boolean {
    const TL = this.tuneLayout;
    if (TL && TL.panel.contains(x, y)) {   // the tuning menu swallows the wheel over it, scrolling its rows when there are more than fit
      if (TL.maxFirst > 0 && deltaY !== 0) this.tuneFirst = Math.max(0, Math.min(TL.maxFirst, TL.first + (deltaY > 0 ? 1 : -1)));
      return true;
    }
    if (this.rm.cardsEnabled()) {   // card mode: the hero panel scrolls skill by skill
      if (!this.skillPanel || !this.skillPanel.contains(x, y) || deltaY === 0) return false;
      this.skillFirst = Math.max(0, this.skillFirst + (deltaY > 0 ? 1 : -1));
      return true;
    }
    const E = this.essLayout;
    if (!E || E.maxFirst <= 0 || !E.panel.contains(x, y) || deltaY === 0) return false;
    this.essScroll = Math.max(0, Math.min(E.maxFirst, E.first + (deltaY > 0 ? 1 : -1)));
    return true;
  }
  /** An arrow on the Essence menu: scrolls most of a page (as the Temple's arrows do). */
  private essenceArrow(dir: number): void {
    const E = this.essLayout;
    if (!E) return;
    this.essScroll = Math.max(0, Math.min(E.maxFirst, E.first + dir * (kVisibleEssenceRows - 1)));
  }

  /** Whether a canvas button or panel is under the point. */
  overButton(x: number, y: number): boolean { return this.hits.some((h) => h.rect.contains(x, y)); }

  pointerDown(x: number, y: number): boolean {
    this.mouse = { x, y };
    const sorted = [...this.hits].sort((a, b) => b.prio - a.prio);
    for (const h of sorted) {
      if (h.rect.contains(x, y)) {
        h.action();
        return true;
      }
    }
    if (this.placementDown(x, y)) return true;
    return false;
  }

  /** The pause menu shows while the game is paused in a run (not under the results card or the Temple). */
  private menuOpen(): boolean {
    return this.ui.paused && this.snap.runActive && !this.snap.runEnded && !this.overlayOpen && !this.preRun;
  }

  private runPauseAction(a: PauseAction): void {
    if (this.menu.go(a)) return;
    if (this.ui.paused) this.ui.togglePause();
    if (a === 'giveUp') this.rm.abandonRun();
    else if (a === 'quit') this.opts.quit?.();
  }

  private pauseKey(code: string): void {
    let a: PauseAction | undefined;
    if (code === 'Escape') a = this.menu.back();
    else if (code === 'Enter' || code === 'NumpadEnter') a = this.menu.enter();
    else if (code === 'ArrowUp' || code === 'KeyW') this.menu.move(-1);
    else if (code === 'ArrowDown' || code === 'KeyS') this.menu.move(1);
    if (a) this.runPauseAction(a);
  }

  key(code: string): void {
    if (this.menuOpen()) { this.pauseKey(code); return; }
    if (code === 'Escape' && this.heroInfoOpen) { this.closeHeroInfo(); return; }
    if (code === 'Escape' && this.snap.runActive && !this.snap.runEnded && !this.overlayOpen && !this.preRun) { this.ui.togglePause(); return; }
    if (this.overlayOpen) return;
    // The three group buffs are on Q, E and R.
    if (code === 'KeyQ') this.useBuff(0);
    else if (code === 'KeyE') this.useBuff(1);
    else if (code === 'KeyR') this.useBuff(2);
    const dirs: Record<string, number> = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
    if (code in dirs && this.arrowOk(dirs[code])) this.rm.moveDirection(dirs[code]);
  }

  private hit(rect: Rect, prio: number, action: () => void): void {
    this.hits.push({ rect, action, prio });
  }

  // ------------------------------------------------------------------------------------------ helpers
  private frame(r: Rect, fill: number, _fillA: number, hover: boolean, active: boolean): void {
    plate(this.g, r, this.scale, fill, { edge: active || hover ? kHud.goldLit : kHud.bronze, inner: active ? kHud.goldLit : kHud.gold });
    if (hover) this.g.fillStyle(0xffffff, 0.08).fillRoundedRect(r.x, r.y, r.w, r.h, Math.min(6 * this.scale, r.h / 2));
  }

  /** An ornate panel with a title banner over its first 28 px (the space the panel layouts already leave for a title). */
  private panel(r: Rect, title: string): void {
    const S = this.scale;
    ornatePanel(this.g, r, S);
    const t = Math.max(2, 2 * S);
    const inset = 4 * S + t;
    const x0 = r.x + inset + 1, x1 = r.right() - inset - 1, y0 = r.y + inset + 1, y1 = r.y + inset + 27 * S, n = 7 * S;
    poly(this.g, [[x0, y0], [x1, y0], [x1, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0, y1 - n]], kHud.banner);
    poly(this.g, [[x0, y0], [x1, y0], [x1, y0 + (y1 - y0) * 0.45], [x0, y0 + (y1 - y0) * 0.45]], 0xffffff, 0.06);
    this.g.lineStyle(Math.max(1, S), kHud.gold, 0.9).lineBetween(x0 + n, y1, x1 - n, y1);
    this.texts.fit(`panel${r.x}|${r.y}`, title, new Rect(r.x + inset + 12 * S, y0, r.w - 2 * inset - 24 * S, y1 - y0), kBaseFontPx * 1.4 * S, kHud.gold);
  }

  private triangle(cx: number, cy: number, half: number, d: number, color: number, alpha = 1): void {
    const pts = [
      [[cx, cy - half], [cx + half, cy + half], [cx - half, cy + half]],
      [[cx + half, cy], [cx - half, cy + half], [cx - half, cy - half]],
      [[cx, cy + half], [cx - half, cy - half], [cx + half, cy - half]],
      [[cx - half, cy], [cx + half, cy - half], [cx + half, cy + half]],
    ][d];
    this.g.fillStyle(color, alpha).fillTriangle(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  }

  private currentRoom(): FloorSnapshot['rooms'][number] | undefined {
    return this.snap.rooms.find((r) => r.id === this.snap.currentRoom || r.current);
  }

  private inCrystalRoom(): boolean { return this.snap.crystalFound && this.snap.crystalRoom >= 0 && this.snap.crystalRoom === this.snap.currentRoom; }

  arrowOk(d: number): boolean {
    return this.snap.runActive && !this.snap.fightPending && this.snap.exits.some((e) => e.dir === d) && !this.rm.isTransitioning();
  }

  private teleportOk(): boolean {
    return this.snap.runActive && this.snap.canTeleport && this.inCrystalRoom() && !this.snap.fightPending && !this.rm.isTransitioning() && !this.rm.isTeleporting();
  }

  // ------------------------------------------------------------------------------------------ top bar and buttons
  private drawTopBar(L: Layout, S: number): void {
    const g = this.g;
    const B = L.topBar;
    box(g, B, kHud.bar, 0.98);
    box(g, new Rect(0, 0, B.w, B.h * 0.45), kHud.plum, 0.35);
    const rule = Math.max(2, 2 * S);
    box(g, new Rect(0, B.bottom() - rule, B.w, rule), kHud.gold);
    box(g, new Rect(0, B.bottom() + 1, B.w, Math.max(1, S)), kHud.bronze, 0.8);
    const pad = 0.012 * B.w;
    const run = this.rm.getFlow().getRun();
    // The pennant with the wings.
    const pw = B.h * 1.02, px = pad, ph = B.h * 0.96;
    poly(g, [[px, 0], [px + pw, 0], [px + pw, ph * 0.76], [px + pw / 2, ph], [px, ph * 0.76]], kHud.bronze);
    const e = Math.max(1.5, 2 * S);
    poly(g, [[px + e, 0], [px + pw - e, 0], [px + pw - e, ph * 0.74], [px + pw / 2, ph - e * 1.3], [px + e, ph * 0.74]], kHud.banner);
    const mx = px + pw / 2, my = ph * 0.42;
    wing(g, mx - pw * 0.08, my, pw * 0.27, -1);
    wing(g, mx + pw * 0.08, my, pw * 0.27, 1);
    goldGem(g, mx, my, pw * 0.11, pw * 0.17);
    // Expedition, the place and the room.
    const tx = px + pw + 10 * S;
    let roomText = '-';
    const cur = this.currentRoom();
    if (this.snap.runActive && cur) {
      roomText = roomLabel(cur.type, this.snap.boss);
      if (this.inCrystalRoom()) roomText += ' - crystal';
    }
    const tw = 0.37 * B.w - tx;
    this.texts.fit('tb.floor', 'Expedition', new Rect(tx, B.y + 0.03 * B.h, tw, 0.5 * B.h), Math.min(kBaseFontPx * 1.65 * S, 0.46 * B.h), kTextLight);
    this.texts.fit('tb.room', roomText === '-' ? themeById(this.rm.getFlow().site.themeId).name : `${themeById(this.rm.getFlow().site.themeId).name} - ${roomText}`, new Rect(tx, B.y + 0.52 * B.h, tw, 0.42 * B.h), Math.min(kBaseFontPx * 1.05 * S, 0.38 * B.h), lin(0.78, 0.72, 0.62));
    // The floor plaque in the middle.
    const fw = 0.17 * B.w, fh = B.h * 0.76, fx = B.w * 0.5 - fw / 2, fy = (B.h - fh) / 2 - rule * 0.3, n = fh * 0.34;
    const hexPts = (i: number): number[][] => [[fx + n + i, fy + i], [fx + fw - n - i, fy + i], [fx + fw - i, fy + fh / 2], [fx + fw - n - i, fy + fh - i], [fx + n + i, fy + fh - i], [fx + i, fy + fh / 2]];
    for (const dir of [-1, 1]) {
      const a = dir < 0 ? fx - 5 * S : fx + fw + 5 * S;
      const b = a + dir * 0.055 * B.w;
      g.lineStyle(Math.max(1, S), kHud.gold, 0.8).lineBetween(a, fy + fh / 2, b, fy + fh / 2);
      stud(g, a, fy + fh / 2, 4 * S);
    }
    poly(g, hexPts(0), kHud.gold);
    poly(g, hexPts(Math.max(1.5, 2 * S)), kHud.banner);
    this.texts.centered('tb.plaque', this.rm.getLab() ? `Test - Floor ${labFloor(this.rm.getLab()!)}` : run.floorNumber > 0 ? `Floor ${run.floorNumber}` : 'Expedition', new Rect(fx + n, fy, fw - 2 * n, fh), kBaseFontPx * 1.6 * S, kTextLight);
    let drop = 0;   // how far below the bar a pill sits (a test fight's second row)
    const pill = (key: string, right: number, label: string, value: number, blue: boolean, shown?: string): number => {
      const text = `${label}  ${shown ?? formatCount(value)}`;
      const h = 0.68 * B.h;
      const t = this.texts.at(key, text, 0, 0, Math.min(kBaseFontPx * 1.4 * S, 0.74 * h), kTextLight, 0, 0.5);
      const w = t.width + h + 20 * S;
      if (this.rm.getLab() && right - w < fx + fw + 4 * S) { right = B.w - pad; drop += B.h; }   // no room beside the Floor plate: start a second row
      else if (key === 'tb.faith' && this.snap.runActive && right - w < fx + fw + 4 * S) { t.setVisible(false); return right; }   // a phone has no room for it beside the Floor plate; Faith is spent in the Office, not in a run
      const q = new Rect(right - w, drop + (B.h - h) / 2 - rule * 0.3, w, h);
      plate(g, q, S, kHud.well, { edge: kHud.gold, radius: h / 2, sheen: 0.05 });
      const gx = q.x + h * 0.56, gy = q.y + h / 2;
      if (key === 'tb.faith') faithStar(g, gx, gy, h * 0.42); else if (blue) blueGem(g, gx, gy, h * 0.27, h * 0.38); else goldGem(g, gx, gy, h * 0.27, h * 0.38);
      t.setPosition(q.x + h + 4 * S, gy);
      return q.x;
    };
    let edge = B.w - pad;
    const lab = this.rm.getLab();
    if (lab) {   // a test fight shows only the currencies ticked in the laboratory
      const m = this.rm.getMeta(), on = lab.currencies;
      if (on.permits) edge = pill('tb.permits', edge, 'Letters', m.permits, false) - 10 * S;
      if (on.renown) edge = pill('tb.renown', edge, 'Renown', m.renown, false) - 10 * S;
      if (on.gems) edge = pill('tb.gems', edge, 'Gems', this.snap.gems, true) - 10 * S;
      if (on.gold) edge = pill('tb.gold', edge, 'Gold', run.gold, false) - 10 * S;
      if (on.faith) pill('tb.faith', edge, 'Guild Marks', m.gold, true);
      for (const [key, shown] of [['tb.permits', on.permits], ['tb.renown', on.renown], ['tb.gems', on.gems], ['tb.gold', on.gold], ['tb.faith', on.faith], ['tb.pot', false], ['tb.ess', false]] as const) if (!shown) this.hideText(key);
      return;
    }
    this.hideText('tb.permits');
    this.hideText('tb.renown');
    if (this.rm.shopEnabled()) edge = pill('tb.gems', edge, 'Gems', this.snap.runActive ? this.snap.gems : 0, true) - 10 * S;
    if (this.rm.shopEnabled() && this.snap.runActive) edge = pill('tb.pot', edge, 'Potions', this.rm.getFlow().getPotions(), false, `${this.rm.getFlow().getPotions()}/${this.rm.getFlow().config().potionMax}`) - 10 * S;
    if (!this.rm.cardsEnabled()) edge = pill('tb.ess', edge, 'Essence', this.snap.runActive ? this.snap.essence : run.essence, false) - 10 * S;
    if (this.rm.shopEnabled() && this.snap.runActive) edge = pill('tb.gold', edge, 'Gold', run.gold, false) - 10 * S;   // what the shop takes; unspent gold becomes Faith
    pill('tb.faith', edge, 'Guild Marks', this.rm.getMeta().gold, true);
  }

  /** Shop buffs running (director Nov 29): a small chip each in the room's top-left corner with the rooms left. */
  private drawBuffs(L: Layout, S: number): void {
    if (!this.snap.runActive || this.snap.runEnded || !this.rm.shopEnabled()) return;
    this.snap.buffs.forEach((b, i) => {
      const r = new Rect(L.roomArea.x + 8 * S, L.roomArea.y + 8 * S + i * 28 * S, 150 * S, 24 * S);
      plate(this.g, r, S, kHud.well, { edge: lin(0.55, 0.9, 0.55), radius: 5 * S, sheen: 0.04 });
      this.texts.centered(`bf${i}`, `${b.name} x${b.stacks}`, r, kBaseFontPx * 1.15 * S, lin(0.75, 1, 0.75));
    });
  }

  /** The boss's name and health along the top of the room, its next special's cast bar under it, and the reinforcement call-out. */
  private drawBossBar(L: Layout, S: number): void {
    const sim = this.sim();
    const boss = sim?.getUnits().find((u) => u.enemy && u.boss && !u.removed && (u.alive || sim.getState() === FightState.Running));
    if (!sim || !boss || !this.snap.runActive) return;
    const g = this.g;
    const R = L.roomArea;
    const w = R.w * 0.46, h = Math.max(12, 0.02 * R.h * (S + 0.5));
    const x = R.x + (R.w - w) / 2;
    const y = R.bottom() - 0.2 * R.h;   // low in the room, clear of the buttons and the boss's own sprite
    const name = (this.rm.enemyLabel(boss.name)) + (boss.phase > 1 ? `  -  Phase ${boss.phase}` : '');
    const frac = Math.max(0, Math.min(1, boss.hp / Math.max(1, sim.maxHp(boss))));
    this.texts.centered('boss.name', name, new Rect(x, y - h * 1.7, w, h * 1.6), kBaseFontPx * 1.5 * S, lin(1, 0.86, 0.5));
    box(g, new Rect(x - 2, y - 2, w + 4, h + 4), lin(0.02, 0.02, 0.03), 0.9);
    box(g, new Rect(x, y, w, h), lin(0.22, 0.05, 0.05), 1);
    if (frac > 0) box(g, new Rect(x, y, w * frac, h), lin(0.85, 0.12, 0.1), 1);
    for (const t of sim.config().bossReinforce?.hpThresholds ?? []) g.lineStyle(Math.max(1, S), lin(1, 0.9, 0.5), 0.9).lineBetween(x + w * t, y - 2, x + w * t, y + h + 2);   // where it calls its goblins
    outline(g, new Rect(x - 2, y - 2, w + 4, h + 4), lin(1, 0.82, 0.35), Math.max(1.5, 2 * S));
    // What it is doing: the special attack's name and a cast bar while one is winding up.
    const labels: Record<string, string> = { CrushingStrike: 'Crushing Strike', SweepingCleave: 'Sweeping Cleave', GraspingRoots: 'Grasping Roots', DragonsBreath: "Dragon's Breath", CallReinforcements: 'Calling reinforcements' };
    if (boss.name === 'AncientDragon') { labels.CrushingStrike = 'Bite'; labels.SweepingCleave = 'Claw Swipe'; }
    const line = new Rect(x, y + h + 3, w, h * 1.4);
    if (boss.alive && boss.castKind === CastKind.Ability && labels[boss.castAbility] && boss.castTotal > 0) {
      const done = Math.min(1, Math.max(0, 1 - boss.castLeft / boss.castTotal));
      const call = boss.castAbility === 'CallReinforcements';
      box(g, new Rect(x, y + h + 3, w, h * 0.55), lin(0.04, 0.03, 0.03), 0.9);
      box(g, new Rect(x, y + h + 3, w * done, h * 0.55), call ? lin(1, 0.85, 0.25) : lin(1, 0.45, 0.2), 1);
      this.texts.centered('boss.cast', labels[boss.castAbility], new Rect(x, y + h + 3 + h * 0.6, w, h * 1.3), kBaseFontPx * 1.2 * S, call ? lin(1, 0.9, 0.5) : lin(1, 0.6, 0.4));
    } else if (boss.alive && boss.callCount > 0 && sim.getTime() - boss.lastCallAt < 2.5) {
      this.texts.centered('boss.cast', 'Reinforcements!', line, kBaseFontPx * 1.4 * S, lin(1, 0.9, 0.5));
    }
    else if (boss.alive && boss.phase >= 3 && boss.dmgReductionLeft > 0) {
      this.texts.centered('boss.cast', `Shielded by the ${boss.name === 'AncientDragon' ? 'Hoard Brazier' : 'War Banner'} - break it!`, line, kBaseFontPx * 1.3 * S, lin(0.6, 0.85, 1));
    }
  }

  private drawButtons(L: Layout, S: number): void {
    const g = this.g;
    const btn = kHud.plum;
    const hov = (r: Rect): boolean => r.contains(this.mouse.x, this.mouse.y);
    this.frame(L.pause, btn, 1, hov(L.pause), this.ui.paused);
    const pcx = L.pause.x + L.pause.w / 2, pcy = L.pause.y + L.pause.h / 2;
    if (this.ui.paused) this.triangle(pcx, pcy, L.pause.h * 0.22, 1, kTextLight);
    else {
      const bw = L.pause.w * 0.13, bh = L.pause.h * 0.46;
      g.fillStyle(kTextLight, 1).fillRect(pcx - bw * 1.45, pcy - bh / 2, bw, bh).fillRect(pcx + bw * 0.45, pcy - bh / 2, bw, bh);
    }
    this.frame(L.speed, btn, 1, hov(L.speed), false);
    this.texts.centered('b.speed', `${this.ui.speedMultiplier()}x`, new Rect(L.speed.x, L.speed.y, L.speed.w * 0.72, L.speed.h), kBaseFontPx * 1.4 * S, kTextLight);
    this.triangle(L.speed.x + L.speed.w * 0.79, L.speed.y + L.speed.h / 2, L.speed.h * 0.11, 2, kTextLight);
    this.hit(L.pause, 1, () => this.ui.togglePause());
    this.hit(L.speed, 1, () => this.ui.cycleSpeed(this.opts.testing ? 4 : 3));
    if (this.buffsOff()) return;   // a test fight without buffs shows no buff buttons, chips or gauge at all (director, Dec 19)
    // Miracles and the gauge.
    const sim = this.sim();
    const gv = sim ? sim.getGauge().value() : 0;
    const gc = sim ? sim.getGauge().capacity() : 100;
    // The three group buffs on offer (director Dec 8): name, effect and duration on the left, the gauge cost on the right; tap to use.
    const slots = this.rm.buffSlots();
    slots.forEach((sl, k) => {
      const r = L.buffBtns[k];
      const d = sl.offer ? buffDef(sl.offer.id) : undefined;
      const can = sl.ready;
      this.frame(r, can ? kHud.plumLit : kHud.well, 1, can && hov(r), false);
      if (!sl.offer || !d) return;
      const accent = d.group === 'Offense' ? 0xffb13d : d.group === 'Defense' ? 0x69b8ff : 0x6df27f;
      icon(g, d.group === 'Offense' ? 'swords' : d.group === 'Defense' ? 'shield' : 'cross', r.x + r.w * 0.1, r.y + r.h / 2, r.h * 0.26, can ? accent : kHud.muted);
      const tc = can ? kTextLight : lin(0.5, 0.48, 0.52);
      this.texts.fit(`bf.n${k}`, `${d.name} (${buffTierName(sl.offer)})`, new Rect(r.x + r.w * 0.2, r.y + r.h * 0.06, r.w * 0.55, r.h * 0.44), kBaseFontPx * 1.3 * S, tc);
      this.texts.fit(`bf.e${k}`, buffLine(sl.offer), new Rect(r.x + r.w * 0.2, r.y + r.h * 0.5, r.w * 0.58, r.h * 0.44), kBaseFontPx * 1.1 * S, can ? lin(0.85, 0.85, 0.7) : lin(0.42, 0.4, 0.44));
      this.texts.centered(`bf.c${k}`, `${Math.ceil(sl.cost)}`, new Rect(r.x + r.w * 0.78, r.y, r.w * 0.2, r.h), kBaseFontPx * 1.6 * S, can ? kTextLight : lin(0.42, 0.4, 0.44));
      this.hit(r, 1, () => this.useBuff(k));
    });
    // The buffs running, with the rooms each has left.
    const running = this.rm.activeBuffs();
    for (let k = 0; k < kBuffMaxActive; ++k) {
      const b = running[k];
      if (!b) continue;
      const r = L.buffChips[k], d = buffDef(b.id);
      if (!d) continue;
      this.frame(r, 0x2d5a35, 1, false, true);
      this.texts.fit(`bc.${k}`, `${d.name}: ${b.left} room${b.left === 1 ? '' : 's'} left`, new Rect(r.x + r.w * 0.05, r.y, r.w * 0.9, r.h), kBaseFontPx * 1.1 * S, kTextLight);
    }
    // The vertical gauge beside the miracle column: winged top, fills from the bottom; under it, the current gauge value.
    const G = L.gauge;
    const wingS = G.w * 0.9;
    wing(g, G.x + G.w * 0.2, G.y - wingS * 0.1, wingS, -1);
    wing(g, G.right() - G.w * 0.2, G.y - wingS * 0.1, wingS, 1);
    plate(g, G, S, kHud.ink, { edge: kHud.gold, radius: G.w / 2, sheen: 0 });
    const f = gc > 0 ? Math.min(1, Math.max(0, gv / gc)) : 0;
    const inset = Math.max(2, 2.5 * S);
    const iw = G.w - 2 * inset, ih = G.h - 2 * inset;
    if (f > 0) {
      const fh = Math.max(iw, ih * f);
      g.fillStyle(0xf1dc8c, 1).fillRoundedRect(G.x + inset, G.bottom() - inset - fh, iw, fh, iw / 2);
      g.fillStyle(0xffffff, 0.3).fillRoundedRect(G.x + inset, G.bottom() - inset - fh, iw * 0.42, fh, iw * 0.2);
    }
    const nowS = performance.now() / 1000;
    const full = f >= 0.999;
    if (full && !this.gaugeWasFull) this.gaugeFlashAt = nowS;
    this.gaugeWasFull = full;
    if (full) {   // a pulsing halo while a miracle is ready at full charge, and an expanding ring the moment it fills
      const p = this.calm ? 0.7 : 0.5 + 0.5 * Math.sin(nowS * 5);
      g.lineStyle(Math.max(2, 3.5 * S), 0xfff2b0, 0.3 + 0.5 * p).strokeRoundedRect(G.x - 3 * S, G.y - 3 * S, G.w + 6 * S, G.h + 6 * S, G.w / 2 + 3 * S);
      const age = nowS - this.gaugeFlashAt;
      if (age < 0.6 && !this.calm) { const k = age / 0.6; g.lineStyle(Math.max(2, 4 * S) * (1 - k) + 1, 0xffffff, 1 - k).strokeRoundedRect(G.x - (3 + 34 * k) * S, G.y - (3 + 34 * k) * S, G.w + (6 + 68 * k) * S, G.h + (6 + 68 * k) * S, G.w / 2 + (3 + 34 * k) * S); }
    }
    this.texts.centered('b.gauge', `${Math.trunc(gv)}`, L.gaugeCount, kBaseFontPx * 1.5 * S, kTextLight);
  }

  private buffsOff(): boolean { return this.rm.getLab()?.features.buffs === false; }

  /** Tap or key on a buff card: use it, or say why not on the card's first line is not shown, so a short label over the party explains it. */
  private useBuff(slot: number): void {
    if (this.buffsOff()) return;
    const sl = this.rm.buffSlots()[slot];
    if (!sl || !sl.offer) return;
    if (!this.rm.useBuff(slot)) {
      const hero = this.party().find((u) => u.alive);
      if (hero && sl.reason) this.units.addLabel(hero.id, sl.reason, lin(0.85, 0.7, 0.7), 1.5);
      return;
    }
    const d = buffDef(sl.offer.id);
    const hero = this.party().find((u) => u.alive);
    if (hero && d) this.units.addLabel(hero.id, d.name, lin(1, 0.9, 0.4), 1.5);
  }

  // ------------------------------------------------------------------------------------------ rooms panel
  private drawRoomIcon(type: RoomType, crystal: boolean, R: Rect, a: number, S: number, key: string, silver = false, copper = false, reward?: Reward, elite = false): void {
    const g = this.g;
    const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
    const H = 0.3 * R.h;
    const th = Math.max(1, 0.12 * R.h);
    {
      if (reward !== undefined && (type === RoomType.Combat || type === RoomType.Elite || type === RoomType.Rest || type === RoomType.Shop)) {
        this.drawRewardIcon(reward, cx, cy, H, a, copper);   // the reward behind the door is what is shown; Elite rings it in red
        if (elite) g.lineStyle(th, lin(0.95, 0.15, 0.15), a).strokeCircle(cx, cy, 1.45 * H);
      } else switch (type) {
        case RoomType.Combat:
          g.lineStyle(th, lin(0.92, 0.92, 0.97), a).lineBetween(cx - H, cy - H, cx + H, cy + H).lineBetween(cx - H, cy + H, cx + H, cy - H);
          break;
        case RoomType.Elite:
          this.diamond(cx, cy, 1.15 * H, 1.4 * H, lin(0.95, 0.15, 0.15), a);
          g.fillStyle(lin(0.1, 0, 0), a).fillRect(cx - 0.5 * H, cy - 0.25 * H, 0.3 * H, 0.3 * H).fillRect(cx + 0.2 * H, cy - 0.25 * H, 0.3 * H, 0.3 * H);
          break;
        case RoomType.Treasure:
          g.fillStyle(silver ? lin(0.78, 0.82, 0.9) : copper ? lin(0.8, 0.45, 0.25) : lin(0.95, 0.72, 0.18), a).fillRect(cx - H, cy - 0.6 * H, 2 * H, 1.3 * H);
          g.fillStyle(lin(0.45, 0.25, 0.05), a).fillRect(cx - H, cy - 0.15 * H, 2 * H, 0.28 * H);
          g.fillStyle(silver ? lin(0.95, 0.97, 1) : lin(1, 0.95, 0.6), a).fillRect(cx - 0.18 * H, cy - 0.2 * H, 0.36 * H, 0.38 * H);
          break;
        case RoomType.Boss:
          this.diamond(cx, cy, 1.6 * H, 1.5 * H, lin(0.8, 0.1, 0.35), a);
          if (R.h >= 14 * S) this.texts.centered(key + 'i', 'B', new Rect(cx - H, cy - H, 2 * H, 2 * H), kBaseFontPx * 0.9 * S, 0xffffff, a, true);
          break;
        case RoomType.Exit:
          this.triangle(cx, cy, 1.2 * H, 0, lin(0.3, 0.95, 0.5), a);
          break;
        case RoomType.Shop:   // a gold coin: the goblin's shop
          g.fillStyle(lin(1, 0.82, 0.2), a).fillCircle(cx, cy, 0.85 * H);
          g.fillStyle(lin(0.72, 0.5, 0.08), a).fillCircle(cx, cy, 0.5 * H);
          break;
      }
    }
    if (crystal) {
      const rr = 0.26 * R.h;
      this.diamond(R.right() - rr * 0.9, R.y + rr * 1.15, rr, rr * 1.2, lin(0.35, 0.7, 1), a);
    }
  }

  /** Reward glyphs: gold coin, purple Essence gem (blue-green when it is a rank-up), steel shield for gear, green cross for recovery, brown stall for the shop. */
  private drawRewardIcon(reward: Reward, cx: number, cy: number, H: number, a: number, rank: boolean): void {
    const g = this.g;
    switch (reward) {
      case 'gold':
        g.fillStyle(lin(1, 0.82, 0.2), a).fillCircle(cx, cy, 0.9 * H);
        g.fillStyle(lin(0.72, 0.5, 0.08), a).fillCircle(cx, cy, 0.5 * H);
        break;
      case 'essence':
        this.diamond(cx, cy, 0.95 * H, 1.25 * H, rank ? lin(0.25, 0.8, 0.8) : lin(0.7, 0.35, 0.95), a);
        this.diamond(cx, cy, 0.4 * H, 0.55 * H, lin(0.95, 0.85, 1), a);
        break;
      case 'gear':
        g.fillStyle(lin(0.72, 0.76, 0.82), a).fillPoints([
          new Phaser.Geom.Point(cx - H, cy - H), new Phaser.Geom.Point(cx + H, cy - H), new Phaser.Geom.Point(cx + H, cy + 0.1 * H),
          new Phaser.Geom.Point(cx, cy + 1.2 * H), new Phaser.Geom.Point(cx - H, cy + 0.1 * H)], true);
        g.fillStyle(lin(0.35, 0.4, 0.5), a).fillRect(cx - 0.15 * H, cy - 0.8 * H, 0.3 * H, 1.5 * H);
        break;
      case 'recovery':
        g.fillStyle(lin(0.3, 0.85, 0.4), a).fillRect(cx - 0.35 * H, cy - H, 0.7 * H, 2 * H).fillRect(cx - H, cy - 0.35 * H, 2 * H, 0.7 * H);
        break;
      case 'shop':
        g.fillStyle(lin(0.6, 0.38, 0.15), a).fillRect(cx - H, cy - 0.3 * H, 2 * H, 1.1 * H);
        g.fillStyle(lin(0.9, 0.3, 0.25), a).fillRect(cx - 1.15 * H, cy - 0.9 * H, 2.3 * H, 0.6 * H);
        g.fillStyle(lin(1, 0.82, 0.2), a).fillCircle(cx, cy + 0.25 * H, 0.3 * H);
        break;
    }
  }

  private diamond(cx: number, cy: number, rx: number, ry: number, color: number, alpha = 1): void {
    this.g.fillStyle(color, alpha).fillPoints([
      new Phaser.Geom.Point(cx, cy - ry), new Phaser.Geom.Point(cx + rx, cy), new Phaser.Geom.Point(cx, cy + ry), new Phaser.Geom.Point(cx - rx, cy),
    ], true);
  }

  /** Beta: once a room is cleared its doors open, and each open doorway shows the type of room behind it (click it to go through). */
  private drawExitMarkers(S: number): void {
    if (!this.snap.runActive || this.snap.fightPending || this.rm.isTransitioning() || this.snap.exits.length === 0) return;
    for (const e of this.snap.exits) {
      const w = this.room.doorwayWorld(e.dir);
      const p = this.room.project(w.x, w.y, 70);
      const q = this.room.project(w.x + 100, w.y, 70);
      const pxPerUu = Math.abs(q.x - p.x) / 100;
      const side = Math.max(22 * S, Math.min(64 * S, 190 * pxPerUu));
      const R = new Rect(p.x - side / 2, p.y - side / 2, side, side);
      const hover = R.contains(this.mouse.x, this.mouse.y);
      plate(this.g, R, S, kHud.well, { edge: hover ? kHud.goldLit : kHud.gold, radius: 6 * S, sheen: 0.05 });
      this.drawRoomIcon(e.type, false, R, 1, S, `ex${e.dir}`, e.silver, e.copper, e.reward, e.elite);
      const dir = e.dir;
      this.hit(R, 2, () => { if (this.arrowOk(dir)) this.rm.moveDirection(dir); });
    }
  }

  /** Beta: the Rooms panel is gone. A small plate under the top bar says which room of the floor the party is in ("Room 3/8"). */
  private drawRoomIndicator(L: Layout, S: number): void {
    if (!this.snap.runActive || this.rm.getLab()) return;   // a test fight says "Test" in the floor plaque instead
    const R = L.roomIndicator;
    plate(this.g, R, S, kHud.well, { edge: kHud.steel, radius: 5 * S, sheen: 0 });
    const text = this.snap.boss ? 'Boss floor' : this.snap.roomsRequired > 0 ? `Room ${Math.max(1, this.snap.roomNumber)}/${this.snap.roomsRequired}` : 'Floor';
    this.texts.fit('rm.ind', text, new Rect(R.x + 6 * S, R.y, R.w - 12 * S, R.h), kBaseFontPx * 1.3 * S, lin(0.95, 0.85, 0.6));
  }

  // ------------------------------------------------------------------------------------------ arrows and Teleport
  private drawRoomControls(L: Layout, S: number): void {
    // Moving between rooms is by the doorway markers or the arrow keys / WASD; only Ascend is a button here. It shows under the crystal
    // once the floor can be left, and not before (director, Dec 19).
    if (!this.teleportOk() || this.snap.runEnded || this.overlayOpen || this.rm.shopOpen()) return;
    const crystal = this.rm.crystalInfo();
    const foot = crystal ? this.room.project(crystal.x, crystal.y, 0) : undefined;
    const w = 170 * S, h = 38 * S;
    const x = foot && foot.depth > 0 ? foot.x - w / 2 : L.roomArea.x + 0.5 * (L.roomArea.w - w);
    const y = foot && foot.depth > 0 ? foot.y + 14 * S : L.roomArea.bottom() - 54 * S;
    const T = new Rect(Math.min(Math.max(x, L.roomArea.x + 4 * S), L.roomArea.right() - w - 4 * S), Math.min(y, L.roomArea.bottom() - h - 4 * S), w, h);
    const hover = T.contains(this.mouse.x, this.mouse.y);
    plate(this.g, T, S, kHud.banner, { edge: hover ? kHud.goldLit : kHud.gold, inner: kHud.gold, radius: T.h * 0.3, sheen: 0.1 });
    const gx = T.x + 0.58 * T.h, gy = T.y + 0.5 * T.h;
    this.g.fillStyle(0x9d6bff, 0.3).fillCircle(gx, gy, 0.42 * T.h);
    blueGem(this.g, gx, gy, 0.23 * T.h, 0.33 * T.h);
    this.texts.centered('rc.tp', 'Ascend', new Rect(T.x + T.h, T.y, T.w - 1.2 * T.h, T.h), kBaseFontPx * 1.4 * S, kTextLight);
    this.hit(T, 3, () => { if (this.teleportOk()) this.rm.teleportUp(); });
  }

  // ------------------------------------------------------------------------------------------ hero info pop-up
  /** Hero info (director, Dec 9): a side panel over the right of the room, like the combat meter. It opens from the Heroes tab on the right
   *  edge (RunScene's HeroTabView) or a tap on a portrait, and stays open while the room is played; the tab, its X or Escape closes it.
   *  Tabs along its bottom switch between the heroes. */
  private heroInfoOpen = false;
  /** The side panel's tab, and the enemy shown on the Enemies one. */
  private infoTab: 'adventurers' | 'enemies' = 'adventurers';
  private infoEnemy = -1;
  /** The unit last tapped in the laboratory's room, marked while the panel is closed. */
  private marked: { sim: CombatSim; id: number } | undefined;
  private closeHeroInfo(): void { this.heroInfoOpen = false; this.marked = undefined; }
  /** In the laboratory the open panel steps aside while a unit is being dragged, so it does not cover the hexes. */
  panelAside(): boolean { return !!this.opts.inspect?.on() && !!this.placeSel?.down && this.placeSel.dragged; }
  /** True while the hero panel is on screen. */
  heroInfoShown(): boolean { return this.heroInfoOpen && this.snap.runActive; }
  /** Which side tab's panel is on screen. */
  sidePanel(): 'adventurers' | 'enemies' | undefined { return this.heroInfoShown() ? this.infoTab : undefined; }
  hideHeroInfo(): void { this.closeHeroInfo(); }
  toggleHeroInfo(tab: 'adventurers' | 'enemies' = 'adventurers'): void {
    if (this.heroInfoOpen && this.infoTab === tab) { this.closeHeroInfo(); return; }
    this.infoTab = tab;
    this.heroInfoOpen = true;
    this.sideDirty = true;
  }

  private drawHeroInfo(L: Layout, S: number): void {
    if (!this.heroInfoOpen || !this.snap.runActive) {
      this.heroInfoOpen = false;
      this.skillPanel = undefined;
      this.essLayout = undefined;
      return;
    }
    if (this.panelAside()) { this.skillPanel = undefined; this.essLayout = undefined; return; }
    this.hit(L.essence, 0.5, () => undefined);   // taps on the panel stay on the panel
    const tabH = 60 * S, tabGap = 4 * S;
    const P = new Rect(L.essence.x, L.essence.y, L.essence.w, L.essence.h - tabH - tabGap);
    const LP: Layout = { ...L, essence: P };
    const bottom = new Rect(P.x, P.bottom() + tabGap, P.w, tabH);
    if (this.infoTab === 'enemies') {
      this.drawEnemyPanel(P, S);
      this.drawEnemyTabs(bottom, S);
    } else {
      if (this.rm.cardsEnabled()) this.drawHeroPanel(LP, S); else this.drawEssence(LP, S);
      this.drawHeroTabs(bottom, S);
    }
    const R = new Rect(P.right() - 26 * S, P.y + 6 * S, 20 * S, 20 * S);
    const hover = R.contains(this.mouse.x, this.mouse.y);
    plate(this.gTop, R, S, kHud.well, { edge: hover ? kHud.goldLit : kHud.gold, radius: 5 * S, sheen: 0 });
    this.gTop.lineStyle(Math.max(1.5, 2 * S), 0xf1ece4, 1).lineBetween(R.x + 6 * S, R.y + 6 * S, R.right() - 6 * S, R.bottom() - 6 * S).lineBetween(R.x + 6 * S, R.bottom() - 6 * S, R.right() - 6 * S, R.y + 6 * S);
    this.hit(R, 4, () => this.closeHeroInfo());
  }

  /** One tab per hero along the bottom of the hero panel: the face, gold-edged on the hero shown, greyed when knocked out. */
  private drawHeroTabs(T: Rect, S: number): void {
    const party = this.side && this.side.valid ? this.side.party : [];
    const n = party.length;
    if (n === 0) return;
    const gap = 4 * S, w = (T.w - gap * (n - 1)) / n;
    party.forEach((m, i) => {
      const R = new Rect(T.x + i * (w + gap), T.y, w, T.h);
      const on = i === this.ui.selected;
      const hover = R.contains(this.mouse.x, this.mouse.y);
      plate(this.g, R, S, on ? kHud.banner : kHud.well, { edge: on ? kHud.goldLit : hover ? kHud.gold : kHud.steel, radius: 5 * S, sheen: on ? 0.08 : 0.02 });
      const fs = Math.min(R.h - 8 * S, R.w - 8 * S);
      const F = new Rect(R.x + (R.w - fs) / 2, R.y + (R.h - fs) / 2, fs, fs);
      if (!this.face(`ht${i}`, m.className, F, !m.alive)) this.texts.centered(`ht.l${i}`, displayName(m.className).slice(0, 1), F, fs * 0.6, kTextLight, 1, true);
      else this.hideText(`ht.l${i}`);
      this.hit(R, 3, () => { this.ui.select(i, n); this.sideDirty = true; });
    });
  }

  // ------------------------------------------------------------------------------------------ Essence menu
  private refreshSidebar(dt: number): void {
    this.sideTimer -= dt;
    if (!this.sideDirty && this.sideTimer > 0) return;
    this.sideDirty = false;
    this.sideTimer = 0.25;
    let s = this.rm.getSidebarSnapshot(this.ui.selected);
    if (!s.valid && this.ui.selected !== 0) {
      s = this.rm.getSidebarSnapshot(0);
      if (s.valid) this.ui.selected = 0;
    }
    this.side = s;
    this.previewCost = [];
    this.previewBought = [];
    const amount = amountValue(this.ui.amountMode);
    for (const row of s.rows) {
      let cost = row.nextCost;
      let bought = row.canBuy ? 1 : 0;
      if (row.canBuy && amount !== 1) {
        const p = this.rm.previewBuy(s.characterIndex, row.stat, amount);
        if (p.bought > 0) { cost = p.spent; bought = p.bought; }
      }
      if (amount > 1 && bought < amount && (row.maxRank <= 0 || row.rank < row.maxRank)) {   // can't afford the full selection: still show its full price
        const p = this.rm.previewBuy(s.characterIndex, row.stat, amount, 1e18);
        if (p.bought > 0) cost = p.spent;
      }
      this.previewCost.push(cost);
      this.previewBought.push(bought);
    }
  }

  private drawEssence(L: Layout, S: number): void {
    const side = this.side;
    const ok = !!side && side.valid;
    this.panel(L.essence, ok ? `Essence: ${formatCount(side.essence)}` : 'Essence');
    if (!ok) {
      this.texts.centered('es.none', 'No run', L.essence, kBaseFontPx * 0.95 * S, lin(0.5, 0.48, 0.46), 0.6);
      return;
    }
    if (this.essFor !== side.characterIndex) { this.essFor = side.characterIndex; this.essScroll = 0; }   // each hero starts at the top
    const E = computeEssenceLayout(L.essence, side.rows.length, S, this.essScroll);
    this.essScroll = E.first;
    this.essLayout = E;
    const member = side.party[side.characterIndex];
    const cls = member ? member.className : side.characterName;
    const col = classColor(cls);
    plate(this.g, E.portrait, S, lin(col[0] * 0.28, col[1] * 0.28, col[2] * 0.28), { edge: kHud.gold, radius: 5 * S, sheen: 0 });
    const faceInset = Math.max(2, 2.5 * S);
    if (this.face('essence', cls, new Rect(E.portrait.x + faceInset, E.portrait.y + faceInset, E.portrait.w - 2 * faceInset, E.portrait.h - 2 * faceInset), false)) {
      this.texts.centered('es.init', '', E.portrait, 1, kTextLight);
    } else this.texts.centered('es.init', cls.slice(0, 1).toUpperCase(), E.portrait, kBaseFontPx * 1.9 * S, lin(col[0], col[1], col[2]), 1, true);
    this.texts.fit('es.name', displayName(side.characterName), E.nameText, kBaseFontPx * 1.9 * S, kTextLight);
    const basic = characterById(cls)?.Class;   // a roster hero's unit is named by its id: show its class, not its name again
    this.texts.fit('es.class', basic ? heroLabel(basic) : displayName(cls), E.classText, kBaseFontPx * 1.3 * S, lin(1, 0.55, 0.3));
    plate(this.g, E.gearSlot, S, kHud.well, { edge: kHud.steel, radius: 4 * S, sheen: 0 });
    const gearText = (n: string, lv: number, drops: number): string => (drops > 0 ? `${n} ${lv} (+${drops})` : `${n} ${lv}`);
    const gh = 0.5 * E.gearSlot.h, gi = Math.min(gh * 0.3, 10 * S), gx = E.gearSlot.x + 5 * S + gi;
    icon(this.g, 'sword', gx, E.gearSlot.y + gh / 2, gi);
    icon(this.g, 'shield', gx, E.gearSlot.y + gh * 1.5, gi);
    const half = new Rect(gx + gi + 4 * S, E.gearSlot.y, E.gearSlot.right() - (gx + gi + 8 * S), gh);
    this.texts.fit('es.w', gearText('Weapon', side.weaponLevel, side.weaponDrops), half, kBaseFontPx * 1.05 * S, kTextLight);
    this.texts.fit('es.a', gearText('Armor', side.armorLevel, side.armorDrops), new Rect(half.x, half.y + half.h, half.w, half.h), kBaseFontPx * 1.05 * S, kTextLight);
    for (let k = 0; k < E.rows.length && E.first + k < side.rows.length; ++k) {
      const i = E.first + k;   // the stat; k is its place on screen (text keys follow the place)
      const R = E.rows[k];
      const row = side.rows[i];
      plate(this.g, R.row, S, kHud.well, { edge: 0x5d4530, radius: 3 * S, sheen: 0.025 });
      if (i === this.flashRow && this.flashAge < 0.45) {
        const a = 0.45 * (1 - this.flashAge / 0.45);
        box(this.g, R.row, this.flashRefused ? lin(1, 0.15, 0.1) : lin(0.3, 1, 0.4), a);
      }
      const max = row.maxRank > 0 && row.rank >= row.maxRank;
      const rs = Math.min(R.row.h * 0.27, 13 * S);
      const ix = R.row.x + 6 * S + rs;
      icon(this.g, statIcon(row.stat), ix, R.row.y + R.row.h / 2, rs);
      const tx = ix + rs + 6 * S;
      const value = row.showValue ? formatValueChange(row.valueNow, row.valueNext) : formatBonusChange(row.currentBonus, row.nextBonus, row.unit);
      this.textPair(`es.n${k}`, statDisplayName(row.stat), kBaseFontPx * 1.3 * S, kTextLight, `es.v${k}`, value, kBaseFontPx * 1.2 * S, kHud.goldLit,
        tx, R.button.x - 5 * S, R.name.y, R.name.h, R.values.x + 16 * S);
      this.textPair(`es.r${k}`, `Rank ${row.rank}/${row.maxRank}`, kBaseFontPx * 1.05 * S, lin(0.75, 0.73, 0.7), `es.x${k}`, !row.canBuy && !max ? row.reason : '',
        kBaseFontPx * 0.95 * S, lin(0.95, 0.5, 0.45), tx, R.row.right() - 5 * S, R.rank.y, R.rank.h, tx);
      const want = amountValue(this.ui.amountMode);
      const full = want < 0 || (this.previewBought[i] ?? 0) >= want;
      const on = row.canBuy && full;
      const hover = on && R.button.contains(this.mouse.x, this.mouse.y);
      plate(this.g, R.button, S, on ? 0x7a5a24 : kHud.steel, { edge: on ? (hover ? kHud.goldLit : kHud.gold) : 0x6a6370, radius: 3 * S, sheen: on ? 0.16 : 0.08 });
      const cost = this.previewCost[i] ?? row.nextCost;
      const bought = on && want < 0 ? this.previewBought[i] ?? 0 : 0;   // the count only matters for Max; x1/x10/x100 already say it
      const label = formatBuyButton(max, cost, bought);
      const ic = max ? 0 : 0.38 * R.button.h;
      const t = this.texts.at(`es.b${k}`, label, 0, 0, kBaseFontPx * 1.45 * S, on ? lin(1, 0.97, 0.88) : kTextDim, 0, 0.5);
      const maxW = R.button.w - 10 * S;
      const gap = max ? 0 : 7 * S;
      const scale = Math.min(t.width + ic + gap > maxW ? maxW / (t.width + ic + gap) : 1, fitScale(t, maxW, R.button.h - 4 * S));
      t.setScale(scale);
      const total = t.width * scale + ic + gap;
      const x0 = R.button.x + (R.button.w - total) / 2;
      if (!max) goldGem(this.g, x0 + ic / 2, R.button.y + R.button.h / 2, ic * 0.48, ic * 0.68);
      t.setPosition(x0 + ic + gap, R.button.y + R.button.h / 2);
      const stat = row.stat;
      if (on) this.hit(R.button, 1, () => { this.essPress = { stat, y0: this.mouse.y, scroll0: this.essScroll, moved: false }; });   // buys on release (a swipe is not a tap)
    }
    if (E.maxFirst > 0) {   // more stats than fit: swipe or wheel to scroll; arrows show which way there is more (like the Temple's)
      const aw = 30 * S, ah = 18 * S;   // small, and straddling the menu's edges so they sit mostly in the gaps, clear of the row text
      const pill = (up: boolean, on: boolean): void => {
        const R = new Rect(E.viewport.x + (E.viewport.w - aw) / 2, up ? E.viewport.y - ah * 0.6 : E.viewport.bottom() - ah * 0.4, aw, ah);
        plate(this.gTop, R, S, 0x180b26, { edge: R.contains(this.mouse.x, this.mouse.y) ? kHud.goldLit : kHud.gold, radius: ah / 2, sheen: 0 });
        const cx = R.x + R.w / 2, cy = R.y + R.h / 2, w = ah * 0.34, h = ah * 0.16, d = up ? -1 : 1;
        this.gTop.lineStyle(Math.max(1.5, 2 * S), kHud.goldLit, 1);
        for (const o of [-0.2, 0.2]) {   // a double chevron
          const y = cy + o * ah;
          this.gTop.lineBetween(cx - w, y - d * h, cx, y + d * h).lineBetween(cx, y + d * h, cx + w, y - d * h);
        }
        if (on) this.hit(R, 3, () => this.essenceArrow(up ? -1 : 1));
      };
      if (E.first > 0) pill(true, true);
      if (E.first < E.maxFirst) pill(false, true);
    }
    this.hit(E.viewport, 0, () => { this.essPress = { stat: undefined, y0: this.mouse.y, scroll0: this.essScroll, moved: false }; });
    for (let i = 0; i < 4; ++i) {
      const B = E.amount[i];
      const active = i === this.ui.amountMode;
      const hover = B.contains(this.mouse.x, this.mouse.y);
      plate(this.g, B, S, active ? kHud.goldBtn : kHud.plum, { edge: active || hover ? kHud.goldLit : kHud.bronze, radius: 5 * S, sheen: active ? 0.2 : 0.08 });
      this.texts.centered(`es.am${i}`, amountLabel(i), B, kBaseFontPx * 1.4 * S, active ? 0x2a1a08 : kTextLight);
      this.hit(B, 1, () => { this.ui.amountMode = i; this.sideDirty = true; });
    }
  }


  // ------------------------------------------------------------------------------------------ hero panel and card picks (roguelite cards)
  private static readonly kRarityColor: Record<CardRarity, number> = { common: lin(0.82, 0.82, 0.88), rare: lin(0.45, 0.72, 1), epic: lin(0.88, 0.55, 1) };

  /** Wrapped text at (x, y): returns its height. */
  private wrap(key: string, text: string, x: number, y: number, w: number, px: number, color: number, bold = false): number {
    const t = this.texts.at(key, text, x, y, px, color, 0, 0, 1, bold);
    if (t.style.wordWrapWidth !== w) t.setWordWrapWidth(w, true);
    return t.height;
  }
  private hideText(key: string): void { this.texts.at(key, '', -9999, -9999, 1, 0); }

  // ------------------------------------------------------------------------------------------ inspecting units (the laboratory)
  /** A tap on a unit in the room selects it: it is marked and the panel's tabs open on it, but a closed panel stays closed. */
  selectUnit(id: number): void {
    const sim = this.sim(), u = sim?.getUnit(id);
    if (!sim || !u || !this.opts.inspect?.on()) return;
    if (u.enemy) {
      this.infoTab = 'enemies';
      this.infoEnemy = id;
    } else {
      const party = this.side?.party ?? [];
      const i = party.findIndex((m) => m.className === u.name);
      if (i < 0) return;
      this.infoTab = 'adventurers';
      this.ui.select(i, party.length);
    }
    this.marked = { sim, id };
    this.sideDirty = true;
  }

  /** A tap on empty ground drops the mark, unless it is setting down a unit that was picked up. */
  clearMark(): void { if (!this.placeSel) this.marked = undefined; }

  private enemyUnits(): { id: number; alive: boolean }[] {
    return (this.sim()?.getUnits() ?? []).filter((u) => u.enemy && !u.removed && !u.summon);
  }

  /** The unit to mark in the room: the one the side panel shows, or with the panel closed the one last tapped. */
  private shownUnit(): number | undefined {
    if (!this.opts.inspect?.on()) return undefined;
    if (!this.heroInfoShown()) return this.marked && this.marked.sim === this.sim() ? this.marked.id : undefined;
    if (this.infoTab === 'enemies') return this.infoEnemy;
    const name = this.side?.party[this.ui.selected]?.className;
    return this.sim()?.getUnits().find((u) => !u.enemy && !u.summon && u.name === name)?.id;
  }

  /** A gold ring at the shown unit's feet and a marker over its head. */
  private drawSelection(S: number): void {
    const id = this.shownUnit(), sim = this.sim();
    const u = id === undefined ? undefined : sim?.getUnit(id);
    if (!sim || !u || !u.alive || u.removed) return;
    const p = this.units.worldPos(u);
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 160);
    const ring = (r: number): Phaser.Geom.Point[] => Array.from({ length: 33 }, (_, k) => {
      const q = this.room.project(p.x + r * Math.cos((2 * Math.PI * k) / 32), p.y + r * Math.sin((2 * Math.PI * k) / 32), 1);
      return new Phaser.Geom.Point(q.x, q.y);
    });
    this.gGridHi.fillStyle(0xffd84a, 0.22).fillPoints(ring(kHexSize * 0.95), true);
    this.gGridHi.lineStyle(Math.max(3, 5 * S), 0xffd84a, pulse).strokePoints(ring(kHexSize * 0.95), false);
    this.gGridHi.lineStyle(Math.max(1, 2 * S), 0xffffff, pulse).strokePoints(ring(kHexSize * 0.75), false);
    const box = this.units.boundsOf(sim, u.id);
    if (!box) return;
    const x = box.x + box.width / 2, y = box.y + box.height * 0.04 - 4 * S + 3 * S * Math.sin(performance.now() / 220), w = 13 * S;
    this.gTop.fillStyle(0xffd84a, 1).fillTriangle(x - w, y - w * 1.2, x + w, y - w * 1.2, x, y);
    this.gTop.lineStyle(Math.max(1.5, 2 * S), 0x2a1a05, 1).strokeTriangle(x - w, y - w * 1.2, x + w, y - w * 1.2, x, y);
  }

  /** An enemy's still picture in `r`; false until its sprite is in the room. */
  private enemyFace(slot: string, id: number, r: Rect, dead: boolean): boolean {
    const sim = this.sim();
    const f = sim ? this.units.frameOf(sim, id) : undefined;
    if (!f) return false;
    let im = this.faces.get(slot);
    if (!im) {
      im = this.scene.add.image(0, 0, f.key, f.frame).setDepth(510);
      this.faces.set(slot, im);
    }
    const k = Math.min(r.w / f.width, r.h / f.height);
    im.setTexture(f.key, f.frame).setOrigin(0.5, 0.5).setPosition(r.x + r.w / 2, r.y + r.h / 2).setDisplaySize(f.width * k, f.height * k).setVisible(true);
    if (dead) im.setTint(0x55505c); else im.clearTint();
    this.facesUsed.add(slot);
    return true;
  }

  /** One square portrait per enemy along the bottom of the panel, gold-edged on the one shown, greyed when dead. */
  private drawEnemyTabs(T: Rect, S: number): void {
    const enemies = this.enemyUnits();
    if (enemies.length === 0) return;
    const gap = 4 * S, s = Math.min(T.h, (T.w - gap * (enemies.length - 1)) / enemies.length);
    enemies.forEach((e, i) => {
      const R = new Rect(T.x + i * (s + gap), T.y, s, s);
      const on = e.id === this.infoEnemy;
      plate(this.g, R, S, on ? kHud.banner : kHud.well, { edge: on ? kHud.goldLit : R.contains(this.mouse.x, this.mouse.y) ? kHud.gold : kHud.steel, radius: 5 * S, sheen: on ? 0.08 : 0.02 });
      if (on) this.g.lineStyle(Math.max(2, 3 * S), 0xffd84a, 1).strokeRect(R.x + 1, R.y + 1, R.w - 2, R.h - 2);
      this.enemyFace(`en.t${i}`, e.id, new Rect(R.x + 3 * S, R.y + 3 * S, R.w - 6 * S, R.h - 6 * S), !e.alive);
      this.hit(R, 3, () => { this.infoEnemy = e.id; this.sideDirty = true; });
    });
  }

  /** A unit's numbers in two columns from `y` down; returns the y under them. */
  private drawStats(sheet: UnitSheet, x: number, y: number, w: number, S: number): number {
    const n = (v: number): string => String(Math.round(v * 100) / 100);
    const lines = [`Health ${sheet.hp} / ${sheet.maxHp}`, `Attack damage ${n(sheet.damage)}`, `Attack speed ${n(sheet.attackSpeed)}`,
      `Range ${sheet.rangeHexes} ${sheet.rangeHexes === 1 ? 'hex' : 'hexes'}`, `Movement speed ${n(sheet.moveSpeed)}`, sheet.level];
    const lh = 20 * S, h = 3 * lh + 8 * S;
    plate(this.g, new Rect(x, y, w, h), S, kHud.well, { edge: 0x5d4530, radius: 3 * S, sheen: 0.025 });
    lines.forEach((t, i) => this.texts.fit(`st.${i}`, t, new Rect(x + 8 * S + (i % 2) * (w / 2), y + 4 * S + Math.floor(i / 2) * lh, w / 2 - 12 * S, lh), kBaseFontPx * 1.05 * S, kTextLight));
    return y + h + 6 * S;
  }

  /** The Enemies tab: who it is, its numbers, abilities and behavior, and (in preparation) the behavior buttons. */
  private drawEnemyPanel(P: Rect, S: number): void {
    this.panel(P, 'Enemies');
    this.skillPanel = undefined;
    this.essLayout = undefined;
    const enemies = this.enemyUnits();
    if (!enemies.some((e) => e.id === this.infoEnemy)) this.infoEnemy = enemies[0]?.id ?? -1;
    const lab = this.opts.inspect?.on() === true;
    const sheet = lab ? this.opts.inspect!.sheet(this.infoEnemy) : this.opts.party?.sheet(this.infoEnemy);
    if (!sheet) { this.texts.centered('en.none', 'No enemies', P, kBaseFontPx * 1.1 * S, kTextDim); return; }
    const E = computeEssenceLayout(P, 0, S, 0);
    plate(this.g, E.portrait, S, kHud.well, { edge: kHud.gold, radius: 5 * S, sheen: 0 });
    this.enemyFace('en.face', sheet.id, new Rect(E.portrait.x + 3 * S, E.portrait.y + 3 * S, E.portrait.w - 6 * S, E.portrait.h - 6 * S), sheet.hp <= 0);
    const tw = E.gearSlot.right() - E.nameText.x;
    this.texts.fit('en.name', sheet.name, new Rect(E.nameText.x, E.nameText.y, tw, E.nameText.h), kBaseFontPx * 1.9 * S, kTextLight);
    this.texts.fit('en.class', sheet.classification, new Rect(E.classText.x, E.classText.y, tw, E.classText.h), kBaseFontPx * 1.3 * S, lin(1, 0.55, 0.3));
    const x = E.portrait.x, w = E.gearSlot.right() - E.portrait.x;
    let y = this.drawStats(sheet, x, E.portrait.bottom() + 8 * S, w, S);

    // The behavior buttons sit at the foot, so they never scroll out of reach.
    // In the game the enemies' behaviors are rolled for each fight and only shown; the pickers belong to the laboratory.
    let foot = P.bottom() - 8 * S;
    if (lab) {
      const canPick = this.rm.isPlacing();
      const bh = 30 * S, gap = 6 * S;
      const bottom = P.bottom() - 12 * S - (bh + gap);   // the "all enemies" button sits under the choices
      foot = this.behaviorButtons('en', sheet, x, bottom, w, S);
      const all = new Rect(x, bottom, w, bh);
      plate(this.g, all, S, kHud.well, { edge: canPick && all.contains(this.mouse.x, this.mouse.y) ? kHud.goldLit : kHud.gold, radius: 4 * S, sheen: 0.04 });
      this.texts.centered('en.all', 'Randomize all enemies', all, kBaseFontPx * 1.15 * S, canPick ? kTextLight : kTextDim);
      if (canPick) this.hit(all, 3, () => this.opts.inspect!.randomize());
    }

    const limit = foot - 28 * S;
    const px = kBaseFontPx * 1.0 * S, hpx = kBaseFontPx * 1.2 * S, hh = hpx * 1.5;
    const t = sheet.behaviors[0];
    const entries = [
      { head: t ? `Behavior  ·  ${t.name}` : 'Behavior  ·  Default', text: `${t ? t.text : 'Goes for the nearest hero.'}${this.keepsTarget(sheet.behaviors)}`, icon: t?.icon },
      ...sheet.skills.map((s) => ({ head: `${s.name}  ·  ${s.kind === 'attack' ? 'Attack' : s.kind === 'ability' ? 'Ability' : 'Passive'}`, text: s.text, icon: undefined as string | undefined })),
    ];
    for (let i = 0; i < entries.length; ++i) {
      const e = entries[i];
      const left = x + 8 * S + (e.icon ? 34 * S : 0), iw = x + w - 8 * S - left;
      if (y + hh + 8 * S > limit) break;
      this.texts.fit(`en.h${i}`, e.head, new Rect(left, y + 4 * S, iw, hh), hpx, e.icon ? kHud.goldLit : kTextLight);
      const th = e.text === '' ? 0 : this.wrap(`en.x${i}`, e.text, left, y + 4 * S + hh, iw, px, kTextDim);
      const total = 4 * S + hh + th + 6 * S;
      plate(this.g, new Rect(x, y, w, total), S, kHud.well, { edge: e.icon ? kHud.gold : 0x5d4530, radius: 3 * S, sheen: 0.025 });
      if (e.icon) tacticIcon(this.gTop, e.icon, x + 22 * S, y + 22 * S, 15 * S);
      y += total + 6 * S;
    }
  }

  /** What a behavior's text ends with: whether this unit can leave a living target. */
  private keepsTarget(equipped: readonly { id: string }[]): string {
    const features = (this.rm.getLab() ?? this.rm.getLiveRules())?.features;
    const switches = equipped.some((e) => {
      const t = kTactics.get(e.id);
      return !!t?.reassess && (features?.reassess === true || (features?.movementTactics === true && t.channels.includes('position')));
    });
    const positionOnly = equipped.length > 0 && equipped.every((t) => !kTactics.get(t.id)?.channels.includes('target'));
    return switches || positionOnly ? '' : ' It keeps that target until it dies.';
  }

  /** The behavior tile under the pointer: a press that stays still shows its text after a moment, one that moves drags the tile. */
  private tileDrag: { cls: string; id: string; since: number; x: number; y: number; grab: number; moved: boolean; to: number; learn?: boolean } | undefined;
  /** Where each tile is drawn, so a tile slides to its place instead of jumping. */
  private tileY = new Map<string, number>();
  private tileClock = 0;
  /** Where the column was last drawn: its top, the tile spacing and the tile count, so a drop is read from the pointer itself, not from the last frame. */
  private tileGeo: { cls: string; top: number; step: number; n: number } | undefined;

  /** The party's behavior column (director Dec 21): one tile per behavior. A tile is dragged up and down and the others slide aside, switching
   *  places as it passes. The tiles above 'Default' are the active ones; the first open slots of them are used, top to bottom. A header over
   *  the column shows the icons in use; pressing and holding a tile without moving explains it. Returns the top of the header. */
  private behaviorColumn(cls: string, sheet: UnitSheet, x: number, bottom: number, w: number, S: number): number {
    const col = this.opts.party!.column(cls);
    const canPick = this.rm.behaviorsEditable();
    const th = 32 * S, gap = 3 * S, step = th + gap;
    // Open picks (rank brought more behaviors than the hero knows): the ones it could learn sit under the column, a tap learns one.
    const learnIds = col.learn.pending > 0 && canPick ? col.learn.options.slice(0, 4) : [];   // four at most, so the column keeps its room
    const lh = 26 * S, lstep = lh + gap, learnH = learnIds.length ? 22 * S + learnIds.length * lstep + 6 * S : 0;
    const colBottom = bottom - learnH;
    const top = colBottom - col.order.length * step;
    this.tileGeo = { cls, top, step, n: col.order.length };
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - this.tileClock) / 1000));
    this.tileClock = now;
    const ease = 1 - Math.exp(-dt * 20);
    const drag = this.tileDrag?.cls === cls ? this.tileDrag : undefined;
    const dragging = !!drag && drag.moved && canPick && col.order.includes(drag.id);
    // The order as shown: the dragged tile sits at the slot its centre is over.
    let shown = col.order;
    if (dragging) {
      const rest = col.order.filter((id) => id !== drag!.id);
      drag!.to = Math.max(0, Math.min(rest.length, Math.round((this.mouse.y - drag!.grab - top) / step)));
      shown = [...rest.slice(0, drag!.to), drag!.id, ...rest.slice(drag!.to)];
    }
    const defaultAt = shown.indexOf('default');
    let held: { id: string; rect: Rect } | undefined;
    const rects: { id: string; i: number; R: Rect }[] = [];
    shown.forEach((id, i) => {
      const goal = top + i * step;
      const isDragged = dragging && id === drag!.id;
      let yy = this.tileY.get(id) ?? goal;
      if (isDragged) yy = Math.max(top, Math.min(top + (shown.length - 1) * step, this.mouse.y - drag!.grab));
      else yy += (goal - yy) * ease;
      this.tileY.set(id, yy);
      rects.push({ id, i, R: new Rect(x, yy, w, th) });
    });
    // The dragged tile is drawn last, over the others.
    rects.sort((a, b) => Number(dragging && a.id === drag!.id) - Number(dragging && b.id === drag!.id));
    for (const { id, i, R } of rects) {
      const isDefault = id === 'default';
      const tactic = kTactics.get(id);
      const active = !isDefault && i < defaultAt && i < col.slots;
      const off = !isDefault && !active;   // under 'Default', or above it beyond the open slots
      const lifted = dragging && id === drag!.id;
      plate(this.g, R, S, active ? kHud.banner : kHud.well, { edge: lifted || active ? kHud.goldLit : isDefault ? kHud.gold : kHud.steel, radius: 4 * S, sheen: active ? 0.1 : 0.02 });
      const label = isDefault ? 'Default' : tactic?.name ?? id;
      const lx = R.x + 8 * S + (tactic ? 28 * S : 0);
      if (tactic) tacticIcon(this.gTop, tactic.icon, R.x + 22 * S, R.y + R.h / 2, 11 * S, off ? 0.45 : 1);
      this.texts.fit(`bc.n.${id}`, active ? `${i + 1} · ${label}` : label, new Rect(lx, R.y, R.w - (lx - R.x) - 28 * S, R.h), kBaseFontPx * 1.1 * S, active ? kHud.goldLit : off ? kTextDim : kTextLight);
      if (canPick) {   // a grip on the right says the tile can be moved
        this.gTop.lineStyle(Math.max(1.5, 1.8 * S), lifted ? kHud.goldLit : 0x7b6f86, 1);
        for (const o of [-4, 0, 4]) this.gTop.lineBetween(R.right() - 22 * S, R.y + R.h / 2 + o * S, R.right() - 10 * S, R.y + R.h / 2 + o * S);
      }
      if (!dragging) this.hit(R, 3, () => { this.tileDrag = { cls, id, since: performance.now(), x: this.mouse.x, y: this.mouse.y, grab: this.mouse.y - R.y, moved: false, to: i }; });
      if (this.tileDrag?.id === id && this.tileDrag.cls === cls) held = { id, rect: R };
    }
    if (learnIds.length) {
      const ly = colBottom + 4 * S;
      this.texts.fit('bc.learn', `Learn a behavior · ${col.learn.pending} ${col.learn.pending === 1 ? 'pick' : 'picks'} open`, new Rect(x + 4 * S, ly, w - 8 * S, 20 * S), kBaseFontPx * 1.1 * S, kHud.goldLit);
      learnIds.forEach((id, i) => {
        const R = new Rect(x, ly + 22 * S + i * lstep, w, lh), tactic = kTactics.get(id);
        plate(this.g, R, S, kHud.well, { edge: kHud.steel, radius: 4 * S, sheen: 0.02, });
        if (tactic) tacticIcon(this.gTop, tactic.icon, R.x + 18 * S, R.y + R.h / 2, 9 * S, 0.8);
        this.texts.fit(`bc.l.${id}`, tactic?.name ?? id, new Rect(R.x + 34 * S, R.y, R.w - 44 * S, R.h), kBaseFontPx * 1.0 * S, kTextLight);
        this.hit(R, 3, () => { this.tileDrag = { cls, id, since: performance.now(), x: this.mouse.x, y: this.mouse.y, grab: 0, moved: false, to: 0, learn: true }; });
        if (this.tileDrag?.id === id && this.tileDrag.cls === cls) held = { id, rect: R };
      });
    } else this.hideText('bc.learn');
    // The header: the icons of the behaviors in use, no explanation.
    const hy = top - 30 * S;
    this.texts.fit('bc.head', `Behavior · ${col.rank} rank, ${col.slots} ${col.slots === 1 ? 'slot' : 'slots'}${canPick ? '' : ' (set between fights)'}`, new Rect(x + 4 * S, hy, w * 0.78, 26 * S), kBaseFontPx * 1.3 * S, kTextLight);
    const inUse = shown.slice(0, Math.max(0, defaultAt)).slice(0, col.slots).flatMap((id) => { const k = kTactics.get(id); return k ? [k] : []; });
    if (inUse.length === 0) this.texts.fit('bc.none', 'Default', new Rect(x + w - 70 * S, hy, 66 * S, 26 * S), kBaseFontPx * 1.1 * S, kTextDim);
    else this.hideText('bc.none');
    inUse.forEach((b, i) => tacticIcon(this.gTop, b.icon, x + w - 14 * S - i * 28 * S, hy + 13 * S, 11 * S));
    // Press and hold (a mouse button or a finger) without moving explains the tile.
    const hold = this.tileDrag;
    if (hold && held && !hold.moved && performance.now() - hold.since > 450) {
      const tactic = kTactics.get(held.id);
      const text = held.id === 'default' ? 'Picks targets as its class normally does. Behaviors under this tile are switched off.' : tactic?.text ?? '';
      const name = held.id === 'default' ? 'Default' : tactic?.name ?? held.id;
      const px = kBaseFontPx * 1.0 * S, tw = 280 * S;
      // Beside the panel, over the room, so no tile's text shows through it.
      const tx = Math.max(4 * S, x - 14 * S - tw);
      const body = this.wrap('bc.tip', text, tx + 10 * S, -9999, tw - 20 * S, px, kTextLight);
      const th2 = 36 * S + body, ty = Math.max(70 * S, Math.min(held.rect.y, bottom - th2));
      plate(this.gTop, new Rect(tx, ty, tw, th2), S, 0x120a1c, { edge: kHud.goldLit, radius: 5 * S, sheen: 0.05 });
      this.texts.fit('bc.tipn', name, new Rect(tx + 10 * S, ty + 4 * S, tw - 20 * S, 24 * S), kBaseFontPx * 1.2 * S, kHud.goldLit);
      this.wrap('bc.tip', text, tx + 10 * S, ty + 30 * S, tw - 20 * S, px, kTextLight);
    } else { this.hideText('bc.tip'); this.hideText('bc.tipn'); }
    return hy;
  }

  private hasSignature(cls: string, signature: string): boolean {
    const lab = this.rm.getLab();
    return !!lab && labSignatureIds(lab, cls).has(signature);
  }
  /** One button per behavior a unit's side can have, two to a row and ending at `bottom`, under a line saying whether they can be
   *  changed now; returns the top of the buttons. */
  private behaviorButtons(key: 'en' | 'hp', sheet: UnitSheet, x: number, bottom: number, w: number, S: number): number {
    const other = sheet.enemy ? 'hero' : 'enemy';
    const choices: [string, string][] = [['', 'Default'], ...[...kTactics.values()].filter((t) => t.side !== other && (t.signature === '' || this.hasSignature(sheet.key, t.signature))).map((t): [string, string] => [t.id, t.name])];
    const bh = 30 * S, gap = 6 * S, bw = (w - gap) / 2;
    const top = bottom - Math.ceil(choices.length / 2) * (bh + gap);
    const canPick = this.rm.isPlacing();
    const slotted = sheet.behaviors.map((t) => t.id);
    const lab = this.opts.inspect?.on() === true;
    const stacking = !sheet.enemy && (this.rm.getLab() ?? this.rm.getLiveRules())?.features.slots === true;
    const choose = (id: string, raise?: boolean): void => { if (lab) this.opts.inspect!.pick(sheet.key, id, raise); else this.opts.party?.pick(sheet.key, id, raise); };
    choices.forEach(([id, label], i) => {
      const R = new Rect(x + (i % 2) * (bw + gap), top + Math.floor(i / 2) * (bh + gap), bw, bh);
      const slot = slotted.indexOf(id), on = id === '' ? slotted.length === 0 : slot >= 0;
      const ranked = !sheet.enemy && slot >= 0 && slotted.length > 1;
      plate(this.g, R, S, on ? kHud.banner : kHud.well, { edge: on ? kHud.goldLit : canPick && R.contains(this.mouse.x, this.mouse.y) ? kHud.gold : kHud.steel, radius: 4 * S, sheen: on ? 0.1 : 0 });
      this.texts.centered(`${key}.b${i}`, ranked ? `${slot + 1} · ${label}` : label, R, kBaseFontPx * 1.15 * S, on ? kHud.gold : canPick ? kTextLight : kTextDim);
      // An adventurer's slot comes out with a second click; an enemy's or Default stays put.
      if (canPick && (!on || (stacking && id !== ''))) this.hit(R, 3, () => choose(id));
      if (canPick && ranked && slot > 0) {   // one slot up
        const U = new Rect(R.right() - 20 * S, R.y, 20 * S, R.h);
        plate(this.g, U, S, kHud.well, { edge: U.contains(this.mouse.x, this.mouse.y) ? kHud.goldLit : kHud.steel, radius: 4 * S, sheen: 0 });
        this.texts.centered(`${key}.u${i}`, '↑', U, kBaseFontPx * 1.3 * S, kTextLight);
        this.hit(U, 4, () => choose(id, true));
      }
    });
    const ask = sheet.enemy ? "Set this enemy's behavior:" : !stacking ? "Set this adventurer's behavior:"
      : slotted.length >= kLabMaxTactics ? `All ${kLabMaxTactics} slots are full. Click one to remove it.` : 'Click to add or remove. Highest priority is 1.';
    this.texts.fit(`${key}.pick`, canPick ? ask : 'Behaviors can be changed during preparation.', new Rect(x, top - 22 * S, w, 18 * S), kBaseFontPx * 1.0 * S, kTextDim);
    return top;
  }

  /** Card mode's replacement for the Essence menu: the selected hero's attack, ability and passive, each explained as it works with the cards taken. */
  private drawHeroPanel(L: Layout, S: number): void {
    const side = this.side;
    const ok = !!side && side.valid;
    this.panel(L.essence, 'Party');
    this.skillPanel = L.essence;
    if (!ok) {
      this.texts.centered('es.none', 'No run', L.essence, kBaseFontPx * 0.95 * S, lin(0.5, 0.48, 0.46), 0.6);
      return;
    }
    if (this.essFor !== side.characterIndex) { this.essFor = side.characterIndex; this.skillFirst = 0; }
    const E = computeEssenceLayout(L.essence, 0, S, 0);
    this.essLayout = undefined;
    const member = side.party[side.characterIndex];
    const cls = member ? member.className : side.characterName;
    const col = classColor(cls);
    plate(this.g, E.portrait, S, lin(col[0] * 0.28, col[1] * 0.28, col[2] * 0.28), { edge: kHud.gold, radius: 5 * S, sheen: 0 });
    const faceInset = Math.max(2, 2.5 * S);
    if (this.face('essence', cls, new Rect(E.portrait.x + faceInset, E.portrait.y + faceInset, E.portrait.w - 2 * faceInset, E.portrait.h - 2 * faceInset), false)) {
      this.texts.centered('es.init', '', E.portrait, 1, kTextLight);
    } else this.texts.centered('es.init', cls.slice(0, 1).toUpperCase(), E.portrait, kBaseFontPx * 1.9 * S, lin(col[0], col[1], col[2]), 1, true);
    this.texts.fit('es.name', displayName(side.characterName), E.nameText, kBaseFontPx * 1.9 * S, kTextLight);
    const basic = characterById(cls)?.Class;   // a roster hero's unit is named by its id: show its class, not its name again
    this.texts.fit('es.class', basic ? heroLabel(basic) : displayName(cls), E.classText, kBaseFontPx * 1.3 * S, lin(1, 0.55, 0.3));
    plate(this.g, E.gearSlot, S, kHud.well, { edge: kHud.steel, radius: 4 * S, sheen: 0 });
    const gearText = (n: string, lv: number, drops: number): string => (drops > 0 ? `${n} ${lv} (+${drops})` : `${n} ${lv}`);
    const gh = 0.5 * E.gearSlot.h, gi = Math.min(gh * 0.3, 10 * S), gx = E.gearSlot.x + 5 * S + gi;
    icon(this.g, 'sword', gx, E.gearSlot.y + gh / 2, gi);
    icon(this.g, 'shield', gx, E.gearSlot.y + gh * 1.5, gi);
    const half = new Rect(gx + gi + 4 * S, E.gearSlot.y, E.gearSlot.right() - (gx + gi + 8 * S), gh);
    this.texts.fit('es.w', gearText('Weapon', side.weaponLevel, side.weaponDrops), half, kBaseFontPx * 1.05 * S, kTextLight);
    this.texts.fit('es.a', gearText('Armor', side.armorLevel, side.armorDrops), new Rect(half.x, half.y + half.h, half.w, half.h), kBaseFontPx * 1.05 * S, kTextLight);

    // The skills with the cards folded in; rebuilt only when this hero's cards change.
    const mine = this.rm.cardsOf(cls);
    const party = this.rm.cardsOf('*');
    const key = `${cls}|${mine.map((id) => `${id}${this.rm.cardRank(id)}`).join(',')}`;
    if (this.skillCache.key !== key) this.skillCache = { key, list: this.rm.heroSkillsFor(cls) };
    const entries: { name: string; tag: string; text: string; cards: string[]; extra: string[]; icon?: string }[] = this.skillCache.list.map((s) => ({
      name: s.name, tag: s.kind === 'attack' ? 'Attack' : s.kind === 'ability' ? 'Ability' : 'Passive', text: s.text, cards: s.cards ?? [], extra: s.extra ?? [],
    }));
    if (party.length > 0) entries.push({ name: 'Party cards', tag: 'Party', text: 'Taken by the whole party this run.', cards: party.map((id) => `${cardDef(id)?.name ?? id}${cardRanked(id) ? ' ' + cardRankLabel(this.rm.cardRank(id)) : ''}`), extra: party.map((id) => cardText(id, this.rm.cardRank(id))) });

    let top = E.portrait.bottom() + 8 * S;
    const lab = this.opts.inspect?.on() === true;
    const pickable = lab || (this.opts.party !== undefined && this.rm.getLiveRules()?.features.heroTactics === true);
    const unit = pickable ? this.sim()?.getUnits().find((u) => !u.enemy && !u.summon && u.name === cls) : undefined;
    const sheet = unit && (lab ? this.opts.inspect!.sheet(unit.id) : this.opts.party!.sheet(unit.id));
    let end = L.essence.bottom() - 12 * S;
    if (sheet && !lab) {   // the game: the behavior column at the foot, a header over it with the icons of the ones in use (director Dec 21)
      end = this.behaviorColumn(cls, sheet, E.portrait.x, end, E.gearSlot.right() - E.portrait.x, S) - 6 * S;
    } else if (sheet) {   // the laboratory: numbers on top, the behavior first in the list and its buttons at the foot
      if (lab) top = this.drawStats(sheet, E.portrait.x, top, E.gearSlot.right() - E.portrait.x, S);
      end = this.behaviorButtons('hp', sheet, E.portrait.x, end, E.gearSlot.right() - E.portrait.x, S) - 28 * S;
      const t = sheet.behaviors[0];
      const many = sheet.behaviors.length > 1;
      const text = many ? sheet.behaviors.map((b, i) => `${i + 1}. ${b.name}: ${b.text}`).join(' ') : t?.text;
      entries.unshift({ name: many ? 'Behaviors' : 'Behavior', tag: many ? `${sheet.behaviors.length} slots` : t?.name ?? 'Default', text: t ? `${text}${this.keepsTarget(sheet.behaviors)}` : 'Picks targets as its class normally does, and keeps a target until it dies.', cards: [], extra: [], icon: t?.icon });
    }
    this.skillFirst = Math.max(0, Math.min(this.skillFirst, Math.max(0, entries.length - 1)));
    const vp = new Rect(E.portrait.x, top, E.gearSlot.right() - E.portrait.x, end - top);
    const px = kBaseFontPx * 1.0 * S, hpx = kBaseFontPx * 1.3 * S;
    const ix = vp.x + 8 * S, iw = vp.w - 16 * S;
    let y = vp.y;
    let drawn = 0;
    for (let i = this.skillFirst; i < entries.length; ++i) {
      const e = entries[i];
      const head = `${e.name}  ·  ${e.tag}`;
      const hh = hpx * 1.5;
      const lx = ix + (e.icon ? 34 * S : 0), lw = iw - (e.icon ? 34 * S : 0);
      this.texts.fit(`hp.h${i}`, head, new Rect(lx, y + 4 * S, lw, hh), hpx, e.cards.length > 0 || e.icon ? kHud.goldLit : kTextLight);
      const bh = this.wrap(`hp.t${i}`, e.text, lx, y + 4 * S + hh, lw, px, kTextDim);
      let eh = 0;
      if (e.cards.length > 0) eh = this.wrap(`hp.x${i}`, e.cards.map((n, j) => `▸ ${n}: ${e.extra[j]}`).join('\n'), ix, y + 4 * S + hh + bh + 3 * S, iw, px, lin(1, 0.86, 0.5));
      else this.hideText(`hp.x${i}`);
      const total = 4 * S + hh + bh + (eh > 0 ? 3 * S + eh : 0) + 6 * S;
      if (i > this.skillFirst && y + total > vp.bottom()) {   // does not fit: leave it for the next page
        this.hideText(`hp.h${i}`); this.hideText(`hp.t${i}`); this.hideText(`hp.x${i}`);
        break;
      }
      plate(this.g, new Rect(vp.x, y, vp.w, total), S, kHud.well, { edge: e.cards.length > 0 ? kHud.gold : 0x5d4530, radius: 3 * S, sheen: 0.025 });
      if (e.icon) tacticIcon(this.gTop, e.icon, vp.x + 22 * S, y + 22 * S, 15 * S);
      y += total + 6 * S;
      ++drawn;
    }
    for (let i = this.skillFirst + drawn; i < entries.length + 4; ++i) if (i > this.skillFirst + drawn) { this.hideText(`hp.h${i}`); this.hideText(`hp.t${i}`); this.hideText(`hp.x${i}`); }
    for (let i = 0; i < this.skillFirst; ++i) { this.hideText(`hp.h${i}`); this.hideText(`hp.t${i}`); this.hideText(`hp.x${i}`); }
    const more = this.skillFirst + drawn < entries.length;
    if (this.skillFirst > 0 || more) {
      const aw = 30 * S, ah = 18 * S;
      const pill = (up: boolean): void => {
        const R = new Rect(vp.x + (vp.w - aw) / 2, up ? vp.y - ah * 0.6 : vp.bottom() - ah * 0.4, aw, ah);
        plate(this.gTop, R, S, 0x180b26, { edge: R.contains(this.mouse.x, this.mouse.y) ? kHud.goldLit : kHud.gold, radius: ah / 2, sheen: 0 });
        const cx = R.x + R.w / 2, cy = R.y + R.h / 2, w = ah * 0.34, h = ah * 0.16, d = up ? -1 : 1;
        this.gTop.lineStyle(Math.max(1.5, 2 * S), kHud.goldLit, 1);
        for (const o of [-0.2, 0.2]) { const yy = cy + o * ah; this.gTop.lineBetween(cx - w, yy - d * h, cx, yy + d * h).lineBetween(cx, yy + d * h, cx + w, yy - d * h); }
        this.hit(R, 3, () => { this.skillFirst = Math.max(0, this.skillFirst + (up ? -1 : 1)); });
      };
      if (this.skillFirst > 0) pill(true);
      if (more) pill(false);
    }
  }

  /** The card pick: 1 of 3 cards over the room whenever a pick is waiting. Returns true while it is on screen. */
  private drawCardPick(L: Layout, S: number): boolean {
    if (!this.rm.cardsEnabled() || !this.snap.runActive || this.snap.runEnded || this.overlayOpen) return false;
    const offer = this.rm.getCardOffer();
    const n = offer.ids.length;
    if (n === 0) return false;
    const w = Math.min(0.96 * L.roomArea.w, 780 * S);
    const h = Math.min(0.8 * L.roomArea.h, 330 * S);
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), L.roomArea.y + 40 * S, w, h);
    plate(this.g, r, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
    this.hit(r, 2, () => undefined);
    const more = offer.waiting > 1 ? `  (${offer.waiting - 1} more waiting)` : '';
    this.texts.centered('cp.title', `${offer.rankUp ? 'Rank up an Essence' : 'Choose an Essence'}${more}`, new Rect(r.x, r.y + 4 * S, r.w, 28 * S), kBaseFontPx * 1.5 * S, lin(1, 0.92, 0.6));
    const key = offer.ids.join('|');
    if (key !== this.offerKey) { this.offerKey = key; this.offerAt = performance.now() / 1000; }
    const offerAge = performance.now() / 1000 - this.offerAt;
    const pad = 8 * S, cw = (r.w - pad * (n + 1)) / n, ch = r.h - 40 * S - pad;
    offer.ids.forEach((id, i) => {
      const d = cardDef(id);
      if (!d) return;
      const b = new Rect(r.x + pad + i * (cw + pad), r.y + 36 * S, cw, ch);
      const hover = b.contains(this.mouse.x, this.mouse.y);
      const rc = Hud.kRarityColor[d.rarity];
      plate(this.g, b, S, lin(0.1, 0.09, 0.2), { edge: hover ? kHud.goldLit : rc, radius: 5 * S, sheen: hover ? 0.12 : 0.04 });
      if (d.rarity !== 'common') {   // Rares glow softly; Epics glow harder and flash as the offer appears
        const epic = d.rarity === 'epic', p = this.calm ? 0.7 : 0.5 + 0.5 * Math.sin(performance.now() / 1000 * (epic ? 4 : 2.5) + i);
        this.g.lineStyle(Math.max(2, (epic ? 4 : 3) * S), rc, (epic ? 0.35 : 0.2) + (epic ? 0.45 : 0.3) * p).strokeRoundedRect(b.x - 2 * S, b.y - 2 * S, b.w + 4 * S, b.h + 4 * S, 7 * S);
        if (epic && !this.calm && offerAge < 0.5) this.g.fillStyle(0xffffff, 0.45 * (1 - offerAge / 0.5)).fillRoundedRect(b.x, b.y, b.w, b.h, 5 * S);
      }
      const fs = Math.min(40 * S, ch * 0.2);
      const face = new Rect(b.x + 8 * S, b.y + 8 * S, fs, fs);
      if (d.owner === '*') this.texts.centered(`cp.f${i}`, 'All', face, fs * 0.5, rc, 1, true);
      else if (!this.face(`cp${i}`, this.rm.essenceFaceOf(d.owner), face, false)) this.texts.centered(`cp.f${i}`, d.owner.slice(0, 1), face, fs * 0.6, 0xffffff, 1, true);
      const tx = face.right() + 8 * S;
      this.texts.fit(`cp.n${i}`, d.name, new Rect(tx, b.y + 6 * S, b.right() - tx - 8 * S, fs * 0.55), kBaseFontPx * 1.45 * S, kTextLight);
      const rankTag = !cardRanked(id) ? '' : offer.rankUp ? ` · Rank ${cardRankLabel(this.rm.cardRank(id))} → ${cardRankLabel(Math.min(kMaxRank, this.rm.cardRank(id) + 1))}` : ' · starts at Rank I';
      this.texts.fit(`cp.k${i}`, `${cardRarityLabel(d.rarity)} · ${cardKindLabel(d.kind)} · ${d.owner === '*' ? 'Party' : basicClassLabel(d.owner) || heroLabel(d.owner)}${rankTag}`, new Rect(tx, b.y + 6 * S + fs * 0.55, b.right() - tx - 8 * S, fs * 0.45), kBaseFontPx * 1.0 * S, rc);
      const who = this.rm.essenceWho(id);
      const body = offer.rankUp ? cardText(id, this.rm.cardRank(id), Math.min(kMaxRank, this.rm.cardRank(id) + 1), who) : cardText(id, undefined, undefined, who);   // a new essence lists all three ranks, a rank-up shows from -> to
      this.wrap(`cp.t${i}`, body, b.x + 10 * S, b.y + fs + 18 * S, cw - 20 * S, kBaseFontPx * 1.15 * S, kTextDim);
      if (d.needs.length > 0) this.texts.fit(`cp.s${i}`, `With ${d.needs.map(heroLabel).join(', ')}`, new Rect(b.x + 10 * S, b.bottom() - 24 * S, cw - 20 * S, 18 * S), kBaseFontPx * 1.0 * S, lin(0.7, 0.85, 1));
      else this.hideText(`cp.s${i}`);
      this.hit(b, 3, () => { this.rm.pickCard(i); this.sideDirty = true; });
    });
    return true;
  }

  /** Two texts on one line between x0 and x1: the second starts at `minB` if there is room; if not, both shrink together until they fit. */
  private textPair(keyA: string, a: string, pxA: number, colA: number, keyB: string, b: string, pxB: number, colB: number,
    x0: number, x1: number, y: number, h: number, minB: number): void {
    const gap = 6 * this.scale;
    const ta = this.texts.at(keyA, a, x0, y + h / 2, pxA, colA, 0, 0.5);
    const tb = this.texts.at(keyB, b, x0, y + h / 2, pxB, colB, 0, 0.5);
    const hasB = b !== '';
    const need = ta.width + (hasB ? gap + tb.width : 0);
    const k = Math.min(1, (x1 - x0) / Math.max(1, need), fitScale(ta, x1 - x0, h), hasB ? fitScale(tb, x1 - x0, h) : 1);
    ta.setScale(k);
    tb.setScale(k);
    const bx = x0 + ta.displayWidth + gap;
    tb.setX(Math.max(bx, Math.min(minB, x1 - tb.displayWidth)));
  }

  private buy(stat: string): void {
    const side = this.side;
    if (!side || !side.valid) return;
    const row = side.rows.findIndex((r) => r.stat === stat);
    if (row < 0) return;
    const r = this.rm.buyStat(side.characterIndex, stat, amountValue(this.ui.amountMode));
    this.flashRow = row;
    this.flashAge = 0;
    this.flashRefused = r.bought <= 0;
    this.sideDirty = true;
    this.refreshSidebar(0);
  }

  // ------------------------------------------------------------------------------------------ portraits
  private drawPortraits(L: Layout, S: number): void {
    const sim = this.sim();
    if (!sim) return;
    const party = this.party();
    const hoverSlot = portraitAt(L, this.mouse.x, this.mouse.y);
    for (let i = 0; i < L.slotCount && i < party.length; ++i) {
      const u = party[i];
      const s = L.slots[i];
      const col = classColor(u.name);
      const selected = i === this.ui.selected;
      const dead = !u.alive;
      this.drawAbilityTiles(sim, u, s, i, S, dead);
      if (selected) {
        const gl = 4 * S;
        this.g.fillStyle(kHud.goldLit, 0.32).fillRoundedRect(s.portrait.x - gl, s.portrait.y - gl, s.portrait.w + 2 * gl, s.portrait.h + 2 * gl, 8 * S);
      }
      plate(this.g, s.portrait, S, dead ? lin(0.07, 0.07, 0.07) : lin(col[0] * 0.28, col[1] * 0.28, col[2] * 0.28),
        { edge: selected ? kHud.goldLit : i === hoverSlot ? 0xffffff : kHud.gold, radius: 6 * S, sheen: 0 });
      const fi = Math.max(2, 3 * S);
      const hasFace = this.face(`party${i}`, u.name, new Rect(s.portrait.x + fi, s.portrait.y + fi, s.portrait.w - 2 * fi, s.portrait.h - 2 * fi), dead);
      if (hasFace) {
        const bs = s.portrait.w * 0.27;
        const badge = new Rect(s.portrait.x + 2 * S, s.portrait.bottom() - bs - 2 * S, bs, bs);
        plate(this.gTop, badge, S, dead ? lin(0.1, 0.1, 0.1) : lin(col[0] * 0.5, col[1] * 0.5, col[2] * 0.5), { edge: kHud.gold, radius: 3 * S, sheen: 0.1 });
        this.texts.centered(`pt.i${i}`, u.name.slice(0, 1).toUpperCase(), badge, bs * 0.72, 0xffffff, 1, true);
      } else this.texts.centered(`pt.i${i}`, u.name.slice(0, 1).toUpperCase(), s.portrait, s.portrait.h * 0.62, dead ? lin(0.35, 0.35, 0.35) : lin(col[0], col[1], col[2]), 1, true);
      if (selected) this.gTop.lineStyle(Math.max(2, 2.5 * S), kHud.goldLit, 1).strokeRoundedRect(s.portrait.x + 1, s.portrait.y + 1, s.portrait.w - 2, s.portrait.h - 2, 6 * S);
      const maxHp = sim.maxHp(u);
      const f = fillFraction(u.hp, maxHp);
      plate(this.g, s.hp, S, kHud.ink, { edge: kHud.bronze, radius: s.hp.h / 2, sheen: 0 });
      const hi = Math.max(1, 1.5 * S), hw = (s.hp.w - 2 * hi) * f, hh = s.hp.h - 2 * hi;
      if (f > 0) {
        this.g.fillStyle(kHud.hpDark, 1).fillRoundedRect(s.hp.x + hi, s.hp.y + hi, Math.max(hw, hh), hh, hh / 2);
        this.g.fillStyle(kHud.hp, 1).fillRoundedRect(s.hp.x + hi, s.hp.y + hi, Math.max(hw, hh), hh * 0.62, hh * 0.3);
      }
      this.texts.centered(`pt.hp${i}`, `${Math.ceil(Math.max(0, u.hp))} / ${Math.round(maxHp)}`, new Rect(s.hpText.x, s.hp.bottom(), s.hpText.w, s.hpText.bottom() - s.hp.bottom() + 0.55 * s.hpText.h), kBaseFontPx * 1.1 * S, kTextLight);
      const whole = s.whole;
      if (u.shieldLeft > 0) outline(this.gTop, whole, lin(0.45, 0.8, 1), 3, 0.95);
      else if (u.mercyShield > 0) outline(this.gTop, whole, lin(0.95, 0.9, 0.6), 2, 0.8);   // Priest Mercy shield
      this.hit(whole, 1, () => {
        // Tapping the hero already open closes the info; tapping another switches to it.
        if (this.heroInfoOpen && this.ui.selected === i) this.heroInfoOpen = false;
        else { this.ui.select(i, party.length); this.heroInfoOpen = true; }
        this.sideDirty = true;
      });
    }
  }

  /** The ability cooldown display beside a portrait (director Nov 23): the hero's active ability as an icon over a progress bar that fills while it recharges.
   *  A full bar with a lit frame means it is ready; it casts by itself. The primary ability is shown; a hero with none shows its first extra ability. */
  private drawAbilityTiles(sim: CombatSim, u: Unit, s: Layout['slots'][number], i: number, S: number, dead: boolean): void {
    const r = s.ability;
    const k = u.abilityId !== '' ? 0 : 1;
    const id = k === 0 ? u.abilityId : u.extraAbilities[0]?.id ?? '';
    const cd = sim.abilityCooldown(u.id, k);
    const casting = !dead && u.castKind === CastKind.Ability && id !== '' && u.castAbility === id;
    const f = cd.valid ? cooldownFraction(cd.remaining, cd.total) : 1;
    const ready = id !== '' && !dead && f >= 1;
    if (ready) this.g.fillStyle(kHud.goldLit, 0.28).fillRoundedRect(r.x - 3 * S, r.y - 3 * S, r.w + 6 * S, r.h + 6 * S, 8 * S);
    plate(this.g, r, S, id === '' ? lin(0.05, 0.05, 0.07) : kHud.ink, { edge: casting ? lin(1, 0.8, 0.2) : ready ? kHud.goldLit : kHud.bronze, radius: 6 * S, sheen: 0 });
    if (id === '') {
      this.texts.centered(`pt.ab${i}`, '?', r, r.h * 0.5, lin(0.4, 0.38, 0.45), 1, true);
      return;
    }
    const pad = Math.max(2, 4 * S);
    const barH = Math.max(6, r.h * 0.17);
    const bar = new Rect(r.x + pad, r.bottom() - pad - barH, r.w - 2 * pad, barH);
    const [name, color] = kAbilityIcons[id] ?? ['sun', 0xf1ece4];
    const iconArea = new Rect(r.x, r.y, r.w, bar.y - r.y);
    icon(this.g, name, iconArea.x + iconArea.w / 2, iconArea.y + iconArea.h / 2, Math.min(iconArea.w, iconArea.h) * 0.36, dead ? 0x6a6a72 : ready ? color : lin(0.5, 0.5, 0.55));
    plate(this.g, bar, S, kHud.ink, { edge: kHud.bronze, radius: barH / 2, sheen: 0 });
    const hi = Math.max(1, 1.5 * S), bw = (bar.w - 2 * hi) * (dead ? 0 : f), bh = bar.h - 2 * hi;
    if (bw > 0) {
      const w = Math.max(bw, bh);
      this.g.fillStyle(ready ? 0x2f6ee0 : 0x1f3f8a, 1).fillRoundedRect(bar.x + hi, bar.y + hi, w, bh, bh / 2);
      this.g.fillStyle(ready ? 0x7fb2ff : 0x4a78d0, 1).fillRoundedRect(bar.x + hi, bar.y + hi, w, bh * 0.55, bh * 0.3);
    }
    if (casting) this.gTop.lineStyle(Math.max(2, 2 * S), lin(1, 0.8, 0.2), 1).strokeRoundedRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6 * S);
  }

  /** Found gear waits for the player to pick the hero it goes to (director, Nov 21): a banner over the room with one button per hero. */
  /** The gold goblin's shop (director Nov 29): her wares over the room while the party stands in a Shop room. Buying takes gold at once; closing
   *  the panel leaves the stock as it is, and a small button brings it back. The game holds still while it is open. */
  private drawShop(L: Layout, S: number): void {
    if (!this.snap.runActive || this.snap.runEnded || this.overlayOpen || !this.rm.inShop()) return;
    if (!this.rm.shopOpen()) {
      if (this.rm.isTransitioning()) return;   // the party is still walking in: the button shows once it stands still in the room
      // The button hangs just below the goblin on screen (her feet), kept inside the room.
      const gob = this.rm.shopInfo()?.goblin;
      const foot = gob ? this.room.project(gob.x, gob.y, 0) : undefined;
      const bw = 170 * S, bh = 38 * S;
      const bx = foot && foot.depth > 0 ? foot.x - bw / 2 : L.roomArea.x + 0.5 * (L.roomArea.w - bw);
      const by = foot && foot.depth > 0 ? foot.y + 14 * S : L.roomArea.bottom() - 54 * S;
      const b = new Rect(Math.min(Math.max(bx, L.roomArea.x + 4 * S), L.roomArea.right() - bw - 4 * S), Math.min(by, L.roomArea.bottom() - bh - 4 * S), bw, bh);
      const hover = b.contains(this.mouse.x, this.mouse.y);
      this.frame(b, lin(0.1, 0.09, 0.2), 0.95, hover, false);
      this.texts.centered('sh.reopen', 'Shop', b, kBaseFontPx * 1.4 * S, lin(1, 0.92, 0.6));
      this.hit(b, 3, () => this.rm.openShop());
      return;
    }
    const stock = this.rm.getShopStock();
    const gold = this.rm.getFlow().getRun().gold, gems = this.rm.getFlow().getGems();
    const w = Math.min(0.97 * L.roomArea.w, 960 * S);
    const top = L.roomIndicator.bottom() + 6 * S;
    const h = Math.min(L.roomArea.bottom() - top - 6 * S, 500 * S);
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), top, w, h);
    plate(this.g, r, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
    this.hit(r, 2, () => undefined);
    this.texts.centered('sh.title', 'Fresh from the forge! What will it be?', new Rect(r.x, r.y + 4 * S, r.w, 28 * S), kBaseFontPx * 1.5 * S, lin(1, 0.92, 0.6));
    const headText = this.texts.at('sh.gold', `Gold ${gold}`, r.right() - 12 * S, r.y + 10 * S, kBaseFontPx * 1.3 * S, lin(1, 0.85, 0.3), 1, 0);
    this.texts.at('sh.gems', `Gems ${gems}`, r.x + 12 * S, r.y + 10 * S, kBaseFontPx * 1.3 * S, lin(0.55, 0.8, 1), 0, 0);
    const head = Math.max(36 * S, 10 * S + headText.height + 2 * S);   // small screens keep a smallest text size, so the cards start below the measured line
    const pad = 8 * S, n = Math.ceil(stock.length / 2), bw = (r.w - pad * (n + 1)) / n, bh = (r.h - head - 50 * S - pad) / 2;   // two rows, so every card has room for its text
    stock.forEach((it, i) => {
      const b = new Rect(r.x + pad + (i % n) * (bw + pad), r.y + head + Math.floor(i / n) * (bh + pad), bw, bh);
      const afford = (it.currency === 'gold' ? gold : gems) >= it.price && !it.sold;
      const hover = afford && b.contains(this.mouse.x, this.mouse.y);
      const rc = it.kind === 'rankUp' ? Hud.kRarityColor.rare : it.kind === 'essence' ? lin(0.7, 0.85, 1) : it.kind === 'buff' ? lin(0.55, 0.9, 0.55) : it.kind === 'potion' ? lin(1, 0.5, 0.55) : it.kind === 'sigil' ? lin(0.8, 0.55, 1) : lin(0.95, 0.8, 0.4);
      plate(this.g, b, S, it.sold ? lin(0.06, 0.06, 0.08) : lin(0.1, 0.09, 0.2), { edge: hover ? kHud.goldLit : it.sold ? lin(0.25, 0.25, 0.3) : rc, radius: 5 * S, sheen: hover ? 0.12 : 0.04 });
      this.texts.fit(`sh.n${i}`, it.name, new Rect(b.x + 8 * S, b.y + 6 * S, b.w - 16 * S, 26 * S), kBaseFontPx * 1.45 * S, it.sold ? lin(0.5, 0.5, 0.55) : kTextLight);
      this.wrap(`sh.t${i}`, it.text, b.x + 10 * S, b.y + 36 * S, bw - 20 * S, kBaseFontPx * 1.15 * S, kTextDim);
      const pr = new Rect(b.x + 10 * S, b.bottom() - 30 * S, b.w - 20 * S, 26 * S);
      this.texts.centered(`sh.p${i}`, it.sold ? 'Sold' : `${it.price} ${it.currency}`, pr, kBaseFontPx * 1.3 * S, it.sold ? lin(0.5, 0.5, 0.55) : afford ? (it.currency === 'gems' ? lin(0.55, 0.8, 1) : lin(1, 0.85, 0.3)) : lin(0.9, 0.35, 0.3), 1, true);
      if (afford) this.hit(b, 3, () => { this.rm.buyShopItem(i); this.sideDirty = true; });
    });
    const leave = new Rect(r.x + 0.5 * (r.w - 180 * S), r.bottom() - 42 * S, 180 * S, 34 * S);
    const lh = leave.contains(this.mouse.x, this.mouse.y);
    this.frame(leave, lin(0.1, 0.09, 0.2), 0.95, lh, false);
    this.texts.centered('sh.leave', 'Leave shop', leave, kBaseFontPx * 1.3 * S, kTextLight);
    this.hit(leave, 3, () => this.rm.closeShop());
  }

  /** A Recovery room (director Dec 7): revive one fallen hero or heal the whole party. The game holds still until the party chooses. */
  private drawRecovery(L: Layout, S: number): void {
    if (!this.snap.runActive || this.snap.runEnded || this.overlayOpen || !this.rm.inRecovery()) return;
    const fallen = this.rm.recoveryFallen();
    const opts: { key: string; label: string; sub: string; id?: number }[] = fallen.map((f) => ({ key: `rc${f.id}`, label: `Revive ${heroLabel(f.name)}`, sub: 'Back on their feet at half health', id: f.id }));
    opts.push({ key: 'rch', label: 'Heal the party', sub: 'Every living hero recovers half their health' });
    const w = Math.min(0.94 * L.roomArea.w, 260 * S * opts.length + 20 * S), h = 190 * S;
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), L.roomArea.y + 0.5 * (L.roomArea.h - h), w, h);   // centred in the room, clear of the top bar
    plate(this.g, r, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
    this.hit(r, 2, () => undefined);
    this.texts.centered('rc.title', 'A quiet place to recover. Choose one:', new Rect(r.x, r.y + 4 * S, r.w, 26 * S), kBaseFontPx * 1.3 * S, lin(0.5, 0.95, 0.6));
    const pad = 8 * S, bw = (r.w - pad * (opts.length + 1)) / opts.length, bh = r.h - 36 * S - pad;
    opts.forEach((o, i) => {
      const b = new Rect(r.x + pad + i * (bw + pad), r.y + 34 * S, bw, bh);
      const hover = b.contains(this.mouse.x, this.mouse.y);
      this.frame(b, lin(0.1, 0.09, 0.2), 0.95, hover, false);
      this.texts.fit(`${o.key}.n`, o.label, new Rect(b.x + 8 * S, b.y + 8 * S, b.w - 16 * S, b.h * 0.3), kBaseFontPx * 1.4 * S, kTextLight);
      this.wrap(`${o.key}.t`, o.sub, b.x + 10 * S, b.y + b.h * 0.42, b.w - 20 * S, kBaseFontPx * 1.1 * S, kTextDim);
      this.hit(b, 3, () => { this.rm.chooseRecovery(o.id); this.sideDirty = true; });
    });
  }

  /** Terrain hexes (placement pass, Dec 13): tinted under the units with a short name, while placing and through the fight. */
  private drawTerrain(S: number): void {
    const sim = this.sim();
    if (!sim || !this.snap.runActive || this.snap.runEnded || this.overlayOpen) return;
    const st = sim.getState();
    if (st !== FightState.NotStarted && st !== FightState.Running) return;
    const t = sim.getTerrain();
    if (t.size === 0) return;
    const gg = this.gGridLo;
    const pulse = 0.5 + 0.5 * Math.sin(this.scene.time.now / 260);
    let i = 0;
    for (const [k, kind] of t) {
      const [q, r] = k.split(',').map(Number);
      const h = { q, r };
      const pts = hexCorners(h).map((p) => this.room.project(p.x, p.y, 2));
      const fill = kind === Terrain.Cover ? lin(0.88, 0.9, 0.95) : kind === Terrain.HighGround ? lin(0.95, 0.82, 0.45) : lin(1, 0.42, 0.1);
      const fa = kind === Terrain.Embers ? 0.28 + 0.2 * pulse : kind === Terrain.Cover ? 0.4 : 0.32;
      gg.fillStyle(fill, fa);
      gg.lineStyle(2 * S, fill, 0.9);
      gg.beginPath();
      pts.forEach((p, j) => (j === 0 ? gg.moveTo(p.x, p.y) : gg.lineTo(p.x, p.y)));
      gg.closePath();
      gg.fillPath();
      gg.strokePath();
      const c = hexCenter(h);
      const p = this.room.project(c.x, c.y + kHexSize * 0.55, 2);
      const tw = 120 * S, th = 16 * S;
      this.texts.centered(`tr${i++}`, terrainName(kind), new Rect(p.x - tw / 2, p.y - th / 2, tw, th), kBaseFontPx * 0.85 * S, fill);
    }
  }

  /** The laboratory's intent lines during a fight, each side by its own switch. */
  private drawCombatLines(S: number): void {
    const sim = this.sim(), lab = this.rm.getLab();
    if (!sim || !lab || this.rm.isPlacing()) return;
    const { heroLines: hero, enemyLines: enemy } = lab.features;
    this.combatLines.draw(this.gGridHi, sim, (u) => { const p = this.units.worldPos(u); return this.room.project(p.x, p.y, 6); }, { hero, enemy }, lab.lineSeconds, S);
  }

  /** Hex placement (director Dec 8): the room's hexes are drawn, the party's zone lit; the fight waits for the Start Fight button. */
  private drawPlacement(L: Layout, S: number): void {
    if (!this.rm.isPlacing() || !this.snap.runActive || this.snap.runEnded || this.overlayOpen) { this.placeSel = undefined; return; }
    const g = this.g;
    const zone = this.rm.placementZone();
    const inZone = new Set(zone.map(hexKey));
    const heroes = this.rm.placementHeroes();
    const enemyHexes = this.rm.placementEnemies();
    const enemyKeys = new Set(enemyHexes.map(hexKey));
    const taken = new Set([...heroes.map((h) => hexKey(h.hex)), ...enemyKeys]);
    const hover = this.hexAt(this.mouse.x, this.mouse.y);
    const sel = this.placeSel ? heroes.find((h) => h.name === this.placeSel!.name)?.hex : undefined;
    // The grid sits under the units; while a hero is picked up it moves above the others (the picked hero is raised over it).
    const gg = this.placeSel && sel ? this.gGridHi : this.gGridLo;
    this.units.raisedHero = this.placeSel && sel ? this.placeSel.name : undefined;
    const outline = (h: Hex, fill: number, fa: number, line: number, la: number, w: number): void => {
      const pts = hexCorners(h).map((p) => this.room.project(p.x, p.y, 2));
      gg.fillStyle(fill, fa);
      gg.lineStyle(w * S, line, la);
      gg.beginPath();
      pts.forEach((p, i) => (i === 0 ? gg.moveTo(p.x, p.y) : gg.lineTo(p.x, p.y)));
      gg.closePath();
      if (fa > 0) gg.fillPath();
      gg.strokePath();
    };
    for (const h of this.rm.placementGrid()) if (!inZone.has(hexKey(h)) && !taken.has(hexKey(h))) outline(h, 0, 0, lin(1, 1, 1), 0.14, 1);   // the rest of the room, faint
    for (const h of zone) if (!taken.has(hexKey(h))) outline(h, lin(0.3, 0.7, 0.4), 0.16, lin(0.5, 0.95, 0.6), 0.6, 1.5);   // free hexes the party may use: green
    for (const k of taken) {   // taken hexes: yellow for heroes (the player can move them), red for enemies (the player cannot)
      const [q, r] = k.split(',').map(Number);
      if (enemyKeys.has(k)) outline({ q, r }, lin(0.85, 0.15, 0.1), 0.34, lin(1, 0.35, 0.3), 0.95, 2);
      else outline({ q, r }, lin(1, 0.85, 0.15), 0.34, lin(1, 0.9, 0.3), 0.95, 2);
    }
    if (sel) outline(sel, lin(1, 0.95, 0.6), 0.2, lin(1, 1, 0.85), 1, 3.5);
    // Positional passives (Dec 9): a light-blue ring on each hero a Shield Wall covers; under each hero whose passive depends on where
    // they stand, its name in green while it works and grey while it does not.
    let ai = 0;
    for (const au of this.rm.placementAuras()) {
      if (!au.owner) {   // the inner band a solid light-blue ring; Wide Wall's outer band a fainter, thinner one
        if (au.outer) outline(au.hex, lin(0.45, 0.8, 1), 0.08, lin(0.6, 0.9, 1), 0.6, 2.5);
        else outline(au.hex, lin(0.45, 0.8, 1), 0.22, lin(0.6, 0.9, 1), 1, 4);
        continue;
      }
      const c = hexCenter(au.hex);
      const p = this.room.project(c.x, c.y + kHexSize * 0.62, 2);
      const tw = 170 * S, th = 18 * S;
      this.texts.centered(`pa${ai++}`, au.label, new Rect(p.x - tw / 2, p.y - th / 2, tw, th), kBaseFontPx * 0.95 * S, au.on ? lin(0.6, 1, 0.65) : lin(0.7, 0.7, 0.7));
    }
    if (hover && inZone.has(hexKey(hover)) && this.placeSel && !taken.has(hexKey(hover))) outline(hover, lin(0.6, 1, 0.7), 0.4, lin(0.8, 1, 0.85), 1, 3);
    // Intent lines: an arc from each unit's feet to its first target's (director, Dec 19). Enemy intents red, hero intents blue.
    const screen = (it: { from: { x: number; y: number }; to: { x: number; y: number } }): IntentLine => ({ from: this.room.project(it.from.x, it.from.y, 6), to: this.room.project(it.to.x, it.to.y, 6) });
    const enemyLines = this.rm.placementIntents().map(screen), lines = [...enemyLines, ...this.rm.placementHeroIntents().map(screen)];
    const bends = arcBends(lines, 16 * S, 18 * S);
    lines.forEach((line, i) => drawIntentArc(this.gGridHi, line, bends[i], i < enemyLines.length ? kEnemyIntentColour : kHeroIntentColour, 1, S));
    const w = Math.min(0.9 * L.roomArea.w, 820 * S), h = 58 * S;
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), L.roomArea.y + 50 * S, w, h);
    // The legend is for learning: once Training is done, Start Fight stands alone (director, Dec 19).
    const explain = trainingStage(this.rm.getMeta()) !== 0;
    const bw = 150 * S, b = new Rect(explain ? r.right() - bw - 6 * S : r.x + (r.w - bw) / 2, r.y + 6 * S, bw, r.h - 12 * S);
    if (explain) {
      plate(g, r, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
      this.hit(r, 2, () => undefined);
    }
    // The banner: what a hovered terrain hex does, else the room's spawn pattern (if not the usual), then the legend.
    const sim = this.sim();
    const underMouse = hover && sim ? sim.getTerrain().get(hexKey(hover)) : undefined;
    const pattern = sim && explain ? spawnPatternHint(sim.getSpawnPattern()) : '';   // the flank warning is for learning too (director, Dec 19)
    const legend = 'Place heroes on green hexes. Red arrows: enemy targets. Blue arrows: hero targets.\nLight-blue ring: Shield Wall (faint ring: Wide Wall)';
    const hint = underMouse !== undefined ? terrainHint(underMouse) : pattern;
    if (hint !== '') {   // its own line under the banner, so the legend keeps its size
      const hr = new Rect(r.x, r.bottom() + 4 * S, r.w, 26 * S);
      plate(g, hr, S, kHud.panel, { edge: underMouse !== undefined ? kHud.goldLit : lin(1, 0.45, 0.35), sheen: 0.04 });
      this.texts.centered('pl.h', hint, hr, kBaseFontPx * 1.2 * S, underMouse !== undefined ? kTextLight : lin(1, 0.75, 0.65));
    } else this.hideText('pl.h');
    if (explain) this.texts.fit('pl.t', legend, new Rect(r.x + 12 * S, r.y, r.w - bw - 28 * S, r.h), kBaseFontPx * 1.25 * S, kTextLight);
    else this.hideText('pl.t');
    this.frame(b, lin(0.18, 0.4, 0.2), 1, b.contains(this.mouse.x, this.mouse.y), false);
    this.texts.centered('pl.go', 'Start Fight', b, kBaseFontPx * 1.4 * S, kTextLight);
    this.hit(b, 3, () => { this.placeSel = undefined; this.rm.confirmPlacement(); this.sideDirty = true; });
    this.drawWager(S, r, r.bottom() + (hint !== '' ? 34 : 4) * S);
  }

  /** The room's wager under the placement banner: what it asks, what it pays, and a button to take it or put it back. */
  private drawWager(S: number, banner: Rect, y: number): void {
    const offer = this.rm.wagerOffer();
    if (!offer) { for (const k of ['wg.t', 'wg.go']) this.hideText(k); return; }
    const { wager, taken } = offer;
    const r = new Rect(banner.x, y, banner.w, 36 * S);
    plate(this.g, r, S, kHud.panel, { edge: taken ? kHud.goldLit : kHud.gold, sheen: 0.04 });
    this.hit(r, 2, () => undefined);
    const bw = 150 * S, b = new Rect(r.right() - bw - 6 * S, r.y + 4 * S, bw, r.h - 8 * S);
    this.texts.fit('wg.t', `${taken ? 'Wager taken' : 'Wager'}: ${wager.name}. ${wager.text}. Pays ${wager.gold} gold.`,
      new Rect(r.x + 12 * S, r.y, r.w - bw - 28 * S, r.h), kBaseFontPx * 1.2 * S, taken ? lin(1, 0.92, 0.6) : kTextLight);
    this.frame(b, taken ? lin(0.45, 0.3, 0.1) : lin(0.18, 0.3, 0.45), 1, b.contains(this.mouse.x, this.mouse.y), false);
    this.texts.centered('wg.go', taken ? 'Drop wager' : 'Take wager', b, kBaseFontPx * 1.2 * S, kTextLight);
    this.hit(b, 3, () => this.rm.toggleWager());
  }

  private hexAt(x: number, y: number): Hex | undefined {
    if (!this.layout.roomArea.contains(x, y)) return undefined;
    const gp = this.room.groundAt(x, y, 2);
    return gp ? worldToHex(gp.x, gp.y) : undefined;
  }

  /** A press in the room while placing: picks up the hero on that hex, or sets the picked-up hero down on a zone hex. */
  private placementDown(x: number, y: number): boolean {
    if (!this.rm.isPlacing() || this.overlayOpen) return false;
    const hex = this.hexAt(x, y);
    if (!hex) return false;
    const hero = this.rm.placementHeroes().find((h) => sameHex(h.hex, hex));
    if (this.placeSel && !hero && this.rm.placeHero(this.placeSel.name, hex)) { this.placeSel = undefined; return true; }
    if (hero) this.placeSel = { name: hero.name, down: true, x, y, dragged: false };
    else this.placeSel = undefined;
    return true;
  }

  private placementUp(): void {
    const sel = this.placeSel;
    if (!sel || !sel.down) return;
    sel.down = false;
    const hex = this.hexAt(this.mouse.x, this.mouse.y);
    const from = this.rm.placementHeroes().find((h) => h.name === sel.name)?.hex;
    if (hex && from && !sameHex(hex, from) && this.rm.placeHero(sel.name, hex)) this.placeSel = undefined;   // dropped on another hex; a click on its own hex keeps it picked up
  }

  private drawGearChoice(L: Layout, S: number): void {
    const pending = this.rm.getPendingGear();
    const party = this.party();
    if (pending.length === 0 || party.length === 0 || !this.snap.runActive || this.snap.runEnded || this.overlayOpen) return;
    const item = pending[0];
    const weapon = item.slot === GearSlot.Weapon;
    const w = Math.min(0.94 * L.roomArea.w, 640 * S), h = 104 * S;
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), L.roomArea.y + 62 * S, w, h);
    plate(this.g, r, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
    this.hit(r, 2, () => undefined);   // clicks on the banner do not reach the room
    const perm = this.rm.getFlow().permanentGear();
    this.texts.centered('gc.title', gearPanelTitle(item, this.rm.gearBonusPerLevel(), pending.length - 1),
      new Rect(r.x, r.y + 4 * S, r.w, 26 * S), kBaseFontPx * 1.3 * S, lin(1, 0.92, 0.6));
    const pad = 8 * S, bw = (r.w - pad * (party.length + 1)) / party.length, bh = r.h - 36 * S - pad;
    party.forEach((u, i) => {
      const b = new Rect(r.x + pad + i * (bw + pad), r.y + 34 * S, bw, bh);
      const hover = b.contains(this.mouse.x, this.mouse.y);
      this.frame(b, lin(0.1, 0.09, 0.2), 0.95, hover, false);
      const fs = Math.min(b.h - 8 * S, 52 * S);
      const face = new Rect(b.x + 5 * S, b.y + (b.h - fs) / 2, fs, fs);
      if (!this.face(`gc${i}`, u.name, face, !u.alive)) this.texts.centered(`gc.i${i}`, u.name.slice(0, 1), face, fs * 0.6, 0xffffff, 1, true);
      const tx = new Rect(face.right() + 6 * S, b.y, b.right() - face.right() - 10 * S, b.h);
      const level = this.rm.gearSlotLevel(u.name, item.slot);
      const chance = gearPanelChance(item, this.rm.gearUpgradeChance(u.name, item.slot));
      const pctText = gearChanceText(chance);
      this.texts.fit(`gc.n${i}`, `${heroLabel(u.name)} (${this.rm.gearOwnerLabel(u.name)})`, new Rect(tx.x, tx.y + 2 * S, tx.w, tx.h * 0.5), kBaseFontPx * 1.25 * S, kTextLight);
      this.texts.fit(`gc.l${i}`, `${weapon ? 'Weapon' : 'Armor'} +${level} → +${level + 1}${perm ? `  ${pctText}` : ''}`,
        new Rect(tx.x, tx.y + tx.h * 0.5, tx.w, tx.h * 0.42), kBaseFontPx * 1.05 * S, !perm || chance >= 1 ? kTextDim : lin(1, 0.78, 0.35));
      const cls = u.name;
      // A capped class gains nothing: its button does nothing while another shown class can gain; if none can, any button spends the piece.
      const anyGain = !perm || party.some((o) => this.rm.gearUpgradeChance(o.name, item.slot) > 0);
      this.hit(b, 3, () => { if (perm && chance <= 0 && anyGain && !item.party) return; this.rm.assignPendingGear(cls, perm && !anyGain); this.sideDirty = true; });
    });
  }

  private drawGearToast(L: Layout, S: number): void {
    const text = this.rm.lastGearDropText;
    const age = this.rm.time() - this.rm.lastGearDropTime;
    if (text === '' || this.snap.runEnded || age < 0 || age > 4) return;
    const fade = age > 3 ? 4 - age : 1;
    const w = Math.min(0.8 * L.roomArea.w, 620 * S);
    const h = 42 * S;
    // Under the Room plate; down by Ascend while a panel (Essence pick, shop, found gear) fills the top of the room.
    const busy = this.rm.shopOpen() || this.rm.getFlow().currentOffer().length > 0 || this.rm.getPendingGear().length > 0;
    const r = new Rect(L.roomArea.x + 0.5 * (L.roomArea.w - w), busy ? L.ascend.y - h - 12 * S : L.roomIndicator.bottom() + 6 * S, w, h);
    plate(this.gTop, r, S, kHud.panel, { edge: kHud.gold, alpha: fade, sheen: 0.05 });
    this.texts.centered('toast', text, r, kBaseFontPx * 1.3 * S, lin(1, 0.92, 0.6), fade);
  }

  // ------------------------------------------------------------------------------------------ tuning menu (testing builds, paused)
  private tunePush(): void {
    if (!this.tuneTouched) return;
    spriteTuning.hurtSeconds = this.tuneValue[6];
    spriteTuning.hurtCooldown = this.tuneValue[7];
    spriteSizes.enemy = this.tuneValue[8];
    spriteSizes.party = this.tuneValue[9];
    kTune.forEach((d, i) => { if (d.id.startsWith('size:')) spriteSizes.unit[d.id.slice(5)] = this.tuneValue[i]; });
    // This runs every frame, so the room (an expensive repaint) is redrawn only when the haze really changed.
    this.rm.teleportDelay = this.tuneValue[tuneRow('teleportDelay')];
    this.rm.setWagerMode(this.tuneValue[tuneRow('roomWagers')] >= 0.5);
    const hazeDepth = this.tuneValue[tuneRow('hazeDepth')], hazeAlpha = this.tuneValue[tuneRow('hazeAlpha')];
    if (hazeDepth !== roomHaze.depth || hazeAlpha !== roomHaze.alpha) {
      roomHaze.depth = hazeDepth;
      roomHaze.alpha = hazeAlpha;
      this.room.redraw();
    }
    pauseDim.alpha = this.tuneValue[tuneRow('pauseDim')];
    for (const k of Object.keys(vfxScale) as (keyof typeof vfxScale)[]) vfxScale[k] = this.tuneValue[tuneRow(`vfx:${k}`)];
    readability.mergeNumbers = this.tuneValue[tuneRow('show:merge')] > 0.5;
    readability.fewerBars = this.tuneValue[tuneRow('show:bars')] > 0.5;
    readability.footRings = this.tuneValue[tuneRow('show:rings')] > 0.5;
    const sim = this.sim();
    if (!sim || this.rm.getLab()) return;   // a test fight uses the laboratory's own numbers, not the tuning menu's
    const c = sim.mutableConfig();
    c.enemyStatMult = this.tuneValue[0];
    c.floorHealthScaling = this.tuneValue[tuneRow('floorHealth')];
    c.floorDamageScaling = this.tuneValue[tuneRow('floorDamage')];
    c.castTimeScale = this.tuneValue[1];
    c.partyHealMult = this.tuneValue[2];
    const base = defaultMiracle;
    const m = sim.getGauge().mutableConfig();
    m.fillPerHit = this.tuneValue[3];
    m.costMult = base.costMult * this.tuneValue[4];
    const threshold = this.tuneValue[tuneRow('smiteThreshold')];
    for (const u of sim.getUnits()) if (u.healer && !u.enemy && !u.summon) u.smiteThreshold = threshold;
    for (const u of sim.getUnits()) {
      if (u.enemy || u.summon || u.name !== 'Warrior') continue;
      const setStat = (stat: StatId, v: number): void => { if (Math.abs(u.stats.getBase(stat) - v) > 1e-9) u.stats.setBase(stat, v); };
      const hp0 = sim.maxHp(u);
      setStat(StatId.Health, this.tuneValue[tuneRow('warHp')]);
      const hp1 = sim.maxHp(u);
      if (hp1 !== hp0 && hp0 > 0) u.hp = Math.min(hp1, u.hp * (hp1 / hp0));   // a change of Health scales what he has left
      setStat(StatId.DefensePercent, this.tuneValue[tuneRow('warDef')]);
    }
    c.abilityHexReach.set('Execute', this.tuneValue[tuneRow('executeReach')]);
    kTune.forEach((d, i) => {
      const [kind, key] = d.id.split(':');
      const v = this.tuneMult(i);   // the sim keeps taking multipliers; the menu's absolute value is turned into one here
      if (kind === 'atkDmg') c.autoPowerMult.set(key, v);
      else if (kind === 'atkSwing') c.autoSpeedMult.set(key, v);
      else if (kind === 'abVal') c.abilityPowerMult.set(key, v);
      else if (kind === 'abCd') c.abilityCooldownMult.set(key, v);
      else if (kind === 'abCastS') c.abilityCastMult.set(key, v);
      else if (kind === 'abOpen') c.abilityOpener.set(key, this.tuneValue[i]);
      else if (kind === 'abRec') c.abilityRecovery.set(key, this.tuneValue[i]);
      else if (d.id === 'rcCast' && c.bossReinforce) c.bossReinforce.castSeconds = this.tuneValue[i];
      else if (d.id === 'rcEvery' && c.bossReinforce) c.bossReinforce.intervalSeconds = this.tuneValue[i];
      else if (d.id === 'enrageEvery' && c.bossPhases) c.bossPhases.enrageEverySeconds = this.tuneValue[i];
      else if (kind === 'healAmt') c.autoHealMult.set(key, v);
      else if (kind === 'healCast') c.autoHealSpeedMult.set(key, v);
      else if (kind === 'hexRange') c.hexRange.set(key, this.tuneValue[i]);
      else if (kind === 'hexRadius') c.abilityHexRadius.set(key, this.tuneValue[i]);
      else if (kind === 'blowPct') c.percentBlows.set(key, this.tuneValue[i]);
      else if (d.id === 'flankPull') kPlacement.flankerFrontlinePull = this.tuneValue[i];   // testing only: the sim reads kPlacement directly
    });
  }

  /** The multiplier the sim gets for row i: an absolute row's value over its shipped base (inverted for times that divide a speed). */
  private tuneMult(i: number): number {
    const v = this.tuneValue[i], a = kTune[i].abs;
    if (!a) return v;
    const b = a.base();
    if (!(b > 0)) return 1;
    return a.inverse ? b / Math.max(v, 1e-6) : v / b;
  }

  /** The shipped value of every row. */
  private tuneDefaults(): number[] {
    return kTune.map((d) => {
      if (d.abs) return d.abs.base();
      switch (d.id) {
        case 'enemyMult': return this.rm.opts.enemyMult;
        case 'floorHealth': { const c = defaultCombatConfig(); return c.floorHealthScaling >= 0 ? c.floorHealthScaling : c.floorScaling; }
        case 'floorDamage': { const c = defaultCombatConfig(); return c.floorDamageScaling >= 0 ? c.floorDamageScaling : c.floorScaling; }
        case 'gaugeFill': return defaultMiracle.fillPerHit;
        case 'smiteRadius': return 0;
        case 'smiteThreshold': return 0.85; // CombatConfig smiteThreshold / the Priest's ClassData SmiteThreshold
        case 'hurtSeconds': return 0.3;
        case 'hazeDepth': return kHazeDefault.depth;
        case 'hazeAlpha': return kHazeDefault.alpha;
        case 'pauseDim': return 0.6;
        case 'teleportDelay': return 1.5;
        case 'roomWagers': return 1;
        case 'executeReach': return kDefaultAbilityHexReach.Execute;   // CombatSim abilityHexReach
        case 'flankPull': return kShippedFlankPull;
      }
      if (d.id.startsWith('vfx:')) return kVfxShipped[d.id.slice(4) as keyof typeof kVfxShipped] ?? 1;
      if (d.id.startsWith('size:')) return kShippedUnitSizes[d.id.slice(5)] ?? 1;
      if (d.id.startsWith('hexRange:')) return kDefaultHexRange[d.id.slice(9)] ?? 1;
      if (d.id.startsWith('blowPct:')) return kPlacement.crushingBlowHealthShare;   // runManager combatConfig percentBlows (data/PlacementData.csv)
      if (d.id.startsWith('hexRadius:')) return kDefaultAbilityHexRadius[d.id.slice(10)] ?? 1;
      return 1;
    });
  }

  /** The rows that differ from the shipped values, by id (what is saved, and what Copy puts on the clipboard). */
  private tuneChanged(): Record<string, number> {
    const def = this.tuneDefaults();
    const out: Record<string, number> = {};
    kTune.forEach((d, i) => { if (Math.abs(this.tuneValue[i] - def[i]) > 1e-9) out[d.id] = this.tuneValue[i]; });
    return out;
  }

  private tuneClick(which: string): void {
    if (!this.tuneInit) {
      // Shipped values, then whatever was saved in earlier test sessions (director, Nov 20).
      this.tuneInit = true;
      tuneBase = this.rm.tuneBases();
      this.tuneValue = this.tuneDefaults();
      const saved = loadTuning();
      kTune.forEach((d, i) => {
        const v = saved[d.id];
        if (v !== undefined) this.tuneValue[i] = Math.round(Math.min(d.max, Math.max(d.min, v)) * 100) / 100;
      });
      this.tuneTouched = Object.keys(saved).length > 0;
      this.tunePush();
    }
    const sim = this.sim();
    if (which === 'Fill') sim?.getGauge().add(sim.getGauge().capacity());
    else if (which === 'Heal') sim?.getUnits().forEach((u) => { if (!u.enemy && !u.summon && !u.removed && u.alive) u.hp = sim.maxHp(u); });
    else if (which === 'KillAll' || which === 'HealFoes') {
      const foes = sim ? sim.getUnits().filter((u) => u.enemy && !u.removed && u.alive).map((u) => u.id) : [];
      for (const id of foes) {
        if (which === 'KillAll') sim!.debugKill(id);
        else { const u = sim!.getUnit(id)!; u.hp = sim!.maxHp(u); }
      }
    } else if (which.startsWith('Tab')) { this.tuneTab = Number(which.slice(3)); this.tuneFirst = 0; }
    else if (which.startsWith('Unit')) { this.tuneUnit[this.tuneTab] = Number(which.slice(4)); this.tuneFirst = 0; }
    else if (which === 'Copy') {
      const text = JSON.stringify(this.tuneChanged(), null, 1);
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      console.info(`Tuning values:
${text}`);
      this.copiedLeft = 2;
    }
    else if ((which === 'ResetAll' || which === 'Floor10' || which === 'Shop') && this.rm.getLab()) {
      return;
    } else if (which === 'ResetAll') {
      if (this.resetArmedLeft <= 0) { this.resetArmedLeft = 4; return; }
      this.resetArmedLeft = 0;
      if (this.ui.paused) this.ui.togglePause();
      this.rm.resetAllProgress();
    } else if (which === 'Floor10') {
      // Debug: a run that starts on floor 10 at the Goblin Champion with a representative loadout (debugLoadout.ts); it pays nothing into the save.
      if (this.ui.paused) this.ui.togglePause();
      this.rm.armFloor10();
      this.rm.startNewRun();
    } else if (which === 'Shop') {
      // Debug: a run that starts inside a Shop room with gems and gold (never saved).
      if (this.ui.paused) this.ui.togglePause();
      this.rm.armShopRoom();
      this.rm.startNewRun();
    } else if (which === 'Reset') {
      this.tuneValue = this.tuneDefaults();
      this.tuneTouched = true;
      this.tunePush();
      this.tuneTouched = false;
      saveTuning({});
    } else {
      const [row, sign] = which.split(':');
      const i = Number(row);
      const d = kTune[i];
      if (d) {
        const next = this.tuneValue[i] + (sign === '+' ? d.step : -d.step);
        this.tuneValue[i] = Math.round(Math.min(d.max, Math.max(d.min, next)) * 100) / 100;
        this.tuneTouched = true;
        this.tunePush();
        saveTuning(this.tuneChanged());
      }
    }
  }

  // ------------------------------------------------------------------------------------------ pause menu
  /** Pause menu hit boxes: the darkened screen (20) under the box (21) under its buttons (22); equal priorities keep draw order, so the order matters. */
  private pauseHit(rect: Rect, action: () => void, prio = 22): void { this.hit(rect, prio, action); }

  /** A button on the pause menu's sub pages. */
  private pauseButton(key: string, label: string, r: Rect, S: number, on = false): void {
    const hover = r.contains(this.mouse.x, this.mouse.y);
    plate(this.gPause, r, S, on || hover ? kHud.plumLit : kHud.plum, { edge: on || hover ? kHud.goldLit : kHud.bronze, radius: 5 * S, sheen: 0.05 });
    this.pauseTexts.centered(key, label, r, kBaseFontPx * 1.5 * S, kTextLight);
  }

  private drawPauseMenu(): void {
    if (!this.menuOpen()) return;
    const S = this.scale, W = this.viewW, H = this.viewH, g = this.gPause;
    const full = new Rect(0, 0, W, H);
    const page = this.menu.page;
    if (page === 'tuning') return;   // the tuning panel is a page of its own, drawn by drawTune (it has its own Close button)
    box(g, full, 0x000000, pauseDim.alpha);
    this.pauseHit(full, () => undefined, 20);   // the darkened screen takes every click
    const pad = 14 * S, rowH = 44 * S, gap = 8 * S, titleH = 38 * S, helpH = 64 * S;
    const bw = Math.min(W * 0.92, 440 * S);
    const items = this.menu.items();
    const bodyH = page === 'main' ? items.length * (rowH + gap) : page === 'settings' ? 2 * (rowH + gap) : kControlLines.length * 30 * S + rowH + gap;
    const bh = pad + titleH + bodyH + (page === 'main' ? helpH + gap : 0) + pad;
    const box0 = new Rect((W - bw) / 2, Math.max(4 * S, (H - bh) / 2), bw, bh);
    plate(g, box0, S, kHud.panel, { edge: kHud.goldLit, sheen: 0.05 });
    this.pauseHit(box0, () => undefined, 21);
    const title = page === 'main' ? 'Paused' : page === 'settings' ? 'Settings' : 'Controls';
    this.pauseTexts.centered('pm.title', title, new Rect(box0.x, box0.y + pad * 0.5, bw, titleH), kBaseFontPx * 2.0 * S, lin(1, 0.92, 0.6), 1, true);
    const x = box0.x + pad, w = bw - 2 * pad;
    let y = box0.y + pad + titleH;
    if (page === 'main') {
      items.forEach((it, i) => {
        const r = new Rect(x, y, w, rowH);
        const on = this.menu.selected === i;
        const hover = r.contains(this.mouse.x, this.mouse.y);
        plate(g, r, S, on ? kHud.plumLit : kHud.plum, { edge: on ? kHud.goldLit : hover ? kHud.gold : kHud.bronze, inner: on ? kHud.goldLit : undefined, radius: 6 * S, sheen: on ? 0.1 : 0.04 });
        this.pauseTexts.centered(`pm.i${i}`, it.label, r, kBaseFontPx * 1.8 * S, on ? 0xffffff : kTextLight, 1, on);
        this.pauseHit(r, () => { const a = this.menu.tap(i); if (a) this.runPauseAction(a); });
        y += rowH + gap;
      });
      // The bar along the bottom says what the selected option does.
      const bar = new Rect(x, y, w, helpH);
      plate(g, bar, S, kHud.well, { edge: kHud.steel, radius: 5 * S, sheen: 0 });
      const t = this.pauseTexts.at('pm.help', items[this.menu.selected].help, bar.x + 10 * S, bar.y + 8 * S, kBaseFontPx * 1.3 * S, kTextDim, 0, 0, 1);
      if (t.style.wordWrapWidth !== bar.w - 20 * S) t.setWordWrapWidth(bar.w - 20 * S, true);
    } else if (page === 'settings') {
      const vol = this.opts.volume;
      const v = vol ? Math.round(vol.get() * 100) : 0;
      const label = new Rect(x, y, w * 0.5, rowH);
      this.pauseTexts.fit('pm.vl', 'Music volume', label, kBaseFontPx * 1.5 * S, kTextLight);
      const bs = rowH;
      const plus = new Rect(x + w - bs, y, bs, rowH), val = new Rect(plus.x - bs * 1.8, y, bs * 1.8, rowH), minus = new Rect(val.x - bs, y, bs, rowH);
      this.pauseButton('pm.vm', '-', minus, S);
      this.pauseTexts.centered('pm.vv', `${v}%`, val, kBaseFontPx * 1.5 * S, lin(0.6, 1, 0.7));
      this.pauseButton('pm.vp', '+', plus, S);
      const set = (d: number): void => { if (vol) vol.set(Math.min(1, Math.max(0, Math.round((vol.get() + d) * 10) / 10))); };
      this.pauseHit(minus, () => set(-0.1));
      this.pauseHit(plus, () => set(0.1));
      y += rowH + gap;
      const back = new Rect(x, y, w, rowH);
      this.pauseButton('pm.sb', 'Back', back, S, true);
      this.pauseHit(back, () => { this.menu.back(); });
    } else {
      kControlLines.forEach(([k, d], i) => {
        const row = new Rect(x, y, w, 30 * S);
        this.pauseTexts.fit(`pm.ck${i}`, k, new Rect(row.x, row.y, row.w * 0.36, row.h), kBaseFontPx * 1.3 * S, lin(1, 0.92, 0.6));
        this.pauseTexts.fit(`pm.cd${i}`, d, new Rect(row.x + row.w * 0.38, row.y, row.w * 0.62, row.h), kBaseFontPx * 1.2 * S, kTextLight);
        y += 30 * S;
      });
      const back = new Rect(x, y + gap, w, rowH);
      this.pauseButton('pm.cb', 'Back', back, S, true);
      this.pauseHit(back, () => { this.menu.back(); });
    }
  }

  private drawTune(L: Layout, S: number): void {
    if (!this.tuneInit) this.tuneClick('init');
    const units = kTuneUnits[this.tuneTab] as string[] | undefined;
    const unit = units ? units[Math.min(this.tuneUnit[this.tuneTab] ?? 0, units.length - 1)] : undefined;
    const rows = kTune.map((d, i) => ({ d, i })).filter((r) => r.d.tab === this.tuneTab && (unit === undefined || r.d.unit === unit))
      .sort((a, b) => tuneOrder(a.d) - tuneOrder(b.d));
    const area = new Rect(0, 0, this.viewW, this.viewH);   // the whole screen: nothing of the game shows through
    box(this.g, area, lin(0.03, 0.03, 0.05), 1);
    this.hit(area, 1, () => undefined);
    // Long tabs (Sprites) lay their rows out in two columns so the panel still fits a phone held sideways.
    const cols = rows.length > (units ? 4 : 6) ? 2 : 1;   // a unit block sits under the unit chips, so it goes to two columns sooner
    const perCol = Math.ceil(rows.length / cols);
    const w = cols > 1 ? area.w * 0.96 : Math.min(area.w * 0.9, Math.max(area.w * 0.6, 420));
    const rowH = Math.max(18, area.h * 0.075);
    const pad = rowH * 0.5;
    const h = pad + rowH * 1.2 + rowH * 1.1 + (units ? rowH * 2.1 : 0) + perCol * rowH * 1.15 + rowH * 1.4 + rowH * 1.4 + rowH * 1.5 + rowH * 1.2 + rowH + pad;
    const panel = new Rect(area.x + (area.w - w) / 2, area.y + Math.max(0, (area.h - h) / 2), w, Math.min(h, area.h));
    box(this.g, panel, lin(0.03, 0.03, 0.05), 1);
    outline(this.g, panel, lin(1, 0.82, 0.35), 2);
    this.hit(panel, 2, () => undefined);   // swallow clicks on the panel
    const closeW = rowH * 3.4;
    const close = new Rect(panel.right() - pad - closeW, panel.y + pad * 0.5, closeW, rowH * 1.1);
    this.frame(close, lin(0.3, 0.1, 0.1), 0.97, close.contains(this.mouse.x, this.mouse.y), false);
    this.texts.centered('tu.close', 'Close', close, kBaseFontPx * 1.2 * S, kTextLight);
    this.hit(close, 3, () => this.runPauseAction('continue'));
    const title = new Rect(panel.x + pad, panel.y + pad * 0.5, panel.w - 2 * pad - closeW - pad * 0.5, rowH * 1.1);
    this.texts.fit('tu.title', 'Tuning (testing builds only): changes apply live, enemy stats from the next spawn', title, kBaseFontPx * 1.2 * S, lin(1, 0.9, 0.5));
    const nt = kTuneTabs.length;
    const tw = (panel.w - 2 * pad - pad * 0.5 * (nt - 1)) / nt;
    const tabs = kTuneTabs.map((_, k) => new Rect(panel.x + pad + k * (tw + pad * 0.5), title.bottom() + pad * 0.25, tw, rowH * 0.95));
    kTuneTabs.forEach((n, k) => {
      this.frame(tabs[k], k === this.tuneTab ? lin(0.3, 0.26, 0.05) : lin(0.07, 0.05, 0.07), 0.97, tabs[k].contains(this.mouse.x, this.mouse.y), k === this.tuneTab);
      this.texts.centered(`tu.tab${k}`, n, tabs[k], kBaseFontPx * 1.15 * S, kTextLight);
      this.hit(tabs[k], 3, () => this.tuneClick(`Tab${k}`));
    });
    let top = tabs[0].bottom() + pad * 0.5;
    if (units) {   // one unit at a time: pick it here, its block is below
      const uw = (panel.w - 2 * pad - pad * 0.4 * (units.length - 1)) / units.length;
      units.forEach((n, k) => {
        const r = new Rect(panel.x + pad + k * (uw + pad * 0.4), top, uw, rowH * 0.95);
        const on = units[Math.min(this.tuneUnit[this.tuneTab] ?? 0, units.length - 1)] === n;
        this.frame(r, on ? lin(0.3, 0.26, 0.05) : lin(0.07, 0.05, 0.07), 0.97, r.contains(this.mouse.x, this.mouse.y), on);
        this.texts.centered(`tu.u${k}`, displayName(n), r, kBaseFontPx * 1.05 * S, kTextLight);
        this.hit(r, 3, () => this.tuneClick(`Unit${k}`));
      });
      const head = new Rect(panel.x + pad, top + rowH * 1.05, panel.w - 2 * pad, rowH * 0.95);
      this.texts.centered('tu.head', `${displayName(unit ?? '')}${unit === kAllEnemies ? ' (every enemy)' : ''}`, head, kBaseFontPx * 1.3 * S, lin(1, 0.9, 0.5));
      top += rowH * 2.1;
    }
    const btn = rowH * 0.95;
    const lineH = rowH * 1.15;
    // The rows scroll inside the frame when they do not all fit; the action buttons below them stay fixed at the panel's foot.
    const footH = rowH * 5.3 + pad * 1.1;
    const footTop = panel.bottom() - pad - footH;
    const vis = Math.max(1, Math.floor((footTop - rowH * 0.2 - top) / lineH));
    const scrolling = perCol > vis;
    const shown = scrolling ? vis : perCol;
    const maxFirst = Math.max(0, perCol - shown);
    this.tuneFirst = Math.max(0, Math.min(maxFirst, this.tuneFirst));
    const first = this.tuneFirst;
    const sbw = scrolling ? pad * 0.9 : 0;
    const colW = (panel.w - 2 * pad - sbw - pad * (cols - 1)) / cols;
    const view = new Rect(panel.x + pad, top, panel.w - 2 * pad - sbw, shown * lineH);
    this.hit(view, 2.5, () => { this.tunePress = { y0: this.mouse.y, first0: this.tuneFirst, moved: false }; });   // a swipe on the empty rows scrolls them
    rows.forEach(({ d, i }, n) => {
      const col = Math.floor(n / perCol);
      const line = n % perCol;
      if (line < first || line >= first + shown) return;
      const y = top + (line - first) * lineH;
      const left = panel.x + pad + col * (colW + pad);
      const right = left + colW;
      const plus = new Rect(right - btn, y, btn, rowH);
      const value = new Rect(plus.x - btn * 2.2, y, btn * 2.2, rowH);
      const minus = new Rect(value.x - btn, y, btn, rowH);
      const label = new Rect(left, y, minus.x - left - pad * 0.5, rowH);
      this.texts.fit(`tu.l${i}`, d.name, label, kBaseFontPx * 1.1 * S, kTextLight);
      this.frame(minus, lin(0.07, 0.05, 0.07), 0.95, minus.contains(this.mouse.x, this.mouse.y), false);
      this.texts.centered(`tu.m${i}`, '-', minus, kBaseFontPx * 1.4 * S, kTextLight);
      this.texts.centered(`tu.v${i}`, d.id.startsWith('show:') ? (this.tuneValue[i] > 0.5 ? 'On' : 'Off') : i === 5 ? this.tuneValue[i].toFixed(0) : this.tuneValue[i].toFixed(d.abs?.dec ?? 2), value, kBaseFontPx * 1.2 * S, lin(0.6, 1, 0.7));
      this.frame(plus, lin(0.07, 0.05, 0.07), 0.95, plus.contains(this.mouse.x, this.mouse.y), false);
      this.texts.centered(`tu.p${i}`, '+', plus, kBaseFontPx * 1.4 * S, kTextLight);
      this.hit(minus, 3, () => { this.tunePress = { y0: this.mouse.y, first0: this.tuneFirst, moved: false, act: () => this.tuneClick(`${i}:-`) }; });
      this.hit(plus, 3, () => { this.tunePress = { y0: this.mouse.y, first0: this.tuneFirst, moved: false, act: () => this.tuneClick(`${i}:+`) }; });
    });
    let track: Rect | undefined, thumb: Rect | undefined;
    if (scrolling) {   // scrollbar: drag the thumb, or click the track to jump
      track = new Rect(panel.right() - pad - sbw * 0.7, top, sbw * 0.7, shown * lineH);
      const th = Math.max(rowH, track.h * (shown / perCol));
      thumb = new Rect(track.x, track.y + (track.h - th) * (first / Math.max(1, maxFirst)), track.w, th);
      box(this.g, track, lin(0.08, 0.07, 0.12), 0.95);
      box(this.g, thumb, this.tuneThumb || thumb.contains(this.mouse.x, this.mouse.y) ? lin(1, 0.82, 0.35) : lin(0.7, 0.55, 0.2), 1);
      const tr = track, tb = thumb;
      this.hit(track, 3, () => {
        if (tb.contains(this.mouse.x, this.mouse.y)) this.tuneThumb = { y0: this.mouse.y, first0: this.tuneFirst };
        else this.tuneFirst = Math.max(0, Math.min(maxFirst, Math.round(((this.mouse.y - tr.y - tb.h / 2) / Math.max(1, tr.h - tb.h)) * maxFirst)));
      });
    }
    this.tuneLayout = { panel, first, maxFirst, vis: shown, lineH, track, thumb };
    const y = scrolling ? footTop : top + perCol * lineH + rowH * 0.2;
    const aw = (panel.w - 2 * pad - pad) / 3;
    const copy = this.copiedLeft > 0 ? 'Copied (also in the console)' : 'Copy changed values';
    const labels = [[copy, 'Kill all enemies', 'Reset tuning'], ['Kill all enemies', 'Heal enemies to full', 'Reset tuning'],
      ['Fill miracle gauge', 'Heal party to full', 'Reset tuning'], [copy, 'Kill all enemies', 'Reset tuning'], [copy, 'Kill all enemies', 'Reset tuning']][this.tuneTab];
    const boxes = [['Copy', 'KillAll', 'Reset'], ['KillAll', 'HealFoes', 'Reset'], ['Fill', 'Heal', 'Reset'], ['Copy', 'KillAll', 'Reset'], ['Copy', 'KillAll', 'Reset']][this.tuneTab];
    for (let k = 0; k < 3; ++k) {
      const r = new Rect(panel.x + pad + k * (aw + pad * 0.5), y, aw, rowH * 1.1);
      this.frame(r, lin(0.1, 0.09, 0.2), 0.95, r.contains(this.mouse.x, this.mouse.y), false);
      this.texts.centered(`tu.a${k}`, labels[k], r, kBaseFontPx * 1.1 * S, kTextLight);
      const which = boxes[k];
      this.hit(r, 3, () => this.tuneClick(which));
    }
    const reset = new Rect(panel.x + pad, y + rowH * 1.1 + pad * 0.4, panel.w - 2 * pad, rowH * 1.1);
    const armedR = this.resetArmedLeft > 0;
    this.frame(reset, armedR ? lin(0.5, 0.05, 0.05) : lin(0.22, 0.05, 0.05), 0.97, reset.contains(this.mouse.x, this.mouse.y), armedR);
    this.texts.centered('tu.reset', armedR ? 'Click again to ERASE all saved progress and restart' : 'Reset ALL progress (Guild Marks, Gold, unlocks, Guild Hall) - debug',
      reset, kBaseFontPx * 1.1 * S, lin(1, 0.8, 0.8));
    this.hit(reset, 3, () => this.tuneClick('ResetAll'));
    const f10 = new Rect(panel.x + pad, reset.bottom() + pad * 0.4, panel.w - 2 * pad, rowH * 1.1);
    this.frame(f10, lin(0.2, 0.08, 0.04), 0.97, f10.contains(this.mouse.x, this.mouse.y), false);
    this.texts.centered('tu.f10', 'Start a run on floor 10 vs the Goblin Champion (debug loadout, no rewards or save)', f10, kBaseFontPx * 1.1 * S, lin(1, 0.85, 0.6));
    this.hit(f10, 3, () => this.tuneClick('Floor10'));
    const shopBtn = new Rect(panel.x + pad, f10.bottom() + pad * 0.4, panel.w - 2 * pad, rowH * 1.1);
    this.frame(shopBtn, lin(0.2, 0.16, 0.04), 0.97, shopBtn.contains(this.mouse.x, this.mouse.y), false);
    this.texts.centered('tu.shop', 'Start a run inside a Shop room (40 gems, 300 gold, no save)', shopBtn, kBaseFontPx * 1.1 * S, lin(1, 0.9, 0.5));
    this.hit(shopBtn, 3, () => this.tuneClick('Shop'));
    const hint = new Rect(panel.x + pad, shopBtn.bottom() + pad * 0.3, panel.w - 2 * pad, rowH * 0.9);
    this.texts.fit('tu.hint', this.tuneTab === 0 ? 'Hero numbers are base values (no gear, essence or blessings, before defense). Saved until Reset tuning.' : 'Changes are saved on this device until Reset tuning, which restores the shipped numbers.', hint, kBaseFontPx * S, kTextDim);
  }
}

import { defaultMiracleConfig } from '../core/miracleGauge';
import { kTactics } from '../core/tactics/data';
import { labSignatureIds } from '../core/labConfig';
import type { UnitSheet } from '../core/unitSheet';
import { tacticIcon } from './tacticIcons';
const defaultMiracle = defaultMiracleConfig();
/** The shipped room haze (the tuning menu changes roomHaze live). */
const kHazeDefault = { ...roomHaze };

/** The Priest class shows as "Priestess". */
export const displayName = (cls: string): string => heroLabel(cls);
