// Gameplay Laboratory screen (developer builds only): the configuration page, the in-fight bar with retry and result, and the
// title screen's way in. DOM only; the fight itself is the game's own (RunManager.startLab).
import { kBasicClasses, kCharacters, characterById } from '../core/characters';
import { dungeonById, dungeonCast, kDungeons } from '../core/dungeon';
import { kLevelCapBase, kLevelCapPromoted } from '../core/heroLevel';
import { pathsOf } from '../core/promotion';
import { levelOfUnlock } from '../core/rank';
import { signaturesOf } from '../core/signature';
import { kLabEntries, nextLabTest, defaultLabConfig, kLabEncounters, kLabMaxFloor, labFloor, kLabMinHeroes, normalizeLab, kLabMaxTactics, toggleTactic, moveTactic, labPaths, labSignatureIds, type LabConfig, type LabCurrency, type LabFeatures } from '../core/labConfig';
import { kEnemyDamageGrowth, kEnemyFloorGrowth } from '../core/combatSim';
import type { LabNumber, LabNumberRow } from '../core/labNumbers';
import type { LabFizzles, LabResult } from '../core/runManager';
import type { LabReport } from '../core/labMetrics';
import { kTactics } from '../core/tactics/data';

const kConfigKey = 'blessed-company.lab';   // not a save slot

export interface LabActions {
  start: (c: LabConfig) => void;
  /** Ends the test fight and shows the configuration page again. */
  stop: () => void;
  /** Leaves the laboratory for the normal game. */
  exit: () => void;
  /** The shipped numbers of this configuration's heroes and enemies. */
  numbers: (c: LabConfig) => LabNumberRow[];
  /** An enemy's shown name. */
  enemyName: (id: string) => string;
  /** Writes changed numbers into the game's data files (development server only); says what went in and what could not. */
  saveBaseline: (numbers: Record<string, number>, castTimes: Record<string, number>) => Promise<BaselineReply>;
}
export interface BaselineReply { saved: string[]; done: string[]; skipped: { key: string; why: string }[] }
const kReportKey = 'blessed-company.lab.baselineReport';   // shown once after the data reloads under the page

const kCss = `
.lab{position:absolute;inset:0;z-index:60;display:flex;flex-direction:column;pointer-events:auto;background:#161616;color:#eee;font:14px system-ui,sans-serif;box-sizing:border-box}
.lab-top{padding:12px 16px 8px;border-bottom:1px solid #333;display:flex;flex-direction:column;gap:10px}.lab-body{flex:1;min-height:0;overflow:auto;padding:4px 16px 16px}
.lab-foot{border-top:1px solid #333;padding:10px 16px;background:#1c1c1c}
.lab h1{font-size:20px;margin:0}.lab h2{font-size:15px;margin:16px 0 8px}
.lab-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.lab-cols{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}.lab-cols>div{flex:1 1 320px}
.lab button,.lab-bar button{font:600 13px system-ui,sans-serif;color:#eee;background:#242424;border:1px solid #444;border-radius:6px;padding:9px 12px;cursor:pointer}
.lab button.on{border-color:#4d8ef7;background:#1d2a40}.lab button.go{border-color:#4d8ef7;background:#1c3560}
.lab button:disabled{opacity:.4;cursor:default}
.lab fieldset{border:1px solid #333;border-radius:8px;margin:0 0 8px;padding:6px 10px}
.lab legend{font-weight:700;padding:0 4px}
.lab label.sw{display:flex;justify-content:space-between;gap:8px;padding:6px 0}.lab label.off{opacity:.4}
.lab .lab-row.off span{opacity:.4}
.lab select,.lab input[type=number]{font:inherit;color:#eee;background:#222;border:1px solid #444;border-radius:6px;padding:7px;max-width:100%}
.lab .field{display:flex;flex-direction:column;gap:4px;margin-bottom:8px;font-size:12px;color:#bbb}
.lab table{border-collapse:collapse;width:100%;max-width:1200px}.lab td .lab-row{flex-wrap:nowrap}.lab th,.lab td{text-align:left;padding:4px 8px 4px 0;vertical-align:top}
.lab td input[type=number]{width:64px}.lab input.changed{border-color:#e8b04a;background:#33280f}
.lab .hint{font-size:12px;color:#bbb}
.lab-row{display:flex;gap:6px}.lab-bar .lab-row{flex-wrap:nowrap;gap:4px}.lab-bar .lab-row button{flex:auto;padding:5px 2px;font-size:12px;white-space:nowrap}
.lab-bar{position:absolute;left:8px;top:112px;z-index:40;width:356px;max-height:calc(100% - 230px);overflow-y:auto;color-scheme:dark;display:flex;flex-direction:column;gap:6px;pointer-events:auto;color:#eee;font:13px system-ui,sans-serif}
.lab-bar .lab-entry{align-items:center;flex-wrap:nowrap;gap:5px}.lab-bar .lab-entry button{flex:none;padding:6px}.lab-entry label{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;cursor:pointer;background:rgba(20,20,20,.92);border:1px solid #444;border-radius:6px;padding:1px 0;flex:1}.lab-entry input{margin:0}
.lab-bar .lab-result{padding:3px 8px}
.lab-result{background:rgba(20,20,20,.92);border:1px solid #444;border-radius:6px;padding:8px;line-height:1.5}
.lab-enter{position:absolute;right:10px;bottom:10px;z-index:60;pointer-events:auto;font:600 13px system-ui,sans-serif;color:#eee;background:rgba(20,20,20,.85);border:1px solid #4d8ef7;border-radius:6px;padding:9px 14px;cursor:pointer}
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
  b.addEventListener('click', onClick);
  return b;
}

/** The tabs of the page. */
const kTabs = [['fight', 'Test fight'], ['features', 'Features'], ['behaviors', 'Behaviors'], ['numbers', 'Numbers']] as const;
type LabTab = typeof kTabs[number][0];

/** The layer groups of the page. A key is a switch that works; a name alone is not built yet. */
const kGroups: [string, (string | [keyof LabFeatures, string])[]][] = [
  ['Tactical preparation', [['positioning', 'Positioning'], ['extraRow', '4th placement row (North and South)'], ['intents', 'Intent lines'], ['wagers', 'Wagers'], 'Formation relationships', 'Encounter objectives']],
  ['Behaviors', [['heroTactics', 'Adventurer behaviors'], ['enemyTactics', 'Enemy behaviors'], ['movementTactics', 'Positioning behaviors'], ['slots', 'Behavior priority slots'], ['holdHealerException', 'Hold the front: no waiting while an enemy healer lives'], ['reassess', 'Switch targets mid-fight'],
    ['heroLines', 'Adventurer lines in combat'], ['enemyLines', 'Enemy lines in combat']]],
  ['Build construction', ['Essences', 'Temporary equipment', 'Recurring shop', 'Reserve heroes', 'Configurable Essences']],
  ['Expedition', [['buffs', 'Buffs'], 'Persistent health', 'Persistent cooldowns', 'Branching rooms', 'Recovery and potions', 'Enemy scaling']],
  ['Permanent progression', ['XP and levelling', 'Permanent gear and Sigils', 'Recruitment and Sanctum', 'Vows']],
];

/** The measurements of the fight just ended: a few lines a hero, then the enemies together. */
function measurements(m: LabReport): HTMLElement {
  const n = (v: number): string => String(Math.round(v));
  const pc = (v: number): string => `${Math.round(v * 100)}%`;
  const lines = m.heroes.map((h) => `${characterById(h.name)?.Name ?? h.name}\ndealt ${n(h.dealt)}, taken ${n(h.taken)}, healed ${n(h.healing)}\nkills ${h.kills}, target changes ${h.switches}, walking ${pc(h.moving)}`);
  lines.push(`Enemies\ntarget changes ${m.enemySwitches}, walking ${pc(m.enemyMoving)}`);
  const box = el('div', 'lab-result', `Measurements\n${lines.join('\n')}`);
  box.style.whiteSpace = 'pre-line';
  box.title = 'Target changes: times a unit left a target that was still alive. Walking: share of its time alive spent moving.';
  return box;
}

function select(options: [string, string][], value: string, onPick: (v: string) => void): HTMLSelectElement {
  const s = el('select');
  for (const [v, t] of options) s.appendChild(new Option(t, v, false, v === value));
  s.addEventListener('change', () => onPick(s.value));
  return s;
}

/** The game's currencies (director, Dec 19): a switch each for the top bar of a test fight. Every system that spends one is off. */
const kCurrencies: [LabCurrency, string, string][] = [
  ['gold', 'Gold', 'This expedition only. From rooms with a gold reward; the gold goblin sells weapon and armor upgrades and Sigils for it. Gold kept becomes Guild Marks.'],
  ['gems', 'Gems', 'This expedition only. From won fights and chests; the gold goblin sells Essences, rank ups, perks and potions for them.'],
  ['faith', 'Guild Marks', 'Kept between expeditions. Spent in the Guild Hall on the Sanctum and on promotions.'],
  ['renown', 'Renown', 'Earned from rooms, Elites, floors and bosses. Turns into recruitment letters.'],
  ['permits', 'Letters', 'Spent in the Guild Hall to recruit heroes.'],
];

/** Enemy growth per floor in percent, as this configuration fights it. */
function growthOf(c: LabConfig, key: 'healthPerFloor' | 'damagePerFloor'): number {
  const shipped = key === 'healthPerFloor' ? kEnemyFloorGrowth : kEnemyDamageGrowth;
  return c[key] ?? Math.round((shipped - 1) * 10000) / 100;
}

export class LabView {
  private config: LabConfig = load();
  private page: HTMLDivElement | undefined;
  private tab: LabTab = 'fight';
  private bar: HTMLDivElement | undefined;
  private fizzleBox: HTMLDivElement | undefined;
  private fizzleText = '';
  private enter: HTMLButtonElement | undefined;
  /** The numbers table: replaced on its own when the level changes, so a click elsewhere on the page is not lost. */
  private numberBox: HTMLElement | undefined;

  constructor(private readonly root: HTMLElement, private readonly actions: LabActions) {
    const style = el('style');
    style.textContent = kCss;
    document.head.appendChild(style);
  }

  /** True while the configuration page covers the game. */
  isOpen(): boolean { return !!this.page; }

  /** The title screen's button into the laboratory. */
  showEntry(on: boolean, onClick: () => void): void {
    if (on && !this.enter) {
      this.enter = button('Laboratory (dev)', onClick, 'lab-enter');
      this.root.appendChild(this.enter);
    } else if (!on && this.enter) {
      this.enter.remove();
      this.enter = undefined;
    }
  }

  open(): void {
    this.bar?.remove();
    this.bar = undefined;
    const old = this.page?.querySelector<HTMLElement>('.lab-body');
    const scroll = old && old.dataset.tab === this.tab ? old.scrollTop : 0;
    this.page?.remove();
    this.page = this.build();
    this.root.appendChild(this.page);
    this.page.querySelector('.lab-body')!.scrollTop = scroll;
  }

  /** The bar beside the fight; `result` adds how it ended. */
  showBar(result?: LabResult): void {
    this.page?.remove();
    this.page = undefined;
    this.bar?.remove();
    const bar = el('div', 'lab-bar');
    const row = el('div', 'lab-row');
    row.append(
      button('Retry same seed', () => this.run()),
      button('Back to laboratory', () => { this.actions.stop(); this.open(); }),
    );
    // New seed and the side the adventurers come in from (director, Dec 19): one box is ticked at a time.
    const seeds = el('div', 'lab-row lab-entry');
    seeds.appendChild(button('New seed', () => {
      this.config = nextLabTest(this.config, Math.random);
      if (this.config.randomBehaviors) this.config = { ...this.config, ...this.randomized() };   // after the encounter, so it is the new enemies
      this.run();
    }));
    for (const side of kLabEntries) {
      const label = el('label', '', side[0].toUpperCase() + side.slice(1));
      const box = el('input');
      box.type = 'checkbox';
      box.checked = this.config.entry === side;
      box.addEventListener('change', () => {
        if (this.config.entry === side) { box.checked = true; return; }
        this.config.entry = side;
        this.run();
      });
      label.prepend(box);
      seeds.appendChild(label);
    }
    bar.append(row, seeds);
    const enc = kLabEncounters.find((e) => e.id === this.config.encounter)!;
    const info = el('div', 'lab-result');
    const onNewSeed = (key: 'randomEncounter' | 'randomBehaviors', label: string, hint: string): HTMLElement => {
      const row = el('label', '', label);
      row.style.display = 'block';
      row.title = hint;
      const check = el('input');
      check.type = 'checkbox';
      check.checked = this.config[key];
      check.addEventListener('change', () => { this.config[key] = check.checked; save(this.config); });
      row.prepend(check);
      return row;
    };
    info.append(el('div', '', `${enc.name}, floor ${labFloor(this.config)}. Seed ${this.config.seed}`),
      onNewSeed('randomEncounter', 'Random encounter', 'New seed also picks a different encounter'),
      onNewSeed('randomBehaviors', 'Random behaviors', 'New seed also gives every enemy a random behavior'));
    if (result) {
      const line = (t: string): void => { info.appendChild(el('div', '', t)); };
      line(`${result.won ? 'Won' : result.timedOut ? 'Timed out' : 'Lost'} in ${result.seconds.toFixed(1)} s`);
      for (const h of result.heroes) line(`${characterById(h.name)?.Name ?? h.name}: ${h.hp} / ${h.maxHp}`);
      if (!result.won) line(`Enemies left: ${result.enemiesLeft}`);
    }
    bar.appendChild(info);
    if (result?.metrics) bar.appendChild(measurements(result.metrics));
    this.fizzleBox = el('div', 'lab-result');
    this.fizzleBox.style.whiteSpace = 'pre-line';
    this.fizzleBox.hidden = true;
    this.fizzleText = '';
    bar.appendChild(this.fizzleBox);
    this.bar = bar;
    this.root.appendChild(bar);
  }

  /** Called every frame while a test fight is on screen; writes only when a count changed. */
  showFizzles(rows: LabFizzles[]): void {
    const box = this.fizzleBox;
    if (!box || !this.bar) return;
    const lines = rows.map((r) => `${r.name}${r.enemy ? ' (enemy)' : ''}: ${r.fizzled} fizzled, ${r.lost} lost`);
    const text = lines.length ? `Wasted casts\n${lines.join('\n')}` : '';
    if (text === this.fizzleText) return;
    this.fizzleText = text;
    box.textContent = text;
    box.hidden = text === '';
    box.title = 'Fizzled: the cast finished with nothing left to hit or heal. Lost: the target died while the bolt was flying.';
  }

  private run(): void {
    this.config = normalizeLab(this.config);
    save(this.config);
    this.actions.start(this.config);
    this.showBar();
  }

  private change(over: Partial<LabConfig>): void {
    this.config = normalizeLab({ ...this.config, ...over });
    save(this.config);
    this.open();
  }

  private refreshNumbers(): void {
    if (!this.numberBox) return;   // the Numbers tab builds them afresh when opened
    const next = this.numbersSection();
    this.numberBox.replaceWith(next);
    this.numberBox = next;
  }

  /** Writes every changed number the data can hold into data/*.csv; the lab then forgets those changes, so Reset numbers goes back to
   *  them. What the data cannot hold stays changed, and the report says so. */
  private async setBaseline(status: HTMLElement, from: HTMLButtonElement): Promise<void> {
    const numbers = Object.fromEntries(Object.entries(this.config.numbers).filter(([k]) => k !== 'size:all'));
    const castTimes = Object.fromEntries(Object.entries(this.config.castTimes).filter(([k]) => k !== 'all'));
    const count = Object.keys(numbers).length + Object.keys(castTimes).length;
    const say = (text: string): void => { status.textContent = text; status.style.display = 'block'; };
    if (count === 0) { say('Nothing has changed.'); return; }
    if (!window.confirm(`Write the ${count} changed number${count === 1 ? '' : 's'} into data/*.csv as the new baseline? The game and the tests use them too, and Reset numbers will go back to them. (The files are in git, so it can be undone.)`)) return;
    say('Writing...');
    from.disabled = true;
    try {
      const r = await this.actions.saveBaseline(numbers, castTimes);
      const rest = (from: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(from).filter(([k]) => !r.done.includes(k)));
      this.config = normalizeLab({ ...this.config, numbers: { ...rest(this.config.numbers), ...(this.config.numbers['size:all'] !== undefined ? { 'size:all': this.config.numbers['size:all'] } : {}) }, castTimes: rest(this.config.castTimes) });
      save(this.config);
      try { localStorage.setItem(kReportKey, JSON.stringify(r)); } catch { /* the report is a courtesy */ }
      this.refreshNumbers();   // the page reloads by itself a moment later, with the new data
    } catch (e) {
      say(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      from.disabled = false;
    }
  }

  /** What the last "Set as baseline" did: shown until dismissed, since the page reloads under it. */
  private baselineReport(): HTMLElement[] {
    let r: BaselineReply | undefined;
    try { r = JSON.parse(localStorage.getItem(kReportKey) ?? 'null') as BaselineReply | null ?? undefined; } catch { r = undefined; }
    if (!r || !Array.isArray(r.saved)) return [];
    const box = el('div', 'lab-result');
    box.append(el('b', '', `Baseline set: ${r.saved.length} number${r.saved.length === 1 ? '' : 's'} written into data/*.csv.`));
    for (const line of r.saved) box.append(el('div', 'hint', line));
    if (r.skipped.length) {
      box.append(el('b', '', `${r.skipped.length} left as lab changes (the data cannot hold them yet):`));
      for (const k of r.skipped) box.append(el('div', 'hint', `${k.key}: ${k.why}`));
    }
    box.append(button('Dismiss', () => { try { localStorage.removeItem(kReportKey); } catch { /* ignore */ } box.remove(); }));
    return [box];
  }

  private numbersSection(): HTMLElement {
    const box = el('div');
    const rows = this.actions.numbers(this.config);
    box.append(el('h2', '', 'Numbers'), el('div', 'hint', 'Changes apply to test fights only. Changed fields are highlighted. Clear a field to put it back. Damage does not change healing or the Brute\'s Crushing Blow (a share of the target\'s health). Hero rows are classes: a change applies to every hero of that class. Each basic class is on the left with its advanced classes on the right; an advanced class has its own health, damage and ability, and shares its basic class\'s range and attack time (a Summoner heals through its spirits) (a basic class\'s health and damage apply to heroes below level 10 only, an advanced class\'s to heroes who fight as it). A healer casts Mend when an ally is below the "Heals below" share, and attacks when nobody is (100 heals any damage). Range is the reach of the basic attack, and of a healer\'s Mend; 1 is adjacent, 6 the most. Most abilities follow it too (Pinning Shot, Mana Burst and enemy swings among them); Execute keeps its own reach. Sprite size only changes how large a unit is drawn; a unit is drawn at its own size times the "all sprites" size. Cast times are seconds, 0 for instant. Damage cast and heal cast are a caster\'s basic attack and a healer\'s basic heal (a longer one hits or heals harder, so the amount per second stays about the same; these are at least 0.1). For the other units, the Shaman\'s heal included, they are the windup before the action: a longer one does not hit or heal harder, and one longer than the time between actions slows the unit down. Elites and bosses take longer than shown. Set as baseline writes the changed numbers into the game\'s data files (data/*.csv, development server only): the lab, the game and the tests then start from them, and Reset numbers goes back to them. What the data has no place for yet stays as a lab change.'));
    const allSizes = el('div', 'lab-row');
    box.appendChild(allSizes);
    const round = (v: number): number => Math.round(v * 100) / 100;
    // A number shown in two places (a shared cooldown or cast time): every field of it follows an edit to any of them.
    const fields = new Map<string, { field: HTMLInputElement; show: () => void }[]>();
    const store = (n: LabNumber): Record<string, number> => (n.seconds ? this.config.castTimes : this.config.numbers);
    const input = (n: LabNumber, label: string): HTMLInputElement => {
      const i = el('input');
      i.type = 'number';
      i.min = '0';
      i.step = 'any';
      i.setAttribute('aria-label', label);
      const show = (): void => {
        const mult = store(n)[n.key];
        i.value = String(round(n.seconds ? mult ?? n.value : n.value * (mult ?? 1)));
        i.classList.toggle('changed', mult !== undefined);
      };
      show();
      // As for the other number fields: no rebuild while typing.
      i.addEventListener('input', () => {
        if (n.seconds) {   // seconds as typed, 0 allowed
          if (i.value === '' || !(Number(i.value) >= 0)) return;
          const next = { ...this.config.castTimes, [n.key]: Number(i.value) };
          if (Math.abs(Number(i.value) - (n.key === 'all' ? 1 : round(n.value))) < 1e-9) delete next[n.key];
          this.config = normalizeLab({ ...this.config, castTimes: next });
          save(this.config);
          i.classList.toggle('changed', this.config.castTimes[n.key] !== undefined);
          for (const other of fields.get(n.key)!) if (other.field !== i) other.show();
          return;
        }
        const typed = Math.min(Number(i.value), n.max ?? Infinity);
        const v = n.whole && typed > 0 ? Math.max(1, Math.round(typed)) : typed;
        if (i.value === '' || !(v > 0) || !(n.value > 0)) return;
        this.config = normalizeLab({ ...this.config, numbers: { ...this.config.numbers, [n.key]: v / n.value } });
        save(this.config);
        i.classList.toggle('changed', this.config.numbers[n.key] !== undefined);
        for (const other of fields.get(n.key)!) if (other.field !== i) other.show();
      });
      i.addEventListener('blur', () => {
        if (i.value === '') {
          const rest = { ...store(n) };
          delete rest[n.key];
          this.config = { ...this.config, [n.seconds ? 'castTimes' : 'numbers']: rest };
          save(this.config);
        }
        for (const other of fields.get(n.key)!) other.show();
      });
      fields.set(n.key, [...(fields.get(n.key) ?? []), { field: i, show }]);
      return i;
    };
    allSizes.append(el('span', '', 'All sprites size'), input({ key: 'size:all', value: 1 }, 'All sprites size'),
      el('span', '', 'All cast times (×)'), input({ key: 'all', value: 1, seconds: true }, 'All cast times'));
    // A row's cells, in the order of `kinds`; a kind the row does not have is an empty cell.
    type Kind = 'health' | 'damage' | 'range' | 'healBelow' | 'size' | 'attackCast' | 'healCast' | 'cooldowns';
    const label: Record<Kind, string> = { health: 'Health', damage: 'Damage', range: 'Range (hexes)', healBelow: 'Heals below (% health)', size: 'Sprite size', attackCast: 'Damage cast (s)', healCast: 'Heal cast (s)', cooldowns: 'Ability: cooldown, cast (s)' };
    const what: Record<Kind, string> = { health: 'health', damage: 'damage', range: 'range', healBelow: 'heals below', size: 'sprite size', attackCast: 'damage cast', healCast: 'heal cast', cooldowns: '' };
    const cells = (tr: HTMLElement, r: LabNumberRow, kinds: readonly Kind[], rowspan = 1): void => {
      for (const k of kinds) {
        const td = el('td');
        if (rowspan > 1) td.rowSpan = rowspan;
        if (k === 'cooldowns') {
          for (const c of r.cooldowns) {
            const line = el('div', 'lab-row');
            line.append(input(c, `${r.name} ${c.ability} cooldown`));
            if (c.cast) line.append(input(c.cast, `${r.name} ${c.ability} cast time`));
            line.append(el('span', 'hint', c.ability));
            td.appendChild(line);
          }
        } else {
          const n = r[k];
          if (n) td.appendChild(input(n, `${r.name} ${what[k]}`));
        }
        tr.appendChild(td);
      }
    };
    const headCells = (tr: HTMLElement, first: string, kinds: readonly Kind[]): HTMLElement => { for (const t of [first, ...kinds.map((k) => label[k])]) tr.appendChild(el('th', '', t)); return tr; };
    const spacer = (cols: number): HTMLElement => { const tr = el('tr'); const td = el('td'); td.colSpan = cols; td.style.height = '16px'; tr.appendChild(td); return tr; };
    const nameCell = (text: string, rowspan = 1): HTMLElement => { const td = el('td', '', text); if (rowspan > 1) td.rowSpan = rowspan; return td; };

    // Adventurers: each basic class on the left, its advanced classes on the right, a gap between the sets of three.
    const basicKinds: Kind[] = ['health', 'damage', 'range', 'healBelow', 'size', 'attackCast', 'healCast', 'cooldowns'];
    const advKinds: Kind[] = ['health', 'damage', 'cooldowns'];
    const heroTable = el('table');
    heroTable.style.width = 'auto';
    const heroHead = headCells(el('tr'), 'Adventurer', basicKinds);
    heroHead.appendChild(el('th'));
    headCells(heroHead, 'Advanced class', advKinds);
    heroTable.appendChild(heroHead);
    const heroRows = rows.filter((r) => r.section === 'heroes');
    for (const b of heroRows.filter((r) => !r.advanced)) {
      const adv = heroRows.filter((r) => r.advanced && r.base === b.id);
      const span = Math.max(1, adv.length);
      const set = Array.from({ length: span }, () => el('tr'));
      set[0].appendChild(nameCell(b.name, span));
      cells(set[0], b, basicKinds, span);
      set[0].appendChild(nameCell('', span));   // the gap between the basic class and its advanced classes
      adv.forEach((a, i) => { set[i].appendChild(nameCell(a.name)); cells(set[i], a, advKinds); });
      for (const tr of set) heroTable.appendChild(tr);
      heroTable.appendChild(spacer(basicKinds.length + advKinds.length + 3));
    }
    // Enemies: a list for each dungeon, a gap between them.
    const enemyKinds: Kind[] = ['health', 'damage', 'range', 'size', 'attackCast', 'healCast', 'cooldowns'];
    const enemyTable = el('table');
    enemyTable.style.width = 'auto';
    enemyTable.appendChild(headCells(el('tr'), 'Enemy', enemyKinds));
    for (const d of kDungeons) {
      const list = rows.filter((r) => r.section === d.id);
      if (!list.length) continue;
      const title = el('tr');
      const th = el('th', '', d.name);
      th.colSpan = enemyKinds.length + 1;
      th.style.paddingTop = '10px';
      title.appendChild(th);
      enemyTable.appendChild(title);
      const shownNames = list.map((r) => this.actions.enemyName(r.name));
      for (const [i, r] of list.entries()) {
        const tr = el('tr');
        // Two rows that share a shown name (a flanker looks like the melee enemy) are told apart by their ids.
        const shown = shownNames.filter((n) => n === shownNames[i]).length > 1 ? `${shownNames[i]} [${r.name}]` : shownNames[i];
        tr.appendChild(nameCell(shown));
        cells(tr, r, enemyKinds);
        enemyTable.appendChild(tr);
      }
      enemyTable.appendChild(spacer(enemyKinds.length + 1));
    }
    const buttons = el('div', 'lab-row');
    buttons.style.marginTop = '8px';
    const copy = button('Copy changes', () => {
      const lines: string[] = [];
      for (const r of this.actions.numbers(this.config)) {
        const all: [string, LabNumber | undefined][] = [['health', r.health], ['damage', r.damage], ['range', r.range], ['heals below %', r.healBelow], ['sprite size', r.size], ['damage cast', r.attackCast], ['heal cast', r.healCast], ...r.cooldowns.map((c): [string, LabNumber] => [`${c.ability} cooldown`, c]),
          ...r.cooldowns.map((c): [string, LabNumber | undefined] => [`${c.ability} cast`, c.cast])];
        for (const [what, n] of all) {
          const set = n && (n.seconds ? this.config.castTimes : this.config.numbers)[n.key];
          if (n && set !== undefined) lines.push(`${r.name} ${what}: ${round(n.value)} -> ${round(n.seconds ? set : n.value * set)}`);
        }
      }
      const casts = this.config.castTimes.all;
      if (casts !== undefined) lines.push(`All cast times: x1 -> x${round(casts)}`);
      const all = this.config.numbers['size:all'];
      if (all !== undefined) lines.push(`All sprites size: 1 -> ${round(all)}`);
      const enc = kLabEncounters.find((e) => e.id === this.config.encounter)!;
      const text = `Laboratory numbers (${enc.name}, floor ${labFloor(this.config)}, hero level ${this.config.level}, enemies per floor: health ${growthOf(this.config, 'healthPerFloor')}%, damage ${growthOf(this.config, 'damagePerFloor')}%):\n${lines.join('\n') || 'no changes'}`;
      const fallback = (): void => { window.prompt('Copy these changes', text); };
      if (navigator.clipboard) void navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; }, fallback);
      else fallback();   // no clipboard over plain http (a phone on the local network)
    });
    // What the button says (or why it could not): a box of its own under the buttons, so that an answer is never missed.
    const status = el('div', 'lab-result');
    status.style.display = 'none';
    const baseline: HTMLButtonElement = button('Set as baseline', () => void this.setBaseline(status, baseline), 'go');
    buttons.append(copy, baseline,
      button('Reset numbers', () => this.change({ numbers: {}, castTimes: {} })));
    box.append(...this.baselineReport());
    box.append(el('h2', '', 'Adventurers'), heroTable, el('h2', '', 'Enemies by dungeon'), enemyTable, buttons, status);
    return box;
  }

  /** A behavior for each adventurer. It is kept by class, so it stays when the character changes. */
  private heroBehaviors(): HTMLElement {
    const c = this.config;
    const set = el('fieldset');
    set.appendChild(el('legend', '', 'Adventurer behaviors'));
    set.appendChild(el('div', 'hint', c.features.heroTactics ? `Up to ${kLabMaxTactics} for each class, highest priority first, here or during preparation. Where two disagree the higher one wins, so one that always applies blocks the targeting ones under it.` : 'Switched off. Picking one switches them on.'));
    const heroTactics = [...kTactics.values()].filter((t) => t.side !== 'enemy');
    const seen = new Set<string>();
    for (const h of c.heroes) {
      const cls = characterById(h.id)!.Class;
      if (seen.has(cls)) continue;
      seen.add(cls);
      const list = c.tactics[cls] ?? [];
      set.appendChild(el('div', '', kBasicClasses.find((k) => k.Class === cls)!.DisplayName));
      list.forEach((id, i) => {
        const line = el('div', c.features.slots || i === 0 ? 'lab-row' : 'lab-row off', '');
        const name = el('span', '', `${i + 1}. ${kTactics.get(id)?.name ?? id}`);
        name.style.flex = '1';
        const act = (text: string, title: string, on: boolean, next: () => string[]): HTMLButtonElement => {
          const b = el('button', '', text);
          b.title = title;
          b.disabled = !on;
          b.addEventListener('click', () => this.change(this.slots(cls, next())));
          return b;
        };
        line.append(name, act('↑', 'Higher priority', i > 0, () => moveTactic(list, id, -1)),
          act('↓', 'Lower priority', i < list.length - 1, () => moveTactic(list, id, 1)), act('✕', 'Remove', true, () => toggleTactic(list, id)));
        set.appendChild(line);
      });
      if (list.length < kLabMaxTactics) {
        // A signature behavior is offered only once a hero of this class has that signature.
        const chosen = labSignatureIds(c, cls);
        const rest = heroTactics.filter((t) => !list.includes(t.id) && (t.signature === '' || chosen.has(t.signature)));
        set.appendChild(select([['', list.length ? 'Add another behavior' : 'Default. Add a behavior'], ...rest.map((t): [string, string] => [t.id, t.name])], '', (id) => {
          if (id) this.change(this.slots(cls, toggleTactic(list, id)));
        }));
      }
    }
    const picked = new Set(Object.values(c.signatures));
    for (const t of heroTactics) if (t.signature === '' || picked.has(t.signature)) set.appendChild(el('div', 'hint', `${t.name}: ${t.text}`));
    return set;
  }

  /** A behavior for each enemy of the chosen encounter, its late wave included. */
  private enemyBehaviors(): HTMLElement {
    const c = this.config;
    const set = el('fieldset');
    set.appendChild(el('legend', '', 'Enemy behaviors'));
    set.appendChild(el('div', 'hint', c.features.enemyTactics ? 'Pick one for each enemy here, or click an enemy during preparation.' : 'Switched off. Picking one switches them on.'));
    const enemyTactics = [...kTactics.values()].filter((t) => t.side !== 'hero');
    const random = el('button', '', 'Randomize enemy behaviors');
    random.addEventListener('click', () => this.change(this.randomized()));
    set.appendChild(random);
    for (const [key, name, n] of this.enemyKeys()) {
      const row = el('label', 'sw', `${this.actions.enemyName(name)} ${n}`);
      row.appendChild(select([['', 'Default (nearest hero)'], ...enemyTactics.map((t): [string, string] => [t.id, t.name])], c.tactics[key]?.[0] ?? '', (id) => {
        this.change(this.equip(key, id));
      }));
      set.appendChild(row);
    }
    for (const t of enemyTactics) set.appendChild(el('div', 'hint', `${t.name}: ${t.text}`));
    return set;
  }

  private equip(key: string, id: string): Partial<LabConfig> {
    return this.slots(key, id ? [id] : []);
  }

  /** Sets a unit's behaviors, in priority order, and switches on what they need. */
  private slots(key: string, ids: string[]): Partial<LabConfig> {
    const tactics = { ...this.config.tactics };
    if (ids.length) tactics[key] = ids;
    else delete tactics[key];
    const side = kBasicClasses.some((k) => k.Class === key) ? 'heroTactics' : 'enemyTactics';
    const moves = ids.some((id) => kTactics.get(id)?.channels.includes('position'));
    return { tactics, features: { ...this.config.features, [side]: this.config.features[side] || ids.length > 0,
      // Only adding a second one turns the slots on: reordering or removing leaves the switch as it was set.
      slots: this.config.features.slots || (ids.length > 1 && ids.length > (this.config.tactics[key]?.length ?? 0)), movementTactics: this.config.features.movementTactics || moves } };
  }

  /** Each enemy of the encounter, waves included: its behavior key, name and number among its name. */
  private enemyKeys(): [string, string, number][] {
    const enc = kLabEncounters.find((e) => e.id === this.config.encounter)!;
    const seen = new Map<string, number>();
    return dungeonCast(dungeonById(this.config.dungeon), [...enc.enemies, ...enc.waveEnemies]).map((name) => {
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      return [`${name}#${n}`, name, n];
    });
  }

  /** A random behavior, or the default, for every enemy of the encounter. */
  private randomized(): Partial<LabConfig> {
    const pool = ['', ...[...kTactics.values()].filter((t) => t.side !== 'hero').map((t) => t.id)];
    const tactics = { ...this.config.tactics };
    for (const [key] of this.enemyKeys()) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      if (id) tactics[key] = [id];
      else delete tactics[key];
    }
    const moves = Object.values(tactics).some((ids) => ids.some((id) => kTactics.get(id)?.channels.includes('position')));
    return { tactics, features: { ...this.config.features, enemyTactics: true, movementTactics: this.config.features.movementTactics || moves } };
  }

  /** From the fight screen or the side panel: randomizes them and restarts the preparation. */
  randomizeTactics(): void {
    this.config = { ...this.config, ...this.randomized() };
    this.run();
  }

  /** From the inspection panel: equips a unit's behavior and restarts the preparation, the heroes staying where they are. */
  setTactic(key: string, id: string, raise = false): void {
    // With priority slots on, an adventurer's click adds or removes a behavior. Otherwise it chooses the one in the first slot, the rest
    // of the list waiting for the switch; an enemy only ever has the one. '' clears.
    const hero = kBasicClasses.some((k) => k.Class === key);
    const list = this.config.tactics[key] ?? [];
    let change: Partial<LabConfig>;
    if (!hero || id === '') change = this.equip(key, id);
    else if (this.config.features.slots) {
      const next = raise ? moveTactic(list, id, -1) : toggleTactic(list, id);
      if (next.join() === list.join()) return;   // the slots are full
      change = this.slots(key, next);
    } else change = this.slots(key, [id, ...list.filter((x) => x !== id)].slice(0, kLabMaxTactics));
    this.config = { ...this.config, ...change };
    this.run();
  }

  private build(): HTMLDivElement {
    const c = this.config;
    const page = el('div', 'lab');
    page.addEventListener('pointerdown', (e) => e.stopPropagation());
    const top = el('div', 'lab-top');
    const head = el('div', 'lab-row');
    head.style.justifyContent = 'space-between';
    head.append(el('h1', '', 'Gameplay Laboratory'), button('Exit to the game', this.actions.exit));
    const tabs = el('div', 'lab-row');
    tabs.setAttribute('role', 'tablist');
    for (const [id, label] of kTabs) {
      const b = button(label, () => { this.tab = id; this.open(); }, id === this.tab ? 'on' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(id === this.tab));
      tabs.appendChild(b);
    }
    top.append(head, tabs);

    const features = el('div', 'lab-cols');
    const behaviors = el('div', 'lab-cols');
    const left = el('div');
    const money0 = el('div');
    features.append(left, money0);
    const core = el('fieldset');
    core.append(el('legend', '', 'Combat foundation'), el('div', '', 'Hex grid, AI, automatic abilities (always on)'));
    left.appendChild(core);
    for (const [title, items] of kGroups) {
      const set = el('fieldset');
      set.appendChild(el('legend', '', title));
      for (const item of items) {
        const built = Array.isArray(item);
        const row = el('label', built ? 'sw' : 'sw off', built ? item[1] : `${item} (later)`);
        const box = el('input');
        box.type = 'checkbox';
        if (!built) box.disabled = true;
        else {
          const key = item[0];
          box.checked = c.features[key];
          // Intent lines and wagers show at the placement pause, so they need positioning.
          box.disabled = (key === 'intents' || key === 'wagers' || key === 'extraRow') && !c.features.positioning;
          box.addEventListener('change', () => this.change({ features: { ...c.features, [key]: box.checked } }));
        }
        row.appendChild(box);
        set.appendChild(row);
      }
      if (title !== 'Behaviors') { left.appendChild(set); continue; }
      const column = (child: HTMLElement): HTMLElement => { const d = el('div'); d.appendChild(child); return d; };
      behaviors.append(column(set), column(this.heroBehaviors()), column(this.enemyBehaviors()));
    }
    const money = el('fieldset');
    money.append(el('legend', '', 'Currencies'), el('div', 'hint', 'Tick one to show it in the top bar of a test fight. Nothing that spends them is switched on.'));
    for (const [key, name, what] of kCurrencies) {
      const row = el('label', 'sw', name);
      const box = el('input');
      box.type = 'checkbox';
      box.checked = c.currencies[key];
      box.addEventListener('change', () => this.change({ currencies: { ...c.currencies, [key]: box.checked } }));
      row.appendChild(box);
      money.append(row, el('div', 'hint', what));
    }
    money0.appendChild(money);

    const fight = el('div', 'lab-cols');
    const right = el('div');
    const party = el('div');
    right.appendChild(el('h2', '', 'Encounter'));
    party.appendChild(el('h2', '', 'Adventurers'));
    fight.append(right, party);
    let column = right;
    const field = (label: string, control: HTMLElement): void => {
      const f = el('label', 'field', label);
      f.appendChild(control);
      column.appendChild(f);
    };
    const classSelects = new Map<string, HTMLSelectElement>();
    const number = (key: 'seed' | 'level' | 'gauge' | 'lineSeconds', min: number, max: number): HTMLInputElement => {
      const shown = (): number => this.config[key];
      const onSet = (v: number): void => {
        this.config = normalizeLab({ ...this.config, [key]: v });
        save(this.config);
        if (key === 'level') {
          this.refreshNumbers();   // the shipped values move with the level
          for (const [id, s] of classSelects) s.value = labPaths(this.config)[id] ?? '';   // above level 10 every hero has one
        }
      };
      const i = el('input');
      i.type = 'number';
      i.min = String(min);
      i.max = String(max);
      i.value = String(shown());
      // No page rebuild here: it would swallow the click that took the focus away (Start playtest after typing).
      i.addEventListener('input', () => { if (i.value !== '') onSet(Number(i.value)); });
      i.addEventListener('blur', () => { i.value = String(shown()); });
      return i;
    };
    field('Encounter', select(kLabEncounters.map((e) => [e.id, e.name]), c.encounter, (v) => this.change({ encounter: v, floor: 0 })));
    field('Dungeon', select(kDungeons.map((d) => [d.id, d.name]), c.dungeon, (v) => this.change({ dungeon: v })));
    const enc = kLabEncounters.find((e) => e.id === c.encounter)!;
    const named = (ids: readonly string[]): string => dungeonCast(dungeonById(c.dungeon), ids).map((n) => this.actions.enemyName(n)).join(', ');
    const wave = enc.waveEnemies.length ? `, then ${named(enc.waveEnemies)} after ${enc.waveSeconds} s` : '';
    right.appendChild(el('div', 'field', `${named(enc.enemies)}${wave}`));
    const floors: [string, string][] = [['0', `Encounter's own (${enc.floor})`]];
    for (let n = 1; n <= kLabMaxFloor; ++n) floors.push([String(n), String(n)]);
    field('Floor', select(floors, String(c.floor), (v) => this.change({ floor: Number(v) })));
    // Enemy growth: a percentage per floor above the first. No rebuild while typing, as for the other number fields.
    for (const [key, label] of [['healthPerFloor', 'Enemy health per floor (%)'], ['damagePerFloor', 'Enemy damage and healing per floor (%)']] as const) {
      const i = el('input');
      i.type = 'number';
      i.step = 'any';
      const show = (): void => {
        i.value = String(growthOf(this.config, key));
        i.classList.toggle('changed', this.config[key] !== undefined);
      };
      show();
      i.addEventListener('input', () => {
        if (i.value === '') return;
        this.config = normalizeLab({ ...this.config, [key]: Number(i.value) });
        save(this.config);
        i.classList.toggle('changed', true);
        this.refreshNumbers();
      });
      i.addEventListener('blur', () => {
        if (i.value === '') {
          this.config = { ...this.config, [key]: undefined };
          save(this.config);
          this.refreshNumbers();
        }
        show();
      });
      field(label, i);
    }
    right.appendChild(el('div', 'hint', 'Scaling starts on floor 2. Clear a field to put it back.'));
    field('Random seed', number('seed', 1, 2147483646));
    field('Combat line and icon time (s)', number('lineSeconds', 1, 10));
    column = party;
    field(`Hero level (1-${kLevelCapPromoted}; above ${kLevelCapBase} needs an advanced class)`, number('level', 1, kLevelCapPromoted));
    field('Starting buff gauge (0-100)', number('gauge', 0, 100));

    const classOf = (id: string): string => kBasicClasses.find((k) => k.Class === characterById(id)!.Class)!.DisplayName;
    const options: [string, string][] = kCharacters.map((h) => [h.Id, `${classOf(h.Id)}: ${h.Name}`]);
    c.heroes.forEach((hero, i) => {
      const taken = new Set(c.heroes.map((h) => h.id));
      field(`Hero ${i + 1}`, select(options.filter(([id]) => id === hero.id || !taken.has(id)), hero.id,
        (v) => this.change({ heroes: c.heroes.map((h, k) => (k === i ? { ...h, id: v } : h)) })));
      const path = select([['', 'Basic class'], ...pathsOf(hero.id).map((a): [string, string] => [a.id, a.name])], labPaths(c)[hero.id] ?? '',
        (v) => { const paths = { ...this.config.paths }; if (v) paths[hero.id] = v; else delete paths[hero.id]; this.change({ paths }); });
      classSelects.set(hero.id, path);
      field(`Hero ${i + 1} class`, path);
      const picked = labPaths(c)[hero.id];
      const sigs = picked && c.level >= (levelOfUnlock('Signature') ?? 14) ? signaturesOf(picked) : [];
      if (sigs.length > 0) field(`Hero ${i + 1} signature`, select([['', 'None'], ...sigs.map((s): [string, string] => [s.id, s.name])], c.signatures[hero.id] ?? '',
        (v) => { const signatures = { ...this.config.signatures }; if (v) signatures[hero.id] = v; else delete signatures[hero.id]; this.change({ signatures }); }));
    });
    const size = c.heroes.length > kLabMinHeroes
      ? button('Remove fourth hero', () => this.change({ heroes: c.heroes.slice(0, kLabMinHeroes) }))
      : button('Add fourth hero', () => this.change({ heroes: [...c.heroes, { id: kCharacters.find((h) => !c.heroes.some((x) => x.id === h.Id))!.Id }] }));
    party.appendChild(size);

    const body = el('div', 'lab-body');
    body.dataset.tab = this.tab;
    this.numberBox = undefined;
    if (this.tab === 'numbers') {
      this.numberBox = this.numbersSection();
      body.appendChild(this.numberBox);
    } else body.appendChild(this.tab === 'fight' ? fight : this.tab === 'features' ? features : behaviors);
    // Always in view, whichever tab is open and however far it is scrolled.
    const foot = el('div', 'lab-row lab-foot');
    foot.append(
      button('Start playtest', () => this.run(), 'go'),
      // Replaced, not merged: the optional scaling overrides must go too.
      button('Reset configuration', () => { this.config = defaultLabConfig(); save(this.config); this.open(); }),
      el('span', 'hint', 'Your save slots are not touched. No Essences, gear, Sigils, Sanctum, Vows or rewards.'),
    );
    page.append(top, body, foot);
    return page;
  }
}

function load(): LabConfig {
  try {
    const raw = window.localStorage.getItem(kConfigKey);
    return raw ? normalizeLab(JSON.parse(raw)) : defaultLabConfig();
  } catch {
    return defaultLabConfig();
  }
}
function save(c: LabConfig): void {
  try {
    window.localStorage.setItem(kConfigKey, JSON.stringify(c));
  } catch {
    /* kept for this session only */
  }
}
