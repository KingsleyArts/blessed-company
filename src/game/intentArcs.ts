// Intent lines as arcs (director, Dec 19: straight lines lay on top of each other). Screen space, no Phaser.
export interface Point { x: number; y: number }
export interface IntentLine { from: Point; to: Point }

/** How far an arc may bow, as a share of its length, best first: a gentle curve, then straighter, then wider, the other side last. */
const kBends = [0.06, 0.02, 0.11, 0, 0.16, 0.21, -0.04, 0.27, -0.09, 0.33];
const kShared = 80;       // two lines ending on one unit have to meet: not counted this near it (px at gap 18)
const kSteps = 32;

const near = (p: Point, q: Point): boolean => Math.hypot(p.x - q.x, p.y - q.y) < 2;

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/** How much of `path` runs within `gap` of `other` (0 to 1, weighted by how close), leaving out the ends the two lines share. */
export function crowding(path: readonly Point[], line: IntentLine, other: readonly Point[], otherLine: IntentLine, gap: number): number {
  if (path.length === 0 || other.length < 2) return 0;
  const shared = [line.from, line.to].filter((p) => near(p, otherLine.from) || near(p, otherLine.to));
  const room = Math.min(kShared * gap / 18, 0.35 * Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y));
  let sum = 0;
  for (const p of path) {
    if (shared.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < room)) continue;
    let d = Infinity;
    for (let i = 1; i < other.length && d > 0; ++i) d = Math.min(d, toSegment(p, other[i - 1], other[i]));
    if (d < gap) sum += 1 - d / gap;
  }
  return sum / path.length;
}

let memo: { key: string; bends: number[] } | undefined;

/** Each line's bow. Shortest first, each takes the gentlest bend that keeps `gap` clear of the arcs already placed, or else the one
 *  that crowds them least. Remembered while nothing moves (the HUD asks every frame). */
export function arcBends(lines: readonly IntentLine[], gap: number, trim: number): number[] {
  const key = `${Math.round(gap)},${Math.round(trim)}|${lines.map((l) => [l.from.x, l.from.y, l.to.x, l.to.y].map(Math.round).join(',')).join(';')}`;
  if (memo?.key === key) return memo.bends;
  const length = (l: IntentLine): number => Math.hypot(l.to.x - l.from.x, l.to.y - l.from.y);
  const out = lines.map(() => kBends[0]);
  const placed: { line: IntentLine; path: Point[] }[] = [];
  for (const i of lines.map((_, k) => k).sort((a, b) => length(lines[a]) - length(lines[b]) || a - b)) {
    let best = kBends[0], least = Infinity, path: Point[] = [];
    for (const bend of kBends) {
      const tried = arcPoints(lines[i], bend, trim);
      const crowd = placed.reduce((sum, o) => sum + crowding(tried, lines[i], o.path, o.line, gap), 0);
      if (crowd < least - 1e-9) { best = bend; least = crowd; path = tried; }
      if (least === 0) break;
    }
    out[i] = best;
    placed.push({ line: lines[i], path });
  }
  memo = { key, bends: out };
  return out;
}

/** The arc from `from` to `to`, leaving out `trim` around both ends. Every arc bows to the same side of its own direction of travel, so
 *  two units aiming at each other get one arc each, on opposite sides. Empty when the ends are too close to draw. */
export function arcPoints({ from, to }: IntentLine, bend: number, trim: number): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
  if (length < trim * 2.2) return [];
  const c = { x: (from.x + to.x) / 2 + dy * bend * 2, y: (from.y + to.y) / 2 - dx * bend * 2 };   // twice: a curve reaches half way to its control point
  const out: Point[] = [];
  for (let i = 0; i <= kSteps; ++i) {
    const t = i / kSteps, s = 1 - t;
    const p = { x: s * s * from.x + 2 * s * t * c.x + t * t * to.x, y: s * s * from.y + 2 * s * t * c.y + t * t * to.y };
    if (Math.hypot(p.x - from.x, p.y - from.y) >= trim && Math.hypot(p.x - to.x, p.y - to.y) >= trim) out.push(p);
  }
  return out.length > 1 ? out : [];
}
