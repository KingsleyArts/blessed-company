// The conditions and selectors behaviors are built from. A new behavior made of existing ones is only a data row.

/** What a rule may look at of a unit. */
export interface TacticUnit { id: number; enemy: boolean; hp: number; x: number; y: number; healer: boolean; archer: boolean }

export interface TacticContext<U extends TacticUnit = TacticUnit> {
  self: U;
  /** The living units it may attack (never empty when a selector is asked). */
  foes: readonly U[];
  allies: readonly U[];
  maxHp(u: U): number;
}

export type Condition = <U extends TacticUnit>(ctx: TacticContext<U>, value: number) => boolean;
/** The foe to go for, or undefined to leave the choice to the next behavior. No randomness: the preparation preview must agree. */
export type Selector = <U extends TacticUnit>(ctx: TacticContext<U>) => U | undefined;

export interface TacticRules { conditions: Readonly<Record<string, Condition>>; selectors: Readonly<Record<string, Selector>> }

/** The selectors arrive with the behaviors that use them (behavior plan, step 2). */
export const kRules: TacticRules = {
  conditions: { Always: () => true },
  selectors: {},
};
