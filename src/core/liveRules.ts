// The Gameplay Laboratory's switches, as the game itself runs them (director Dec 21): everything the director has tested in the laboratory
// is on, what has not been tested is off and stays in the code. The table is data/LiveRulesData.csv. Pure rules code.
import { LiveRulesData } from '../data/generated';
import { defaultLabConfig, normalizeLab, type LabConfig, type LabFeatures } from './labConfig';

const on = (key: keyof LabFeatures): boolean => (LiveRulesData as readonly Record<string, unknown>[]).some((r) => r.Key === key && String(r.On) === 'true');

/** The laboratory configuration the game carries into every expedition: the switches from the table; behaviors, numbers and cast times as the data has them. */
export const kLiveRules: LabConfig = normalizeLab({
  ...defaultLabConfig(),
  features: Object.fromEntries((Object.keys(defaultLabConfig().features) as (keyof LabFeatures)[]).map((k) => [k, on(k)])),
});
