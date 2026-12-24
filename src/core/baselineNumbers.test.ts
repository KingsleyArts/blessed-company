// The director's baseline (Dec 20): the numbers tested in the laboratory. It reads the data files directly, not the rule suites' pins.
import { describe, expect, it } from 'vitest';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { kBasicClasses } from './characters';
import { loadCombatData } from './combatData';

const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)!;

describe('the director\'s baseline numbers', () => {
  it('gives each enemy and everything built on it the tested health', () => {
    const health: Record<string, number> = { Grunt: 26.56, Archer: 23.24, Brute: 66.41, Shaman: 39.85 };
    const own = ['KoboldWarrior', 'KoboldSorcerer', 'DragonkinKnight', 'Drake'];   // Dragon's Sanctum has numbers of its own (director Dec 23)
    for (const e of data.enemies) {
      const want = own.includes(e.Name) ? undefined : health[e.Base || e.Name];
      if (want !== undefined) expect(e.BaseStats.HP, e.Name).toBeCloseTo(want, 4);
    }
  });

  it('gives the Healer and the Caster the tested damage, reach, cast time and cooldowns', () => {
    expect(data.findClassRow('BasicHealer')!.BaseStats.Damage).toBeCloseTo(7.4074, 4);
    expect(data.findClassRow('BasicCaster')!.BaseStats.Damage).toBeCloseTo(9.56, 4);
    const of = (id: string) => kBasicClasses.find((k) => k.Class === id)!;
    expect([of('BasicHealer').HexReach, of('BasicCaster').HexReach, of('BasicCaster').AutoCastTime]).toEqual([4, 4, 1.5]);
    expect([data.findAbility('SoothingWave')!.Cooldown, data.findAbility('ManaBurst')!.Cooldown]).toEqual([6, 8]);
  });

  it('brings the advanced Healers and Casters in step with the basic ones (draft ratios)', () => {
    expect(data.findAbility('ArcaneBloom')!.Cooldown).toBeCloseTo(7.2, 4);
    expect(data.findAbility('ArcLightning')!.Cooldown).toBeCloseTo(7.2, 4);
    expect(data.findAbility('GreaterSpirit')!.Cooldown).toBe(15);
    expect(data.findClassRow('hlr_01', 'Priest')!.ActiveCooldown).toBe(7);
  });
});
