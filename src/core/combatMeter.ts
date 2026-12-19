// Combat meter (director, Dec 9): per-hero totals for the current fight — damage dealt, damage taken, healing done and kills —
// read by the run screen's meter panel. Totals reset when a new fight starts and are kept after it ends, so the last fight stays readable
// until the next one begins. Summons credit their owner. Only party heroes are listed.
// Damage dealt and healing are also split by source for the bar's segments (director, Dec 19). Damage a shield soaked counts as healing
// for whoever gave the shield; potions, blessings and party-wide shields count for the hero who received them.
import { PassiveData } from '../data/generated';
import { FightState, type CombatSim, type Unit } from './combatSim';
import { DamageTag, kNoUnit, type DamageDealt, type HealKind, type UnitId } from './eventBus';

export type MeterStat = 'dealt' | 'taken' | 'healing' | 'kills';
export const kMeterStats: readonly MeterStat[] = ['dealt', 'taken', 'healing', 'kills'];

/** Where damage or healing came from, in the order the bar draws them. */
export const kMeterSources = ['basic', 'ability', 'passive', 'summon', 'essence', 'thorns', 'lifesteal', 'regen', 'shield', 'potion', 'blessing'] as const;
export type MeterSource = HealKind | 'shield' | 'thorns';
export type MeterParts = Partial<Record<MeterSource, number>>;

export interface MeterRow {
  unit: UnitId; hero: string; dealt: number; taken: number; healing: number; kills: number;
  dealtParts: MeterParts; healingParts: MeterParts;
}

const kPassiveIds: ReadonlySet<string> = new Set((PassiveData as readonly Record<string, unknown>[]).map((r) => String(r.Id)));

/** The segment a hit belongs to; `bySummon` is whether a summon dealt it. */
export function damageSource(ev: Pick<DamageDealt, 'tags' | 'ability'>, bySummon: boolean): MeterSource {
  if (bySummon) return 'summon';
  if (ev.tags & DamageTag.Thorns) return 'thorns';
  if (ev.tags & DamageTag.Card) return 'essence';
  if (ev.ability && kPassiveIds.has(ev.ability)) return 'passive';
  return ev.tags & DamageTag.Ability ? 'ability' : 'basic';
}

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
    bus.subscribe('DamageDealt', (ev) => { if (mine()) this.add(sim, ev.source, 'dealt', ev.amount, damageSource(ev, !!sim.getUnit(ev.source)?.summon)); });
    bus.subscribe('DamageTaken', (ev) => {
      const t = mine() ? sim.getUnit(ev.target) : undefined;
      if (t && !t.enemy && !t.summon) this.add(sim, ev.target, 'taken', ev.amount);
    });
    bus.subscribe('HealApplied', (ev) => { if (mine()) this.add(sim, ev.source === kNoUnit ? ev.target : ev.source, 'healing', ev.effectiveAmount, ev.kind ?? 'ability'); });
    bus.subscribe('RawDamage', (ev) => {
      const t = mine() ? sim.getUnit(ev.target) : undefined;
      if (!t) return;
      if (t.enemy) this.add(sim, ev.source, 'dealt', ev.amount, sim.getUnit(ev.source)?.summon ? 'summon' : 'essence');
      else if (!t.summon) this.add(sim, t.id, 'taken', ev.amount);
    });
    bus.subscribe('Restored', (ev) => {
      const t = mine() ? sim.getUnit(ev.target) : undefined;
      if (t && !t.enemy && !t.summon) this.add(sim, ev.source === kNoUnit ? ev.target : ev.source, 'healing', ev.amount, ev.kind);
    });
    bus.subscribe('Absorbed', (ev) => {   // only a hero's shield counts (an enemy's soaks nothing for the party)
      const t = mine() ? sim.getUnit(ev.target) : undefined;
      if (t && !t.enemy) this.add(sim, ev.source === kNoUnit ? ev.target : ev.source, 'healing', ev.amount, 'shield');
    });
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

  private blank(u: Unit): MeterRow { return { unit: u.id, hero: u.name, dealt: 0, taken: 0, healing: 0, kills: 0, dealtParts: {}, healingParts: {} }; }

  /** Credits `amount` to the hero behind `source` (a summon's owner); enemies and unknown sources are ignored. */
  private add(sim: CombatSim, source: UnitId, stat: MeterStat, amount: number, from?: MeterSource): void {
    if (!this.live || !(amount > 0)) return;
    let u = sim.getUnit(source);
    if (u && u.summon) u = sim.getUnit(u.owner);
    if (!u || !this.isHero(u)) return;
    let row = this.rows.get(u.id);
    if (!row) { row = this.blank(u); this.rows.set(u.id, row); }
    row[stat] += amount;
    const parts = stat === 'dealt' ? row.dealtParts : stat === 'healing' ? row.healingParts : undefined;
    if (parts && from) parts[from] = (parts[from] ?? 0) + amount;
    this.version++;
  }
}
