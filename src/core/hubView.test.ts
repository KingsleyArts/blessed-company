import { describe, expect, it } from 'vitest';
import type { HeroSheet } from './heroSheet';
import { heroWaiting, rankGains, sortRoster, waitingList } from './hubView';
import { kRanks } from './rank';

const sheet = (className: string, over: Partial<HeroSheet> = {}): HeroSheet => ({
  className, label: className, role: 'Tank', owned: true, active: true, note: '', level: 1, xp: { have: 0, need: 1, capped: false },
  stats: [], skills: [], promotion: { paths: [], chosen: '', atLevel: 10, fee: 0, canPromote: false },
  signatures: { options: [], chosen: '', atLevel: 14 }, rank: 'F', basicClass: 'BasicFighter',
  behaviors: { slots: 1, available: 2, rows: [], options: [], pending: 0 }, ...over,
});

describe('guild hall view', () => {
  it('lists each pending choice of an owned hero and none for others', () => {
    const h = sheet('a', {
      promotion: { paths: [{ id: 'x', name: 'Ranger', blurb: '' }], chosen: '', atLevel: 10, fee: 0, canPromote: true },
      signatures: { options: [{ id: 's', name: 'S', text: '', behavior: false }], chosen: '', atLevel: 14 },
      behaviors: { slots: 1, available: 4, rows: [], options: [{ id: 'b', name: 'B', text: '' }], pending: 2 },
    });
    expect(heroWaiting(h).map((w) => [w.kind, w.tab])).toEqual([['promotion', 'overview'], ['signature', 'skills'], ['behavior', 'behaviors']]);
    expect(heroWaiting({ ...h, owned: false })).toEqual([]);
    expect(heroWaiting({ ...h, signatures: { ...h.signatures, chosen: 's' } }).map((w) => w.kind)).toEqual(['promotion', 'behavior']);
  });

  it('puts party heroes first and permits last', () => {
    const open = { behaviors: { slots: 1, available: 4, rows: [], options: [{ id: 'b', name: 'B', text: '' }], pending: 1 } };
    const list = waitingList([sheet('bench', open), sheet('front', open)], ['front'], 2);
    expect(list.map((w) => w.hero)).toEqual(['front', 'bench', '']);
    expect(list[2].text).toBe('2 recruitment letters to spend');
    expect(waitingList([], [], 0, 3).map((w) => w.text)).toEqual(['Recruits are waiting for your pick']);
  });

  it('sorts owned heroes first, by rank, level or class', () => {
    const list = [sheet('low', { level: 2 }), sheet('high', { level: 12, rank: 'B' }), sheet('gone', { owned: false, level: 20, rank: 'S' })];
    expect(sortRoster(list, 'rank').map((h) => h.className)).toEqual(['high', 'low', 'gone']);
    expect(sortRoster(list, 'level').map((h) => h.className)).toEqual(['high', 'low', 'gone']);
    expect(sortRoster([sheet('m', { basicClass: 'BasicMage' }), sheet('f')], 'class').map((h) => h.className)).toEqual(['f', 'm']);
  });

  it('says what each rank gives', () => {
    expect(rankGains(kRanks[0])).toEqual(['1 behavior slot', '2 behaviors known at most']);
    expect(rankGains(kRanks.find((r) => r.id === 'B')!)).toContain('Advanced class');
  });
});
