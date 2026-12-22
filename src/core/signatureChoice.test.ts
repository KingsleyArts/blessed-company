import { describe, expect, it } from 'vitest';
import { defaultLabConfig, normalizeLab } from './labConfig';
import { xpForLevel } from './heroLevel';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import { data } from './combatTestKit';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { chooseSignature, chosenSignature, signatureChoicesOf, signatureIds, signatureOpen } from './signatureChoice';

const ranger = (level: number) => {
  const m = makeMeta();
  m.heroPath.set('arc_01', 'Ranger');
  m.heroXp.set('arc_01', xpForLevel(level));
  return m;
};

describe('choosing a signature', () => {
  it('opens at A rank (level 14) for a promoted hero only', () => {
    expect(signatureOpen(ranger(13), 'arc_01')).toBe(false);
    expect(signatureOpen(ranger(14), 'arc_01')).toBe(true);
    const unpromoted = makeMeta(); unpromoted.heroXp.set('arc_01', xpForLevel(14));
    expect(signatureOpen(unpromoted, 'arc_01')).toBe(false);
    expect(chooseSignature(unpromoted, 'arc_01', 'hunters_mark')).toBe('not promoted');
  });
  it('offers the three of its class and refuses others and low ranks', () => {
    const m = ranger(14);
    expect(signatureChoicesOf(m, 'arc_01').map((s) => s.id).sort()).toEqual(['arrow_tempest', 'hunters_mark', 'wild_pursuit']);
    expect(chooseSignature(ranger(13), 'arc_01', 'hunters_mark')).toBe('rank too low');
    expect(chooseSignature(m, 'arc_01', 'nope')).toBe('no such signature');
    expect(chooseSignature(m, 'arc_01', 'hunters_mark')).toBe('');
    expect(chosenSignature(m, 'arc_01')?.id).toBe('hunters_mark');
    expect(signatureIds(m).get('arc_01')).toBe('hunters_mark');
    expect(chooseSignature(m, 'arc_01', 'wild_pursuit')).toBe('');   // changing is free
    expect(chooseSignature(m, 'arc_01', '')).toBe('');
    expect(signatureIds(m).size).toBe(0);
  });
  it('a stored pick that no longer fits is not used', () => {
    const m = ranger(14); chooseSignature(m, 'arc_01', 'hunters_mark');
    m.heroPath.set('arc_01', 'Sharpshooter');
    expect(signatureIds(m).size).toBe(0);
  });
  it('survives a save and a garbled save', () => {
    const m = ranger(14); chooseSignature(m, 'arc_01', 'arrow_tempest');
    const back = parseMeta(serializeMeta(m)).meta;
    expect(back.heroSignature.get('arc_01')).toBe('arrow_tempest');
    expect(metaEquals(m, back)).toBe(true);
    const bad = parseMeta(serializeMeta(m).replace('arc_01:arrow_tempest', 'arc_01:zzz|zzz:hunters_mark')).meta;
    expect(bad.heroSignature.size).toBe(0);
  });
  it('the hero sheet and the Temple action carry it into the fight config', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    const meta = rm.getMeta();
    meta.companyRoster = true; meta.recruits.push('arc_01'); meta.heroPath.set('arc_01', 'Ranger'); meta.heroXp.set('arc_01', xpForLevel(14));
    const sheet = (): ReturnType<RunManager['getHeroes']>[number] => rm.getHeroes().find((h) => h.className === 'arc_01')!;
    expect(sheet().signatures.options.length).toBe(3);
    expect(rm.templeBuy('Signature:arc_01:hunters_mark')).toBe(true);
    expect(rm.liveCombatConfig().heroSignatures.get('arc_01')).toBe('hunters_mark');
    expect(sheet().signatures.chosen).toBe('hunters_mark');
    expect(rm.templeBuy('Signature:arc_01:')).toBe(true);
    expect(rm.liveCombatConfig().heroSignatures.size).toBe(0);
  });
  it('the lab keeps a valid pick only', () => {
    const base = { ...defaultLabConfig(), heroes: [{ id: 'ftr_01' }, { id: 'hlr_01' }, { id: 'arc_01' }], level: 14, paths: { arc_01: 'Ranger' } };
    expect(normalizeLab({ ...base, signatures: { arc_01: 'hunters_mark', ftr_01: 'zzz' } }).signatures).toEqual({ arc_01: 'hunters_mark' });
    expect(normalizeLab({ ...base, signatures: undefined }).signatures).toEqual({});
  });
});
