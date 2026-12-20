// The laboratory's "Set as baseline": changed lab numbers become data/*.csv text. Reads the real files, so it follows whatever they hold.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyLabBaseline, fmt, kBaselineFiles } from './labSetBaseline';
import { parseCsv } from './csv';

const files = Object.fromEntries(kBaselineFiles.map((f) => [f, readFileSync(`data/${f}`, 'utf8')]));
const table = (name: string, text: string) => { const [h, ...rows] = parseCsv(text); return rows.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))); };
const before = (f: string) => table(f, files[f]);
const after = (r: ReturnType<typeof applyLabBaseline>, f: string) => table(f, r.files[f] ?? files[f]);
const lineDiff = (a: string, b: string) => { const x = a.split(/\r?\n/), y = b.split(/\r?\n/); return y.map((l, i) => (l === x[i] ? -1 : i)).filter((i) => i >= 0); };

describe('setting the lab numbers as the baseline', () => {
  it('changes nothing when nothing changed', () => {
    const r = applyLabBaseline(files, {}, {});
    expect(r).toEqual({ files: {}, saved: [], done: [], skipped: [] });
  });

  it('scales an enemy\'s health and touches one line only', () => {
    const grunt = before('EnemyData.csv').find((r) => r.Name === 'Grunt')!;
    const r = applyLabBaseline(files, { 'health:Grunt': 2 }, {});
    expect(Object.keys(r.files)).toEqual(['EnemyData.csv']);
    expect(Number(after(r, 'EnemyData.csv').find((x) => x.Name === 'Grunt')!.BaseHP)).toBeCloseTo(Number(grunt.BaseHP) * 2, 4);
    expect(lineDiff(files['EnemyData.csv'], r.files['EnemyData.csv']).length).toBe(1);
    expect(r.done).toEqual(['health:Grunt']);
    // Its variants are rows of their own: a change to the goblin does not move them.
    const variant = before('EnemyData.csv').find((x) => x.Base === 'Grunt')!;
    expect(after(r, 'EnemyData.csv').find((x) => x.Name === variant.Name)!.BaseHP).toBe(variant.BaseHP);
  });

  it('keeps the line ends and the notes of the file', () => {
    const crlf = Object.fromEntries(Object.entries(files).map(([f, t]) => [f, t.replace(/\r?\n/g, '\r\n')]));
    const r = applyLabBaseline(crlf, { 'damage:BasicHealer': 1.5 }, {});
    expect(r.files['ClassData.csv']).toContain('\r\n');
    expect(r.files['ClassData.csv'].replace(/\r\n/g, '\n').split('\n').length).toBe(crlf['ClassData.csv'].replace(/\r\n/g, '\n').split('\n').length);
    expect(r.files['ClassData.csv'].endsWith('\r\n')).toBe(crlf['ClassData.csv'].endsWith('\r\n'));
  });

  it('writes a basic class, an advanced class with its own stat, and one that takes its class row\'s', () => {
    const own = before('AdvancedClassData.csv').find((x) => x.Id === 'Warrior')!;
    const inherits = before('AdvancedClassData.csv').find((x) => x.Id === 'Duelist')!;
    expect(inherits.HP).toBe('');   // the premise: Duelist's HP is its ClassData row's
    const duelistRow = before('ClassData.csv').find((x) => x.Name === 'Duelist')!;
    const r = applyLabBaseline(files, { 'health:BasicCaster': 0.5, 'health:Warrior': 2, 'damage:Duelist': 2 }, {});
    expect(r.skipped).toEqual([]);
    expect(Number(after(r, 'ClassData.csv').find((x) => x.Name === 'BasicCaster')!.BaseHP)).toBeCloseTo(Number(before('ClassData.csv').find((x) => x.Name === 'BasicCaster')!.BaseHP) / 2, 4);
    expect(Number(after(r, 'AdvancedClassData.csv').find((x) => x.Id === 'Warrior')!.HP)).toBeCloseTo(Number(own.HP) * 2, 4);
    expect(Number(after(r, 'AdvancedClassData.csv').find((x) => x.Id === 'Duelist')!.Damage)).toBeCloseTo(Number(duelistRow.BaseDamage) * 2, 4);
  });

  it('writes reach in whole hexes and the heal threshold up to the whole bar', () => {
    const healer = before('BasicClassData.csv').find((x) => x.Class === 'BasicHealer')!;
    const r = applyLabBaseline(files, { 'range:BasicHealer': 5 / Number(healer.HexReach), 'heal:BasicHealer': 50 }, {});
    expect(after(r, 'BasicClassData.csv').find((x) => x.Class === 'BasicHealer')!.HexReach).toBe('5');
    expect(after(r, 'ClassData.csv').find((x) => x.Name === 'BasicHealer')!.SmiteThreshold).toBe('1');
  });

  it('writes a cooldown where the class holds it: a promoted hero\'s own, else the ability\'s', () => {
    const wave = before('AbilityData.csv').find((x) => x.Name === 'SoothingWave')!;
    const priest = before('AdvancedClassData.csv').find((x) => x.Id === 'Priest')!;
    expect(Number(priest.ActiveCooldown)).toBeGreaterThan(0);
    const r = applyLabBaseline(files, { 'cooldown:SoothingWave': 0.5, 'cooldown:GroupHeal': 2 }, {});
    expect(Number(after(r, 'AbilityData.csv').find((x) => x.Name === 'SoothingWave')!.Cooldown)).toBeCloseTo(Number(wave.Cooldown) / 2, 4);
    expect(Number(after(r, 'AdvancedClassData.csv').find((x) => x.Id === 'Priest')!.ActiveCooldown)).toBeCloseTo(Number(priest.ActiveCooldown) * 2, 4);
    expect(after(r, 'AbilityData.csv').find((x) => x.Name === 'GroupHeal')!.Cooldown).toBe(before('AbilityData.csv').find((x) => x.Name === 'GroupHeal')!.Cooldown);
  });

  it('writes the sprite size an enemy is drawn at, and a variant without one starts from its base\'s', () => {
    const variant = before('EnemyData.csv').find((x) => x.Base === 'Grunt' && x.SpriteSize === '')!;
    const grunt = before('EnemyData.csv').find((x) => x.Name === 'Grunt')!;
    const r = applyLabBaseline(files, { [`size:${variant.Name}`]: 2, 'size:all': 3 }, {});
    expect(Number(after(r, 'EnemyData.csv').find((x) => x.Name === variant.Name)!.SpriteSize)).toBeCloseTo(Number(grunt.SpriteSize) * 2, 4);
    expect(r.skipped.map((s) => s.key)).toEqual(['size:all']);
  });

  it('writes the basic classes\' attack times and says which cast times the data cannot hold', () => {
    const caster = before('BasicClassData.csv').find((x) => x.Class === 'BasicCaster')!;
    expect(Number(caster.AutoCastTime)).toBeGreaterThan(0);
    const r = applyLabBaseline(files, {}, { 'attack:BasicCaster': 1, 'attack:Grunt': 0.2, 'healcast:BasicHealer': 1, 'ability:Fireball': 2, all: 2 });
    expect(after(r, 'BasicClassData.csv').find((x) => x.Class === 'BasicCaster')!.AutoCastTime).toBe('1');
    expect(r.done).toEqual(['attack:BasicCaster']);
    expect(r.skipped.map((s) => s.key)).toEqual(['attack:Grunt', 'healcast:BasicHealer', 'ability:Fireball', 'all']);
  });

  it('writes a healer\'s one cast time only when its damage cast and heal cast agree', () => {
    const alone = applyLabBaseline(files, {}, { 'attack:BasicHealer': 3 });
    expect(alone.files).toEqual({});
    expect(alone.skipped.map((s) => s.key)).toEqual(['attack:BasicHealer']);
    const both = applyLabBaseline(files, {}, { 'healcast:BasicHealer': 3, 'attack:BasicHealer': 3 });
    expect(after(both, 'BasicClassData.csv').find((x) => x.Class === 'BasicHealer')!.AutoCastTime).toBe('3');
    expect(both.done.sort()).toEqual(['attack:BasicHealer', 'healcast:BasicHealer']);
    expect(both.skipped).toEqual([]);
  });

  it('refuses numbers it cannot write sensibly', () => {
    const r = applyLabBaseline(files, { 'health:Grunt': Infinity, 'damage:Grunt': 1e-9, 'health:Brute': 5000 }, {});
    expect(r.files).toEqual({});
    expect(r.skipped.map((s) => s.key)).toEqual(['health:Grunt', 'damage:Grunt', 'health:Brute']);
  });

  it('leaves a number alone when the data has no place for it', () => {
    const r = applyLabBaseline(files, { 'health:Nobody': 2, 'range:Grunt': 2, 'wibble:Grunt': 2 }, {});
    expect(r.files).toEqual({});
    expect(r.done).toEqual([]);
    expect(r.skipped.map((s) => s.key)).toEqual(['health:Nobody', 'range:Grunt', 'wibble:Grunt']);
  });

  it('formats numbers short', () => {
    expect([fmt(26.56), fmt(7.704), fmt(6), fmt(1 / 3), fmt(23.240000001)]).toEqual(['26.56', '7.704', '6', '0.3333', '23.24']);
  });
});
