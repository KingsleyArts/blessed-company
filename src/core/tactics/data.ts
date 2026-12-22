// Behaviors ("tactics" in code; `Behavior` already means a unit's role). One row of data/TacticData.csv each. No Phaser.
import { TacticData } from '../../data/generated';

/** What a behavior decides. Priority only counts between behaviors on the same channel. */
export type TacticChannel = 'target' | 'position' | 'ability' | 'healing' | 'signature';
export type TacticSide = 'hero' | 'enemy' | 'both';

export interface Tactic {
  id: string; name: string; text: string; icon: string;
  channels: TacticChannel[];
  side: TacticSide;
  /** Classes that may equip it; empty = any. */
  classes: string[];
  minRank: string;
  /** A condition and a selector by name (rules.ts). */
  trigger: string; triggerValue: number; selector: string;
  /** May break a target lock the moment `reassessWhen` turns true. */
  reassess: boolean;
  reassessWhen: string; reassessValue: number;
  /** A target is kept at least this long; a new one must beat it by `switchMargin`; a melee unit walks at most `maxWalk` hexes for it (0 = any). */
  commitSeconds: number; switchMargin: number; maxWalk: number;
  /** A positioning rule by name (positions.ts), and the most it may add to the share of a fight spent walking. */
  position: string; maxExtraWalk: number;
  /** A unit that has had nothing in reach this long gives its position up for the fight, so no fight can stall. */
  idleSeconds: number;
  /** An ability behavior's trigger: how many hexes apart the units counted may stand, and the longest a ready ability is held back. */
  triggerRadius: number; holdSeconds: number;
  /** A signature behavior: the signature whose trigger (and, with `selector`, target) it replaces; '' for every other behavior. */
  signature: string;
}

const list = (cell: string): string[] => cell.split('|').map((s) => s.trim()).filter((s) => s !== '');

export function loadTactics(rows: readonly Record<string, unknown>[]): Map<string, Tactic> {
  const out = new Map<string, Tactic>();
  for (const r of rows) {
    const cell = (k: string): string => String(r[k] ?? '').trim();
    const id = cell('Id');
    if (!id || cell('Disabled').toLowerCase() === 'true') continue;   // a row switched off stays in the data, to be fixed or removed later
    out.set(id, {
      id, name: cell('Name'), text: cell('Text'), icon: cell('Icon'),
      channels: list(cell('Channels')) as TacticChannel[],
      side: (cell('Side') || 'both') as TacticSide,
      classes: list(cell('Classes')), minRank: cell('MinRank'),
      trigger: cell('Trigger') || 'Always', triggerValue: Number(cell('TriggerValue')) || 0, selector: cell('Selector'),
      reassess: cell('Reassess').toLowerCase() === 'true',
      reassessWhen: cell('ReassessWhen'), reassessValue: Number(cell('ReassessValue')) || 0,
      commitSeconds: Number(cell('CommitSeconds')) || 0, switchMargin: Number(cell('SwitchMargin')) || 0, maxWalk: Number(cell('MaxWalk')) || 0,
      position: cell('Position'), maxExtraWalk: Number(cell('MaxExtraWalk')) || 0,
      idleSeconds: Number(cell('IdleSeconds')) || 0,
      triggerRadius: Number(cell('TriggerRadius')) || 0, holdSeconds: Number(cell('HoldSeconds')) || 0,
      signature: cell('Signature'),
    });
  }
  return out;
}

/** Behaviors switched off in the data. */
export const kDisabledTactics: ReadonlySet<string> = new Set((TacticData as readonly Record<string, unknown>[]).filter((r) => String(r.Disabled ?? '').trim().toLowerCase() === 'true').map((r) => String(r.Id)));
export const kTactics: ReadonlyMap<string, Tactic> = loadTactics(TacticData as readonly Record<string, unknown>[]);
