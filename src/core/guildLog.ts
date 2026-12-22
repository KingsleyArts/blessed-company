// The Archive's record of past expeditions, newest first, kept in the meta save as short text entries:
// "dungeon;floor;won;rank-up lines joined by ~;requests met joined by ~". Pure rules code: no Phaser imports.
import type { MetaSave } from './metaSave';

export const kLogKept = 12;
export interface LogEntry { dungeon: string; floor: number; victory: boolean; rankUps: string[]; requests: string[] }

const clean = (s: string): string => s.replace(/[|;~\n\r]/g, ' ');
const list = (s: string | undefined): string[] => (s ? s.split('~').filter((x) => x !== '') : []);

export function addLogEntry(m: MetaSave, e: LogEntry): void {
  const text = [clean(e.dungeon), e.floor, e.victory ? 1 : 0, e.rankUps.map(clean).join('~'), e.requests.map(clean).join('~')].join(';');
  m.log = [text, ...m.log].slice(0, kLogKept);
}

export function readLog(m: MetaSave): LogEntry[] {
  return m.log.flatMap((t) => {
    const [dungeon, floor, won, ups, met] = t.split(';');
    const n = Number(floor);
    return dungeon && Number.isFinite(n) ? [{ dungeon, floor: n, victory: won === '1', rankUps: list(ups), requests: list(met) }] : [];
  });
}
