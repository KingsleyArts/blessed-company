// The conditions and selectors behaviors are built from. A new behavior made of existing ones is only a data row.

import { kHexSize } from '../hexGrid';

const kSpacing = kHexSize * Math.sqrt(3);   // centre to centre

/** What a rule may look at of a unit. */
export interface TacticUnit { id: number; enemy: boolean; hp: number; x: number; y: number; healer: boolean; archer: boolean;
  /** A summon or an objective (the War Banner) is not company, and not a pack. */
  summon?: boolean; objective?: boolean;
  /** A boss or an elite (Hunter's Mark's condition). */
  boss?: boolean; elite?: boolean;
  /** Seconds of Shock left (Stormbind's condition). */
  shockLeft?: number;
  /** The unit it is going for now. */
  target: number }

export interface TacticContext<U extends TacticUnit = TacticUnit> {
  self: U;
  /** The living units it may attack (never empty when a selector is asked). */
  foes: readonly U[];
  allies: readonly U[];
  maxHp(u: U): number;
  /** Distance from `self`. */
  distance(u: U): number;
  /** Whether `u` attacks from range. */
  ranged(u: U): boolean;
  /** Whether `u` has none of its own side within `hexes`. */
  alone(u: U, hexes: number): boolean;
  /** Hexes between two units. */
  hexes(a: U, b: U): number;
}

/** `value` is the behavior's TriggerValue, `radius` its TriggerRadius. */
export type Condition = <U extends TacticUnit>(ctx: TacticContext<U>, value: number, radius: number) => boolean;
/** The foe to go for, or undefined to leave the choice to the next behavior. No randomness: the preparation preview must agree. */
/** `value` is the behavior's TriggerValue, for a selector with a number of its own. */
export type Selector = <U extends TacticUnit>(ctx: TacticContext<U>, value: number, radius?: number) => U | undefined;

/** The units meeting a reassessment condition now. One joining the list is the moment it "becomes" true. */
export type Watch = <U extends TacticUnit>(ctx: TacticContext<U>, value: number, radius?: number) => number[];
/** Whether `next` is clearly worth leaving `current` for. */
export type Better = <U extends TacticUnit>(ctx: TacticContext<U>, next: U, current: U, value: number, margin: number, radius?: number) => boolean;

export interface TacticRules { conditions: Readonly<Record<string, Condition>>; selectors: Readonly<Record<string, Selector>>;
  watches: Readonly<Record<string, Watch>>; better: Readonly<Record<string, Better>> }

/** The units within `halfWidth` hexes of the straight line from `from` to `end` (Piercing Horizon). */
export function lineFoes<U extends { x: number; y: number }>(from: { x: number; y: number }, end: { x: number; y: number }, pool: readonly U[], halfWidth: number): U[] {
  const dx = end.x - from.x, dy = end.y - from.y, len = Math.hypot(dx, dy);
  if (len <= 0) return [];
  return pool.filter((f) => {
    const along = ((f.x - from.x) * dx + (f.y - from.y) * dy) / len;
    return along > 0 && along <= len + 1e-6 && Math.abs((f.x - from.x) * dy - (f.y - from.y) * dx) / len <= halfWidth * kSpacing;
  });
}

const share = <U extends TacticUnit>(ctx: TacticContext<U>, u: U): number => u.hp / Math.max(1, ctx.maxHp(u));

/** The lowest by `score`, then by `tie`, then the lower id. */
function lowest<U extends TacticUnit>(units: readonly U[], score: (u: U) => number, tie: (u: U) => number = () => 0): U | undefined {
  let best: U | undefined;
  for (const u of units) {
    if (!best) { best = u; continue; }
    const by = score(u) - score(best) || tie(u) - tie(best) || u.id - best.id;
    if (by < 0) best = u;
  }
  return best;
}

/** Foes (not summons or objectives) within `radius` hexes of `f`, itself counted. */
const crowd = <U extends TacticUnit>(ctx: TacticContext<U>, f: U, radius: number): number => ctx.foes.filter((g) => !g.summon && !g.objective && ctx.hexes(f, g) <= radius).length;

/** Who a guardian looks after: the nearest healer, else the nearest archer. */
const ward = <U extends TacticUnit>(ctx: TacticContext<U>): U | undefined =>
  lowest(ctx.allies.filter((a) => a.healer), (a) => ctx.distance(a)) ?? lowest(ctx.allies.filter((a) => a.archer), (a) => ctx.distance(a));

export const kRules: TacticRules = {
  watches: {
    WardThreatened: (ctx) => { const w = ward(ctx); return w ? ctx.foes.filter((f) => f.target === w.id).map((f) => f.id) : []; },
    FoeBelow: (ctx, percent) => ctx.foes.filter((f) => share(ctx, f) < percent / 100).map((f) => f.id),
    // Conditional behaviors (Dec 22): the foes that have just become weak, apart, or part of a pack.
    FoeAlone: (ctx, hexes) => ctx.foes.filter((f) => !f.summon && !f.objective && ctx.alone(f, hexes)).map((f) => f.id),
    FoeInPack: (ctx, size, radius = 2) => ctx.foes.filter((f) => !f.summon && !f.objective && crowd(ctx, f, radius) >= size).map((f) => f.id),
    AllyBelow: (ctx, percent) => ctx.allies.filter((a) => share(ctx, a) < percent / 100 && ctx.foes.some((f) => f.target === a.id)).map((a) => a.id),
  },
  better: {
    WardAttacker: (ctx, _next, current) => current.target !== ward(ctx)?.id,
    // Leave a target only if it is not already weak / apart / in the pack's middle.
    NearestBelow: (ctx, _next, current, percent) => share(ctx, current) >= percent / 100,
    NearestAlone: (ctx, _next, current, hexes) => !ctx.alone(current, hexes),
    MostCrowded: (ctx, next, current, _value, _margin, radius = 2) => crowd(ctx, next, radius) > crowd(ctx, current, radius),
    LowestHealth: (ctx, next, current, _value, margin) => share(ctx, current) - share(ctx, next) >= margin - 1e-9,
    // Leave a target only if it is not itself attacking a hurt ally.
    AllyAttacker: (ctx, _next, current, percent) => !ctx.allies.some((a) => a.id === current.target && share(ctx, a) < percent / 100),
  },
  // HasTarget: not for the opening pick, which the preparation lines must be able to show before anyone has chosen.
  conditions: {
    Always: () => true, HasTarget: (ctx) => ctx.self.target >= 0,
    // Save for clusters: some enemy has `value` enemies (itself included) within `radius` hexes of it; with fewer than `value` left, all of them.
    // Signatures (Dec 22): an enemy within `hexes` of this unit; a boss or an elite, or an enemy whose health is over `percent` of the enemies' average.
    // Fighter signatures (Dec 22): this unit under `percent` health; an ally (this unit included) under `percent`; `value` enemies within `radius` hexes of this unit.
    // Signature triggers (Dec 22).
    SpiritsStanding: (ctx, value) => ctx.allies.filter((a) => a.summon).length >= value,
    PackWounded: (ctx, percent, count) => { const pack = ctx.foes.filter((f) => !f.summon && !f.objective); return pack.length >= count && pack.some((f) => share(ctx, f) * 100 < percent); },
    FoeLow: (ctx, percent) => ctx.foes.some((f) => !f.summon && !f.objective && share(ctx, f) * 100 < percent),
    TargetHealthy: (ctx, percent) => ctx.foes.some((f) => f.id === ctx.self.target && share(ctx, f) * 100 > percent),
    PriorityFoe: (ctx) => ctx.foes.some((f) => !f.summon && !f.objective && (!!f.boss || !!f.elite || f.healer)),
    FoesInLine: (ctx, value, width) => { const pack = ctx.foes.filter((f) => !f.summon && !f.objective); return pack.some((end) => lineFoes(ctx.self, end, pack, width / 10).length >= value); },
    // Signature behaviors (Dec 22).
    EliteOrLow: (ctx, percent) => ctx.foes.some((f) => !!f.boss || !!f.elite) || ctx.self.hp / Math.max(1, ctx.maxHp(ctx.self)) * 100 < percent,
    BossOrElite: (ctx) => ctx.foes.some((f) => !!f.boss || !!f.elite),
    SupportFoe: (ctx) => ctx.foes.some((f) => !f.summon && !f.objective && (f.healer || f.archer)),
    SupportLow: (ctx, percent) => ctx.foes.some((f) => !f.summon && !f.objective && (f.healer || f.archer) && share(ctx, f) * 100 < percent),
    ShockedSupport: (ctx) => ctx.foes.some((f) => !f.summon && !f.objective && (f.healer || f.archer) && (f.shockLeft ?? 0) > 0),
    // Mark the healer: a healer or archer to mark, else whatever would draw the mark as usual (FoeStrong).
    SupportElseStrong: (ctx, percent) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective);
      const avg = pack.reduce((s, f) => s + ctx.maxHp(f), 0) / Math.max(1, pack.length);
      return pack.some((f) => f.healer || f.archer || !!f.boss || !!f.elite || (pack.length > 1 && ctx.maxHp(f) > (percent / 100) * avg));
    },
    BackBelow: (ctx, percent) => [ctx.self, ...ctx.allies].some((a) => !a.summon && ctx.ranged(a) && a.hp / Math.max(1, ctx.maxHp(a)) * 100 < percent),
    // Sentence the back line: while a healer or archer lives it must be under `percent`; with none, any enemy under 35% as usual.
    SupportElseLow: (ctx, percent) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective), support = pack.filter((f) => f.healer || f.archer);
      return support.length > 0 ? support.some((f) => share(ctx, f) * 100 < percent) : pack.some((f) => share(ctx, f) < 0.35);
    },
    BigNear: (ctx, percent, hexes) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective);
      const avg = pack.reduce((s, f) => s + ctx.maxHp(f), 0) / Math.max(1, pack.length);
      return pack.some((f) => ctx.hexes(ctx.self, f) <= hexes && (!!f.boss || !!f.elite || (pack.length > 1 && ctx.maxHp(f) > (percent / 100) * avg)));
    },
    SelfBelow: (ctx, percent) => ctx.self.hp / Math.max(1, ctx.maxHp(ctx.self)) * 100 < percent,
    AllyBelow: (ctx, percent) => [ctx.self, ...ctx.allies].some((a) => !a.summon && a.hp / Math.max(1, ctx.maxHp(a)) * 100 < percent),
    FoesNearSelf: (ctx, value, radius) => ctx.foes.filter((f) => !f.summon && !f.objective && ctx.hexes(ctx.self, f) <= radius).length >= value,
    Never: () => false,
    // Caster signatures (Dec 22): at least `value` enemies and none of them has 2 others within `radius` hexes (scattered); `value` or more enemies are Shocked.
    FoesScattered: (ctx, value, radius) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective);
      return pack.length >= value && !pack.some((f) => pack.filter((g) => g !== f && ctx.hexes(f, g) <= radius).length >= 2);
    },
    FoesShocked: (ctx, value) => ctx.foes.filter((f) => !f.summon && !f.objective && (f.shockLeft ?? 0) > 0).length >= value,
    // Zone signatures (Dec 22): `value` allies under `percent` health; `value` or more enemies on the field.
    AlliesBelow: (ctx, value, percent) => [ctx.self, ...ctx.allies].filter((a) => !a.summon && a.hp / Math.max(1, ctx.maxHp(a)) * 100 < percent).length >= value,
    FoesInRoom: (ctx, value) => ctx.foes.filter((f) => !f.summon && !f.objective).length >= value,
    FoeNear: (ctx, hexes) => ctx.foes.some((f) => !f.summon && !f.objective && ctx.hexes(ctx.self, f) <= hexes),
    FoeStrong: (ctx, percent) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective);
      if (pack.some((f) => f.boss || f.elite)) return true;
      const avg = pack.reduce((s, f) => s + ctx.maxHp(f), 0) / Math.max(1, pack.length);
      return pack.length > 1 && pack.some((f) => ctx.maxHp(f) > (percent / 100) * avg);
    },
    FoesClustered: (ctx, value, radius) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective), need = Math.min(value, pack.length);
      return pack.length === 0 || pack.some((f) => pack.filter((g) => ctx.hexes(f, g) <= radius).length >= need);
    },
  },
  selectors: {
    WardAttacker: (ctx) => { const w = ward(ctx); return w && lowest(ctx.foes.filter((f) => f.target === w.id), (f) => ctx.distance(f)); },
    NearestRanged: (ctx) => lowest(ctx.foes.filter((f) => ctx.ranged(f)), (f) => ctx.distance(f)),
    NearestAlone: (ctx, hexes) => lowest(ctx.foes.filter((f) => ctx.alone(f, hexes)), (f) => ctx.distance(f)),
    NearestArcher: (ctx) => lowest(ctx.foes.filter((f) => f.archer), (f) => ctx.distance(f)),
    // Take on the toughest (Duelist): the foe with the most health, the nearest on a tie.
    MostHealth: (ctx) => lowest(ctx.foes.filter((f) => !f.summon && !f.objective), (f) => -Math.round(f.hp), (f) => ctx.distance(f)),
    // Strike the distracted (Assassin): the nearest foe that is going for an ally, not for this unit.
    NearestEngaged: (ctx) => lowest(ctx.foes.filter((f) => !f.summon && !f.objective && f.target !== ctx.self.id && ctx.allies.some((a) => !a.summon && a.id === f.target)), (f) => ctx.distance(f)),
    // Finish the weak: the nearest foe below `percent` health.
    NearestBelow: (ctx, percent) => lowest(ctx.foes.filter((f) => !f.summon && !f.objective && share(ctx, f) < percent / 100), (f) => ctx.distance(f)),
    // Break up the pack: the foe with the most foes within `radius` hexes (itself counted), if that is `value` or more; the nearest on a tie.
    MostCrowded: (ctx, value, radius = 2) => {
      const pack = ctx.foes.filter((f) => !f.summon && !f.objective);
      const near = (f: (typeof pack)[number]): number => pack.filter((g) => ctx.hexes(f, g) <= radius).length;
      const best = lowest(pack, (f) => -near(f), (f) => ctx.distance(f));
      return best && near(best) >= Math.min(value, pack.length) ? best : undefined;
    },
    NearestHealer: (ctx) => lowest(ctx.foes.filter((f) => f.healer), (f) => ctx.distance(f)),
    // The most hurt ally below `percent` health that something is attacking; the nearest of those attacking it.
    AllyAttacker: (ctx, percent) => {
      const share = (u: TacticUnit): number => u.hp / Math.max(1, ctx.maxHp(u as typeof ctx.self));
      const hurt = lowest(ctx.allies.filter((a) => share(a) < percent / 100 && ctx.foes.some((f) => f.target === a.id)), share);
      return hurt && lowest(ctx.foes.filter((f) => f.target === hurt.id), (f) => ctx.distance(f));
    },
    // Focus an ally's target: the foe held by the nearest ally that holds one (lower id on a tie).
    AllyTarget: (ctx) => {
      let best: { d: number; ally: number; foe: (typeof ctx.foes)[number] } | undefined;
      for (const a of ctx.allies) {
        if (a.summon) continue;
        const foe = ctx.foes.find((x) => x.id === a.target);
        if (!foe) continue;
        const d = ctx.distance(a);
        if (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) <= 1e-9 && a.id < best.ally)) best = { d, ally: a.id, foe };
      }
      return best?.foe;
    },
    // Shoot the farthest (Sharpshooter, Ranger): the foe farthest from this unit.
    Farthest: (ctx) => lowest(ctx.foes.filter((f) => !f.summon && !f.objective), (f) => -Math.round(ctx.distance(f))),
    // Mend the front line / back line (Priestess, Summoner): the most hurt melee (or ranged) ally below `percent` health.
    MostHurtFront: (ctx, percent) => lowest([ctx.self, ...ctx.allies].filter((a) => !a.summon && !ctx.ranged(a) && share(ctx, a) < percent / 100), (a) => share(ctx, a)),
    MostHurtBack: (ctx, percent) => lowest([ctx.self, ...ctx.allies].filter((a) => !a.summon && ctx.ranged(a) && share(ctx, a) < percent / 100), (a) => share(ctx, a)),
    // Emergency healing: the most hurt of the unit itself and its allies below `percent` health.
    MostHurtBelow: (ctx, percent) => lowest([ctx.self, ...ctx.allies].filter((a) => !a.summon && share(ctx, a) < percent / 100), (a) => share(ctx, a)),
    // At full health every share is equal, so the frailest is the one to go for.
    LowestHealth: (ctx) => lowest(ctx.foes, (f) => Math.round((1000 * f.hp) / Math.max(1, ctx.maxHp(f))), (f) => f.hp),
  },
};
