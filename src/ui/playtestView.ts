// The development playtest's panel (developer builds, ?playtest=1): pick the dungeon, set the party's level, and read the log of
// expeditions and of when each level was reached. DOM only; it shows on the Company Office, on the playtest's own save slots.
import { dungeonById, kDungeons } from '../core/dungeon';
import { testStartOf } from '../core/testStart';
import { kLevelCapBase, kLevelCapPromoted } from '../core/heroLevel';
import { playtestText, playtestTime, type PlaytestLog } from '../core/playtestLog';
import { kPromotionFee, kPromotionLevel, pathsOf } from '../core/promotion';

export interface PlaytestState {
  log: PlaytestLog;
  party: { id: string; name: string; level: number; path: string }[];
  training: boolean;
  faith: number;
}
export interface PlaytestActions {
  state: () => PlaytestState;
  pickDungeon: (id: string) => void;
  setLevel: (level: number, paths: Record<string, string>) => void;
  skipTraining: () => void;
  testStart: (dungeon: string) => void;
  giveFaith: (amount: number) => void;
  clearLog: () => void;
  heroName: (id: string) => string;
  exit: () => void;
}

const kCss = `
.pt{position:absolute;right:10px;top:10px;z-index:65;pointer-events:auto;font:13px system-ui,sans-serif;color:#eee;display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-height:calc(100% - 20px)}
.pt button,.pt select,.pt input{font:600 13px system-ui,sans-serif;color:#eee;background:#242424;border:1px solid #555;border-radius:6px;padding:7px 10px}
.pt button{cursor:pointer}.pt-toggle{border-color:#4d8ef7!important}
.pt-body{width:min(420px,calc(100vw - 20px));overflow:auto;background:rgba(20,20,20,.97);border:1px solid #4d8ef7;border-radius:8px;padding:12px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px}
.pt h3{margin:6px 0 0;font-size:13px}.pt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pt-row>span{flex:1}
.pt table{border-collapse:collapse;width:100%;font-size:12px}.pt td,.pt th{text-align:left;padding:2px 6px 2px 0;vertical-align:top}
.pt .hint{font-size:12px;color:#bbb}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
function button(text: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(); });
  return b;
}

export class PlaytestView {
  private box: HTMLDivElement | undefined;
  private shown = '';
  private open = false;
  private level = 1;
  private paths: Record<string, string> = {};

  constructor(private readonly root: HTMLElement, private readonly actions: PlaytestActions) {
    const style = el('style');
    style.textContent = kCss;
    document.head.appendChild(style);
  }

  /** Called every frame; rebuilds only when something it shows changed. */
  sync(on: boolean): void {
    if (!on) {
      this.box?.remove();
      this.box = undefined;
      this.shown = '';
      this.paths = {};   // picks not applied are dropped: the next time may be another save
      return;
    }
    const s = this.actions.state();
    const key = JSON.stringify([this.open, s.log.dungeon, s.log.runs.length, s.log.notes.length, s.party, s.training, s.faith]);
    if (key === this.shown && this.box) {
      const heading = this.box.querySelector('.pt-log');
      const text = `Log (time played ${playtestTime(s.log.playSeconds)})`;
      if (heading && heading.textContent !== text) heading.textContent = text;
      return;
    }
    this.shown = key;
    const scroll = this.box?.querySelector('.pt-body')?.scrollTop ?? 0;
    this.box?.remove();
    this.box = this.build(s);
    this.root.appendChild(this.box);
    const body = this.box.querySelector('.pt-body');
    if (body) body.scrollTop = scroll;
  }

  private build(s: PlaytestState): HTMLDivElement {
    const box = el('div', 'pt');
    box.appendChild(button(`Playtest: ${dungeonById(s.log.dungeon).name} ${this.open ? '▲' : '▼'}`, () => { this.open = !this.open; this.shown = ''; }, 'pt-toggle'));
    if (!this.open) return box;
    const body = el('div', 'pt-body');
    body.appendChild(el('div', 'hint', 'These save slots are only for playtesting. Your game saves are not touched.'));

    body.appendChild(el('h3', '', 'Next expedition'));
    const dungeon = el('select');
    dungeon.setAttribute('aria-label', 'Dungeon');
    kDungeons.forEach((d, i) => dungeon.appendChild(new Option(`${i + 1}. ${d.name}`, d.id, false, d.id === s.log.dungeon)));
    dungeon.addEventListener('change', () => this.actions.pickDungeon(dungeon.value));
    body.appendChild(dungeon);
    if (s.training) body.appendChild(button('Skip Training', () => this.actions.skipTraining()));
    for (const d of kDungeons.filter((x) => testStartOf(x.id).length > 0)) {
      body.appendChild(button(`Test start: ${d.name}`, () => {
        if (!window.confirm(`Replace this playtest party with the ready-made one for ${d.name}?`)) return;
        this.paths = {};
        this.actions.testStart(d.id);
      }));
    }

    body.appendChild(el('h3', '', 'Start at a level'));
    const top = el('div', 'pt-row');
    const level = el('input');
    level.type = 'number';
    level.min = '1';
    level.max = String(kLevelCapPromoted);
    level.value = String(this.level);
    level.style.width = '70px';
    level.setAttribute('aria-label', 'Party level');
    level.addEventListener('input', () => { this.level = Math.min(kLevelCapPromoted, Math.max(1, Math.trunc(Number(level.value)) || 1)); });
    top.append(level, button('Set party to this level', () => {
      // What the lists show is what is applied, changed by hand or not.
      const paths = Object.fromEntries(s.party.map((h) => [h.id, this.paths[h.id] ?? h.path]));
      this.paths = {};
      this.shown = '';
      this.actions.setLevel(this.level, paths);
    }));
    body.appendChild(top);
    for (const h of s.party) {
      const row = el('div', 'pt-row');
      const path = el('select');
      path.setAttribute('aria-label', `${h.name} advanced class`);
      path.appendChild(new Option('Basic class', ''));
      const picked = this.paths[h.id] ?? h.path;
      for (const a of pathsOf(h.id)) path.appendChild(new Option(a.name, a.id, false, a.id === picked));
      path.addEventListener('change', () => { this.paths[h.id] = path.value; });
      row.append(el('span', '', `${h.name}, level ${h.level}`), path);
      body.appendChild(row);
    }
    body.appendChild(el('div', 'hint', `The advanced class applies from level ${kPromotionLevel}; above level ${kLevelCapBase} a hero left basic takes its first one.`));
    const faith = el('div', 'pt-row');
    faith.append(el('span', '', `Guild Marks: ${s.faith}`), ...(kPromotionFee > 0 ? [button(`Add ${kPromotionFee} (one promotion)`, () => this.actions.giveFaith(kPromotionFee))] : []));
    body.appendChild(faith);

    body.appendChild(el('h3', 'pt-log', `Log (time played ${playtestTime(s.log.playSeconds)})`));
    if (s.log.runs.length === 0) body.appendChild(el('div', 'hint', 'No expedition finished yet.'));
    else {
      const table = el('table');
      const head = el('tr');
      for (const t of ['#', 'Dungeon', 'Floor', 'Time', 'XP', 'Levels']) head.appendChild(el('th', '', t));
      table.appendChild(head);
      s.log.runs.forEach((r, i) => {
        const tr = el('tr');
        for (const t of [String(i + 1), dungeonById(r.dungeon).name, `${r.floor}${r.victory ? ' won' : ''}`, playtestTime(r.seconds), String(Math.round(r.xp)), r.heroes.map((h) => h.level).join(' / ')]) tr.appendChild(el('td', '', t));
        table.appendChild(tr);
      });
      body.appendChild(table);
    }
    const tools = el('div', 'pt-row');
    const copy = button('Copy log', () => {
      const text = playtestText(s.log, this.actions.heroName);
      const fallback = (): void => { window.prompt('Copy the log', text); };
      if (navigator.clipboard) void navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; }, fallback);
      else fallback();
    });
    tools.append(copy, button('Clear log', () => { if (window.confirm('Clear this playtest log?')) this.actions.clearLog(); }), button('Leave playtest', () => this.actions.exit()));
    body.appendChild(tools);
    box.appendChild(body);
    return box;
  }
}
