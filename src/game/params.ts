// Query-string options for testing (the Unreal tol.* console variables): ?seed=N&floor=N&priest=1&boss=1&bossHp=1&bossDmg=1&mult=1.3&cast=0&test=1&reset=1&fps=30&dpr=1.5.
import { kDebugBuild } from './buildFlags';

export interface Params {
  seed: number;
  /** tol.NextRun start floor (1 = normal). */
  floor: number;
  priest: boolean;
  /** Testing build: start the run on floor 10 at the Goblin Champion with the debug loadout (src/core/debugLoadout.ts). */
  boss: boolean;
  /** Boss health and damage multipliers for that debug start. */
  bossHp: number;
  bossDmg: number;
  enemyMult: number;
  castTimes: boolean;
  /** Testing build: 10x speed step and the tuning menu while paused. On by default in debug builds, never on in the public build. */
  testing: boolean;
  /** Wipe the saved progress on load. */
  reset: boolean;
  /** Developer builds: the Gameplay Laboratory instead of the title screen; no save slot is read or written. */
  lab: boolean;
  /** Developer builds: the dungeon playtest, on save slots of its own. */
  playtest: boolean;
  /** Frame-rate cap: -1 automatic (30 on touch devices, uncapped on desktop), 0 uncapped, N a cap. */
  fps: number;
  /** Pixel-ratio cap: 0 automatic (1.5 on touch devices, 2 on desktop). */
  dpr: number;
}

/** `debug` false (the public build) reads only the performance caps, fps and dpr; everything else keeps its default. */
export function readParams(search: string, debug = kDebugBuild): Params {
  const q = new URLSearchParams(search);
  if (!debug) for (const k of [...q.keys()]) if (k !== 'fps' && k !== 'dpr') q.delete(k);
  const num = (k: string, def: number): number => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? v : def;
  };
  const flag = (k: string, def: boolean): boolean => (q.has(k) ? q.get(k) !== '0' && q.get(k) !== 'false' : def);
  return {
    seed: Math.max(0, Math.trunc(num('seed', 0))),
    floor: Math.max(1, Math.trunc(num('floor', 1))),
    priest: flag('priest', false),
    boss: flag('boss', false),
    bossHp: Math.max(0.01, num('bossHp', 1)),
    bossDmg: Math.max(0, num('bossDmg', 1)),
    enemyMult: Math.max(0.1, num('mult', 1.1)),
    castTimes: flag('cast', true),
    testing: flag('test', debug),
    reset: flag('reset', false),
    lab: flag('lab', false),
    playtest: flag('playtest', false) && !flag('lab', false),
    fps: Math.trunc(num('fps', -1)),
    dpr: Math.max(0, num('dpr', 0)),
  };
}
