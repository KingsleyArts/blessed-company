// The pause menu's rules (director, Nov 29): five options, one tap or click selects, a second tap or Enter on the selected one runs it.
// Pure state, no drawing: the HUD draws it and feeds it the pointer and keys.

export type PauseAction = 'continue' | 'settings' | 'controls' | 'giveUp' | 'quit' | 'tuning';
export type PausePage = 'main' | 'settings' | 'controls' | 'tuning';

export interface PauseItem { action: PauseAction; label: string; help: string }

const kItems: PauseItem[] = [
  { action: 'continue', label: 'Continue', help: 'Close this menu and go back to the game.' },
  { action: 'settings', label: 'Settings', help: 'Change the music volume.' },
  { action: 'controls', label: 'Controls', help: 'See the keys and clicks the game uses.' },
  { action: 'giveUp', label: 'Give up', help: 'End this run now and see its results.' },
  { action: 'quit', label: 'Quit', help: 'Go back to the title screen. The run is saved and continues from its last safe point.' },
];
/** Testing builds only: the balance and display tuning panel used to open whenever the game paused. */
const kTuningItem: PauseItem = { action: 'tuning', label: 'Tuning', help: 'Testing build: change balance, sizes and the screen darkening.' };

export const kControlLines: [string, string][] = [
  ['1 - 4', 'Use the hero abilities, left to right'],
  ['Q, E, R', 'Divine Healing, Shield and Smite'],
  ['W A S D or arrows', 'Move to the next room through a door'],
  ['Click or tap', 'Pick a hero, press a button, aim an armed miracle'],
  ['Esc', 'Open or close this menu'],
  ['Up, Down, Enter', 'Move through this menu and run the selected option'],
];

export class PauseMenu {
  page: PausePage = 'main';
  selected = 0;
  constructor(private readonly testing: boolean) {}

  items(): PauseItem[] { return this.testing ? [...kItems, kTuningItem] : kItems; }

  /** The menu has just opened: the first option is selected. */
  open(): void { this.page = 'main'; this.selected = 0; }

  /** A tap or click on option `i`: the first selects it, a second on the selected one returns its action to run. */
  tap(i: number): PauseAction | undefined {
    if (this.page !== 'main' || i < 0 || i >= this.items().length) return undefined;
    if (this.selected !== i) { this.selected = i; return undefined; }
    return this.items()[i].action;
  }

  /** Enter: runs the selected option. On a sub page it goes back. */
  enter(): PauseAction | undefined {
    if (this.page !== 'main') { this.page = 'main'; return undefined; }
    return this.items()[this.selected].action;
  }

  move(d: number): void {
    if (this.page !== 'main') return;
    const n = this.items().length;
    this.selected = (this.selected + d + n) % n;
  }

  /** Esc, or a Back button: up from a sub page; from the main page it closes the menu (returns 'continue'). */
  back(): PauseAction | undefined {
    if (this.page !== 'main') { this.page = 'main'; return undefined; }
    return 'continue';
  }

  /** Runs an action that opens a page here; returns true when it did. The rest (continue, give up, quit) belong to the game. */
  go(a: PauseAction): boolean {
    if (a === 'settings' || a === 'controls' || a === 'tuning') { this.page = a; return true; }
    return false;
  }
}
