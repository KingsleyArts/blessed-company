// The side tabs (director, Dec 9 and 19): handles on the right edge, under the combat meter's, that open and close the unit panel
// (drawn on the canvas by the HUD) on the adventurers or, in the laboratory, the enemies. It uses the meter's handle style (.mv-handle, injected by MeterView). DOM calls only.

const kSvg = 'http://www.w3.org/2000/svg';
/** Head and shoulders on a 24x24 grid. */
const kHeroIcon = ['M12 3a4.5 4.5 0 110 9 4.5 4.5 0 010-9z', 'M3.5 21c0-4.4 3.8-7.5 8.5-7.5s8.5 3.1 8.5 7.5z'];
/** A horned head. */
export const kEnemyIcon = ['M2 3c1 5 3 6 5 6.500L7 8c-2-.500-3.500-2-5-5zM22 3c-1.500 3-3 4.500-5 5v1.500c2-.500 4-1.500 5-6.500z', 'M12 6a7 7 0 017 7c0 5-4 8-7 8s-7-3-7-8a7 7 0 017-7z'];

export class HeroTabView {
  private box: HTMLDivElement | undefined;
  private handle: HTMLButtonElement | undefined;
  private shownOpen: boolean | undefined;

  constructor(private readonly root: HTMLElement, private readonly toggle: () => void, private readonly label = 'Adventurers',
    private readonly icon: readonly string[] = kHeroIcon, private readonly panel = 'adventurer') {}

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
      for (const d of this.icon) {
        const p = document.createElementNS(kSvg, 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', '#e8c877');
        s.appendChild(p);
      }
      const word = document.createElement('span');
      word.textContent = this.label;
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
      this.handle.title = `${open ? 'Close' : 'Open'} the ${this.panel} panel`;
    }
  }
}
