// Choosing a signature (guild rank plan, Phase 5; director Dec 21): a promoted hero that has reached the rank that unlocks signatures (A, data/RankData.csv
// Unlocks) picks one of its advanced class's signatures; the pick is free to change between fights. Pure rules code.
import { heroLevel } from './heroLevel';
import type { MetaSave } from './metaSave';
import { heroPath } from './promotion';
import { levelHasUnlock } from './rank';
import { kSignatures, signaturesOf, type Signature } from './signature';

export type SignatureRefusal = '' | 'not promoted' | 'rank too low' | 'no such signature';

/** Whether the hero may use a signature: it is promoted and its level has reached the rank that brings them. */
export const signatureOpen = (m: MetaSave, heroId: string): boolean => heroPath(m, heroId) !== undefined && levelHasUnlock(heroLevel(m, heroId), 'Signature');
/** The signatures the hero may choose from (none until it is promoted and at the rank). */
export const signatureChoicesOf = (m: MetaSave, heroId: string): Signature[] => {
  const path = heroPath(m, heroId);
  return path && signatureOpen(m, heroId) ? signaturesOf(path.id) : [];
};
/** The hero's chosen signature when it is valid now; a pick that no longer fits (a different class, a lower rank) is not used. */
export const chosenSignature = (m: MetaSave, heroId: string): Signature | undefined => {
  const id = m.heroSignature.get(heroId);
  return id === undefined ? undefined : signatureChoicesOf(m, heroId).find((s) => s.id === id);
};
/** Picks (or, with '', clears) the hero's signature. */
export function chooseSignature(m: MetaSave, heroId: string, signatureId: string): SignatureRefusal {
  if (signatureId === '') { m.heroSignature.delete(heroId); return ''; }
  if (heroPath(m, heroId) === undefined) return 'not promoted';
  if (!signatureOpen(m, heroId)) return 'rank too low';
  if (!kSignatures.has(signatureId) || !signatureChoicesOf(m, heroId).some((s) => s.id === signatureId)) return 'no such signature';
  m.heroSignature.set(heroId, signatureId);
  return '';
}
/** Hero id -> signature id for every hero whose pick is valid now, as the combat sim reads it (CombatConfig.heroSignatures). */
export const signatureIds = (m: MetaSave): Map<string, string> => {
  const out = new Map<string, string>();
  for (const heroId of m.heroSignature.keys()) { const s = chosenSignature(m, heroId); if (s) out.set(heroId, s.id); }
  return out;
};
