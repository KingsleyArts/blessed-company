import type { Tactic, TacticChannel } from './data';
import type { TacticContext, TacticRules, TacticUnit } from './rules';

/** The equipped behaviors in priority order: the first one on `channel` whose condition holds and finds a target wins. Undefined = the
 *  default AI decides. */
export function pickByTactics<U extends TacticUnit>(equipped: readonly Tactic[], channel: TacticChannel, ctx: TacticContext<U>,
  rules: TacticRules): { unit: U; tactic: string } | undefined {
  for (const t of equipped) {
    if (!t.channels.includes(channel)) continue;
    if (t.side !== 'both' && (t.side === 'enemy') !== ctx.self.enemy) continue;
    if (!rules.conditions[t.trigger]?.(ctx, t.triggerValue, t.triggerRadius)) continue;
    const unit = rules.selectors[t.selector]?.(ctx, t.triggerValue, t.triggerRadius);
    if (unit) return { unit, tactic: t.id };
  }
  return undefined;
}
