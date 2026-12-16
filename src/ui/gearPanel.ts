// The text of the found-gear panel (which class gets the piece), kept apart from the Phaser drawing so tests can pin it.
import type { PendingGear } from '../core/runFlow';
import { GearSlot } from '../core/temple';

/** The panel's title: a boss reward for every class, a bought piece, or a found one. `waiting` counts the pieces behind this one. */
export function gearPanelTitle(item: PendingGear, bonusPerLevel: number, waiting: number): string {
  const weapon = item.slot === GearSlot.Weapon;
  const more = waiting > 0 ? `  (${waiting} more waiting)` : '';
  if (item.party) return `Boss reward: every class's ${weapon ? 'weapon' : 'armor'} upgrades (each on its own chance). Tap to claim${more}`;
  return `${item.sure ? 'Bought' : 'Found'} ${weapon ? 'a weapon' : 'an armor'} upgrade (${weapon ? 'Damage' : 'Health'} +${Math.round(bonusPerLevel * 100)}%): which class gets it?${more}`;
}

/** The chance a piece lands for a hero: a bought piece is sure below the cap (director Dec 15), found gear rolls. */
export const gearPanelChance = (item: PendingGear, rolled: number): number => (item.sure && rolled > 0 ? 1 : rolled);
export const gearChanceText = (chance: number): string => (chance <= 0 ? 'at cap' : chance >= 1 ? '100%' : `${Math.max(1, Math.round(chance * 100))}%`);
