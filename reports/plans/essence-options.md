# Options for eight older Essences

Dec 17. The director chose the recommended option for all eight; they are built (see "Built" at the end). The same day the threat mechanic was removed from the game entirely, so the options below that mention threat or enemy attention are history.

These eight Essences measured oddly in the trial fights (`scripts/essenceTrial.ts`: 240 fights with and without the Essence, floor 2, level 10 party). A new number will not fix them; each needs a rule change or a decision to leave it. The recommended option is first in each list.

All eight are shared with the older six-hero mode, so a change applies there too.

## 1. Ghost (Assassin, Epic)

Text: after a kill the Assassin cannot be targeted for 1 / 1.5 / 2 s.

Measured: fights 13.8% shorter and 12 more points of fights won, the same at every rank. Enemies drop the Assassin the moment it hides and pick another hero by threat; they do not come back when the hide ends. So the length of the hide does not matter.

- **A (recommended). Enemies return when the hide ends.** An enemy that was attacking the Assassin goes back to it once the hide is over, unless its new target has drawn more threat. The hide then buys 1 / 1.5 / 2 s of safety, and the rank matters.
- **B. Make it one rank.** Keep the rule as it plays now and say so: one rank, no rank-ups. It stays the strongest Essence in the trial.
- **C. Limit how often.** Keep the rule, but it works once every 10 / 8 / 6 s.

## 2. Glass Cannon (Mage, Epic)

Text: the Mage deals 20 / 30 / 40% more damage but draws 1.75 / 2.1 / 2.5 times the enemy attention.

Measured: 12 more points of fights won, and the party loses 10 points less health. At Rank I the Mage even deals less damage in total, yet the party wins more. Enemies walk past the front line to reach the Mage and are hit on the way, so the drawback helps.

- **A (recommended). Change the drawback to damage taken.** The Mage deals 20 / 30 / 40% more and takes 30% more damage. No change to enemy attention. The drawback then costs something.
- **B. Keep the attention rule, lower the bonus.** 10 / 15 / 20% more damage. The odd behaviour stays.
- **C. Leave it.**

## 3. Twin Greaters (Summoner, Rare)

Text: Greater Spirit calls a second spirit that follows with 30 / 45 / 60% of its strength.

Measured: the party loses 9 points less health at every rank. The second spirit is worth most as another body for enemies to hit, and that is the same at any strength.

- **A (recommended). The second spirit cannot be targeted.** Only its strength counts, so the rank matters and the Essence stops being a free shield.
- **B. Make it one rank at 60%.** Honest about how it plays; still strong for a Rare.
- **C. Shorter life.** The second spirit lasts 40 / 60 / 80% as long as the first.

## 4. Shadowstep (Assassin, Common)

Text: Execute teleports the Assassin behind the target and makes no threat. It also cuts the threat the Assassin already has by 10 / 20 / 30%.

Measured: the same at every rank, and fights are 3% longer. The teleport and "no threat" are the whole Essence; the threat cut hardly shows.

- **A (recommended). One rank, and drop the threat cut.** "Execute teleports the Assassin behind the target and makes no threat." Simple and true.
- **B. A bigger cut.** 30 / 45 / 60%.
- **C. Leave it.**

The name is also used by the Rogue's basic active (Backstab is shown as "Shadowstep"). Whichever option is chosen, I suggest renaming this Essence. Suggested: **Unseen Strike**.

## 5. Chain Rush (Barbarian, Rare)

Text: a Bloodrush kill cuts Bloodrush's remaining cooldown by 50 / 75 / 100%.

Measured: almost no effect. Bloodrush goes for a hero in trouble's attacker and hits for 180%, which seldom kills.

- **A (recommended). Count a kill soon after.** If the enemy Bloodrush hit dies within 3 s, by anyone's hand, the cooldown is cut.
- **B. No kill needed.** Bloodrush on an enemy below half health comes back 2 / 3 / 4 s sooner.
- **C. Leave it** as a rare, lucky bonus.

## 6. Coup de Grace (Assassin, Rare)

Text: Execute deals 1.5 / 1.75 / 2 times damage to an enemy under 30% health, and comes back at once if it kills.

Measured: fights under 1% shorter. Execute picks the enemy with the least health, but that enemy is seldom under 30%.

- **A (recommended). Raise the line to half health.** Under 50% instead of 30%.
- **B. Count health as a share.** Execute picks the enemy with the lowest share of health left instead of the least health, so it finds wounded enemies. This changes Execute for every Assassin with this Essence only.
- **C. Leave it.**

## 7. Spirit Burst (Summoner, Common)

Text: Greater Spirit explodes when it fades, hurting every enemy close by for 75 / 112 / 150% damage.

Measured: no effect. Greater Spirit lasts 20 s and most rooms end before it fades.

- **A (recommended). Burst on arrival too.** The spirit bursts when it is called and again when it fades.
- **B. Burst when destroyed or when the room is cleared** does nothing useful; not recommended.
- **C. Pulse instead.** The spirit bursts every 8 s for 40 / 60 / 80%.

## 8. Soul Siphon (Summoner, Common)

Text: each enemy the Summoner or the spirits kill restores 2.5 / 3.75 / 5% of the Summoner's health.

Measured: no effect. The Summoner stands at the back and is seldom hurt.

- **A (recommended). Heal whoever needs it.** Each such kill heals the most hurt hero for 2.5 / 3.75 / 5% of that hero's health.
- **B. Heal the whole party** for 1 / 1.5 / 2%.
- **C. Leave it.**

## Not in this list

Still open from the new classes' Essences (see `advanced-classes-review.md`): Second Arrow and Bait need a new rule, Long Arc gains little from ranks, and Silencing Shot needs a look in play.

## Built (Dec 17)

Measured as before: 240 fights with and without the Essence, floor 2, level 10 party. Health lost is in points of party health; a minus is better.

| Essence | What was built | Rank I | Rank III |
|---|---|---|---|
| Ghost | Enemies that were attacking the Assassin return to it when the hide ends | fights 6.1% shorter, 5.0 more points of wins | 8.8% shorter, 5.8 more points |
| Glass Cannon | Drawback is now 30% more damage taken; no pull on enemies | fights 1.8% longer, 3.5 more health lost | 1.7% shorter, 1.3 more health lost |
| Twin Greaters | Enemies cannot target the second spirit, and its healing now follows its share of strength | 2.9 less health lost | 5.3 less health lost |
| Unseen Strike (was Shadowstep) | One rank; Execute teleports behind the target, nothing else | fights 1.9% longer | same (one rank) |
| Chain Rush | Counts when the enemy Bloodrush hit dies within 3 s, by anyone | fights 1.0% shorter | 1.5% shorter |
| Coup de Grace | Line raised from 30% to 50% health | fights 1.4% shorter | 1.9% shorter |
| Spirit Burst | Bursts when the spirit is called and when it fades | fights 0.8% shorter | 1.6% shorter |
| Soul Siphon | A kill heals the most hurt hero | 0.2 less health lost | 0.5 less health lost |

What the numbers say:

- **Ghost and Twin Greaters** now grow with rank, which was the aim. Ghost is weaker than before and still the Assassin's best Essence.
- **Twin Greaters had a second fault.** Enemies already ignored spirits while a hero lived, so "cannot be targeted" alone changed little. The real cause of the flat ranks was that the second spirit healed at full strength at every rank. Its healing now follows its 30 / 45 / 60%.
- **Glass Cannon is now weak for an Epic.** At Rank I it costs more than it gives. The 30% drawback probably wants to be lower, or to shrink with rank.
- **Chain Rush, Coup de Grace, Spirit Burst and Soul Siphon** work as written now but are still small (under 2%). Spirit Burst's arrival burst often hits nothing because the spirit appears beside the Summoner at the back.
- **Bulwark Stance** lost its "draws more enemy attention" half with the threat removal; it is now only the damage reduction.
