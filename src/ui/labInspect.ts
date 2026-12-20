// The laboratory's inspection panel: click any unit to see its numbers, abilities and behaviors (behavior plan, step 2b). DOM only.
import type { UnitSheet } from '../core/unitSheet';
import { kTactics } from '../core/tactics/data';

const kStyle = `
.lab-inspect{position:absolute;right:52px;top:112px;z-index:41;width:270px;max-height:calc(100% - 230px);overflow-y:auto;color-scheme:dark;background:#161616f2;border:1px solid #555;border-radius:8px;padding:10px 12px;color:#eee;font:13px system-ui,sans-serif;pointer-events:auto}
.lab-inspect .head{display:flex;gap:10px;align-items:center}.lab-inspect canvas.face{width:64px;height:64px;background:#000;border:1px solid #555;border-radius:6px}
.lab-inspect canvas.icon{width:28px;height:28px;flex:none}.lab-inspect h3{margin:0;font-size:15px}.lab-inspect h4{margin:10px 0 4px;font-size:12px;color:#e8c877;text-transform:uppercase}
.lab-inspect .stats{display:grid;grid-template-columns:auto auto;gap:2px 10px;margin-top:8px}.lab-inspect .hint{color:#aaa;font-size:12px}
.lab-inspect .tactic{display:flex;gap:8px;align-items:flex-start;margin-bottom:6px}.lab-inspect select{width:100%;margin-top:4px;background:#242424;color:#eee;border:1px solid #444;border-radius:6px;padding:6px}
.lab-inspect .close{margin-left:auto;align-self:flex-start;background:none;border:0;color:#aaa;font-size:18px;cursor:pointer}`;

export interface InspectHooks {
  /** Draws the unit's sprite, or a behavior's icon, into the canvas; false while the sprite is not on screen yet. */
  face(canvas: HTMLCanvasElement, unit: number): boolean;
  icon(canvas: HTMLCanvasElement, icon: string): void;
  /** Equips a behavior (or '' for none) on an enemy; the preparation restarts with it. */
  pick(key: string, tactic: string): void;
  close(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class LabInspectView {
  private box: HTMLDivElement | undefined;
  private shown = '';
  private health: HTMLElement | undefined;
  /** A portrait still to be drawn (the sprites of a fight just restarted appear a frame later). */
  private face: { canvas: HTMLCanvasElement; unit: number } | undefined;

  constructor(private readonly root: HTMLElement, private readonly hooks: InspectHooks) {
    document.head.appendChild(el('style', '', kStyle));
  }

  /** Called every frame: rebuilds only when something other than health changed (a rebuild mid-click would lose the click). `canPick`: behaviors are changed during preparation. */
  sync(sheet: UnitSheet | undefined, canPick: boolean): void {
    const now = sheet ? JSON.stringify([{ ...sheet, hp: 0 }, canPick]) : '';
    const health = sheet ? `${sheet.hp} / ${sheet.maxHp}` : '';
    if (now === this.shown) {
      if (this.health && this.health.textContent !== health) this.health.textContent = health;
      if (this.face && this.hooks.face(this.face.canvas, this.face.unit)) this.face = undefined;
      return;
    }
    this.health = undefined;
    this.face = undefined;
    this.shown = now;
    const scroll = this.box?.scrollTop ?? 0;
    this.box?.remove();
    this.box = undefined;
    if (!sheet) return;
    const box = el('div', 'lab-inspect');
    for (const type of ['pointerdown', 'wheel']) box.addEventListener(type, (e) => e.stopPropagation());
    const head = el('div', 'head');
    const face = el('canvas', 'face');
    face.width = face.height = 128;
    if (!this.hooks.face(face, sheet.id)) this.face = { canvas: face, unit: sheet.id };
    const title = el('div');
    title.append(el('h3', '', sheet.name), el('div', 'hint', `${sheet.enemy ? 'Enemy' : 'Adventurer'} · ${sheet.classification}`), el('div', 'hint', sheet.level));
    const close = el('button', 'close', '×');
    close.title = 'Close';
    close.addEventListener('click', () => this.hooks.close());
    head.append(face, title, close);
    const stats = el('div', 'stats');
    const n = (v: number): string => String(Math.round(v * 100) / 100);
    for (const [label, value] of [['Health', health], ['Attack damage', n(sheet.damage)], ['Attack speed', n(sheet.attackSpeed)],
      ['Range', `${sheet.rangeHexes} ${sheet.rangeHexes === 1 ? 'hex' : 'hexes'}`], ['Movement speed', n(sheet.moveSpeed)]] as const) {
      const shownValue = el('span', '', value);
      if (label === 'Health') this.health = shownValue;
      stats.append(el('span', 'hint', label), shownValue);
    }
    box.append(head, stats, el('h4', '', 'Abilities'));
    for (const s of sheet.skills) {
      const row = el('div');
      row.append(el('div', '', `${s.name} (${s.kind})`), el('div', 'hint', s.text));
      box.appendChild(row);
    }
    box.appendChild(el('h4', '', 'Behaviors'));
    if (sheet.behaviors.length === 0) {
      box.appendChild(el('div', 'hint', sheet.enemy ? 'Default: goes for the nearest hero and keeps that target until it dies.' : 'Default combat AI. Hero behaviors come in step 3.'));
    }
    for (const t of sheet.behaviors) {
      const row = el('div', 'tactic');
      const icon = el('canvas', 'icon');
      icon.width = icon.height = 56;
      this.hooks.icon(icon, t.icon);
      const words = el('div');
      words.append(el('div', '', t.name), el('div', 'hint', t.text), el('div', 'hint', 'Checked when it picks a new target; it keeps that target until it dies.'));
      row.append(icon, words);
      box.appendChild(row);
    }
    if (sheet.enemy) {
      const pick = el('select');
      pick.appendChild(new Option('Default (nearest hero)', ''));
      for (const t of kTactics.values()) if (t.side !== 'hero') pick.appendChild(new Option(t.name, t.id, false, sheet.behaviors[0]?.id === t.id));
      pick.disabled = !canPick;
      pick.addEventListener('change', () => this.hooks.pick(sheet.key, pick.value));
      box.append(pick, el('div', 'hint', canPick ? 'Changing it restarts the preparation with your heroes where they are.' : 'Behaviors can be changed during preparation.'));
    }
    this.box = box;
    this.root.appendChild(box);
    box.scrollTop = scroll;
  }
}
