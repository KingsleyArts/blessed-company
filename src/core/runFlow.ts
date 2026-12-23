// RunFlow port (Core/RunFlow.h): the run state machine. Sits on RunState and the Floor Generator and knows nothing about
// combat: it hands out a FightSpec for each fight room, is told about kills and fight results, and answers the run rules
// (payouts, kill quota and crystal, movement and fog, boss floor 10, wipe / abandon / victory).
// The caller (runSim.ts, or the Phaser run scene) runs the fights. Pure rules code: no Phaser imports.
import { lround } from './cstd';
import { EssenceSidebar, BuyRefusal, type BuyResult } from './essenceSidebar';
import {
  EnemyType, RoomType, findPath, rollPack, floorSeed, floorSizeOf, generate, kEnemyTypeCount, revealNode, pruneFloor, withFloorSize, emptyPack,
  type Config, type Dir, type EnemyPack, type FloorSize, type Floor, type Node,
} from './floorGenerator';
import { dungeonById, dungeonEnemy, dungeonNumber, kHomeDungeon, type Dungeon } from './dungeon';
import { CardDeck } from './cards';
import { padL } from './printf';
import { Rng, u64 } from './rng';
import { cloneRunConfig, defaultRunConfig, type RunConfig } from './runConfig';
import { endRun, makeRunState, nextFloor, startRun, type RunState } from './runState';
import { kDefaultGearUpgrade, upgradeChance } from './gearUpgrade';
import { kSocket } from './sigils';
import { GearSlot, gearKey, gearOwner } from './temple';
import { trainingRooms, type TutorialRoom } from './progression';
import { liveFormation } from './labConfig';
import { dungeonCast } from './dungeon';
import { SpawnPattern, kPlacement, rollSpawnPattern, withFlankers } from './placement';

export enum RunOutcome { InProgress, Wiped, Abandoned, Victory }
export function runOutcomeName(o: RunOutcome): string {
  switch (o) {
    case RunOutcome.InProgress: return 'IN PROGRESS';
    case RunOutcome.Wiped: return 'WIPED';
    case RunOutcome.Abandoned: return 'ABANDONED';
    case RunOutcome.Victory: return 'VICTORY';
  }
  return '?';
}

export enum FightResult { Won, Wiped, TimedOut }

export function roomTypeName(t: RoomType): string {
  switch (t) {
    case RoomType.Combat: return 'Combat';
    case RoomType.Elite: return 'Elite';
    case RoomType.Treasure: return 'Treasure';
    case RoomType.Rest: return 'Recovery';
    case RoomType.Boss: return 'Boss';
    case RoomType.Exit: return 'Exit';
    case RoomType.Shop: return 'Shop';
  }
  return '?';
}
/** The EnemyData.csv row names. */
export function enemyTypeName(t: EnemyType, dungeon: Dungeon = kHomeDungeon): string {
  return dungeonEnemy(dungeon, t) ?? '?';
}

/** RunFlow's part of a run save (save slots, Nov 19): everything start() and the rooms since have changed. The floor itself is not
 *  stored: it is generated again from the seed and floor number, then the fog and cleared rooms are put back. */
/** Saves from before floor sizes were tunable were all built at these sizes. */
const kOldSaveFloorSize: FloorSize = { min: 10, max: 20, tutorialMin: 5, tutorialMax: 8 };

export interface FlowCheckpoint {
  /** The dungeon's id; absent for the first dungeon (and in older saves). */
  site?: string;
  /** The size the current floor was built with, so a resume rebuilds the same floor whatever the setting is now. */
  floorSize?: FloorSize;
  /** Priestess-from-the-start runs: whether floor 1 is the small first floor. Absent in older saves. */
  priestStartTutorial?: boolean;
  seed: bigint;
  floorNumber: number;
  currentNode: number;
  party: string[];
  gold: number;
  essence: number;
  /** Visited and known (drawn) rooms, by node id. */
  revealed: number[];
  known: number[];
  cleared: number[];
  crystalFound: boolean;
  bossKilled: boolean;
  floorKills: number;
  runKills: number;
  roomsCleared: number;
  essenceEarned: number;
  essenceSpent: number;
  sidebar: { className: string; ranks: [string, number][] }[];
  dungeonGear: [string, number][];
  gearRng: bigint;
  /** Sigil drop rolls (Phase 8); absent in older saves. */
  sigilRng?: bigint;
  /** Gear found but not yet given to a hero (choice mode, director Nov 21); absent in older saves. */
  pendingGear?: PendingGear[];
  /** Elite and boss rooms won so far (Renown, Dec 9); absent in older saves and when zero. */
  elitesCleared?: number;
  bossesCleared?: number;
  /** Roguelite cards (card mode only): the taken cards, picks waiting with their rare bonus, the offer on screen and the offer stream. */
  cards?: { taken: [string, string[]][]; bonus: number[]; kinds?: ('new' | 'rank')[]; ranks?: [string, number][]; offerKind?: 'new' | 'rank'; offer: string[]; rng: bigint };
  /** Shop stock already bought on this floor, by item index (absent in older saves). */
  shopSold?: number[];
  /** Gems in hand and the shop buffs running (rooms left each); absent in older saves. */
  gems?: number;
  /** Run-long shop perks: stacks owned each. */
  buffs?: [string, number][];
  /** Potion belt charges (Dec 8); absent in older saves. */
  potions?: number;
}

/** What the combat layer needs to run one fight room. */
export interface FightSpec {
  nodeId: number;
  floor: number;
  room: RoomType;
  enemies: string[];
  hasWave: boolean;
  waveAtSeconds: number;
  waveEnemies: string[];
  /** Combat random seed for this fight (own stream). */
  seed: bigint;
  /** Where the opening pack stands (placement pass, Dec 13). */
  spawn: SpawnPattern;
}

export const makeFightSpec = (): FightSpec => ({
  nodeId: -1, floor: 1, room: RoomType.Combat, enemies: [], hasWave: false, waveAtSeconds: 0,
  waveEnemies: [], seed: 0n, spawn: SpawnPattern.Front,
});

export enum EntryKind { Rejected, Fight, Treasure, Passed, Exit, Shop, Recovery }
export interface RoomEntry {
  kind: EntryKind;
  gold: number;
}
const rejected = (): RoomEntry => ({ kind: EntryKind.Rejected, gold: 0 });

export enum TeleportResult { Rejected, NextFloor, Victory }

export interface RunResults {
  outcome: RunOutcome;
  floorReached: number;
  essenceEarned: number;
  essenceCarryOver: number;
  goldEarned: number;
  seed: bigint;
  causeOfDeath: string;
  killerName: string;
  kills: number;
  roomsCleared: number;
  /** Elite rooms and boss rooms won (Renown, Dec 9). */
  elitesCleared: number;
  bossesCleared: number;
}

export const makeRunResults = (): RunResults => ({
  outcome: RunOutcome.InProgress, floorReached: 0, essenceEarned: 0, essenceCarryOver: 0, goldEarned: 0, seed: 0n,
  causeOfDeath: '', killerName: '', kills: 0, roomsCleared: 0, elitesCleared: 0, bossesCleared: 0,
});

/** Rooms joined to a room by a door (N, E, S, W order). */
export function neighborsOf(f: Floor, id: number): number[] {
  if (id < 0 || id >= f.nodes.length) return [];
  return [...f.nodes[id].next];
}

export interface MoveResult {
  accepted: boolean;
  path: number[];
  walked: number[];
  arrived: boolean;
  last: RoomEntry;
}

/** "F%d n%d %-14s %-7s | %s | essence %d gold %d | kills %d/%d" */
export function formatRoomLine(floor: number, node: number, room: string, result: string, partyHp: string, essence: number,
  gold: number, kills: number, quota: number): string {
  return `F${floor} n${node} ${padL(room, 14)} ${padL(result, 7)} | ${partyHp} | essence ${essence} gold ${gold} | kills ${kills}/${quota}`;
}

export interface PartyLuck { essencePerKill: number; essencePerRoom: number; goldPerKill: number; goldPerRoom: number }
export interface GearDrop { className: string; slot: GearSlot; dungeonLevel: number; /** false when a permanent upgrade's roll failed (dungeonLevel is then the unchanged level). */ landed: boolean }
/** A found piece of gear waiting for the player to pick a hero. `suggested` is the hero the old random roll picked (what Auto gives it to). */
export interface PendingGear { slot: GearSlot; suggested: string; /** Boss reward: every hero gets the upgrade, each on their own chance. */ party?: boolean; /** A piece bought in the shop: it lands for sure, unless the piece is at the cap (director Dec 15). */ sure?: boolean }

/** One thing the gold goblin sells. `kind` is what it gives: a weapon or armor upgrade (the player picks the hero), an Essence pick, or a better Essence pick. */
export interface ShopItem { kind: 'weapon' | 'armor' | 'essence' | 'rankUp' | 'buff' | 'potion' | 'sigil'; name: string; text: string; price: number; currency: 'gold' | 'gems'; sold: boolean; /** Buff id (kind 'buff'). */ buff?: string }

/** The shop's run-long perks (director Dec 8): bought with gems, they last the whole run and stack. Strengths per stack are DRAFT. */
export const kShopBuffs: { id: string; name: string; text: string; per: number }[] = [
  { id: 'might', name: 'Might', text: 'The party deals 5% more damage.', per: 0.05 },
  { id: 'ward', name: 'Ward', text: 'The party takes 5% less damage.', per: 0.05 },
  { id: 'vigor', name: 'Vigor', text: 'Healing is 8% stronger.', per: 0.08 },
];
export interface BuffTotals { damage: number; guard: number; heal: number }

const FIGHT_SEED_MUL = 0xa24baed4963ee407n;
/** Roguelite cards: a pick every this many cleared ordinary rooms (DRAFT), on top of floor clears, Elites, bosses and chests. */
const CARD_SEED_XOR = 0xc0de5eed1234abcdn;
/** Items the goblin sells on a floor (getShopStock). */
const kShopSlots = 8;
const SHOP_SIGIL_XOR = 0x51a1c0de5eed7777n;
const CHEST_SEED_MUL = 0x9fb21c651e98df25n;
const GEAR_SEED_XOR = 0x6ea2d40f5eedc0den;
const SIGIL_SEED_XOR = 0x51a11c0de5eedn;
/** A Boss or Elite room cleared: the run manager decides with the company's collection whether a sigil drops (Phase 8). */
export interface SigilEvent { source: 'boss' | 'elite' | 'shop'; roll: number; pick: number }

export class RunFlow {
  /** Where this expedition takes place. */
  site: Dungeon = kHomeDungeon;
  /** Combat and Elite rooms field the laboratory's formations instead of a random pack (the game itself, director Dec 21). */
  formations = false;
  /** The place in the order of the dungeon the run is in, from 1: its gear band sets the upgrade chance and cap (director Dec 14). */
  dungeonNumber(): number { return dungeonNumber(this.site.id); }
  /** Set before start(). A dungeon sets how many floors lead to its boss. */
  setSite(d: Dungeon): void { this.site = d; this.cfg.floor = { ...this.cfg.floor, bossInterval: d.floors }; }
  private cfg: RunConfig;
  private run: RunState = makeRunState();
  private results: RunResults = makeRunResults();
  private cleared: number[] = [];
  private crystalFound = false;
  private bossKilled = false;
  private floorKills = 0;
  private runKills = 0;
  private roomsCleared = 0;
  private unsavedGold = 0;
  private gems = 0;
  private buffs = new Map<string, number>();
  private potions = 0;
  private priestOwned = false;
  private pendingFight = false;
  private pending: FightSpec = makeFightSpec();
  private sidebar: EssenceSidebar;
  private essenceEarned = 0;
  private essenceSpent = 0;
  private luck: PartyLuck = { essencePerKill: 0, essencePerRoom: 0, goldPerKill: 0, goldPerRoom: 0 };
  private dungeonGear = new Map<string, number>();
  private drops: GearDrop[] = [];
  private gearChoice = false;
  /** Live game: a Treasure room holds a chest the party walks to and opens (sometimes guarded); off = the room pays on entry (Unreal parity). */
  private chestMode = false;
  /** The Training expedition (Dec 9): one floor whose rooms, by route depth, hold these packs and door rewards; Ascend ends it in victory. */
  private tutorialRooms: readonly TutorialRoom[] | undefined;
  private elitesCleared = 0;
  private bossesCleared = 0;
  /** The Treasure room whose chest is closed and waiting for the party (-1 none); the room only counts as cleared once it is opened. */
  private chestNode = -1;
  /** Treasure rooms of this floor whose guards are already beaten. */
  private guardsDown = new Set<number>();
  /** The gold goblin's shop (live game): off, the Shop room is just passed through. */
  private shopMode = false;
  /** Items bought from this floor's shop, by index. */
  private shopSold = new Set<number>();
  /** The party stands in the shop and its panel is open (closing it only hides the panel; the stock stays). */
  private shopPanel = false;
  /** Permanent gear mode (live game): upgrades are permanent levels kept in this map (the MetaSave's), rolled against upgradeChance. */
  private permGear: Map<string, number> | undefined;
  private pendingGear: PendingGear[] = [];
  private gearRng = new Rng(0);
  private sigilRng = new Rng(0);
  private sigilEvents: SigilEvent[] = [];
  /** Levels a class piece's open sockets add to its cap (set by the run manager; Phase 8). */
  private capBonus: (className: string, slot: GearSlot) => number = () => 0;
  private heroCanGain: (hero: string, slot: GearSlot, classLevel: number) => boolean = () => true;
  /** Roguelite cards (branch roguelite-cards): off by default; the live game turns it on. */
  private cardMode = false;
  private deck = new CardDeck();
  private cardRng = new Rng(0);
  private pickBonus: number[] = [];
  /** What each waiting pick is: a new Essence, or a rank-up among the ones owned (director Nov 29). */
  private pickKinds: ('new' | 'rank')[] = [];
  private builtSize: FloorSize;
  private priestStart: boolean | undefined;   // undefined: the first floor is not small (soaks, older saves)

  constructor(config: RunConfig = defaultRunConfig()) {
    this.cfg = cloneRunConfig(config);
    this.builtSize = floorSizeOf(this.cfg.floor);
    this.sidebar = new EssenceSidebar(this.cfg.essence.clone());
  }

  // ---- run start ----
  /** The heroes the run starts with (party picker), set BEFORE start. */
  setStartParty(party: readonly string[]): void { this.cfg.startParty = [...party]; }
  /** The Priestess is owned but may be benched: floors are generated as if she were in the party. */
  setPriestOwned(owned: boolean): void { this.priestOwned = owned; }
  /** The Priestess is in from the start (director, Nov 21): `firstFloorSmall` keeps the small first floor. */
  setPriestStart(firstFloorSmall: boolean): void { this.priestStart = firstFloorSmall; }
  /** Testing builds: the size of floors built from now on. The current floor keeps its layout. */
  setFloorSize(s: FloorSize): void { this.cfg.floor = withFloorSize(this.cfg.floor, s); }

  start(seed: bigint | number, priestUnlocked: boolean, startFloor = 1): void {
    const s = u64(seed);
    this.builtSize = floorSizeOf(this.cfg.floor);
    const party = [...this.cfg.startParty];
    if (priestUnlocked && !party.includes(this.cfg.rescueClass)) party.push(this.cfg.rescueClass);
    if (this.tutorialRooms) {   // Training: one floor exactly as long as the table, no Elites or shop
      const n = this.tutorialRooms.length;
      this.cfg.floor = { ...this.cfg.floor, roomCountMin: n, roomCountMax: n, tutorialFloor: 0, eliteMinFloor: 1000, shopEvery: 0 };
      this.builtSize = floorSizeOf(this.cfg.floor);
      startFloor = 1;
    }
    startRun(this.run, s, party, this.floorConfig(party.includes(this.cfg.rescueClass)));
    this.applyTutorialFloor();
    if (startFloor > 1) {
      this.run.floorNumber = startFloor;
      this.run.floor = generate(s, startFloor, this.floorConfig(party.includes(this.cfg.rescueClass)));
      this.run.currentNode = this.run.floor.startNode;
      revealNode(this.run.floor, this.run.currentNode);
    }
    this.results = makeRunResults();
    this.results.seed = s;
    this.results.outcome = RunOutcome.InProgress;
    this.runKills = this.roomsCleared = this.unsavedGold = this.essenceEarned = this.essenceSpent = 0;
    this.elitesCleared = this.bossesCleared = 0;
    this.gems = 0;
    this.potions = 0;
    this.buffs.clear();
    this.sidebar.reset(this.run.party);
    this.dungeonGear.clear();
    this.drops = [];
    this.pendingGear = [];
    this.gearRng = new Rng(s ^ GEAR_SEED_XOR);
    this.sigilRng = new Rng(s ^ SIGIL_SEED_XOR);
    this.sigilEvents = [];
    this.deck.reset();
    this.pickBonus = [];
    this.pickKinds = [];
    this.cardRng = new Rng(s ^ CARD_SEED_XOR);
    this.pendingFight = false;
    this.resetFloorState();
    this.enterCurrent();
  }

  // ---- roguelite cards ----
  /** Card (roguelite) mode: with four heroes the first floors are ordinary ones (director Nov 28), so the small Grunt-only tutorial floor
   *  and the gentler floor 1-2 room mix are off. The Unreal-parity layer never turns this on. */
  setCardMode(on: boolean): void {
    this.cardMode = on;
    this.cfg.floor.chestSchedule = on;
    if (on) {
      this.cfg.floor.tutorialFloor = 0;
      this.cfg.floor.weightTiers = [this.cfg.floor.weightTiers[this.cfg.floor.weightTiers.length - 1]];
    }
  }
  cardsEnabled(): boolean { return this.cardMode; }
  getDeck(): CardDeck { return this.deck; }
  /** A pick is earned: it opens an offer of 3 cards. `rareBonus` pushes the offer toward Rare and Epic (chests, Elites, bosses). */
  grantPick(rareBonus = 0, kind: 'new' | 'rank' = 'new'): void {
    if (!this.cardMode) return;
    this.pickBonus.push(rareBonus);
    this.pickKinds.push(kind);
    this.deck.pending = this.pickBonus.length;
  }
  /** The offer on screen (rolled when the first pick is waiting); empty when nothing is waiting or no card is left to offer. */
  currentOffer(): readonly string[] {
    if (!this.cardMode) return [];
    while (this.deck.offer.length === 0 && this.pickBonus.length > 0) {
      this.deck.offerKind = 'new';
      if (this.pickKinds[0] === 'rank') {
        this.deck.offer = this.deck.rollRank(this.cardRng, this.run.party, 3);
        if (this.deck.offer.length > 0) this.deck.offerKind = 'rank'; else this.pickKinds[0] = 'new';   // nothing to rank up yet: it becomes a new Essence
      }
      if (this.deck.offerKind === 'new') this.deck.offer = this.deck.roll(this.cardRng, this.run.party, 3, this.pickBonus[0]);
      if (this.deck.offer.length === 0) { this.pickBonus.shift(); this.pickKinds.shift(); this.deck.pending = this.pickBonus.length; }   // nothing left to offer: the pick is lost
    }
    return this.deck.offer;
  }
  /** Takes card `index` of the offer; returns its id, '' when there is no such card. */
  pickCard(index: number): string {
    if (this.currentOffer().length === 0) return '';
    const id = this.deck.take(index);
    if (id === '') return '';
    this.pickBonus.shift();
    this.pickKinds.shift();
    this.deck.pending = this.pickBonus.length;
    return id;
  }
  private cardsCheckpoint(): FlowCheckpoint['cards'] {
    if (!this.cardMode) return undefined;
    const s = this.deck.exportState();
    return { taken: s.taken, bonus: [...this.pickBonus], kinds: [...this.pickKinds], ranks: s.ranks, ...(s.offerKind === 'rank' ? { offerKind: 'rank' as const } : {}), offer: s.offer, rng: this.cardRng.getState() };
  }
  private cardRoomWon(room: RoomType): void {
    if (!this.cardMode) return;
    if (room === RoomType.Boss) this.grantPick(0.3);
    // Elites pay gear only and combat rooms pay gold and gems; Essence picks come from chests, floor clears, bosses and the shop (director Nov 29)
  }

  // ---- run saves ----
  /** The run's state for a save. Meant for a safe moment (no fight running); see RunManager's checkpoints. */
  checkpoint(): FlowCheckpoint {
    const nodes = this.run.floor.nodes;
    return {
      floorSize: { ...this.builtSize },
      ...(this.site.id === kHomeDungeon.id ? {} : { site: this.site.id }),
      ...(this.priestStart === undefined ? {} : { priestStartTutorial: this.priestStart }),
      seed: this.run.seed,
      floorNumber: this.run.floorNumber,
      currentNode: this.run.currentNode,
      party: [...this.run.party],
      gold: this.run.gold,
      essence: this.run.essence,
      revealed: nodes.filter((n) => n.revealed).map((n) => n.id),
      known: nodes.filter((n) => n.known).map((n) => n.id),
      cleared: nodes.filter((n) => this.isCleared(n.id)).map((n) => n.id),
      crystalFound: this.crystalFound,
      bossKilled: this.bossKilled,
      floorKills: this.floorKills,
      runKills: this.runKills,
      roomsCleared: this.roomsCleared,
      essenceEarned: this.essenceEarned,
      essenceSpent: this.essenceSpent,
      sidebar: this.sidebar.exportRanks(),
      dungeonGear: [...this.dungeonGear.entries()],
      gearRng: this.gearRng.getState(),
      sigilRng: this.sigilRng.getState(),
      ...(this.pendingGear.length > 0 ? { pendingGear: this.pendingGear.map((p) => ({ ...p })) } : {}),
      ...(this.cardMode ? { cards: this.cardsCheckpoint() } : {}),
      ...(this.shopSold.size > 0 ? { shopSold: [...this.shopSold] } : {}),
      ...(this.gems > 0 ? { gems: this.gems } : {}),
      ...(this.buffs.size > 0 ? { buffs: [...this.buffs.entries()] } : {}),
      ...(this.potions > 0 ? { potions: this.potions } : {}),
      ...(this.elitesCleared > 0 ? { elitesCleared: this.elitesCleared } : {}),
      ...(this.bossesCleared > 0 ? { bossesCleared: this.bossesCleared } : {}),
    };
  }

  /** Puts a saved run back (after the Essence context and Party Luck are set, as for start()). The floor is generated from the
   *  seed; if the party stood in a fight room it had not cleared (a floor start), that room's fight is pending again.
   *  Returns false, changing nothing, when the save does not fit the floor it generates. */
  restore(cp: FlowCheckpoint): boolean {
    if (cp.floorNumber < 1 || cp.party.length === 0) return false;
    if (cp.site !== undefined && dungeonById(cp.site).id !== cp.site) return false;   // a dungeon this build does not have
    this.setSite(dungeonById(cp.site ?? ''));
    const size = cp.floorSize ?? kOldSaveFloorSize;
    const floor = generate(cp.seed, cp.floorNumber, withFloorSize(this.floorConfig(cp.party.includes(this.cfg.rescueClass), cp.priestStartTutorial), size));
    const n = floor.nodes.length;
    const inRange = (ids: readonly number[]): boolean => ids.every((i) => Number.isInteger(i) && i >= 0 && i < n);
    if (!Number.isInteger(cp.currentNode) || cp.currentNode < 0 || cp.currentNode >= n) return false;
    if (!inRange(cp.revealed) || !inRange(cp.known) || !inRange(cp.cleared)) return false;
    this.builtSize = { ...size };
    this.priestStart = cp.priestStartTutorial;
    const run = this.run;
    Object.assign(run, makeRunState());
    run.seed = cp.seed;
    run.floorNumber = cp.floorNumber;
    run.floor = floor;
    run.party = [...cp.party];
    run.gold = cp.gold;
    run.essence = cp.essence;
    run.active = true;
    for (const i of cp.revealed) floor.nodes[i].revealed = true;
    for (const i of cp.known) floor.nodes[i].known = true;
    run.currentNode = cp.currentNode;
    revealNode(floor, run.currentNode);
    pruneFloor(floor, run.currentNode);
    this.results = makeRunResults();
    this.results.seed = cp.seed;
    this.results.outcome = RunOutcome.InProgress;
    this.resetFloorState();
    for (const i of cp.cleared) this.cleared[i] = 1;
    for (const i of cp.shopSold ?? []) if (Number.isInteger(i) && i >= 0 && i < kShopSlots) this.shopSold.add(i);
    this.crystalFound = cp.crystalFound;
    this.bossKilled = cp.bossKilled;
    this.floorKills = cp.floorKills;
    this.runKills = cp.runKills;
    this.roomsCleared = cp.roomsCleared;
    this.elitesCleared = cp.elitesCleared ?? 0;
    this.bossesCleared = cp.bossesCleared ?? 0;
    this.unsavedGold = 0;
    this.gems = Math.max(0, Math.floor(cp.gems ?? 0));
    this.potions = Math.min(this.cfg.potionMax, Math.max(0, Math.floor(cp.potions ?? 0)));
    this.buffs.clear();
    for (const [id, n] of cp.buffs ?? []) if (kShopBuffs.some((b) => b.id === id) && Number.isInteger(n) && n > 0) this.buffs.set(id, n);
    this.essenceEarned = cp.essenceEarned;
    this.essenceSpent = cp.essenceSpent;
    this.sidebar.importRanks(cp.sidebar);
    this.dungeonGear = new Map(cp.dungeonGear);
    this.drops = [];
    this.pendingGear = (cp.pendingGear ?? []).map((p) => ({ ...p }));
    this.gearRng = new Rng(cp.gearRng);
    this.sigilRng = new Rng(cp.sigilRng ?? (cp.gearRng ^ SIGIL_SEED_XOR));
    this.sigilEvents = [];
    this.deck.importState(cp.cards ? { taken: cp.cards.taken, pending: cp.cards.bonus.length, offer: cp.cards.offer, ranks: cp.cards.ranks, offerKind: cp.cards.offerKind } : undefined);
    this.pickBonus = cp.cards ? [...cp.cards.bonus] : [];
    this.pickKinds = this.pickBonus.map((_, i) => cp.cards?.kinds?.[i] === 'rank' ? 'rank' : 'new');
    this.cardRng = new Rng(cp.cards?.rng ?? (cp.seed ^ CARD_SEED_XOR));
    this.pendingFight = false;
    if (!this.isCleared(run.currentNode)) this.enterCurrent();
    return true;
  }

  // ---- Essence sidebar ----
  setEssenceContext(unlockedStats: readonly string[], classAllowedStats: ReadonlyMap<string, string[]>): void {
    this.sidebar.setUnlockedStats(unlockedStats);
    this.sidebar.setClassAllowedStats(classAllowedStats);
  }
  getSidebar(): EssenceSidebar { return this.sidebar; }
  buyEssence(character: number, stat: string, amount: number): BuyResult {
    if (!this.run.active) return { bought: 0, spent: 0, newRank: 0, refusal: BuyRefusal.NoCharacter, reason: 'No run in progress' };
    const wallet = { value: this.run.essence };
    const r = this.sidebar.buy(character, stat, amount, wallet);
    this.run.essence = wallet.value;
    this.essenceSpent += r.spent;
    return r;
  }
  debugGrantEssence(amount: number): void {
    if (this.run.active && amount > 0) {
      this.run.essence += amount;
      this.essenceEarned += amount;
    }
  }
  /** Debug floor 10 start: the run's dungeon gear level for a slot, and Essence left over (the tallies restart so the report shows only what is earned from here). */
  debugSetGear(className: string, slot: GearSlot, level: number): void { this.dungeonGear.set(gearKey(className, slot), Math.max(0, Math.trunc(level))); }
  debugSetEssence(amount: number): void {
    this.run.essence = Math.max(0, Math.trunc(amount));
    this.essenceEarned = this.essenceSpent = 0;
  }
  getEssenceSpent(): number { return this.essenceSpent; }
  getEssenceEarned(): number { return this.essenceEarned; }

  // ---- queries ----
  config(): RunConfig { return this.cfg; }
  getRun(): RunState { return this.run; }
  active(): boolean { return this.run.active; }
  fightPending(): boolean { return this.pendingFight; }
  pendingFightSpec(): FightSpec { return this.pending; }
  currentFloor(): Floor { return this.run.floor; }
  currentNode(): number { return this.run.currentNode; }
  isCleared(node: number): boolean { return node >= 0 && node < this.cleared.length && this.cleared[node] !== 0; }
  isCrystalFound(): boolean { return this.crystalFound; }
  isBossKilled(): boolean { return this.bossKilled; }
  getFloorKills(): number { return this.floorKills; }
  /** Beta: a floor is a route of rooms, start to the crystal room. Elite and Shop rooms along the way are choices, never required. */
  /** Testing: put the party in a room as if it had entered and cleared it (no fight, no payout). */
  debugStandIn(node: number): void {
    if (node < 0 || node >= this.run.floor.nodes.length) return;
    this.run.currentNode = node;
    revealNode(this.run.floor, node);
    this.markCleared(node);
  }
  roomsRequired(): number { return this.run.floor.isBoss ? 0 : this.run.floor.routeLength; }
  /** Rooms of the route already cleared: the depth of the current room, less one while that room is still to be cleared. */
  roomsClearedOnFloor(): number {
    if (this.run.floor.isBoss || !this.run.active) return 0;
    const n = this.run.floor.nodes[this.run.currentNode];
    return n ? n.depth - (this.isCleared(n.id) ? 0 : 1) : 0;
  }
  quota(): number { return this.roomsRequired(); }
  /** There is no quota to meet any more: reaching the crystal room is the whole floor. */
  quotaMet(): boolean { return true; }
  /** The doors of a room open once it is cleared (the way back never does). */
  canLeaveRoom(): boolean { return this.run.active && !this.pendingFight && this.isCleared(this.run.currentNode); }
  partyHasPriest(): boolean { return this.run.party.includes(this.cfg.rescueClass); }
  adjacent(): number[] { return neighborsOf(this.run.floor, this.run.currentNode); }
  isVisited(node: number): boolean { return node >= 0 && node < this.run.floor.nodes.length && this.run.floor.nodes[node].revealed; }
  isKnown(node: number): boolean { return node >= 0 && node < this.run.floor.nodes.length && this.run.floor.nodes[node].known; }
  pathTo(node: number): number[] { return findPath(this.run.floor, this.run.currentNode, node); }
  getResults(): RunResults { return this.results; }
  inCrystalRoom(): boolean {
    return this.run.active && !!this.run.floor.nodes[this.run.currentNode]?.hasCrystal;
  }
  canTeleport(): boolean { return this.teleportRefusal() === ''; }
  teleportRefusal(): string {
    if (!this.run.active) return 'no run is active';
    if (this.pendingFight) return 'a fight is pending';
    if (!this.crystalFound) return 'the crystal has not been found yet';
    if (!this.inCrystalRoom()) return 'the party is not in the crystal room';
    if (this.run.floor.isBoss) {
      if (!this.bossKilled) return 'the boss is not dead';
    } else if (!this.quotaMet()) return 'the floor is not finished';
    return '';
  }

  // ---- Temple context ----
  setPartyLuck(p: PartyLuck): void { this.luck = { ...p }; }
  setTempleLevels(levels: ReadonlyMap<string, number>): void { this.sidebar.setTempleLevels(levels); }
  consumeGearDrops(): GearDrop[] {
    const d = this.drops;
    this.drops = [];
    return d;
  }
  getDungeonGear(): ReadonlyMap<string, number> { return this.dungeonGear; }
  /** Choice mode (the live game): found gear waits for the player to pick a hero instead of going to a random one. Off keeps the
   *  random hero, which the soaks and the Unreal parity rely on. The rolls are drawn either way, so the random stream never changes. */
  setGearChoice(on: boolean): void { this.gearChoice = on; }
  // ---- the gold goblin's shop (director Nov 29) ----
  /** Every other floor has a Shop room. Off, the generator makes none and the soaks never see one. */
  /** Training (or undefined for a normal run). Call before start(). */
  setTutorial(rooms: readonly TutorialRoom[] | undefined): void { this.tutorialRooms = rooms && rooms.length > 0 ? rooms : undefined; }
  isTutorial(): boolean { return this.tutorialRooms !== undefined; }
  /** Rebuilds the generated Training floor's rooms from the Training table: every room a plain fight with the table's pack, its doors
   *  showing the table's rewards, no Elites, reinforcements, shops, chests or recovery rooms. The route shape stays the generator's. */
  private applyTutorialFloor(): void {
    const rooms = this.tutorialRooms;
    if (!rooms) return;
    const f = this.run.floor;
    const siblings = new Map<number, number[]>();
    for (const n of f.nodes) if (n.parent >= 0) { const l = siblings.get(n.parent) ?? []; l.push(n.id); siblings.set(n.parent, l); }
    for (const n of f.nodes) {
      const room = rooms[Math.min(rooms.length, Math.max(1, n.depth)) - 1];
      if (n.type !== RoomType.Exit) n.type = RoomType.Combat;
      const counts: [number, number, number, number] = [0, 0, 0, 0];
      const roles = [kHomeDungeon.melee, kHomeDungeon.heavy, kHomeDungeon.ranged, kHomeDungeon.support];   // Training is always at home
      for (const e of room.enemies) { const t = roles.indexOf(e); if (t >= 0) ++counts[t]; }
      n.pack = { size: counts.reduce((a, b) => a + b, 0), counts };
      n.hasReinforcements = false;
      n.reinforcements = { size: 0, counts: [0, 0, 0, 0] };
      n.silver = false;
      n.copper = false;
      if (n.isStart) { n.reward = undefined; continue; }
      const sib = siblings.get(n.parent) ?? [n.id];
      // The table lists the doors OUT of a room, so a room's reward comes from its parent's row (the tips describe those doors).
      const from = rooms[Math.min(rooms.length, Math.max(1, f.nodes[n.parent]?.depth ?? 1)) - 1];
      const list = from.doorRewards.length > 0 ? from.doorRewards : ['gold' as const];
      n.reward = list[Math.max(0, sib.indexOf(n.id)) % list.length];
    }
  }

  setShopMode(on: boolean): void {
    this.shopMode = on;
    this.cfg.floor.shopEvery = on ? 1 : 0;
  }
  shopEnabled(): boolean { return this.shopMode; }
  /** Recovery rooms (director Dec 7): about 1 door in 5. Off, the generator rolls none, so flow tests that walk rooms by hand never meet one;
   *  the live game and the bots turn it on and answer each one (finishRecovery). Call before start(). */
  setRecoveryMode(on: boolean): void { this.recoveryMode = on; this.cfg.floor.rewardWeights = [35, 25, 20, on ? 20 : 0]; }
  private recoveryMode = false;
  /** The party stands in a Recovery room it has not used yet: revive one fallen hero or heal the party (director Dec 7). */
  inRecovery(): boolean {
    return this.recoveryMode && this.run.active && !this.pendingFight && this.run.floor.nodes[this.run.currentNode]?.type === RoomType.Rest && !this.isCleared(this.run.currentNode);
  }
  /** The party has taken its recovery (the caller applied it to the sim): the room is spent and its doors open. */
  finishRecovery(): boolean {
    if (!this.inRecovery()) return false;
    this.markCleared(this.run.currentNode);
    ++this.roomsCleared;
    return true;
  }
  /** The party stands in this floor's Shop room (a pending fight cannot be: the room has no pack). */
  inShop(): boolean {
    return this.shopMode && this.run.active && !this.pendingFight && this.run.floor.nodes[this.run.currentNode]?.type === RoomType.Shop;
  }
  shopOpen(): boolean { return this.inShop() && this.shopPanel; }
  openShop(): void { if (this.inShop()) this.shopPanel = true; }
  /** Hides the panel. The room counts as visited from now on, so Auto does not come back for it. */
  closeShop(): void {
    if (!this.shopPanel) return;
    this.shopPanel = false;
    this.markCleared(this.run.currentNode);
  }
  /** What the goblin has on this floor (7 slots): two gear upgrades for gold; for gems an Essence pick, a Rank Up, two run-long perks (rotating with the
   *  floor, the price rising with the stacks owned) and potion charges for the party belt. Prices rise a little each floor. */
  getShopStock(): ShopItem[] {
    const f = this.run.floorNumber;
    const grow = 1 + Math.max(0, this.cfg.shopPriceGrowth) * Math.max(0, f - 1);
    const px = (n: number): number => Math.max(1, Math.round(n * grow));
    const gear = px(this.cfg.shopGearPrice), ess = px(this.cfg.shopGemEssence), rare = px(this.cfg.shopGemRareEssence);
    const perkPrice = (id: string): number => Math.max(1, Math.round(this.cfg.shopGemBuff * (1 + this.cfg.perkPriceStep * (this.buffs.get(id) ?? 0))));
    const perkText = (b: { id: string; text: string }): string => `${b.text} Lasts the run; you have ${this.buffs.get(b.id) ?? 0}.`;
    const b0 = kShopBuffs[(f - 1) % kShopBuffs.length], b1 = kShopBuffs[f % kShopBuffs.length];   // the two perks on offer rotate with the floor
    const base: Omit<ShopItem, 'sold'>[] = [
      { kind: 'weapon', name: 'Weapon upgrade', text: 'The weapon of every hero of one class gets stronger.', price: gear, currency: 'gold' },
      { kind: 'armor', name: 'Armor upgrade', text: 'The armor of every hero of one class gets stronger.', price: gear, currency: 'gold' },
      { kind: 'essence', name: 'Essence', text: 'Choose 1 of 3 ability-changing Essences.', price: ess, currency: 'gems' },
      { kind: 'rankUp', name: 'Rank Up', text: 'Choose 1 of 3 of your Essences to raise a rank.', price: rare, currency: 'gems' },
      { kind: 'buff', name: b0.name, text: perkText(b0), price: perkPrice(b0.id), currency: 'gems', buff: b0.id },
      { kind: 'buff', name: b1.name, text: perkText(b1), price: perkPrice(b1.id), currency: 'gems', buff: b1.id },
      { kind: 'potion', name: 'Healing potions', text: `+${this.cfg.potionsPerBuy} charges. When a hero falls below ${Math.round(this.cfg.potionBelow * 100)}% health a charge heals them ${Math.round(this.cfg.potionHeal * 100)}%. Belt: ${this.potions}/${this.cfg.potionMax}.`, price: this.cfg.shopGemPotion, currency: 'gems' },
    ];
    // Gear nobody in the party can gain (every class at the dungeon cap) is not for sale (director Dec 14).
    const capped = (slot: GearSlot): boolean => this.permGear !== undefined && this.run.party.length > 0 && this.run.party.every((c) => this.upgradeChanceFor(c, slot) <= 0);
    // Rarely the goblin also has a sigil (Phase 8, DRAFT chance and price), rolled once per floor from the run seed; gear runs only.
    if (this.shopHasSigil()) {
      base.push({ kind: 'sigil', name: 'Sigil', text: "A sigil for the company, from this dungeon's set (one you have none of, if any). Socket it in the Guild Hall.", price: this.shopSigilPrice(), currency: 'gold' });
    }
    return base.map((x, i) => ({ ...x, sold: this.shopSold.has(i) || (x.kind === 'weapon' && capped(GearSlot.Weapon)) || (x.kind === 'armor' && capped(GearSlot.Armor)) || (x.kind === 'potion' && this.potions >= this.cfg.potionMax) || (x.kind === 'buff' && (this.buffs.get(x.buff ?? '') ?? 0) >= this.cfg.perkMaxStacks) }));
  }
  /** The potion belt: charges held; the sim spends them in a fight and the run manager writes back what is left. */
  getPotions(): number { return this.potions; }
  setPotions(n: number): void { this.potions = Math.min(this.cfg.potionMax, Math.max(0, Math.floor(n))); }
  /** Testing: skips the start room's fight and walks into this floor's Shop (a neighbour of the start is made into one when the floor has none), with gems and gold to spend. */
  debugEnterShop(): boolean {
    if (!this.run.active || !this.shopMode) return false;
    const nodes = this.run.floor.nodes;
    let shop = nodes.find((n) => n.type === RoomType.Shop);
    if (!shop) {
      const start = nodes[this.run.currentNode];
      shop = start.next.map((i) => nodes[i]).find((n) => n && !n.hasCrystal);
      if (!shop) return false;
      shop.type = RoomType.Shop;
      shop.pack = emptyPack();
      shop.hasReinforcements = false;
      shop.reinforcements = emptyPack();
    }
    this.pendingFight = false;
    this.markCleared(this.run.currentNode);
    this.run.currentNode = shop.id;
    revealNode(this.run.floor, shop.id);
    this.enterCurrent();
    this.gems += 40;
    this.run.gold += 300;
    return true;
  }
  getGems(): number { return this.gems; }
  /** Adds gems (tests and the tuning menu). */
  grantGems(n: number): void { this.gems = Math.max(0, this.gems + Math.floor(n)); }
  /** The shop perks owned, with the stacks of each. */
  getBuffs(): { id: string; name: string; stacks: number }[] {
    return [...this.buffs.entries()].map(([id, stacks]) => ({ id, name: kShopBuffs.find((b) => b.id === id)?.name ?? id, stacks }));
  }
  buffTotals(): BuffTotals {
    const s = (id: string): number => (this.buffs.get(id) ?? 0) * (kShopBuffs.find((b) => b.id === id)?.per ?? 0);
    return { damage: s('might'), guard: Math.min(0.75, s('ward')), heal: s('vigor') };
  }
  /** Whether this floor's shop sells a sigil: permanent gear on, and a per-floor roll from the run seed. */
  private shopHasSigil(): boolean {
    if (!this.permGear || !this.sigilShop()) return false;
    return new Rng(floorSeed(this.run.seed, this.run.floor.number) ^ SHOP_SIGIL_XOR).nextDouble() < kSocket.shopChance;
  }
  /** What a shop sigil costs on `floor` (default this one; ShopSigilPriceGrowth per floor past the first), or 0 when no shop in this run can sell one. */
  shopSigilPrice(floor = this.run.floorNumber): number {
    if (!this.permGear || !this.sigilShop()) return 0;
    const grow = 1 + Math.max(0, kSocket.shopGrowth) * Math.max(0, floor - 1);
    return Math.max(1, Math.round(kSocket.shopPrice * grow));
  }
  /** Whether bought sigils reach the company (set by the run manager: a debug run or the tutorial pays nothing into the save). */
  setSigilShop(fn: () => boolean): void { this.sigilShop = fn; }
  private sigilShop: () => boolean = () => false;
  /** Buys item `index` (gold for gear, gems for Essence and buffs). False, changing nothing, when it is sold, too dear, or the party is not in the shop. */
  buyShopItem(index: number): boolean {
    if (!this.inShop()) return false;
    const it = this.getShopStock()[index];
    if (!it || it.sold) return false;
    if (it.currency === 'gold' ? this.run.gold < it.price : this.gems < it.price) return false;
    if (!this.cardMode && (it.kind === 'essence' || it.kind === 'rankUp')) return false;
    if (it.currency === 'gold') { this.run.gold -= it.price; this.unsavedGold -= it.price; } else this.gems -= it.price;
    this.shopSold.add(index);
    if (it.kind === 'sigil') this.sigilEvents.push({ source: 'shop', roll: 0, pick: this.sigilRng.nextDouble() });   // the run manager grants it
    if (it.kind === 'weapon' || it.kind === 'armor') {
      const slot = it.kind === 'weapon' ? GearSlot.Weapon : GearSlot.Armor;
      // Bought gear is a sure upgrade, up to the cap (director Dec 15; it rolled found gear's chance from Dec 14). Suggest a hero who can gain.
      const suggested = this.run.party.find((c) => this.upgradeChanceFor(c, slot) > 0) ?? this.run.party[0] ?? '';
      if (this.gearChoice) this.pendingGear.push({ slot, suggested, sure: true });
      else if (suggested !== '') this.applyGear(suggested, slot, true);
    } else if (it.kind === 'buff' && it.buff) {
      this.buffs.set(it.buff, Math.min(this.cfg.perkMaxStacks, (this.buffs.get(it.buff) ?? 0) + 1));
    } else if (it.kind === 'potion') {
      this.setPotions(this.potions + this.cfg.potionsPerBuy);
    } else if (it.kind === 'rankUp') {
      this.grantPick(0, 'rank');
    } else if (it.kind === 'essence') {
      this.grantPick(0.1);
    }
    return true;
  }

  /** Director Nov 28: treasure rooms hold a chest to walk to and open, and half of them hold guards that must fall first. */
  setChestMode(on: boolean): void { this.chestMode = on; }
  chestEnabled(): boolean { return this.chestMode; }
  /** The party stands in a Treasure room whose chest is closed and unguarded (any guards are down). */
  chestWaiting(): boolean { return this.chestMode && this.chestNode >= 0 && this.chestNode === this.run.currentNode && !this.pendingFight; }
  /** The party opens the chest it stands at: the room is cleared and its gold and gear arrive. False when there is no chest to open. */
  openChest(): boolean {
    if (!this.chestWaiting()) return false;
    const node = this.chestNode;
    this.chestNode = -1;
    this.markCleared(node);
    this.pay(RunFlow.scaled(this.cfg.goldTreasure, this.luck.goldPerRoom));
    if (this.shopMode) this.gems += this.cfg.gemsChest;
    const nd = this.run.floor.nodes[node];
    if (this.cardMode && nd?.silver) this.grantPick(0.15);   // silver: a new Essence; copper: a rank-up; gold: a weapon or armor upgrade
    else if (this.cardMode && nd?.copper) this.grantPick(0, 'rank');
    else this.dropGear();
    return true;
  }
  /** The guards a Treasure room holds (director Nov 29: every chest is guarded; the pack is decided by the floor seed and room, so a revisit agrees). */
  private chestGuards(node: Node): EnemyPack | undefined {
    const rng = new Rng(floorSeed(this.run.seed, this.run.floor.number) ^ u64(CHEST_SEED_MUL * BigInt(node.id + 1)));
    const tutorial = this.run.floor.number === this.cfg.floor.tutorialFloor;
    return rollPack(rng, this.cfg.floor.enemyWeights, tutorial ? rng.nextInt(1, 2) : rng.nextInt(2, 3));
  }
  /** Permanent gear mode: pass the meta's gear level map (mutated on a successful upgrade) or undefined for the old temporary dungeon levels. */
  setPermanentGear(levels: Map<string, number> | undefined): void { this.permGear = levels; }
  setGearCapBonus(fn: (className: string, slot: GearSlot) => number): void { this.capBonus = fn; }
  /** Whether a hero's own piece still gains from one more class level (sockets are each hero's own; set by the run manager). */
  setHeroCanGain(fn: (hero: string, slot: GearSlot, classLevel: number) => boolean): void { this.heroCanGain = fn; }
  consumeSigilEvents(): SigilEvent[] { const e = this.sigilEvents; this.sigilEvents = []; return e; }
  /** Rooms cleared this run so far. */
  roomsClearedNow(): number { return this.roomsCleared; }
  permanentGear(): boolean { return this.permGear !== undefined; }
  /** Levels gained so far in this slot (permanent mode: the meta's; otherwise the Temple level is the caller's to add). */
  permanentLevel(className: string, slot: GearSlot): number { return Math.max(0, this.permGear?.get(gearKey(className, slot)) ?? 0); }
  /** Chance an upgrade to this slot lands on the floor the party is on (1 outside permanent mode). */
  upgradeChanceFor(className: string, slot: GearSlot): number {
    if (!this.permGear) return 1;
    const level = this.permanentLevel(className, slot);
    if (!this.heroCanGain(className, slot, level)) return 0;   // this hero's own piece is at the cap: a level past it would only help others
    return upgradeChance(level, this.run.floorNumber, kDefaultGearUpgrade, this.dungeonNumber(), this.capBonus(className, slot));
  }
  getPendingGear(): readonly PendingGear[] { return this.pendingGear; }
  /** Gives the pending piece `index` to `className` (a hero in the party). Returns false, changing nothing, for a bad index or hero. */
  /** `spend`: the player gives it to a capped class knowing nothing is gained (the panel offers that only when no class it shows can gain). */
  assignGear(index: number, className: string, spend = false): boolean {
    const p = this.pendingGear[index];
    if (!p) return false;
    if (p.party) {   // the boss reward: every class in the party, each on its own chance (fallen heroes too)
      this.pendingGear.splice(index, 1);
      for (const c of this.partyGearOwners(p.slot)) this.applyGear(c, p.slot);
      return true;
    }
    if (!this.run.party.includes(className)) return false;
    // A class at the cap gains nothing: the piece goes to a class that can use it; with every class capped it is spent.
    if (!spend && this.permGear && this.upgradeChanceFor(className, p.slot) <= 0 && this.run.party.some((c) => this.upgradeChanceFor(c, p.slot) > 0)) return false;
    this.pendingGear.splice(index, 1);
    this.applyGear(className, p.slot, p.sure === true);
    return true;
  }
  consumeGoldDelta(): number {
    const g = this.unsavedGold;
    this.unsavedGold = 0;
    return g;
  }

  // ---- actions ----
  travel(node: number): RoomEntry {
    if (!this.run.active || this.pendingFight || !this.isCleared(this.run.currentNode)) return rejected();   // doors stay shut until the room is cleared
    if (!this.adjacent().includes(node)) return rejected();
    this.run.currentNode = node;
    revealNode(this.run.floor, node);
    pruneFloor(this.run.floor, node);
    return this.enterCurrent();
  }

  moveDirection(dir: Dir): RoomEntry {
    if (!this.run.active || this.pendingFight) return rejected();
    const to = this.run.floor.nodes[this.run.currentNode].door[dir];
    if (to < 0) return rejected();
    return this.travel(to);
  }

  moveToRoom(node: number): MoveResult {
    const r: MoveResult = { accepted: false, path: [], walked: [], arrived: false, last: rejected() };
    if (!this.run.active || this.pendingFight) return r;
    r.path = this.pathTo(node);
    if (r.path.length === 0) return r;
    r.accepted = true;
    for (let i = 0; i < r.path.length; ++i) {
      const next = r.path[i];
      const n = this.run.floor.nodes[next];
      const fightRoom = n.type === RoomType.Combat || n.type === RoomType.Elite || n.type === RoomType.Boss;
      if (i + 1 < r.path.length && fightRoom && !this.isCleared(next)) break;
      r.last = this.travel(next);
      if (r.last.kind === EntryKind.Rejected) break;
      r.walked.push(next);
      if (r.last.kind === EntryKind.Fight || r.last.kind === EntryKind.Shop || this.chestNode === next) break;   // a chest has to be opened before the walk goes on
    }
    r.arrived = r.walked.length > 0 && r.walked[r.walked.length - 1] === r.path[r.path.length - 1];
    return r;
  }

  /** A won room wager's gold; paid before the room's own reward so the same save holds both. */
  payWager(gold: number): void {
    if (this.run.active) this.pay(gold);
  }

  onEnemyKilled(): void {
    if (!this.run.active) return;
    ++this.floorKills;
    ++this.runKills;
    const perKill = RunFlow.scaled(this.cfg.essencePerKill, this.luck.essencePerKill);
    this.run.essence += perKill;
    this.essenceEarned += perKill;
  }

  onFightFinished(result: FightResult, causeText = '', killerName = ''): void {
    if (!this.run.active || !this.pendingFight) return;
    this.pendingFight = false;
    if (result !== FightResult.Won) {
      this.results.causeOfDeath = result === FightResult.TimedOut ? 'Fight timed out (runaway guard)' : causeText;
      this.results.killerName = killerName;
      this.finish(RunOutcome.Wiped);
      return;
    }
    if (this.chestMode && this.pending.room === RoomType.Treasure) {
      this.guardsDown.add(this.pending.nodeId);   // the guards are down; the chest still has to be opened
      this.chestNode = this.pending.nodeId;
    } else {
      this.markCleared(this.pending.nodeId);
    }
    ++this.roomsCleared;
    if (this.pending.room === RoomType.Elite) ++this.elitesCleared;
    if (this.pending.room === RoomType.Boss) ++this.bossesCleared;
    if (this.pending.room === RoomType.Elite || this.pending.room === RoomType.Boss) {   // sigils (Phase 8): the run manager rolls against the company
      this.sigilEvents.push({ source: this.pending.room === RoomType.Boss ? 'boss' : 'elite', roll: this.sigilRng.nextDouble(), pick: this.sigilRng.nextDouble() });
    }
    if (this.pending.room !== RoomType.Treasure) this.cardRoomWon(this.pending.room);
    const perRoom = RunFlow.scaled(this.cfg.essencePerRoom, this.luck.essencePerRoom);
    this.run.essence += perRoom;
    this.essenceEarned += perRoom;
    // Rooms pay their previewed reward (director Dec 7); an Elite room pays double, and its Essence is rarer. Boss rooms and rooms with no
    // reward (old saves, hand-built floors) pay as before.
    const room = this.pending.room;
    const reward = room === RoomType.Boss || room === RoomType.Treasure ? undefined : this.run.floor.nodes[this.pending.nodeId]?.reward;
    const elite = room === RoomType.Elite;
    let gold = 0;
    if (room === RoomType.Boss) { gold = this.cfg.goldBoss; this.bossKilled = true; }
    else if (reward === undefined) gold = elite ? this.cfg.goldElite : this.cfg.goldCombat;
    else if (reward === 'gold') gold = this.cfg.goldCombat * this.cfg.goldRoomMult * (elite ? 2 : 1);
    this.pay(RunFlow.scaled(gold, this.luck.goldPerRoom));
    if (this.shopMode) {
      this.gems += this.pending.room === RoomType.Boss ? this.cfg.gemsBoss : this.pending.room === RoomType.Elite ? this.cfg.gemsElite : this.cfg.gemsCombat;
    }
    if (reward === undefined) {
      if (elite || room === RoomType.Boss) this.dropGear(room === RoomType.Boss);
    } else if (reward === 'essence') {
      if (this.run.floor.nodes[this.pending.nodeId]?.copper) this.grantPick(0, 'rank');
      else this.grantPick(elite ? 0.45 : 0.15);
    } else if (reward === 'gear') {
      this.dropGear();
      if (elite) this.dropGear();
    }
  }

  teleport(): TeleportResult {
    if (!this.canTeleport()) return TeleportResult.Rejected;
    if (this.tutorialRooms) {
      this.results.causeOfDeath = 'Training complete';
      this.finish(RunOutcome.Victory);
      return TeleportResult.Victory;
    }
    if (this.run.floor.isBoss && this.cfg.endRunAfterBossFloor) {
      this.results.causeOfDeath = 'Cleared the boss floor';
      this.finish(RunOutcome.Victory);
      return TeleportResult.Victory;
    }
    this.builtSize = floorSizeOf(this.cfg.floor);
    nextFloor(this.run, this.floorConfig(this.partyHasPriest()));
    this.resetFloorState();
    this.grantPick(0);   // clearing a floor earns a card pick
    this.enterCurrent();
    return TeleportResult.NextFloor;
  }

  abandon(): void {
    if (!this.run.active) return;
    this.pendingFight = false;
    this.results.causeOfDeath = 'Abandoned run';
    this.finish(RunOutcome.Abandoned);
  }

  // ---- private ----
  private floorConfig(hasPriest: boolean, priestStart = this.priestStart): Config {
    // The generator's small first floor is keyed on hasPriest being false; that is all the flag means.
    if (priestStart !== undefined) return { ...this.cfg.floor, hasPriest: !priestStart };
    return { ...this.cfg.floor, hasPriest: hasPriest || this.priestOwned };
  }
  private resetFloorState(): void {
    this.cleared = new Array<number>(this.run.floor.nodes.length).fill(0);
    this.crystalFound = false;
    this.bossKilled = false;
    this.floorKills = 0;
    this.chestNode = -1;
    this.guardsDown.clear();
    this.shopSold.clear();
    this.shopPanel = false;
  }
  private markCleared(node: number): void {
    if (node >= 0 && node < this.cleared.length) this.cleared[node] = 1;
  }
  static scaled(base: number, bonus: number): number {
    return base <= 0 ? base : Math.trunc(lround(base * (1.0 + (bonus < 0 ? 0.0 : bonus))));
  }
  private dropGear(boss = false): void {
    if (this.run.party.length === 0) return;
    let className = this.run.party[this.gearRng.nextInt(0, this.run.party.length - 1)];
    const slot = this.gearRng.nextInt(0, 1) === 0 ? GearSlot.Weapon : GearSlot.Armor;
    if (this.permGear) {   // Auto's pick: the hero with the best chance, then the lowest level
      for (const c of this.run.party) {
        const better = this.upgradeChanceFor(c, slot) - this.upgradeChanceFor(className, slot);
        if (better > 1e-9 || (Math.abs(better) <= 1e-9 && this.permanentLevel(c, slot) < this.permanentLevel(className, slot))) className = c;
      }
    }
    const party = boss && this.permGear !== undefined;
    if (this.permGear && this.run.party.every((c) => this.upgradeChanceFor(c, slot) <= 0)) return;   // every class at the cap: nothing to find
    if (this.gearChoice) this.pendingGear.push({ slot, suggested: className, ...(party ? { party: true } : {}) });
    else if (party) for (const c of this.partyGearOwners(slot)) this.applyGear(c, slot);
    else this.applyGear(className, slot);
  }
  /** One party member per gear owner (two heroes of a class share its gear, director Dec 14), in party order. */
  /** For each class in the party, the hero whose chance is best for this slot (a socketed hero may still gain where its classmate cannot). */
  private partyGearOwners(slot: GearSlot = GearSlot.Weapon): string[] {
    const best = new Map<string, string>();
    for (const c of this.run.party) {
      const o = gearOwner(c), cur = best.get(o);
      if (cur === undefined || this.upgradeChanceFor(c, slot) > this.upgradeChanceFor(cur, slot)) best.set(o, c);
    }
    return this.run.party.filter((c) => best.get(gearOwner(c)) === c);
  }
  private applyGear(className: string, slot: GearSlot, sure = false): void {
    const key = gearKey(className, slot);
    if (this.permGear) {
      const cur = this.permanentLevel(className, slot);
      const chance = this.upgradeChanceFor(className, slot);
      const landed = this.gearRng.nextDouble() < chance || (sure && chance > 0);   // the cap holds even for an old sure piece
      if (landed) this.permGear.set(key, cur + 1);
      this.drops.push({ className, slot, dungeonLevel: landed ? cur + 1 : cur, landed });
      return;
    }
    const level = (this.dungeonGear.get(key) ?? 0) + 1;
    this.dungeonGear.set(key, level);
    this.drops.push({ className, slot, dungeonLevel: level, landed: true });
  }
  private pay(gold: number): void {
    if (gold <= 0) return;
    this.run.gold += gold;
    this.unsavedGold += gold;
  }
  private finish(outcome: RunOutcome): void {
    const r = this.results;
    r.outcome = outcome;
    r.floorReached = this.run.floorNumber;
    r.essenceEarned = this.essenceEarned;
    r.essenceCarryOver = 0;
    r.goldEarned = this.run.gold;
    r.seed = this.run.seed;
    r.kills = this.runKills;
    r.roomsCleared = this.roomsCleared;
    r.elitesCleared = this.elitesCleared;
    r.bossesCleared = this.bossesCleared;
    endRun(this.run);
  }
  private appendPack(out: string[], p: EnemyPack): void {
    for (let t = 0; t < kEnemyTypeCount; ++t) for (let i = 0; i < p.counts[t]; ++i) out.push(enemyTypeName(t as EnemyType, this.site));
  }
  private enterCurrent(): RoomEntry {
    const node = this.run.floor.nodes[this.run.currentNode];
    if (node.hasCrystal) this.crystalFound = true;
    const e: RoomEntry = { kind: EntryKind.Rejected, gold: 0 };
    this.shopPanel = false;
    if (this.shopMode && node.type === RoomType.Shop) {   // the goblin is always at home, whether or not the party has been before
      e.kind = EntryKind.Shop;   // the panel opens when the player taps the Shop button
      return e;
    }
    if (this.isCleared(node.id)) {
      e.kind = EntryKind.Passed;
      return e;
    }
    switch (node.type) {
      case RoomType.Combat:
      case RoomType.Elite:
      case RoomType.Boss:
        if (node.pack.size === 0 && !(node.type === RoomType.Boss && this.cfg.championBoss) && !(node.hasReinforcements && node.reinforcements.size > 0)) {
          this.markCleared(node.id);
          e.kind = EntryKind.Passed;
          return e;
        }
        this.buildFight(node);
        e.kind = EntryKind.Fight;
        return e;
      case RoomType.Treasure:
        if (this.chestMode) {
          const guards = this.guardsDown.has(node.id) ? undefined : this.chestGuards(node);
          if (guards) {
            this.chestNode = -1;
            this.buildFight(node, guards);
            e.kind = EntryKind.Fight;
          } else {
            this.chestNode = node.id;   // nothing to fight: the chest waits for the party
            e.kind = EntryKind.Treasure;
          }
          return e;
        }
        this.markCleared(node.id);
        e.gold = RunFlow.scaled(this.cfg.goldTreasure, this.luck.goldPerRoom);
        this.pay(e.gold);
        this.dropGear();
        e.kind = EntryKind.Treasure;
        return e;
      case RoomType.Rest:   // a Recovery room: it stays open until the party picks what it gets (finishRecovery); with the mode off it is an empty room
        if (this.recoveryMode) { e.kind = EntryKind.Recovery; return e; }
        this.markCleared(node.id);
        e.kind = EntryKind.Passed;
        return e;
      case RoomType.Exit:
        this.markCleared(node.id);
        e.kind = EntryKind.Exit;
        return e;
    }
    return e;
  }
  /** Gameplay Laboratory: replaces whatever the room holds with a chosen fight. */
  setLabFight(spec: FightSpec): void {
    this.pending = spec;
    this.pendingFight = true;
  }

  private buildFight(node: Node, guards?: EnemyPack): void {
    const s = makeFightSpec();
    s.nodeId = node.id;
    s.floor = this.run.floor.number;
    s.room = node.type;
    if (node.type === RoomType.Boss && this.run.floor.isBoss && this.cfg.championBoss) s.enemies.push(this.site.boss);   // the floor 10 boss, alone
    else this.appendPack(s.enemies, guards ?? node.pack);
    const fightRng = new Rng(floorSeed(this.run.seed, this.run.floor.number) ^ u64(FIGHT_SEED_MUL * BigInt(node.id + 1)));
    s.seed = fightRng.nextU64();
    // Placement pass (Dec 13): flankers and the spawn pattern roll on their own streams from the fight seed (no other roll moves).
    const plain = this.tutorialRooms !== undefined || node.type === RoomType.Boss;
    const formation = this.formations && !plain && (node.type === RoomType.Combat || node.type === RoomType.Elite)
      ? liveFormation(node.type === RoomType.Elite ? 'elite' : 'combat', s.floor, new Rng(s.seed ^ 0x5f0a11n).nextDouble(), this.site.flanker !== '') : undefined;
    if (formation) s.enemies = dungeonCast(this.site, formation.enemies);
    else s.enemies = withFlankers(s.enemies, s.floor, s.seed, plain, this.site.melee, this.site.flanker);
    s.spawn = rollSpawnPattern(s.floor, s.seed, plain);
    const stage = kPlacement.trainingPincerStage;   // 0 = no pincer room
    if ((stage === 1 || stage === 2) && this.tutorialRooms === trainingRooms(stage) && node.depth === kPlacement.trainingPincerRoom) s.spawn = SpawnPattern.Pincer;
    if (formation && formation.waveEnemies.length > 0) {   // the formation's own second wave
      s.hasWave = true;
      s.waveEnemies = dungeonCast(this.site, formation.waveEnemies);
      s.waveAtSeconds = formation.waveSeconds;
    } else if (!formation && node.hasReinforcements && node.reinforcements.size > 0) {   // a formation is the only source of its room's waves
      s.hasWave = true;
      this.appendPack(s.waveEnemies, node.reinforcements);
      s.waveAtSeconds = fightRng.nextInt(this.cfg.waveMinSeconds, this.cfg.waveMaxSeconds);
    }
    this.pending = s;
    this.pendingFight = true;
  }
}
