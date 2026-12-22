// CombatData.h port: readers for the combat tables. They mirror the C++ readers exactly (header-driven, naive comma split,
// std::stof prefix parsing into float, rows with a bad numeric cell skipped, enum fallbacks) so the sim sees the same numbers.
import { findClass, parseClassDataCsv, stof } from './classData';
import { characterById } from './characters';
import { AdvancedClassData } from '../data/generated';
import type {
  AbilityDataRow, AbilityEffectRow, ClassDataRow, ClassRole, EffectType, EnemyDataRow, EnemyRole, TargetType, TriggerMode,
} from './dataTypes';

/** data/AdvancedClassData.csv by class id: what a promoted hero gets that the class's ClassData row does not say. */
const kAdvancedRows = new Map((AdvancedClassData as readonly Record<string, unknown>[]).map((r) => [String(r.Id), r]));
/** A number from an AdvancedClassData cell; undefined when the cell is blank or not a number. */
const advNum = (id: string, col: string): number | undefined => {
  const c = kAdvancedRows.get(id)?.[col];
  const v = c === undefined || c === null || String(c).trim() === '' ? NaN : Number(c);
  return Number.isFinite(v) ? v : undefined;
};

export interface CsvTable {
  col: Map<string, number>;
  rows: string[][];
}

export function parseCsvTable(text: string): CsvTable {
  const t: CsvTable = { col: new Map(), rows: [] };
  for (let line of text.split('\n')) {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (line === '' || line[0] === '#') continue;
    const cells = line.split(','); // same cells as the C++ getline split plus its trailing-comma rule
    if (t.col.size === 0) cells.forEach((c, i) => t.col.set(c, i));
    else t.rows.push(cells);
  }
  return t;
}

const str = (t: CsvTable, row: string[], name: string): string => {
  const i = t.col.get(name);
  return i === undefined || i >= row.length ? '' : row[i];
};

/** ok.v is cleared when the column exists but the cell is not a number (std::stof threw). */
function num(t: CsvTable, row: string[], name: string, fallback: number, ok: { v: boolean }): number {
  const i = t.col.get(name);
  if (i === undefined) return fallback;
  if (i >= row.length) { ok.v = false; return fallback; }
  const v = stof(row[i]);
  if (Number.isNaN(v)) { ok.v = false; return fallback; }
  return v;
}

export const splitList = (s: string): string[] => s.split('|').filter((x) => x !== '');

const oneOf = <T extends string>(s: string, allowed: readonly T[], fallback: T): T => (allowed.includes(s as T) ? (s as T) : fallback);
export const parseClassRole = (s: string): ClassRole => oneOf(s, ['Healer', 'MeleeDPS', 'RangedDPS', 'Support'] as const, 'Tank');
export const parseEnemyRole = (s: string): EnemyRole => oneOf(s, ['Tank', 'Ranged', 'Healer'] as const, 'Melee');
export const parseTriggerMode = (s: string): TriggerMode => oneOf(s, ['SaveForBossOrElite', 'PackIsLarge', 'AllyIsLow'] as const, 'OnCooldown');
export const parseTargetType = (s: string): TargetType => oneOf(s, ['Weakest', 'Strongest', 'HealerFirst', 'ArcherFirst'] as const, 'Closest');
export const parseEffectType = (s: string): EffectType => oneOf(s, ['Heal', 'ApplyModifier', 'SpawnSummon', 'Rush', 'Shield', 'ReduceCooldown', 'Slow', 'Leap', 'Chain', 'Advance', 'Silence', 'Zone', 'HealPct', 'Shock', 'Stun', 'Strike', 'Pull', 'Quarry', 'Mark', 'Phantom', 'Sentence', 'Flurry', 'Line', 'Duel', 'DuelParty', 'Empower'] as const, 'Damage');
export const parseBool = (s: string): boolean => s === 'true' || s === 'True' || s === '1';

/** ClassData.csv with ALL columns: numeric ones through the class reader, string/enum ones from the generic table. */
export function parseClassRowsFull(csvText: string): ClassDataRow[] {
  const rows = parseClassDataCsv(csvText);
  const t = parseCsvTable(csvText);
  for (const r of rows) {
    for (const cells of t.rows) {
      if (str(t, cells, 'Name') !== r.Name) continue;
      r.RoleTag = parseClassRole(str(t, cells, 'RoleTag'));
      r.AutoActionId = str(t, cells, 'AutoActionId');
      r.AbilityId = str(t, cells, 'AbilityId');
      r.ExtraAbilityIds = splitList(str(t, cells, 'ExtraAbilityIds'));
      r.PassiveId = str(t, cells, 'PassiveId');
      const ok = { v: true };
      r.SmiteThreshold = num(t, cells, 'SmiteThreshold', r.SmiteThreshold, ok);
      if (!ok.v) r.SmiteThreshold = Math.fround(-1);
      r.AllowedStats = splitList(str(t, cells, 'AllowedStats'));
      r.AllowedTargetTypes = splitList(str(t, cells, 'AllowedTargetTypes')).map(parseTargetType);
      r.AllowedTriggerModes = splitList(str(t, cells, 'AllowedTriggerModes')).map(parseTriggerMode);
      break;
    }
  }
  return rows;
}

export function parseEnemyDataCsv(text: string): EnemyDataRow[] {
  const out: EnemyDataRow[] = [];
  const t = parseCsvTable(text);
  if (!t.col.has('Name')) return out;
  for (const cells of t.rows) {
    const ok = { v: true };
    const e: EnemyDataRow = {
      Name: str(t, cells, 'Name'),
      RoleTag: parseEnemyRole(str(t, cells, 'RoleTag')),
      BaseStats: {
        HP: num(t, cells, 'BaseHP', 0, ok),
        Damage: num(t, cells, 'BaseDamage', 0, ok),
        AttackPerSec: num(t, cells, 'BaseAttackPerSec', 0, ok),
        DefensePct: num(t, cells, 'BaseDefensePct', 0, ok),
      },
      AutoActionId: str(t, cells, 'AutoActionId'),
      AbilityId: str(t, cells, 'AbilityId'),
      IsBoss: parseBool(str(t, cells, 'IsBoss')),
      IsElite: parseBool(str(t, cells, 'IsElite')),
      MoveSpeed: num(t, cells, 'MoveSpeed', 0, ok),
      AttackRange: num(t, cells, 'AttackRange', 0, ok),
      PreferredDistMin: num(t, cells, 'PreferredDistMin', 0, ok),
      PreferredDistMax: num(t, cells, 'PreferredDistMax', 0, ok),
      RetreatDistance: num(t, cells, 'RetreatDistance', 0, ok),
      ExtraAbilityIds: splitList(str(t, cells, 'ExtraAbilityIds')),
      TargetRule: str(t, cells, 'TargetRule'),
      Base: str(t, cells, 'Base'),
      DisplayName: str(t, cells, 'DisplayName'),
      Art: str(t, cells, 'Art'),
    };
    if (ok.v && e.Name !== '') out.push(e);
  }
  return out;
}

export function parseAbilityDataCsv(text: string): AbilityDataRow[] {
  const out: AbilityDataRow[] = [];
  const t = parseCsvTable(text);
  if (!t.col.has('Name')) return out;
  for (const cells of t.rows) {
    const ok = { v: true };
    const a: AbilityDataRow = {
      Name: str(t, cells, 'Name'),
      Cooldown: num(t, cells, 'Cooldown', 0, ok),
      EffectIds: splitList(str(t, cells, 'EffectIds')),
      AllowedTriggerModes: splitList(str(t, cells, 'AllowedTriggerModes')).map(parseTriggerMode),
    };
    if (ok.v && a.Name !== '') out.push(a);
  }
  return out;
}

export function parseAbilityEffectCsv(text: string): AbilityEffectRow[] {
  const out: AbilityEffectRow[] = [];
  const t = parseCsvTable(text);
  if (!t.col.has('Name')) return out;
  for (const cells of t.rows) {
    const ok = { v: true };
    const e: AbilityEffectRow = {
      Name: str(t, cells, 'Name'),
      AbilityId: str(t, cells, 'AbilityId'),
      Order: Math.trunc(num(t, cells, 'Order', 0, ok)),
      Type: parseEffectType(str(t, cells, 'EffectType')),
      TargetSelector: str(t, cells, 'TargetSelector'),
      Stat: str(t, cells, 'Stat'),
      Value: num(t, cells, 'Value', Math.fround(-1), ok),
      Duration: num(t, cells, 'Duration', 0, ok),
    };
    if (ok.v && e.Name !== '') out.push(e);
  }
  return out;
}

/** Everything the combat sim reads from data/. */
export class CombatData {
  classes: ClassDataRow[] = [];
  enemies: EnemyDataRow[] = [];
  abilities: AbilityDataRow[] = [];
  effects: AbilityEffectRow[] = [];
  /** A class row by name; a roster character id ("ftr_01") gives a fresh copy of its basic class row named after it, with its personal passive.
   *  `path` is the advanced class a promoted character took (promotion.ts): the copy then has that class's base stats (data/AdvancedClassData.csv
   *  where it gives them, else the class's ClassData row) and passive, and its active
   *  in place of the basic one (an advanced class with no active keeps the basic one). Basic attack, basic passive, reach and movement stay;
   *  an advanced class marked SwapsAttack (the Summoner) brings its own basic attack too. */
  findClassRow(n: string, path = ''): ClassDataRow | undefined {
    const row = findClass(this.classes, n);
    if (row) return row;
    const c = characterById(n);
    const base = c ? findClass(this.classes, c.Class) : undefined;
    if (!c || !base) return undefined;
    const out: ClassDataRow = { ...base, Name: n, PersonalPassiveId: c.PersonalPassiveId, KitClass: base.Name };
    const adv = path !== '' ? findClass(this.classes, path) : undefined;
    if (!adv) return out;
    const stats = { HP: advNum(adv.Name, 'HP') ?? adv.BaseStats.HP, Damage: advNum(adv.Name, 'Damage') ?? adv.BaseStats.Damage,
      AttackPerSec: advNum(adv.Name, 'AttackPerSec') ?? adv.BaseStats.AttackPerSec, DefensePct: advNum(adv.Name, 'DefensePct') ?? adv.BaseStats.DefensePct };
    const promoted: ClassDataRow = { ...out, BaseStats: stats, AbilityId: adv.AbilityId !== '' ? adv.AbilityId : base.AbilityId, ExtraAbilityIds: [...adv.ExtraAbilityIds],
      AdvancedClass: adv.Name, AdvancedPassiveId: adv.PassiveId };
    if (adv.AbilityId !== '') { promoted.ActivePower = advNum(adv.Name, 'ActivePower') ?? 1; promoted.ActiveCooldown = advNum(adv.Name, 'ActiveCooldown') ?? 0; }
    if (advNum(adv.Name, 'SwapsAttack') === 1) { promoted.AutoActionId = adv.AutoActionId; promoted.SmiteThreshold = adv.SmiteThreshold; promoted.AutoKit = adv.Name; }
    return promoted;
  }
  findEnemy(n: string): EnemyDataRow | undefined { return this.enemies.find((e) => e.Name === n); }
  findAbility(n: string): AbilityDataRow | undefined { return this.abilities.find((a) => a.Name === n); }
  findEffect(n: string): AbilityEffectRow | undefined { return this.effects.find((e) => e.Name === n); }
}

/** Loads from the four CSV texts. Returns undefined if any table came back empty. */
export function loadCombatData(classCsv: string, enemyCsv: string, abilityCsv: string, effectCsv: string): CombatData | undefined {
  const d = new CombatData();
  d.classes = parseClassRowsFull(classCsv);
  d.enemies = parseEnemyDataCsv(enemyCsv);
  d.abilities = parseAbilityDataCsv(abilityCsv);
  d.effects = parseAbilityEffectCsv(effectCsv);
  return d.classes.length && d.enemies.length && d.abilities.length && d.effects.length ? d : undefined;
}
