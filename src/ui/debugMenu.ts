// The debug menu (dev server only; the web build never creates it). A strip of tabs, one panel each. New tabs are added to kTabs as the beta
// phases land. Rooms is first: how many main rooms every floor has. Side rooms come on top, and a change applies from the next floor built.
import { defaultFloorSize, kFloorSizeHigh, kFloorSizeLow, normalizeFloorSize, type FloorSize } from '../core/floorGenerator';

export interface FloorSizeDebug {
  get: () => FloorSize;
  set: (s: FloorSize) => void;
  /** Skips ahead to test promotion (RunManager.debugPromotionReady); returns the heroes now ready, -1 when refused. Absent where it cannot apply. */
  promotionReady?: () => number;
}
export interface DebugMenuHandles { floorSize: FloorSizeDebug }

function node<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.style.cssText = css;
  n.textContent = text;
  return n;
}

const kBtn = 'width:40px;height:40px;font:inherit;font-size:1.2em;color:#fbf3df;background:rgba(60,38,20,.9);border:1px solid #e8c877;border-radius:6px;cursor:pointer;touch-action:manipulation';

/** One value for every floor: the four stored size fields are all set to it. */
export const roomsPerFloorOf = (s: FloorSize): number => s.min;
export const floorSizeForRooms = (n: number): FloorSize => {
  const v = Math.min(kFloorSizeHigh, Math.max(kFloorSizeLow, Math.trunc(n)));
  return normalizeFloorSize({ min: v, max: v, tutorialMin: v, tutorialMax: v });
};

function roomsTab(h: DebugMenuHandles): HTMLElement {
  const panel = node('div', 'display:flex;flex-direction:column;gap:8px');
  panel.dataset.debugTab = 'rooms';
  let rooms = roomsPerFloorOf(h.floorSize.get());
  panel.appendChild(node('div', '', 'Rooms per floor (main rooms)'));
  const line = node('div', 'display:flex;align-items:center;gap:8px');
  const value = node('span', 'min-width:2em;text-align:center;font-weight:bold;font-size:1.2em');
  value.dataset.debug = 'roomsValue';
  const set = (n: number): void => {
    const size = floorSizeForRooms(n);
    rooms = roomsPerFloorOf(size);
    h.floorSize.set(size);
    value.textContent = String(rooms);
  };
  const button = (text: string, d: number, label: string): HTMLButtonElement => {
    const b = node('button', kBtn, text);
    b.type = 'button';
    b.dataset.rooms = String(d);
    b.setAttribute('aria-label', label);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); set(rooms + d); });
    return b;
  };
  line.append(button('-', -1, 'Fewer rooms per floor'), value, button('+', 1, 'More rooms per floor'));
  panel.appendChild(line);
  panel.appendChild(node('div', 'opacity:.8;font-size:.9em', 'Applies from the next floor built. Side rooms come on top. Elite and Shop rooms are optional.'));
  const reset = node('button', `${kBtn};width:auto;height:36px;padding:0 12px;font-size:1em;align-self:flex-start`, 'Reset to 8');
  reset.type = 'button';
  reset.dataset.rooms = 'reset';
  reset.addEventListener('click', (ev) => { ev.stopPropagation(); set(roomsPerFloorOf(defaultFloorSize())); });
  panel.appendChild(reset);
  value.textContent = String(rooms);
  return panel;
}

// The menu is rebuilt whenever the screen redraws (the skip-ahead itself causes a redraw): the open tab and the last result are kept here.
let openTab = 'rooms';
let promotionNote = '';

function heroesTab(h: DebugMenuHandles): HTMLElement {
  const panel = node('div', 'display:flex;flex-direction:column;gap:8px');
  panel.dataset.debugTab = 'heroes';
  panel.appendChild(node('div', '', 'Skip ahead to test promotion'));
  const note = node('div', 'opacity:.8;font-size:.9em', 'Ends Training, adds every character to the company, raises every unpromoted hero to level 10, opens the fourth party slot and gives enough Guild Marks to promote them all. Changes this save for good.');
  const result = node('div', 'font-weight:bold;min-height:1.2em');
  result.dataset.debug = 'promotionResult';
  result.textContent = promotionNote;
  const go = node('button', `${kBtn};width:auto;height:36px;padding:0 12px;font-size:1em;align-self:flex-start`, 'Unlock all, ready to promote');
  go.type = 'button';
  go.dataset.debug = 'promotionReady';
  go.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const n = h.floorSize.promotionReady ? h.floorSize.promotionReady() : -1;
    promotionNote = n < 0 ? 'Not now: finish or leave the expedition first.' : `Done: ${n} heroes are ready to promote. Open the Heroes screen.`;
    result.textContent = promotionNote;
  });
  panel.append(note, go, result);
  return panel;
}

const kTabs: { id: string; label: string; build: (h: DebugMenuHandles) => HTMLElement; when?: (h: DebugMenuHandles) => boolean }[] = [
  { id: 'rooms', label: 'Rooms', build: roomsTab },
];

export function buildDebugMenu(h: DebugMenuHandles): HTMLElement {
  const box = node('div', 'display:flex;flex-direction:column;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid rgba(232,200,119,.45);font-size:.9em');
  box.dataset.debug = 'menu';
  box.appendChild(node('div', 'font-style:italic;color:#e8c877', 'Debug menu'));
  if (h.floorSize.promotionReady) box.appendChild(heroesTab(h));   // always in view, not behind a tab (director Dec 16: the button was missed)
  const strip = node('div', 'display:flex;gap:6px');
  const body = node('div', '');
  const tabButtons = new Map<string, HTMLButtonElement>();
  const show = (id: string): void => {
    const tab = kTabs.find((t) => t.id === id && (!t.when || t.when(h))) ?? kTabs[0];
    openTab = tab.id;
    body.replaceChildren(tab.build(h));
    for (const [k, b] of tabButtons) b.style.background = k === tab.id ? 'rgba(160,110,40,.95)' : 'rgba(60,38,20,.9)';
  };
  for (const t of kTabs) {
    if (t.when && !t.when(h)) continue;
    const b = node('button', `${kBtn};width:auto;height:34px;padding:0 12px;font-size:1em`, t.label);
    b.type = 'button';
    b.dataset.tab = t.id;
    b.addEventListener('click', (ev) => { ev.stopPropagation(); show(t.id); });
    tabButtons.set(t.id, b);
    strip.appendChild(b);
  }
  box.append(strip, body);
  show(openTab);
  return box;
}
