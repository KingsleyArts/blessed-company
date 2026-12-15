// The live soak (director Dec 14): whole runs through the same RunManager, options and placement pause the game runs with
// (liveRunManagerOptions), so spawn patterns, Cutthroats, wind-ups, Essences, shop, buffs, potions, gear choice and the company roster
// are all in. A simple player bot makes the choices the game leaves to the player. Pure rules code: no Phaser imports.
//   * between runs: every recruitment permit is spent (first candidate), the party is autoParty(); `temple` also spends Faith in the
//     Sanctum (cheapest item first)
//   * placement: the frontline (Fighter, then Rogue) takes the zone hexes nearest the enemies; the others take the free hexes next to the
//     front hero that are farthest from the enemies (behind the Shield Wall), else the farthest free hexes
//   * Essence and rank-up offers: the first card; Recovery: revive the first fallen hero, else heal; found gear: the hero with the lowest
//     level in that slot; a Shop room: open it once, buy what the gems (and Faith) afford, cheapest first, close it
//   * buffs: any ready slot is used during a fight (`noBuy` turns buffs, shop and Sanctum spending off)
import { characterClass } from './characters';
import type { CombatData } from './combatData';
import { FightState } from './combatSim';
import { GearSlot } from './temple';
import { copiesOf, kSigils, rowOf, socketOf } from './sigils';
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
  /** Safety cap per run, in 1/30 s ticks of game time. */
  maxTicksPerRun: number;
}

export const makeLiveSoakParams = (over: Partial<LiveSoakParams> = {}): LiveSoakParams => ({
  seed: 1, maxRuns: 40, enemyMult: 1.1, castTimes: true, noBuy: false, temple: false, noSigils: false, maxTicksPerRun: 30 * 60 * 60, ...over,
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
  /** Shop and Recovery rooms entered. The door bot (RunBot) does not seek them out the way a player would, so these run low. */
  shopsVisited: number;
  recoveries: number;
  faithAfterRun: number;
  owned: number;
  /** Sigils found this run and, after it, sigils owned and sockets open (Phase 8). */
  sigilsFound: number;
  sigilsOwned: number;
  socketsOpen: number;
}

const kDt = 1 / 30;
/** Lower goes nearer the enemies. */
const frontRank = (id: string): number => ({ BasicFighter: 0, BasicRogue: 1, BasicArcher: 2, BasicCaster: 3, BasicHealer: 4 } as Record<string, number>)[characterClass(id)] ?? 2;

export class LiveSoakSession {
  readonly rm: RunManager;
  constructor(data: CombatData, readonly params: LiveSoakParams) {
    this.rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(params.enemyMult, params.castTimes));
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

  private runOne(run: number, seed: number): LiveSoakRecord {
    const rm = this.rm;
    this.recruit();
    if (this.params.temple && !this.params.noBuy) this.visitSanctum();
    if (!this.params.noSigils) this.equipSigils();
    rm.setParty(rm.autoParty());
    const party = [...rm.autoParty()];
    rm.startNewRun(seed);
    if (rm.isPlacing()) { this.place(); rm.confirmPlacement(); }   // the first fight: setAuto would take the default formation
    rm.setAuto(true);
    let essencesTaken = 0, buffsUsed = 0, shopBuys = 0, shopsVisited = 0, recoveries = 0, ticks = 0;
    const shopsSeen = new WeakMap<object, Set<number>>();
    while (rm.getFlow().active() && ticks++ < this.params.maxTicksPerRun) {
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
          if (!this.params.noBuy) shopBuys += this.shop();
          rm.closeShop();   // leaving the goblin marks the room cleared, as in the game
        }
      }
      if (!this.params.noBuy && rm.getSim()?.getState() === FightState.Running) {
        rm.buffSlots().forEach((b, i) => { if (b.ready && rm.useBuff(i)) ++buffsUsed; });
      }
      rm.tick(kDt);
    }
    const stuck = rm.getFlow().active();
    if (stuck) rm.abandonRun();
    return {
      run, seed, results: rm.getRunResults(), stuck, party, essencesTaken, buffsUsed, shopBuys, shopsVisited, recoveries, faithAfterRun: rm.getMeta().gold,
      owned: rm.getRecruitView().owned, sigilsFound: rm.sigilsFound.length, sigilsOwned: rm.getMeta().sigils.size, socketsOpen: rm.getMeta().sockets.size,
    };
  }

  /** Between runs: the party's heroes open every socket their gear allows, then empty sockets in the party take the highest-rank
   *  free sigil of the right kind (sockets are each hero's own, director Dec 14). */
  private equipSigils(): void {
    const rm = this.rm;
    const party = new Set(rm.autoParty());
    for (const it of rm.getTempleSnapshot().items) if (it.id.startsWith('OpenSocket:') && it.canBuy && party.has(it.id.split(':')[1])) rm.templeBuy(it.id);
    const m = rm.getMeta();
    for (const [key, id] of [...m.sockets].filter(([k]) => party.has(k.split('.')[0])).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (id !== '') continue;
      const slot = key.split('.').slice(-2, -1)[0] === 'Armor' ? GearSlot.Armor : GearSlot.Weapon;
      const free = [...m.sigils.keys()].filter((c) => rowOf(c)?.slot === slot && socketOf(m, c) === undefined)
        .sort((a, b) => (m.sigils.get(b) ?? 0) - (m.sigils.get(a) ?? 0) || (a < b ? -1 : 1));
      if (free.length > 0) rm.setSigilSocket(key, free[0]);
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

  private visitSanctum(): void {
    const rm = this.rm, refused = new Set<string>();
    for (let guard = 0; guard < 200; ++guard) {
      const items = rm.getTempleSnapshot().items
        .filter((i) => i.canBuy && !i.maxed && !refused.has(i.id) && /^(Gear|Stat|Sanctum|Essence):/.test(i.id))
        .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
      if (items.length === 0) return;
      if (!rm.templeBuy(items[0].id)) refused.add(items[0].id);
    }
  }

  /** Front heroes nearest the enemies, the rest tucked in beside and behind the front hero. */
  private place(): void {
    const rm = this.rm;
    const zone = rm.placementZone(), enemies = rm.placementEnemies();
    if (zone.length === 0 || enemies.length === 0) return;
    const near = (h: Hex): number => Math.min(...enemies.map((e) => hexDistance(h, e)));
    const centre = (h: Hex): number => { const c = hexCenter(h); return c.x * 1e-6 + c.y * 1e-9; };   // deterministic tie-break
    const heroes = rm.placementHeroes().map((h) => h.name).sort((a, b) => frontRank(a) - frontRank(b) || a.localeCompare(b));
    const taken = new Set<string>();
    const take = (name: string, h: Hex): void => { rm.placeHero(name, h); taken.add(hexKey(h)); };
    const free = (): Hex[] => zone.filter((h) => !taken.has(hexKey(h)));
    let front: Hex | undefined;
    for (const name of heroes) {
      const options = free();
      if (options.length === 0) return;
      let pick: Hex;
      if (frontRank(name) <= 1 || !front) {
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

  private gearTarget(slot: GearSlot): string {
    const rm = this.rm, party = [...rm.getFlow().getRun().party];
    return party.sort((a, b) => rm.gearSlotLevel(a, slot) - rm.gearSlotLevel(b, slot) || a.localeCompare(b))[0];
  }

  /** Buys what the money affords, cheapest first, until nothing more can be bought. Returns the number bought. */
  private shop(): number {
    const rm = this.rm;
    let bought = 0;
    for (let guard = 0; guard < 40; ++guard) {
      const stock = rm.getShopStock().map((it, i) => ({ it, i })).filter(({ it }) => !it.sold).sort((a, b) => a.it.price - b.it.price || a.i - b.i);
      let any = false;
      for (const { i } of stock) {
        if (rm.buyShopItem(i)) {
          ++bought;
          any = true;
          while (rm.getCardOffer().ids.length > 0 && rm.pickCard(0)) { /* the bought Essence */ }
          while (rm.getPendingGear().length > 0 && rm.assignPendingGear(this.gearTarget(rm.getPendingGear()[0].slot))) { /* bought gear */ }
          break;
        }
      }
      if (!any) break;
    }
    return bought;
  }
}
