// Hero XP and levels (director Nov 30, replacing the Temple's stat blessings). Every hero that goes on an expedition earns XP, win or lose; levels give
// small flat growth. Until a hero is promoted (class upgrade, built later) the level stops at kLevelCapBase with XP banked; promotion lifts it to
// kLevelCapPromoted. DRAFT numbers: tune with the soak (reports/temple-rework.md). Pure rules code.
import type { CombatSim } from './combatSim';
import { shippedEssenceConfig } from './essenceConfig';
import type { MetaSave } from './metaSave';
import { isPromoted, promotedBranch } from './promotion';
import { ModKind, ModSource, StatId } from './statResolver';

export const kLevelCapBase = 10;
export const kLevelCapPromoted = 20;

export const kXp = { perKill: 1, perRoom: 6, perBossFloor: 25, newBestFloor: 20, benchedShare: 0.25 };
/** Growth per level above 1, as a share of the class's base stat. */
export const kLevelGrowth = { damage: 0.02, health: 0.03, attackSpeed: 0.005 };
/** An unlocked tier 1 stat (Crit, Range, Heal Power...) grows by this many of its old Essence ranks per level above 1. DRAFT. */
export const kStatRanksPerLevel = 3;

/** Total XP a hero needs to stand at level `level` (level 1 needs none). */
export const xpForLevel = (level: number): number => (level <= 1 ? 0 : Math.round(60 * Math.pow(level, 1.35)));

export function levelFromXp(xp: number, cap: number = kLevelCapBase): number {
  let l = 1;
  while (l < cap && xp >= xpForLevel(l + 1)) ++l;
  return l;
}

export const heroXp = (m: MetaSave, className: string): number => Math.max(0, m.heroXp.get(className) ?? 0);
/** Promotion (promotion.ts) lifts a hero's cap from 10 to 20. */
export const heroLevelCap = (m: MetaSave, className: string): number => (isPromoted(m, className) ? kLevelCapPromoted : kLevelCapBase);
export const heroLevel = (m: MetaSave, className: string): number => levelFromXp(heroXp(m, className), heroLevelCap(m, className));

/** XP progress inside the current level: have, need (need is 0 at the cap). */
export function heroXpProgress(m: MetaSave, className: string): { level: number; have: number; need: number; capped: boolean } {
  const level = heroLevel(m, className), xp = heroXp(m, className);
  if (level >= heroLevelCap(m, className)) return { level, have: 0, need: 0, capped: true };
  const base = xpForLevel(level);
  return { level, have: xp - base, need: xpForLevel(level + 1) - base, capped: false };
}

export interface ExpeditionXpInput { kills: number; roomsCleared: number; floorReached: number; victory: boolean }

/** XP each hero on the expedition earns: kills, rooms, a boss per floor finished, and a bonus for a new best floor. */
export function expeditionXp(r: ExpeditionXpInput, newBest: boolean): number {
  const bossFloors = Math.max(0, r.victory ? r.floorReached : r.floorReached - 1);
  return Math.max(0, r.kills) * kXp.perKill + Math.max(0, r.roomsCleared) * kXp.perRoom + bossFloors * kXp.perBossFloor + (newBest ? kXp.newBestFloor : 0);
}

export interface XpAward { gained: Map<string, number>; levelUps: { className: string; from: number; to: number }[] }

/** Adds `xp` to every participant and `benchedShare` of it to every other owned hero. Returns what each gained and who levelled up. */
export function awardXp(m: MetaSave, participants: readonly string[], owned: readonly string[], xp: number): XpAward {
  const out: XpAward = { gained: new Map(), levelUps: [] };
  if (xp <= 0) return out;
  for (const c of owned) {
    const part = participants.includes(c);
    const gain = part ? Math.round(xp) : Math.round(xp * kXp.benchedShare);
    if (gain <= 0) continue;
    const before = heroLevel(m, c);
    m.heroXp.set(c, Math.min(2000000000, heroXp(m, c) + gain));
    out.gained.set(c, gain);
    const after = heroLevel(m, c);
    if (after > before) out.levelUps.push({ className: c, from: before, to: after });
  }
  return out;
}

/** Percent modifiers (ModSource.Level) a hero of `level` carries: flat growth per level above 1. */
export function levelBonus(level: number): { damage: number; health: number; attackSpeed: number } {
  const n = Math.max(0, level - 1);
  return { damage: n * kLevelGrowth.damage, health: n * kLevelGrowth.health, attackSpeed: n * kLevelGrowth.attackSpeed };
}

/** The flat bonuses an unlocked stat gives a hero of `className` at `level`: the stat, and how much (per-rank value x ranks per level x levels above 1). */
export function unlockedStatBonuses(unlocked: readonly string[], className: string, level: number): { name: string; stat: StatId; value: number }[] {
  const out: { name: string; stat: StatId; value: number }[] = [];
  const n = Math.max(0, level - 1);
  if (n === 0) return out;
  for (const d of shippedEssenceConfig().stats) {
    if (d.tier < 1 || !unlocked.includes(d.name)) continue;
    if (d.classes.length > 0 && !d.classes.includes(className)) continue;
    out.push({ name: d.name, stat: d.stat, value: d.bonusPerRank * kStatRanksPerLevel * n });
  }
  return out;
}

/** Pushes each party unit's level bonus into the sim (idempotent; same max-HP rule as gear and Essence). Returns the units updated. */
export function applyLevelsToSim(sim: CombatSim, meta: MetaSave): number {
  let n = 0;
  for (const cu of sim.getUnits()) {
    if (cu.enemy || cu.summon || cu.removed) continue;
    const u = sim.mutableUnit(cu.id);
    if (!u) continue;
    const before = sim.maxHp(u);
    u.stats.removeBySource(ModSource.Level);
    const b = levelBonus(heroLevel(meta, u.name));
    if (b.damage > 0) u.stats.addModifier(StatId.Damage, ModKind.Percent, b.damage, ModSource.Level);
    if (b.health > 0) u.stats.addModifier(StatId.Health, ModKind.Percent, b.health, ModSource.Level);
    if (b.attackSpeed > 0) u.stats.addModifier(StatId.AttackSpeed, ModKind.Percent, b.attackSpeed, ModSource.Level);
    for (const sb of unlockedStatBonuses(meta.unlockedStats, u.name, heroLevel(meta, u.name))) u.stats.addModifier(sb.stat, ModKind.Flat, sb.value, ModSource.Level);
    for (const bm of promotedBranch(meta, u.name)?.mods ?? []) u.stats.addModifier(bm.stat, bm.kind, bm.value, ModSource.Level);
    const after = sim.maxHp(u);
    if (after > before) {
      if (u.alive) u.hp += after - before;
    } else if (u.hp > after) u.hp = after;
    ++n;
  }
  return n;
}
