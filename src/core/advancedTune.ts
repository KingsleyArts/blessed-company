// Tuning values of the advanced classes built Dec 16 (Stormcaller, Sharpshooter, Trapper, Duelist), read from data/AdvancedTuneData.csv.
// The fallbacks are the values after the Dec 16 balance pass, so a missing row changes nothing. Pure rules code.
import { AdvancedTuneData } from '../data/generated';

const rows = AdvancedTuneData as readonly Record<string, unknown>[];
const num = (key: string, fallback: number): number => {
  const r = rows.find((x) => String(x.Key) === key);
  const v = r === undefined || String(r.Value).trim() === '' ? NaN : Number(r.Value);
  return Number.isFinite(v) ? v : fallback;
};

export const ADV = {
  arcJumps: num('ArcJumps', 3), arcJumpHexes: num('ArcJumpHexes', 2), arcFalloff: num('ArcFalloff', 0.75),
  shockSeconds: num('ShockSeconds', 4), shockBonus: num('ShockBonus', 0.1),
  aimedShotCast: num('AimedShotCast', 1), longSightHexes: num('LongSightHexes', 1), longSightPerHex: num('LongSightPerHex', 0.08),
  trapMax: num('TrapMax', 2), trapSlow: num('TrapSlow', 0.4), trapSlowSeconds: num('TrapSlowSeconds', 3), corneredBonus: num('CorneredBonus', 0.25),
  parrySeconds: num('ParrySeconds', 4), parryCut: num('ParryCut', 0.5), parryBonus: num('ParryBonus', 0.4),
};
