// The Heroes side tab (director, Dec 9): a handle on the right edge, under the combat meter's, that opens and closes the hero panel
// (drawn on the canvas by the HUD). It uses the meter's handle style (.mv-handle, injected by MeterView). DOM calls only.

const kSvg = 'http://www.w3.org/2000/svg';
/** Head and shoulders on a 24x24 grid. */
const kHeroIcon = ['M12 3a4.5 4.5 0 110 9 4.5 4.5 0 010-9z', 'M3.5 21c0-4.4 3.8-7.5 8.5-7.5s8.5 3.1 8.5 7.5z'];

export class HeroTabView {
  private box: HTMLDivElement | undefined;
  private handle: HTMLButtonElement | undefined;
  private shownOpen: boolean | undefined;

  constructor(private readonly root: HTMLElement, private readonly toggle: () => void) {}

  /** Screen y of the tab's bottom edge, or undefined while it is not shown. */
  bottom(): number | undefined { return this.handle?.getBoundingClientRect().bottom; }

  /** Called every frame: the handle's right edge sits at `rightX`, its top at `top` (screen px). */
  sync(visible: boolean, rightX: number, top: number, open: boolean): void {
    if (!visible) { this.box?.remove(); this.box = undefined; this.handle = undefined; this.shownOpen = undefined; return; }
    if (!this.box) {
      this.box = document.createElement('div');
      this.box.className = 'mv-box';
      const h = document.createElement('button');
      h.type = 'button';
      h.className = 'mv-handle';
      h.style.marginTop = '0';
      const s = document.createElementNS(kSvg, 'svg');
      s.setAttribute('viewBox', '0 0 24 24');
      for (const d of kHeroIcon) {
        const p = document.createElementNS(kSvg, 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', '#e8c877');
        s.appendChild(p);
      }
      const word = document.createElement('span');
      word.textContent = 'Adventurers';
      h.append(s, word);
      h.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      h.addEventListener('click', (ev) => { ev.stopPropagation(); this.toggle(); });
      this.box.appendChild(h);
      this.handle = h;
      this.root.appendChild(this.box);
    }
    this.box.style.right = `${Math.max(0, window.innerWidth - rightX)}px`;
    this.box.style.top = `${Math.round(top)}px`;
    if (open !== this.shownOpen && this.handle) {
      this.shownOpen = open;
      this.handle.title = open ? 'Close the adventurer panel' : 'Open the adventurer panel';
    }
  }
}
