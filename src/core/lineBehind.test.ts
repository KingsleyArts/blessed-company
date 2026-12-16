// Which enemy stands directly behind an attack's target (the Archer's Piercing Arrow Essence uses it).
import { describe, expect, it } from 'vitest';
import { pierceVictim, thrustFrame } from './lineBehind';
import { NEAR } from './combatTestKit';

describe('line-behind geometry', () => {
  const from = { x: 0, y: 0 };
  const target = { x: 150, y: 0 };
  it('measures along and across the attack line', () => {
    const f = thrustFrame(from, target, { x: 300, y: 30 })!;
    NEAR(f.along, 150, 1e-9);
    NEAR(Math.abs(f.across), 30, 1e-9);
    expect(thrustFrame(from, from, { x: 5, y: 5 })).toBeUndefined();
  });
  it('picks an enemy directly behind the target, not beside it, in front of it, behind her or too far', () => {
    const behind = { x: 300, y: 20 };
    expect(pierceVictim(from, target, [behind], 250, 100)).toBe(behind);
    expect(pierceVictim(from, target, [{ x: 150, y: 200 }], 250, 100)).toBeUndefined();   // beside the target
    expect(pierceVictim(from, target, [{ x: 80, y: 0 }], 250, 100)).toBeUndefined();   // in front of it
    expect(pierceVictim(from, target, [{ x: -100, y: 0 }], 250, 100)).toBeUndefined();   // behind her
    expect(pierceVictim(from, target, [{ x: 450, y: 0 }], 250, 100)).toBeUndefined();   // past the line's length
    expect(pierceVictim(from, target, [{ x: 300, y: 80 }], 250, 100)).toBeUndefined();   // outside the line's width
    expect(pierceVictim(from, target, [target], 250, 100)).toBeUndefined();   // the target itself
  });
  it('takes the nearest one behind the target and follows the attack direction', () => {
    const near = { x: 280, y: 0 }, far = { x: 380, y: 0 };
    expect(pierceVictim(from, target, [far, near], 250, 100)).toBe(near);
    const diag = { x: 100, y: 100 };
    const behindDiag = { x: 200, y: 200 };
    expect(pierceVictim(from, diag, [behindDiag, { x: 200, y: 0 }], 250, 100)).toBe(behindDiag);
  });
});
