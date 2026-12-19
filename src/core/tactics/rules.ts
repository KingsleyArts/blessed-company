// The conditions and selectors behaviors are built from. A new behavior made of existing ones is only a data row.

/** What a rule may look at of a unit. */
export interface TacticUnit { id: number; enemy: boolean; hp: number; x: number; y: number; healer: boolean; archer: boolean }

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
}

export type Condition = <U extends TacticUnit>(ctx: TacticContext<U>, value: number) => boolean;
/** The foe to go for, or undefined to leave the choice to the next behavior. No randomness: the preparation preview must agree. */
/** `value` is the behavior's TriggerValue, for a selector with a number of its own. */
export type Selector = <U extends TacticUnit>(ctx: TacticContext<U>, value: number) => U | undefined;

export interface TacticRules { conditions: Readonly<Record<string, Condition>>; selectors: Readonly<Record<string, Selector>> }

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

export const kRules: TacticRules = {
  conditions: { Always: () => true },
  selectors: {
    NearestRanged: (ctx) => lowest(ctx.foes.filter((f) => ctx.ranged(f)), (f) => ctx.distance(f)),
    NearestAlone: (ctx, hexes) => lowest(ctx.foes.filter((f) => ctx.alone(f, hexes)), (f) => ctx.distance(f)),
    // At full health every share is equal, so the frailest is the one to go for.
    LowestHealth: (ctx) => lowest(ctx.foes, (f) => Math.round((1000 * f.hp) / Math.max(1, ctx.maxHp(f))), (f) => f.hp),
  },
};
