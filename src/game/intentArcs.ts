// Intent lines as arcs (director, Dec 19: straight lines lay on top of each other). Screen space, no Phaser.
export interface Point { x: number; y: number }
export interface IntentLine { from: Point; to: Point }

const kBend = 0.05;       // how far an arc bows, as a share of its length
const kBendStep = 0.05;    // added for each further line at the same target
const kBendMost = 0.22;
const kSteps = 24;

/** Each line's bow. Lines at one target bow more the farther they start, so lines from units in a row come apart. */
export function arcBends(lines: readonly IntentLine[]): number[] {
  const length = (l: IntentLine): number => Math.hypot(l.to.x - l.from.x, l.to.y - l.from.y);
  const at = (l: IntentLine): string => `${Math.round(l.to.x)},${Math.round(l.to.y)}`;
  const rank = new Map<string, number>();
  const out = lines.map(() => kBend);
  for (const i of lines.map((_, k) => k).sort((a, b) => length(lines[a]) - length(lines[b]) || a - b)) {
    const n = rank.get(at(lines[i])) ?? 0;
    rank.set(at(lines[i]), n + 1);
    out[i] = Math.min(kBendMost, kBend + n * kBendStep);
  }
  return out;
}

/** The arc from `from` to `to`, leaving out `trim` around both ends. Every arc bows to the same side of its own direction of travel, so
 *  two units aiming at each other get one arc each, on opposite sides. Empty when the ends are too close to draw. */
export function arcPoints({ from, to }: IntentLine, bend: number, trim: number): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
  if (length < trim * 2.2) return [];
  const bow = Math.max(bend, trim * 0.5 / length);   // a short line still bows enough to part from its opposite
  const c = { x: (from.x + to.x) / 2 + dy * bow * 2, y: (from.y + to.y) / 2 - dx * bow * 2 };   // twice: a curve reaches half way to its control point
  const out: Point[] = [];
  for (let i = 0; i <= kSteps; ++i) {
    const t = i / kSteps, s = 1 - t;
    const p = { x: s * s * from.x + 2 * s * t * c.x + t * t * to.x, y: s * s * from.y + 2 * s * t * c.y + t * t * to.y };
    if (Math.hypot(p.x - from.x, p.y - from.y) >= trim && Math.hypot(p.x - to.x, p.y - to.y) >= trim) out.push(p);
  }
  return out.length > 1 ? out : [];
}
