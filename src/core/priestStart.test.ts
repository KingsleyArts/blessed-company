import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { makeMeta, parseMeta, serializeMeta } from './metaSave';
import { RunFlow } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { parseRunSave, serializeRunSave } from './runSave';

const game = (store = new MemoryMetaStore()): RunManager => new RunManager(data, store, makeRunManagerOptions({ priestFromStart: true }));
const layout = (f: RunFlow): string => f.getRun().floor.nodes.map((n) => `${n.id}:${n.type}:${n.hasCrystal}`).join(',');
const storeWith = (edit: (m: ReturnType<typeof makeMeta>) => void): MemoryMetaStore => {
  const store = new MemoryMetaStore();
  const m = makeMeta();
  edit(m);
  store.save(serializeMeta(m));
  return store;
};

describe('Priestess from the start', () => {
  it('a new game starts Warrior, Mage and Priestess on the small first floor', () => {
    const rm = game();
    rm.startNewRun(21);
    const run = rm.getFlow().getRun();
    expect(run.party).toEqual(['Warrior', 'Mage', 'Priest']);
    expect(run.floor.isTutorial).toBe(true);
  });

  it('the small first floor stops once the player has reached floor 2', () => {
    const rm = game(storeWith((m) => { m.bestFloor = 2; }));
    rm.startNewRun(21);
    expect(rm.getFlow().getRun().floor.isTutorial).toBe(false);
  });

  it('an older save gets her in a free slot and keeps a full party as it was', () => {
    const open = storeWith((m) => { m.activeParty = ['Warrior', 'Assassin']; });
    game(open).grantStartingPriest();
    const a = parseMeta(open.load()!).meta;
    expect(a.priestUnlocked).toBe(true);
    expect(a.activeParty).toEqual(['Warrior', 'Assassin', 'Priest']);

    const full = storeWith((m) => { m.activeParty = ['Warrior', 'Mage', 'Assassin', 'Barbarian']; });   // a locked hero in the saved party is dropped, freeing a slot
    game(full).grantStartingPriest();
    const b = parseMeta(full.load()!).meta;
    expect(b.priestUnlocked).toBe(true);
    expect(b.activeParty).toEqual(['Warrior', 'Mage', 'Assassin', 'Priest']);
  });

  it('benching her is kept', () => {
    const store = new MemoryMetaStore();
    const rm = game(store);
    rm.grantStartingPriest();
    expect(rm.setParty(['Warrior', 'Mage'])).toBe(true);
    rm.grantStartingPriest();
    expect(rm.getParty()).toEqual(['Warrior', 'Mage']);
  });

  it('a saved run resumes on the same floor', () => {
    const a = new RunFlow();
    a.setStartParty(['Warrior', 'Mage', 'Priest']);
    a.setPriestStart(true);
    a.start(33, false);
    const text = serializeRunSave({ flow: a.checkpoint(), units: [], gauge: 0 });
    const b = new RunFlow();
    expect(b.restore(parseRunSave(text)!.flow)).toBe(true);
    expect(layout(b)).toBe(layout(a));
    expect(b.checkpoint().priestStartTutorial).toBe(true);
  });

});
