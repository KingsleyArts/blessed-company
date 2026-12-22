# Guild requests: a small quest system (DRAFT, Dec 22, 2026)

Status: DRAFT for the director (you chose "draft a small quest system", Dec 22). Nothing built, nothing in `docs/` edited. All numbers are placeholders. Name: "requests" avoids clashing with the dungeon "expedition"; "quest" is the player word on the board.

## 1. Goal
Add content beyond clearing floors: a reason to bring a different party, try a different dungeon or a different build, without a new combat mode. A quest is a goal that an ordinary expedition can meet. No new rooms, no new fights.

## 2. Rules (proposed)
1. **The board offers 3 requests**, per expedition (the game has no clock): the board refreshes after each finished expedition (a new set of 3; unfinished ones stay, up to 3 accepted at once).
2. **Accept before you depart.** A quest counts only for the expedition(s) after it is accepted. Progress is read from the run, so nothing changes inside combat.
3. **Reward: Guild Marks and Renown only**, a little more than a plain run pays; a rare "Gear level" or recruitment letter reward is possible later but is not in v1 (gear and sigils are on hold).
4. **Rank does not depend on quests.** Hero rank stays level-based. Quests never unlock rules; they pay currencies. (If you want some quests to open a dungeon, that is v2.)
5. **Failing costs nothing.** A quest simply stays open until you meet it or drop it.
6. **A quest is checked from facts the run already records** (`runStats`, the expedition report): floors reached, enemies defeated by kind, heroes lost, party shape, time, gold.

## 3. Quest kinds (v1, six; each is a goal on one expedition)
| Kind | Example | Reads |
|---|---|---|
| Reach | Reach floor 5 in the Infested Forest | best floor this run, dungeon |
| Hunt | Defeat 20 Goblins in one expedition | kills by enemy kind |
| Flawless | Clear 3 floors with no hero knocked out | knockouts per floor |
| Small party | Reach floor 4 with two heroes | party size |
| Class | Reach floor 4 with a Priest and no Warrior | party classes |
| Boss | Defeat the Champion before floor 10 ends | boss kill |
Later (v2 ideas): Collect (find N gold), Speed (clear in under N minutes), Behavior (win a fight with a given behavior), Signature (win using a signature).

## 4. How they connect
- **Board** (the Guild Hall home): shows the 3 offers and the accepted list; accept and drop are one tap. Accepted quests show on the party strip as a small checklist.
- **Result card and Archive:** shows each quest met, the pay, and what is still open.
- **Rank link, light only:** quest difficulty scales with the dungeon, and the board offers kinds suited to the party's average rank (an F-rank party is not offered a floor-9 Reach).
- **Data:** `data/QuestData.csv` (Id, Kind, Dungeon, Target, Value, Marks, Renown, MinRank, Text); progress is a small block in the meta save (`quests=accepted ids and counts`); `src/core/quests.ts` pure rules (offer, accept, drop, progress from a run result, pay). Tests: offers are valid and never repeat, progress counts only after accept, pay once, old saves load.
- **UE port:** pure rules and CSV carry over; the board is one screen.

## 5. Decisions for the director (recommended first)
1. **Offer rhythm:** (a) a new set of 3 after each expedition; (b) a fixed list that never changes (a quest log, each done once); (c) both: a fixed list plus 3 repeatable ones.
2. **Repeatable?** (a) each request can reappear later with a smaller pay; (b) each done once only.
3. **Rewards in v1:** (a) Guild Marks and Renown; (b) also recruitment letters for rare quests (links to the recruit pace, needs your numbers).
4. **Build order:** (a) after the hub phases H1 to H3 (the board needs the hub); (b) before, as a plain list in the old Temple; (c) never mind v1, finish the signatures first.

## 6. Director decision (Dec 22)
**Build order: (a) after hub phases H1 to H3.** Not yet answered: offer rhythm, repeats and rewards (questions 1 to 3). The recommended options are the working assumption until the director says otherwise; ask again before building.

## 7. Built (Dec 22), with the recommended answers
The director asked for the whole hub to be working, so questions 1 to 3 were built as recommended (1a, 2a, 3a); all are easy to change.
- 3 offers after each finished expedition, up to 3 accepted, repeats pay half, Faith and Renown only.
- Ten requests in `data/QuestData.csv` (numbers are DRAFT); limits and the repeat share in `data/ProgressionData.csv`.
- "Hunt" counts all enemies (the run does not record kills by kind). Progress is per expedition.
- An expedition given up before any room is cleared does not redraw the board or enter the Archive.
