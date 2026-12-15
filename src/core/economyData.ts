// Economy values (economy review, director Dec 15): gold, gems, shop prices and Faith costs, read from data/EconomyData.csv. The fallbacks are
// the values the game had in code before the move, so a missing row changes nothing. Pure rules code.
import { EconomyData } from '../data/generated';

const rows = EconomyData as readonly Record<string, unknown>[];
const cell = (key: string): string | undefined => {
  const r = rows.find((x) => String(x.Key) === key);
  return r === undefined ? undefined : String(r.Value);
};

/** A number from the economy sheet, or `fallback` when the row is missing or not a number. */
export function econNum(key: string, fallback: number): number {
  const c = cell(key);
  const v = c === undefined || c.trim() === '' ? NaN : Number(c);
  return Number.isFinite(v) ? v : fallback;
}

/** A `|`-separated list of numbers from the economy sheet, or `fallback` when the row is missing, any entry is not a number, or (with
 *  `sameLength`) the list is not as long as the fallback. */
export function econList(key: string, fallback: readonly number[], sameLength = false): number[] {
  const c = cell(key);
  const v = c === undefined || c.trim() === '' ? [] : c.split('|').map((s) => Number(s.trim()));
  const ok = v.length > 0 && v.every(Number.isFinite) && (!sameLength || v.length === fallback.length);
  return ok ? v : [...fallback];
}
