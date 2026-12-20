// Where a positioning behavior lets a unit step. Pure: hexes and flags in, a yes/no per hex out. No Phaser.
import { hexDistance, type Hex } from '../hexGrid';

export interface PositionUnit {
  hex: Hex; healer: boolean; archer: boolean;
  /** Fights next to its target. */
  melee: boolean;
  /** Its target is within its reach now. */
  inReach: boolean;
}
/** Whether the unit may step onto a hex. */
export type StepLimit = (hex: Hex) => boolean;
export type PositionRule = (self: PositionUnit, allies: readonly PositionUnit[], foes: readonly PositionUnit[], value: number,
  healerException: boolean) => StepLimit | undefined;

const nearest = (from: Hex, units: readonly PositionUnit[]): number => units.reduce((d, u) => Math.min(d, hexDistance(from, u.hex)), Infinity);
/** Within `value` hexes of one of `wards`; a unit that is already further away may only come closer. */
function within(self: PositionUnit, wards: readonly PositionUnit[], value: number): StepLimit | undefined {
  if (wards.length === 0) return undefined;
  const now = nearest(self.hex, wards);
  return (h) => (now <= value ? nearest(h, wards) <= value : nearest(h, wards) < now);
}

export const kPositionRules: Readonly<Record<string, PositionRule>> = {
  // Wait while melee enemies within `value` hexes are still on their way; once one has arrived, or none is coming, move freely.
  // With the exception on, there is no waiting while an enemy healer lives. Who to attack is unchanged.
  HoldLine: (self, _allies, foes, value, healerException) => {
    if (healerException && foes.some((f) => f.healer)) return undefined;
    const melee = foes.filter((f) => f.melee);
    const coming = melee.some((f) => !f.inReach && hexDistance(self.hex, f.hex) <= value);
    return coming && !melee.some((f) => f.inReach) ? () => false : undefined;
  },
  StayNear: (self, allies, _foes, value) => within(self, allies, value),
  // The ward is a healer, or an archer when there is no healer.
  BesideWard: (self, allies, _foes, value) => {
    const healers = allies.filter((a) => a.healer);
    return within(self, healers.length ? healers : allies.filter((a) => a.archer), value);
  },
};
