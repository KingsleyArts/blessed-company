# Assignment 7: hero pipeline, straight into the game

## How to play

Blessed Company is played in a desktop browser with the mouse (touch also works). Playable page: **[add your itch.io link here]**.

1. **Start:** press **New Game** on the title screen. This opens the Company Office, the page between runs.
2. **Choose your party:** on the **Heroes** tab, click a hero in the "Choose a hero" list to read their skills, then add them to the **Expedition Party** bar at the bottom. **The Dragoon (the hero this pipeline built) is the last portrait in the list.** She is a melee fighter with a lance: Piercing Reach hits the enemy standing behind her target, and Dragon Dive makes her leap over the field and land on the farthest enemy.
3. **Begin the expedition.** Heroes walk from room to room and fight on their own. You do not control movement.
4. **Your job during a run:**
   - Pick which room to go to next on the map.
   - Take 1 of 3 **Essences** when offered. They change how your heroes fight and last for this run only.
   - Click a hero's **ability button** when it has filled to cast it yourself. Turn **Auto** on and heroes cast by themselves.
   - Spend the **miracle gauge** (Heal, Shield, Smite) when it is full. Pick the miracle, then click a hero portrait or, for Smite, the ground.
   - Use the speed and pause buttons as you like.
5. **Win a floor:** find the crystal, defeat enough enemies to meet the kill quota, then go up. Floor 10 has a boss, and clearing it wins the run.
6. **After a run:** the results card shows your floor, kills and Faith earned. Spend Faith in the Company Office (Equipment, Sanctum, Vows) and start another run.

To see the Dragoon work: add her to the party, begin the expedition, and watch for her Dragon Dive. She arcs over the field and the blue impact burst plays where she lands.

---

A pipeline that takes a hero already written into the GDD (the Dragoon) and puts her into Blessed Company: data rows, rules code, tests, sprite, KO sprite, menu portrait and face, and ability effects. Output lands in the game's own folders and runs in the game with no copying.

Run (in `C:/dev/blessed-company`, with the game open from `blessed-dev`): tell a Claude Code session to follow `Assignments/Assignment_7/agents/bc-hero-loop.md` for the Dragoon.

- `agents/`: loop, art agent, code agent, evaluator, refiner
- `style-guide.md`: the rules every item is scored against (sprites, effects, portraits, design, integration)
- `tools/`: scripts that finish generated images and install them at game size
- `refs/`: reference images
- `run/`: every round's audit, prompts, scores and notes (created by the run)

Inputs from earlier work: the Dragoon's design sheet and approved sprites in `Assignments/Assignment_6/dragoon/final/`.
