# Guild Hall: design for the hub overhaul (DRAFT, Dec 22, 2026)

Status: DRAFT for the director. Nothing is built, nothing in `docs/` is edited. Requested Dec 22: "the adventurers guild hub will need a complete overhaul for everything to connect properly and look good." This replaces Phase 8 of `guild-rank-progression-plan.md` and the Temple page (`src/ui/temple.ts`, 7 tabs, "Hero Training Department"). Names follow `theme-references.md` where its row is a proposal (the director has not marked them; each is marked PROPOSED here).

## 1. What is wrong today

1. **The hub is a list of unrelated tabs.** Heroes, Recruit, Equipment, Sanctum, Vows, Report and Settings sit side by side. Nothing says what to do next, and nothing shows how they connect (a recruit needs a permit from an expedition, a promotion needs a rank, a rank needs levels).
2. **Rank, promotion and signatures were added to one hero card.** The Heroes tab is a wide card with stats, skills, promotion and (since Phase 5) signature blocks, and the behavior column and pool are somewhere else (the Party column in a run). A player cannot see "what does this hero need next" in one place.
3. **The dungeon is chosen elsewhere.** The Temple has Begin Expedition but no dungeon choice; six dungeons are planned (`blessed-company-six-dungeons`).
4. **The look is the old divine office.** Title "Hero Training Department", Faith pill, blessing icons.
5. **No connection to the laboratory** (a developer tool) or to the run result: the Expedition Report is one tab among seven.

## 2. The idea: one Guild Hall with four rooms and a board

The hub is one place, drawn as a hall with a **Quest Board** in the middle and four rooms around it. Each room is a screen (the framed panel the Temple already uses). Everything the player can do is reachable in two clicks from the board, and the board always shows "what is waiting".

```
+--------------------------------------------------------------------------------------+
| [crest] BLESSED COMPANY GUILD (name TBD)          Marks 1,240   Letters 1   Renown 36 |
+--------------------------------------------------------------------------------------+
|  ROSTER          |   QUEST BOARD                                     |  PARTY (3 of 3) |
|  (heroes)        |   Goblin Cave          floor 7 best   [ Depart ]  |  [Bram  F->E]   |
|  RECRUITMENT     |   (dungeon 2 locked: reach rank D)                |  [Elowen  C]    |
|  TRAINING YARD   |                                                   |  [Liriel  A !]  |
|  (upgrades)      |   WAITING FOR YOU                                 |                 |
|  ARCHIVE         |   ! Elowen can be promoted (level 10)             |  Order, slots,  |
|  (reports)       |   ! Liriel can choose a signature                 |  behaviors      |
|                  |   ! 1 recruitment letter to spend                 |  one tap away   |
|  [Settings]      |   Last expedition: lost on floor 7 (report)       |                 |
+--------------------------------------------------------------------------------------+
```

### The rooms

| Room | Replaces | What it holds |
|---|---|---|
| **Quest Board** (home) | Begin Expedition button, Notices | the dungeon to depart on, Depart, the "waiting for you" list (every pending choice, one line each, each a link to where it is done), last result |
| **Roster** | Heroes tab | the hero list and one hero page (section 3) |
| **Recruitment** | Recruit tab | letters, the offer, direct recruit, the training rooms |
| **Training Yard** | Equipment, Sanctum, Vows | gear and sockets, Guild Upgrades (Sanctum), Trials (Vows), each as a section of one page |
| **Archive** | Expedition Report | the last report, then older ones, best floors per dungeon, and rank history |
| Settings | Settings | unchanged, small button in the corner |

Why this grouping: the board answers "what next", Roster answers "who am I improving", Recruitment "who joins", Training Yard "what do I spend on", Archive "how did it go". Seven tabs become four rooms and a board, and the order matches the loop: read the board, improve a hero, spend, depart, read the archive.

## 3. The hero page (the heart of the overhaul)

One page per hero, opened from the Roster list or from a "waiting" link. It shows the whole progression in one place and ends with what is next.

```
+------------------------------------------------------------------------------------+
| < Roster      ELOWEN, Ranger            RANK  C  (level 8)    next: B at level 10  |
+---------------------+--------------------------------------------------------------+
|  portrait           |  CLASS         Archer -> [Ranger]  (promotion open at B)      |
|  level 8  XP bar    |  SIGNATURE     locked until A rank (level 14)                  |
|  stats (short)      |  MASTERY       locked until S rank (level 18)                  |
|                     |  BEHAVIOR SLOTS  [ Hold the Line ][ Keep Range ][ locked: B ] |
|  [Add to party]     |  KNOWN BEHAVIORS 9 of 9 now; 3 more at B  (pick from a list)  |
|                     |  UPCOMING   B: promotion, slot 4 and 3 behaviors               |
+---------------------+--------------------------------------------------------------+
```

- **Top bar**: rank letter large, level and what the next rank needs. The rank is the hero's identity in the guild (it replaces the bare level).
- **Four rows, always the same four** (Class, Signature, Mastery, Behaviors), each in one of three states: *done* (shows the choice), *open now* (a pulsing "Choose" button and a badge on the hero everywhere), *locked* (shows the rank that opens it). A new player sees the whole road at once; no hidden systems.
- **Behavior slots and pool live here**, not only in the run's Party column: the same tiles, locked slots show their rank, and the pool picker opens when a rank adds behaviors ("choose 3 of these 7"). The run's Party column keeps the quick reorder.
- **Promotion** is a two-card choice (Warrior or Barbarian) with each class's passive, active, stats and its three signatures shown, so the choice is informed. The choice is for good, as built.
- **Signature** (A rank) is a three-card choice: name, the one line of what it does, when it fires, and a "what it is good against" tag from the trials. Free to change between fights.
- **Mastery** (S rank, Phase 7) shows the upgraded text on the chosen signature.
- **Upcoming** is the next two unlocks with their ranks, from `RankData.csv`.

## 4. How it connects (the missing links)

```
Quest Board --depart--> Run --ends--> Result card --> Archive (report) --> Board
     ^  waiting list                       |
     |                                     v
Roster (hero page) <--- XP / rank-ups <--- notices (promotion, signature, letter, slot)
     ^
Recruitment (letters) <--- milestones   Training Yard (Marks spent) <--- Marks from runs
```

- **Every pending choice has one home and appears in three places**: a badge on the hero tile, a line on the board, and the hero page row. Taking it clears all three. This is the "pending-choice states shown" the plan asks for.
- **Rank-ups after a run** appear on the result card ("Elowen reached rank B: promotion is open") and as a board line.
- **Dungeon gating** shows on the board: each dungeon card shows the rank or floor that opens it.
- **The party strip** (right edge of every room) shows the party in order with ranks and badges, so the player never has to return to a party screen; drag to reorder.
- **Laboratory** stays a developer tool behind the debug menu; it is not in the hub. It reads the same rank and signature data.

## 5. Look

Direction (director, Dec 18): a plain adventurer's guild, next to no story. No goddess, no office.
- **Frame**: a warm stone-and-wood hall: dark oak panels, parchment inner panels, brass trim, one banner crest at top left (placeholder crest until the name is chosen). Rooms are framed panels, as now, with a hall backdrop.
- **Rank as a visual language**: F to S each get a medal tint (F iron, E bronze, D copper, C silver, B gold, A ruby, S white-gold). The same medal appears on the hero tile, the hero page, the party strip and the result card. This is the one new art asset set (7 small medals).
- **Badges**: a single "!" ribbon on hero tiles for pending choices, one colour only.
- **Type and spacing**: fewer words per screen than today; one primary button per room; secondary actions as small text links.
- **No new character art is needed** for the overhaul (portraits and tokens stay); the hall backdrop and crest are the art asks. Nothing third-party is added; AI-generated art would be recorded in `reports/assets/register.md`.
- **For Unreal**: the hall becomes a 3D room with the board in the middle; the same four rooms map to four areas or four UI screens. The structure, data and wording here carry over; the DOM and CSS do not.

## 6. Wording (PROPOSED, from theme-references.md, none confirmed)

Hero Training Department to **Guild Hall**; Faith to **Guild Marks**; Company Office to Guild Hall; Sanctum to **Guild Upgrades**; Vows to **Trials** (keep Heat); recruitment permits to **recruitment letters**; Hire to **Recruit**; Renown and Expedition Report stay. The game name is still TBD, so the title bar says "Blessed Company" for now.

## 7. Build in phases (each built, tested, committed, shown)

| Phase | Work | Shown as |
|---|---|---|
| H1 | Shell: the hall frame, top bar, party strip, Quest Board with depart and the waiting list; the old tabs still reachable | screenshot of the board with pending choices from a test save |
| H2 | Roster list and the new hero page (class, behaviors and pool, signature, mastery rows; promotion and signature choice cards) | screenshots of each state: done, open, locked |
| H3 | Recruitment and Training Yard rooms (the old tabs regrouped, new wording) | screenshots |
| Q | Guild requests (after H1 to H3, director Dec 22; `guild-quests-draft-dec22.md`) | screenshot of the board with requests |
| H4 | Archive, result card rank-up lines, rank medals, final art pass | screenshots; full pass in a browser |
| H5 | Wording rename (the T and N rows), removal of the old tabs and dead code | diff of text |

The Temple code is 4,237 lines across `src/ui/`; H1 to H3 reuse its pieces (panel, scroller, pills, hero card) rather than rewrite them. Changes are UI-layout work and skip the review gate (CLAUDE.md), except any change in `src/core/` (for example a hub view model), which gets a review.

## 8. Decisions for the director (multiple choice, recommended first)

1. **Structure.** (a) One board plus four rooms as above, recommended; (b) keep the tabs but reorder and restyle; (c) a walkable 2D hall (click the doors), more work and nearer to the Unreal hall.
2. **Where behaviors are managed.** (a) Hero page owns slots and pool; the run Party column keeps quick reorder, recommended; (b) only in the run, as today.
3. **Rank look.** (a) Seven medals as the shared visual language, recommended; (b) plain letters only.
4. **Wording.** (a) Apply the proposed words now with the overhaul (phase H5), recommended; (b) wait until the game name is chosen; (c) edit the list first.
5. **First step.** (a) H1 and H2 together, since the hero page is the biggest gap, recommended; (b) H1 alone.

## 9. Director feedback on the generated mockup (Dec 22)
Reference image: `guild-hub-mockup-dec22.webp` (generated with Codex; a look reference only, not an asset: if any of it ships it goes in `reports/assets/register.md`). Shows: Guild Hall home with a receptionist, Quest Board, Recruit, Adventurer Roster, hero page (Overview, Skills, Behaviors, Equipment, Profile) and Guild Rank.

**Director said:** likes it overall.
- **Roster: remove the rarity sort.** Ignore the star ratings on characters; no gacha-style rarity anywhere.
- **Guild Hall home has redundant UI.** The left menu lists Quests, Recruit and Roster, and three big buttons repeat the same three. Keep one set.
- **Quest Board was not asked for, but a quest system could add content beyond the dungeon run.** Not designed yet; see the questions below.

**Applied to the design (no code):** the Quest Board of sections 2 to 4 is renamed the Guild Hall home; the mockup's Quests room is a separate, new idea and is not in the hub until decided. Rarity, stars and sort-by-rarity are dropped; the roster sorts by rank, level or class.

**Things in the mockup that conflict with the rules or the design, for the director:**
1. **Guild Rank page ranks the guild** (D Rank, "Guild Merit 4,820 / 6,000") and gives it slots, behaviors, advanced classes and signatures. Our rules rank each hero (F to S by level). Needs a call: keep per-hero rank only (the page becomes a per-hero rank table), or add a guild rank on top.
2. **Recruit has Standard, Regional and Featured banners, star cards and Reroll.** That reads as a gacha pull. Ours is letters and a fixed offer.
3. **Three currencies in the header** (a gem, a crystal, gold). Ours: Faith (Guild Marks proposed), Renown, and run gold that is not kept.
4. **Receptionist and hero art.** Several outfits and poses are suggestive; CLAUDE.md says teen-appropriate content. Any shipped art needs toning down.
5. **Hero page tabs** (Overview, Skills, Behaviors, Equipment, Profile) are good and replace the single long page of section 3; add Class, Signature and Mastery inside Overview or Skills. Basic, Active, Passive and Trait icons map to our basic attack, active, passive and signature.

## 10. Director decisions (Dec 22), after the mockup
1. **Guild Rank page:** (a) rank stays per hero; the page is a per-hero rank track showing what each rank unlocks.
2. **Quests:** (a) draft a small quest system: `guild-quests-draft-dec22.md`. The Quest Board joins the hub once that draft is decided.
3. **Recruit:** (a) keep letters and a fixed offer, restyled like the mockup; no reroll, no banners.
The mockup's art is a look reference only; its suggestive outfits are not a concern (the image is not final).

## 11. H1 and H2 built (Dec 22)
- **Guild Hall home** (default page): up to 3 pending hero choices plus recruitment permits (the rest behind the Roster), the party, the last expedition. Begin Expedition stays below. The hall art and the receptionist are still the old office picture and character (placeholders).
- **Roster**: every hero with rank medal and "!" badge, sorted by rank, level or class; no rarity. The party bar stays below.
- **Hero page**: Overview (Class, Signature, Mastery, Behaviors rows; promotion; stats; rank track; party or hire button), Skills (with signature choice), Behaviors (column order, forget, learn), Equipment (the class's two pieces and the hero's sockets), Profile.
- **Not done yet**: Recruit, Equipment, Sanctum, Vows, Report and Settings are the old tabs (H3, H4); rank medals and the hall art are placeholders (H4); wording stays Faith and permits (H5); one dungeon only, with no picker (no unlock rules are defined for the other five).
- **Code**: `src/ui/hub.ts`, `src/ui/dom.ts`, `src/core/hubView.ts`; `getHeroes` now also returns rank, class and behaviors.

## 12. Rest of the hub built in one pass (Dec 22)
Director: "Instead of doing a phased build for the guild hall just get it all working. I'll go over the UI/UX for it later."
- **Recruitment**: permits, portrait cards for the drawn candidates, then every adventurer. No reroll, banners or rarity.
- **Training Yard**: Equipment (with sockets and sigils), Sanctum and Vows as sections of one page, with jump buttons.
- **Quest Board**: see `guild-quests-draft-dec22.md` section 7.
- **Archive**: last report, deepest floor per dungeon, the last 12 expeditions with rank-ups and requests met. Rank-ups and requests also show on the run-over card.
- **Rank medals** have a simple shine; no new art. "Office" in player text is now "Guild Hall".
- **Left for the director's UI/UX pass**: hall background and receptionist art, medal art, layout at phone sizes (checked in a 1024x768 pane only).
- **Not done**: the Faith / permit wording rename (the proposed words were never confirmed); a dungeon picker (no unlock rules for the other five dungeons); Mastery row stays locked (not built).

**Wording (director, Dec 22):** Faith is now **Guild Marks** and recruitment permits are **recruitment letters** in all player-facing text. Code names and save keys are unchanged. Sanctum and Vows keep their names. This replaces the "Not done" note on the wording rename above.
