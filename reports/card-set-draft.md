# Card set draft: in-run upgrades for the roguelite pivot (proposal, Nov 28)

Status: **proposal for the director.** Nothing here is in code or `data/`. All numbers are DRAFT. Source of the current numbers: `data/AbilityData.csv`, `data/AbilityEffectData.csv`, `runManager.ts` `combatConfig()`.

## Rules assumed (change any of them)

- A pick is **1 of 3 cards**, offered after a cleared floor and after Elite and Boss rooms (exact cadence is the open question in `gdd-draft.md`).
- Each card has a **kind**: **Active** (changes a hero's tap ability), **Passive** (changes the class passive), **Basic** (changes the auto attack), **Synergy** (needs two named classes in the party), **Party** (any party).
- **Rarity:** Common (changes a number or adds one small rider), Rare (changes how the ability behaves), Epic (rewrites it; one per hero at most). Offers are weighted 70 / 25 / 5.
- A card is taken **once**, unless it says **Stacks**. A card is only offered if its hero is in the party.
- Cards never add flat stat ranks (that is the Essence job being replaced). Where a card raises a number, it is tied to a behaviour.
- **Exclusive pairs** (`vs`) cannot both be taken by the same hero, so builds diverge.
- Hook column: **have** = the rule exists in `CombatSim` and only needs a card row; **new** = needs a combat hook.

Current baselines: Taunt 8 s cooldown, 4 s forced aggro, 30% less damage; Healing Chorus 10 s, 1.2x heal; Execute 8 s, 3x on the weakest enemy; Bloodrush 8 s, 1.8x, 3x threat; Arcane Bloom 9 s, 3x, radius 300; Greater Spirit 30 s, lasts 20 s. Passives: Steel Arc (every 3rd swing also hits close enemies), Mercy (overheal becomes a shield, 15% max HP, 10 s), Flanker (+30% to an enemy attacking someone else), Primal Fury (below half health: +30% attack speed, 20% lifesteal), Standing Spirit, Arcane Momentum (+5% per bolt on the same target, 5 stacks).

---

## Warrior (Taunt, Steel Arc, Strike)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Rallying Cry | Active | Common | Taunt also gives every ally a 10% damage reduction for its duration. | new |
| Gravity Well | Active | Rare | Taunt drags every enemy toward the Warrior (pull, not only aggro), packing them tight. Aggro lasts 3 s instead of 4. | new |
| Iron Reprisal | Active | Rare | Damage the Warrior takes during Taunt is stored; when it ends, a shockwave deals 100% of it to every enemy in radius 300. `vs` Rallying Cry | new |
| Steel Storm | Passive | Rare | Steel Arc triggers every 2nd swing instead of every 3rd and its radius grows 25%. | have (`passiveSwingEvery`) |
| Bulwark Stance | Passive | Common | While the Warrior is above 70% health, he takes 10% less damage and generates 20% more threat. | new |
| Bloodied Banner | Passive | Epic | When the Warrior would fall, he stays at 1 HP for 3 s and Taunt resets (once per room). | new |
| Shield Bash | Basic | Common | Every 4th swing stuns the target for 1 s. | new |
| Sundering Blows | Basic | Rare | Swings strip 5% defense from the target per hit, 5 stacks, 6 s. | new (stat has `RendArmor`) |

## Priestess (Healing Chorus, Mercy, Searing Light)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Echoing Chorus | Active | Common | Healing Chorus heals again 2 s later for 50%. | new |
| Radiant Ward | Active | Rare | Healing Chorus also grants every ally a Mercy shield equal to 8% max HP, even at full health. `vs` Echoing Chorus | have (`mercy`) |
| Litany | Active | Rare | Healing Chorus cooldown drops 1 s for every ally that was below half health when cast. | new |
| Overflowing Grace | Passive | Rare | Mercy converts 150% of overheal and its cap rises to 25% max HP. | have (`mercy` numbers) |
| Martyr's Mercy | Passive | Rare | Mercy shields explode when they expire, dealing the unspent shield to the closest enemy. | new |
| Last Rites | Passive | Epic | The first hero to fall each floor is revived at 30% health by the Priestess (once per floor). | new |
| Searing Chain | Basic | Common | Searing Light jumps to a second enemy for 50%. | new |
| Gentle Hands | Basic | Common | Her heal basic attack also gives the target 10% damage reduction for 3 s. | new |

## Mage (Arcane Bloom, Arcane Momentum, Bolt)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Lingering Bloom | Active | Rare | Arcane Bloom leaves a field for 4 s that deals 40% of its damage per second. | new |
| Twin Bloom | Active | Rare | Arcane Bloom fires a second time 1.5 s later at the same point. `vs` Lingering Bloom | new |
| Wide Bloom | Active | Common | Arcane Bloom radius +30%, cooldown +1 s. | have (effect Duration column) |
| Overcharged Momentum | Passive | Rare | Momentum goes to 8 stacks and no longer resets when the target changes, only when the Mage casts Bloom. | have (`momentum`) |
| Mana Surge | Passive | Common | After Bloom, the next 3 bolts attack 40% faster. | new |
| Glass Cannon | Passive | Epic | Mage deals +40% damage but enemies target her first when she attacks from within 500 units. | new |
| Piercing Bolt | Basic | Common | Bolts pass through and hit a second enemy behind the first for 60%. | new (stat has `MultiShot`) |
| Chain Lightning | Basic | Rare | Every 4th bolt bounces to 3 enemies. `vs` Piercing Bolt | new (stat has `BounceShot`) |

## Assassin (Execute, Flanker, Fast strikes)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Coup de Grace | Active | Rare | Execute deals 6x to an enemy under 30% health, and its cooldown resets if it kills. | new |
| Shadowstep | Active | Common | Execute teleports behind the target and removes his threat for 2 s. | new |
| Blade Dance | Active | Rare | Execute becomes three 1.2x hits on three different enemies. `vs` Coup de Grace | new |
| Backstab | Passive | Common | Flanker bonus rises from +30% to +60%. | have (`flankerBonus`) |
| Opportunist | Passive | Rare | Flanker also applies to enemies that are stunned, taunted or casting. | new |
| Ghost | Passive | Epic | After a kill, the Assassin cannot be targeted for 2 s. | new |
| Quick Hands | Basic | Common | Each hit has a 15% chance to grant a free extra attack. | new (stat has `RapidFire`) |
| Poisoned Edges | Basic | Common | Hits apply poison for 15% of damage per second for 4 s; stacks 3 times. | new |

## Barbarian (Bloodrush, Primal Fury, Swing)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Chain Rush | Active | Rare | Bloodrush kills reset its cooldown to 2 s and the next rush starts from there. | new |
| Rampage | Active | Rare | Bloodrush becomes three quick hits on one target at 80% each. `vs` Chain Rush | new |
| Dragged Under | Active | Common | The target of Bloodrush is held in place for 1.5 s. | new |
| Blood Price | Passive | Rare | Primal Fury triggers below 75% health instead of 50%, but the Barbarian loses 1% max health per second while it is active. | have (`lowHealthPassives`) |
| Undying Fury | Passive | Epic | Primal Fury doubles in strength below 25% health and the Barbarian survives one fatal blow per floor at 1 HP. | new |
| Thick Skin | Passive | Common | Primal Fury also gives 20% damage reduction. | have (effect rows) |
| Cleaving Swings | Basic | Common | Swings hit the target and the enemy beside it for 50%. | new |
| Frenzied Grip | Basic | Common | Each swing on the same target adds 4% attack speed, up to 5 stacks. | new |

## Summoner (Greater Spirit, Standing Spirit, Spirit Bolt)

| Card | Kind | Rarity | Effect | Hook |
|---|---|---|---|---|
| Twin Greaters | Active | Rare | Greater Spirit summons two spirits with 60% power each. | new |
| Eternal Guardian | Active | Rare | Greater Spirit never expires while the Summoner lives, but the cooldown starts when it falls. | have (`greaterSpiritPersists`) |
| Spirit Burst | Active | Common | Greater Spirit explodes when it expires, dealing 150% of its damage in radius 300. | new |
| Bonded Spirit | Passive | Common | The standard spirit copies 30% of the Summoner's crit and attack speed. | new |
| Healing Wisp | Passive | Rare | The standard spirit also heals the lowest ally for 25% of its damage. | new |
| Legion | Passive | Epic | A second standard spirit follows the party. | new |
| Piercing Spirit Bolt | Basic | Common | Spirit Bolt passes through to a second enemy. | new |
| Soul Siphon | Basic | Common | Spirit Bolt kills restore 5% of the Summoner's health. | new |

## Synergy cards (both classes must be in the party)

| Card | Needs | Effect | Hook |
|---|---|---|---|
| Pull and Bloom | Warrior + Mage | Enemies pulled by Taunt take 25% more damage from Arcane Bloom for 4 s. | new |
| Frozen Fury | Warrior + Mage | Arcane Bloom landing on Taunted enemies slows them 30% for 3 s. | new |
| Shield Wall | Warrior + Priestess | Warrior Taunt triggers an instant 30% Mercy shield on him. | new |
| Sanctified Steel | Priestess + any melee | Healing Chorus grants +20% attack speed to melee allies for 5 s. | new |
| Mending Bloom | Priestess + Mage | Arcane Bloom heals allies standing in its area for 3% max HP per second. | new |
| Pack Hunters | Assassin + Barbarian | Bloodrush on a target gives the Assassin +40% damage on it for 5 s. | new |
| Bonded Fury | Barbarian + Priestess | Healing the Barbarian below half health extends Primal Fury by 5 s. | new |
| Spirit Link | Summoner + Warrior | Greater Spirit shares 25% of the Warrior's incoming damage. | new |

## Party cards (any team)

| Card | Rarity | Effect | Hook |
|---|---|---|---|
| Second Wind | Common | After each room, heroes regain 8% max HP. (Recovery without Rest rooms.) | new |
| Veteran Tactics | Common | Cooldowns start 25% charged at the start of each room. | have (`holdCooldowns`) |
| Fortune's Edge | Common | The next miracle costs 20% less gauge. | have (`MiracleConfig`) |
| Gauge Surge | Rare | Kills add 15% more gauge. | have (`MiracleConfig`) |
| Mender's Instinct | Rare | The first heal each fight is free of cooldown. | new |
| Boss Slayer | Rare | +25% damage to Elites and Bosses. | new |
| Overtime | Epic | Every cooldown ability is cast twice per 20 s fight instead of its normal cadence. | new |

---

## Counts and reading

- 48 hero cards (8 per class), 8 synergy, 7 party: 63 total. Per class: 3 Active, 3 Passive, 2 Basic.
- About a fifth use effects that already exist in `CombatSim` (`have`). The rest need new hooks; the cheapest start is the 12 **have** cards, since they only need a card table and the run-state list.
- Epics: Bloodied Banner, Last Rites, Glass Cannon, Ghost, Undying Fury, Legion, Overtime. Overtime and Legion are the likeliest to break balance (draft the numbers last).
- Risk: Chain Rush plus Frenzied Grip on the Barbarian and Coup de Grace on the Assassin can snowball into one-hero carry builds. Rarity weighting and the `vs` pairs are the first guard; the soak bot (`npm run soak`) should test top builds once cards are in.
- Tuning menus and the soak bot would need to apply a card list.

## Questions for the director

1. Is the 8-per-class split (3 Active, 3 Passive, 2 Basic) the right shape, or fewer, better cards?
2. Should the exclusive pairs (`vs`) exist, or may a hero stack everything?
3. Do Epics need a Temple unlock before they enter the pool?
4. Which cards should be built first as a test slice? Recommended: Lingering Bloom, Gravity Well, Pull and Bloom, Overflowing Grace, Backstab, Second Wind.

---

## Built on branch `roguelite-cards` (Nov 28)

All 63 cards are implemented and the live game uses them on this branch (`cards: true` in `RunScene`); `main` still has the Essence sidebar. Everything is gated so a fight without cards is bit-identical (the golden fixtures and the 805-test fast suite pass).

**How picks are earned (DRAFT, `kRoomsPerPick = 3` in `runFlow.ts`)**
- one pick per 3 cleared ordinary rooms, one for every Elite win, one for every boss win, one for every treasure chest opened (the chest now holds a card instead of gear), and one for every floor cleared;
- Elite, boss and chest picks lean toward Rare and Epic (the offer's rare bonus 15 / 30 / 15%); gear still drops from Elites and bosses;
- Auto takes the rarest card on offer; with Auto off the player chooses.

**Where the code is**
- `src/core/cards.ts`: the 63 cards, `CARD_NUM` (every number a card uses), offer rolling and the deck rules (exclusive pairs, one Epic per hero, party-gated synergy cards).
- `src/core/combatSim.ts`: card hooks in the damage, heal, kill, cast, tick and step paths; they cost nothing when no card is in play.
- `src/core/runFlow.ts`, `runManager.ts`, `runSave.ts`: picks, the offer, saving and resuming them.
- `src/game/hud.ts`: the pick screen, the "Picks" pill, and the hero panel that replaces the Essence menu in card mode.
- `src/core/heroSheet.ts`: `heroSkillsWithCards` folds each taken card into the skill it changes.

**Hero panel (replaces the Essence menu in card mode):** shows the selected hero's attack, ability and passive. A skill with cards shows its normal description and, under it in gold, one line per card saying what the skill does because of it. Taken party cards get their own entry.

**Changes from the proposal above (so the cards read honestly)**
- Sundering Blows: each strike makes the target take 5% more damage from everyone (5 stacks, 6 s), instead of stripping defense.
- Bloodied Banner: once per fight. Undying Fury's one-per-floor survival is separate.
- Bonded Spirit: the standing spirit pulses 30% faster than the Summoner. Healing Wisp: the spirit's heals also strike the closest enemy.
- Fortune's Edge: miracles cost 20% less (permanently, not just the next one). Mender's Instinct: healing abilities start every fight ready. Overtime: cooldowns recover 35% faster.
- Shadowstep and Ghost use a "hidden" status: enemies skip that hero when choosing a target (they fall back to him if everyone is hidden).
- Gravity Well pulls enemies to 170 units from the Warrior.

**Not built / known gaps**
- The Essence sidebar code and its stat ranks are still in the code (used when `cards` is off); nothing in card mode spends Essence, and Essence pays out as before but is unused.
- Party Luck and the Temple's stat unlocks are untouched; how Temple unlocks should feed the card pool is still the open design question.
- No reroll, no skip. A pick with nothing left to offer is dropped.
- The soak bot (`npm run soak`) does not use cards; balance of the pick rate and the cards is untested.
