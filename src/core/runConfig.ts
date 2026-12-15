// RunConfig port (Core/RunConfig.h): the run layer's tunable numbers in one place. DOC values come from DESIGN-DECISIONS
// section 3; PLACEHOLDER values were drafted by the run-programmer (see the C++ header for each note).
import { EssenceConfig, shippedEssenceConfig } from './essenceConfig';
import { econNum } from './economyData';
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
    essencePerKill: econNum('EssencePerKill', 5),
    essencePerRoom: econNum('EssencePerRoom', 10),
    // Gold, gems and shop prices: data/EconomyData.csv (economy review, director Dec 15).
    goldCombat: econNum('GoldCombat', 10),
    goldElite: econNum('GoldElite', 25),
    goldRoomMult: econNum('GoldRoomMult', 1.5),
    goldBoss: econNum('GoldBoss', 50),
    goldTreasure: econNum('GoldTreasure', 15),
    shopGearPrice: econNum('ShopGearPrice', 40),
    shopEssencePrice: 70,
    shopPriceGrowth: econNum('ShopPriceGrowth', 0.1),
    gemsCombat: econNum('GemsCombat', 2),
    gemsElite: econNum('GemsElite', 5),
    gemsBoss: econNum('GemsBoss', 10),
    gemsChest: econNum('GemsChest', 4),
    shopGemEssence: econNum('ShopGemEssence', 12),
    shopGemRareEssence: econNum('ShopGemRareEssence', 20),
    shopGemBuff: econNum('ShopGemBuff', 8),
    perkPriceStep: econNum('PerkPriceStep', 0.25),
    perkMaxStacks: econNum('PerkMaxStacks', 5),
    shopGemPotion: econNum('ShopGemPotion', 6),
    potionsPerBuy: econNum('PotionsPerBuy', 2),
    potionMax: econNum('PotionMax', 6),
    potionBelow: econNum('PotionBelow', 0.35),
    potionHeal: econNum('PotionHeal', 0.4),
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
