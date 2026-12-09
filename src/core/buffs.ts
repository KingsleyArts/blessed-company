// Group buffs (director Dec 8): they replace the three miracles as the spender of the Miracle Gauge. Three buffs are on offer at a time, drawn at
// random from a pool; using one spends gauge in proportion to its benefit and a different buff takes its slot. Timed buffs last a number of rooms
// (fights) and up to three can run at once. Pure rules code; the numbers are in data/BuffData.csv (PLACEHOLDERS).
import { BuffData } from '../data/generated';
import { Rng } from './rng';

export type BuffKind = 'Damage' | 'AttackSpeed' | 'Crit' | 'Cooldown' | 'Smite' | 'Defense' | 'Shield' | 'Guard' | 'Regen' | 'GroupHeal' | 'KillHeal' | 'Lifesteal';
export type BuffGroup = 'Offense' | 'Defense' | 'Sustain';

export interface BuffDef {
  id: string;
  name: string;
  group: BuffGroup;
  kind: BuffKind;
  /** The effect at Standard strength (a share, or defense points for Defense). */
  amount: number;
  costPerBenefit: number;
  /** Timed buffs last a number of rooms; instant ones act once. */
  timed: boolean;
  text: string;
}

/** Strength tiers an offer can roll: Small, Standard, Great (multiplies the amount). */
export const kBuffPowers: readonly { name: string; mult: number }[] = [{ name: 'Small', mult: 0.6 }, { name: 'Standard', mult: 1.0 }, { name: 'Great', mult: 1.5 }];
/** Rooms a timed offer can roll. */
export const kBuffRooms: readonly number[] = [1, 2, 3];
export const kBuffSlots = 3;      // buffs on offer at once
export const kBuffMaxActive = 3;  // timed buffs running at once
/** Seconds a Shield buff's absorb lasts. */
export const kShieldSeconds = 20;

export const kBuffPool: readonly BuffDef[] = BuffData.map((r) => ({
  id: r.Id, name: r.Name, group: r.Group as BuffGroup, kind: r.Kind as BuffKind, amount: Number(r.Amount), costPerBenefit: Number(r.CostPerBenefit),
  timed: String(r.Timed) === 'true', text: r.Text,
}));
export const buffDef = (id: string): BuffDef | undefined => kBuffPool.find((d) => d.id === id);

/** One buff on offer (or running): its definition, strength tier and rooms. */
export interface BuffOffer { id: string; power: number; rooms: number }
export interface ActiveBuff extends BuffOffer { left: number }

/** Gauge cost, in proportion to the benefit: amount x strength x rooms (timed) x the buff's cost factor, at least 5 and at most the gauge's capacity. */
export function buffCost(o: BuffOffer, capacity = 100): number {
  const d = buffDef(o.id);
  if (!d) return capacity;
  const benefit = d.amount * (kBuffPowers[o.power]?.mult ?? 1) * (d.timed ? o.rooms : 1);
  return Math.min(capacity, Math.max(5, Math.round(benefit * d.costPerBenefit)));
}
/** The strength of the effect (amount x tier). */
export const buffAmount = (o: BuffOffer): number => (buffDef(o.id)?.amount ?? 0) * (kBuffPowers[o.power]?.mult ?? 1);

/** Rolls an offer for a buff not in `skip` (the others on offer and the ones running). Undefined when the pool has nothing left. */
export function rollOffer(rng: Rng, skip: readonly string[]): BuffOffer | undefined {
  const choices = kBuffPool.filter((d) => !skip.includes(d.id));
  if (choices.length === 0) return undefined;
  const d = choices[rng.nextInt(0, choices.length - 1)];
  const power = rng.nextInt(0, kBuffPowers.length - 1);
  const rooms = d.timed ? kBuffRooms[rng.nextInt(0, kBuffRooms.length - 1)] : 1;
  return { id: d.id, power, rooms };
}

/** What the running buffs add up to; the sim reads this. */
export interface BuffEffects { damage: number; attackSpeed: number; crit: number; cooldown: number; defense: number; guard: number; lifesteal: number; regen: number; killHeal: number }
export const noBuffEffects = (): BuffEffects => ({ damage: 0, attackSpeed: 0, crit: 0, cooldown: 0, defense: 0, guard: 0, lifesteal: 0, regen: 0, killHeal: 0 });
export function sumBuffs(active: readonly BuffOffer[]): BuffEffects {
  const e = noBuffEffects();
  for (const b of active) {
    const d = buffDef(b.id);
    if (!d || !d.timed) continue;
    const a = buffAmount(b);
    switch (d.kind) {
      case 'Damage': e.damage += a; break;
      case 'AttackSpeed': e.attackSpeed += a; break;
      case 'Crit': e.crit += a; break;
      case 'Cooldown': e.cooldown += a; break;
      case 'Defense': e.defense += a; break;
      case 'Guard': e.guard += a; break;
      case 'Lifesteal': e.lifesteal += a; break;
      case 'Regen': e.regen += a; break;
      case 'KillHeal': e.killHeal += a; break;
      default: break;
    }
  }
  e.guard = Math.min(0.75, e.guard);
  return e;
}

export const buffTierName = (o: BuffOffer): string => kBuffPowers[o.power]?.name ?? '';
/** "Standard, 2 rooms" / "Great, instant". */
export const buffSummary = (o: BuffOffer): string => `${buffTierName(o)}, ${buffDef(o.id)?.timed ? `${o.rooms} room${o.rooms === 1 ? '' : 's'}` : 'instant'}`;

/** The effect in words for an offer: "+24% damage", "heals 35% of max health". */
export function buffEffectText(o: BuffOffer): string {
  const d = buffDef(o.id);
  if (!d) return '';
  const a = buffAmount(o), pct = `${Math.round(a * 100)}%`;
  switch (d.kind) {
    case 'Damage': return `+${pct} damage`;
    case 'AttackSpeed': return `+${pct} attack speed`;
    case 'Crit': return `+${pct} crit chance`;
    case 'Cooldown': return `+${pct} cooldown speed`;
    case 'Defense': return `+${Math.round(a)}% defense`;
    case 'Guard': return `-${pct} damage taken`;
    case 'Regen': return `${(a * 100).toFixed(1)}% health per second`;
    case 'KillHeal': return `${(a * 100).toFixed(1)}% health per kill`;
    case 'Lifesteal': return `${pct} lifesteal`;
    case 'Smite': return `${pct} of each enemy's health`;
    case 'Shield': return `absorbs ${pct} of max health`;
    case 'GroupHeal': return `heals ${pct} of max health`;
  }
}
/** "+24% damage, 2 rooms" / "heals 35% of max health". */
export const buffLine = (o: BuffOffer): string => `${buffEffectText(o)}${buffDef(o.id)?.timed ? ` · ${o.rooms} room${o.rooms === 1 ? '' : 's'}` : ''}`;
