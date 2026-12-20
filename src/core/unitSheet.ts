// What the laboratory's inspection panel shows of any unit on the field, hero or enemy (behavior plan, step 2b). Reads the sim only.
import type { CombatData } from './combatData';
import type { CombatSim } from './combatSim';
import type { UnitId } from './eventBus';
import { heroLabel, skillOf, type HeroSkill } from './heroSheet';
import { characterById } from './characters';
import { StatId } from './statResolver';
import type { Tactic } from './tactics/data';

export interface UnitSheet {
  id: UnitId; enemy: boolean; name: string; classification: string; level: string;
  hp: number; maxHp: number; damage: number; attackSpeed: number; rangeHexes: number; moveSpeed: number;
  skills: { name: string; text: string; kind: HeroSkill['kind'] }[];
  /** In priority order; none = the default AI. */
  behaviors: Tactic[];
  /** The key a behavior is equipped under: an enemy "<name>#<n>", a hero its class. */
  key: string;
}

const spaced = (id: string): string => id.replace(/^PLACEHOLDER_/, '').replace(/_\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');

export function unitSheet(sim: CombatSim, data: CombatData, id: UnitId, heroLevel: number): UnitSheet | undefined {
  const u = sim.getUnit(id);
  if (!u || u.summon || u.removed) return undefined;
  const who = u.enemy ? undefined : characterById(u.name);
  const enemy = u.enemy ? data.findEnemy(u.name) : undefined;
  const row = enemy ?? data.findClassRow(u.name, sim.config().heroPaths.get(u.name) ?? '');
  const ids: [string, HeroSkill['kind']][] = row
    ? [[row.AutoActionId, 'attack'], [row.AbilityId, 'ability'], ...row.ExtraAbilityIds.map((x): [string, HeroSkill['kind']] => [x, 'ability'])]
    : [];
  if (row && 'PassiveId' in row) ids.push([String(row.PassiveId), 'passive']);
  return {
    id, enemy: u.enemy,
    name: who?.Name ?? (u.enemy ? enemy?.DisplayName || spaced(u.name) : heroLabel(u.name)),
    classification: u.enemy ? [u.boss ? 'Boss' : u.elite ? 'Elite' : '', enemy?.RoleTag ?? ''].filter((s) => s !== '').join(' ') : heroLabel(who?.Class ?? u.name),
    level: u.enemy ? `Floor ${u.spawnFloor}` : `Level ${heroLevel}`,
    hp: u.alive ? Math.ceil(u.hp) : 0, maxHp: Math.ceil(sim.maxHp(u)),
    damage: u.stats.get(StatId.Damage), attackSpeed: u.stats.get(StatId.AttackSpeed), rangeHexes: sim.hexReachOf(u), moveSpeed: u.moveSpeed,
    skills: ids.filter(([x]) => x !== '').map(([x, kind]) => { const s = skillOf(x, kind); return { name: s.name === x ? spaced(x) : s.name, text: s.text, kind }; }),
    behaviors: [...sim.equippedTactics(id)],
    key: u.enemy ? sim.tacticKey(id) : who?.Class ?? u.name,
  };
}
