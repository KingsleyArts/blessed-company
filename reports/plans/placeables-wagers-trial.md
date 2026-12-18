# Trial plan: placeable items and room wagers

Dec 18. A plan only: nothing is built. Every number below is a DRAFT that needs the director's approval.

## What we want to learn
With the formation now remembered, does each room still ask for a decision before the fight?

## Room wagers
One offer on the placement screen. Take it or ignore it; Start Fight works either way. None in Training or boss rooms.

| Wager | Cost to the party | Pays if the room is won |
|---|---|---|
| Hardened | Enemies have 25% more health | +8 gold |
| Reinforced | One more Goblin Grunt | +8 gold |
| Dry Belt | Potions do not fire | +6 gold |
| Against the Clock | Nothing; pays only if won within 25 s | +10 gold |

For scale: a combat room pays 10 gold, an Elite 25, and a shop gear upgrade costs 40.

Dry Belt is offered only when the party holds a potion. A wager is rolled from the fight seed, so a resumed run shows the same one.

## Placeable items
Single use, placed during placement, gone when the fight starts. One per room. The party holds at most 3. None of them lingers as a trap on the floor: that stays the Trapper's skill.

| Item | Where it goes | Effect |
|---|---|---|
| Hunter's Mark | One enemy | Heroes who can reach it attack it first; it takes 15% more damage until it falls |
| Firebomb | Any hex outside the party's third | Bursts as the fight starts: enemies on it and on the hexes next to it lose 20% of max health |
| War Standard | A free hex in the party's third | Heroes on the hexes next to it deal 15% more damage for the whole fight |

The Mark and the Firebomb depend on where the enemies stand, so they ask for a new decision even when the formation stays put.

Against Elites and bosses the Firebomb does half damage, and the Mark adds half as much damage.

## How the party gets items (director's choice)
1. **A free pick of 1 of 3 after every second won combat room (recommended).** Tests whether placing is fun without touching the gold economy.
2. Buy them with gold on the placement screen, 6 gold each. Adds a spending choice, but competes with the goblin's shop and needs more balancing.
3. Both: one free at run start, more for gold.

## Build order
Each step is tested, committed and shown before the next. All on one branch, behind a switch in the tuning menu so it can be turned off.

1. **Wagers.** `data/WagerData.csv`, the roll and payout in `src/core/`, one panel on the placement screen.
2. **Firebomb alone.** `data/PlaceableData.csv`, the burst at fight start, choosing and undoing its hex, a code-drawn marker and blast.
3. **Hunter's Mark, War Standard, and how items are earned.** Held items go in the run save.
4. **Playtest.** Add use of both wagers and items to the live soak so whole runs still complete.

`src/core/` changes get a code review before any merge.

## Risks to watch
- **The Mark has one right answer.** If it always goes on the Shaman or the Archer, it is a chore rather than a choice.
- **The Firebomb speeds up easy rooms too much.** Enemies have not moved when it bursts, so it always lands. Watch clear times in early rooms.
- **Items must be visible.** Show what each one will hit before Start Fight is pressed.

## How we judge it
Play three runs with the switch on, then answer:
- Did you move the item to a different spot from room to room?
- Did you both take and skip wagers? Always taking one means it is too cheap; never taking one means it pays too little.
- Did placement take longer in a way you liked?
- Did fights get longer? Compare room clear times with the switch off.

If wagers work and items do not, keep the wagers and drop the items.
