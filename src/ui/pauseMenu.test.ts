import { describe, expect, it } from 'vitest';
import { data } from '../core/combatTestKit';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from '../core/runManager';
import { PauseMenu } from './pauseMenu';

describe('pause menu', () => {
  it('has the five options in order, plus Tuning only in testing builds', () => {
    expect(new PauseMenu(false).items().map((i) => i.label)).toEqual(['Continue', 'Settings', 'Controls', 'Give up', 'Quit']);
    expect(new PauseMenu(true).items().map((i) => i.label)).toEqual(['Continue', 'Settings', 'Controls', 'Give up', 'Quit', 'Tuning']);
    for (const i of new PauseMenu(true).items()) expect(i.help.length).toBeGreaterThan(10);
  });
  it('one tap selects, a second tap on the same option runs it', () => {
    const m = new PauseMenu(false);
    expect(m.tap(3)).toBeUndefined();
    expect(m.selected).toBe(3);
    expect(m.tap(3)).toBe('giveUp');
    expect(m.tap(4)).toBeUndefined();
    expect(m.tap(2)).toBeUndefined();   // tapping another option only moves the selection
    expect(m.selected).toBe(2);
  });
  it('Enter runs the selected option; arrows move and wrap', () => {
    const m = new PauseMenu(false);
    expect(m.enter()).toBe('continue');
    m.move(-1);
    expect(m.selected).toBe(4);
    expect(m.enter()).toBe('quit');
    m.move(1);
    expect(m.selected).toBe(0);
  });
  it('sub pages open, Enter and Esc go back, Esc on the main page closes', () => {
    const m = new PauseMenu(false);
    m.tap(1);
    expect(m.go(m.tap(1)!)).toBe(true);
    expect(m.page).toBe('settings');
    expect(m.tap(0)).toBeUndefined();   // taps on the options do nothing while a sub page is open
    expect(m.enter()).toBeUndefined();
    expect(m.page).toBe('main');
    m.go('controls');
    expect(m.back()).toBeUndefined();
    expect(m.page).toBe('main');
    expect(m.back()).toBe('continue');
    expect(m.go('quit')).toBe(false);
  });
  it('opening the menu again selects Continue', () => {
    const m = new PauseMenu(false);
    m.tap(4); m.go('controls');
    m.open();
    expect([m.page, m.selected]).toEqual(['main', 0]);
  });
});

describe('leaving a run', () => {
  it('Quit leaves the run saved and Continue picks it up', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, treasureChest: true, cards: true }));
    rm.startNewRun(5);
    const save = rm.getRunSave();
    expect(save).toBeTruthy();
    rm.leaveRun();
    expect(rm.getFlow().active()).toBe(false);
    expect(rm.getRunSave()).toBe(save);
    expect(rm.resumeRun(save)).toBe(true);
    expect(rm.getFlow().active()).toBe(true);
  });
  it('Give up ends the run', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true }));
    rm.startNewRun(5);
    rm.abandonRun();
    expect(rm.getFlow().active()).toBe(false);
    expect(rm.getRunSave()).toBeUndefined();
  });
});
