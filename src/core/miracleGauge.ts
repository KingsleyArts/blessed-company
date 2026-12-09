// The Miracle Gauge: not a currency. It fills from party combat actions and is spent on group buffs (director Dec 8: buffs replaced the three
// manual miracles, buffs.ts); it lives and dies with one expedition. Fill is per EVENT (a party hit, a party heal), never per damage point.
// PLACEHOLDER numbers.

export interface MiracleConfig {
  capacity: number;
  fillPerHit: number;
  fillPerHeal: number;
  /** Multiplies every buff's gauge cost (the tuning menu and the Fortune's Edge card). */
  costMult: number;
}

export const defaultMiracleConfig = (): MiracleConfig => ({
  capacity: 100,
  fillPerHit: 0.3,
  fillPerHeal: 0,
  costMult: 1.0,
});

export class MiracleGauge {
  private cfg: MiracleConfig;
  private v = 0;
  constructor(cfg: MiracleConfig = defaultMiracleConfig()) {
    this.cfg = { ...cfg };
  }
  value(): number { return this.v; }
  capacity(): number { return this.cfg.capacity; }
  fraction(): number { return this.cfg.capacity > 0 ? this.v / this.cfg.capacity : 0; }
  config(): Readonly<MiracleConfig> { return this.cfg; }
  /** The tuning menu. */
  mutableConfig(): MiracleConfig { return this.cfg; }
  reset(): void { this.v = 0; }
  /** A resumed run (save slots, Nov 19): put the gauge back where it was, kept inside 0..capacity. */
  restore(v: number): void { this.v = Number.isFinite(v) ? Math.min(this.cfg.capacity, Math.max(0, v)) : 0; }
  addHit(): void { this.add(this.cfg.fillPerHit); }
  addHeal(): void { this.add(this.cfg.fillPerHeal); }
  add(amount: number): void { if (amount > 0) this.v = Math.min(this.cfg.capacity, this.v + amount); }
  /** A gauge cost after the cost multiplier, never above the capacity. */
  priced(cost: number): number { return Math.min(this.cfg.capacity, cost * this.cfg.costMult); }
  canAfford(cost: number): boolean { return this.v + 1e-9 >= this.priced(cost); }
  /** Spends the (priced) cost; false (and nothing spent) when the gauge is short. */
  spend(cost: number): boolean {
    if (!this.canAfford(cost)) return false;
    this.v = Math.max(0, this.v - this.priced(cost));
    return true;
  }
}
