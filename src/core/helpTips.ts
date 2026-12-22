// How-to-play help (GDD "How-to-play help"): the Company Office panel text, the first-run tips and the rule for which tip shows.
// Pure rules code: no Phaser imports and no DOM. Draft wording; the director edits it later.

/** The Company Office how-to-play panel: 4 lines at most, each short enough not to wrap on a phone. */
export const kHowToPlayLines: readonly string[] = [
  'Pick your party (3 slots, 4 after Floor 3), then Begin Expedition.',
  'Heroes fight alone. You choose the rooms.',
  "Clear a room, pick a door, reach the crystal, Ascend.",
  'Spend Guild Marks here; hire heroes with letters. Clear floor 10 to win.',
];

export type TipId = 'party' | 'essence' | 'miracles' | 'crystal';

export const kTips: Record<TipId, { title: string; text: string }> = {
  party: { title: 'Choose your party', text: 'Pick a hero, then Add to Party. Three can go; clearing Floor 3 opens a fourth slot for good. Press Begin Expedition when you are ready.' },
  essence: { title: 'Essences', text: 'Pick 1 of 3. Essences change how your heroes fight, and last for this expedition only.' },
  miracles: { title: 'Buffs', text: 'The gauge fills as your party fights. Tap a buff to spend the gauge on it; it works on its own once bought.' },
  crystal: { title: 'Doors and crystal', text: 'Clear a room to open its doors, then pick a door (the marker shows the room beyond). There is no way back. The last room of the floor holds the crystal: clear it and press Ascend.' },
};

export const kTipIds = Object.keys(kTips) as TipId[];

/** What the player is looking at right now. */
export interface TipContext {
  /** 'heroes': the Company Office party screen. 'run': the expedition, unpaused. Anything else shows no tip. */
  screen: 'heroes' | 'run' | 'other';
  essencePick: boolean;
  miracleReady: boolean;
}

export class TipTracker {
  private readonly dismissed: Set<TipId>;
  /** A miracle has been ready once: its tip stays up until dismissed, even after the gauge is spent. */
  private miraclesReached = false;

  constructor(dismissed: readonly string[] = []) {
    this.dismissed = new Set(kTipIds.filter((id) => dismissed.includes(id)));
  }

  /** The tip to show, if any. One at a time: an open Essence pick first, then miracles, then the crystal and rooms. */
  current(c: TipContext): TipId | undefined {
    if (c.screen === 'heroes') return this.open('party');
    if (c.screen !== 'run') return undefined;
    if (c.miracleReady) this.miraclesReached = true;
    return (c.essencePick ? this.open('essence') : undefined)
      ?? (this.miraclesReached ? this.open('miracles') : undefined)
      ?? this.open('crystal');
  }

  dismiss(id: TipId): void { this.dismissed.add(id); }

  dismissedIds(): TipId[] { return [...this.dismissed]; }

  private open(id: TipId): TipId | undefined { return this.dismissed.has(id) ? undefined : id; }
}
