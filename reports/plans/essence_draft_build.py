"""Builds reports/plans/basic-class-essences-draft.xlsx: the DRAFT Essence pool for the five basic classes (director request, Dec 9).
Run from the repo root: python reports/plans/essence_draft_build.py   (then scripts/recalc via the xlsx skill if formulas are added).
Text uses the code's rank notation: {Rank I|Rank II|Rank III}; ranks are 50% / 75% / 100% of the full value, as in src/core/cards.ts.
"""
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

OUT = 'reports/plans/basic-class-essences-draft.xlsx'
B, A, P, S, Y = 'Basic attack', 'Ability', 'Class passive', 'Synergy', 'Party'
L, M, H = 'Low', 'Medium', 'High'

# id, class, name, kind, skill, rarity, text, exclusive, needs, positional, effort, note
E = [
  # ---------------- Fighter: Sword Slash, Shield Brace (30% less damage for 4 s with an enemy in reach), Shield Wall (adjacent allies take 15% less)
  ('f_pommel_strike', 'Fighter', 'Pommel Strike', B, 'FighterSlash', 'common', 'Every 4th Sword Slash stuns the target for {0.5 s|0.75 s|1 s}.', '', '', '', M, 'Stun existed for the Warrior (Shield Bash).'),
  ('f_sweeping_cut', 'Fighter', 'Sweeping Cut', B, 'FighterSlash', 'common', 'Sword Slash also hits one other enemy next to the Fighter for {25%|37.5%|50%} damage.', '', '', 'Yes', L, ''),
  ('f_exposing_cuts', 'Fighter', 'Exposing Cuts', B, 'FighterSlash', 'rare', 'Each Sword Slash makes the target take {2%|3%|4%} more damage from every hero, stacking up to 5 times, for 6 s.', '', '', '', M, 'Turns the tank into a damage amplifier for the carries.'),
  ('f_measured_pace', 'Fighter', 'Measured Pace', B, 'FighterSlash', 'rare', 'Sword Slash is {5%|7.5%|10%} faster for each ally standing next to the Fighter.', '', '', 'Yes', L, 'Rewards building the formation around him.'),
  ('f_second_breath', 'Fighter', 'Second Breath', B, 'FighterSlash', 'common', 'While Shield Brace is up, each Sword Slash heals the Fighter for {1%|1.5%|2%} of his max health.', '', '', '', L, ''),
  ('f_long_brace', 'Fighter', 'Long Brace', A, 'ShieldBrace', 'common', 'Shield Brace lasts {1 s|1.5 s|2 s} longer.', '', '', '', L, ''),
  ('f_brace_together', 'Fighter', 'Brace Together', A, 'ShieldBrace', 'rare', 'While Shield Brace is up, every ally next to the Fighter also takes {10%|15%|20%} less damage.', '', '', 'Yes', L, 'Stacks with Shield Wall for adjacent allies.'),
  ('f_shield_slam', 'Fighter', 'Shield Slam', A, 'ShieldBrace', 'rare', 'When Shield Brace starts, the Fighter slams every enemy next to him for {50%|75%|100%} damage and slows them by 30% for 2 s.', 'f_spiked_shield', '', 'Yes', L, ''),
  ('f_spiked_shield', 'Fighter', 'Spiked Shield', A, 'ShieldBrace', 'common', 'While Shield Brace is up, an enemy that hits the Fighter takes {10%|15%|20%} of the Fighter\'s damage back.', 'f_shield_slam', '', '', L, 'Uses the Thorns stat.'),
  ('f_unbreakable', 'Fighter', 'Unbreakable', A, 'ShieldBrace', 'epic', 'Shield Brace also gives the Fighter a shield worth {10%|15%|20%} of max health. If the shield is still up when the brace ends, Shield Brace comes back 3 s sooner.', '', '', '', M, ''),
  ('f_phalanx', 'Fighter', 'Phalanx', P, 'ShieldWall', 'common', 'Shield Wall protects for {17.5%|18.75%|20%} instead of 15%.', 'f_wide_wall', '', 'Yes', L, ''),
  ('f_shoulder_to_shoulder', 'Fighter', 'Shoulder to Shoulder', P, 'ShieldWall', 'common', 'Allies next to the Fighter also deal {5%|7.5%|10%} more damage.', '', '', 'Yes', L, ''),
  ('f_hold_the_line', 'Fighter', 'Hold the Line', P, 'ShieldWall', 'rare', 'While two or more allies stand next to the Fighter, he takes {5%|7.5%|10%} less damage and regains 1% of his health each second.', '', '', 'Yes', L, ''),
  ('f_wide_wall', 'Fighter', 'Wide Wall', P, 'ShieldWall', 'epic', 'Shield Wall also reaches allies 2 hexes away, at {33%|50%|66%} of its strength.', 'f_phalanx', '', 'Yes', M, 'Changes how far the class passive reaches; the placement ring would need a second band.'),
  ('f_guardians_oath', 'Fighter', 'Guardian\'s Oath', P, 'ShieldWall', 'epic', 'An ally next to the Fighter who is below 30% health takes {22.5%|26%|30%} less damage instead of 15%.', '', '', 'Yes', L, ''),

  # ---------------- Healer: Mend (heals the most hurt ally, or a mote at an enemy), Soothing Wave (heals everyone once an ally is below 70%), Lingering Remedy (wave leaves 5% shields for 4 s)
  ('h_splash_mend', 'Healer', 'Splash Mend', B, 'HealerMend', 'common', 'Mend also heals the most hurt ally next to its target for {25%|37.5%|50%} as much.', '', '', 'Yes', L, ''),
  ('h_steady_hands', 'Healer', 'Steady Hands', B, 'HealerMend', 'common', 'Mend heals {10%|15%|20%} more on an ally below 40% health.', '', '', '', L, 'Nerys\'s Triage is a separate emergency heal, so the two do not overlap.'),
  ('h_stinging_mote', 'Healer', 'Stinging Mote', B, 'HealerMend', 'common', 'Mend\'s mote of light deals {25%|37.5%|50%} more damage and slows the enemy by 20% for 1.5 s.', '', '', '', L, 'Helps when nobody needs healing.'),
  ('h_renewal', 'Healer', 'Renewal', B, 'HealerMend', 'rare', 'Mend also heals its target for {15%|22.5%|30%} more over the next 4 s.', '', '', '', M, 'Heal over time is a new effect type for heroes (poison exists for damage).'),
  ('h_close_care', 'Healer', 'Close Care', B, 'HealerMend', 'rare', 'Mend and Soothing Wave heal allies next to the Healer for {10%|15%|20%} more.', '', '', 'Yes', L, 'Pulls the healer toward the front, a real placement trade-off.'),
  ('h_watchful_eye', 'Healer', 'Watchful Eye', A, 'SoothingWave', 'common', 'Soothing Wave waits only until an ally is below {75%|78%|80%} health instead of 70%.', '', '', '', L, ''),
  ('h_calming_tide', 'Healer', 'Calming Tide', A, 'SoothingWave', 'rare', 'Soothing Wave also slows every enemy next to a hero by {15%|22.5%|30%} for 3 s.', '', '', 'Yes', L, ''),
  ('h_second_tide', 'Healer', 'Second Tide', A, 'SoothingWave', 'rare', 'Soothing Wave washes over the party again 2 s later for {25%|37.5%|50%} as much.', 'h_brimming_wave', '', '', L, ''),
  ('h_brimming_wave', 'Healer', 'Brimming Wave', A, 'SoothingWave', 'rare', 'Healing from Soothing Wave beyond full health becomes a shield worth up to {5%|7.5%|10%} of max health.', 'h_second_tide', '', '', L, ''),
  ('h_tidal_surge', 'Healer', 'Tidal Surge', A, 'SoothingWave', 'epic', 'Soothing Wave also gives every ally {10%|15%|20%} attack speed for 5 s.', '', '', '', L, ''),
  ('h_thick_remedy', 'Healer', 'Thick Remedy', P, 'LingeringRemedy', 'common', 'Lingering Remedy\'s shield is worth {6.5%|7.25%|8%} of max health instead of 5%.', '', '', '', L, ''),
  ('h_long_remedy', 'Healer', 'Long Remedy', P, 'LingeringRemedy', 'common', 'Lingering Remedy\'s shield lasts {2 s|3 s|4 s} longer.', '', '', '', L, ''),
  ('h_backlash', 'Healer', 'Backlash', P, 'LingeringRemedy', 'rare', 'When a Lingering Remedy shield breaks, the enemy that broke it takes {50%|75%|100%} of the shield\'s size as damage.', '', '', '', M, ''),
  ('h_remedy_touch', 'Healer', 'Remedy Touch', P, 'LingeringRemedy', 'rare', 'Mend also leaves a Lingering Remedy shield on its target worth {1.5%|2.25%|3%} of max health (once every 4 s per ally).', '', '', '', M, 'Elowen\'s Gentle Tonic does something similar; with her this doubles up.'),
  ('h_saving_grace', 'Healer', 'Saving Grace', P, 'LingeringRemedy', 'epic', 'Once per fight, an ally who would fall is healed for {15%|22.5%|30%} of their max health instead.', '', '', '', M, 'Solenne\'s Last Prayer triggers on a fall; this one prevents it.'),

  # ---------------- Caster: Spark Bolt, Mana Burst (160% to the target and its neighbours, 30% slow for 2 s), Overcharge (every 4th Spark Bolt bursts for 60%)
  ('c_forked_spark', 'Caster', 'Forked Spark', B, 'SparkBolt', 'common', 'Spark Bolt also hits a second enemy next to the target for {30%|45%|60%} damage.', 'c_focused_spark', '', 'Yes', L, ''),
  ('c_focused_spark', 'Caster', 'Focused Spark', B, 'SparkBolt', 'rare', 'Each Spark Bolt on the same target deals {4%|6%|8%} more, stacking up to 5 times; switching target resets it.', 'c_forked_spark', '', '', L, ''),
  ('c_static', 'Caster', 'Static', B, 'SparkBolt', 'common', 'Spark Bolt slows its target by {5%|7.5%|10%} for 2 s, stacking up to 3 times.', '', '', '', L, ''),
  ('c_quick_study', 'Caster', 'Quick Study', B, 'SparkBolt', 'common', 'Spark Bolt casts {7.5%|11%|15%} faster.', '', '', '', L, ''),
  ('c_far_sight', 'Caster', 'Far Sight', B, 'SparkBolt', 'rare', 'Spark Bolt deals {10%|15%|20%} more damage to targets 3 or more hexes away.', '', '', 'Yes', L, 'Rewards keeping her at the back.'),
  ('c_wide_burst', 'Caster', 'Wide Burst', A, 'ManaBurst', 'common', 'Mana Burst also reaches enemies 2 hexes from the target, which take {50%|75%|100%} of its damage.', '', '', 'Yes', L, ''),
  ('c_afterburst', 'Caster', 'Afterburst', A, 'ManaBurst', 'rare', 'Mana Burst bursts again on the same spot 1.5 s later for {35%|52.5%|70%} of its damage.', 'c_mana_rift', '', '', L, ''),
  ('c_mana_rift', 'Caster', 'Mana Rift', A, 'ManaBurst', 'rare', 'Mana Burst leaves the hexes it hit charged for 4 s; enemies standing there take {15%|22.5%|30%} of its damage each second.', 'c_afterburst', '', 'Yes', M, 'Ground zones on hexes are new; Lingering Bloom did this without hexes.'),
  ('c_binding_burst', 'Caster', 'Binding Burst', A, 'ManaBurst', 'common', 'Mana Burst slows by {37.5%|41%|45%} instead of 30%, for 3 s.', '', '', '', L, ''),
  ('c_cascade', 'Caster', 'Cascade', A, 'ManaBurst', 'epic', 'An enemy killed by Mana Burst sets off a smaller burst on every enemy next to it for {40%|60%|80%} damage.', '', '', 'Yes', M, ''),
  ('c_quick_charge', 'Caster', 'Quick Charge', P, 'Overcharge', 'rare', 'Overcharge bursts on every 3rd Spark Bolt instead of every 4th. (One rank: it does not rank up.)', 'c_overload', '', '', L, ''),
  ('c_overload', 'Caster', 'Overload', P, 'Overcharge', 'common', 'Overcharge\'s burst deals {75%|82.5%|90%} damage instead of 60%.', 'c_quick_charge', '', '', L, ''),
  ('c_grounding_charge', 'Caster', 'Grounding Charge', P, 'Overcharge', 'common', 'Overcharge\'s burst slows the enemies it hits by 20% for {1 s|1.5 s|2 s}.', '', '', '', L, ''),
  ('c_feedback', 'Caster', 'Feedback', P, 'Overcharge', 'rare', 'Each Overcharge burst brings Mana Burst {0.5 s|0.75 s|1 s} closer.', '', '', '', L, ''),
  ('c_arcane_distance', 'Caster', 'Arcane Distance', P, 'Overcharge', 'rare', 'While no enemy is within 2 hexes of the Caster, Spark Bolt and Mana Burst deal {10%|15%|20%} more damage.', '', '', 'Yes', L, 'Close to Ilan\'s Least Effort (which is about heroes); with him it rewards a lonely back corner.'),
  ('c_spellweave', 'Caster', 'Spellweave', P, 'Overcharge', 'epic', 'After Mana Burst, the next {2|3|4} Spark Bolts all set off Overcharge.', '', '', '', M, ''),

  # ---------------- Archer: Arrow Shot, Pinning Shot (weakest in reach, 220% and 50% slow for 2 s), Steady Aim (+20% damage while no enemy is next to her)
  ('a_double_nock', 'Archer', 'Double Nock', B, 'ArrowShot', 'rare', 'Every 5th Arrow Shot looses a second arrow for {50%|75%|100%} damage.', 'a_piercing_arrow', '', '', L, ''),
  ('a_piercing_arrow', 'Archer', 'Piercing Arrow', B, 'ArrowShot', 'common', 'Arrow Shot passes through to the enemy behind its target for {30%|45%|60%} damage.', 'a_double_nock', '', 'Yes', M, 'Needs a "behind the target" hex lookup (Dragoon\'s Pierce did this without hexes).'),
  ('a_marked_prey', 'Archer', 'Marked Prey', B, 'ArrowShot', 'common', 'Arrow Shot marks its target: it takes {3%|4.5%|6%} more damage from every hero for 4 s.', '', '', '', L, ''),
  ('a_quick_draw', 'Archer', 'Quick Draw', B, 'ArrowShot', 'common', 'Arrow Shot fires {7.5%|11%|15%} faster.', '', '', '', L, ''),
  ('a_crippling_shot', 'Archer', 'Crippling Shot', B, 'ArrowShot', 'rare', 'Arrow Shot slows by 15% for 1.5 s, and deals {10%|15%|20%} more to slowed enemies.', '', '', '', L, ''),
  ('a_deep_pin', 'Archer', 'Deep Pin', A, 'PinningShot', 'common', 'Pinning Shot\'s slow lasts {1 s|1.5 s|2 s} longer.', '', '', '', L, ''),
  ('a_nailed_down', 'Archer', 'Nailed Down', A, 'PinningShot', 'rare', 'Pinning Shot holds its target in place for {0.5 s|0.75 s|1 s} before the slow starts.', '', '', '', M, '"Held in place" existed for the Barbarian (Dragged Under).'),
  ('a_volley', 'Archer', 'Volley', A, 'PinningShot', 'rare', 'Pinning Shot also fires at the next weakest enemy in reach for {40%|60%|80%} damage.', 'a_finishing_shot', '', '', L, ''),
  ('a_finishing_shot', 'Archer', 'Finishing Shot', A, 'PinningShot', 'rare', 'Pinning Shot deals {25%|37.5%|50%} more to an enemy below 40% health, and comes back 3 s sooner if it kills.', 'a_volley', '', '', L, ''),
  ('a_eagle_eye', 'Archer', 'Eagle Eye', A, 'PinningShot', 'common', 'Pinning Shot reaches 1 hex farther and deals {10%|15%|20%} more to enemies 3 or more hexes away.', '', '', 'Yes', L, ''),
  ('a_steadier_aim', 'Archer', 'Steadier Aim', P, 'SteadyAim', 'common', 'Steady Aim\'s bonus is {25%|27.5%|30%} instead of 20%.', '', '', 'Yes', L, ''),
  ('a_composure', 'Archer', 'Composure', P, 'SteadyAim', 'rare', 'While Steady Aim is on, the Archer also has {5%|7.5%|10%} more crit chance.', '', '', 'Yes', L, ''),
  ('a_light_feet', 'Archer', 'Light Feet', P, 'SteadyAim', 'rare', 'When an enemy moves next to the Archer, she steps 1 hex away from it (once every {8 s|7 s|6 s}).', '', '', 'Yes', H, 'New movement rule: a hop away on the hex grid. The most positional pick for the Archer.'),
  ('a_unshaken', 'Archer', 'Unshaken', P, 'SteadyAim', 'common', 'Steady Aim stays on for {1 s|1.5 s|2 s} after an enemy reaches the Archer.', '', '', 'Yes', L, ''),
  ('a_deadeye', 'Archer', 'Deadeye', P, 'SteadyAim', 'epic', 'While Steady Aim is on, every 4th Arrow Shot is a critical hit with {25%|37.5%|50%} extra crit damage.', '', '', 'Yes', L, ''),

  # ---------------- Rogue: Twin Daggers, Shadowstep (leaps to the weakest enemy within 3 hexes, 250%), Momentum (a kill makes Shadowstep ready)
  ('r_envenomed', 'Rogue', 'Envenomed', B, 'TwinDaggers', 'common', 'Hits poison the target for {5%|7.5%|10%} of the hit each second for 4 s, stacking up to 3 times.', '', '', '', L, 'Poison existed for the Assassin.'),
  ('r_flurry', 'Rogue', 'Flurry', B, 'TwinDaggers', 'common', 'Every 5th hit strikes twice; the second strike deals {50%|75%|100%}.', '', '', '', L, ''),
  ('r_flanking_cuts', 'Rogue', 'Flanking Cuts', B, 'TwinDaggers', 'rare', 'Twin Daggers deal {10%|15%|20%} more while another hero stands next to the same target.', '', '', 'Yes', L, 'The Rogue wants to fight beside the Fighter.'),
  ('r_opening_cuts', 'Rogue', 'Opening Cuts', B, 'TwinDaggers', 'common', 'The first {3|4|5} hits on a new target deal 25% more.', '', '', '', L, 'Pairs with Shadowstep and Momentum, which keep switching target.'),
  ('r_blood_thief', 'Rogue', 'Blood Thief', B, 'TwinDaggers', 'rare', 'Twin Daggers heal the Rogue for {3%|4.5%|6%} of the damage they deal.', '', '', '', L, 'Uses the Lifesteal stat.'),
  ('r_long_shadow', 'Rogue', 'Long Shadow', A, 'Backstab', 'common', 'Shadowstep reaches enemies up to 4 hexes away and deals {10%|15%|20%} more damage.', '', '', 'Yes', L, ''),
  ('r_vanish', 'Rogue', 'Vanish', A, 'Backstab', 'rare', 'After Shadowstep the Rogue cannot be targeted for {0.5 s|0.75 s|1 s}.', '', '', '', M, 'Untargetable existed for the Assassin (Ghost).'),
  ('r_hamstring', 'Rogue', 'Hamstring', A, 'Backstab', 'common', 'Shadowstep slows its target by {20%|30%|40%} for 3 s.', '', '', '', L, ''),
  ('r_twin_shadows', 'Rogue', 'Twin Shadows', A, 'Backstab', 'rare', 'Shadowstep also strikes one enemy next to the target for {40%|60%|80%} damage.', 'r_coup', '', 'Yes', L, ''),
  ('r_coup', 'Rogue', 'Coup', A, 'Backstab', 'rare', 'Shadowstep deals {25%|37.5%|50%} more to an enemy below 40% health.', 'r_twin_shadows', '', '', L, 'Feeds Momentum: more kills, more resets.'),
  ('r_adrenaline', 'Rogue', 'Adrenaline', P, 'Momentum', 'common', 'A kill also gives the Rogue {10%|15%|20%} attack speed for 4 s.', '', '', '', L, ''),
  ('r_near_miss', 'Rogue', 'Near Miss', P, 'Momentum', 'rare', 'When an enemy the Rogue hit in the last 3 s dies to someone else, Shadowstep comes {2 s|3 s|4 s} closer.', '', '', '', M, ''),
  ('r_slip_away', 'Rogue', 'Slip Away', P, 'Momentum', 'rare', 'After a kill the Rogue takes {15%|22.5%|30%} less damage for 3 s.', '', '', '', L, ''),
  ('r_killing_spree', 'Rogue', 'Killing Spree', P, 'Momentum', 'epic', 'Each Shadowstep that kills makes the next one deal {10%|15%|20%} more, stacking up to 3 times per fight.', 'r_shadow_dance', '', '', L, ''),
  ('r_shadow_dance', 'Rogue', 'Shadow Dance', P, 'Momentum', 'epic', 'After Momentum makes Shadowstep ready, the next Shadowstep also leaps on to a second enemy and strikes it for {50%|75%|100%}.', 'r_killing_spree', '', 'Yes', H, 'A second leap in one cast: new movement sequence (the Assassin\'s Execute had one).'),

  # ---------------- Synergy: offered only when the named class is also in the party. Owner = the class whose skill changes.
  ('s_anvil', 'Caster', 'Hammer and Anvil', S, 'ManaBurst', 'rare', 'Mana Burst deals {10%|15%|20%} more to enemies next to the Fighter.', '', 'Fighter', 'Yes', L, ''),
  ('s_grounded_shield', 'Caster', 'Grounded Shield', S, 'Overcharge', 'rare', 'An Overcharge burst that hits an enemy next to the Fighter gives the Fighter a shield worth {2%|3%|4%} of max health.', '', 'Fighter', 'Yes', M, ''),
  ('s_covering_fire', 'Archer', 'Covering Fire', S, 'ArrowShot', 'rare', 'Arrow Shot deals {10%|15%|20%} more to enemies attacking the Fighter.', '', 'Fighter', '', L, ''),
  ('s_fortified_flank', 'Rogue', 'Fortified Flank', S, 'TwinDaggers', 'rare', 'Twin Daggers deal {10%|15%|20%} more to enemies next to the Fighter.', '', 'Fighter', 'Yes', L, ''),
  ('s_blessed_brace', 'Fighter', 'Blessed Brace', S, 'ShieldBrace', 'common', 'While Shield Brace is up, heals on the Fighter are {15%|22.5%|30%} stronger.', '', 'Healer', '', L, ''),
  ('s_mana_tide', 'Healer', 'Mana Tide', S, 'SoothingWave', 'common', 'Soothing Wave brings the Caster\'s Mana Burst {1 s|1.5 s|2 s} closer.', '', 'Caster', '', L, ''),
  ('s_spotter', 'Archer', 'Spotter', S, 'ArrowShot', 'common', 'Arrow Shot deals {10%|15%|20%} more to an enemy hit by the Healer\'s mote in the last 3 s.', '', 'Healer', '', L, ''),
  ('s_field_medic', 'Healer', 'Field Medic', S, 'LingeringRemedy', 'rare', 'While the Rogue has a Lingering Remedy shield, she attacks {10%|15%|20%} faster.', '', 'Rogue', '', L, ''),
  ('s_slowed_prey', 'Archer', 'Slowed Prey', S, 'ArrowShot', 'common', 'Arrow Shot deals {10%|15%|20%} more to enemies slowed by Mana Burst.', '', 'Caster', '', L, ''),
  ('s_cutthroat', 'Rogue', 'Cutthroat', S, 'TwinDaggers', 'rare', 'Enemies slowed by Mana Burst take {10%|15%|20%} more damage from Twin Daggers.', '', 'Caster', '', L, ''),
  ('s_shadow_pin', 'Rogue', 'Shadow Pin', S, 'Backstab', 'rare', 'Shadowstep picks an enemy pinned by Pinning Shot first, and deals {15%|22.5%|30%} more to it.', '', 'Archer', '', M, 'Changes Shadowstep\'s target choice.'),

  # ---------------- Party: taken for the whole party. No Miracle Gauge, no threat.
  ('pty_second_wind', 'Party', 'Second Wind', Y, '', 'common', 'After each room every living hero regains {4%|6%|8%} of their health.', '', '', '', L, 'Exists today (second_wind); kept.'),
  ('pty_veteran_tactics', 'Party', 'Veteran Tactics', Y, '', 'common', 'Cooldowns start each fight {12.5%|19%|25%} charged.', '', '', '', L, 'Exists today (veteran_tactics); kept.'),
  ('pty_menders_instinct', 'Party', 'Mender\'s Instinct', Y, '', 'rare', 'Healing abilities start each fight {50%|75%|100%} charged (fully ready at Rank III).', '', '', '', L, 'Exists today; Soothing Wave still waits for a hurt ally.'),
  ('pty_boss_slayer', 'Party', 'Boss Slayer', Y, '', 'rare', 'The party deals {12.5%|19%|25%} more damage to bosses.', '', '', '', L, 'Exists today (boss_slayer); kept.'),
  ('pty_overtime', 'Party', 'Overtime', Y, '', 'epic', 'Every cooldown recovers {17.5%|26%|35%} faster.', '', '', '', L, 'Exists today (overtime); kept.'),
  ('pty_tight_formation', 'Party', 'Tight Formation', Y, '', 'common', 'Each hero deals {2%|3%|4%} more damage for every other hero next to them (up to 2).', 'pty_skirmish_line', '', 'Yes', L, ''),
  ('pty_skirmish_line', 'Party', 'Skirmish Line', Y, '', 'common', 'A hero with no other hero next to them attacks {3%|4.5%|6%} faster.', 'pty_tight_formation', '', 'Yes', L, 'The opposite placement plan to Tight Formation.'),
  ('pty_elite_hunters', 'Party', 'Elite Hunters', Y, '', 'rare', 'The party deals {10%|15%|20%} more damage to elites.', '', '', '', L, ''),
  ('pty_first_strike', 'Party', 'First Strike', Y, '', 'common', 'For the first 3 s of each fight, heroes deal {10%|15%|20%} more damage.', '', '', '', L, 'Nadira\'s Ambush does this for her alone.'),
  ('pty_rally', 'Party', 'Rally', Y, '', 'rare', 'The first time a hero falls in a fight, the others attack {10%|15%|20%} faster for the rest of it.', '', '', '', L, ''),
  ('pty_warding_start', 'Party', 'Warding Start', Y, '', 'rare', 'Every hero starts each fight with a shield worth {4%|6%|8%} of max health.', '', '', '', L, ''),
]

RETIRE = [
  ('fortunes_edge', 'Fortune\'s Edge', 'Party', 'Miracles cost less gauge.', 'Depends on the Miracle Gauge, which the director removed. Replace with any new party Essence.'),
  ('gauge_surge', 'Gauge Surge', 'Party', 'Hits and heals fill the Miracle Gauge faster.', 'Depends on the Miracle Gauge, which the director removed.'),
  ('Warrior / Priest / Mage / Assassin / Barbarian / Summoner Essences', '(44 Essences)', 'Old heroes', 'Built for the advanced heroes.',
   'Those heroes are hidden in company mode. Several use threat (Bulwark Stance, Glass Cannon, Shadowstep, Spirit Link). Leave them unless the advanced heroes come back.'),
]

ARIAL = 'Arial'
hdr_fill = PatternFill('solid', fgColor='3A3247')
kind_fill = {B: 'EEF3FA', A: 'FBF1E6', P: 'EEF7EC', S: 'F3EEF8', Y: 'F7F5EE'}
thin = Side(style='thin', color='C9C2B6')
box = Border(left=thin, right=thin, top=thin, bottom=thin)

wb = Workbook()
rd = wb.active
rd.title = 'Read me'
es = wb.create_sheet('Essences')
rt = wb.create_sheet('Retire')

cols = ['ID', 'Class', 'Name', 'Kind', 'Changes skill', 'Rarity', 'Text (ranks: {I|II|III})', 'Cannot pair with', 'Needs in party', 'Positional', 'Build effort', 'Notes', 'Director pick']
widths = [22, 10, 22, 14, 15, 9, 70, 20, 13, 10, 11, 48, 13]
for i, (c, w) in enumerate(zip(cols, widths), start=1):
    cell = es.cell(row=1, column=i, value=c)
    cell.font = Font(name=ARIAL, bold=True, color='FFFFFF')
    cell.fill = hdr_fill
    cell.alignment = Alignment(vertical='center', wrap_text=True)
    cell.border = box
    es.column_dimensions[cell.column_letter].width = w
es.row_dimensions[1].height = 30
ids = set()
for r, row in enumerate(E, start=2):
    assert row[0] not in ids, row[0]
    ids.add(row[0])
    for i, v in enumerate(row, start=1):
        cell = es.cell(row=r, column=i, value=v)
        cell.font = Font(name=ARIAL, size=10, bold=(i == 3))
        cell.alignment = Alignment(vertical='top', wrap_text=True)
        cell.fill = PatternFill('solid', fgColor=kind_fill[row[3]])
        cell.border = box
    pick = es.cell(row=r, column=13)
    pick.font = Font(name=ARIAL, size=10, color='0000FF')
    pick.fill = PatternFill('solid', fgColor='FFFF00')
    pick.border = box
import re
for row in E:   # rank groups have three values; one-rank Essences say so
    groups = re.findall(r'\{([^}]*)\}', row[6])
    assert all(g.count('|') == 2 for g in groups), row[0]
    assert groups or 'One rank' in row[6], row[0]
    assert '}%' not in row[6], row[0]
for row in E:   # every exclusive pair names a real Essence, both ways
    for other in filter(None, row[7].split(',')):
        mate = next(x for x in E if x[0] == other.strip())
        assert row[0] in mate[7], (row[0], other)
last = len(E) + 1
dv = DataValidation(type='list', formula1='"Keep,Maybe,Cut"', allow_blank=True)
dv.add(f'M2:M{last}')
es.add_data_validation(dv)
es.conditional_formatting.add(f'A2:L{last}', FormulaRule(formula=[f'$M2="Cut"'], font=Font(color='9A9A9A', strike=True)))
es.conditional_formatting.add(f'A2:L{last}', FormulaRule(formula=[f'$M2="Keep"'], font=Font(color='1F6B2A')))
es.freeze_panes = 'D2'
es.auto_filter.ref = f'A1:M{last}'

# Read me: legend and live counts
rd.column_dimensions['A'].width = 24
for col in 'BCDEFGH':
    rd.column_dimensions[col].width = 13
def put(cell, v, **f):
    rd[cell] = v
    rd[cell].font = Font(name=ARIAL, **f)
    rd[cell].alignment = Alignment(wrap_text=False, vertical='top')
put('A1', 'Basic-class Essences: DRAFT pool', bold=True, size=14)
put('A2', 'Draft for the director to choose from (Dec 9). Nothing here is in the game yet. All numbers are drafts.', italic=True)
lines = [
    'How to pick: on the Essences tab, set "Director pick" (yellow, blue text) to Keep, Maybe or Cut. Kept rows turn green, cut rows are struck through.',
    'A full set in the old pool was 8 per class (3 ability, 3 passive, 2 basic attack). Each class here has 15-16 to choose from.',
    'Text uses the game\'s rank notation {Rank I|Rank II|Rank III}: ranks are 50% / 75% / 100% of the full value, as today.',
    '"Cannot pair with": the two are never offered to the same hero together (same rule as today). "Needs in party": synergy, offered only with that class.',
    'Positional = the Essence cares about hexes (next to, 2 hexes, 3 or more away). Build effort: Low = existing effects; Medium = a new rule or trigger; High = new movement.',
    'Kept to the current design: no threat or aggro, no manual activation, no Miracle Gauge. Essences belong to the class, so all four characters of a class share them.',
    'Retire tab: Essences in today\'s pool that no longer fit (Miracle-based), for the director to confirm.',
]
for i, t in enumerate(lines):
    put(f'A{4 + i}', t, size=10)
r0 = 4 + len(lines) + 1
put(f'A{r0}', 'Counts (update as you pick)', bold=True)
heads = ['Group', 'Total', 'Basic attack', 'Ability', 'Passive', 'Rare+epic', 'Keep', 'Maybe']
for j, h in enumerate(heads):
    c = rd.cell(row=r0 + 1, column=1 + j, value=h)
    c.font = Font(name=ARIAL, bold=True, color='FFFFFF')
    c.fill = hdr_fill
groups = ['Fighter', 'Healer', 'Caster', 'Archer', 'Rogue']
rng = f"Essences!$B$2:$B${last}"
kind = f"Essences!$D$2:$D${last}"
rar = f"Essences!$F$2:$F${last}"
pick = f"Essences!$M$2:$M${last}"
row = r0 + 2
for g in groups:
    q = f'"{g}"'
    vals = [g, f'=COUNTIFS({rng},{q},{kind},"<>Synergy")', f'=COUNTIFS({rng},{q},{kind},"{B}")', f'=COUNTIFS({rng},{q},{kind},"{A}")',
            f'=COUNTIFS({rng},{q},{kind},"{P}")', f'=COUNTIFS({rng},{q},{kind},"<>Synergy",{rar},"<>common")',
            f'=COUNTIFS({rng},{q},{kind},"<>Synergy",{pick},"Keep")', f'=COUNTIFS({rng},{q},{kind},"<>Synergy",{pick},"Maybe")']
    for j, v in enumerate(vals):
        rd.cell(row=row, column=1 + j, value=v).font = Font(name=ARIAL, size=10)
    row += 1
for label, kname in [('Synergy', S), ('Party', Y)]:
    vals = [label, f'=COUNTIFS({kind},"{kname}")', '', '', '', f'=COUNTIFS({kind},"{kname}",{rar},"<>common")',
            f'=COUNTIFS({kind},"{kname}",{pick},"Keep")', f'=COUNTIFS({kind},"{kname}",{pick},"Maybe")']
    for j, v in enumerate(vals):
        rd.cell(row=row, column=1 + j, value=v).font = Font(name=ARIAL, size=10)
    row += 1
vals = ['All', f'=COUNTA(Essences!$A$2:$A${last})', '', '', '', f'=COUNTIFS({rar},"<>common")', f'=COUNTIFS({pick},"Keep")', f'=COUNTIFS({pick},"Maybe")']
for j, v in enumerate(vals):
    rd.cell(row=row, column=1 + j, value=v).font = Font(name=ARIAL, size=10, bold=True)

# Retire
for i, (c, w) in enumerate(zip(['Current id', 'Name', 'Owner', 'What it does', 'Why it no longer fits'], [34, 18, 12, 44, 80]), start=1):
    cell = rt.cell(row=1, column=i, value=c)
    cell.font = Font(name=ARIAL, bold=True, color='FFFFFF')
    cell.fill = hdr_fill
    rt.column_dimensions[cell.column_letter].width = w
for r, row in enumerate(RETIRE, start=2):
    for i, v in enumerate(row, start=1):
        cell = rt.cell(row=r, column=i, value=v)
        cell.font = Font(name=ARIAL, size=10)
        cell.alignment = Alignment(vertical='top', wrap_text=True)

from openpyxl.workbook.properties import CalcProperties
wb.calculation = CalcProperties(fullCalcOnLoad=True)   # no LibreOffice here to cache values: Excel computes the counts on open
wb.save(OUT)
print(OUT, len(E), 'essences')
