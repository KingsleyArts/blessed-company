// The development playtest's log (dungeon expansion phase 4): every finished expedition, when each hero level was reached, and the
// dungeon the next expedition goes to. Times are seconds the playtest save was open on screen. Pure code; the browser stores the text.
import { dungeonById, kHomeDungeon } from './dungeon';

export interface PlaytestHero { id: string; level: number }
export interface PlaytestLevelUp { hero: string; from: number; to: number }
/** What the run manager knows about an expedition that just ended and paid out. */
export interface PlaytestSummary { dungeon: string; victory: boolean; floor: number; xp: number; heroes: PlaytestHero[]; levelUps: PlaytestLevelUp[] }
export interface PlaytestRun { dungeon: string; victory: boolean; floor: number; xp: number; heroes: PlaytestHero[]; seconds: number; at: number }
export interface PlaytestLevel { hero: string; level: number; at: number; run: number; dungeon: string }
export interface PlaytestLog {
  dungeon: string;
  /** Time in this save, and in the expedition under way. */
  playSeconds: number;
  runSeconds: number;
  runs: PlaytestRun[];
  levels: PlaytestLevel[];
  /** Things set by hand, so a reader knows which levels were not earned. */
  notes: { at: number; text: string }[];
}

export const emptyPlaytestLog = (): PlaytestLog => ({ dungeon: kHomeDungeon.id, playSeconds: 0, runSeconds: 0, runs: [], levels: [], notes: [] });

export function parsePlaytestLog(text: string | undefined): PlaytestLog {
  const d = emptyPlaytestLog();
  if (!text) return d;
  try {
    const o = JSON.parse(text) as Partial<PlaytestLog>;
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
    return {
      dungeon: dungeonById(String(o.dungeon)).id,
      playSeconds: num(o.playSeconds), runSeconds: num(o.runSeconds),
      runs: Array.isArray(o.runs) ? o.runs.filter((r) => r && Array.isArray(r.heroes)) : [],
      levels: Array.isArray(o.levels) ? o.levels.filter((l) => l && typeof l.hero === 'string') : [],
      notes: Array.isArray(o.notes) ? o.notes.filter((n) => n && typeof n.text === 'string') : [],
    };
  } catch {
    return d;
  }
}

/** Adds a finished expedition and the levels it gave (one line per level passed), and starts the next run's clock at zero. */
export function recordPlaytestRun(log: PlaytestLog, s: PlaytestSummary): void {
  log.runs.push({ dungeon: s.dungeon, victory: s.victory, floor: s.floor, xp: s.xp, heroes: s.heroes, seconds: log.runSeconds, at: log.playSeconds });
  for (const u of s.levelUps) {
    for (let level = u.from + 1; level <= u.to; ++level) log.levels.push({ hero: u.hero, level, at: log.playSeconds, run: log.runs.length, dungeon: s.dungeon });
  }
  log.runSeconds = 0;
}

export function playtestTime(seconds: number): string {
  const s = Math.floor(seconds), two = (n: number): string => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** The log as text, to read or to paste to someone. */
export function playtestText(log: PlaytestLog, heroName: (id: string) => string): string {
  const lines = [`Playtest log. Time played ${playtestTime(log.playSeconds)}, ${log.runs.length} expeditions.`, '', 'Expeditions'];
  log.runs.forEach((r, i) => lines.push(`${i + 1}. ${dungeonById(r.dungeon).name}: ${r.victory ? 'won' : 'lost'} on floor ${r.floor}, ${playtestTime(r.seconds)}, ${Math.round(r.xp)} XP. ${r.heroes.map((h) => `${heroName(h.id)} ${h.level}`).join(', ')}`));
  lines.push('', 'Levels reached (time played)');
  for (const l of log.levels) lines.push(`${heroName(l.hero)} level ${l.level}: ${playtestTime(l.at)}, expedition ${l.run}, ${dungeonById(l.dungeon).name}`);
  if (log.notes.length) {
    lines.push('', 'Set by hand');
    for (const n of log.notes) lines.push(`${playtestTime(n.at)}: ${n.text}`);
  }
  return lines.join('\n');
}
