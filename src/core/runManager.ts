// The live run layer: Run/RunManager.cpp (playable mode) plus the parts of Combat/CombatManager.cpp the view needs, without the engine.
// The Phaser scenes call this class and draw what it holds; it holds no drawing code. The instant soak lives in autoRun.ts and makes
// the same calls in the same order; this class adds what a played run needs on top:
//   * real time: tick(dt) turns frame time times the speed into whole 1/30 s sim steps (at most 128 per frame, the backlog dropped),
//     and runs the Unreal timers (the Auto step delay, the first Auto step) on unscaled time
//   * the room-to-room walk: the view registers a TransitionHook; a move holds the room's entry (and so its fight) until the party
//     has walked in, and stages the next fight's enemies in the room meanwhile (StageNextFight / BeginStagedFight)
//   * Auto: the bot walks the party room by room; it never spends Gold (only the soak bot does, Nov 14)
//   * the saved meta through a MetaStore (the browser keeps it in localStorage); the Temple and the party picker between runs
import { hexCenter, hexDistance, kHexSize, nearestFreeHex, partyZone, roomHexes, worldToHex, hexKey, sameHex, type Hex } from './hexGrid';
import { Terrain, kPlacement, rollTerrain } from './placement';
import { type Wager, rollWager } from './wagers';
import { installShippedCastTimes } from './castTimes';
import type { CombatData } from './combatData';
import type { ClassDataRow } from './dataTypes';
import { CombatSim, FightState, defaultCombatConfig, kHealBase, type CombatConfig, type Unit } from './combatSim';
import type { UnitId } from './eventBus';
import { applyEssenceToSim, kEssenceAppliesToRunningFight } from './essenceApply';
import { StatId } from './statResolver';
import { normalizeFloorSize, type FloorSize } from './floorGenerator';
import { BuyRefusal, type BuyResult } from './essenceSidebar';
import { RoomType, type Dir } from './floorGenerator';
import { applyGearToSim, gearLevel } from './gearApply';
import { kMetaMaxGold, makeMeta, parseMeta, resetProgress, serializeMeta, type MetaSave } from './metaSave';
import { Rng } from './rng';
import { buffCost, buffDef, buffAmount, kBuffMaxActive, kBuffSlots, rollOffer, sumBuffs, type ActiveBuff, type BuffOffer } from './buffs';
import { RosterResult, activeParty, heroPool, ownedHeroes, heroLockNote, kActiveSlots, kLockedHeroes, rosterIsActive, rosterOwns, rosterPriestClass, toggleActiveHero,
  addRenown, checkSlotUnlock, completeTraining2, completeTutorial, drawOffer, drawRefusal, eligibleRecruits, hireDirect, hireRefusal, inTraining, partySlots, pickFromOffer,
  recruitLockText, recruitUnlocked, training2Ready, trainingOver, trainingStage, unrecruited, type RecruitRefusal } from './roster';
import { kProgression, renownForPermit, trainingRooms, type TutorialRoom } from './progression';
import { RunBot } from './runBot';
import type { AutoMode } from './runAuto';
import { RunStats, type DamageReport, type RoomDamage } from './runStats';
import { EntryKind, FightResult, RunFlow, RunOutcome, TeleportResult, roomTypeName, runOutcomeName, type PendingGear, type RoomEntry, type RunResults, type ShopItem } from './runFlow';
import { buildMapView, type MapView } from './runMapView';
import { parseRunSave, serializeRunSave } from './runSave';
import { acceptQuest, dropQuest, finishQuests, partyRankIndex, questById, questOffer, questPay, type MetQuest, type Quest } from './quests';
import { addLogEntry, readLog, type LogEntry } from './guildLog';
import { rankGains } from './hubView';
import { basicClassLabel, characterById, characterClass, isCharacter, kBasicClassIds, kCharacterIds, passiveById, pronounOf } from './characters';
import { heroLabel, heroSkills, heroSkillsWithCards, heroStatLines, kHeroOrder, roleLabel, rolePriority, type HeroSheet, type HeroSkill } from './heroSheet';
import { installChampion } from './championConfig';
import type { PlaytestSummary } from './playtestLog';
import { applyTestStart } from './testStart';
import { dungeonCast, dungeonById, dungeonChoices, dungeonOpen, dungeonsOpenFor, kDungeons, kHomeDungeon, pickedDungeon, type DungeonChoice } from './dungeon';
import { kTactics } from './tactics/data';
import { activeTactics, kDefaultTile, moveTactic, partyOrder } from './labConfig';
import { levelHasUnlock, levelOfUnlock, rankOfLevel, type Rank } from './rank';
import { eligibleFor, learnable, poolOf, signatureBehaviors } from './behaviorPool';
import { labPaths, kLabEncounters, labEntryDoor, labFloor, normalizeLab, type LabConfig } from './labConfig';
import { LabMetrics, type LabReport } from './labMetrics';
import { rollSpawnPattern } from './placement';
import { applyFloor10Loadout, mergeFloor10Loadout, type Floor10Loadout } from './debugLoadout';
import { exitRoomRevive, fallenHeroes, partyHpFraction, recoveryRoom } from './runSim';
import { ModKind, ModSource } from './statResolver';
import { GearSlot, buyGear, buyStatUnlock, defaultTempleConfig, gearKey, gearNextCost, gearTempleLevel, kGearMaxTempleLevel, kGearSlotCount, migrateGearToClasses, statUnlocked, type TempleConfig } from './temple';
import { bandCap, kDefaultGearUpgrade } from './gearUpgrade';
import {
  addSigilRooms, applySigilsToSim, canOpenSocket, classSocketBonus, cleanSigilSave, grantSigil, heroGearLevel, kSigils, kSocket, openSocket, pickSigil, roomsToNextRank, setSocket,
  copiesOf, mergeSigils, mergeSourceFor, rowOf, setSocketAllowed, sigilById, sigilType, sigilDrops, sigilLabel, sigilRank, sigilRank10Text, sigilText, socketCount, socketKey, socketOf, trackCap,
} from './sigils';

const mapsSame = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
import { shippedEssenceConfig } from './essenceConfig';
import { buyEssenceUnlock, buySanctum, essenceUnlocked, kEssenceUnlockCost, kGaugePerRank, kSanctum, lockedEssences, sanctumNextCost, sanctumRank } from './sanctum';
import { kVows, toggleVow, vowEffects, vowHeat, vowMultiplier, vowUnlocked } from './vows';
import { kCardPool, cardDef, cardRarityLabel, cardRetired, ownerInParty, type CardWho } from './cards';
import { chooseSignature, signatureChoicesOf, signatureIds, chosenSignature } from './signatureChoice';
import { advancedClassById, heroPath, heroPathIds, isPromoted, kPromotionFee, kPromotionLevel, offeredPathsOf, pathsOf, promote } from './promotion';
import { templeStatLabel } from './uiText';
import { applyLevelsToSim, awardXp, expeditionXp, heroLevel, heroXpProgress, kLevelCapBase, kLevelCapPromoted, xpForLevel } from './heroLevel';

/** Why the run changed (ETolRunChange). Read the snapshots again after any of them. */
export enum RunChange {
  RunStarted, RoomChanged, MapChanged, FightStarted, FightFinished, FloorChanged, AutoChanged, RunEnded, EssenceChanged, MetaChanged,
  /** A new run save is ready (getRunSave()), or the run ended and there is none: write it to storage. */
  RunSaved,
}

/** Where the saved meta lives (FTolMetaStore). */
/** [AbilityData id, owner hero] of every hero ability the testing menu tunes. */
export const kTuneAbilityOwners: [string, string][] = [['SpiritHeal', 'Summoner'], ['Cleave', 'Warrior'], ['ArcaneBloom', 'Mage'], ['Execute', 'Assassin'],
  ['GroupHeal', 'Priest'], ['PrimalFury', 'Barbarian'], ['Bloodrush', 'Barbarian'], ['GreaterSpirit', 'Summoner']];
/** [AbilityData id, owner enemy] for the enemy abilities the testing menu can time. */
export const kTuneEnemyAbilities: [string, string][] = [['CrushingBlow', 'Brute'], ['CrushingStrike', 'Champion'], ['SweepingCleave', 'Champion']];
/** See RunManager.tuneBases. */
export interface TuneBases {
  heroes: Record<string, { rawDamage: number; damage: number; swing: number; cast: number; heal: number; health: number; defensePct: number }>;
  /** Enemy name -> its swing seconds (1 / BaseAttackPerSec). */
  enemies: Record<string, { swing: number }>;
  /** opener: seconds into a fight of an enemy swing ability's first use; recovery: seconds it cannot swing again after it lands (0 = none). */
  abilities: Record<string, { cooldown: number; cast: number; power: number; opener: number; recovery: number }>;
}

export interface MetaStore {
  /** The saved text, or undefined when there is none. */
  load(): string | undefined;
  save(text: string): void;
  /** Keeps a corrupt save beside the real one (".corrupt"). */
  keepCorrupt?(text: string): void;
}

export class MemoryMetaStore implements MetaStore {
  text: string | undefined;
  keepCorrupt?: (text: string) => void;
  load(): string | undefined { return this.text; }
  save(text: string): void { this.text = text; }
}

/** One room-to-room step of a walk: through the `dir` door of room `fromNode` into `toNode` (FTolWalkStep). */
export interface WalkStep { dir: Dir; fromNode: number; toNode: number }

/** The room view's walk (FTolTransitionHook). play(): animate and call done() when the party stands in the last room. */
export interface TransitionHook {
  play(steps: WalkStep[], speed: number, done: () => void): void;
  cancel(): void;
}

/** The floor map and run state for the HUD, fog applied (FTolFloorSnapshot). */
export interface FloorSnapshot extends MapView {
  auto: boolean;
  teleportRefusal: string;
  runEnded: boolean;
  results: RunResultsView;
}

/** FTolRunResults. */
export interface RunResultsView {
  valid: boolean;
  victory: boolean;
  outcome: string;
  floorReached: number;
  essenceEarned: number;
  goldEarned: number;
  seed: bigint;
  causeOfDeath: string;
  killerName: string;
  kills: number;
  roomsCleared: number;
  bestFloor: number;
  /** Hero XP each hero on the expedition earned, and who levelled up. */
  xp: { gained: number; levelUps: string[] };
  /** Company roster: Renown this expedition earned, permits it brought, and the progress toward the next permit. Training: tutorial. */
  renown?: RenownResult;
  /** Guild requests this expedition met, and the guild ranks its heroes reached. */
  quests?: MetQuest[];
  rankUps?: string[];
  tutorial?: boolean;
  /** Training: which one (1 = fixed party, 2 = the changed party). */
  trainingStage?: 1 | 2;
  /** Expedition Report breakdowns (empty until a run has been fought). */
  damage: DamageReport;
  rooms: RoomDamage[];
}

/** What an expedition paid toward recruitment (company roster). */
/** The guild board: what is offered and what is accepted, with what each pays this company now. */
export interface QuestView { id: string; name: string; text: string; faith: number; renown: number; done: number }
export interface QuestBoard { valid: boolean; offer: QuestView[]; accepted: QuestView[]; max: number }
/** The Archive: each dungeon's deepest floor and the last expeditions, newest first. */
export interface ArchiveView { bests: { name: string; floor: number }[]; entries: LogEntry[] }

export interface RenownResult { gained: number; permits: number; have: number; need: number; slotUnlocked: boolean; lines: string[] }

/** The Recruitment room: permits, Renown, the saved offer and every recruit's state. */
export interface RecruitCard {
  id: string; name: string; classLabel: string; passiveName: string; passiveText: string;
  state: 'owned' | 'available' | 'locked'; lockText: string; inOffer: boolean; canHire: boolean; hireWhy: string;
}
export interface RecruitView {
  valid: boolean;
  permits: number; renown: number; renownNeed: number;
  costStandard: number; costDirect: number;
  canDraw: boolean; drawWhy: string;
  offer: RecruitCard[];
  cards: RecruitCard[];
  owned: number; total: number;
  /** Both Trainings are over (recruitment open). */
  trainingDone: boolean;
  /** The Training the next expedition is: 1, 2, or 0 when Training is over. */
  trainingStage: 0 | 1 | 2;
  /** Training 2: the party holds a hero who was not in Training 1, so it may begin. */
  training2Ready: boolean;
  slots: number; maxSlots: number; slotFloor: number; slot4: boolean;
  notices: string[];
}

/** The Training expedition's coach panel (undefined outside Training). */
export interface TutorialView {
  room: number; rooms: number; title: string;
  /** 1 = Training 1 (fixed party), 2 = Training 2 (the changed party). */
  stage: 1 | 2;
  phase: 'place' | 'fight' | 'after' | 'failed';
  text: string;
}

/** Placement: a positional passive's state on a hex (Shield Wall cover, Steady Aim, Least Effort), so the player sees it before the fight. */
/** One placement marker: `owner` is the hero whose passive it is (a label under it), otherwise a hero it covers (a ring); `outer` marks Wide Wall's second band, 2 hexes out. */
export interface PlacementAura { hex: Hex; hero: string; label: string; on: boolean; owner: boolean; outer?: boolean }

export interface SidebarRowView {
  stat: string;
  tier: number;
  rank: number;
  maxRank: number;
  nextCost: number;
  currentBonus: number;
  nextBonus: number;
  unit: string;
  showValue: boolean;
  valueNow: number;
  valueNext: number;
  unlocked: boolean;
  canBuy: boolean;
  refusal: BuyRefusal;
  reason: string;
}

export interface PartyMemberView {
  index: number;
  name: string;
  className: string;
  currentHp: number;
  maxHp: number;
  alive: boolean;
  totalRanks: number;
}

/** FTolSidebarSnapshot: the Essence menu for one party member. */
export interface SidebarSnapshot {
  valid: boolean;
  characterIndex: number;
  characterName: string;
  weaponLevel: number;
  armorLevel: number;
  weaponDrops: number;
  armorDrops: number;
  essence: number;
  rows: SidebarRowView[];
  party: PartyMemberView[];
  appliesToRunningFight: boolean;
}

/** FTolTempleItem. id: "Gear:<Class>:<0|1>" (the stat blessings were removed Nov 30). */
export interface TempleItem {
  id: string;
  column: number;
  label: string;
  detail: string;
  level: number;
  maxLevel: number;
  cost: number;
  maxed: boolean;
  canBuy: boolean;
  /** Information only (the Equipment tab in permanent gear mode): `level` is the levels gained. */
  gained?: boolean;
  /** A button word in place of a price (the Equipment tab's socket actions, Phase 8). */
  action?: string;
  /** A Vow card: whether it is switched on, and why it is not yet available (empty when it is). */
  on?: boolean;
  locked?: string;
}

export interface RosterEntry { className: string; label: string; owned: boolean; active: boolean; note: string }

export interface TempleSnapshot { valid: boolean; essence: number; items: TempleItem[]; roster: RosterEntry[]; /** The Vows tab's line: heat and the Faith and XP multiplier. */ vowSummary?: string }

export interface RunManagerOptions {
  /** tol.EnemyMult (float cvar, shipped 1.3). */
  enemyMult: number;
  /** tol.CastTimes 1 (shipped). */
  castTimes: boolean;
  /** The game's start (director, Nov 21): the Priestess is owned from the start and there is no rescue floor. Off for the Unreal parity rules. */
  priestFromStart: boolean;
  /** Found gear waits for the player to choose the hero (director, Nov 21). Off gives it to a random hero (soaks, parity rules). */
  gearChoice: boolean;
  /** Gear upgrades are permanent levels that roll against a chance falling with the slot's level (director, Nov 22). Off keeps temporary
   *  dungeon levels plus Temple purchases (soaks, parity rules). */
  permanentGear: boolean;
  /** Treasure rooms hold a chest the heroes walk to and open (half of them guarded) before the upgrade arrives (director, Nov 28). Off pays on entry. */
  treasureChest: boolean;
  /** Roguelite cards (branch roguelite-cards): in-run upgrades are card picks (1 of 3) instead of Essence stat ranks. Off keeps the Essence sidebar. */
  cards: boolean;
  /** The gold goblin's Shop room on every other floor (director, Nov 29). Off keeps the generator's rooms as they were. */
  shop: boolean;
  /** The company roster (Dec 9): the heroes are the 20 roster characters (five starters owned, recruits bought with Faith) instead of the shipped heroes. Off for tests and soaks. */
  companyRoster: boolean;
}

export const makeRunManagerOptions = (over: Partial<RunManagerOptions> = {}): RunManagerOptions => ({ enemyMult: 1.3, castTimes: true, priestFromStart: false, gearChoice: false, permanentGear: false, treasureChest: false, cards: false, shop: false, companyRoster: false, ...over });

/** The options the game itself runs with (RunScene), shared with the live soak so the two cannot drift apart (director Dec 14). The game
 *  also turns placement on (setPlacementMode(true)). */
export const liveRunManagerOptions = (enemyMult: number, castTimes = true): RunManagerOptions => makeRunManagerOptions({
  enemyMult, castTimes, priestFromStart: true, companyRoster: true, gearChoice: true, permanentGear: true, treasureChest: true, cards: true, shop: false,   // the Shop room and its gold and gems are hidden for now (director Dec 21); the code stays
});

/** The test setup of the next playable run (one shot): start floor and the Priest already in the party (tol.NextRun). */
export interface NextRunSetup { startFloor: number; priest: boolean }

const kAutoFirstStepDelay = 0.25;   // seconds before the first Auto step after the button
const kMaxStepsPerFrame = 128;
const kTempleClasses = ['Warrior', 'Mage'];   // the classes the Temple sells gear for (as in Unreal)
/** The Heroes screen note for a recruit that is not in the company yet. */
const recruitNote = (id: string): string => { const c = characterById(id); return !c ? 'Not owned yet' : c.Starter ? 'Joins the company after Training' : recruitLockText(id) || 'Recruit with letters (Recruitment)'; };

export interface LabFizzles { name: string; enemy: boolean; fizzled: number; lost: number }

/** The laboratory's room: its shape, its decoration and its terrain hexes come from this, not from the test's seed. */
const kLabRoomSeed = 1;

/** How a Gameplay Laboratory fight ended. */
export interface LabResult { won: boolean; timedOut: boolean; seconds: number; heroes: { name: string; hp: number; maxHp: number }[]; enemiesLeft: number; metrics?: LabReport }

interface Timer { at: number; fn: () => void }

export class RunManager {
  // ---- run layer ----
  private flow = this.newFlow();
  private stats = new RunStats();
  /** Measurements of the test fight on screen (the laboratory only). */
  private labMetrics: LabMetrics | undefined;
  private floorSize: FloorSize | undefined;
  private meta: MetaSave = makeMeta();
  private metaLoaded = false;
  private bot: RunBot | undefined;
  private auto = false;
  private paused = false;
  private inFirstFight = true;
  private transitioning = false;
  /** The party at a Treasure room's chest: walking to it, talking to it, then it opens and the upgrade arrives. */
  private chest: { phase: 'walk' | 'talk' | 'open'; t: number } | undefined;
  private transitionSerial = 0;
  private hook: TransitionHook | undefined;
  private playSpeed = 1;   // Params.Speed: walk pace and Auto step delay (the combat speed is the HUD's)
  private nextRun: NextRunSetup = { startFloor: 1, priest: false };
  /** Testing builds: the Floor 10 debug start armed for the next run (one shot), the loadout of the debug run in progress (or just ended), and the boss multipliers. */
  private armedDebug: Floor10Loadout | undefined;
  private debugRun: Floor10Loadout | undefined;
  private debugArrival = false;
  private bossMults = { health: 1, damage: 1 };
  private listeners: ((c: RunChange) => void)[] = [];
  private clock = 0;   // unscaled seconds (world time for the timers)
  private stepTimer: Timer | undefined;
  /** Seconds the teleport crystal charges between the Ascend button and the next floor (tuning menu; director Nov 29). */
  teleportDelay = 0;   // headless runs and tests teleport at once; the HUD sets the shipped value
  private teleporting: { t: number } | undefined;
  lastGearDropText = '';
  lastGearDropTime = -100;

  // ---- combat manager ----
  private sim: CombatSim | undefined;
  private accumulator = 0;
  private combatSpeed = 1;
  private finishHandled = true;
  private staged = false;
  private entryDoor = -1;
  /** Hex placement (director Dec 8): the live game turns it on; a fight room then pauses before it starts so the party can be placed. */
  private placementOn = false;
  private placing = false;
  private zone: Hex[] = [];
  /** Room wagers (trial, Dec 18): the live game turns them on; the offer of the fight being placed, and whether it was taken. */
  private wagersOn = false;
  private wager: Wager | undefined;
  private wagerTaken = false;
  private grid: Hex[] = [];
  /** The formation the player last started a fight with, per side the party entered from (0 North, 1 East, 2 South, 3 West): hero to hex. */
  private formations = new Map<number, Map<string, Hex>>();
  /** Bumped whenever unit ids are reused (new sim, PrepareNextFight): the view keys enemy visuals by (serial, id). */
  fightSerial = 0;
  /** Dead party units whose body is hidden until a revive (DespawnDeadParty). */
  readonly despawnedParty = new Set<string>();
  /** Heroes given Divine Shield between fights: the shield is kept through PrepareNextFight and starts with the next fight. */
  /** The latest run save (runSave.ts), taken at the last safe moment; undefined with no run. */
  private runSaveText: string | undefined;
  /** ClearNonPartyActors ran: the finished fight's enemy bodies stay behind in the room the party left. */
  bodiesCleared = false;
  /** The sim the kill payout listens to. */
  private killSubSim: CombatSim | undefined;

  constructor(private readonly data: CombatData, private readonly store: MetaStore, readonly opts: RunManagerOptions = makeRunManagerOptions()) {}

  // ------------------------------------------------------------------------------------------ events and accessors
  onChange(fn: (c: RunChange) => void): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter((f) => f !== fn); };
  }

  private notify(c: RunChange): void {
    if (c === RunChange.RunStarted || c === RunChange.RunEnded || c === RunChange.FloorChanged) this.cancelTransition();
    for (const fn of [...this.listeners]) fn(c);
  }

  getFlow(): RunFlow { return this.flow; }
  /** An enemy's name as the player reads it. */
  enemyLabel(name: string): string { return this.data.findEnemy(name)?.DisplayName || name; }
  getMeta(): MetaSave { this.ensureMetaLoaded(); return this.meta; }
  getSim(): CombatSim | undefined { return this.sim; }
  isAuto(): boolean { return this.auto; }
  isPaused(): boolean { return this.paused; }
  isTransitioning(): boolean { return this.transitioning; }
  isStaged(): boolean { return this.staged; }
  isPlacing(): boolean { return this.placing; }
  /** The party's behaviors can be set during preparation and between fights, never while enemies are fighting (director Dec 21). */
  behaviorsEditable(): boolean { return this.placing || !this.sim || !this.flow.active() || !this.sim.getUnits().some((u) => u.enemy && u.alive && !u.removed && !u.summon); }
  getPartyEntry(): number { return this.entryDoor; }
  time(): number { return this.clock; }
  setTransitionHook(h: TransitionHook | undefined): void { this.hook = h; }
  setPaused(p: boolean): void { this.paused = p; }
  setCombatSpeed(s: number): void { this.combatSpeed = Math.min(64, Math.max(0, s)); }
  getPlaySpeed(): number { return this.playSpeed; }
  /** Testing builds: the next run starts on floor 10 at the Goblin Champion with a representative loadout (debugLoadout.ts; `over` changes any of it). */
  armFloor10(over: Partial<Floor10Loadout> = {}): void {
    this.armedDebug = mergeFloor10Loadout(over);
    this.nextRun = { startFloor: 10, priest: false };
  }
  /** The loadout of the Floor 10 debug run in progress (or the last one until the next run starts); undefined for a normal run. Such a run earns no rewards and is never saved. */
  getDebugRun(): Floor10Loadout | undefined { return this.debugRun; }
  /** Testing builds: the next run skips the first fight and starts inside a Shop room with gems and gold (never saved). */
  armShopRoom(): void { this.armedShop = true; this.nextRun = { startFloor: 1, priest: false }; }
  private armedShop = false;
  /** Gameplay Laboratory: the test fight in progress (undefined in the game). Such a fight pays, saves and unlocks nothing. */
  private lab: LabConfig | undefined;
  private labResult: LabResult | undefined;
  getLab(): LabConfig | undefined { return this.lab; }
  /** The laboratory's setup carried into whole expeditions (the game itself, director Dec 21): its behaviors, switches and changed numbers apply to every
   *  fight of a run. Nothing else of a test fight comes along (encounter, party, level, seed, rewards): the run keeps its own. */
  private liveRules: LabConfig | undefined;
  setLiveRules(rules: LabConfig | undefined): void {
    this.liveRules = rules;
    this.flow.formations = rules !== undefined && !this.lab;
    if (rules) { this.placementOn = rules.features.positioning; this.wagersOn = rules.features.wagers; }
  }
  getLiveRules(): LabConfig | undefined { return this.liveRules; }
  /** Measurement tools only: off, rooms keep their random packs even with the game's rules. */
  private formationsOn = true;
  setFormations(on: boolean): void { this.formationsOn = on; this.flow.formations = on && this.liveRules !== undefined && !this.lab; }
  /** The configuration that shapes this fight: the test fight's own, or the setup a playtest run carries. */
  private rules(): LabConfig | undefined { return this.lab ?? this.liveRules; }
  getLabResult(): LabResult | undefined { return this.labResult; }
  /** Casters and healers of the test fight with their wasted casts so far (enemies of one type added together). */
  labFizzles(): LabFizzles[] {
    if (!this.lab || !this.sim) return [];
    const rows = new Map<string, LabFizzles>();
    for (const u of this.sim.getUnits()) {
      const who = characterById(u.name);
      if (u.summon || !(u.healer || who?.Class === 'BasicCaster')) continue;
      const name = who?.Name ?? u.name;
      const row = rows.get(name) ?? { name, enemy: u.enemy, fizzled: 0, lost: 0 };
      row.fizzled += u.fizzles;
      row.lost += u.lostBolts;
      rows.set(name, row);
    }
    return [...rows.values()];
  }

  /** Starts (or restarts) one test fight on fresh progress. The company in memory is REPLACED, so only call this on a manager whose store
   *  is not a save slot. The same configuration and the same placement replay the same fight. */
  startLab(config: LabConfig): void {
    const lab = normalizeLab(config);
    const formations = this.lab ? this.formations : new Map<number, Map<string, Hex>>();   // a retry keeps the placement
    this.stopTimers();
    this.cancelTransition();
    const m = makeMeta();
    m.companyRoster = true;
    m.tutorialDone = m.training2Done = true;
    m.slot4 = lab.heroes.length > 3;
    m.recruits = lab.heroes.map((h) => h.id).filter((id) => !characterById(id)!.Starter);
    m.activeParty = lab.heroes.map((h) => h.id);
    for (const h of lab.heroes) m.heroXp.set(h.id, xpForLevel(lab.level));
    for (const [hero, path] of Object.entries(labPaths(lab))) m.heroPath.set(hero, path);
    for (const [hero, sig] of Object.entries(lab.signatures)) m.heroSignature.set(hero, sig);   // used only when the lab level reaches the signature rank
    this.meta = m;
    this.metaLoaded = true;
    this.lab = lab;
    this.labResult = undefined;
    this.placementOn = lab.features.positioning;
    this.wagersOn = lab.features.wagers;
    this.flowStart(kLabRoomSeed, false);   // the room stays as it is from seed to seed (director, Dec 19)
    this.flow.setShopMode(false);
    this.formations = formations;
    const enc = kLabEncounters.find((e) => e.id === lab.encounter)!;
    const seed = BigInt(lab.seed);
    this.flow.setLabFight({
      nodeId: this.flow.getRun().currentNode, floor: labFloor(lab), room: RoomType.Combat, enemies: dungeonCast(this.flow.site, enc.enemies),
      hasWave: enc.waveEnemies.length > 0, waveAtSeconds: enc.waveSeconds, waveEnemies: dungeonCast(this.flow.site, enc.waveEnemies), seed,
      spawn: rollSpawnPattern(labFloor(lab), seed, false),
    });
    this.sim = undefined;
    this.bot = new RunBot(lab.seed);
    this.inFirstFight = true;
    this.auto = false;
    this.paused = false;
    this.despawnedParty.clear();
    this.resetBuffs(lab.seed);
    if (!lab.features.buffs) this.buffOffers = [];
    this.notify(RunChange.RunStarted);
    this.notify(RunChange.MapChanged);
    this.startPendingFight();
    const g = (this.sim as CombatSim | undefined)?.getGauge();
    if (g && lab.gauge > 0) g.restore(Math.min(g.capacity(), lab.gauge));
  }
  private shopDebugRun = false;
  /** The run in progress is the Training expedition (company roster, Training not done yet). */
  private tutorial = false;
  /** Which Training the run in progress is (1 or 2; 0 outside Training). */
  private tutorialStage: 0 | 1 | 2 = 0;
  /** Training: the fight was lost; the room waits for tutorialRetry() with this explanation. */
  private tutorialFail: string | undefined;
  private lastRenown: RenownResult | undefined;
  private lastQuests: MetQuest[] = [];
  private lastRankUps: string[] = [];
  /** The requests accepted when this run began, and the first floor a hero was knocked out on (0: none). */
  private runQuests: string[] = [];
  private downFloor = 0;
  private lastRunTutorial = false;
  private lastRunStage: 0 | 1 | 2 = 0;
  /** The fourth slot unlocked during this run (the HUD shows it once: consumeSlotUnlock). */
  private slotJustUnlocked = false;
  consumeSlotUnlock(): boolean { const v = this.slotJustUnlocked; this.slotJustUnlocked = false; return v; }
  /** Nothing of this run is paid into the save (a debug run, the shop test room, or Training until it is finished). */
  private noPayout(): boolean { return !!this.debugRun || this.shopDebugRun || this.tutorial || !!this.lab; }
  private newFlow(): RunFlow {
    const f = new RunFlow();
    f.config().championBoss = true;   // floor 10's boss room holds the Goblin Champion
    f.formations = this.liveRules !== undefined && !this.lab && this.formationsOn;
    return f;
  }
  private nextSite: string | undefined;
  /** The dungeon the next expedition goes to (Training is always the first; the laboratory has its own choice). */
  chooseDungeon(id: string): void { this.nextSite = dungeonById(id).id; }
  /** The Guild Hall's picker: only an open dungeon, between expeditions; the pick is saved. */
  selectDungeon(id: string): boolean {
    this.ensureMetaLoaded();
    if (this.flow.active() || !dungeonOpen(this.meta, id)) return false;
    this.meta.dungeonSite = id;
    this.nextSite = undefined;
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
    return true;
  }
  getDungeonChoices(): DungeonChoice[] {
    this.ensureMetaLoaded();
    return dungeonChoices(this.meta, (id) => this.bestIn(id), this.nextSite);
  }
  private bestIn(id: string): number { return id === kHomeDungeon.id ? this.meta.bestFloor : this.meta.dungeonBest.get(id) ?? 0; }
  /** The best floor reached in the dungeon this expedition is in. */
  private siteBest(): number { return this.bestIn(this.flow.site.id); }
  /** Records a floor reached. True when it is a new best. Only the first dungeon's opens unlocks. */
  private raiseSiteBest(floor: number): boolean {
    if (floor <= this.siteBest()) return false;
    if (this.flow.site.id === kHomeDungeon.id) this.meta.bestFloor = floor; else this.meta.dungeonBest.set(this.flow.site.id, floor);
    return true;
  }
  /** The development playtest save (its own storage): only there can heroes be set by hand. */
  private playtest = false;
  setPlaytest(on: boolean): void { this.playtest = on; }
  private playtestSummary: PlaytestSummary | undefined;
  /** The expedition that just ended and paid out; undefined for Training and test runs. */
  getPlaytestSummary(): PlaytestSummary | undefined { return this.playtestSummary; }
  private canEditPlaytest(): boolean {
    if (!this.playtest || this.flow.active()) return false;
    this.ensureMetaLoaded();
    return this.meta.companyRoster;
  }
  /** Playtest only: the active party at `level`. From level 10 a hero takes the advanced class in `paths`; above 10 it must have one,
   *  so a hero with none picked takes its first. Below 10 no hero keeps one. False when refused. */
  playtestSetLevel(level: number, paths: Readonly<Record<string, string>>): boolean {
    if (!this.canEditPlaytest()) return false;
    const to = Math.min(kLevelCapPromoted, Math.max(1, Math.trunc(level)));
    for (const id of activeParty(this.meta)) {
      const offered = pathsOf(id);
      const path = to < kPromotionLevel ? undefined : offered.find((a) => a.id === paths[id]) ?? (to > kLevelCapBase ? offered[0] : undefined);
      if (path) this.meta.heroPath.set(id, path.id); else this.meta.heroPath.delete(id);
      this.meta.heroXp.set(id, xpForLevel(to));
    }
    this.playtestChanged();
    return true;
  }
  /** Playtest only: both Trainings counted as done. */
  playtestSkipTraining(): boolean {
    if (!this.canEditPlaytest()) return false;
    completeTraining2(this.meta);
    this.meta.notices = this.meta.notices.filter((n) => n !== 'tutorial' && n !== 'permit');
    this.playtestChanged();
    return true;
  }
  /** Playtest only: Faith for a promotion (what expeditions pay is a later segment). */
  playtestGiveFaith(amount: number): boolean {
    if (!this.canEditPlaytest()) return false;
    this.meta.gold += Math.max(0, Math.trunc(amount));
    this.playtestChanged();
    return true;
  }
  /** Playtest only: the ready-made party for `dungeon` (data/TestStartData.csv), and the next expedition goes there. */
  playtestTestStart(dungeon: string): boolean {
    if (!this.canEditPlaytest() || !applyTestStart(this.meta, dungeon)) return false;
    this.nextSite = dungeonById(dungeon).id;
    this.playtestChanged();
    return true;
  }
  private playtestChanged(): void {
    this.applyMetaToFlow();
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
  }

  armNextRun(startFloor: number, priest: boolean): void { this.nextRun = { startFloor: Math.max(1, startFloor), priest }; }

  // ------------------------------------------------------------------------------------------ meta
  private ensureMetaLoaded(): void {
    if (this.metaLoaded) return;
    this.metaLoaded = true;
    this.meta = makeMeta();
    this.meta.companyRoster = this.opts.companyRoster;
    const text = this.store.load();
    if (text === undefined) { this.ensureSaveSeed(); return; }
    const parsed = parseMeta(text);
    if (!parsed.ok) {
      this.store.keepCorrupt?.(text);
      return;
    }
    this.meta = parsed.meta;
    this.meta.companyRoster = this.opts.companyRoster;
    // Gear became per class (director Dec 14): a save from before keeps each class's best piece, no higher than the cap.
    if (this.opts.permanentGear) {   // both always run: a save may need either repair
      const moved = migrateGearToClasses(this.meta, this.gearBandCap());
      const cleaned = cleanSigilSave(this.meta);
      if (moved || cleaned) this.store.save(serializeMeta(this.meta));
    }
    this.ensureSaveSeed();
  }

  /** Share of the class's base stat one gear level adds (0.05 in the live game). */
  gearBonusPerLevel(): number { return this.gearConfig().gearBonusPerLevel; }
  /** Who a piece of gear belongs to, for the player: the class with the roster ("Fighter"), else the hero. */
  gearOwnerLabel(name: string): string { return basicClassLabel(name) || heroLabel(name); }
  /** The Temple numbers gear is applied with: permanent gear (the live game) adds GearProgressionData's share per level (5%, director Dec 14);
   *  the old Temple mode keeps its 10%. */
  private gearConfig(): TempleConfig {
    const c = defaultTempleConfig();
    if (this.opts.permanentGear) c.gearBonusPerLevel = kDefaultGearUpgrade.bonusPerLevel;
    return c;
  }
  /** A company save gets its own seed once (recruitment offers are rolled from it, so reloading cannot reroll them). */
  private ensureSaveSeed(): void {
    if (!this.opts.companyRoster || this.meta.saveSeed !== 0) return;
    this.meta.saveSeed = 1 + Math.floor(Math.random() * 2147483646);
    if (checkSlotUnlock(this.meta)) { /* an old save past the milestone */ }
  }

  private saveMeta(): void { this.store.save(serializeMeta(this.meta)); }

  // ---- Sockets and Sigils (Phase 8, director Dec 14)
  private roomsSynced = 0;
  /** Rooms cleared feed socketed sigils' ranks; Boss and Elite rooms may drop a sigil. Only in a run that keeps its gear. */
  private syncSigils(): boolean {
    const rooms = this.flow.roomsClearedNow();
    if (rooms < this.roomsSynced) this.roomsSynced = 0;   // a new run
    const delta = rooms - this.roomsSynced;
    this.roomsSynced = rooms;
    const events = this.flow.consumeSigilEvents();
    if (!this.opts.permanentGear || !this.flow.permanentGear() || this.noPayout()) return false;
    let changed = false;
    if (delta > 0) {
      const before = new Map(this.meta.sigils);
      addSigilRooms(this.meta, this.flow.getRun().party, delta);
      changed = !mapsSame(before, this.meta.sigils);
      if (changed) this.pushEssenceToSim();   // a rank may have changed the values
    }
    for (const e of events) {
      if (e.source === 'boss') { ++this.meta.bossKills; changed = true; }
      if (!sigilDrops(this.meta, e.source, e.roll)) continue;
      const id = pickSigil(this.meta, this.dungeon(), e.pick);
      if (id === undefined) continue;
      grantSigil(this.meta, id);
      const name = sigilById(id)?.name ?? id;
      const copies = copiesOf(this.meta, id).length;
      const verb = e.source === 'shop' ? 'bought' : 'found';
      this.lastGearDropText = copies === 1 ? `Sigil ${verb}: ${name}! Socket it in the Guild Hall` : `Sigil ${verb}: ${name} (you have ${copies}): another hero can carry it, or merge it`;
      this.lastGearDropTime = this.clock;
      this.sigilsFound.push(id);
      changed = true;
    }
    return changed;
  }
  /** Equipment tab (Phase 8): column 5 = each hero's sockets (open one at the cap, or tap to change its sigil), column 6 = the sigil
   *  collection. Gear levels are the class's; sockets and sigils are each hero's own (director Dec 14), heroes in the party first. */
  private socketItems(m: MetaSave, items: TempleItem[]): void {
    const owned = ownedHeroes(m);
    const heroes = [...owned.filter((h) => m.activeParty.includes(h)), ...owned.filter((h) => !m.activeParty.includes(h))];
    for (const hero of heroes) {
      for (const slot of [GearSlot.Weapon, GearSlot.Armor]) {
        const kind = slot === GearSlot.Weapon ? 'weapon' : 'armor';
        const piece = `${heroLabel(hero)}'s ${kind}`;
        const classLevel = m.gearLevels.get(gearKey(hero, slot)) ?? 0;
        const own = heroGearLevel(m, hero, slot, classLevel);
        const n = socketCount(m, hero, slot);
        for (let i = 1; i <= n; ++i) {
          const key = socketKey(hero, slot, i);
          const id = m.sockets.get(key) ?? '';
          const row = id === '' ? undefined : rowOf(id);
          const anyOwned = [...m.sigils.keys()].some((c) => rowOf(c)?.slot === slot);
          const canChange = id !== '' || this.nextSigilFor(key) !== '';   // every sigil of this kind may be on other heroes
          items.push({
            column: 5, id: `Socket:${key}`, label: `${piece}${n > 1 ? ` ${i}` : ''}: ${row ? sigilLabel(m, id) : 'empty socket'}`,
            detail: `${row ? sigilText(row, sigilRank(m.sigils.get(id) ?? 0)) : canChange ? 'Tap to place a sigil.' : anyOwned ? `Every ${kind} sigil you own is on another hero: empty that socket to move one here.` : `No ${kind} sigil yet: bosses and Elites drop them.`} ` +
              `This ${kind} is at ${own} levels (the ${basicClassLabel(characterClass(hero)) || 'class'} has ${classLevel}).`,
            level: 0, maxLevel: 0, cost: 0, maxed: false, canBuy: canChange, action: canChange ? 'Change' : '',
          });
        }
        if (canOpenSocket(m, hero, slot)) {
          items.push({
            column: 5, id: `OpenSocket:${hero}:${slot}`, label: `Open a socket: ${piece}`,
            detail: `Only this hero's ${kind} counts ${kSocket.levelCost} levels less until the class climbs ${kSocket.levelCost} more`,
            level: 0, maxLevel: 0, cost: 0, maxed: false, canBuy: true, action: 'Open',
          });
        }
      }
    }
    // The collection, like an inventory (director Dec 15): each socketed sigil on its own card (it names its hero); unsocketed sigils of
    // one type and rank stack on one card ("Severing Edge x2"). Copy ids stay internal. A card with a spare of its type can Merge it in.
    for (const x of kSigils) {
      const all = copiesOf(m, x.id);
      const byRooms = (a: string, b: string): number => (m.sigils.get(b) ?? 0) - (m.sigils.get(a) ?? 0);
      const stacks: string[][] = all.filter((c) => socketOf(m, c) !== undefined).map((c) => [c]);
      const loose = new Map<number, string[]>();
      for (const c of all.filter((c) => socketOf(m, c) === undefined).sort(byRooms)) {
        const r = sigilRank(m.sigils.get(c) ?? 0);
        loose.set(r, [...(loose.get(r) ?? []), c]);
      }
      stacks.push(...[...loose.keys()].sort((a, b) => b - a).map((r) => loose.get(r)!));
      for (const stack of stacks) {
        const copy = stack[0];   // the stack's best-progressed copy stands for it
        const rooms = m.sigils.get(copy) ?? 0, rank = sigilRank(rooms), at = socketOf(m, copy);
        const where = at === undefined ? 'not socketed' : `in ${heroLabel(at.split('.')[0])}'s ${at.split('.')[1] === 'Weapon' ? 'weapon' : 'armor'}`;
        const next = roomsToNextRank(rooms);
        const from = mergeSourceFor(m, copy);
        const total = from === undefined ? rooms : rooms + (m.sigils.get(from) ?? 0) + kSocket.roomsPerRank;
        const after = sigilRank(total);
        const lost = after >= kSocket.maxRank && total > (kSocket.maxRank - 1) * kSocket.roomsPerRank ? total - (kSocket.maxRank - 1) * kSocket.roomsPerRank : 0;
        const armed = from !== undefined && this.armedMerge === copy;
        items.push({
          column: 6, id: from === undefined ? `Sigil:${copy}` : `MergeSigil:${copy}`, label: `${sigilLabel(m, copy)}${stack.length > 1 ? ` x${stack.length}` : ''}`,
          detail: `${x.slot === GearSlot.Weapon ? 'Weapon' : 'Armor'}, rank ${rank}. ${sigilText(x, rank)} ${rank >= kSocket.maxRank ? '' : `Rank ${kSocket.maxRank}: `}${sigilRank10Text(x)} ` +
            `Now ${where}${next > 0 ? `; next rank in ${next} rooms` : ''}.` +
            (from === undefined ? '' : armed ? ` TAP AGAIN to merge a spare (rank ${sigilRank(m.sigils.get(from) ?? 0)}) in for good: rank ${after}${lost > 0 ? ` (${lost} rooms past rank ${kSocket.maxRank} are lost)` : ''}.`
              : ` A spare ${x.name} (rank ${sigilRank(m.sigils.get(from) ?? 0)}) can be merged in: rank ${after}.`),
          level: rank, maxLevel: kSocket.maxRank, cost: 0, maxed: rank >= kSocket.maxRank, canBuy: from !== undefined,
          action: from === undefined ? `Rank ${rank}` : armed ? 'Confirm' : 'Merge', ...(from === undefined ? { gained: true } : {}),
        });
      }
    }
  }
  /** A hero's own piece level from the class level: its sockets cost levels until the class climbs back (Phase 8, per hero). */
  private readonly heroGear = (name: string, slot: GearSlot, level: number): number => {
    if (!this.opts.permanentGear) return level;
    const saved = gearTempleLevel(this.meta, name, slot);
    return heroGearLevel(this.meta, name, slot, saved) + Math.max(0, level - saved);   // levels that live in the run only (a test loadout) come on top of the cap
  };
  /** The company's gear limit: one band per dungeon it has opened. */
  private gearBandCap(): number { return bandCap(dungeonsOpenFor(this.meta)); }
  /** What a class level gives at most: levels past the band cap only make up for sockets. */
  private gearBonusPct(level: number): number {
    const top = this.opts.permanentGear && this.opts.companyRoster ? this.gearBandCap() : Infinity;
    return Math.round(Math.min(top, level) * this.gearConfig().gearBonusPerLevel * 100);
  }
  /** Sigils found this run, for the soak and the results (cleared when a run starts). */
  sigilsFound: string[] = [];
  private dungeon(): number { return 1; }
  /** Opens a socket on a class's capped weapon or armor (Equipment tab). */
  openGearSocket(owner: string, slot: GearSlot): boolean {
    if (this.flow.active() || !this.opts.permanentGear) return false;
    this.ensureMetaLoaded();
    if (!openSocket(this.meta, owner, slot)) return false;
    this.saveMeta();
    return true;
  }
  /** Puts an owned sigil in a socket (moving it if it sat elsewhere; '' empties the socket). Free (draft). */
  setSigilSocket(key: string, id: string): boolean {
    if (this.flow.active() || !this.opts.permanentGear) return false;
    this.ensureMetaLoaded();
    if (!setSocket(this.meta, key, id)) return false;
    this.saveMeta();
    return true;
  }
  /** The sigil copy whose Merge was tapped once and waits for the confirming tap ('' = none); any other Office action clears it. */
  private armedMerge = '';
  /** Merges a spare (unsocketed) copy of the same sigil into `copy` (Equipment tab). */
  mergeSigil(copy: string, from?: string): boolean {
    if (this.flow.active() || !this.opts.permanentGear) return false;
    this.ensureMetaLoaded();
    const src = from ?? mergeSourceFor(this.meta, copy);
    if (src === undefined || !mergeSigils(this.meta, copy, src)) return false;
    this.saveMeta();
    return true;
  }
  /** The next choice for a socket when tapped: each owned sigil of its kind in turn, then empty. */
  nextSigilFor(key: string): string {
    const slot = key.split('.').slice(-2, -1)[0] === 'Armor' ? GearSlot.Armor : GearSlot.Weapon;
    // Unsocketed copies only (a copy on another hero is left there), and none of a type this hero already carries elsewhere. Like an
    // inventory (director Dec 15): one step per type and rank, each the best-progressed copy of that stack; the socketed one counts as its own.
    const cur = this.meta.sockets.get(key) ?? '';
    const rank = (c: string): number => sigilRank(this.meta.sigils.get(c) ?? 0);
    const choices: string[] = [];
    for (const x of kSigils.filter((s) => s.slot === slot)) {
      const free = copiesOf(this.meta, x.id).filter((c) => c === cur || (socketOf(this.meta, c) === undefined && setSocketAllowed(this.meta, key, c)))
        .sort((a, b) => (this.meta.sigils.get(b) ?? 0) - (this.meta.sigils.get(a) ?? 0));
      const seen = new Set<number>();
      for (const c of free) {
        if (c === cur) { choices.push(c); continue; }
        if (seen.has(rank(c)) || (sigilType(cur) === x.id && rank(cur) === rank(c))) continue;
        seen.add(rank(c)); choices.push(c);
      }
    }
    const i = cur === '' ? -1 : choices.indexOf(cur);
    return i + 1 < choices.length ? choices[i + 1] : '';
  }

  /** Saves a settings change (volume, default speed) made directly on getMeta(). */
  saveSettings(): void { this.ensureMetaLoaded(); this.saveMeta(); }

  /** Found gear still waiting for the player to pick a hero (empty unless the gearChoice option is on). */
  getPendingGear(): readonly PendingGear[] { return this.flow.getPendingGear(); }
  /** Levels gained in this slot (permanent mode), or Temple plus this run's dungeon levels. */
  gearSlotLevel(className: string, slot: GearSlot): number { return this.heroGear(className, slot, gearLevel(this.meta, this.flow.getDungeonGear(), className, slot)); }
  /** Chance the next upgrade lands on this slot right now (1 in the old temporary mode). */
  gearUpgradeChance(className: string, slot: GearSlot): number { return this.flow.upgradeChanceFor(className, slot); }
  /** The player gives the oldest pending piece of gear to `className`. */
  /** `spend`: give it to a capped class anyway (the panel's choice when no class it shows can gain). */
  assignPendingGear(className: string, spend = false): boolean {
    if (!this.flow.assignGear(0, className, spend)) return false;
    this.syncMeta();
    return true;
  }

  private syncMeta(): void {
    let changed = false;
    const gold = this.flow.consumeGoldDelta();
    if (!this.noPayout() && gold !== 0) {   // a debug run pays nothing into the save: no Faith, no best floor, no permanent gear
      this.meta.gold = Math.min(kMetaMaxGold, Math.max(0, this.meta.gold + (gold > 0 ? Math.round(gold * vowMultiplier(this.meta)) : gold)));
      changed = true;
    }
    const floor = this.flow.getRun().floorNumber;
    if (!this.noPayout() && this.raiseSiteBest(floor)) {
      changed = true;
      if (checkSlotUnlock(this.meta)) {   // the fourth slot: saved now, announced on the HUD, on the results card and in the Office
        this.slotJustUnlocked = true;
        this.lastGearDropText = 'Milestone: a fourth party slot is open for good!';
        this.lastGearDropTime = this.clock;
      }
    }
    if (this.syncSigils()) changed = true;   // sigil finds and rank progress are saved at once, like gold
    if (changed) this.saveMeta();
    const drops = this.flow.consumeGearDrops();
    if (drops.length > 0) {
      for (const d of drops) {
        const weapon = d.slot === GearSlot.Weapon;
        const who = this.gearOwnerLabel(d.className);
        const what = `${who} ${weapon ? 'weapon' : 'armor'}`;
        this.lastGearDropText = d.landed
          ? `${what} +${d.dungeonLevel} (${weapon ? 'Damage' : 'Health'} +${this.gearBonusPct(d.dungeonLevel)}%)`
          : `The upgrade did not take: ${what} stays at +${d.dungeonLevel}`;
        this.lastGearDropTime = this.clock;
      }
      if (this.opts.permanentGear && drops.some((d) => d.landed)) this.saveMeta();   // the levels are permanent
      this.pushEssenceToSim();
      this.notify(RunChange.EssenceChanged);
    }
  }

  private applyMetaToFlow(flow: RunFlow = this.flow): void {
    flow.setPermanentGear(this.opts.permanentGear ? this.meta.gearLevels : undefined);
    flow.setGearCapBonus((c, s) => classSocketBonus(this.meta, c, s));
    flow.setSigilShop(() => this.opts.permanentGear && !this.noPayout());
    flow.setHeroCanGain((h, s, lv) => !this.opts.permanentGear || !this.opts.companyRoster || lv - socketCount(this.meta, h, s) * kSocket.levelCost < bandCap(flow.dungeonNumber()));   // a dungeon only fills its own band
    flow.setEssenceContext(this.meta.unlockedStats, new Map());
    flow.getDeck().locked = lockedEssences(this.meta);
    flow.getDeck().heroClasses = new Map(heroPathIds(this.meta));
    flow.getDeck().heroActives = new Map([...heroPathIds(this.meta).keys()].map((id) => [id, this.heroRow(id)?.AbilityId ?? ''] as [string, string]));
    flow.getDeck().heroAttacks = new Map([...heroPathIds(this.meta).keys()].filter((id) => this.heroRow(id)?.AutoKit).map((id) => [id, this.heroRow(id)?.AutoActionId ?? ''] as [string, string]));
  }

  /** Provisional advanced classes (none now; the Trapper was retired Dec 22) are offered only with this on: testing builds, and soaks that ask for it. */
  private provisionalClasses = false;
  setProvisionalClasses(on: boolean): void { this.provisionalClasses = on; }
  /** The advanced classes shown for a hero: those offered now, plus the one it already took. */
  private promotionPaths(hero: string): ReturnType<typeof offeredPathsOf> {
    const chosen = heroPath(this.meta, hero);
    const offered = offeredPathsOf(hero, this.provisionalClasses);
    return chosen && !offered.includes(chosen) ? [...offered, chosen] : offered;
  }

  /** Testing builds: the size of floors built from now on (the current floor keeps its layout). */
  setFloorSize(s: FloorSize): void {
    this.floorSize = normalizeFloorSize(s);
    this.flow.setFloorSize(this.floorSize);
  }

  /** Gives this save the Priestess, in the party if a slot is free. Never during a run: an older saved run keeps the rules it began with. */
  grantStartingPriest(): void {
    if (!this.opts.priestFromStart || this.opts.companyRoster || this.flow.active()) return;
    this.ensureMetaLoaded();
    if (this.meta.priestUnlocked) return;
    this.meta.priestUnlocked = true;
    if (!activeParty(this.meta).includes(rosterPriestClass()) && activeParty(this.meta).length < kActiveSlots) toggleActiveHero(this.meta, rosterPriestClass());
    this.saveMeta();
  }

  /** The best floor and the party when the run began (for the new-best XP bonus and who earns the XP). */
  private bestAtStart = 0;
  /** This run pays Renown at its end (false for test starts past Floor 1 and the shop test room). Saved with the run. */
  private renownOk = true;
  private runParty: string[] = [];
  /** What the last expedition paid each hero (for the results card). */
  private lastXp: { gained: number; levelUps: string[] } = { gained: 0, levelUps: [] };

  private flowStart(seed: number, testSetup: boolean): void {
    this.flow = this.newFlow();
    const debug = testSetup ? this.armedDebug : undefined;
    this.armedDebug = undefined;
    this.debugRun = debug;
    this.shopDebugRun = testSetup && this.armedShop;
    this.playtestSummary = undefined;
    this.lastXp = { gained: 0, levelUps: [] };   // a test run pays none, so its results must not show the last run's
    this.armedMerge = '';
    this.debugArrival = !!debug;
    this.formations = new Map();
    this.bossMults = debug ? { health: debug.bossHealthMult, damage: debug.bossDamageMult } : { health: 1, damage: 1 };
    this.stats.reset();
    this.flow.setGearChoice(this.opts.gearChoice);
    this.flow.setRecoveryMode(true);
    this.flow.setChestMode(this.opts.treasureChest);
    this.flow.setCardMode(this.opts.cards);
    this.ensureMetaLoaded();
    this.flow.setShopMode(this.opts.shop && (this.debugRun !== undefined || this.shopDebugRun || !vowEffects(this.meta).noShop));
    if (this.floorSize) this.flow.setFloorSize(this.floorSize);
    this.grantStartingPriest();
    if (this.opts.priestFromStart) this.flow.setPriestStart(this.meta.bestFloor < 2);
    this.applyMetaToFlow();
    this.tutorialStage = debug ? 0 : trainingStage(this.meta);
    this.tutorial = this.tutorialStage > 0;
    this.tutorialFail = undefined;
    this.lastRenown = undefined;
    this.lastQuests = [];
    this.lastRankUps = [];
    this.runQuests = [...this.meta.quests];
    this.downFloor = 0;
    this.flow.setTutorial(this.tutorial ? trainingRooms(this.tutorialStage) : undefined);
    if (this.tutorial) this.flow.setShopMode(false);
    this.flow.setSite(dungeonById(this.tutorial ? kHomeDungeon.id : this.lab ? this.lab.dungeon : this.nextSite ?? pickedDungeon(this.meta).id));
    this.bestAtStart = this.siteBest();
    this.runParty = activeParty(this.meta);
    this.flow.setStartParty(this.runParty);
    this.flow.setPriestOwned(this.meta.priestUnlocked);
    const priest = testSetup && this.nextRun.priest;
    const startFloor = testSetup ? this.nextRun.startFloor : 1;
    if (testSetup) this.nextRun = { startFloor: 1, priest: false };
    if (this.noPayout()) this.flow.setPermanentGear(undefined);   // levels found in a debug run or in Training live in the run only, never in the save
    this.renownOk = startFloor === 1 && !this.shopDebugRun;   // a test start past Floor 1 (or the shop test room) earns no Renown
    this.flow.start(seed, priest, startFloor);
    if (debug) applyFloor10Loadout(this.flow, debug);
  }

  private pushEssenceToSim(): void {
    this.pushStatsToSim();
    this.applyCardsToSim();
  }

  /** Every stat bonus a hero carries into a fight (Essence, gear, Sigils, level). Safe to apply again. */
  private pushStatsToSim(): void {
    if (!this.sim) return;
    applyEssenceToSim(this.sim, this.flow.getSidebar());
    applyGearToSim(this.sim, this.meta, this.flow.getDungeonGear(), this.gearConfig(), this.heroGear);
    if (this.opts.permanentGear) applySigilsToSim(this.sim, this.meta);
    applyLevelsToSim(this.sim, this.meta);
  }

  // ------------------------------------------------------------------------------------------ roguelite cards
  /** Hands each hero in the fight its cards (and the party its party cards). */
  private applyCardsToSim(): void {
    const sim = this.sim;
    if (!sim || !this.flow.cardsEnabled()) return;
    const deck = this.flow.getDeck();
    for (const u of sim.getUnits()) if (!u.enemy && !u.summon && !u.removed) sim.setCards(u.id, deck.ownedFor(u.name), deck.ranksFor(u.name));
    sim.setPartyCards(deck.ownedBy('*'), deck.ranksOf('*'));
  }
  cardsEnabled(): boolean { return this.flow.cardsEnabled(); }
  /** The 3 cards on offer now (empty when no pick is waiting) and how many picks are waiting in all. */
  getCardOffer(): { ids: readonly string[]; waiting: number; rankUp: boolean } {
    const ids = this.flow.currentOffer();
    return { ids, waiting: this.flow.getDeck().pending, rankUp: this.flow.getDeck().offerKind === 'rank' };
  }
  /** Rank (1..3) of an owned Essence. */
  cardRank(id: string): number { return this.flow.getDeck().rankOf(id); }
  pickCard(index: number): boolean {
    const id = this.flow.pickCard(index);
    if (id === '') return false;
    this.applyCardsToSim();
    this.takeRunSave(true);
    this.notify(RunChange.EssenceChanged);
    return true;
  }
  /** A hero's attack, ability and passive text with the cards taken so far folded in (the HUD's hero panel). */
  heroSkillsFor(cls: string): HeroSkill[] {
    const row = this.heroRow(cls);
    return row ? heroSkillsWithCards(row, this.flow.getDeck().ownedFor(cls), (id) => this.flow.getDeck().rankOf(id), (id) => this.essenceWho(id, cls)) : [];
  }
  /** Whose pronouns an Essence's text uses: the hero given (or the first party hero of its class) and the party hero its synergy needs. */
  essenceWho(id: string, hero?: string): CardWho {
    const d = cardDef(id);
    if (!d) return {};
    const need = d.needs[0];
    return { self: hero ?? (d.owner === '*' ? undefined : this.essenceFaceOf(d.owner)), partner: need === undefined ? undefined : this.essenceFaceOf(need) };
  }
  /** Whose face an Essence offer shows: a class Essence shows the first party hero of that class. */
  essenceFaceOf(owner: string): string {
    const party = this.flow.getRun().party;
    return party.find((p) => characterClass(p) === owner) ?? this.flow.getDeck().promotedTo(owner, party)[0] ?? owner;
  }
  /** Ids of the cards a hero uses, its class's included ('*' for the party's own). */
  cardsOf(owner: string): readonly string[] { return owner === '*' ? this.flow.getDeck().ownedBy(owner) : this.flow.getDeck().ownedFor(owner); }
  /** A card pick is on screen (the HUD shows it over the room whenever an offer exists in a live run). */
  private pickWaiting(): boolean { return this.flow.cardsEnabled() && this.flow.active() && this.flow.currentOffer().length > 0; }

  // ------------------------------------------------------------------------------------------ the combat manager part
  /** The signatures a hero may choose from now (none before it is promoted and at A rank). */
  signatureChoices(heroId: string): ReturnType<typeof signatureChoicesOf> { this.ensureMetaLoaded(); return signatureChoicesOf(this.meta, heroId); }
  /** The signature id a hero has chosen ('' for none or one that no longer fits). */
  chosenSignatureId(heroId: string): string { this.ensureMetaLoaded(); return signatureIds(this.meta).get(heroId) ?? ''; }
  /** A hero's class row as it stands now: a promoted roster hero's has its advanced class's stats, active and passive. */
  private heroRow(id: string): ClassDataRow | undefined { return this.data.findClassRow(id, heroPath(this.meta, id)?.id ?? ''); }

  /** The fight configuration the game builds for the current save (scripts/classTrial.ts). */
  liveCombatConfig(): CombatConfig { return this.combatConfig(); }
  private combatConfig(): CombatConfig {
    const cfg = defaultCombatConfig();
    cfg.heroPaths = heroPathIds(this.meta);
    cfg.heroSignatures = signatureIds(this.meta);
    cfg.enemyStatMult = Math.fround(this.opts.enemyMult * (this.tutorial ? kProgression.tutorialEnemyMult : 1));
    cfg.dungeonHealthMult = this.flow.site.healthMult;
    cfg.dungeonDamageMult = this.flow.site.damageMult;
    cfg.dungeonHaste = this.flow.site.haste;
    cfg.miracle.capacity += kGaugePerRank * sanctumRank(this.meta, 'Gauge');   // Sanctum: Deeper Gauge
    if (!this.debugRun) {   // Vows (director Nov 30)
      const vf = vowEffects(this.meta);
      cfg.vowEnemyHaste = vf.enemyHaste;
      cfg.vowEliteHealth = vf.eliteHealth;
      cfg.vowHeavyBlows = vf.heavyBlows;
    }
    if (this.opts.castTimes) installShippedCastTimes(cfg);
    cfg.randomEnemySpawn = true;
    cfg.hexMovement = true;   // director Dec 8: units stand on hexes and walk hex to hex
    cfg.executeSequence = true;   // director Nov 29: Execute plays as a timed sequence (reticle, slashes, ground effect) with damage on the impact frames
    cfg.swingAbilities = ['CrushingBlow', 'RootSlam', 'TailSweep'];   // the Brute's Crushing Blow replaces a swing instead of casting on its own
    cfg.swingRedirect = new Map([['CrushingBlow', 0.6]]);   // DRAFT 60%: the share of the telegraph in which a bodyguard can take the blow; it does nothing in the live game while swingBodyguard is off
    cfg.percentBlows = new Map([['CrushingBlow', kPlacement.crushingBlowHealthShare]]);   // director Dec 8 (PLACEHOLDER 25%, data/PlacementData.csv): the Brute's Crushing Blow takes a share of the target's max health, then defense applies
    // Dec 8: no bodyguard in the live game: a Crushing Blow lands on the hero it was aimed at (CombatConfig.swingBodyguard stays off).
    cfg.passiveSwingEvery = new Map([['Cleave', 3]]);   // director Nov 23, Warrior passive Steel Arc: every 3rd swing also hits every enemy close by (DRAFT: 3)
    cfg.abilityReachMult = new Map([['Execute', 1.6]]);   // director Nov 28: Execute reaches 40% past melee (DRAFT) so an Assassin chasing a target just out of reach still casts
    cfg.lowHealthPassives = new Map([['PrimalFury', 0.5]]);   // director Nov 23, Barbarian passive Primal Fury: +30% attack speed and 20% lifesteal below half health (effect rows PrimalFury_1/2)
    cfg.selfCastRange = 450;   // a self-cast that waits for an enemy (Shield Brace) fires when one is within 450 (draft), not only in melee reach
    cfg.holdCooldowns = true;   // director Nov 23: cooldown timers hold between rooms; abilities keep their timers between rooms
    cfg.flankerBonus = 0.3;   // director Nov 23, Assassin passive Flanker: +30% damage to an enemy attacking a different hero (DRAFT)
    cfg.momentum = { perStack: 0.05, max: 5 };   // director Nov 23, Mage passive Arcane Momentum: each bolt on the same target adds 5%, up to 5 stacks (DRAFT)
    cfg.mercy = { fraction: 1.0, capFraction: 0.15, seconds: 10 };   // director Nov 23, Priest passive Mercy: overheal becomes a shield (DRAFT)
    const rules = this.rules();
    // Who the rules' class names and advanced classes reach: a test fight's heroes, or a run's owned heroes with the classes they hold.
    const ruleHeroes = this.lab ? this.lab.heroes : ownedHeroes(this.meta).map((id) => ({ id }));
    const rulePaths: Record<string, string> = this.lab ? labPaths(this.lab) : Object.fromEntries(heroPathIds(this.meta));
    for (const [key, mult] of Object.entries(rules?.numbers ?? {})) {
      const [kind, name] = key.split(':');
      if (kind === 'cooldown') cfg.abilityCooldownMult.set(name, (cfg.abilityCooldownMult.get(name) ?? 1) * mult);
      else if (kind !== 'size') {   // sprite size is drawing only (unitView); a class's number goes to each of its heroes
        // An advanced class's own health and damage go to the heroes that fight as it; a basic class's, to those still basic (director, Dec 20).
        const paths = rulePaths;
        const statKind = kind === 'health' || kind === 'damage';
        const advanced = advancedClassById(name) !== undefined;
        const heroes = ruleHeroes.filter((h) => advanced ? paths[h.id] === name : characterById(h.id)?.Class === name && !(statKind && paths[h.id]));
        for (const unit of heroes.length ? heroes.map((h) => h.id) : advanced ? [] : [name]) cfg.unitStatMult.set(`${kind}:${unit}`, mult);
      }
    }
    for (const [key, v] of Object.entries(rules?.castTimes ?? {})) {
      const [kind, name] = key.split(':');
      if (kind === 'all') cfg.castTimeScale = v;
      else if (kind === 'ability') cfg.abilityCastTimes.set(name, v);
      else if (kind === 'healcast') cfg.autoHealCastTimes.set(name, v);
      else {
        const table = cfg.autoCastTimes.has(name) ? cfg.autoCastTimes : cfg.autoWindups;
        // The damage cast alone: a healer's heal keeps its shipped time unless it was changed too.
        if (rules!.castTimes[`healcast:${name}`] === undefined) cfg.autoHealCastTimes.set(name, table.get(name) ?? 0);
        // A caster or healer stays cast-bound: at 0 a healer's heal would fall back to the swing timer too.
        table.set(name, table === cfg.autoCastTimes ? Math.max(0.1, v) : v);
      }
    }
    if (rules?.healthPerFloor !== undefined) cfg.floorHealthScaling = 1 + rules.healthPerFloor / 100;
    if (rules?.damagePerFloor !== undefined) cfg.floorDamageScaling = 1 + rules.damagePerFloor / 100;
    for (const [key, ids] of Object.entries(rules?.tactics ?? {})) {   // behaviors, each side by its own switch (the laboratory and playtest runs)
      const heroes = ruleHeroes.filter((h) => characterById(h.id)?.Class === key).map((h) => h.id);
      if (heroes.length ? !rules!.features.heroTactics : !rules!.features.enemyTactics) continue;
      const slotted = rules!.features.slots ? ids : ids.slice(0, 1);   // without priority slots only the first applies
      for (const unit of heroes.length ? heroes : [key]) cfg.tactics.set(unit, slotted);
    }
    if (!this.lab && rules?.features.heroTactics) {   // the behaviors the player picked for the party in the game itself (director Dec 21)
      for (const h of ruleHeroes) {
        const ids = this.meta.heroTactics.has(h.id) ? this.heroActive(h.id) : [];
        if (ids.length) cfg.tactics.set(h.id, ids);
      }
    }
    cfg.tacticReassess = rules?.features.reassess === true;
    cfg.tacticMovement = rules?.features.movementTactics === true;
    cfg.tacticHoldHealerException = rules?.features.holdHealerException === true;
    installChampion(cfg, this.flow.site.bossMinions, this.flow.site.boss);   // the boss fight (made as the Goblin Champion): Crushing Strike and Sweeping Cleave ride the swing, Call Reinforcements, boss multipliers
    cfg.bossHealthMult = this.bossMults.health;
    cfg.bossDamageMult = this.bossMults.damage;
    cfg.fizzleOnTargetDeath = true;   // director Dec 19: a basic cast on a target that dies stops at once and the next one starts
    cfg.lastHealerAttacks = true;   // a lone Shaman attacks instead of healing itself
    cfg.healerSmitesWhenIdle = true;   // a Priest with nobody to heal closes in and casts Searing Light
    cfg.greaterSpiritPersists = true;   // a Greater Spirit waits out the gap between fights
    return cfg;
  }

  /** Who a Sanctum stat unlock helps, as the Sanctum shows it: 'every class', or the classes the company can field (the basic classes with
   *  the company roster, director Dec 14). Undefined when none of them can use it, and for Range: reach is whole hexes in the game
   *  (hexMovement is always on), which the Range stat does not change (director Dec 14: hidden until a hex version exists). */
  private statUnlockClasses(name: string, classes: readonly string[]): string | undefined {
    if (name === 'Range') return undefined;
    if (classes.length === 0) return 'every class';
    if (!this.opts.companyRoster) return classes.join(', ');
    const names = kBasicClassIds.filter((c) => classes.includes(c)).map((c) => basicClassLabel(c));
    return names.length > 0 ? names.join(', ') : undefined;
  }

  /** The shipped numbers behind the testing menu's absolute rows, from a scratch sim at each class's base stats (no gear, essence or blessings,
   *  before enemy defense): per hero its auto damage, swing or cast seconds and heal amount; per ability its cooldown, cast seconds and strength
   *  (damage per target, heal per ally, Rage's attack-speed bonus, a spirit's heal). */
  tuneBases(): TuneBases {
    const lab = this.lab, carried = this.liveRules;
    this.lab = undefined;   // the shipped numbers, even while a test fight is on
    this.liveRules = undefined;
    const cfg = this.combatConfig();
    this.lab = lab;
    this.liveRules = carried;
    const sim = new CombatSim(this.data, 1, cfg);
    const heroes: TuneBases['heroes'] = {};
    for (const cls of [...kHeroOrder, ...kBasicClassIds]) {   // the roster characters tune under their basic class
      const u = sim.getUnit(sim.addPartyUnit(cls));
      if (!u) continue;
      const damage = u.stats.get(StatId.Damage), as = Math.max(1e-6, u.stats.get(StatId.AttackSpeed));
      const cast = cfg.castTimeScale > 0 ? cfg.autoCastTimes.get(cls) ?? 0 : 0;   // > 0: cast-bound, no swing timer
      const power = cast > 0 ? cast * as : 1;   // a longer cast hits (and heals) harder, so DPS stays what ClassData says
      heroes[cls] = { rawDamage: damage, damage: damage * power, swing: cast > 0 ? cast : 1 / as, cast, heal: kHealBase * u.autoHealScale * u.healFloorMult * power,
        health: u.stats.get(StatId.Health), defensePct: u.stats.get(StatId.DefensePercent) };
    }
    const abilities: TuneBases['abilities'] = {};
    for (const [id, owner] of kTuneAbilityOwners) {
      const ownerDamage = heroes[owner]?.rawDamage ?? 0;
      const fx = this.data.effects.filter((e) => e.AbilityId === id).sort((a, b) => a.Order - b.Order);
      const dmg = fx.find((e) => e.Type === 'Damage' || e.Type === 'Rush');
      const heal = fx.find((e) => e.Type === 'Heal');
      const rage = fx.find((e) => e.Stat === 'AttackSpeed');
      let power = 0;
      if (dmg) power = dmg.Value * ownerDamage;
      else if (heal) power = heal.Value * kHealBase;
      else if (rage) power = rage.Value;
      else if (id === 'SpiritHeal') power = cfg.spiritHealScale * kHealBase;
      else if (id === 'GreaterSpirit') power = cfg.greaterSpiritHealScale * kHealBase;
      abilities[id] = { cooldown: this.data.findAbility(id)?.Cooldown ?? 0, cast: cfg.abilityCastTimes.get(id) ?? 0, power, opener: 0, recovery: 0 };
    }
    // Enemies: swing time, and per enemy ability its cooldown, windup as shown (elites and bosses stretch it), first use and recovery.
    const enemies: TuneBases['enemies'] = {};
    for (const e of this.data.enemies) enemies[e.Name] = { swing: 1 / Math.max(1e-6, e.BaseStats.AttackPerSec) };
    for (const [id, owner] of kTuneEnemyAbilities) {
      const boss = this.data.enemies.find((e) => e.Name === owner)?.IsBoss ?? false;
      const swing = cfg.swingAbilities.includes(id);
      abilities[id] = {
        cooldown: this.data.findAbility(id)?.Cooldown ?? 0, cast: (cfg.abilityCastTimes.get(id) ?? 0) * (boss ? cfg.eliteWindupFactor : 1), power: 0,
        opener: swing ? cfg.abilityOpener.get(id) ?? cfg.enemyOpenerSeconds : 0, recovery: cfg.abilityRecovery.get(id) ?? 0,
      };
    }
    return { heroes, enemies, abilities };
  }

  private setPartyEntry(door: number): void {
    this.entryDoor = door;
    this.sim?.setPartyEntry(door);
  }

  // ------------------------------------------------------------------------------------------ hex placement (director Dec 8)
  setPlacementMode(on: boolean): void { this.placementOn = this.liveRules ? this.liveRules.features.positioning : on; }
  setWagerMode(on: boolean): void { if (!this.lab && !this.liveRules) this.wagersOn = on; }   // a test fight's switch wins over the tuning menu
  /** The wager on offer at this placement pause (none in Training or boss rooms). */
  wagerOffer(): { wager: Wager; taken: boolean } | undefined {
    return this.placing && this.wagersOn && this.wager ? { wager: this.wager, taken: this.wagerTaken } : undefined;
  }
  /** Takes the offered wager, or puts it back. */
  toggleWager(): void { if (this.wagerOffer()) this.wagerTaken = !this.wagerTaken; }
  /** Every hex of the room (drawn faintly while placing). */
  placementGrid(): readonly Hex[] { return this.grid; }
  /** The hexes the party may stand on while placing. */
  placementZone(): readonly Hex[] { return this.zone; }
  /** Where each living hero stands (in party order) while placing. */
  placementHeroes(): { name: string; hex: Hex }[] {
    const out: { name: string; hex: Hex }[] = [];
    if (!this.sim) return out;
    for (const u of this.sim.getUnits()) if (!u.enemy && !u.summon && !u.removed && u.alive) out.push({ name: u.name, hex: worldToHex(u.x, u.y) });
    return out;
  }
  placementEnemies(): Hex[] {
    const out: Hex[] = [];
    if (!this.sim) return out;
    for (const u of this.sim.getUnits()) if (u.enemy && !u.removed && u.alive) out.push(worldToHex(u.x, u.y));
    return out;
  }

  /** Intent lines (director Dec 8): from each enemy to the hero it would attack first, in world units, from where everyone stands now. */
  placementIntents(): { from: { x: number; y: number }; to: { x: number; y: number }; hero: string }[] {
    if (this.rules() && !this.rules()!.features.intents) return [];
    const sim = this.sim;
    if (!sim || !this.placing) return [];
    const out: { from: { x: number; y: number }; to: { x: number; y: number }; hero: string }[] = [];
    for (const i of sim.enemyIntents()) {
      const e = sim.getUnit(i.enemy), h = sim.getUnit(i.target);
      if (e && h) out.push({ from: { x: e.x, y: e.y }, to: { x: h.x, y: h.y }, hero: h.name });
    }
    return out;
  }
  /** Hero intent lines (director Dec 8): from each hero to the enemy it would attack first, in world units. */
  placementHeroIntents(): { from: { x: number; y: number }; to: { x: number; y: number } }[] {
    if (this.rules() && !this.rules()!.features.intents) return [];
    const sim = this.sim;
    if (!sim || !this.placing) return [];
    const out: { from: { x: number; y: number }; to: { x: number; y: number } }[] = [];
    for (const i of sim.heroIntents()) {
      const h = sim.getUnit(i.hero), e = sim.getUnit(i.target);
      if (h && e) out.push({ from: { x: h.x, y: h.y }, to: { x: e.x, y: e.y } });
    }
    return out;
  }

  /** Positional passives (Aura passives with an adjacency selector) as the party stands now: who a Fighter's Shield Wall covers, and
   *  whether a hero that needs room (Steady Aim, Least Effort) has it. Read from the passive's own effect row, so new data rows work. */
  placementAuras(): PlacementAura[] {
    const out: PlacementAura[] = [];
    const sim = this.sim;
    if (!sim || !this.placing) return out;
    const live = sim.getUnits().filter((u) => !u.removed && u.alive && !u.summon);
    const heroes = live.filter((u) => !u.enemy), enemies = live.filter((u) => u.enemy);
    const hx = (u: { x: number; y: number }): Hex => worldToHex(u.x, u.y);
    const adj = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => hexDistance(hx(a), hx(b)) === 1;
    for (const h of heroes) {
      for (const id of [this.heroRow(h.name)?.PassiveId ?? '', characterById(h.name)?.PersonalPassiveId ?? '']) {
        const p = passiveById(id);
        if (!p || p.Trigger !== 'Aura') continue;
        const eff = this.data.effects.find((e) => e.AbilityId === id);
        if (!eff) continue;
        if (eff.TargetSelector === 'AdjacentAllies') {
          const cov = heroes.filter((o) => o !== h && adj(o, h));
          for (const o of cov) out.push({ hex: hx(o), hero: o.name, label: p.Name, on: true, owner: false });
          // Wide Wall: a second band 2 hexes out, at a share of the wall's strength.
          const wide = h.cards.has('f_wide_wall') ? heroes.filter((o) => o !== h && hexDistance(hx(o), hx(h)) === 2) : [];
          for (const o of wide) out.push({ hex: hx(o), hero: o.name, label: p.Name, on: true, owner: false, outer: true });
          const n = cov.length + wide.length;
          const what = wide.length > 0 ? `covers ${cov.length} + ${wide.length} wide` : `covers ${cov.length}`;
          out.push({ hex: hx(h), hero: h.name, label: n > 0 ? `${p.Name}: ${what}` : `${p.Name}: no one beside ${pronounOf(h.name, 'him')}`, on: n > 0, owner: true });
        } else if (eff.TargetSelector === 'SelfIfNoEnemyAdjacent') {
          const on = !enemies.some((e) => adj(e, h));
          out.push({ hex: hx(h), hero: h.name, label: on ? p.Name : `${p.Name}: enemy beside`, on, owner: true });
        } else if (eff.TargetSelector === 'SelfIfNoAllyAdjacent') {
          const on = !heroes.some((o) => o !== h && adj(o, h));
          out.push({ hex: hx(h), hero: h.name, label: on ? p.Name : `${p.Name}: needs room`, on, owner: true });
        }
      }
    }
    return out;
  }

  /** Snaps the room's enemies and the party onto hexes and holds the fight until confirmPlacement. */
  private beginPlacement(): void {
    const sim = this.sim!, cfg = sim.config();
    this.zone = partyZone(this.entryDoor, cfg.arenaW, cfg.arenaH, cfg.enemyEdgeMargin, kHexSize, this.rules()?.features.extraRow === true);
    this.grid = roomHexes(cfg.arenaW, cfg.arenaH, cfg.enemyEdgeMargin, kHexSize, true);
    const inZone = new Set(this.zone.map(hexKey));
    const enemyHexes = roomHexes(cfg.arenaW, cfg.arenaH, cfg.enemyEdgeMargin).filter((h) => !inZone.has(hexKey(h)));
    // Terrain hexes (placement pass, Dec 13): rolled from the fight seed and the room alone (a resume gets the same ones); none in
    // Training or boss rooms. Units are snapped around Embers so no one starts the fight burning.
    const spec = this.flow.pendingFightSpec();
    const terrain = rollTerrain(this.lab ? BigInt(kLabRoomSeed) : spec.seed, this.zone, this.grid, this.entryDoor, cfg.arenaW, cfg.arenaH,
      !this.flow.isTutorial() && spec.room !== RoomType.Boss && this.flow.fightPending());
    sim.setTerrain(terrain);
    this.wagerTaken = false;
    this.wager = this.flow.isTutorial() || spec.room === RoomType.Boss ? undefined : rollWager(spec.seed, this.flow.getPotions() > 0);
    const taken = new Set<string>([...terrain].filter(([, t]) => t === Terrain.Embers).map(([k]) => k));
    for (const u of sim.getUnits()) {
      if (!u.enemy || u.removed || !u.alive) continue;
      const h = nearestFreeHex(u.x, u.y, enemyHexes, taken);
      if (!h) continue;
      taken.add(hexKey(h));
      const m = sim.mutableUnit(u.id)!, p = hexCenter(h);
      m.x = p.x;
      m.y = p.y;
    }
    // The party takes the hexes it was last placed on for this side. Those heroes go first, so a hero with no saved hex cannot take one;
    // a saved hex now under Embers (or otherwise taken) gives the free hex nearest to it.
    const saved = this.formations.get(this.formationSide());
    const party = sim.getUnits().filter((u) => !u.enemy && !u.summon && !u.removed && u.alive);
    // Saved spots that still exist go before one that does not (the 4th row switched off), so it cannot take another hero's.
    const rank = (name: string): number => {
      const h = saved?.get(name);
      return !h ? 2 : this.zone.some((z) => sameHex(z, h)) && !taken.has(hexKey(h)) ? 0 : 1;
    };
    party.sort((a, b) => rank(a.name) - rank(b.name));
    for (const u of party) {
      const want = saved?.get(u.name);
      const from = want ? hexCenter(want) : u;
      const h = nearestFreeHex(from.x, from.y, this.zone, taken);
      if (!h) continue;
      taken.add(hexKey(h));
      const m = sim.mutableUnit(u.id)!, p = hexCenter(h);
      m.x = p.x;
      m.y = p.y;
    }
    this.rollEnemyBehaviors(spec.seed);
    this.placing = true;
  }

  /** In the game itself every enemy of a fight rolls a behavior at random, the default among the choices, so some fights have none special
   *  (director Dec 21). From the fight's seed, so a reloaded fight gets the same ones. The laboratory sets its own. */
  private rollEnemyBehaviors(seed: bigint): void {
    const sim = this.sim, rules = this.rules();
    if (!sim || this.lab || !rules?.features.enemyTactics) return;
    const book = sim.config().tactics;
    for (const key of [...book.keys()]) if (key.includes('#')) book.delete(key);
    const pool = ['', ...[...kTactics.values()].filter((t) => t.side !== 'hero').map((t) => t.id)];
    const rng = new Rng(seed ^ 0x7ac71c5n);
    for (const u of sim.getUnits()) {
      if (!u.enemy || u.summon || u.removed || u.wagerExtra) continue;
      const id = pool[rng.nextInt(0, pool.length - 1)];
      if (id) book.set(sim.tacticKey(u.id), [id]);
    }
  }

  /** The behaviors a hero has to choose from in the game: its pool (two starters, then what it learned, up to its rank's available count). */
  heroPool(heroId: string): string[] { return [...poolOf(this.heroScope(heroId), this.heroRank(heroId), this.meta.heroKnown.get(heroId) ?? []), ...signatureBehaviors(chosenSignature(this.meta, heroId)?.id ?? '')]; }
  /** Where a hero's behaviors come from: its basic class, then its advanced class once promoted. */
  private heroScope(heroId: string): string[] { const path = heroPath(this.meta, heroId)?.id; return path ? [characterById(heroId)?.Class ?? '', path] : [characterById(heroId)?.Class ?? '']; }
  /** What a hero could learn now and how many picks are open at its rank. */
  heroLearnable(heroId: string): { options: string[]; pending: number } {
    return learnable(this.heroScope(heroId), this.heroRank(heroId), this.meta.heroKnown.get(heroId) ?? []);
  }
  /** Puts a hero's active behaviors on its unit in the pending fight (after any change to its pool or column). */
  private syncHeroTactics(heroId: string): void {
    const sim = this.sim;
    if (!sim) return;
    const ids = this.heroActive(heroId);
    if (ids.length) sim.config().tactics.set(heroId, ids); else sim.config().tactics.delete(heroId);
  }
  /** The hero learns a behavior (an open pick, an eligible behavior; only between fights). Returns whether it did. */
  learnBehavior(heroId: string, id: string): boolean {
    if (this.lab || !this.behaviorsEditable() || !this.rules()?.features.heroTactics) return false;
    const t = kTactics.get(id);
    const open = this.heroLearnable(heroId);
    if (!t || !eligibleFor(t, this.heroScope(heroId), this.heroRank(heroId)) || open.pending <= 0 || !open.options.includes(id)) return false;
    this.meta.heroKnown.set(heroId, [...(this.meta.heroKnown.get(heroId) ?? []), id]);
    this.saveMeta();
    this.notify(RunChange.RoomChanged);
    return true;
  }
  /** The hero gives up a behavior it learned (a starter stays); it leaves the hero's column too. Free (director Dec 21: changes cost nothing). */
  forgetBehavior(heroId: string, id: string): boolean {
    if (this.lab || !this.behaviorsEditable() || !this.rules()?.features.heroTactics) return false;
    const known = this.meta.heroKnown.get(heroId) ?? [];
    if (!known.includes(id)) return false;
    const rest = known.filter((x) => x !== id);
    if (rest.length) this.meta.heroKnown.set(heroId, rest); else this.meta.heroKnown.delete(heroId);
    const col = this.meta.heroTactics.get(heroId);
    if (col) { const next = col.filter((x) => x !== id); if (next.length) this.meta.heroTactics.set(heroId, next); else this.meta.heroTactics.delete(heroId); }
    this.saveMeta();
    this.syncHeroTactics(heroId);
    this.notify(RunChange.RoomChanged);
    return true;
  }
  /** Tells which behaviors a hero lost from its column because it can no longer have them (a class or rank change, an old save), and removes them.
   *  One line per hero, for the guild screen to show; empty when nothing changed. */
  takeBehaviorNotices(): string[] {
    const out: string[] = [];
    for (const [heroId, col] of [...this.meta.heroTactics]) {
      const pool = this.heroPool(heroId), lost = col.filter((x) => x !== kDefaultTile && !pool.includes(x));
      if (lost.length === 0) continue;
      const next = col.filter((x) => !lost.includes(x));
      if (next.length) this.meta.heroTactics.set(heroId, next); else this.meta.heroTactics.delete(heroId);
      out.push(`${characterById(heroId)?.Name ?? heroId} lost: ${lost.map((x) => kTactics.get(x)?.name ?? x).join(', ')}`);
      this.syncHeroTactics(heroId);
    }
    if (out.length) this.saveMeta();
    return out;
  }
  /** How many behaviors a hero uses at once: the slots of its guild rank, one without priority slots. */
  heroSlots(heroId: string): number { return this.rules()?.features.slots ? this.heroRank(heroId).slots : 1; }
  /** A hero's guild rank, read from its own level (director Dec 21: rank follows level; every hero has its own rank and behaviors). */
  heroRank(heroId: string): Rank { return rankOfLevel(heroLevel(this.meta, heroId)); }
  /** A hero's column, top to bottom, with 'default' as a tile of its own. */
  heroOrder(heroId: string): string[] { return partyOrder(this.meta.heroTactics.get(heroId) ?? [], this.heroPool(heroId)); }
  /** The behaviors in use for a class: those above 'default', the first open slots of them. */
  heroActive(heroId: string): string[] { return activeTactics(this.heroOrder(heroId), this.heroSlots(heroId)); }

  /** Sets a hero's column (during preparation); the saved order and the live preparation both change. */
  private storeHeroOrder(heroId: string, order: readonly string[]): void {
    const sim = this.sim, next = [...order];
    const same = next.join() === this.heroOrder(heroId).join();
    if (same) return;
    if (next.join() === partyOrder([], this.heroPool(heroId)).join()) this.meta.heroTactics.delete(heroId);
    else this.meta.heroTactics.set(heroId, next);
    this.saveMeta();
    if (!sim) return;
    const ids = activeTactics(next, this.heroSlots(heroId));
    if (ids.length) sim.config().tactics.set(heroId, ids);
    else sim.config().tactics.delete(heroId);
    this.notify(RunChange.RoomChanged);
  }

  /** Moves a behavior one tile up or down the party's column (director Dec 21). */
  moveHeroTactic(heroId: string, id: string, by: -1 | 1): void {
    if (this.lab || !this.behaviorsEditable() || !this.rules()?.features.heroTactics) return;
    this.storeHeroOrder(heroId, moveTactic(this.heroOrder(heroId), id, by));
  }

  /** Drops a behavior on tile `to` of the party's column (0 is the top), the others shifting (director Dec 21). */
  reorderHeroTactic(heroId: string, id: string, to: number): void {
    if (this.lab || !this.behaviorsEditable() || !this.rules()?.features.heroTactics) return;
    const rest = this.heroOrder(heroId).filter((x) => x !== id);
    if (!this.heroOrder(heroId).includes(id)) return;
    rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
    this.storeHeroOrder(heroId, rest);
  }

  /** Switches a behavior on (just above 'default', if a slot is free) or off (just under it); '' puts the column back as it started. */
  setHeroTactic(heroId: string, id: string, raise = false): void {
    if (this.lab || !this.behaviorsEditable() || !this.rules()?.features.heroTactics) return;
    if (raise) { this.moveHeroTactic(heroId, id, -1); return; }
    const order = this.heroOrder(heroId);
    if (id === '') { this.storeHeroOrder(heroId, partyOrder([], this.heroPool(heroId))); return; }
    const without = order.filter((x) => x !== id), d = without.indexOf(kDefaultTile);
    if (order.indexOf(id) < order.indexOf(kDefaultTile)) { this.storeHeroOrder(heroId, [...without.slice(0, d + 1), id, ...without.slice(d + 1)]); return; }   // off
    const slots = this.heroSlots(heroId);
    if (d >= slots) { if (slots === 1) this.storeHeroOrder(heroId, [id, ...without]); return; }   // a full column takes no more (one slot: swap)
    this.storeHeroOrder(heroId, [...without.slice(0, d), id, ...without.slice(d)]);
  }

  /** No entry door (a run or floor start) uses the West zone, so it shares West's formation. */
  private formationSide(): number { return this.entryDoor < 0 ? 3 : this.entryDoor; }

  /** Moves a hero to a hex of the party's zone; a hero already there swaps places. */
  placeHero(name: string, hex: Hex): boolean {
    const sim = this.sim;
    if (!this.placing || !sim || !this.zone.some((h) => sameHex(h, hex))) return false;
    const heroes = sim.getUnits().filter((u) => !u.enemy && !u.summon && !u.removed && u.alive);
    const me = heroes.find((u) => u.name === name);
    if (!me) return false;
    const from = worldToHex(me.x, me.y);
    if (sameHex(from, hex)) return true;
    const other = heroes.find((u) => u !== me && sameHex(worldToHex(u.x, u.y), hex));
    const to = hexCenter(hex), back = hexCenter(from);
    if (other) { const o = sim.mutableUnit(other.id)!; o.x = back.x; o.y = back.y; }
    const m = sim.mutableUnit(me.id)!;
    m.x = to.x;
    m.y = to.y;
    // The laboratory restarts the fight when a setting changes (a behavior, say), so a move is kept at once, not at Start Fight.
    if (this.lab) this.keepFormation();
    return true;
  }

  /** Remembers where the party stands, for this side. */
  private keepFormation(): void {
    const side = this.formationSide();
    const kept = this.formations.get(side) ?? new Map<string, Hex>();   // a fallen hero keeps their spot for when they are back
    for (const h of this.placementHeroes()) {
      for (const [other, hex] of kept) if (sameHex(hex, h.hex)) kept.delete(other);   // the hex now belongs to whoever stands on it
      kept.set(h.name, h.hex);
    }
    this.formations.set(side, kept);
  }

  /** The Start Fight button: the fight begins with the party where it was placed. */
  confirmPlacement(): void {
    if (!this.placing) return;
    this.keepFormation();
    if (!this.wagersOn || !this.wagerTaken) this.wager = undefined;   // from here on `wager` is the one in force
    this.placing = false;
    this.beginFight();
    this.afterFightBegan();
  }

  private beginFight(): void {
    const sim = this.sim!;
    this.staged = false;
    sim.partyBuff = this.flow.buffTotals();
    sim.potions = this.flow.getPotions();
    sim.potionBelow = this.flow.config().potionBelow;
    sim.potionHeal = this.flow.config().potionHeal;
    const w = this.wager;
    if (w?.id === 'hardened') sim.raiseEnemyHealth(1 + w.amount);
    else if (w?.id === 'reinforced') sim.scheduleWave(w.amount, [this.flow.site.melee], this.flow.pendingFightSpec().floor, true);
    else if (w?.id === 'dry_belt') sim.potionBelow = 0;   // the belt is kept, nothing in it fires
    sim.startFight();
    this.trackStats(sim);
    this.pushBuffsToSim();
    this.accumulator = 0;
    this.finishHandled = false;
    this.bodiesCleared = false;
    this.subscribeKills();
  }

  /** Feeds the Expedition Report: damage dealt and taken, filed under the room the party is in. */
  private trackStats(sim: CombatSim): void {
    this.labMetrics = this.lab ? new LabMetrics(sim) : undefined;
    for (const u of sim.getUnits()) if (!u.enemy && !u.summon && !u.removed) this.stats.noteHero(u.name);
    this.stats.attach(sim, this.data, () => {
      const run = this.flow.getRun();
      const node = run.floor.nodes[run.currentNode];
      return { floor: run.floorNumber, node: run.currentNode, type: node ? roomTypeName(node.type) : '?' };
    });
  }

  private subscribeKills(): void {
    if (!this.sim || this.killSubSim === this.sim) return;
    this.killSubSim = this.sim;
    // Kills are paid from the combat bus (the sim, and so its bus, is new after a first fight).
    this.sim.getBus().subscribe('EnemyKilled', () => {
      if (!this.flow.active() || !this.flow.fightPending()) return;
      this.flow.onEnemyKilled();
      this.notify(RunChange.EssenceChanged);
    });
  }

  private prepareNextFight(): void {
    if (!this.sim || this.sim.getState() === FightState.Running) return;
    this.sim.prepareNextFight();
    ++this.fightSerial;
  }

  private addWave(spec: { hasWave: boolean; waveAtSeconds: number; waveEnemies: string[]; floor: number }): void {
    if (spec.hasWave) this.sim!.scheduleWave(Math.fround(spec.waveAtSeconds), spec.waveEnemies, spec.floor);
  }

  /** The living party with the spot each takes at the start of the next fight (GetPartyActors), keyed by class name. */
  partyFormation(): { name: string; x: number; y: number }[] {
    const out: { name: string; x: number; y: number }[] = [];
    if (!this.sim) return out;
    let slot = 0;   // every party unit counts, the fallen included, so the spots match PrepareNextFight
    for (const u of this.sim.getUnits()) {
      if (u.enemy || u.summon || u.removed) continue;
      const s = slot++;
      if (!u.alive) continue;
      const p = this.sim.partySlotPosition(s);
      out.push({ name: u.name, x: p.x, y: p.y });
    }
    return out;
  }

  /** The walk ended: the party stands where the view put it (CommitPartyPositions). */
  commitPartyPositions(pos: ReadonlyMap<string, { x: number; y: number }>): void {
    if (!this.sim) return;
    for (const u of this.sim.getUnits()) {
      if (u.enemy || u.summon || u.removed) continue;
      const p = pos.get(u.name);
      if (p) { u.x = p.x; u.y = p.y; }
    }
  }

  /** The party walked out of the room: the finished fight's bodies stay there (ClearNonPartyActors). */
  clearNonPartyActors(): void {
    if (!this.sim || this.staged) return;
    this.bodiesCleared = true;
  }

  private despawnDeadParty(): void {
    if (!this.sim) return;
    for (const u of this.sim.getUnits()) if (!u.enemy && !u.summon && !u.removed && !u.alive) this.despawnedParty.add(u.name);
  }

  /** Whether the view should draw this unit's body. */
  unitShown(u: Unit): boolean {
    if (u.removed) return false;
    if (!u.enemy && !u.summon) {
      if (this.despawnedParty.has(u.name)) {
        if (!u.alive) return false;
        this.despawnedParty.delete(u.name);   // revived: shown again
      }
      return true;
    }
    if (this.bodiesCleared && this.sim?.finished()) return false;
    return true;
  }

  /** Advances the game by dt real seconds: the Unreal timers, then the fight at the fixed step. */
  tick(dt: number): void {
    this.clock += dt;
    if (this.stepTimer && this.clock >= this.stepTimer.at) {
      const t = this.stepTimer;
      this.stepTimer = undefined;
      t.fn();
    }
    if (this.pickWaiting()) return;   // director Nov 29: the game holds still while a card pick is open
    if (this.flow.shopOpen() || this.flow.inRecovery()) return;   // the shop or recovery panel is open: nothing moves
    if (this.teleporting) {
      if (!this.paused) { this.teleporting.t += dt; if (this.teleporting.t >= this.teleportDelay) { this.teleporting = undefined; this.doTeleport(); } }
      return;
    }
    if (this.chest) this.tickChest(dt);
    const sim = this.sim;
    if (!sim || this.staged || sim.getState() !== FightState.Running) {
      if (sim && sim.finished() && !this.finishHandled) this.finishFight();
      return;
    }
    const step = sim.config().dt;
    this.accumulator += dt * this.combatSpeed;
    let steps = 0;
    while (this.accumulator >= step && steps < kMaxStepsPerFrame && !sim.finished()) {
      sim.step();
      this.labMetrics?.sample();
      this.accumulator -= step;
      ++steps;
    }
    if (this.accumulator >= step) this.accumulator = 0;
    if (sim.finished()) this.finishFight();
  }

  // ------------------------------------------------------------------------------------------ Recovery rooms (director Dec 7)
  /** The party stands in a Recovery room it has not used: the panel offers a revive for one fallen hero or a heal for everyone. */
  inRecovery(): boolean { return this.flow.inRecovery(); }
  recoveryFallen(): { id: number; name: string }[] {
    return this.sim ? fallenHeroes(this.sim).map((id) => ({ id, name: this.sim!.getUnit(id)!.name })) : [];
  }
  /** Takes the recovery: revive the fallen hero `reviveId`, or heal the party when it is undefined. Auto never does this itself. */
  chooseRecovery(reviveId?: number): boolean {
    if (!this.flow.inRecovery()) return false;
    if (this.sim) {
      if (reviveId !== undefined && !fallenHeroes(this.sim).includes(reviveId)) return false;
      recoveryRoom(this.sim, reviveId);
      if (reviveId !== undefined) {
        const u = this.sim.getUnit(reviveId)!;
        this.despawnedParty.delete(u.name);
        const slot = this.sim.getUnits().filter((o) => !o.enemy && !o.summon && !o.removed).findIndex((o) => o.id === reviveId);
        const p = this.sim.partySlotPosition(Math.max(0, slot));
        const m = this.sim.mutableUnit(reviveId)!;
        m.x = p.x;
        m.y = p.y;
      }
    }
    this.flow.finishRecovery();
    this.syncMeta();
    this.notify(RunChange.MapChanged);
    this.takeRunSave(true);
    if (this.auto) this.scheduleStep(Math.min(2, Math.max(0.25, 2 / this.playSpeed)));
    return true;
  }

  // ------------------------------------------------------------------------------------------ the gold goblin's shop (director, Nov 29)
  shopEnabled(): boolean { return this.flow.shopEnabled(); }
  /** The shop panel is open in the current Shop room; the game holds still meanwhile, like a card pick. */
  shopOpen(): boolean { return this.flow.shopOpen(); }
  /** The party stands in a Shop room (panel open or not). */
  inShop(): boolean { return this.flow.inShop(); }
  getShopStock(): ShopItem[] { return this.flow.getShopStock(); }
  buyShopItem(index: number): boolean {
    if (!this.flow.buyShopItem(index)) return false;
    this.syncMeta();
    this.notify(RunChange.EssenceChanged);
    this.takeRunSave(true);
    return true;
  }
  openShop(): void { this.flow.openShop(); }
  closeShop(): void {
    this.flow.closeShop();
    this.takeRunSave(true);
    if (this.auto) this.scheduleStep(Math.min(2, Math.max(0.25, 2 / this.playSpeed)));
  }
  /** Where the goblin and her anvil stand in the Shop room (north side, like the chest), or undefined outside a Shop. */
  shopInfo(): { goblin: { x: number; y: number }; anvil: { x: number; y: number } } | undefined {
    if (!this.flow.shopEnabled() || !this.flow.active() || !this.flow.inShop()) return undefined;
    const h = this.sim?.config().arenaH ?? 1400;
    return { goblin: { x: 120, y: -h * 0.14 }, anvil: { x: -190, y: -h * 0.12 } };
  }

  // ------------------------------------------------------------------------------------------ treasure chest (director, Nov 28)
  /** Where the chest stands in a Treasure room (north side), and where hero number i of n stands to face it. */
  private chestSpot(): { x: number; y: number } { return { x: 0, y: -(this.sim?.config().arenaH ?? 1400) * 0.14 }; }
  private chestStand(i: number, n: number): { x: number; y: number } {
    const c = this.chestSpot();
    return { x: c.x + (i - (n - 1) / 2) * 190, y: c.y + 240 };
  }
  /** The chest to draw in the current room, or undefined when the room has none: `open` once the party has lifted the lid. */
  chestInfo(): { x: number; y: number; open: boolean; silver: boolean; copper: boolean; phase: 'none' | 'walk' | 'talk' | 'open' } | undefined {
    if (!this.flow.chestEnabled() || !this.flow.active()) return undefined;
    const node = this.flow.currentFloor().nodes[this.flow.currentNode()];
    if (node.type !== RoomType.Treasure) return undefined;
    const c = this.chestSpot();
    return { x: c.x, y: c.y, open: this.flow.isCleared(node.id) || this.chest?.phase === 'open', silver: node.silver === true, copper: node.copper === true, phase: this.chest?.phase ?? 'none' };
  }
  private startChestSequence(): void {
    if (this.chest || !this.flow.chestWaiting()) return;
    if (!this.sim) { this.finishChest(); return; }
    this.chest = { phase: 'walk', t: 0 };
  }
  private tickChest(dt: number): void {
    const chest = this.chest;
    const sim = this.sim;
    if (!chest) return;
    if (!sim || this.paused) return;
    const d = dt * Math.min(2.5, Math.max(1, this.playSpeed));
    chest.t += d;
    if (chest.phase === 'walk') {
      const heroes = sim.getUnits().filter((u) => !u.enemy && !u.summon && !u.removed && u.alive);
      let arrived = true;
      heroes.forEach((u, i) => {
        const to = this.chestStand(i, heroes.length);
        const dx = to.x - u.x, dy = to.y - u.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const step = 420 * d;
        if (dist <= step) { u.x = to.x; u.y = to.y; } else { u.x += (dx / dist) * step; u.y += (dy / dist) * step; arrived = false; }
      });
      if (arrived || chest.t > 6) { chest.phase = 'talk'; chest.t = 0; }
    } else if (chest.phase === 'talk') {
      if (chest.t >= 1.0) { chest.phase = 'open'; chest.t = 0; }
    } else if (chest.t >= 0.9) {
      this.finishChest();
    }
  }
  private finishChest(): void {
    this.chest = undefined;
    if (!this.flow.openChest()) return;
    this.syncMeta();
    this.notify(RunChange.EssenceChanged);
    this.notify(RunChange.MapChanged);
    this.takeRunSave(true);
    if (this.auto) this.scheduleStep(Math.min(2, Math.max(0.25, 2 / this.playSpeed)));
  }

  private finishFight(): void {
    if (this.finishHandled || !this.sim) return;
    this.finishHandled = true;
    const st = this.sim.getState();
    this.handleFightFinished(st === FightState.Won ? FightResult.Won : st === FightState.TimedOut ? FightResult.TimedOut : FightResult.Wiped);
  }

  // ------------------------------------------------------------------------------------------ playable run
  /** StartRunWithFights: a fresh run with the active party from the meta; the start room's fight begins at once. Auto off. */
  startRunWithFights(seed = 0): boolean {
    this.stopTimers();
    this.lab = undefined;
    this.ensureMetaLoaded();
    this.playSpeed = Math.max(1, this.meta.defaultSpeed);
    if (seed === 0) seed = randomSeed();
    this.sigilsFound = [];
    this.roomsSynced = 0;
    this.flowStart(seed, true);
    this.bot = new RunBot(seed);
    this.inFirstFight = true;
    this.auto = false;
    this.despawnedParty.clear();
    this.resetBuffs(seed);
    if (this.liveRules && !this.liveRules.features.buffs) this.buffOffers = [];
    if (!this.debugRun && this.opts.cards) for (let i = 0; i < sanctumRank(this.meta, 'Opening'); ++i) this.flow.grantPick(0);   // Sanctum: Opening Blessing
    if (this.armedShop) {
      this.armedShop = false;
      if (this.flow.debugEnterShop()) {
        const sim = new CombatSim(this.data, 1n, this.combatConfig());   // the party stands in the shop with no fight
        this.entryDoor = -1;
        sim.setPartyEntry(-1);
        for (const c of this.flow.getRun().party) sim.addPartyUnit(c);
        this.sim = sim;
        ++this.fightSerial;
        this.staged = false;
        this.finishHandled = true;
        this.inFirstFight = false;
        this.pushEssenceToSim();
        this.syncMeta();
        this.notify(RunChange.RunStarted);
        this.notify(RunChange.MapChanged);
        this.notify(RunChange.RoomChanged);
        return true;
      }
    }
    this.syncMeta();
    this.notify(RunChange.RunStarted);
    this.notify(RunChange.MapChanged);
    const started = this.startPendingFight();
    // The run's first save: the start room's fight is pending again on a resume, the party at full health (no units saved).
    this.takeRunSave(false);
    return started;
  }

  // ------------------------------------------------------------------------------------------ run saves (director, Nov 19)
  /** The latest run save text (write it to storage on RunChange.RunSaved); undefined when no run is in progress. */
  getRunSave(): string | undefined { return this.runSaveText; }

  /** Saves the run as it stands. Only called at safe moments: run or floor start, a room entered without a fight, a fight won. */
  private takeRunSave(withUnits: boolean): void {
    if (!this.flow.active() || this.debugRun || this.shopDebugRun || this.tutorial || this.lab) return;   // a debug run is never saved; Training starts over
    const units = [];
    if (withUnits && this.sim) {
      for (const u of this.sim.getUnits()) if (!u.enemy && !u.summon && !u.removed) units.push({ name: u.name, hp: u.hp, alive: u.alive });
    }
    const gauge = withUnits && this.sim ? this.sim.getGauge().value() : 0;
    this.runSaveText = serializeRunSave({ flow: this.flow.checkpoint(), units, gauge, groupBuffs: { offers: this.buffOffers.map((o) => o ?? null), active: this.buffActive.map((b) => ({ ...b })), rng: this.buffRng.getState() }, bestAtStart: this.bestAtStart, renownOk: this.renownOk, quests: { ids: this.runQuests, downFloor: this.downFloor },
      formations: [...this.formations].map(([side, heroes]) => [side, [...heroes].map(([name, h]) => [name, h.q, h.r] as [string, number, number])] as [number, [string, number, number][]]) });
    this.notify(RunChange.RunSaved);
  }

  /** Continues a saved run (Continue on the title screen). The floor is rebuilt from the seed; the party stands in the room it was
   *  saved in, with the health it had; a fight room that was not cleared starts its fight. Returns false for a damaged save. */
  resumeRun(text: string | undefined): boolean {
    const cp = parseRunSave(text);
    if (!cp) return false;
    this.stopTimers();
    this.cancelTransition();
    this.lab = undefined;
    this.ensureMetaLoaded();
    this.playSpeed = Math.max(1, this.meta.defaultSpeed);
    this.debugRun = undefined;   // a saved run is always a normal one
    this.shopDebugRun = false;
    this.armedMerge = '';
    this.bossMults = { health: 1, damage: 1 };
    const flow = this.newFlow();
    flow.setGearChoice(this.opts.gearChoice);
    flow.setRecoveryMode(true);
    flow.setChestMode(this.opts.treasureChest);
    flow.setCardMode(this.opts.cards);
    flow.setShopMode(this.opts.shop && !vowEffects(this.meta).noShop);
    if (this.floorSize) flow.setFloorSize(this.floorSize);
    this.flow = flow;
    this.stats.reset();   // a resumed run starts its report afresh
    this.applyMetaToFlow();
    flow.setPriestOwned(this.meta.priestUnlocked);
    if (!flow.restore(cp.flow)) {
      this.flow = this.newFlow();
      return false;
    }
    this.runParty = [...flow.getRun().party];   // whoever set out: this session's last party may be another save's
    this.roomsSynced = flow.roomsClearedNow();   // the restored run's rooms already counted toward sigil ranks
    this.sigilsFound = [];
    // The best floor when the run began (saved with the run since Dec 9): without it every floor of a resumed run would count as new.
    this.bestAtStart = cp.bestAtStart ?? this.siteBest();
    this.renownOk = cp.renownOk ?? true;
    this.tutorial = false;   // Training is never saved, so a saved run is never Training
    this.tutorialStage = 0;
    this.lastRenown = undefined;
    this.lastQuests = [];
    this.lastRankUps = [];
    this.runQuests = [...(cp.quests?.ids ?? [])];
    this.downFloor = cp.quests?.downFloor ?? 0;
    this.bot = new RunBot(Number(cp.flow.seed % 2n ** 52n) || 1);
    this.auto = false;
    this.inFirstFight = false;
    this.despawnedParty.clear();
    this.restoreBuffs(cp.groupBuffs, cp.flow.seed);
    this.formations = new Map((cp.formations ?? []).map(([side, heroes]) => [side, new Map(heroes.map(([name, q, r]) => [name, { q, r }]))]));
    // A fresh sim with the party standing in the room (no fight yet), as the first fight would make it.
    const sim = new CombatSim(this.data, (cp.flow.seed ^ 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn, this.combatConfig());
    this.entryDoor = -1;
    sim.setPartyEntry(-1);
    for (const c of flow.getRun().party) sim.addPartyUnit(c);
    this.sim = sim;
    ++this.fightSerial;
    this.staged = false;
    this.finishHandled = true;
    this.pushEssenceToSim();
    for (const u of sim.getUnits()) {
      if (u.enemy || u.summon) continue;
      const s = cp.units.find((x) => x.name === u.name);
      if (!s) continue;
      if (s.alive) {
        u.hp = Math.max(1, s.hp);
      } else {
        u.hp = 0;
        u.alive = false;
        this.despawnedParty.add(u.name);
      }
    }
    sim.getGauge().restore(cp.gauge);
    this.runSaveText = text;
    this.syncMeta();
    this.notify(RunChange.RunStarted);
    this.notify(RunChange.MapChanged);
    if (flow.fightPending()) this.startPendingFight();
    else this.startChestSequence();
    return true;
  }

  private stopTimers(): void { this.placing = false; this.wager = undefined; this.stepTimer = undefined; this.chest = undefined; this.teleporting = undefined; }

  private canMoveManually(): boolean {
    if (!this.flow.active() || this.transitioning || this.flow.fightPending() || this.chest || this.teleporting) return false;
    if (this.auto) this.setAuto(false);   // manual movement overrides Auto
    return true;
  }

  moveDirection(dir: Dir): boolean {
    if (!this.canMoveManually()) return false;
    const from = this.flow.currentNode();
    const entry = this.flow.moveDirection(dir);
    if (entry.kind === EntryKind.Rejected) return false;
    this.enterRoomWalking(entry, from, [this.flow.currentNode()]);
    return true;
  }

  moveToRoom(room: number): boolean {
    if (!this.canMoveManually()) return false;
    const from = this.flow.currentNode();
    const r = this.flow.moveToRoom(room);
    if (!r.accepted || r.walked.length === 0) return false;
    this.enterRoomWalking(r.last, from, [...r.walked]);
    return true;
  }

  teleportRefusal(): string { return this.flow.teleportRefusal(); }

  teleportUp(): boolean {
    if (!this.canMoveManually()) return false;
    if (this.flow.teleportRefusal() !== '') return false;
    return this.beginTeleport();
  }

  isTeleporting(): boolean { return this.teleporting !== undefined; }
  /** Starts the crystal's charge; the floor changes when the delay is up (at once when it is 0). */
  private beginTeleport(): boolean {
    if (this.teleporting) return true;
    if (this.teleportDelay <= 0) return this.doTeleport();
    this.teleporting = { t: 0 };
    return true;
  }
  /** The teleport crystal in the current room, or undefined in a room without one. idle: the quota is not met; ready: it is; charging: Ascend was pressed. */
  crystalInfo(): { x: number; y: number; state: 'idle' | 'ready' | 'charging'; charge: number } | undefined {
    if (!this.flow.active() || !this.flow.inCrystalRoom() || !this.flow.isCrystalFound()) return undefined;
    const node = this.flow.currentFloor().nodes[this.flow.currentNode()];
    const h = this.sim?.config().arenaH ?? 1400;
    const state = this.teleporting ? 'charging' : this.flow.canTeleport() ? 'ready' : 'idle';
    return { x: node.type === RoomType.Treasure || node.type === RoomType.Shop ? 380 : 0, y: -h * 0.16, state, charge: this.teleporting ? Math.min(1, this.teleporting.t / Math.max(0.01, this.teleportDelay)) : 0 };
  }

  /** Leaves the run without ending it (Quit on the pause menu): the run save already taken stays, and the next Continue picks it up. */
  leaveRun(): void {
    if (!this.flow.active()) return;
    this.setAuto(false);
    this.stopTimers();
    this.cancelTransition();
    this.flow = this.newFlow();
    this.sim = undefined;
    this.notify(RunChange.MapChanged);
  }

  abandonRun(): void {
    if (!this.flow.active()) return;
    this.stopTimers();
    this.flow.abandon();
    this.finishRun();
  }

  /** Simulation and test tool only (director Dec 8): bots may use Auto to walk rooms; players change rooms by hand and no HUD control calls setAuto. */
  autoMode: AutoMode = 'balanced';
  setAutoMode(m: AutoMode): void { this.autoMode = m; }

  setAuto(on: boolean): void {
    if (on) {
      if (!this.flow.active() || this.auto) return;
      this.auto = true;
      if (this.placing) this.confirmPlacement();   // Auto takes the default formation
      if (!this.bot) this.bot = new RunBot(this.flow.getRun().seed);
      this.notify(RunChange.AutoChanged);
      if (!this.flow.fightPending()) this.scheduleStep(kAutoFirstStepDelay);
    } else if (this.auto) {
      this.auto = false;
      this.stepTimer = undefined;
      this.notify(RunChange.AutoChanged);
    }
  }

  private scheduleStep(delay: number): void {
    this.stepTimer = { at: this.clock + delay, fn: () => this.autoStepTimer() };
  }

  private autoStepTimer(): void {
    if (this.paused) {
      this.scheduleStep(0.2);
      return;
    }
    if (this.advanceStep()) this.scheduleStep(Math.min(2, Math.max(0.25, 2 / this.playSpeed)));
  }

  private advanceStep(): boolean {
    if (!this.auto || !this.flow.active() || !this.bot) return false;
    if (this.transitioning || this.chest || this.teleporting) return true;   // still walking in, or at a chest: look again after the next delay
    if (this.flow.fightPending()) {
      this.startPendingFight();
      return false;
    }
    if (this.pickWaiting() || this.flow.shopOpen() || this.flow.inRecovery()) return true;   // director Nov 29: Auto never chooses a card or buys; it waits for the player
    // Nov 14: the Auto button never spends Gold (buying upgrades stays the player's input); only the soak bot does.
    const choice = this.bot.choose(this.flow, this.sim ? partyHpFraction(this.sim) : 1.0, this.autoMode);
    if (choice.teleport) {
      // Unreal returns false here and waits for the new floor's start-room fight to schedule the next step. A start room with an
      // empty pack has no fight, so Unreal's Auto stalled there; keep stepping when no fight is pending (fix noted in the Stage 4 report).
      if (this.teleportDelay > 0) return this.beginTeleport();
      return this.doTeleport() && this.flow.active() && !this.flow.fightPending();
    }
    if (choice.node < 0) {
      this.flow.abandon();
      this.finishRun();
      return false;
    }
    const from = this.flow.currentNode();
    const entry = this.flow.travel(choice.node);
    if (entry.kind === EntryKind.Rejected) return false;
    this.enterRoomWalking(entry, from, [choice.node]);
    return entry.kind !== EntryKind.Fight;
  }

  private cancelTransition(): void {
    if (!this.transitioning) return;
    ++this.transitionSerial;
    this.transitioning = false;
    this.hook?.cancel();
  }

  private enterRoomWalking(entry: RoomEntry, fromNode: number, path: number[]): void {
    if (path.length === 0 || entry.kind === EntryKind.Rejected) {
      this.handleEntry(entry);
      return;
    }
    const f = this.flow.currentFloor();
    const steps: WalkStep[] = [];
    let from = fromNode;
    for (const to of path) {
      let dir = -1;
      if (from >= 0 && from < f.nodes.length) for (let d = 0; d < 4; ++d) if (f.nodes[from].door[d] === to) { dir = d; break; }
      if (dir < 0) {
        this.handleEntry(entry);
        return;
      }
      steps.push({ dir: dir as Dir, fromNode: from, toNode: to });
      from = to;
    }
    // The party came in through the door opposite to the way it walked: that is where it rallies.
    this.setPartyEntry((steps[steps.length - 1].dir + 2) % 4);
    if (!this.hook) {
      this.handleEntry(entry);
      return;
    }
    const id = ++this.transitionSerial;
    this.transitioning = true;
    const scale = Math.min(2.5, Math.max(1, this.playSpeed));
    this.hook.play(steps, scale, () => {
      if (id !== this.transitionSerial) return;
      this.transitioning = false;
      if (!this.flow.active()) return;
      this.handleEntry(entry);
    });
    // The room's enemies already stand in it while the party walks over (the fight starts when the walk ends).
    if (this.transitioning && id === this.transitionSerial && entry.kind === EntryKind.Fight) this.stageNextFight();
  }

  private stageNextFight(): boolean {
    const sim = this.sim;
    if (!sim || this.inFirstFight || !this.flow.fightPending() || this.staged) return false;
    const spec = this.flow.pendingFightSpec();
    if (sim.getState() === FightState.Running || sim.getState() === FightState.NotStarted) return false;
    this.staged = true;
    this.prepareNextFight();
    this.bodiesCleared = false;
    sim.setSpawnPattern(spec.spawn);
    for (const e of spec.enemies) sim.addEnemy(e, spec.floor);
    this.addWave(spec);
    return true;
  }

  private startPendingFight(): boolean {
    if (!this.flow.fightPending() || this.placing) return false;
    const spec = this.flow.pendingFightSpec();
    if (this.inFirstFight || !this.sim) {
      const sim = new CombatSim(this.data, spec.seed, this.combatConfig());
      this.entryDoor = this.lab ? labEntryDoor(this.lab) : -1;   // a new run starts at the default rally point
      sim.setPartyEntry(this.entryDoor);
      for (const c of this.flow.getRun().party) {
        sim.addPartyUnit(c);
      }
      sim.setSpawnPattern(spec.spawn);
      for (const e of spec.enemies) sim.addEnemy(e, spec.floor);
      this.sim = sim;
      ++this.fightSerial;
      this.despawnedParty.clear();
      this.staged = false;
      this.addWave(spec);
      if (!this.maybePlace()) this.beginFight();
      this.inFirstFight = false;
    } else {
      const sim = this.sim;
      if (this.staged) {
        if (!this.maybePlace()) this.beginFight();
      } else {
        if (sim.getState() === FightState.Running) return false;
        if (sim.getState() !== FightState.NotStarted) this.prepareNextFight();
        sim.setSpawnPattern(spec.spawn);
        for (const e of spec.enemies) sim.addEnemy(e, spec.floor);
        this.addWave(spec);
        if (!this.maybePlace()) this.beginFight();
      }
    }
    if (this.placing) { this.notify(RunChange.RoomChanged); return true; }   // the fight waits for the Start Fight button
    this.afterFightBegan();
    return true;
  }

  /** In the live game every fight room pauses first (director Dec 8: no Auto exception). True when it did. */
  private maybePlace(): boolean {
    this.pushStatsToSim();   // on the heroes before the fight is shown: max Health must not jump when it starts (director, Dec 19)
    if (!this.placementOn) return false;
    this.beginPlacement();
    return true;
  }

  private afterFightBegan(): void {
    this.pushEssenceToSim();   // ranks apply at the start of every fight (a character that just joined has zero ranks)
    this.applyDebugArrival();
    this.notify(RunChange.FightStarted);
  }

  /** Floor 10 debug start: heroes arrive at the loadout's health fraction and the miracle gauge at its fraction (once, after Essence and gear are on them). */
  private applyDebugArrival(): void {
    const lo = this.debugRun;
    const sim = this.sim;
    if (!lo || !sim || !this.debugArrival) return;
    this.debugArrival = false;
    for (const u of sim.getUnits()) {
      if (u.enemy || u.summon || u.removed || !u.alive) continue;
      u.hp = Math.max(1, sim.maxHp(u) * Math.min(1, Math.max(0, lo.startHpFraction)));
    }
    const g = sim.getGauge();
    g.restore(g.capacity() * Math.min(1, Math.max(0, lo.startGaugeFraction)));
  }

  private handleEntry(entry: RoomEntry): void {
    this.syncMeta();
    if (entry.kind === EntryKind.Rejected) return;
    this.notify(RunChange.RoomChanged);
    this.notify(RunChange.MapChanged);
    switch (entry.kind) {
      case EntryKind.Fight:
        this.startPendingFight();
        break;
      case EntryKind.Exit:
        // Boss Exit room: everyone fallen is revived at 20% and jumps to a party slot of the room.
        if (this.sim) {
          const fallen = new Set<UnitId>();
          for (const u of this.sim.getUnits()) if (!u.enemy && !u.summon && !u.removed && !u.alive) fallen.add(u.id);
          exitRoomRevive(this.sim);
          let slot = 0;
          for (const u of this.sim.getUnits()) {
            if (u.enemy || u.summon || u.removed) continue;
            const s = slot++;
            if (!u.alive || !fallen.has(u.id)) continue;
            const p = this.sim.partySlotPosition(s);
            u.x = p.x;
            u.y = p.y;
            this.despawnedParty.delete(u.name);
          }
        }
        this.notify(RunChange.MapChanged);
        break;
      default:
        break;
    }
    if (entry.kind !== EntryKind.Fight) this.takeRunSave(true);
    if (entry.kind === EntryKind.Treasure) this.startChestSequence();
  }

  private doTeleport(): boolean {
    const t = this.flow.teleport();
    if (t === TeleportResult.Rejected) return false;
    if (!this.flow.active()) {
      this.finishRun();
      return true;
    }
    this.syncMeta();
    this.sim?.cardNewFloor();
    this.notify(RunChange.FloorChanged);
    this.notify(RunChange.RoomChanged);
    this.notify(RunChange.MapChanged);
    this.setPartyEntry(-1);   // the new floor's start room has no entry door
    this.takeRunSave(true);   // the floor's start: a resume starts this room's fight again
    this.startPendingFight();
    return true;
  }

  private handleFightFinished(result: FightResult): void {
    const sim = this.sim;
    if (!sim || !this.flow.active() || !this.flow.fightPending()) return;
    const spec = this.flow.pendingFightSpec();
    const won = result === FightResult.Won;
    if (this.lab) {   // a test fight ends here: no rewards, no progress, no next room
      this.wager = undefined;
      const units = sim.getUnits().filter((u) => !u.summon && !u.removed);
      this.labResult = {
        won, timedOut: result === FightResult.TimedOut, seconds: sim.getTime(),
        heroes: units.filter((u) => !u.enemy).map((u) => ({ name: u.name, hp: u.alive ? Math.ceil(u.hp) : 0, maxHp: Math.round(sim.maxHp(u)) })),
        enemiesLeft: units.filter((u) => u.enemy && u.alive).length,
        metrics: this.labMetrics?.report(),
      };
      this.notify(RunChange.FightFinished);
      return;
    }
    let cause = '';
    let killer = '';
    if (won) {
      if (spec.room !== RoomType.Boss) {
        this.despawnDeadParty();   // no free revive after a fight: the fallen wait for a Recovery room
      }
    } else {
      const fd = sim.getFirstDeath();
      if (fd.valid) {
        cause = fd.text;
        const k = sim.getUnit(fd.killer);
        if (k) killer = k.name;
      }
    }
    if (!won && this.tutorial) {   // Training: a lost fight is never the end; the room waits for a retry with advice
      this.tutorialFail = this.tutorialAdvice(sim);
      this.notify(RunChange.FightFinished);
      this.notify(RunChange.RoomChanged);
      return;
    }
    if (won && this.tutorial) {
      const room = this.tutorialRoom();
      const g = sim.getGauge();
      if (room && room.gaugeAfter > 0 && g.value() < g.capacity() * room.gaugeAfter) g.restore(g.capacity() * room.gaugeAfter);   // restore sets the gauge, it does not add
    }
    if (won) sim.cardRoomWon();
    if (this.downFloor === 0 && sim.getFirstDeath().valid) this.downFloor = this.flow.getRun().floorNumber;
    this.flow.setPotions(sim.potions);
    const wager = this.wager;
    this.wager = undefined;
    const wagerWon = won && wager !== undefined && (wager.id !== 'clock' || sim.getTime() <= wager.amount);
    if (wagerWon) this.flow.payWager(wager.gold);
    this.tickBuffRooms();
    this.flow.onFightFinished(result, cause, killer);
    this.syncMeta();
    if (won && wager) {
      const line = wagerWon ? `Wager won: ${wager.name}, +${wager.gold} gold` : `Wager missed: ${wager.name}`;
      this.lastGearDropText = this.lastGearDropTime === this.clock && this.lastGearDropText ? `${line}. ${this.lastGearDropText}` : line;
      this.lastGearDropTime = this.clock;
    }
    this.notify(RunChange.FightFinished);
    this.notify(RunChange.EssenceChanged);
    this.notify(RunChange.MapChanged);
    if (!this.flow.active()) {
      this.finishRun();
      return;
    }
    this.takeRunSave(true);
    if (this.flow.chestWaiting()) this.startChestSequence();   // a guarded chest: the guards are down, the party goes to it
    if (this.auto) this.scheduleStep(Math.min(2, Math.max(0.25, 2 / this.playSpeed)));
  }

  /** Renown for what the expedition achieved before it ended (however it ended): rooms, Elites, floors cleared, new best floors, bosses,
   *  victory. Nothing is paid for the failure itself; an expedition that clears nothing earns nothing. */
  private awardRenown(r: RunResults, questRenown: number): RenownResult {
    const c = kProgression, victory = r.outcome === RunOutcome.Victory;
    const floors = Math.max(0, r.floorReached - 1) + (victory ? 1 : 0);
    const newBest = Math.max(0, r.floorReached - Math.max(1, this.bestAtStart));
    const parts: [string, number][] = [
      [`${r.roomsCleared} room${r.roomsCleared === 1 ? '' : 's'} cleared`, r.roomsCleared * c.renownPerRoom],
      [`${r.elitesCleared} Elite${r.elitesCleared === 1 ? '' : 's'}`, r.elitesCleared * c.renownPerElite],
      [`${floors} floor${floors === 1 ? '' : 's'} cleared`, floors * c.renownPerFloor],
      [`${newBest} new deepest floor${newBest === 1 ? '' : 's'}`, newBest * c.renownNewBestFloor],
      [`${r.bossesCleared} boss${r.bossesCleared === 1 ? '' : 'es'}`, r.bossesCleared * c.renownPerBoss],
      ['Victory', victory ? c.renownPerVictory : 0],
      ['Guild requests', questRenown],
    ];
    const gained = Math.round(parts.reduce((a, [, v]) => a + v, 0));
    const permits = addRenown(this.meta, gained);
    return {
      gained, permits, have: this.meta.renown, need: renownForPermit(this.meta.permitsEarned), slotUnlocked: false,
      lines: parts.filter(([, v]) => v > 0).map(([k, v]) => `${k}: +${Math.round(v)}`),
    };
  }

  /** Every hero on the expedition earns the XP; benched owned heroes earn a share. */
  private awardRunXp(r: RunResults): void {
    const base = this.runParty.length > 0 ? this.runParty : activeParty(this.meta);
    const party = base;
    const xp = expeditionXp({ kills: r.kills, roomsCleared: r.roomsCleared, floorReached: r.floorReached, victory: r.outcome === RunOutcome.Victory }, r.floorReached > this.bestAtStart) * vowMultiplier(this.meta) * this.flow.site.xpMult;
    const a = awardXp(this.meta, party, ownedHeroes(this.meta), xp, this.flow.site.xpLevelLimit);
    this.lastRankUps = a.levelUps.flatMap((l) => {
      const to = rankOfLevel(l.to);
      if (rankOfLevel(l.from).id === to.id) return [];
      const gains = rankGains(to).join(', ');
      return [`${heroLabel(l.className)} reached rank ${to.id}${gains ? `: ${gains}` : ''}`];
    });
    this.lastXp = { gained: Math.max(0, ...[...a.gained.values()], 0), levelUps: a.levelUps.map((l) => `${heroLabel(l.className)} reached level ${l.to}`) };
    this.playtestSummary = {
      dungeon: this.flow.site.id, victory: r.outcome === RunOutcome.Victory, floor: r.floorReached, xp: this.lastXp.gained,
      heroes: party.map((id) => ({ id, level: heroLevel(this.meta, id) })),
      levelUps: a.levelUps.map((l) => ({ hero: l.className, from: l.from, to: l.to })),
    };
  }

  /** Pays the guild requests this expedition met and returns the Renown they add. */
  private settleQuests(r: RunResults): number {
    const victory = r.outcome === RunOutcome.Victory;
    const cleared = Math.max(0, r.floorReached - 1) + (victory ? 1 : 0);
    this.lastQuests = finishQuests(this.meta, this.runQuests, {
      floorReached: r.floorReached, kills: r.kills, bosses: r.bossesCleared ?? 0,
      cleanFloors: this.downFloor > 0 ? Math.min(cleared, this.downFloor - 1) : cleared,
      partyClasses: (this.runParty.length > 0 ? this.runParty : activeParty(this.meta)).map((id) => characterClass(id)),
    }, partyRankIndex((this.runParty.length > 0 ? this.runParty : activeParty(this.meta)).map((id) => heroLevel(this.meta, id))));
    this.meta.gold = Math.min(kMetaMaxGold, this.meta.gold + this.lastQuests.reduce((a, q) => a + q.faith, 0));
    return this.lastQuests.reduce((a, q) => a + q.renown, 0);
  }

  private writeLog(r: RunResults): void {
    addLogEntry(this.meta, {
      dungeon: this.flow.site.id, floor: r.floorReached, victory: r.outcome === RunOutcome.Victory,
      rankUps: this.lastRankUps, requests: this.lastQuests.map((q) => q.name),
    });
  }

  getQuestBoard(): QuestBoard {
    this.ensureMetaLoaded();
    const m = this.meta;
    const view = (q: Quest): QuestView => ({ id: q.id, name: q.name, text: q.text, ...questPay(m, q), done: m.questsDone.get(q.id) ?? 0 });
    return {
      valid: this.opts.companyRoster && trainingStage(m) === 0,
      offer: questOffer(m).map(view),
      accepted: m.quests.flatMap((id) => { const q = questById(id); return q ? [view(q)] : []; }),
      max: kProgression.questMaxAccepted,
    };
  }

  getArchive(): ArchiveView {
    this.ensureMetaLoaded();
    const bests = kDungeons.map((d) => ({ name: d.name, floor: this.bestIn(d.id) }));
    return { bests: bests.filter((b) => b.floor > 0), entries: readLog(this.meta) };
  }

  private finishRun(): void {
    const r = this.flow.getResults();
    this.lastRunTutorial = this.tutorial;
    this.lastRunStage = this.tutorialStage;
    if (this.tutorial) {   // Training pays nothing but its own reward: Training 1 brings the other starters, Training 2 the permit and recruitment
      if (r.outcome === RunOutcome.Victory) { if (this.tutorialStage === 2) completeTraining2(this.meta); else completeTutorial(this.meta); }
      this.saveMeta();
      this.runSaveText = undefined;
      this.notify(RunChange.RunSaved);
      this.tutorial = false;
      this.tutorialStage = 0;
      this.tutorialFail = undefined;
    } else if (!this.noPayout()) {
      this.raiseSiteBest(r.floorReached);
      if (r.outcome === RunOutcome.Victory && !this.meta.dungeonsWon.includes(this.flow.site.id)) this.meta.dungeonsWon.push(this.flow.site.id);
      if (checkSlotUnlock(this.meta)) this.slotJustUnlocked = true;
      this.awardRunXp(r);
      // An expedition given up before any room was cleared did not happen for the board or the Archive (no free new requests).
      const counts = !(r.outcome === RunOutcome.Abandoned && r.roomsCleared === 0);
      if (this.opts.companyRoster && this.renownOk) {
        const questRenown = counts ? this.settleQuests(r) : 0;
        this.lastRenown = { ...this.awardRenown(r, questRenown), slotUnlocked: this.consumeSlotUnlock() };
        if (counts) this.writeLog(r);
      }
      this.saveMeta();
      this.runSaveText = undefined;   // an ended run has nothing to continue
      this.notify(RunChange.RunSaved);
    }
    this.notify(RunChange.RunEnded);
    if (this.auto) {
      this.auto = false;
      this.stepTimer = undefined;
      this.notify(RunChange.AutoChanged);
    }
  }

  // ------------------------------------------------------------------------------------------ snapshots
  getFloorSnapshot(): FloorSnapshot {
    const v = buildMapView(this.flow);
    const results = this.getRunResults();
    return {
      ...v,
      auto: this.auto,
      teleportRefusal: v.runActive ? this.flow.teleportRefusal() : '',
      runEnded: results.valid,
      results,
    };
  }

  getRunResults(): RunResultsView {
    const r: RunResults = this.flow.getResults();
    const out: RunResultsView = {
      valid: false, victory: false, outcome: '', floorReached: 0, essenceEarned: 0, goldEarned: 0, seed: 0n, causeOfDeath: '', killerName: '',
      kills: 0, roomsCleared: 0, bestFloor: 0, xp: { gained: 0, levelUps: [] }, damage: { total: 0, heroes: [] }, rooms: [],
    };
    if (this.flow.active() || r.outcome === RunOutcome.InProgress) return out;
    return {
      valid: true, victory: r.outcome === RunOutcome.Victory, outcome: runOutcomeName(r.outcome), floorReached: r.floorReached,
      essenceEarned: r.essenceEarned, goldEarned: r.goldEarned, seed: BigInt(r.seed), causeOfDeath: r.causeOfDeath.replace(/\b(\w+)#/g, (_, n: string) => `${this.enemyLabel(n)}#`), killerName: this.enemyLabel(r.killerName),
      kills: r.kills, roomsCleared: r.roomsCleared, bestFloor: this.siteBest(), xp: this.lastRunTutorial ? { gained: 0, levelUps: [] } : this.lastXp,
      damage: this.stats.damageReport(), rooms: this.stats.roomReport(),
      ...(this.lastRenown ? { renown: this.lastRenown } : {}), quests: this.lastQuests, rankUps: this.lastRankUps, ...(this.lastRunTutorial ? { tutorial: true, trainingStage: this.lastRunStage === 2 ? 2 as const : 1 as const } : {}),
    };
  }

  getSidebarSnapshot(ch: number): SidebarSnapshot {
    const sb = this.flow.getSidebar();
    const s: SidebarSnapshot = {
      valid: false, characterIndex: ch, characterName: '', weaponLevel: 0, armorLevel: 0, weaponDrops: 0, armorDrops: 0,
      essence: this.flow.getRun().essence, rows: [], party: [], appliesToRunningFight: kEssenceAppliesToRunningFight,
    };
    if (!this.flow.active() || !sb.hasCharacter(ch)) return s;
    s.valid = true;
    const cls = sb.className(ch);
    s.characterName = cls;
    s.weaponLevel = gearLevel(this.meta, this.flow.getDungeonGear(), cls, GearSlot.Weapon);
    s.armorLevel = gearLevel(this.meta, this.flow.getDungeonGear(), cls, GearSlot.Armor);
    s.weaponDrops = s.weaponLevel - gearTempleLevel(this.meta, cls, GearSlot.Weapon);
    s.armorDrops = s.armorLevel - gearTempleLevel(this.meta, cls, GearSlot.Armor);
    for (const r of sb.rows(ch, this.flow.getRun().essence)) {
      if (!r.unlocked) continue;   // locked stats are bought at the Temple first
      const row: SidebarRowView = {
        stat: r.stat, tier: r.tier, rank: r.rank, maxRank: r.maxRank, nextCost: r.nextCost, currentBonus: r.currentBonus,
        nextBonus: r.nextBonus, unit: r.unit, showValue: false, valueNow: 0, valueNext: 0, unlocked: r.unlocked, canBuy: r.canBuy,
        refusal: r.refusal, reason: r.reason,
      };
      if (r.showValue && this.sim) {
        const def = sb.config().find(r.stat);
        if (def) {
          for (const u of this.sim.getUnits()) {
            if (u.enemy || u.summon || u.removed || u.name !== cls) continue;
            const next = u.stats.clone();
            next.addModifier(def.stat, ModKind.Percent, def.bonusPerRank, ModSource.Essence);
            row.showValue = true;
            row.valueNow = u.stats.get(def.stat);
            row.valueNext = r.rank >= r.maxRank ? row.valueNow : next.get(def.stat);
            break;
          }
        }
      }
      s.rows.push(row);
    }
    const units: Unit[] = [];
    if (this.sim) for (const u of this.sim.getUnits()) if (!u.enemy && !u.summon && !u.removed) units.push(u);
    const party = this.flow.getRun().party;
    for (let i = 0; i < party.length; ++i) {
      const p: PartyMemberView = { index: i, name: party[i], className: party[i], currentHp: 0, maxHp: 0, alive: true, totalRanks: 0 };
      for (const d of sb.config().stats) p.totalRanks += sb.rank(i, d.name);
      if (this.sim && i < units.length) {
        const u = units[i];
        p.currentHp = u.alive ? u.hp : 0;
        p.maxHp = this.sim.maxHp(u);
        p.alive = u.alive;
      }
      s.party.push(p);
    }
    return s;
  }

  buyStat(ch: number, stat: string, amount: number): BuyResult {
    const r = this.flow.buyEssence(ch, stat, amount);
    if (r.bought > 0) {
      this.pushEssenceToSim();
      this.notify(RunChange.EssenceChanged);
    }
    return r;
  }

  /** What buying `amount` would do; `essence` overrides the run's Essence (pass Infinity for the full price regardless of what is affordable). */
  previewBuy(ch: number, stat: string, amount: number, essence?: number): BuyResult {
    if (!this.flow.active()) return { bought: 0, spent: 0, newRank: 0, refusal: BuyRefusal.NoCharacter, reason: 'No run in progress' };
    return this.flow.getSidebar().preview(ch, stat, amount, essence ?? this.flow.getRun().essence);
  }

  // ------------------------------------------------------------------------------------------ group buffs (the HUD calls these)
  // Director Dec 8: three buffs are on offer; using one spends gauge in proportion to its benefit and a different buff takes its slot.
  private buffOffers: (BuffOffer | undefined)[] = [];
  private buffActive: ActiveBuff[] = [];
  private buffRng = new Rng(1);

  private resetBuffs(seed: bigint | number): void {
    this.buffRng = new Rng(BigInt(seed) ^ 0x5bd1e9955bd1e995n);   // its own stream: map shapes, rewards and packs do not move
    this.buffActive = [];
    this.buffOffers = [];
    for (let i = 0; i < kBuffSlots; ++i) this.buffOffers.push(rollOffer(this.buffRng, this.buffOffers.filter((o): o is BuffOffer => !!o).map((o) => o.id)));
    this.pushBuffsToSim();
  }
  private restoreBuffs(gb: { offers: (BuffOffer | null)[]; active: ActiveBuff[]; rng: bigint } | undefined, seed: bigint | number): void {
    if (!gb) { this.resetBuffs(seed); return; }
    this.buffRng = new Rng(gb.rng);
    this.buffActive = gb.active.filter((b) => buffDef(b.id) && b.left > 0).map((b) => ({ ...b }));
    this.buffOffers = [];
    for (let i = 0; i < kBuffSlots; ++i) { const o = gb.offers[i]; this.buffOffers.push(o && buffDef(o.id) ? { ...o } : undefined); }
    this.refillBuffSlots();
    this.pushBuffsToSim();
  }
  private refillBuffSlots(): void {
    if (this.liveRules && !this.liveRules.features.buffs) return;   // the lab's switch holds after Continue too
    for (let i = 0; i < kBuffSlots; ++i) {
      if (this.buffOffers[i]) continue;
      const skip = [...this.buffOffers.filter((o): o is BuffOffer => !!o).map((o) => o.id), ...this.buffActive.map((b) => b.id)];
      this.buffOffers[i] = rollOffer(this.buffRng, skip);
    }
  }
  private pushBuffsToSim(): void { this.sim?.setBuffEffects(sumBuffs(this.buffActive)); }

  /** The three offer slots as the HUD shows them: what is on offer, what it costs in gauge now, and whether it can be used right now. */
  buffSlots(): { offer: BuffOffer | undefined; cost: number; ready: boolean; reason: string }[] {
    const sim = this.sim;
    return Array.from({ length: kBuffSlots }, (_, i) => {
      const offer = this.buffOffers[i];
      if (!offer) return { offer, cost: 0, ready: false, reason: '' };
      const gauge = sim?.getGauge();
      const cost = gauge ? gauge.priced(buffCost(offer, gauge.capacity())) : buffCost(offer);
      const reason = this.buffBlock(offer, cost);
      return { offer, cost, ready: reason === '', reason };
    });
  }
  /** The timed buffs running, with the rooms each has left. */
  activeBuffs(): readonly ActiveBuff[] { return this.buffActive; }
  private buffBlock(offer: BuffOffer, cost: number): string {
    const sim = this.sim, d = buffDef(offer.id);
    if (!sim || !d || !this.flow.active()) return 'No expedition';
    if (sim.getGauge().value() + 1e-9 < cost) return 'Not enough gauge';
    if (d.timed && this.buffActive.length >= kBuffMaxActive) return 'Three buffs already running';
    if (this.buffActive.some((b) => b.id === offer.id)) return 'Already running';
    const st = sim.getState();
    if ((d.kind === 'Smite' || d.kind === 'Shield') && st !== FightState.Running) return 'Only in a fight';
    return '';
  }
  /** Uses the buff in a slot: spends the gauge, starts it (timed) or applies it (instant) and puts a different buff in the slot. False when it cannot be used now. */
  useBuff(slot: number): boolean {
    const offer = this.buffOffers[slot], sim = this.sim;
    if (!offer || !sim) return false;
    const gauge = sim.getGauge(), cost = buffCost(offer, gauge.capacity());
    if (this.buffBlock(offer, gauge.priced(cost)) !== '') return false;
    const d = buffDef(offer.id)!;
    if (d.timed) this.buffActive.push({ ...offer, left: offer.rooms });
    else if (!sim.applyInstantBuff(d.kind, buffAmount(offer))) return false;   // nothing for it to act on: nothing spent
    gauge.spend(cost);
    this.buffOffers[slot] = undefined;
    this.refillBuffSlots();
    this.pushBuffsToSim();
    return true;
  }
  /** A room was fought: every running buff has one room less; the ones used up end. */
  private tickBuffRooms(): void {
    if (this.buffActive.length === 0) return;
    for (const b of this.buffActive) b.left -= 1;
    this.buffActive = this.buffActive.filter((b) => b.left > 0);
    this.refillBuffSlots();
    this.pushBuffsToSim();
  }

  // ------------------------------------------------------------------------------------------ Temple and party picker
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the amount bar belonged to the stat blessings (removed Nov 30); kept for the callers
  getTempleSnapshot(_amount = 1): TempleSnapshot {
    this.ensureMetaLoaded();
    const m = this.meta;
    const s: TempleSnapshot = { valid: false, essence: m.gold, items: [], roster: [] };
    if (this.flow.active()) return s;
    s.valid = true;
    for (const hero of heroPool(m)) {
      const owned = rosterOwns(m, hero);
      s.roster.push({
        className: hero, label: heroLabel(hero), owned, active: owned && rosterIsActive(m, hero),
        note: owned ? '' : kLockedHeroes.includes(hero) ? heroLockNote : recruitNote(hero),
      });
    }
    const cfg = this.gearConfig();
    // Permanent gear is earned in the dungeon; with the roster it belongs to the class (director Dec 14), otherwise to each hero.
    for (const cls of this.opts.permanentGear ? (this.opts.companyRoster ? kBasicClassIds : heroPool(m)) : kTempleClasses) {
      for (let slot = 0; slot < kGearSlotCount; ++slot) {
        const weapon = slot === 0;
        const level = gearTempleLevel(m, cls, weapon ? GearSlot.Weapon : GearSlot.Armor);
        const cost = gearNextCost(cfg, level);
        if (this.opts.permanentGear) {   // levels are earned in the dungeon: this tab only shows how many each piece has gained
          const cap = this.opts.companyRoster ? trackCap(m, cls, weapon ? GearSlot.Weapon : GearSlot.Armor) : this.gearBandCap();
          s.items.push({
            column: 0, id: `Gear:${cls}:${slot}`, label: `${basicClassLabel(cls) || heroLabel(cls)} ${weapon ? 'weapon' : 'armor'}`,
            detail: `${weapon ? 'Damage' : 'Health'} +${this.gearBonusPct(level)}%. ` +
              (Number.isFinite(cap) ? `Level ${level}/${cap}${level >= cap ? ' (cap)' : ''}` : `Level ${level}`) +
              (this.opts.companyRoster && level > this.gearBandCap() ? `. Levels past ${this.gearBandCap()} make up for sockets` : ''),
            level, maxLevel: Number.isFinite(cap) ? cap : 0, maxed: level >= cap, cost: 0, canBuy: false, gained: true,
          });
          continue;
        }
        s.items.push({
          column: 0, id: `Gear:${cls}:${slot}`, label: `${cls} ${weapon ? 'weapon' : 'armor'}`,
          detail: `${weapon ? 'Damage' : 'Health'} +${Math.round(cfg.gearBonusPerLevel * 100)}% per level`, level, maxLevel: kGearMaxTempleLevel,
          maxed: cost < 0, cost: Math.max(0, cost), canBuy: cost >= 0 && m.gold >= cost,
        });
      }
    }
    if (this.opts.permanentGear && this.opts.companyRoster) this.socketItems(m, s.items);
    for (const def of shippedEssenceConfig().stats) {
      if (def.tier < 1 || statUnlocked(m, def.name)) continue;
      const who = this.statUnlockClasses(def.name, def.classes);
      if (who === undefined) continue;   // no hero the company can field uses it (the Spirit stats with the roster)
      s.items.push({
        column: 1, id: `Stat:${def.name}`, label: `Unlock ${templeStatLabel(def.name)}`,
        detail: `Grows with hero level for ${who}`,
        maxLevel: 1, level: 0, cost: cfg.statUnlockCost, maxed: false, canBuy: m.gold >= cfg.statUnlockCost,
      });
    }
    for (const u of kSanctum) {
      const rank = sanctumRank(m, u.id), cost = sanctumNextCost(u.id, rank);
      s.items.push({ column: 2, id: `Sanctum:${u.id}`, label: u.name, detail: u.text, level: rank, maxLevel: u.maxRank, cost: Math.max(0, cost), maxed: cost < 0, canBuy: cost >= 0 && m.gold >= cost });
    }
    const company = ownedHeroes(m);
    for (const d of kCardPool) {
      const promoted = company.some((h) => heroPath(m, h)?.id === d.owner) && (d.kind === 'active' || d.kind === 'passive');   // an advanced class's Essences show once a hero is promoted to it
      if (!(ownerInParty(d.owner, company) || promoted) || cardRetired(d.id) || kEssenceUnlockCost[d.rarity] === 0) continue;
      const open = essenceUnlocked(m, d.id), cost = kEssenceUnlockCost[d.rarity];
      s.items.push({
        column: 3, id: `Essence:${d.id}`, label: d.name, detail: `${cardRarityLabel(d.rarity)} Essence for ${d.owner === '*' ? 'the party' : heroLabel(d.owner)}: appears in offers once unlocked`,
        level: open ? 1 : 0, maxLevel: 1, cost, maxed: open, canBuy: !open && m.gold >= cost,
      });
    }
    for (const v of kVows) {
      const open = vowUnlocked(m, v.id);
      s.items.push({
        column: 4, id: `Vow:${v.id}`, label: v.name, detail: `${v.text} Heat ${v.heat}.`, level: 0, maxLevel: 1, cost: 0, maxed: false, canBuy: open,
        on: open && m.vows.includes(v.id), locked: open ? '' : `Reach floor ${v.unlockFloor}`,
      });
    }
    s.vowSummary = vowHeat(m) === 0 ? 'No Vows: normal rewards.' : `Heat ${vowHeat(m)}: Guild Marks and XP x${vowMultiplier(m).toFixed(2)}`;
    return s;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the amount only applied to the removed stat ranks
  templeBuy(itemId: string, _amount = 1): boolean {
    if (this.flow.active()) return false;
    this.ensureMetaLoaded();
    const parts = itemId.split(':');
    if (parts[0] !== 'MergeSigil') this.armedMerge = '';
    let ok = false;
    if (parts.length === 2 && parts[0] === 'Party') {
      const r = toggleActiveHero(this.meta, parts[1]);
      if (r !== RosterResult.Added && r !== RosterResult.Removed) return false;
      ok = true;
    } else if (parts.length === 3 && parts[0] === 'Promote') {
      if (!rosterOwns(this.meta, parts[1])) return false;
      ok = promote(this.meta, parts[1], parts[2], heroLevel(this.meta, parts[1]), kPromotionFee, this.provisionalClasses) === '';
      if (ok) { this.behaviorNotices.push(...this.takeBehaviorNotices()); this.syncHeroTactics(parts[1]); }   // a promoted hero keeps the behaviors its new class still allows
    } else if (parts.length === 3 && parts[0] === 'Signature') {   // 'Signature:<hero>:<signature id>', '' clears; free to change between fights
      if (!rosterOwns(this.meta, parts[1])) return false;
      ok = chooseSignature(this.meta, parts[1], parts[2]) === '';
      if (ok) { this.behaviorNotices.push(...this.takeBehaviorNotices()); this.syncHeroTactics(parts[1]); }   // the old signature's behavior leaves the column
    } else if (parts.length === 2 && parts[0] === 'Dungeon') {
      return this.selectDungeon(parts[1]);
    } else if (parts.length === 2 && parts[0] === 'Recruit') {
      ok = hireDirect(this.meta, parts[1]) === '';
    } else if (parts.length === 1 && parts[0] === 'RecruitDraw') {
      ok = drawOffer(this.meta) === '';
    } else if (parts.length === 2 && parts[0] === 'RecruitPick') {
      ok = pickFromOffer(this.meta, parts[1]) === '';
    } else if (parts.length === 1 && parts[0] === 'SkipTraining') {
      ok = this.opts.companyRoster && completeTraining2(this.meta);   // skips whatever Training is left; the permit is paid once
    } else if (parts.length === 2 && parts[0] === 'QuestAccept') {
      ok = this.opts.companyRoster && acceptQuest(this.meta, parts[1]) === '';
    } else if (parts.length === 2 && parts[0] === 'QuestDrop') {
      ok = dropQuest(this.meta, parts[1]);
    } else if (parts.length === 2 && parts[0] === 'Notice') {
      ok = this.meta.notices.includes(parts[1]);
      this.meta.notices = this.meta.notices.filter((n) => n !== parts[1]);
    } else if (parts.length === 3 && parts[0] === 'OpenSocket') {
      ok = this.openGearSocket(parts[1], Number(parts[2]) === 1 ? GearSlot.Armor : GearSlot.Weapon);
    } else if (parts.length === 2 && parts[0] === 'Socket') {
      ok = this.setSigilSocket(parts[1], this.nextSigilFor(parts[1]));
    } else if (parts.length === 2 && parts[0] === 'MergeSigil') {
      // Two taps (review Dec 14): the first arms the merge and says what is lost, the second merges.
      if (this.armedMerge === parts[1]) { this.armedMerge = ''; ok = this.mergeSigil(parts[1]); } else { this.armedMerge = parts[1]; ok = true; }
    } else if (parts.length === 2 && parts[0] === 'Sanctum') {
      ok = buySanctum(this.meta, parts[1]);
    } else if (parts.length === 2 && parts[0] === 'Essence') {
      ok = buyEssenceUnlock(this.meta, parts[1]);
    } else if (parts.length === 2 && parts[0] === 'Vow') {
      ok = toggleVow(this.meta, parts[1]);
    } else if (parts.length === 2 && parts[0] === 'Stat') {
      const def = shippedEssenceConfig().stats.find((d) => d.name === parts[1]);
      if (def && this.statUnlockClasses(def.name, def.classes) === undefined) return false;   // hidden: nobody could use it
      ok = buyStatUnlock(this.meta, parts[1]).ok;
    } else if (parts.length === 3 && parts[0] === 'Gear') {
      if (this.opts.permanentGear) return false;
      ok = buyGear(this.meta, parts[1], parts[2] === '0' ? GearSlot.Weapon : GearSlot.Armor).ok;
    }
    if (!ok) return false;
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
    return true;
  }

  /** Starts a new playable run (new random seed; the meta is kept). */
  startNewRun(seed = 0): boolean { this.behaviorNotices.push(...this.takeBehaviorNotices()); return this.startRunWithFights(seed); }
  /** Lines about behaviors heroes lost at the start of a run, for the guild screen to show and clear. */
  readonly behaviorNotices: string[] = [];

  /** Testing builds: wipes all saved progress and starts a fresh run. */
  resetAllProgress(): boolean {
    this.ensureMetaLoaded();
    resetProgress(this.meta);
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
    return this.startNewRun();
  }

  /** Save slots (Nov 19): the store now reads another slot, so read its progress again. Call with no run in progress. */
  reloadMeta(): void {
    this.metaLoaded = false;
    this.armedMerge = '';
    this.ensureMetaLoaded();
    this.runSaveText = undefined;
    this.notify(RunChange.MetaChanged);
  }

  // ------------------------------------------------------------------------------------------ Heroes screen (Nov 19)
  /** Every hero with its fight-start stats (class base + Temple blessings + Temple gear; no in-run Essence). Each hero is built as a
   *  party unit in a throwaway sim, through the same EssenceApply and GearApply calls a fight uses. */
  getHeroes(): HeroSheet[] {
    this.ensureMetaLoaded();
    const flow = this.newFlow();
    this.applyMetaToFlow(flow);
    const side = flow.getSidebar();
    const out: HeroSheet[] = [];
    for (const cls of heroPool(this.meta)) {
      const row = this.heroRow(cls);
      if (!row) continue;
      const sim = new CombatSim(this.data, 1, this.combatConfig());
      const id = sim.addPartyUnit(cls);
      side.reset([cls]);
      applyEssenceToSim(sim, side);
      applyGearToSim(sim, this.meta, new Map(), this.gearConfig(), this.heroGear);
      applyLevelsToSim(sim, this.meta);
      const u = sim.getUnit(id);
      if (!u) continue;
      const roster = cls === rosterPriestClass() || cls === 'Warrior' || cls === 'Mage' || cls === 'Assassin';
      const owned = rosterOwns(this.meta, cls);
      out.push({
        className: cls, label: heroLabel(cls), role: roleLabel(row.RoleTag), owned, active: owned && rosterIsActive(this.meta, cls),
        note: owned ? '' : kLockedHeroes.includes(cls) ? heroLockNote : isCharacter(cls) ? recruitNote(cls) : roster ? 'Not owned yet' : 'Cannot be recruited yet',
        recruitCost: owned || !this.opts.companyRoster ? 0 : kProgression.permitCostDirect, canRecruit: hireRefusal(this.meta, cls) === '',
        level: heroLevel(this.meta, cls), xp: (({ have, need, capped }) => ({ have, need, capped }))(heroXpProgress(this.meta, cls)),
        stats: heroStatLines(u.stats, (stat) => side.isUnlocked(stat)),
        skills: heroSkills(row),
        promotion: {
          paths: this.promotionPaths(cls).map((b) => ({ id: b.id, name: b.name, blurb: b.provisional ? `${b.blurb} (Testing only.)` : b.blurb })), chosen: heroPath(this.meta, cls)?.id ?? '',
          atLevel: kPromotionLevel, fee: kPromotionFee,
          canPromote: owned && !isPromoted(this.meta, cls) && levelHasUnlock(heroLevel(this.meta, cls), 'AdvancedClass') && this.meta.gold >= kPromotionFee && this.promotionPaths(cls).length > 0,
        },
        signatures: { options: signatureChoicesOf(this.meta, cls).map((s) => ({ id: s.id, name: s.name, text: s.text, behavior: signatureBehaviors(s.id).length > 0 })), chosen: signatureIds(this.meta).get(cls) ?? '', atLevel: levelOfUnlock('Signature') ?? 14 },
        rank: this.heroRank(cls).id, basicClass: characterById(cls)?.Class ?? '', behaviors: this.heroBehaviors(cls),
      });
    }
    return out;
  }

  /** A hero's behaviors as the guild screen shows them. */
  private heroBehaviors(heroId: string): HeroSheet['behaviors'] {
    const rank = this.heroRank(heroId);
    if (!this.rules()?.features.heroTactics) return { slots: 0, available: 0, rows: [], options: [], pending: 0 };
    const tile = (id: string): { id: string; name: string; text: string } => {
      if (id === kDefaultTile) return { id, name: 'Default', text: 'The usual way of fighting. Behaviors below this line are not used.' };
      const t = kTactics.get(id);
      return { id, name: t?.name ?? id, text: t?.text ?? '' };
    };
    const active = this.heroActive(heroId), known = this.meta.heroKnown.get(heroId) ?? [];
    const open = this.heroLearnable(heroId);
    return {
      slots: this.heroSlots(heroId), available: rank.available,
      rows: this.heroOrder(heroId).map((id) => ({ ...tile(id), on: active.includes(id), learned: known.includes(id) })),
      options: open.options.map(tile), pending: open.pending,
    };
  }

  /** Sets the next expedition's party: 1 to 3 owned heroes, no repeats. Returns false (nothing changes) otherwise. */
  setParty(heroes: readonly string[]): boolean {
    if (this.flow.active()) return false;
    this.ensureMetaLoaded();
    if (inTraining(this.meta)) return false;   // Training's party is fixed
    if (heroes.length < 1 || heroes.length > partySlots(this.meta) || new Set(heroes).size !== heroes.length) return false;
    if (!heroes.every((h) => rosterOwns(this.meta, h))) return false;
    this.meta.activeParty = [...heroes];
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
    return true;
  }

  /** The next expedition's party in slot order (what the Heroes screen's party bar shows). */
  getParty(): string[] {
    this.ensureMetaLoaded();
    return activeParty(this.meta);
  }

  /** Auto Party: the owned heroes in role order (a tank, a healer, then damage), up to 4. */
  autoParty(): string[] {
    this.ensureMetaLoaded();
    const pool = heroPool(this.meta);
    const owned = pool.filter((h) => rosterOwns(this.meta, h));
    const role = (h: string): number => rolePriority(this.heroRow(h)?.RoleTag ?? '');
    const sorted = [...owned].sort((a, b) => role(a) - role(b) || pool.indexOf(a) - pool.indexOf(b));
    // One hero per role first (a tank, a healer, a ranged damage dealer), then whoever is left in the same order: with six heroes owned a
    // second tank or healer comes after the first of every role.
    const out: string[] = [];
    const roles = new Set<number>();
    for (const h of sorted) if (!roles.has(role(h))) { roles.add(role(h)); out.push(h); }
    for (const h of sorted) if (!out.includes(h)) out.push(h);
    return out.slice(0, partySlots(this.meta));
  }

  /** Expedition slots this save has (3, or 4 once unlocked; 4 in the shipped-heroes mode). */
  partySlots(): number { this.ensureMetaLoaded(); return partySlots(this.meta); }
  /** Company roster: Training 1 is still ahead (the next expedition is Training; the party is fixed). */
  inTraining(): boolean { this.ensureMetaLoaded(); return inTraining(this.meta); }
  /** The Training the next expedition is: 1, 2, or 0 when Training is over. */
  trainingStage(): 0 | 1 | 2 { this.ensureMetaLoaded(); return trainingStage(this.meta); }
  /** Training 2 may begin: the party holds a hero who was not in Training 1. */
  training2Ready(): boolean { this.ensureMetaLoaded(); return training2Ready(this.meta); }
  /** The run in progress is Training. */
  isTutorialRun(): boolean { return this.tutorial; }

  // ------------------------------------------------------------------------------------------ recruitment (Dec 9)
  private recruitCard(id: string): RecruitCard {
    const c = characterById(id)!, p = passiveById(c.PersonalPassiveId), m = this.meta;
    const owned = c.Starter || m.recruits.includes(id);
    const why = owned ? '' : hireRefusal(m, id);
    return {
      id, name: c.Name, classLabel: basicClassLabel(id), passiveName: p?.Name ?? '', passiveText: p?.Text ?? '',
      state: owned ? 'owned' : recruitUnlocked(m, id) ? 'available' : 'locked', lockText: recruitLockText(id), inOffer: m.recruitOffer.includes(id),
      canHire: why === '', hireWhy: why,
    };
  }
  getRecruitView(): RecruitView {
    this.ensureMetaLoaded();
    const m = this.meta, c = kProgression;
    const v: RecruitView = {
      valid: this.opts.companyRoster, permits: m.permits, renown: m.renown, renownNeed: renownForPermit(m.permitsEarned),
      costStandard: c.permitCostStandard, costDirect: c.permitCostDirect, canDraw: false, drawWhy: '', offer: [], cards: [],
      owned: ownedHeroes(m).length, total: heroPool(m).length, trainingDone: trainingOver(m), trainingStage: trainingStage(m), training2Ready: training2Ready(m),
      slots: partySlots(m), maxSlots: c.maxSlots, slotFloor: c.fourthSlotFloor, slot4: m.slot4, notices: [...m.notices],
    };
    if (!v.valid) return v;
    const why: RecruitRefusal = drawRefusal(m);
    v.canDraw = why === '';
    v.drawWhy = why === 'no one left to recruit' && unrecruited(m).length > 0 ? 'everyone left is not met yet' : why;
    v.offer = m.recruitOffer.map((id) => this.recruitCard(id));
    v.cards = heroPool(m).map((id) => this.recruitCard(id));
    return v;
  }
  /** Recruits eligible for an offer or a hire right now (for tests and the bot). */
  eligibleRecruits(): string[] { this.ensureMetaLoaded(); return eligibleRecruits(this.meta); }

  // ------------------------------------------------------------------------------------------ Training (Dec 9)
  /** The Training room the party is in (by route depth), if this is Training. */
  private tutorialRoom(): TutorialRoom | undefined {
    if (!this.tutorial) return undefined;
    const run = this.flow.getRun();
    const node = run.floor.nodes[run.currentNode];
    return node ? trainingRooms(this.tutorialStage)[node.depth - 1] : undefined;
  }
  tutorialView(): TutorialView | undefined {
    const room = this.tutorialRoom();
    if (!room) return undefined;
    const base = { room: room.room, rooms: trainingRooms(this.tutorialStage).length, title: room.title, stage: this.tutorialStage === 2 ? 2 as const : 1 as const };
    if (this.tutorialFail !== undefined) return { ...base, phase: 'failed', text: this.tutorialFail };
    if (this.placing) return { ...base, phase: 'place', text: room.placeTip };
    const st = this.sim?.getState();
    if (this.flow.fightPending()) return st === FightState.Running ? { ...base, phase: 'fight', text: room.fightTip } : { ...base, phase: 'place', text: room.placeTip };   // walking in: the fight is still ahead
    return { ...base, phase: 'after', text: room.afterTip };
  }
  /** Why the party lost, in a sentence the player can act on, then the room's own hint. */
  private tutorialAdvice(sim: CombatSim): string {
    const room = this.tutorialRoom();
    const fd = sim.getFirstDeath();
    const v = fd.valid ? sim.getUnit(fd.victim) : undefined;
    const fighter = sim.getUnits().find((u) => !u.enemy && !u.summon && characterById(u.name)?.Class === 'BasicFighter');
    const fName = fighter ? heroLabel(fighter.name) : 'your Fighter';
    let why = '';
    if (v && !v.enemy) {
      const cls = characterById(v.name)?.Class ?? '';
      if (cls === 'BasicFighter') why = `${heroLabel(v.name)} fell first. He needs the Healer within 4 hexes so her heals reach him, and the others hitting what hits him.`;
      else why = `${heroLabel(v.name)} fell first: enemies attack the closest hero, and ${heroLabel(v.name)} was the closest to one of them. Keep ${fName} between the enemies and ${heroLabel(v.name)}.`;
    }
    return [why, room?.failHint ?? ''].filter((x) => x !== '').join(' ');
  }
  /** Training: try the lost room again with the party at full health, from the placement pause. Nothing is lost. */
  tutorialRetry(): boolean {
    if (!this.tutorial || this.tutorialFail === undefined || !this.flow.fightPending()) return false;
    this.tutorialFail = undefined;
    const gauge = this.sim?.getGauge().value() ?? 0;   // the gauge the room began with comes back too (a lost fight drains nothing)
    this.sim = undefined;
    this.killSubSim = undefined;
    this.inFirstFight = true;
    this.finishHandled = true;
    this.placing = false;
    const ok = this.startPendingFight();
    const g = (this.sim as CombatSim | undefined)?.getGauge();   // startPendingFight made a new one
    if (g && gauge > g.value()) g.restore(gauge - g.value());
    this.notify(RunChange.RoomChanged);
    return ok;
  }
  /** Skips Training from the Office: its permits are paid (once) and normal expeditions open. */
  skipTraining(): boolean { return this.templeBuy('SkipTraining'); }

  /** Testing builds: wipes all saved progress without starting a run (the Temple stays up). */
  resetProgressOnly(): void {
    this.ensureMetaLoaded();
    resetProgress(this.meta);
    this.ensureSaveSeed();   // a fresh seed: a reset save does not see the same offers again
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
  }

  // ------------------------------------------------------------------------------------------ debug
  /** Testing builds (director Dec 16): skips ahead to test promotion. Training is ended, every roster character joins the company, every
   *  hero not yet promoted is raised to level 10 (a higher level is kept), the fourth party slot opens, and Faith is raised to at least the
   *  fee for every hero still to promote. Nothing is taken away. Refused during a run and outside the company roster. Returns how many
   *  heroes are now ready to promote (-1 when refused). */
  debugPromotionReady(): number {
    if (this.flow.active() || !this.opts.companyRoster || !this.meta.companyRoster) return -1;
    const m = this.meta;
    completeTraining2(m);
    m.notices = m.notices.filter((n) => n !== 'tutorial' && n !== 'permit');   // no pop-ups for steps the tester skipped
    for (const id of kCharacterIds) if (!rosterOwns(m, id) && !m.recruits.includes(id)) m.recruits.push(id);
    m.slot4 = true;
    const cap = xpForLevel(kPromotionLevel);
    let ready = 0;
    for (const id of kCharacterIds) {
      if (isPromoted(m, id)) continue;
      if ((m.heroXp.get(id) ?? 0) < cap) m.heroXp.set(id, cap);
      ++ready;
    }
    m.gold = Math.max(m.gold, ready * kPromotionFee);
    this.applyMetaToFlow();
    this.saveMeta();
    this.notify(RunChange.MetaChanged);
    return ready;
  }

  debugGrantEssence(amount: number): void {
    this.flow.debugGrantEssence(amount);
    this.notify(RunChange.EssenceChanged);
  }

  debugKillPartyMember(className: string): boolean {
    const sim = this.sim;
    if (!sim) return false;
    for (const u of sim.getUnits()) {
      if (!u.enemy && !u.summon && !u.removed && u.alive && u.name === className) {
        u.hp = 0;
        u.alive = false;
        return true;
      }
    }
    return false;
  }
}

/** FMath::Rand-style seed for a new run (any positive integer below 2^53). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31) * 2654435761 % 9007199254740991 + 1;
}
