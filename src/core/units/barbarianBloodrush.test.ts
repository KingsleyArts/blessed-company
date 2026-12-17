// Barbarian tank kit (director Nov 21): Rage and Bloodrush (rush, 180% damage).
import { describe, it } from 'vitest';
import { CombatSim } from '../combatSim';
import { kNoUnit } from '../eventBus';
import { StatId } from '../statResolver';
import { CHECK, Freeze, NEAR, Place, StepTicks, data, oldAbilityData } from '../combatTestKit';

const tough = (s: CombatSim, id: number, hp = 1e7): void => {
  s.mutableUnit(id)!.stats.setBase(StatId.Health, hp);
  s.mutableUnit(id)!.hp = hp;
};

describe('units: Barbarian Bloodrush and Rage', () => {
  it('DataValuesMatchTheSpec', () => {
    const rage = oldAbilityData.findAbility('Rage')!;
    const br = oldAbilityData.findAbility('Bloodrush')!;
    NEAR(rage.Cooldown, 16, 1e-9);
    NEAR(br.Cooldown, 8, 1e-9);
    NEAR(oldAbilityData.findEffect('Bloodrush_1')!.Value, 1.8, 1e-6);
    NEAR(oldAbilityData.findEffect('Rage_1')!.Value, 0.3, 1e-6);
    NEAR(oldAbilityData.findEffect('Rage_2')!.Value, 0.2, 1e-6);
    CHECK(data.findClassRow('Barbarian')!.AbilityId === 'Bloodrush' && data.findClassRow('Barbarian')!.PassiveId === 'PrimalFury');   // Nov 23: Bloodrush is the active, Rage became the passive
  });
  it('BloodrushPrefersTheEnemyAttackingAVulnerableAlly', () => {
    const s = new CombatSim(data, 1);
    const b = s.addPartyUnit('Barbarian');
    const m = s.addPartyUnit('Mage');
    const near = s.addEnemy('Grunt', 1);
    const far = s.addEnemy('Grunt', 1);
    for (const id of [b, m, near, far]) { Freeze(s, id); tough(s, id); }
    Place(s, b, 0, 0);
    Place(s, m, 900, 0);
    Place(s, near, 300, 0);
    Place(s, far, 850, 0);
    s.mutableUnit(far)!.target = m;
    s.mutableUnit(near)!.target = b;
    s.startFight();
    let chosen = kNoUnit;
    for (let i = 0; i < 20 * 30 && chosen === kNoUnit; ++i) {
      s.step();
      if (s.getUnit(b)!.rushLeft > 0) chosen = s.getUnit(b)!.rushTarget;
    }
    CHECK(chosen === far);
  });
  it('BloodrushRefundsItsCooldownWhenNoTargetExists', () => {
    const s = new CombatSim(data, 1);
    const b = s.addPartyUnit('Barbarian');
    Freeze(s, b);
    s.startFight();
    StepTicks(s, 5);
    CHECK(s.getUnit(b)!.rushLeft === 0);
  });
});
