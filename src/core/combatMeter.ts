// Combat meter (director, Dec 9): per-hero totals for the current fight — damage dealt, damage taken, healing done and kills —
// read by the run screen's meter panel. Totals reset when a new fight starts and are kept after it ends, so the last fight stays readable
// until the next one begins. Summons credit their owner. Only party heroes are listed.
import { FightState, type CombatSim, type Unit } from './combatSim';
import type { UnitId } from './eventBus';

export type MeterStat = 'dealt' | 'taken' | 'healing' | 'kills';
export const kMeterStats: readonly MeterStat[] = ['dealt', 'taken', 'healing', 'kills'];

export interface MeterRow { unit: UnitId; hero: string; dealt: number; taken: number; healing: number; kills: number }

export class CombatMeter {
  private sim: CombatSim | undefined;
  private readonly subscribed = new WeakSet<CombatSim>();
  private rows = new Map<UnitId, MeterRow>();
  private fights = 0;
  private live = false;
  private version = 0;

  /** Follows the run's current sim; call it every frame (cheap when the sim did not change). */
  watch(sim: CombatSim | undefined): void {
    if (!sim || sim === this.sim) return;
    this.sim = sim;
    if (this.live) { this.live = false; this.version++; }   // the shown fight belonged to the old sim: it is now the last fight
    if (this.subscribed.has(sim)) return;   // seen before: its listeners are already there (they only count while it is the watched sim)
    this.subscribed.add(sim);
    const bus = sim.getBus();
    const mine = (): boolean => this.sim === sim;
    bus.subscribe('FightStarted', () => { if (mine()) this.start(sim); });
    bus.subscribe('FightEnded', () => { if (mine()) { this.live = false; this.version++; } });
    bus.subscribe('DamageDealt', (ev) => { if (mine()) this.add(sim, ev.source, 'dealt', ev.amount); });
    bus.subscribe('DamageTaken', (ev) => {
      const t = mine() ? sim.getUnit(ev.target) : undefined;
      if (t && !t.enemy && !t.summon) this.add(sim, ev.target, 'taken', ev.amount);
    });
    bus.subscribe('HealApplied', (ev) => { if (mine()) this.add(sim, ev.source, 'healing', ev.effectiveAmount); });
    bus.subscribe('EnemyKilled', (ev) => { if (mine()) this.add(sim, ev.killer, 'kills', 1); });
    // A sim first seen with its fight already running (made and started in the same tick, or a resumed run) counts from now.
    if (sim.getState() === FightState.Running) this.start(sim);
  }

  /** True once any fight has started since the meter was made. */
  hasData(): boolean { return this.fights > 0; }
  /** True while the fight being shown is still running. */
  isLive(): boolean { return this.live; }
  /** Changes whenever a total does, so a view can skip redrawing. */
  getVersion(): number { return this.version; }

  /** The heroes of the current (or last) fight, highest value of `stat` first; ties keep party order. */
  rowsBy(stat: MeterStat): MeterRow[] {
    return [...this.rows.values()].sort((a, b) => b[stat] - a[stat]);
  }

  private start(sim: CombatSim): void {
    this.rows.clear();
    for (const u of sim.getUnits()) if (this.isHero(u)) this.rows.set(u.id, this.blank(u));
    this.fights++;
    this.live = true;
    this.version++;
  }

  private isHero(u: Unit): boolean { return !u.enemy && !u.summon; }

  private blank(u: Unit): MeterRow { return { unit: u.id, hero: u.name, dealt: 0, taken: 0, healing: 0, kills: 0 }; }

  /** Credits `amount` to the hero behind `source` (a summon's owner); enemies and unknown sources are ignored. */
  private add(sim: CombatSim, source: UnitId, stat: MeterStat, amount: number): void {
    if (!this.live || !(amount > 0)) return;
    let u = sim.getUnit(source);
    if (u && u.summon) u = sim.getUnit(u.owner);
    if (!u || !this.isHero(u)) return;
    let row = this.rows.get(u.id);
    if (!row) { row = this.blank(u); this.rows.set(u.id, row); }
    row[stat] += amount;
    this.version++;
  }
}
