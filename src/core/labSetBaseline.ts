// Laboratory "Set as baseline" (director, Dec 20): the numbers changed in the lab are written into data/*.csv, so the lab, the game and the
// tests all start from them. Pure text in, text out: scripts/labBaselinePlugin.ts reads and writes the files. The lab keeps every change as a
// multiplier of the shipped value (health, damage, ...) or as seconds (cast times), so a new data value is the data value times the
// multiplier: the hero level, the floor and the enemy multiplier all cancel out.

/** The CSV tables this module may change, by file name. */
export const kBaselineFiles = ['ClassData.csv', 'AdvancedClassData.csv', 'EnemyData.csv', 'BasicClassData.csv', 'AbilityData.csv', 'PlacementData.csv'] as const;

export interface BaselineResult {
  /** The files that changed, with their new text. */
  files: Record<string, string>;
  /** One line per number written. */
  saved: string[];
  /** The lab keys (numbers and cast times) that went into the data; the lab forgets them. */
  done: string[];
  /** The lab keys that did not go into the data, and why; the lab keeps them. */
  skipped: { key: string; why: string }[];
}

/** A CSV file edited in place: every other byte stays as it was (line ends, quoting, notes). */
class Table {
  private lines: string[];
  private eol: string;
  private rows: string[][];
  readonly header: string[];
  changed = false;
  constructor(private name: string, text: string) {
    this.eol = text.includes('\r\n') ? '\r\n' : '\n';
    this.lines = text.split(this.eol);
    this.rows = this.lines.map((l) => splitRaw(l, name));
    this.header = this.rows[0].map(unquote);
  }
  get count(): number { return this.rows.length; }
  text(): string { return this.lines.join(this.eol); }
  /** The 1-based line numbers of the data rows whose `column` equals `value`. */
  find(column: string, value: string): number[] {
    const c = this.col(column);
    const out: number[] = [];
    for (let i = 1; i < this.rows.length; ++i) if (this.rows[i].length > c && unquote(this.rows[i][c]) === value) out.push(i);
    return out;
  }
  get(row: number, column: string): string { return unquote(this.rows[row][this.col(column)] ?? ''); }
  num(row: number, column: string): number | undefined { const s = this.get(row, column); return s !== '' && Number.isFinite(Number(s)) ? Number(s) : undefined; }
  set(row: number, column: string, value: number): void {
    const c = this.col(column);
    this.rows[row][c] = fmt(value);
    this.lines[row] = this.rows[row].join(',');
    this.changed = true;
  }
  private col(column: string): number {
    const c = this.header.indexOf(column);
    if (c < 0) throw new Error(`${this.name}: no column ${column}`);
    return c;
  }
}

function splitRaw(line: string, file: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (const ch of line) {
    if (ch === '"') { q = !q; cur += ch; } else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (q) throw new Error(`${file}: a quoted cell runs past its line`);
  out.push(cur);
  return out;
}
const unquote = (s: string): string => (s.startsWith('"') && s.endsWith('"') && s.length >= 2 ? s.slice(1, -1).replace(/""/g, '"') : s);
/** At most 4 decimals, no trailing zeros: 26.56, 7.704, 6. */
export const fmt = (v: number): string => String(Number(v.toFixed(4)));

type Edit = { ok: string } | { no: string };
const ok = (text: string): Edit => ({ ok: text });
const no = (why: string): Edit => ({ no: why });

/** Writes the lab's changed numbers into the data tables. `files` holds the text of each of kBaselineFiles. */
export function applyLabBaseline(files: Readonly<Record<string, string>>, numbers: Readonly<Record<string, number>>, castTimes: Readonly<Record<string, number>>): BaselineResult {
  const t = Object.fromEntries(kBaselineFiles.map((f) => [f, new Table(f, files[f] ?? '')])) as Record<typeof kBaselineFiles[number], Table>;
  const cls = t['ClassData.csv'], adv = t['AdvancedClassData.csv'], enemy = t['EnemyData.csv'], basic = t['BasicClassData.csv'], ability = t['AbilityData.csv'], place = t['PlacementData.csv'];
  const result: BaselineResult = { files: {}, saved: [], done: [], skipped: [] };

  /** Scales a stat of whichever table holds this unit: an advanced class, a basic class or an enemy. */
  const stat = (name: string, mult: number, col: { adv: string; cls: string; enemy: string }): Edit => {
    const a = adv.find('Id', name)[0];
    if (a !== undefined) {
      let from = adv.num(a, col.adv);
      if (from === undefined) { const c = cls.find('Name', name)[0]; from = c === undefined ? undefined : cls.num(c, col.cls); }   // blank: the class's own row
      if (from === undefined) return no(`${name} has no ${col.adv} to scale`);
      if (from * mult < 0.001) return no(`${name} ${col.adv} would be 0`);
      adv.set(a, col.adv, from * mult);
      return ok(`${name} ${col.adv}: ${fmt(from)} -> ${fmt(from * mult)} (AdvancedClassData.csv)`);
    }
    const c = cls.find('Name', name)[0];
    if (c !== undefined) {
      const from = cls.num(c, col.cls);
      if (from === undefined) return no(`${name} has no ${col.cls} to scale`);
      if (from * mult < 0.001) return no(`${name} ${col.cls} would be 0`);
      cls.set(c, col.cls, from * mult);
      return ok(`${name} ${col.cls}: ${fmt(from)} -> ${fmt(from * mult)} (ClassData.csv)`);
    }
    const e = enemy.find('Name', name)[0];
    if (e !== undefined) {
      const from = enemy.num(e, col.enemy);
      if (from === undefined) return no(`${name} has no ${col.enemy} to scale`);
      if (from * mult < 0.001) return no(`${name} ${col.enemy} would be 0`);
      enemy.set(e, col.enemy, from * mult);
      return ok(`${name} ${col.enemy}: ${fmt(from)} -> ${fmt(from * mult)} (EnemyData.csv)`);
    }
    return no(`${name} is not in the data`);
  };

  const edit = (key: string, e: Edit): void => {
    if ('ok' in e) { result.saved.push(e.ok); result.done.push(key); } else result.skipped.push({ key, why: e.no });
  };

  for (const [key, mult] of Object.entries(numbers)) {
    const i = key.indexOf(':');
    const kind = key.slice(0, i), name = key.slice(i + 1);
    if (!(mult > 0 && mult <= 1000)) { result.skipped.push({ key, why: 'not a number between 0 and 1000' }); continue; }
    switch (kind) {
      case 'health': edit(key, stat(name, mult, { adv: 'HP', cls: 'BaseHP', enemy: 'BaseHP' })); break;
      case 'damage': edit(key, stat(name, mult, { adv: 'Damage', cls: 'BaseDamage', enemy: 'BaseDamage' })); break;
      case 'heal': {
        const c = cls.find('Name', name)[0];
        const from = c === undefined ? undefined : cls.num(c, 'SmiteThreshold');
        if (c === undefined || from === undefined || from <= 0) { edit(key, no(`${name} has no heal threshold in the data (it uses the default)`)); break; }
        const to = Math.min(1, from * mult);
        cls.set(c, 'SmiteThreshold', to);
        edit(key, ok(`${name} heals below: ${fmt(from * 100)}% -> ${fmt(to * 100)}% (ClassData.csv)`));
        break;
      }
      case 'range': {
        const b = basic.find('Class', name)[0];
        if (b !== undefined) {
          const from = basic.num(b, 'HexReach') ?? 1, to = Math.max(1, Math.round(from * mult));
          basic.set(b, 'HexReach', to);
          edit(key, ok(`${name} reach: ${fmt(from)} -> ${to} hexes (BasicClassData.csv)`));
          break;
        }
        const p = place.find('Key', `HexReach${name}`)[0];
        if (p === undefined) { edit(key, no(`${name}'s reach is not in the data`)); break; }
        const from = place.num(p, 'Value') ?? 1, to = Math.max(1, Math.round(from * mult));
        place.set(p, 'Value', to);
        edit(key, ok(`${name} reach: ${fmt(from)} -> ${to} hexes (PlacementData.csv)`));
        break;
      }
      case 'size': {
        if (name === 'all') { edit(key, no('the all-sprites size is for looking at the lab only')); break; }
        const e = enemy.find('Name', name)[0];
        if (e === undefined) { edit(key, no(`${name}'s sprite size is not in the data`)); break; }
        const from = enemy.num(e, 'SpriteSize') ?? baseSize(enemy, e) ?? 1;
        enemy.set(e, 'SpriteSize', from * mult);
        edit(key, ok(`${name} sprite size: ${fmt(from)} -> ${fmt(from * mult)} (EnemyData.csv)`));
        break;
      }
      case 'cooldown': {
        // A promoted hero's own cooldown (AdvancedClassData ActiveCooldown) when one class sets it; else the ability's.
        const rows = advRowsOf(name, adv, cls).filter((r) => adv.num(r, 'ActiveCooldown') !== undefined);
        if (rows.length) {
          const parts = rows.map((r) => { const from = adv.num(r, 'ActiveCooldown')!; adv.set(r, 'ActiveCooldown', from * mult); return `${adv.get(r, 'Id')} ${fmt(from)} -> ${fmt(from * mult)}`; });
          edit(key, ok(`${name} cooldown: ${parts.join(', ')} s (AdvancedClassData.csv)`));
          break;
        }
        const a = ability.find('Name', name)[0];
        const from = a === undefined ? undefined : ability.num(a, 'Cooldown');
        if (a === undefined || from === undefined) { edit(key, no(`${name} is not in the data`)); break; }
        ability.set(a, 'Cooldown', from * mult);
        edit(key, ok(`${name} cooldown: ${fmt(from)} -> ${fmt(from * mult)} s (AbilityData.csv)`));
        break;
      }
      default: result.skipped.push({ key, why: 'not a number the data holds' });
    }
  }

  const handled = new Set<string>();
  for (const [key, seconds] of Object.entries(castTimes)) {
    if (handled.has(key)) continue;
    const i = key.indexOf(':');
    const kind = i < 0 ? key : key.slice(0, i), name = i < 0 ? '' : key.slice(i + 1);
    if (kind === 'all') { result.skipped.push({ key, why: 'the all-cast-times scale is for the lab only' }); continue; }
    if (kind === 'attack') {
      const b = basic.find('Class', name)[0];
      if (b === undefined) { result.skipped.push({ key, why: `${name}'s attack time is set in code, not data` }); continue; }
      const col = (basic.num(b, 'AutoCastTime') ?? 0) > 0 ? 'AutoCastTime' : 'AutoWindup';
      // A healer has one column for its damage cast and its heal cast, which the lab times apart: both must be set, to the same time.
      const healer = cls.get(cls.find('Name', name)[0] ?? 0, 'RoleTag') === 'Healer';
      if (healer && castTimes[`healcast:${name}`] !== seconds) { result.skipped.push({ key, why: 'the data has one cast time for a healer: set the damage cast and the heal cast to the same time' }); continue; }
      const from = basic.num(b, col) ?? 0, to = col === 'AutoCastTime' ? Math.max(0.1, seconds) : seconds;
      basic.set(b, col, to);
      result.saved.push(`${name} ${col === 'AutoCastTime' ? 'cast time' : 'windup'}: ${fmt(from)} -> ${fmt(to)} s (BasicClassData.csv)`);
      result.done.push(key);
      if (healer) { result.done.push(`healcast:${name}`); handled.add(`healcast:${name}`); }
      continue;
    }
    if (kind === 'healcast' && castTimes[`attack:${name}`] === seconds && basic.find('Class', name).length) continue;   // written with its damage cast
    result.skipped.push({ key, why: kind === 'healcast' ? 'a healer\'s heal time has no data column' : 'this cast time is set in code, not data' });
  }

  for (const f of kBaselineFiles) if (t[f].changed) result.files[f] = t[f].text();
  return result;
}

/** The sprite size of the enemy row `e` is built on, if it names one. */
function baseSize(enemy: Table, e: number): number | undefined {
  const base = enemy.get(e, 'Base');
  const b = base === '' ? undefined : enemy.find('Name', base)[0];
  return b === undefined ? undefined : enemy.num(b, 'SpriteSize') ?? baseSize(enemy, b);
}

/** The AdvancedClassData rows whose active ability (through their ClassData row) is `ability`. */
function advRowsOf(ability: string, adv: Table, cls: Table): number[] {
  const out: number[] = [];
  for (let r = 1; r < adv.count; ++r) {
    const id = adv.get(r, 'Id');
    if (id === '') continue;
    const c = cls.find('Name', id)[0];
    if (c !== undefined && cls.get(c, 'AbilityId') === ability) out.push(r);
  }
  return out;
}
