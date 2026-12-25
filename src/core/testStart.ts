// Test starts (director Dec 24): a ready-made party for one dungeon, so it can be played without climbing through the ones before it.
// The rows are data/TestStartData.csv; used by the development playtest only. Pure rules code.
import { TestStartData, TestStartUnlockData } from '../data/generated';
import { kStarters } from './behaviorPool';
import { characterById } from './characters';
import { kDungeons } from './dungeon';
import { xpForLevel } from './heroLevel';
import { resetProgress, type MetaSave } from './metaSave';
import { completeTraining2 } from './roster';
import { kDefaultTile } from './labConfig';
import { kTactics } from './tactics/data';
import { gearKey, GearSlot } from './temple';

export interface TestStartHero { id: string; level: number; gear: number; path: string; signature: string; behaviors: string[] }

export const testStartOf = (dungeon: string): TestStartHero[] => TestStartData.filter((r) => r.Dungeon === dungeon)
  .map((r) => ({ id: r.Hero, level: Number(r.Level), gear: Number(r.Gear), path: r.Path, signature: r.Signature, behaviors: r.Behaviors.split('|').filter((b) => b !== '') }));

/** Puts the save where a company stands on reaching `dungeon`: the dungeons before it won, and the test party trained and equipped. */
export function applyTestStart(m: MetaSave, dungeon: string): boolean {
  const party = testStartOf(dungeon), at = kDungeons.findIndex((d) => d.id === dungeon);
  if (at < 0 || party.length === 0) return false;
  const seed = m.saveSeed;
  resetProgress(m);   // nothing from the playtest's earlier party (sockets, vows, upgrades) may change the fights
  m.saveSeed = seed;
  m.vows = [];
  completeTraining2(m);
  for (const u of TestStartUnlockData.filter((r) => r.Dungeon === dungeon)) {
    if (u.Kind === 'Stat' && !m.unlockedStats.includes(u.Id)) m.unlockedStats.push(u.Id);
    else if (u.Kind === 'Essence' && !m.essenceUnlocks.includes(u.Id)) m.essenceUnlocks.push(u.Id);
    else if (u.Kind === 'Sanctum') m.sanctum.set(u.Id, Number(u.Value));
  }
  m.notices = m.notices.filter((n) => n !== 'tutorial' && n !== 'permit' && n !== 'slot4');
  for (const d of kDungeons.slice(0, at)) {
    m.dungeonsWon.push(d.id);
    if (d === kDungeons[0]) m.bestFloor = d.floors; else m.dungeonBest.set(d.id, d.floors);
  }
  if (at > 0) m.bossKills = 1;
  m.dungeonSite = dungeon;
  m.slot4 = party.length > 3;
  m.activeParty = party.map((h) => h.id);
  for (const h of party) {
    m.heroXp.set(h.id, xpForLevel(h.level));
    m.heroPath.set(h.id, h.path);
    m.heroSignature.set(h.id, h.signature);
    const cls = characterById(h.id)!.Class;
    const learned = h.behaviors.filter((b) => !(kStarters.get(cls) ?? []).includes(b) && !kTactics.get(b)?.signature);   // starters and signature behaviors come by themselves
    if (learned.length) m.heroKnown.set(h.id, learned);
    m.heroTactics.set(h.id, [...h.behaviors, kDefaultTile]);
    for (const s of [GearSlot.Weapon, GearSlot.Armor]) m.gearLevels.set(gearKey(cls, s), h.gear);
  }
  return true;
}
