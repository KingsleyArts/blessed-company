// New-player progression (Dec 9 session): party slots, recruitment permits and Renown, and the Training expedition. Every number is
// read from data/ProgressionData.csv and data/TutorialData.csv, written by tools/roster/roster_workbook.py from the roster workbook
// (art/roster/roster.xlsx, sheets Progression and Tutorial). Pure rules code: no Phaser imports.
import { ProgressionData, TutorialData } from '../data/generated';
import type { Reward } from './floorGenerator';

export interface ProgressionConfig {
  /** Heroes per expedition on a new save, and once the fourth slot is unlocked. */
  startingSlots: number;
  maxSlots: number;
  /** Clear this floor (Ascend from it) to unlock the fourth slot for good. */
  fourthSlotFloor: number;
  /** Permits for a standard offer (pick 1 of `offerSize`) and for hiring one chosen character. */
  permitCostStandard: number;
  permitCostDirect: number;
  offerSize: number;
  /** Permits for finishing or skipping the Training expedition, paid once per save. */
  tutorialPermits: number;
  renownPerRoom: number;
  renownPerElite: number;
  renownPerFloor: number;
  renownNewBestFloor: number;
  renownPerBoss: number;
  renownPerVictory: number;
  /** The n-th earned permit (n from 0) needs renownBase + n x renownStep Renown. */
  renownBase: number;
  renownStep: number;
  tutorialParty: string[];
  tutorialEnemyMult: number;
  questOfferSize: number; questMaxAccepted: number; questRepeatPay: number;
}

const rows = ProgressionData as readonly Record<string, unknown>[];
const raw = (key: string): string => String(rows.find((r) => r.Key === key)?.Value ?? '');
const num = (key: string, fallback: number): number => { const v = Number(raw(key)); return raw(key) !== '' && Number.isFinite(v) ? v : fallback; };

export function loadProgression(): ProgressionConfig {
  const maxSlots = Math.min(4, Math.max(1, Math.round(num('MaxPartySlots', 4))));
  return {
    startingSlots: Math.min(maxSlots, Math.max(1, Math.round(num('StartingPartySlots', 3)))),
    maxSlots,
    fourthSlotFloor: Math.max(1, Math.round(num('FourthSlotFloor', 3))),
    permitCostStandard: Math.max(0, Math.round(num('PermitCostStandard', 1))),
    permitCostDirect: Math.max(0, Math.round(num('PermitCostDirect', 3))),
    offerSize: Math.max(1, Math.round(num('OfferSize', 3))),
    tutorialPermits: Math.max(0, Math.round(num('TutorialPermits', 1))),
    renownPerRoom: num('RenownPerRoom', 1),
    renownPerElite: num('RenownPerElite', 2),
    renownPerFloor: num('RenownPerFloor', 5),
    renownNewBestFloor: num('RenownNewBestFloor', 5),
    renownPerBoss: num('RenownPerBoss', 10),
    renownPerVictory: num('RenownPerVictory', 10),
    renownBase: Math.max(1, num('RenownBase', 20)),
    renownStep: Math.max(0, num('RenownStep', 8)),
    tutorialParty: raw('TutorialParty').split('|').map((s) => s.trim()).filter((s) => s !== ''),
    tutorialEnemyMult: Math.max(0.1, num('TutorialEnemyMult', 0.8)),
    questOfferSize: Math.max(1, Math.round(num('QuestOfferSize', 3))),
    questMaxAccepted: Math.max(1, Math.round(num('QuestMaxAccepted', 3))),
    questRepeatPay: Math.max(0, Math.min(1, num('QuestRepeatPayPct', 0.5))),
  };
}
export const kProgression: ProgressionConfig = loadProgression();

/** Renown the next permit needs when `earned` permits have been earned from Renown so far. */
export const renownForPermit = (earned: number, c: ProgressionConfig = kProgression): number => Math.round(c.renownBase + Math.max(0, earned) * c.renownStep);

/** One room of a Training expedition (data/TutorialData.csv, Stage 1 or 2). Room 1 is the start room; the last room holds the crystal. */
export interface TutorialRoom {
  room: number;
  title: string;
  /** Enemy type names (Grunt, Brute, Archer, Shaman). */
  enemies: string[];
  /** The rewards shown on the doors into this room, by door (empty: gold). */
  doorRewards: Reward[];
  placeTip: string;
  fightTip: string;
  afterTip: string;
  failHint: string;
  /** After this room is won, the blessing gauge is filled to at least this share. */
  gaugeAfter: number;
}
const kRewards: readonly string[] = ['gold', 'essence', 'gear'];
const tutorialRows = (stage: number): readonly Record<string, unknown>[] =>
  (TutorialData as readonly Record<string, unknown>[]).filter((r) => (Number(r.Stage) || 1) === stage);
const toRooms = (stage: number): readonly TutorialRoom[] => tutorialRows(stage).map((r) => ({
  room: Number(r.Room) || 0,
  title: String(r.Title ?? ''),
  enemies: String(r.Enemies ?? '').split('|').map((s) => s.trim()).filter((s) => s !== ''),
  doorRewards: String(r.DoorRewards ?? '').split('|').map((s) => s.trim()).filter((s) => kRewards.includes(s)) as Reward[],
  placeTip: String(r.PlaceTip ?? ''),
  fightTip: String(r.FightTip ?? ''),
  afterTip: String(r.AfterTip ?? ''),
  failHint: String(r.FailHint ?? ''),
  gaugeAfter: Math.min(1, Math.max(0, Number(r.GaugeAfter) || 0)),
})).sort((a, b) => a.room - b.room);
/** Training 1: the fixed Training party (Stage 1 rows). */
export const kTutorialRooms: readonly TutorialRoom[] = toRooms(1);
/** Training 2 (director Dec 9): the short expedition after the player has changed the party (Stage 2 rows). */
export const kTraining2Rooms: readonly TutorialRoom[] = toRooms(2);
/** The rooms of Training `stage` (1 or 2). */
export const trainingRooms = (stage: number): readonly TutorialRoom[] => (stage === 2 ? kTraining2Rooms : kTutorialRooms);
