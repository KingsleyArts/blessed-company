// The live soak (director Dec 14): whole runs through the same RunManager, options and placement pause the game runs with
// (liveRunManagerOptions), so spawn patterns, Cutthroats, wind-ups, Essences, shop, buffs, potions, gear choice and the company roster
// are all in. A simple player bot makes the choices the game leaves to the player. Pure rules code: no Phaser imports.
//   * between runs: every recruitment permit is spent (first candidate), the party is autoParty(); `temple` also spends Faith in the
//     Sanctum (cheapest item first)
//   * placement: the frontline (Fighter, then Rogue) takes the zone hexes nearest the enemies; the others take the free hexes next to the
//     front hero that are farthest from the enemies (behind the Shield Wall), else the farthest free hexes
//   * Essence and rank-up offers: the first card; Recovery: revive the first fallen hero, else heal; found gear: the hero with the lowest
//     level in that slot; a Shop room: open it once, buy a sigil if the goblin has one, then what the gems and gold
//     afford, cheapest first, keeping a shop sigil's price in gold for later floors (`saveForSigils`), close it
//   * buffs: any ready slot is used during a fight (`noBuy` turns buffs, shop and Sanctum spending off)
import { characterClass } from './characters';
import { normalizeLab, type LabConfig } from './labConfig';
import { kLiveRules } from './liveRules';
import { kHomeDungeon } from './dungeon';
import { heroLevel, xpForLevel } from './heroLevel';
import { kCharacterIds } from './characters';
import { pathsOf } from './promotion';
import type { CombatData } from './combatData';
import { FightState } from './combatSim';
import { GearSlot } from './temple';
import { copiesOf, kSigils, rowOf, setSocketAllowed, socketOf } from './sigils';
import { hexCenter, hexDistance, hexKey, hexNeighbours, type Hex } from './hexGrid';
import { MemoryMetaStore, RunManager, liveRunManagerOptions, type RunResultsView } from './runManager';

export interface LiveSoakParams {
  /** First run seed; run i uses seed + i - 1. */
  seed: number;
  maxRuns: number;
  /** The game's enemy multiplier (params.ts default 1.1). */
  enemyMult: number;
  castTimes: boolean;
  /** No buffs, no shop, no Sanctum: Essence picks and recruitment only. */
  noBuy: boolean;
  /** Spend Faith in the Sanctum between runs. */
  temple: boolean;
  /** Leave sockets closed and sigils out (a baseline to compare against, Phase 8). */
  noSigils: boolean;
  /** Keep back a shop sigil's price in gold, so a sigil can be bought when a goblin has one (off: spend it all, cheapest first). */
  saveForSigils: boolean;
  /** Promotion (with `temple`): 0 = the bot never promotes; 1 or 2 = it promotes each hero as soon as it can, before any other Sanctum
   *  spending, to that hero's first or second advanced class (the first when there is no second). */
  promotePath: 0 | 1 | 2;
  /** Offer provisional advanced classes (the Trapper) to the bot, as the testing switch does in the game. */
  provisional: boolean;
  /** Trial only (economy decision E1; the game charges nothing): Faith the bot pays to open a socket, and to move a sigil from a benched
   *  hero's socket to the party's. With either set it fills sockets before it visits the Sanctum, and moves sigils (it never does otherwise). */
  socketFee: number;
  sigilMoveFee: number;
  /** Safety cap per run, in 1/30 s ticks of game time. */
  maxTicksPerRun: number;
  /** The dungeons in the order the player works through them (balance pass): each run goes to the first one not yet won, else the last. Empty: Goblin Cave only. */
  campaign: readonly string[];
  /** A fixed party (hero ids; empty = the bot's own pick) and level (0 = the levels the company has earned): every run starts with all
   *  heroes owned at that level, and from level 11 on in their first advanced class. For the composition trials of the balance pass. */
  party: readonly string[];
  level: number;
  /** With `level`: the gear level of every class's weapon and armor at the start of each run (gear is earned in the dungeons and kept). */
  gear: number;
  /** The bot's placement puts a Rogue in the front line beside the Fighter (it is melee); true puts it with the back line, as a person who has seen it soak the hits would. */
  rogueBack: boolean;
  /** The laboratory's formations in combat and elite rooms (default); off keeps the random packs, to compare. */
  formations: boolean;
  /** 'director': the director's own formation (Dec 21) instead of the bot's front-to-back order; see placeDirector. */
  placement: 'bot' | 'director';
  /** The Shop room with its gold and gems: off in the game for now (director Dec 21), on for the tests of the shop. */
  shop: boolean;
  /** A laboratory setup (a saved lab configuration) to carry into every fight in place of the game's own switches (data/LiveRulesData.csv). */
  rules?: LabConfig;
}

export const makeLiveSoakParams = (over: Partial<LiveSoakParams> = {}): LiveSoakParams => ({
  seed: 1, maxRuns: 40, enemyMult: 1.1, castTimes: true, noBuy: false, temple: false, noSigils: false, saveForSigils: true, promotePath: 1, provisional: false, socketFee: 0, sigilMoveFee: 0, maxTicksPerRun: 30 * 60 * 60, campaign: [], party: [], level: 0, gear: 0, rogueBack: false, formations: true, placement: 'bot', shop: false, ...over,
});

export interface LiveSoakRecord {
  run: number;
  seed: number;
  results: RunResultsView;
  /** True when the run hit maxTicksPerRun and was abandoned. */
  stuck: boolean;
  party: string[];
  essencesTaken: number;
  buffsUsed: number;
  shopBuys: number;
  /** Sigils bought from the goblin (counted in sigilsFound too). */
  shopSigils: number;
  /** Shop and Recovery rooms entered. The door bot (RunBot) does not seek them out the way a player would, so these run low. */
  shopsVisited: number;
  recoveries: number;
  faithAfterRun: number;
  owned: number;
  /** Sigils found this run and, after it, sigils owned and sockets open (Phase 8). */
  sigilsFound: number;
  sigilsOwned: number;
  socketsOpen: number;
  /** The economy review (Dec 15): where this run's money came from and went. */
  econ: LiveSoakEcon;
  /** The dungeon this run was in, and the party's levels and promotions after it (balance pass). */
  dungeon: string;
  levels: number[];
  promoted: number;
}

/** One run's money: run gold (banked as Faith as it is earned, times the Vow multiplier) and gems by floor, shop spending by item kind, Faith spent between runs. */
export interface LiveSoakEcon {
  /** Gold and gems earned on floor i + 1 (shop spending left out). */
  goldByFloor: number[];
  gemsByFloor: number[];
  /** Shop spending by item kind ('weapon', 'essence', 'buff', ...): gold and gems. */
  shopGold: Record<string, number>;
  shopGems: Record<string, number>;
  /** Gems held when the run ended (lost: gems do not carry over). */
  gemsLeft: number;
  /** Faith held before the between-run visit, and spent there by Temple tab ('Sanctum', 'Stat', 'Essence', ...). */
  faithBefore: number;
  templeSpend: Record<string, number>;
  /** Recruitment permits earned by this run's Renown. */
  permitsEarned: number;
  /** Average class gear level (weapon and armor of the five basic classes) after the run. */
  gearAvg: number;
}

const kDt = 1 / 30;
/** Lower goes nearer the enemies. */
const frontRank = (id: string, rogueBack = false): number => ({ BasicFighter: 0, BasicRogue: rogueBack ? 3.5 : 1, BasicArcher: 2, BasicCaster: 3, BasicHealer: 4 } as Record<string, number>)[characterClass(id)] ?? 2;

export class LiveSoakSession {
  readonly rm: RunManager;
  constructor(data: CombatData, readonly params: LiveSoakParams) {
    this.rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(params.enemyMult, params.castTimes), shop: params.shop });
    this.rm.setProvisionalClasses(params.provisional);
    this.rm.setFormations(params.formations);
    this.rm.setLiveRules(normalizeLab(params.rules ?? kLiveRules));   // the game's own switches unless a laboratory setup is given
    this.rm.setPlacementMode(true);
    this.rm.skipTraining();
  }

  runAll(onRun?: (r: LiveSoakRecord) => void): LiveSoakRecord[] {
    const out: LiveSoakRecord[] = [];
    for (let i = 1; i <= this.params.maxRuns; ++i) {
      const r = this.runOne(i, this.params.seed + i - 1);
      out.push(r);
      onRun?.(r);
    }
    return out;
  }

  /** Every character owned and at `level` (an advanced class from level 11), with the fourth slot open. */
  private fixLevels(level: number): void {
    const m = this.rm.getMeta();
    m.tutorialDone = m.training2Done = true;
    m.slot4 = true;
    for (const c of ['BasicFighter', 'BasicHealer', 'BasicCaster', 'BasicArcher', 'BasicRogue']) for (const k of ['Weapon', 'Armor']) m.gearLevels.set(`${c}.${k}`, this.params.gear);
    for (const id of kCharacterIds) {
      if (!m.recruits.includes(id)) m.recruits.push(id);
      m.heroXp.set(id, xpForLevel(level));
      const path = level > 10 ? pathsOf(id).find((a) => !a.provisional) : undefined;
      if (path) m.heroPath.set(id, path.id); else m.heroPath.delete(id);
    }
  }

  private won = new Set<string>();
  private pickDungeon(): string {
    const list = this.params.campaign;
    return list.length === 0 ? kHomeDungeon.id : list.find((d) => !this.won.has(d)) ?? list[list.length - 1];
  }

  /** Shop spending so far this run (the income tally adds it back). */
  private spentGold = 0;
  private spentGems = 0;
  private econ: LiveSoakEcon = LiveSoakSession.emptyEcon(0);
  private static emptyEcon(faith: number): LiveSoakEcon {
    return { goldByFloor: [], gemsByFloor: [], shopGold: {}, shopGems: {}, gemsLeft: 0, faithBefore: faith, templeSpend: {}, permitsEarned: 0, gearAvg: 0 };
  }
  private static add(rec: Record<string, number>, key: string, n: number): void { if (n !== 0) rec[key] = (rec[key] ?? 0) + n; }
  private static addAt(list: number[], i: number, n: number): void { while (list.length <= i) list.push(0); list[i] += n; }

  private runOne(run: number, seed: number): LiveSoakRecord {
    const rm = this.rm;
    const econ = this.econ = LiveSoakSession.emptyEcon(rm.getMeta().gold);
    const permits0 = rm.getMeta().permitsEarned;
    this.recruit();
    const fees = this.params.socketFee > 0 || this.params.sigilMoveFee > 0;
    if (fees && !this.params.noSigils) this.equipSigils(true);
    if (this.params.temple && !this.params.noBuy) { this.promoteHeroes(); this.visitSanctum(); }
    if (!fees && !this.params.noSigils) this.equipSigils(false);
    if (this.params.level > 0) this.fixLevels(this.params.level);
    rm.setParty(this.params.party.length > 0 ? this.params.party : rm.autoParty());
    const party = this.params.party.length > 0 ? [...this.params.party] : [...rm.autoParty()];
    if (this.params.campaign.length > 0) rm.chooseDungeon(this.pickDungeon());   // no campaign: keep the dungeon the caller chose (Goblin Cave by default)
    rm.startNewRun(seed);
    const dungeon = rm.getFlow().site.id;
    if (rm.isPlacing()) { this.place(); rm.confirmPlacement(); }   // the first fight: setAuto would take the default formation
    rm.setAuto(true);
    let essencesTaken = 0, buffsUsed = 0, shopBuys = 0, shopSigils = 0, shopsVisited = 0, recoveries = 0, ticks = 0;
    const shopsSeen = new WeakMap<object, Set<number>>();
    while (rm.getFlow().active() && ticks++ < this.params.maxTicksPerRun) {
      const flow = rm.getFlow(), fi = flow.getRun().floorNumber - 1;
      const gold0 = flow.getRun().gold + this.spentGold, gems0 = flow.getGems() + this.spentGems;
      if (rm.isPlacing()) { this.place(); rm.confirmPlacement(); }
      while (rm.getCardOffer().ids.length > 0 && rm.pickCard(0)) ++essencesTaken;
      if (rm.inRecovery()) { const f = rm.recoveryFallen(); if (rm.chooseRecovery(f.length > 0 ? f[0].id : undefined)) ++recoveries; }
      while (rm.getPendingGear().length > 0 && rm.assignPendingGear(this.gearTarget(rm.getPendingGear()[0].slot))) { /* next piece */ }
      if (rm.inShop()) {
        const floor = rm.getFlow().getRun().floor, node = rm.getFlow().currentNode();
        const seen = shopsSeen.get(floor) ?? new Set<number>();
        if (!seen.has(node)) {
          seen.add(node);
          shopsSeen.set(floor, seen);
          ++shopsVisited;
          rm.openShop();
          if (!this.params.noBuy) { const b = this.shop(); shopBuys += b.bought; shopSigils += b.sigils; }
          rm.closeShop();   // leaving the goblin marks the room cleared, as in the game
        }
      }
      if (!this.params.noBuy && rm.getSim()?.getState() === FightState.Running) {
        rm.buffSlots().forEach((b, i) => { if (b.ready && rm.useBuff(i)) ++buffsUsed; });
      }
      rm.tick(kDt);
      LiveSoakSession.addAt(econ.goldByFloor, fi, Math.max(0, flow.getRun().gold + this.spentGold - gold0));
      LiveSoakSession.addAt(econ.gemsByFloor, fi, Math.max(0, flow.getGems() + this.spentGems - gems0));
    }
    econ.gemsLeft = rm.getFlow().getGems();
    const stuck = rm.getFlow().active();
    if (stuck) rm.abandonRun();
    econ.permitsEarned = rm.getMeta().permitsEarned - permits0;
    const levels = ['BasicFighter', 'BasicRogue', 'BasicArcher', 'BasicCaster', 'BasicHealer'].flatMap((c) => ['Weapon', 'Armor'].map((k) => rm.getMeta().gearLevels.get(`${c}.${k}`) ?? 0));
    econ.gearAvg = levels.reduce((a, b) => a + b, 0) / levels.length;
    const results = rm.getRunResults();
    if (results.victory) this.won.add(dungeon);
    return {
      run, seed, results, stuck, party, dungeon, levels: party.map((id) => heroLevel(rm.getMeta(), id)), promoted: party.filter((id) => rm.getMeta().heroPath.has(id)).length, essencesTaken, buffsUsed, shopBuys, shopSigils, shopsVisited, recoveries, faithAfterRun: rm.getMeta().gold,
      owned: rm.getRecruitView().owned, sigilsFound: rm.sigilsFound.length, sigilsOwned: rm.getMeta().sigils.size, socketsOpen: rm.getMeta().sockets.size, econ,
    };
  }

  /** Between runs: the party's heroes open every socket their gear allows, then empty sockets in the party take the highest-rank
   *  free sigil of the right kind (sockets are each hero's own, director Dec 14). */
  private equipSigils(fees: boolean): void {
    const rm = this.rm;
    const pay = (kind: string, fee: number): boolean => {   // the trial fees
      const m = rm.getMeta();
      if (m.gold < fee) return false;
      m.gold -= fee;
      LiveSoakSession.add(this.econ.templeSpend, kind, fee);
      return true;
    };
    const party = new Set(rm.autoParty());
    for (const it of rm.getTempleSnapshot().items) {
      if (!it.id.startsWith('OpenSocket:') || !it.canBuy || !party.has(it.id.split(':')[1])) continue;
      if (fees && !pay('OpenSocket', this.params.socketFee)) break;
      rm.templeBuy(it.id);
    }
    const m = rm.getMeta();
    for (const [key, id] of [...m.sockets].filter(([k]) => party.has(k.split('.')[0])).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (id !== '') continue;
      const slot = key.split('.').slice(-2, -1)[0] === 'Armor' ? GearSlot.Armor : GearSlot.Weapon;
      const free = [...m.sigils.keys()].filter((c) => rowOf(c)?.slot === slot && socketOf(m, c) === undefined)
        .sort((a, b) => (m.sigils.get(b) ?? 0) - (m.sigils.get(a) ?? 0) || (a < b ? -1 : 1));
      if (free.length > 0) { rm.setSigilSocket(key, free[0]); continue; }
      if (!fees) continue;
      const benched = [...m.sockets].filter(([k, v]) => v !== '' && !party.has(k.split('.')[0]) && rowOf(v)?.slot === slot && setSocketAllowed(m, key, v))
        .sort(([, a], [, b]) => (m.sigils.get(b) ?? 0) - (m.sigils.get(a) ?? 0) || (a < b ? -1 : 1))[0];
      if (benched && pay('MoveSigil', this.params.sigilMoveFee)) rm.setSigilSocket(key, benched[1]);
    }
    // Spare copies left over once every party socket is filled are merged into the best socketed copy of their type.
    for (const x of kSigils) {
      const best = copiesOf(m, x.id).filter((c) => socketOf(m, c) !== undefined).sort((a, b) => (m.sigils.get(b) ?? 0) - (m.sigils.get(a) ?? 0))[0];
      if (best !== undefined) while (rm.mergeSigil(best)) { /* next spare */ }
    }
  }

  private recruit(): void {
    const rm = this.rm;
    for (let guard = 0; guard < 20 && rm.getRecruitView().canDraw; ++guard) {
      if (!rm.templeBuy('RecruitDraw')) break;
      const offer = rm.getRecruitView().offer;
      if (offer.length === 0 || !rm.templeBuy(`RecruitPick:${offer[0].id}`)) break;
    }
  }

  /** Promotes every owned hero that can be promoted now, party heroes first. */
  private promoteHeroes(): void {
    const rm = this.rm, want = this.params.promotePath;
    if (want === 0) return;
    const party = rm.autoParty();
    const ready = rm.getHeroes().filter((h) => h.promotion.canPromote).sort((a, b) => Number(party.includes(b.className)) - Number(party.includes(a.className)));
    for (const h of ready) {
      const path = h.promotion.paths[Math.min(want, h.promotion.paths.length) - 1];
      const before = rm.getMeta().gold;
      if (path && rm.templeBuy(`Promote:${h.className}:${path.id}`)) LiveSoakSession.add(this.econ.templeSpend, 'Promote', before - rm.getMeta().gold);
    }
  }

  private visitSanctum(): void {
    const rm = this.rm, refused = new Set<string>();
    for (let guard = 0; guard < 200; ++guard) {
      const items = rm.getTempleSnapshot().items
        .filter((i) => i.canBuy && !i.maxed && !refused.has(i.id) && /^(Gear|Stat|Sanctum|Essence):/.test(i.id))
        .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
      if (items.length === 0) return;
      const before = rm.getMeta().gold;
      if (!rm.templeBuy(items[0].id)) refused.add(items[0].id);
      else LiveSoakSession.add(this.econ.templeSpend, items[0].id.split(':')[0], before - rm.getMeta().gold);
    }
  }

  /** Front heroes nearest the enemies, the rest tucked in beside and behind the front hero. */
  private place(): void {
    const rm = this.rm;
    const zone = rm.placementZone(), enemies = rm.placementEnemies();
    if (zone.length === 0 || enemies.length === 0) return;
    if (this.params.placement === 'director') { this.placeDirector(zone, enemies); return; }
    const near = (h: Hex): number => Math.min(...enemies.map((e) => hexDistance(h, e)));
    const centre = (h: Hex): number => { const c = hexCenter(h); return c.x * 1e-6 + c.y * 1e-9; };   // deterministic tie-break
    const heroes = rm.placementHeroes().map((h) => h.name).sort((a, b) => frontRank(a, this.params.rogueBack) - frontRank(b, this.params.rogueBack) || a.localeCompare(b));
    const taken = new Set<string>();
    const take = (name: string, h: Hex): void => { rm.placeHero(name, h); taken.add(hexKey(h)); };
    const free = (): Hex[] => zone.filter((h) => !taken.has(hexKey(h)));
    let front: Hex | undefined;
    for (const name of heroes) {
      const options = free();
      if (options.length === 0) return;
      let pick: Hex;
      if (frontRank(name, this.params.rogueBack) <= 1 || !front) {
        pick = [...options].sort((a, b) => near(a) - near(b) || centre(a) - centre(b))[0];
        front ??= pick;
      } else {
        const beside = new Set(hexNeighbours(front).map(hexKey));
        const pool = options.filter((h) => beside.has(hexKey(h)));
        pick = [...(pool.length > 0 ? pool : options)].sort((a, b) => near(b) - near(a) || centre(a) - centre(b))[0];
      }
      take(name, pick);
    }
  }

  /** The director's formation (Dec 21): the Fighter takes the front hex so enemies meet it first; a second Fighter stands beside it. The Caster and
   *  the Archer stand as far from the enemies as they can, apart from each other, so the rest can damage enemies before an Executioner arrives.
   *  The Rogue waits a hex or two behind the Fighter, off the line to the enemies, close enough to engage quickly. A Healer stands half way back.
   *  Behaviors (Bodyguard, Finish the wounded, enemy targeting) are lab-only and not part of this. */
  private placeDirector(zone: readonly Hex[], enemies: readonly Hex[]): void {
    const rm = this.rm;
    const near = (h: Hex): number => Math.min(...enemies.map((e) => hexDistance(h, e)));
    const centre = (h: Hex): number => { const c = hexCenter(h); return c.x * 1e-6 + c.y * 1e-9; };
    const heroes = rm.placementHeroes().map((h) => h.name);
    const taken = new Set<string>(), placed = new Map<string, Hex>();
    const free = (): Hex[] => zone.filter((h) => !taken.has(hexKey(h)));
    const put = (name: string, h: Hex): void => { rm.placeHero(name, h); taken.add(hexKey(h)); placed.set(name, h); };
    const best = (options: Hex[], score: (h: Hex) => number): Hex => [...options].sort((a, b) => score(a) - score(b) || centre(a) - centre(b))[0];
    const of = (...classes: string[]): string[] => heroes.filter((n) => classes.includes(characterClass(n))).sort();
    const fighters = of('BasicFighter');
    let front: Hex | undefined;
    for (const f of fighters) {
      const o = free();
      if (o.length === 0) return;
      const h = front ? best(o.filter((x) => hexDistance(x, front!) === 1).length ? o.filter((x) => hexDistance(x, front!) === 1) : o, (x) => near(x)) : best(o, (x) => near(x));
      front ??= h;
      put(f, h);
    }
    const anchor = front ?? best(free(), (x) => near(x));
    const far = Math.max(...zone.map(near));
    for (const r of [...of('BasicCaster'), ...of('BasicArcher')]) {   // as far as possible, and away from the other ranged hero
      const o = free();
      if (o.length === 0) return;
      const others = [...placed].filter(([n]) => ['BasicCaster', 'BasicArcher'].includes(characterClass(n))).map(([, h]) => h);
      put(r, best(o, (x) => -near(x) * 10 - (others.length ? Math.min(...others.map((h) => hexDistance(x, h))) : 0)));
    }
    for (const rg of of('BasicRogue')) {   // two hexes behind the Fighter, off the line to the enemies
      const o = free();
      if (o.length === 0) return;
      const line = (h: Hex): number => Math.abs(hexDistance(h, anchor) - 2);
      put(rg, best(o, (x) => line(x) * 10 - (near(x) - near(anchor)) * 0.5 + (near(x) < near(anchor) ? 100 : 0)));
    }
    for (const hl of of('BasicHealer')) {   // half way back
      const o = free();
      if (o.length === 0) return;
      const aim = (near(anchor) + far) / 2;
      put(hl, best(o, (x) => Math.abs(near(x) - aim)));
    }
    for (const rest of heroes.filter((n) => !placed.has(n))) {
      const o = free();
      if (o.length === 0) return;
      put(rest, best(o, (x) => -near(x)));
    }
  }

  private gearTarget(slot: GearSlot): string {
    const rm = this.rm, party = [...rm.getFlow().getRun().party];
    return party.sort((a, b) => rm.gearSlotLevel(a, slot) - rm.gearSlotLevel(b, slot) || a.localeCompare(b))[0];
  }

  /** Buys a sigil first when the goblin has one, then what the money affords, cheapest first, until nothing more can be bought.
   *  With saveForSigils, gold buys leave next floor's shop sigil price in the purse for a later goblin, except on the boss floor
   *  (the run ends after it while endRunAfterBossFloor holds). */
  private shop(): { bought: number; sigils: number } {
    const rm = this.rm, flow = rm.getFlow(), run = flow.getRun();
    let bought = 0, sigils = 0;
    const take = (i: number): boolean => {
      const it = rm.getShopStock()[i];
      if (!rm.buyShopItem(i)) return false;
      ++bought;
      if (it.currency === 'gold') { this.spentGold += it.price; LiveSoakSession.add(this.econ.shopGold, it.kind, it.price); }
      else { this.spentGems += it.price; LiveSoakSession.add(this.econ.shopGems, it.kind, it.price); }
      while (rm.getCardOffer().ids.length > 0 && rm.pickCard(0)) { /* the bought Essence */ }
      while (rm.getPendingGear().length > 0 && rm.assignPendingGear(this.gearTarget(rm.getPendingGear()[0].slot))) { /* bought gear */ }
      return true;
    };
    const sigil = rm.getShopStock().findIndex((it) => it.kind === 'sigil' && !it.sold);
    if (sigil >= 0 && take(sigil)) ++sigils;
    const reserve = this.params.saveForSigils && !run.floor.isBoss ? flow.shopSigilPrice(run.floorNumber + 1) : 0;
    for (let guard = 0; guard < 40; ++guard) {
      const stock = rm.getShopStock().map((it, i) => ({ it, i })).filter(({ it }) => !it.sold && it.kind !== 'sigil')
        .filter(({ it }) => it.currency !== 'gold' || run.gold - it.price >= reserve)
        .sort((a, b) => a.it.price - b.it.price || a.i - b.i);
      if (!stock.some(({ i }) => take(i))) break;
    }
    return { bought, sigils };
  }
}
