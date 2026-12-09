// RunConfig port (Core/RunConfig.h): the run layer's tunable numbers in one place. DOC values come from DESIGN-DECISIONS
// section 3; PLACEHOLDER values were drafted by the run-programmer (see the C++ header for each note).
import { EssenceConfig, shippedEssenceConfig } from './essenceConfig';
import { defaultConfig, type Config } from './floorGenerator';

export interface RunConfig {
  essencePerKill: number;
  essencePerRoom: number;
  goldCombat: number;
  goldElite: number;
  /** Gold a Gold-reward room pays, as a multiple of goldCombat (other reward rooms pay no gold; PLACEHOLDER, beta phase 2). */
  goldRoomMult: number;
  goldBoss: number;
  goldTreasure: number;
  /** The gold goblin's prices on floor 1 (DRAFT, director Nov 29); each later floor adds shopPriceGrowth of the base. */
  shopGearPrice: number;
  shopEssencePrice: number;
  shopPriceGrowth: number;
  /** Gems (the in-run currency, director Nov 29): earned per room won (and per chest), spent on Essence and buffs. DRAFT. */
  gemsCombat: number;
  gemsElite: number;
  gemsBoss: number;
  gemsChest: number;
  shopGemEssence: number;
  shopGemRareEssence: number;
  shopGemBuff: number;
  /** Run-long shop perks (director Dec 8): each purchase adds a stack; the price rises by this share of the base per stack owned; stacks are capped. */
  perkPriceStep: number;
  perkMaxStacks: number;
  /** The party potion belt (director Dec 8): gems per purchase, charges a purchase adds, charges the belt holds, the health share a hero drops below, and the heal. */
  shopGemPotion: number;
  potionsPerBuy: number;
  potionMax: number;
  potionBelow: number;
  potionHeal: number;
  startParty: string[];
  rescueClass: string;
  waveMinSeconds: number;
  waveMaxSeconds: number;
  endRunAfterBossFloor: boolean;
  /** The boss room holds the Goblin Champion alone (it calls its own reinforcements) instead of an ordinary pack. Off keeps the Unreal parity behaviour. */
  championBoss: boolean;
  essence: EssenceConfig;
  floor: Config;
}

export function defaultRunConfig(): RunConfig {
  return {
    essencePerKill: 5,
    essencePerRoom: 10,
    goldCombat: 10,
    goldElite: 25,
    goldRoomMult: 1.5,
    goldBoss: 50,
    goldTreasure: 15,
    shopGearPrice: 40,
    shopEssencePrice: 70,
    shopPriceGrowth: 0.1,
    gemsCombat: 2,
    gemsElite: 5,
    gemsBoss: 10,
    gemsChest: 4,
    shopGemEssence: 12,
    shopGemRareEssence: 20,
    shopGemBuff: 8,
    perkPriceStep: 0.25,
    perkMaxStacks: 5,
    shopGemPotion: 6,
    potionsPerBuy: 2,
    potionMax: 6,
    potionBelow: 0.35,
    potionHeal: 0.4,
    startParty: ['Warrior', 'Mage'],
    rescueClass: 'Priest',
    waveMinSeconds: 6,
    waveMaxSeconds: 12,
    endRunAfterBossFloor: true,
    championBoss: false,
    essence: shippedEssenceConfig(),
    floor: defaultConfig(),
  };
}

export function cloneRunConfig(c: RunConfig): RunConfig {
  return { ...c, startParty: [...c.startParty], essence: c.essence.clone(), floor: structuredClone(c.floor) };
}
