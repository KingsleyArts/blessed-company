// Combat meter panel (director, Dec 9): a tab on the right edge of the room view. It starts closed; opened, it lists each hero with a bar
// and a number for the chosen stat, with four tabs along the bottom: damage dealt, damage taken, healing and kills. Numbers update during
// a fight and stay on the last fight until the next one starts. The damage and healing bars are split into a coloured segment per
// source, named on hover. Built with DOM calls only, never innerHTML with game text.
import { kMeterSources, type CombatMeter, type MeterSource, type MeterStat } from '../core/combatMeter';
import type { Area } from './overlay';

const kCss = `
.mv-box { position: fixed; z-index: 6; display: flex; align-items: flex-start; font-family: Georgia, "Times New Roman", serif; pointer-events: none; }
.mv-handle { pointer-events: auto; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 0.35em; padding: 0.6em 0.3em;
  margin-top: 0.6em; color: #e8c877; background: rgba(40, 32, 56, 0.95); border: 2px solid #6d6180; border-right: 0; border-radius: 6px 0 0 6px;
  box-shadow: -2px 3px 10px rgba(0, 0, 0, 0.45); font-size: clamp(10px, 1.6vh, 13px); touch-action: manipulation; }
.mv-handle span { writing-mode: vertical-rl; transform: rotate(180deg); letter-spacing: 0.08em; }
.mv-handle svg { width: 1.5em; height: 1.5em; }
.mv-panel { pointer-events: auto; display: flex; flex-direction: column; box-sizing: border-box; width: clamp(180px, 22vw, 240px); background: #3a3247; border: 2px solid #6d6180; border-right: 0;
  border-radius: 8px 0 0 8px; box-shadow: -3px 4px 14px rgba(0, 0, 0, 0.5); color: #f4efe4; font-size: clamp(11px, 1.8vh, 14px); }
.mv-head { display: flex; justify-content: space-between; align-items: baseline; padding: 0.45em 0.6em 0.2em; color: #e8c877; }
.mv-head small { color: #b9aec8; font-size: 0.8em; }
.mv-list { padding: 0.2em 0.5em 0.4em; display: flex; flex-direction: column; gap: 0.35em; }
.mv-row { display: flex; align-items: center; gap: 0.45em; }
.mv-face { width: 2.4em; height: 2.4em; flex: none; border: 2px solid #5a5068; border-radius: 6px; background: #2a2433; object-fit: cover; }
.mv-face.top { border-color: #7fae6e; }
.mv-bar { position: relative; flex: 1; height: 1.25em; background: #2a2433; border-radius: 2px; overflow: hidden; }
.mv-fill { position: absolute; left: 0; top: 0; bottom: 0; display: flex; }
.mv-seg { flex: 1 1 0; min-width: 0; height: 100%; }
.mv-seg:hover { filter: brightness(1.35); }
.mv-tip { position: fixed; z-index: 7; pointer-events: none; white-space: nowrap; padding: 0.3em 0.55em; background: #201b2a; color: #f4efe4;
  border: 1px solid #e8c877; border-radius: 4px; font: clamp(11px, 1.8vh, 14px) Georgia, "Times New Roman", serif; }
.mv-num { position: absolute; inset: 0; pointer-events: none; display: flex; align-items: center; justify-content: center; font-weight: bold; color: #fff;
  text-shadow: 1px 0 #000, -1px 0 #000, 0 1px #000, 0 -1px #000; font-variant-numeric: tabular-nums; }
.mv-list, .mv-empty { flex: 1 0 auto; }
.mv-empty { padding: 0.8em 0.6em; color: #b9aec8; font-style: italic; text-align: center; }
.mv-tabs { display: flex; border-top: 2px solid #6d6180; }
.mv-tab { flex: 1; display: flex; justify-content: center; padding: 0.35em 0; cursor: pointer; background: #2e2839; border: 0;
  border-right: 2px solid #4a4058; touch-action: manipulation; }
.mv-tab:last-child { border-right: 0; border-bottom-left-radius: 0; }
.mv-tab:first-child { border-bottom-left-radius: 6px; }
.mv-tab.on { background: #4e4462; }
.mv-tab svg { width: 1.5em; height: 1.5em; }
`;

interface StatInfo { stat: MeterStat; label: string; color: string; icon: string[]; iconColor: string }
/** Icon shapes: SVG path data on a 24x24 grid. */
const kStats: readonly StatInfo[] = [
  { stat: 'dealt', label: 'Damage dealt', color: '#d0683c', iconColor: '#e0e4ea',
    icon: ['M20 2h2v2L11 15l-2-2z', 'M6 13l5 5-1.5 1.5-1.2-1.2L5 21.6 2.4 19l3.3-3.3-1.2-1.2z'] },
  { stat: 'taken', label: 'Damage taken', color: '#4f86c6', iconColor: '#4f86c6', icon: ['M12 2l8 3v6c0 5.2-3.4 9.4-8 11-4.6-1.6-8-5.8-8-11V5z'] },
  { stat: 'healing', label: 'Healing', color: '#4fae5a', iconColor: '#4fae5a', icon: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'] },
  { stat: 'kills', label: 'Kills', color: '#9a96a2', iconColor: '#a8a4b0',
    icon: ['M12 2c5 0 8.5 3.4 8.5 8 0 2.6-1.2 4.4-3 5.5V19h-3v-2h-1v2h-3v-2h-1v2h-3v-3.5C4.7 14.4 3.5 12.6 3.5 10c0-4.6 3.5-8 8.5-8zM8.5 9a2 2 0 100 4 2 2 0 000-4zm7 0a2 2 0 100 4 2 2 0 000-4z'] },
];
const kMeterIcon = ['M3 20h18v2H3z', 'M5 11h3v8H5z', 'M10.5 5h3v14h-3z', 'M16 8h3v11h-3z'];

/** A segment's name and colour. */
const kSources: Record<MeterSource, { label: string; color: string }> = {
  basic: { label: 'Basic attack', color: '#d0683c' },
  ability: { label: 'Ability', color: '#8a63d2' },
  passive: { label: 'Passive', color: '#c99a2e' },
  summon: { label: 'Summons', color: '#3f9e9a' },
  essence: { label: 'Essences and Sigils', color: '#c5528b' },
  thorns: { label: 'Reflected damage', color: '#8d8a96' },
  lifesteal: { label: 'Lifesteal', color: '#b23f4a' },
  regen: { label: 'Health regeneration', color: '#3f7a52' },
  shield: { label: 'Damage absorbed', color: '#5b8fd6' },
  potion: { label: 'Potion', color: '#2f9fb8' },
  blessing: { label: 'Blessing', color: '#d9b34a' },
};
/** Healing reads green where damage reads orange: a healer's own heals get their own shades. */
const kHealColors: Partial<Record<MeterSource, string>> = { basic: '#4fae5a', ability: '#8fcf5f' };

const kHealLabels: Partial<Record<MeterSource, string>> = { basic: 'Basic heal' };

const kSvg = 'http://www.w3.org/2000/svg';
function icon(paths: string[], color: string): SVGSVGElement {
  const s = document.createElementNS(kSvg, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  for (const d of paths) {
    const p = document.createElementNS(kSvg, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', color);
    p.setAttribute('fill-rule', 'evenodd');
    s.appendChild(p);
  }
  return s;
}

function fmt(v: number, stat: MeterStat): string {
  if (stat === 'kills') return String(v);
  const n = Math.round(v);
  return n >= 100000 ? `${Math.round(n / 1000)}k` : n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export class MeterView {
  private box: HTMLDivElement | undefined;
  private open = false;
  private stat: MeterStat = 'dealt';
  /** What the panel's elements were built for (open state, tab, hero count); only a change here rebuilds them. */
  private builtKey = '';
  /** The meter version last written into those elements. */
  private filled = -1;
  private when: HTMLElement | undefined;
  private handle: HTMLButtonElement | undefined;
  private slots: { face: HTMLImageElement; fill: HTMLDivElement; num: HTMLDivElement }[] = [];
  private tip: HTMLDivElement | undefined;
  /** The segment under the pointer, so the tip follows live numbers. */
  private hovered: { seg: HTMLElement; x: number; y: number } | undefined;

  /** `onOpen` runs when the player opens the meter (RunScene closes the hero panel then: one side panel at a time). */
  constructor(private readonly root: HTMLElement, private readonly meter: CombatMeter, private readonly nameOf: (hero: string) => string,
    private readonly onOpen: () => void = () => undefined, private readonly artOf: (hero: string) => string = (hero) => hero) {
    const s = document.createElement('style');
    s.textContent = kCss;
    document.head.appendChild(s);
  }

  /** Called every frame: places the tab against `rightX` (the room's right edge, or the hero panel's left edge while it is open), near the
   *  top of `area`; rebuilds only when the tab, open state or hero count changed. */
  sync(visible: boolean, area: Area, rightX = area.x + area.w): void {
    if (!visible) { this.drop(); return; }
    if (!this.box) {
      this.box = document.createElement('div');
      this.box.className = 'mv-box';
      this.root.appendChild(this.box);
      this.builtKey = '';
    }
    this.box.style.right = `${Math.max(0, window.innerWidth - rightX)}px`;
    this.box.style.top = `${area.y + Math.round(area.h * 0.12)}px`;
    // Elements are rebuilt only when the layout changes; live numbers are written into them in place, so a button is never swapped out
    // from under a press during a fight.
    const key = `${this.open}|${this.stat}|${this.meter.hasData() ? this.meter.rowsBy(this.stat).length : -1}`;
    if (key !== this.builtKey) { this.builtKey = key; this.build(this.box); this.filled = -1; }
    if (this.open && this.filled !== this.meter.getVersion()) { this.filled = this.meter.getVersion(); this.fill(); }
  }

  /** Writes the current totals into the built rows, highest first. */
  private fill(): void {
    if (this.when) this.when.textContent = !this.meter.hasData() ? '' : this.meter.isLive() ? 'this fight' : 'last fight';
    const rows = this.meter.rowsBy(this.stat);
    const top = Math.max(0, ...rows.map((r) => r[this.stat]));
    rows.forEach((r, i) => {
      const el = this.slots[i];
      if (!el) return;
      const v = r[this.stat];
      const src = `${import.meta.env.BASE_URL}assets/heroes/${this.artOf(r.hero).toLowerCase()}_face.webp`;
      if (el.face.getAttribute('src') !== src) { el.face.setAttribute('src', src); el.face.alt = el.face.title = this.nameOf(r.hero); }
      el.face.classList.toggle('top', i === 0 && v > 0);
      el.fill.style.width = `${top > 0 ? (100 * v) / top : 0}%`;
      el.num.textContent = fmt(v, this.stat);
      this.fillSegments(el.fill, this.stat === 'dealt' ? r.dealtParts : this.stat === 'healing' ? r.healingParts : undefined);
    });
    this.showTip();
  }

  /** One segment per source that has a value, each as wide as its share. The elements are kept, so a hover survives live updates. */
  private fillSegments(fill: HTMLDivElement, parts: Partial<Record<MeterSource, number>> | undefined): void {
    if (!parts) return;
    for (const id of kMeterSources) {
      let seg = fill.querySelector<HTMLElement>(`[data-source="${id}"]`);
      const v = parts[id] ?? 0;
      if (!seg) {
        if (v <= 0) continue;
        seg = document.createElement('div');
        seg.className = 'mv-seg';
        seg.dataset.source = id;
        seg.style.background = (this.stat === 'healing' ? kHealColors[id] : undefined) ?? kSources[id].color;
        const at = (ev: PointerEvent): void => { this.hovered = { seg: ev.currentTarget as HTMLElement, x: ev.clientX, y: ev.clientY }; this.showTip(); };
        seg.addEventListener('pointerenter', at);
        seg.addEventListener('pointermove', at);
        seg.addEventListener('pointerdown', at);
        seg.addEventListener('pointerleave', () => { this.hovered = undefined; this.showTip(); });
        const later = [...fill.children].find((c) => kMeterSources.indexOf((c as HTMLElement).dataset.source as typeof id) > kMeterSources.indexOf(id));
        fill.insertBefore(seg, later ?? null);
      }
      seg.style.flexGrow = String(v);
      seg.dataset.value = String(v);
    }
  }

  private showTip(): void {
    const h = this.hovered;
    if (!h || !h.seg.isConnected || !(Number(h.seg.dataset.value) > 0)) { this.hovered = undefined; this.tip?.remove(); this.tip = undefined; return; }
    if (!this.tip) { this.tip = document.createElement('div'); this.tip.className = 'mv-tip'; this.root.appendChild(this.tip); }
    const id = h.seg.dataset.source as MeterSource;
    this.tip.textContent = `${(this.stat === 'healing' ? kHealLabels[id] : undefined) ?? kSources[id].label}: ${fmt(Number(h.seg.dataset.value), this.stat)}`;
    this.tip.style.left = `${Math.max(0, h.x - this.tip.offsetWidth - 12)}px`;
    this.tip.style.top = `${Math.max(0, h.y - this.tip.offsetHeight - 6)}px`;
  }

  private build(box: HTMLDivElement): void {
    box.replaceChildren();
    this.slots = [];
    this.hovered = undefined;
    this.showTip();
    this.when = undefined;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'mv-handle';
    handle.title = this.open ? 'Close the combat meter' : 'Open the combat meter';
    handle.appendChild(icon(kMeterIcon, '#e8c877'));
    const word = document.createElement('span');
    word.textContent = 'Meter';
    handle.appendChild(word);
    handle.addEventListener('click', (ev) => { ev.stopPropagation(); this.setOpen(!this.open); if (this.open) this.onOpen(); });
    this.handle = handle;
    box.appendChild(handle);
    if (!this.open) return;

    const info = kStats.find((s) => s.stat === this.stat)!;
    const panel = document.createElement('div');
    panel.className = 'mv-panel';
    panel.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    const head = document.createElement('div');
    head.className = 'mv-head';
    const title = document.createElement('span');
    title.textContent = info.label;
    const when = document.createElement('small');
    this.when = when;
    head.append(title, when);
    panel.appendChild(head);

    if (!this.meter.hasData()) {
      const empty = document.createElement('div');
      empty.className = 'mv-empty';
      empty.textContent = 'Do combat things and get combat numbers here.';
      panel.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'mv-list';
      for (let i = 0; i < this.meter.rowsBy(this.stat).length; i++) {
        const row = document.createElement('div');
        row.className = 'mv-row';
        const face = document.createElement('img');
        face.className = 'mv-face';
        const bar = document.createElement('div');
        bar.className = 'mv-bar';
        const fill = document.createElement('div');
        fill.className = 'mv-fill';
        if (this.stat === 'taken' || this.stat === 'kills') fill.style.background = info.color;   // the others are drawn by their segments
        const num = document.createElement('div');
        num.className = 'mv-num';
        bar.append(fill, num);
        row.append(face, bar);
        list.appendChild(row);
        this.slots.push({ face, fill, num });
      }
      panel.appendChild(list);
    }

    const tabs = document.createElement('div');
    tabs.className = 'mv-tabs';
    for (const s of kStats) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = `mv-tab${s.stat === this.stat ? ' on' : ''}`;
      t.title = s.label;
      t.setAttribute('aria-label', s.label);
      t.appendChild(icon(s.icon, s.iconColor));
      t.addEventListener('click', (ev) => { ev.stopPropagation(); this.stat = s.stat; this.builtKey = ''; });
      tabs.appendChild(t);
    }
    panel.appendChild(tabs);
    box.appendChild(panel);
  }

  /** The open panel is never shorter than the side tabs: `bottom` is the screen y of the lowest tab's bottom edge. The stat buttons stay at
   *  the foot of the panel. */
  reachDownTo(bottom: number): void {
    const panel = this.box?.querySelector<HTMLElement>('.mv-panel');
    if (!panel) return;
    const h = `${Math.max(0, Math.ceil(bottom - panel.getBoundingClientRect().top))}px`;
    if (panel.style.minHeight !== h) panel.style.minHeight = h;
  }

  isOpen(): boolean { return this.open; }
  setOpen(open: boolean): void { if (open !== this.open) { this.open = open; this.builtKey = ''; } }

  /** Screen y just under the Meter handle (where the next side tab goes), or undefined while it is not shown. */
  handleBottom(): number | undefined {
    return this.box && this.handle ? this.handle.getBoundingClientRect().bottom : undefined;
  }

  /** Screen x of the Meter handle's right edge (the open panel's left edge), or undefined while it is not shown: the Heroes tab lines up there while the meter is open. */
  handleRight(): number | undefined {
    return this.box && this.handle ? this.handle.getBoundingClientRect().right : undefined;
  }

  private drop(): void {
    this.box?.remove();
    this.hovered = undefined;
    this.showTip();
    this.box = undefined;
    this.handle = undefined;
    this.builtKey = '';
  }
}
