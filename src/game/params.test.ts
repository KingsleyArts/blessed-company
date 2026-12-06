import { describe, expect, it } from 'vitest';
import { readParams } from './params';

const kCheats = '?seed=5&floor=10&priest=1&boss=1&bossHp=0.1&bossDmg=0&mult=0.1&cast=0&test=1&reset=1';

describe('query options', () => {
  it('the public build ignores every option that changes the game or the save', () => {
    expect(readParams(kCheats, false)).toEqual(readParams('', false));
    expect(readParams('', false).testing).toBe(false);
  });

  it('the public build still takes the performance caps', () => {
    const p = readParams('?fps=30&dpr=1.5', false);
    expect([p.fps, p.dpr]).toEqual([30, 1.5]);
  });

  it('a debug build reads them, with testing on unless turned off', () => {
    const p = readParams(kCheats, true);
    expect([p.floor, p.boss, p.reset, p.testing]).toEqual([10, true, true, true]);
    expect(readParams('', true).testing).toBe(true);
    expect(readParams('?test=0', true).testing).toBe(false);
  });
});
