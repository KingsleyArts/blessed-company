// Signature abilities (guild rank plan, Phase 4; director Dec 21): one extra ability a promoted hero fires by its own condition, apart from its
// behavior slots. The table is data/SignatureData.csv; the effects are AbilityData / AbilityEffectData rows. Pure rules code.
import { SignatureData } from '../data/generated';

export interface Signature {
  id: string; advancedClass: string; name: string; text: string; abilityId: string;
  /** The condition (a behavior condition name) that sets it off, with its value and radius; the longest it waits ready before firing anyway (0: never). */
  trigger: string; triggerValue: number; triggerRadius: number; holdSeconds: number;
}

export const kSignatures: ReadonlyMap<string, Signature> = new Map((SignatureData as readonly Record<string, unknown>[]).map((r) => [String(r.Id), {
  id: String(r.Id), advancedClass: String(r.AdvancedClass), name: String(r.Name), text: String(r.Text), abilityId: String(r.AbilityId),
  trigger: String(r.Trigger), triggerValue: Number(r.TriggerValue) || 0, triggerRadius: Number(r.TriggerRadius) || 0, holdSeconds: Number(r.HoldSeconds) || 0,
} satisfies Signature]));

/** The signature a hero of `advancedClass` has when `id` is chosen; undefined when there is none or it belongs to another class. */
export const signatureFor = (id: string | undefined, advancedClass: string): Signature | undefined => {
  const s = id === undefined ? undefined : kSignatures.get(id);
  return s && s.advancedClass === advancedClass ? s : undefined;
};
/** The signature behind an ability id (a signature's ability is its own, never shared). */
const byAbility: ReadonlyMap<string, Signature> = new Map([...kSignatures.values()].map((s) => [s.abilityId, s]));
export const signatureOfAbility = (abilityId: string): Signature | undefined => byAbility.get(abilityId);
/** The signatures an advanced class may choose from, in file order. */
export const signaturesOf = (advancedClass: string): Signature[] => [...kSignatures.values()].filter((s) => s.advancedClass === advancedClass);
