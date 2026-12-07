import { describe, expect, it } from 'vitest';
import { TipTracker, kHowToPlayLines, kTipIds, kTips, type TipContext } from './helpTips';

const heroes: TipContext = { screen: 'heroes', essencePick: false, miracleReady: false };
const run: TipContext = { screen: 'run', essencePick: false, miracleReady: false };

describe('how-to-play help', () => {
  it('keeps the Company Office panel to 4 lines at most', () => {
    expect(kHowToPlayLines.length).toBeGreaterThan(0);
    expect(kHowToPlayLines.length).toBeLessThanOrEqual(4);
  });

  it('has a tip for each of the four first-run moments', () => {
    expect([...kTipIds].sort()).toEqual(['crystal', 'essence', 'miracles', 'party']);
    for (const id of kTipIds) expect(kTips[id].text).not.toBe('');
  });

  it('shows the party tip on the party screen until dismissed', () => {
    const t = new TipTracker();
    expect(t.current(heroes)).toBe('party');
    t.dismiss('party');
    expect(t.current(heroes)).toBeUndefined();
  });

  it('shows nothing on other screens', () => {
    expect(new TipTracker().current({ screen: 'other', essencePick: true, miracleReady: true })).toBeUndefined();
  });

  it('orders the run tips: Essence pick, miracles, then crystal', () => {
    const t = new TipTracker();
    const all: TipContext = { screen: 'run', essencePick: true, miracleReady: true };
    expect(t.current(all)).toBe('essence');
    t.dismiss('essence');
    expect(t.current(all)).toBe('miracles');
    t.dismiss('miracles');
    expect(t.current(all)).toBe('crystal');
    t.dismiss('crystal');
    expect(t.current(all)).toBeUndefined();
  });

  it('waits for a ready miracle, then keeps its tip until dismissed', () => {
    const t = new TipTracker();
    expect(t.current(run)).toBe('crystal');
    expect(t.current({ ...run, miracleReady: true })).toBe('miracles');
    expect(t.current(run)).toBe('miracles');
  });

  it('does not bring back a tip dismissed in an earlier session', () => {
    const first = new TipTracker();
    first.dismiss('party');
    const later = new TipTracker([...first.dismissedIds(), 'unknown']);
    expect(later.current(heroes)).toBeUndefined();
    expect(later.dismissedIds()).toEqual(['party']);
  });
});
