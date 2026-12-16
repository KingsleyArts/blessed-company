// Line-behind geometry (pure, no sim state): which enemy stands directly behind an attack's target (the Archer's Piercing Arrow Essence).
// The sim calls these; tests call them directly.

export interface Pt { x: number; y: number }

/** Where `p` lies relative to an attack from `from` through `target`: `along` is how far past the target it is (negative = in front of it),
 *  `across` how far off the line. Undefined when the attack has no direction (the two points coincide). */
export function thrustFrame(from: Pt, target: Pt, p: Pt): { along: number; across: number } | undefined {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-6) return undefined;
  const ux = dx / len;
  const uy = dy / len;
  const px = p.x - target.x;
  const py = p.y - target.y;
  return { along: px * ux + py * uy, across: px * -uy + py * ux };
}

/** The one enemy directly behind the target. A candidate counts when it is past the target by more than 0 and at most `length`,
 *  and within half of `width` to either side of the line from the attacker through the target. The nearest one past the target wins (the first in
 *  list order on a tie). The target itself is never a candidate. */
export function pierceVictim<T extends Pt>(from: Pt, target: Pt, others: readonly T[], length: number, width: number): T | undefined {
  let best: T | undefined;
  let bestAlong = Infinity;
  for (const o of others) {
    if (o === (target as unknown)) continue;
    const f = thrustFrame(from, target, o);
    if (!f || f.along <= 1e-9 || f.along > length + 1e-9 || Math.abs(f.across) > width * 0.5 + 1e-9) continue;
    if (f.along < bestAlong - 1e-9) { best = o; bestAlong = f.along; }
  }
  return best;
}
