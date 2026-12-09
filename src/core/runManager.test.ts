// The live run manager (runManager.ts) driven headless: frame ticks, Auto, the walk hook, the Temple and the saved meta.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { FightState } from './combatSim';
import { Dir } from './floorGenerator';
import { hexCenter, hexKey, partyZone, sameHex, worldToHex } from './hexGrid';
import { parseMeta } from './metaSave';
import { MemoryMetaStore, RunChange, RunManager, makeRunManagerOptions, type TransitionHook, type WalkStep } from './runManager';

/** Ticks at 60 fps until `until` holds or the time runs out (game seconds). */
function runFor(rm: RunManager, seconds: number, until: () => boolean = () => false): number {
  let t = 0;
  while (t < seconds && !until()) {
    rm.tick(1 / 60);
    t += 1 / 60;
  }
  return t;
}

/** A walk hook that finishes each walk after `delay` seconds of ticks (the room view's job). */
class DelayHook implements TransitionHook {
  pending: { left: number; done: () => void } | undefined;
  walks: WalkStep[][] = [];
  cancels = 0;
  constructor(private readonly delay: number) {}
  play(steps: WalkStep[], _speed: number, done: () => void): void {
    this.walks.push(steps);
    this.pending = { left: this.delay, done };
  }
  cancel(): void { this.pending = undefined; ++this.cancels; }
  advance(dt: number): void {
    if (!this.pending) return;
    this.pending.left -= dt;
    if (this.pending.left <= 0) {
      const d = this.pending.done;
      this.pending = undefined;
      d();
    }
  }
}

describe('RunManager (live)', () => {
  it('a manual run starts its first fight at once and fights in real time', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const changes: RunChange[] = [];
    rm.onChange((c) => changes.push(c));
    expect(rm.startRunWithFights(7)).toBe(true);
    expect(changes.slice(0, 3)).toEqual([RunChange.RunStarted, RunChange.MapChanged, RunChange.FightStarted]);
    const sim = rm.getSim()!;
    expect(sim.getState()).toBe(FightState.Running);
    rm.tick(1.0);
    expect(sim.getTime()).toBeCloseTo(1.0, 5);   // 1x: one second of frame time is 30 sim steps
    rm.setCombatSpeed(4);
    rm.tick(0.5);
    expect(Math.abs(sim.getTime() - 3.0)).toBeLessThan(0.05);   // the accumulator keeps the sub-step remainder
    rm.setCombatSpeed(0);   // paused
    const t = sim.getTime();
    rm.tick(1.0);
    expect(sim.getTime()).toBe(t);
  });

  it('auto plays a whole run to its end without a view', () => {
    const store = new MemoryMetaStore();
    const rm = new RunManager(data, store);
    rm.startRunWithFights(3);
    rm.setCombatSpeed(10);
    rm.setAuto(true);
    runFor(rm, 3600, () => !rm.getFlow().active());
    expect(rm.getFlow().active()).toBe(false);
    const r = rm.getRunResults();
    expect(r.valid).toBe(true);
    expect(r.floorReached).toBeGreaterThanOrEqual(1);
    expect(rm.isAuto()).toBe(false);   // Auto ends with the run
    const saved = parseMeta(store.text!);
    expect(saved.ok).toBe(true);
    expect(saved.meta.gold).toBe(rm.getMeta().gold);
  });

  it('moves wait for the walk, and the next fight is staged while the party walks in', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const hook = new DelayHook(1.5);
    rm.setTransitionHook(hook);
    rm.startRunWithFights(11);
    rm.setCombatSpeed(10);
    runFor(rm, 600, () => !rm.getFlow().fightPending() || !rm.getFlow().active());
    expect(rm.getFlow().active()).toBe(true);
    const f = rm.getFlow().currentFloor();
    const here = f.nodes[rm.getFlow().currentNode()];
    const dir = [Dir.North, Dir.East, Dir.South, Dir.West].find((d) => here.door[d] >= 0)!;
    const target = here.door[dir];
    expect(rm.moveDirection(dir)).toBe(true);
    expect(rm.isTransitioning()).toBe(true);
    expect(hook.walks.at(-1)).toEqual([{ dir, fromNode: f.nodes.indexOf(here), toNode: target }]);
    expect(rm.getPartyEntry()).toBe((dir + 2) % 4);
    expect(rm.moveDirection(dir)).toBe(false);   // refused while walking
    const wasFight = rm.getFlow().fightPending();
    if (wasFight) expect(rm.isStaged()).toBe(true);
    for (let i = 0; i < 200 && rm.isTransitioning(); ++i) {
      rm.tick(1 / 60);
      hook.advance(1 / 60);
    }
    expect(rm.isTransitioning()).toBe(false);
    if (wasFight) {
      expect(rm.isStaged()).toBe(false);
      expect(rm.getSim()!.getState()).toBe(FightState.Running);
    }
  });

  it('auto keeps going after a teleport into a start room with no fight (seeds 7 and 99 stalled before) and never idles: every run ends', () => {
    let reachedFloor2 = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {   // beta: no kill shortcut and no free revive, so some bot seeds end on floor 1
      const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));   // a party with no healer dies on floor 1 now
      const hook = new DelayHook(1);
      rm.setTransitionHook(hook);
      rm.startRunWithFights(seed);
      rm.setCombatSpeed(10);
      rm.setAuto(true);
      let floor2 = false;
      for (let t = 0; t < 4000 && rm.getFlow().active(); t += 1 / 30) {
        hook.advance(1 / 30);
        rm.tick(1 / 30);
        if (rm.getFlow().cardsEnabled() && rm.getFlow().currentOffer().length > 0) rm.pickCard(0);   // Auto never answers a pick or a Recovery room itself
        if (rm.inRecovery()) rm.chooseRecovery(rm.recoveryFallen()[0]?.id);
        if (rm.getFlow().getRun().floorNumber >= 2) floor2 = true;
      }
      if (floor2) ++reachedFloor2;
      expect(rm.getFlow().active(), `seed ${seed}: the run reached its end instead of idling`).toBe(false);
    }
    expect(reachedFloor2).toBeGreaterThan(0);
  });

  it('temple purchases and the party picker are saved and survive a reload', () => {
    const store = new MemoryMetaStore();
    const rm = new RunManager(data, store);
    rm.getMeta().gold = 200;
    expect(rm.getTempleSnapshot().valid).toBe(true);
    expect(rm.templeBuy('Gear:Warrior:0')).toBe(true);
    expect(rm.templeBuy('Gear:Warrior:0')).toBe(false);   // too expensive for what is left
    const reloaded = new RunManager(data, store);
    const t = reloaded.getTempleSnapshot();
    const gear = t.items.find((i) => i.id === 'Gear:Warrior:0')!;
    expect(gear.level).toBe(1);
    expect(t.essence).toBe(rm.getMeta().gold);
    expect(t.roster.map((r) => `${r.label}:${r.owned ? 1 : 0}${r.active ? 1 : 0}`)).toEqual(['Warrior:11', 'Mage:11', 'Assassin:10', 'Priestess:10', 'Barbarian:00', 'Summoner:00', 'Dragoon:10']);
    expect(reloaded.templeBuy('Party:Assassin')).toBe(true);
    expect(new RunManager(data, store).getTempleSnapshot().roster.find((r) => r.className === 'Assassin')!.active).toBe(true);
    // The party picker decides the next run's party.
    const third = new RunManager(data, store);
    third.startRunWithFights(5);
    expect(third.getFlow().getRun().party).toEqual(['Warrior', 'Mage', 'Assassin']);
    expect(third.getTempleSnapshot().valid).toBe(false);   // no Temple during a run
    expect(third.templeBuy('Gear:Mage:0')).toBe(false);
  });

  it('a corrupt save starts fresh and is kept aside', () => {
    const store = new MemoryMetaStore();
    store.text = 'garbage';
    let kept = '';
    store.keepCorrupt = (t: string): void => { kept = t; };
    const rm = new RunManager(data, store);
    expect(rm.getMeta().gold).toBe(0);
    expect(kept).toBe('garbage');
  });

  it('miracles cast through the manager spend the gauge', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    rm.startRunWithFights(9);
    const sim = rm.getSim()!;
    sim.getGauge().add(1000);
    const hero = sim.getUnits().find((u) => !u.enemy)!;
    hero.hp = sim.maxHp(hero) * 0.5;
    const before = sim.getGauge().value();
    const r = rm.castMiracle(0, hero.id);
    expect(r.result).toBe(0);
    expect(sim.getGauge().value()).toBeLessThan(before);
  });

  it('Heal and Shield can be cast between fights; a held Shield starts with the next fight; Smite needs a fight (director, Nov 19)', () => {
    let checked = false;
    for (let seed = 11; seed < 40 && !checked; ++seed) {
      const rm = new RunManager(data, new MemoryMetaStore());
      const hook = new DelayHook(1.5);
      rm.setTransitionHook(hook);
      rm.startRunWithFights(seed);
      rm.setCombatSpeed(10);
      runFor(rm, 600, () => !rm.getFlow().fightPending() || !rm.getFlow().active());
      if (!rm.getFlow().active()) continue;
      const sim = rm.getSim()!;
      expect(sim.getState()).not.toBe(FightState.Running);
      sim.getGauge().add(1000);
      expect(rm.miracleReady(0)).toBe(true);    // Divine Healing
      expect(rm.miracleReady(1)).toBe(true);    // Divine Shield
      expect(rm.miracleReady(2)).toBe(false);   // Divine Smite: nothing to strike
      const hero = sim.getUnits().find((u) => !u.enemy && !u.summon && u.alive)!;
      hero.hp = sim.maxHp(hero) * 0.5;
      const g0 = sim.getGauge().value();
      expect(rm.castMiracle(0, hero.id).result).toBe(0);
      expect(hero.hp).toBeGreaterThan(sim.maxHp(hero) * 0.5);
      expect(sim.getGauge().value()).toBeLessThan(g0);
      expect(rm.castSmiteAt(0, 0).result).toBe(1);   // FightNotRunning
      const shielded = rm.castMiracle(1, hero.id);
      expect(shielded.result).toBe(0);
      const full = sim.getUnit(shielded.on)!.shieldLeft;
      expect(full).toBeGreaterThan(0);

      const here = rm.getFlow().currentFloor().nodes[rm.getFlow().currentNode()];
      const dir = [Dir.North, Dir.East, Dir.South, Dir.West].find((d) => here.door[d] >= 0)!;
      expect(rm.moveDirection(dir)).toBe(true);
      if (!rm.getFlow().fightPending()) continue;   // walked into an empty room: try another seed
      const name = hero.name;
      const staged = sim.getUnits().find((u) => u.name === name)!;
      expect(staged.shieldLeft).toBe(full);   // kept through PrepareNextFight
      for (let i = 0; i < 200 && rm.isTransitioning(); ++i) {
        rm.tick(1 / 60);
        hook.advance(1 / 60);
      }
      expect(sim.getState()).toBe(FightState.Running);
      const inFight = sim.getUnits().find((u) => u.name === name)!;
      expect(inFight.shieldLeft).toBeGreaterThan(0);
      expect(inFight.shieldLeft).toBeLessThanOrEqual(full);
      checked = true;
    }
    expect(checked).toBe(true);
  });
});

describe('hex placement (director Dec 8)', () => {
  const start = (): RunManager => {
    const rm = new RunManager(data, new MemoryMetaStore());
    rm.setPlacementMode(true);
    rm.startRunWithFights(7);
    return rm;
  };

  it('the first fight waits for the party to be placed, with everyone on a hex', () => {
    const rm = start();
    const sim = rm.getSim()!;
    expect(rm.isPlacing()).toBe(true);
    expect(sim.getState()).toBe(FightState.NotStarted);
    rm.tick(2.0);
    expect(sim.getTime()).toBe(0);   // nothing moves while placing
    const heroes = rm.placementHeroes();
    expect(heroes.length).toBeGreaterThanOrEqual(2);
    const zone = new Set(rm.placementZone().map(hexKey));
    const seen = new Set<string>();
    for (const h of heroes) { expect(zone.has(hexKey(h.hex))).toBe(true); seen.add(hexKey(h.hex)); }
    for (const e of rm.placementEnemies()) { expect(zone.has(hexKey(e))).toBe(false); seen.add(hexKey(e)); }
    expect(seen.size).toBe(heroes.length + rm.placementEnemies().length);   // one unit per hex
    for (const u of sim.getUnits()) { const c = hexCenter(worldToHex(u.x, u.y)); expect(u.x).toBeCloseTo(c.x, 6); expect(u.y).toBeCloseTo(c.y, 6); }
  });

  it('a hero moves to a free zone hex, swaps with another hero, and cannot leave the zone', () => {
    const rm = start();
    const [a, b] = rm.placementHeroes();
    const free = rm.placementZone().find((h) => !rm.placementHeroes().some((p) => sameHex(p.hex, h)))!;
    expect(rm.placeHero(a.name, free)).toBe(true);
    expect(rm.placementHeroes().find((h) => h.name === a.name)!.hex).toEqual(free);
    expect(rm.placeHero(a.name, b.hex)).toBe(true);   // swap
    expect(rm.placementHeroes().find((h) => h.name === a.name)!.hex).toEqual(b.hex);
    expect(rm.placementHeroes().find((h) => h.name === b.name)!.hex).toEqual(free);
    const outside = rm.placementEnemies()[0];
    expect(rm.placeHero(a.name, outside)).toBe(false);
  });

  it('intent lines point each enemy at the nearest hero, and follow a hero that moves', () => {
    const rm = start();
    const sim = rm.getSim()!;
    const nearest = (ex: number, ey: number): string => {
      let best = '', bd = Infinity;
      for (const u of sim.getUnits()) { if (u.enemy || u.summon) continue; const d = Math.hypot(u.x - ex, u.y - ey); if (d < bd - 1e-9) { bd = d; best = u.name; } }
      return best;
    };
    const lines = rm.placementIntents();
    expect(lines.length).toBe(rm.placementEnemies().length);
    for (const l of lines) expect(l.hero).toBe(nearest(l.from.x, l.from.y));
    expect(rm.placementIntents()).toEqual(lines);   // no randomness: asking twice gives the same lines
    // Putting a hero on the hex nearest to the first enemy makes that hero its target.
    const e = lines[0].from;
    const hex = [...rm.placementZone()].sort((a, b) => Math.hypot(hexCenter(a).x - e.x, hexCenter(a).y - e.y) - Math.hypot(hexCenter(b).x - e.x, hexCenter(b).y - e.y))[0];
    const hero = rm.placementHeroes().find((h) => h.name !== lines[0].hero)!;
    rm.placeHero(hero.name, hex);
    expect(rm.placementIntents()[0].hero).toBe(hero.name);
  });

  it('hero intent lines match the targets the heroes take once the fight starts', () => {
    const rm = start();
    const sim = rm.getSim()!;
    const lines = rm.placementHeroIntents();
    expect(lines.length).toBeGreaterThan(0);
    const expected = sim.heroIntents().map((i) => [i.hero, i.target]);
    rm.confirmPlacement();
    rm.tick(0.1);
    for (const [h, t] of expected) {
      const u = sim.getUnit(h)!;
      expect(u.target).toBe(t);
    }
  });

  it('the live game has no bodyguard: a Crushing Blow stays on the hero it was aimed at', () => {
    const rm = start();
    expect(rm.getSim()!.config().swingBodyguard.size).toBe(0);
  });

  it('Start Fight begins the fight from the placed positions', () => {
    const rm = start();
    const [a] = rm.placementHeroes();
    const target = rm.placementZone().find((h) => !rm.placementHeroes().some((p) => sameHex(p.hex, h)))!;
    rm.placeHero(a.name, target);
    rm.confirmPlacement();
    expect(rm.isPlacing()).toBe(false);
    const sim = rm.getSim()!;
    expect(sim.getState()).toBe(FightState.Running);
    const u = sim.getUnits().find((q) => !q.enemy && q.name === a.name)!;
    const c = hexCenter(target);
    expect(Math.abs(u.x - c.x)).toBeLessThan(5);   // nothing has moved yet
  });

  it('Auto skips placement, and turning it on while placing starts the fight', () => {
    const rm = start();
    expect(rm.isPlacing()).toBe(true);
    rm.setAuto(true);
    expect(rm.isPlacing()).toBe(false);
    expect(rm.getSim()!.getState()).toBe(FightState.Running);
  });

  it('without placement mode a fight starts at once (headless runs and tests)', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    rm.startRunWithFights(7);
    expect(rm.isPlacing()).toBe(false);
    expect(rm.getSim()!.getState()).toBe(FightState.Running);
  });

  it('the zone of the entry door is where the party stands in later rooms', () => {
    expect(partyZone(3, 2400, 1400, 150).length).toBeGreaterThan(8);
  });
});
