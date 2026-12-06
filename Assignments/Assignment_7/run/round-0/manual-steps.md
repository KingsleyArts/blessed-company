# Manual steps (round 0, Dragoon)

Nothing was looked at in the running game by this agent; everything below that is about looks has to be judged by a person in `blessed-dev`.

1. Reload the game (the dev server reloads on save; a fresh page load is safest because `npm run data` regenerated `src/data/generated`). A saved game made before this run keeps its old party; Dragoon is not in it until picked.
2. Heroes screen: check the Dragoon is listed last, with her face (`dragoon_face.webp`) and the large art (`dragoon_art.webp`), her three skill lines and stats, and that she can be added to the party (she is owned from the start, not locked).
3. Start an expedition with her in the party. Judge by eye:
   - her sprite and KO pose (size next to the others; the Sprites tab of the testing menu has a `Size x` row for her, shipped at 1);
   - the Lance Thrust and the extra Piercing Reach hit (only visible as two damage numbers, no strip by design);
   - Dragon Dive: the leap arc (height `kHeroMotion.diveArcUu` 260 and the 1 s timing are my choices), that she cannot be hit in the air, and the impact burst `dragoon_dive_impact` at the dive target's feet (size `kDiveImpact` in `unitView.ts`: 3.6 uu per pixel, lift 40 uu, 0.5 s are my choices) next to the Searing Light impact;
   - the browser console shows no errors.
4. Director decisions the design sheet left open, all DRAFT: Piercing Reach line length 250 and width 100; Lance Thrust windup 0.2 s; the landing offset beside the target (80% of the separation); the dive radius 200 (the sheet's draft). Change them in `defaultCombatConfig()` and `castTimes.ts`.
5. Not designed yet, so not built: class upgrade branches, cards for her skills, her gear rows (`GearData.csv`) and the Temple gear for her. Check that the Temple shows no gear for her without breaking, and decide whether she needs them.
6. Auto cast: Dragon Dive uses the default trigger (casts whenever ready and an enemy exists). Whether it should wait (for example for a back-row Archer or Shaman) is a design call.
7. `docs/gdd.md` still says "Dragoon (not yet built)"; the director edits `docs/`.
8. Nothing is committed.
