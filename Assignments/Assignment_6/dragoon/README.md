# Dragoon: Generator, Evaluator, Refiner loop

A new hero added to the game's GDD, then designed by the loop: a design sheet, an idle sprite and a KO sprite.
Images come from Codex CLI's image generation. `make_sprite.py` removes the background and shrinks them to game size.

- Rules: `style-guide.md` (sprite rules F, L, W and design sheet rules D)
- Agents: `agents/` (loop, generator, evaluator, refiner)
- Every round, with prompts, images, logs and scores: `run/`
- Accepted result: `final/`

| Round | Design | Idle | KO | Verdict |
|---|---|---|---|---|
| 0 | 88 | 100 | 100 | refine design |
| 1 | 100 | 80 | 70 | refine sprites |
| 2 | 88 | 80 | 70 | refine all |
| 3 | 100 | 100 | 90 | accepted |

The user started the loop with one instruction and gave no input until it finished. The main session only started agents and passed folder paths.

Inputs prepared before the run: the GDD entry, the style guide, the agent files and the sprite script.

## Known limits
- **Scoring varies between evaluators.** Round 1 kept round 0's sprite files byte for byte; they scored 100 and 100, then 80 and 70. A pass depends partly on which evaluator judged it.
- Round 3 was the last round allowed.
- The Dragoon reads taller and slimmer than the Warrior, Mage and Priestess.
- KO scored 90: the dropped lance looks like a straight bar under the body.
- Base stats, splash radius, hair colour and headgear were chosen by the agents, not taken from the GDD.
- Nothing is added to the game. No portrait, large illustration or animations were made.
