"""First-draft content of art/roster/roster.xlsx (Phase Two). Used once, by `roster_workbook.py build`, to create the workbook.
After that the WORKBOOK is the source of truth: edit it and run `roster_workbook.py import`. Every number here is DRAFT/PLACEHOLDER
pending playtest, sized against the shipped heroes in data/ClassData.csv (novices sit below the heroes they promote into)."""

TRIGGER_MODES = 'OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow'
TARGET_TYPES = 'Closest|Weakest|Strongest|HealerFirst|ArcherFirst'

# Basic Classes: internal id (ClassData Name), shown name, combat numbers, and the three shared kit pieces.
CLASSES = [
    dict(Class='BasicFighter', DisplayName='Fighter', RoleTag='Tank', BaseHP=250, BaseDamage=8, BaseAttackPerSec=1.0, BaseDefensePct=30, BaseThreat=1.0,
         ThreatMultiplier=1.0, MoveSpeed=320, AttackRange=150, PreferredDistMin=0, PreferredDistMax=150, RetreatDistance=0, SmiteThreshold=-1,
         HexReach=1, AutoCastTime=0, AutoWindup=0.3, Projectile='No', BasicAttack='FighterSlash', ActiveAbility='ShieldBrace', ClassPassive='SecondWind',
         AllowedStats='Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Threat|Thorns|Fortitude',
         AllowedTargetTypes='', Notes='DRAFT. Novice Warrior line: below the Warrior (300 health, 40% defense, 9 damage).'),
    dict(Class='BasicHealer', DisplayName='Healer', RoleTag='Healer', BaseHP=130, BaseDamage=4, BaseAttackPerSec=0.8, BaseDefensePct=0, BaseThreat=1.0,
         ThreatMultiplier=1.0, MoveSpeed=280, AttackRange=700, PreferredDistMin=600, PreferredDistMax=700, RetreatDistance=500, SmiteThreshold=0.6,
         HexReach=3, AutoCastTime=1.5, AutoWindup=0, Projectile='Yes', BasicAttack='HealerMend', ActiveAbility='SoothingWave', ClassPassive='LingeringRemedy',
         AllowedStats='Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|Range|HealPower|HealingEcho',
         AllowedTargetTypes=TARGET_TYPES, Notes='DRAFT. Novice Priestess line: heals below 60% ally health like the Priest, otherwise strikes.'),
    dict(Class='BasicCaster', DisplayName='Caster', RoleTag='RangedDPS', BaseHP=115, BaseDamage=13, BaseAttackPerSec=0.7, BaseDefensePct=0, BaseThreat=1.0,
         ThreatMultiplier=1.0, MoveSpeed=260, AttackRange=900, PreferredDistMin=500, PreferredDistMax=800, RetreatDistance=400, SmiteThreshold=-1,
         HexReach=3, AutoCastTime=2.0, AutoWindup=0, Projectile='Yes', BasicAttack='SparkBolt', ActiveAbility='ManaBurst', ClassPassive='Overcharge',
         AllowedStats='Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Range',
         AllowedTargetTypes=TARGET_TYPES, Notes='DRAFT. Novice Mage line: below the Mage (130 health, 16 damage).'),
    dict(Class='BasicArcher', DisplayName='Archer', RoleTag='RangedDPS', BaseHP=120, BaseDamage=10, BaseAttackPerSec=1.0, BaseDefensePct=0, BaseThreat=1.0,
         ThreatMultiplier=1.0, MoveSpeed=300, AttackRange=900, PreferredDistMin=500, PreferredDistMax=800, RetreatDistance=400, SmiteThreshold=-1,
         HexReach=3, AutoCastTime=0, AutoWindup=0.3, Projectile='Yes', BasicAttack='ArrowShot', ActiveAbility='PinningShot', ClassPassive='FirstVolley',
         AllowedStats='Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Range',
         AllowedTargetTypes=TARGET_TYPES, Notes='DRAFT. New line (no shipped hero yet): steady ranged damage, 10 per second.'),
    dict(Class='BasicRogue', DisplayName='Rogue', RoleTag='MeleeDPS', BaseHP=125, BaseDamage=12, BaseAttackPerSec=1.3, BaseDefensePct=0, BaseThreat=1.0,
         ThreatMultiplier=1.0, MoveSpeed=380, AttackRange=150, PreferredDistMin=0, PreferredDistMax=150, RetreatDistance=0, SmiteThreshold=-1,
         HexReach=1, AutoCastTime=0, AutoWindup=0.15, Projectile='No', BasicAttack='TwinDaggers', ActiveAbility='Backstab', ClassPassive='Momentum',
         AllowedStats='Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Lifesteal',
         AllowedTargetTypes=TARGET_TYPES, Notes='DRAFT. Novice Assassin line: below the Assassin (140 health, 14 damage at 1.4/s).'),
]

# Effect slots: Type, Target, Stat, Value, Duration (the AbilityEffectData columns). Value is a damage or heal scale, a stat fraction or seconds.
def fx(t, target, value, stat='', duration=0):
    return dict(Type=t, Target=target, Stat=stat, Value=value, Duration=duration)

ATTACKS = [
    dict(Id='FighterSlash', Class='BasicFighter', Name='Sword Slash', Text='A steady swing of the arming sword.', Effect=None, Notes=''),
    dict(Id='HealerMend', Class='BasicHealer', Name='Mend', Text='A cast that heals the most hurt ally, or sends a mote of green light at an enemy when no one needs healing.',
         Effect=fx('Heal', 'CurrentTarget', 1.3), Notes='Heal Value = heal scale x base heal 8 (the Priest is 1.5875).'),
    dict(Id='SparkBolt', Class='BasicCaster', Name='Spark Bolt', Text='A ranged cast: an amethyst spark flies from the wand to the target.', Effect=None, Notes=''),
    dict(Id='ArrowShot', Class='BasicArcher', Name='Arrow Shot', Text='A quick arrow from the shortbow.', Effect=None, Notes=''),
    dict(Id='TwinDaggers', Class='BasicRogue', Name='Twin Daggers', Text='Fast cuts with both daggers.', Effect=None, Notes=''),
]

ACTIVES = [
    dict(Id='ShieldBrace', Class='BasicFighter', Name='Shield Brace', Cooldown=12, ThreatMultiplier=1.0, AllowedTriggerModes=TRIGGER_MODES,
         Text='Braces behind the shield when an enemy is close, taking 30% less damage for 4 s.',
         Effects=[fx('ApplyModifier', 'SelfIfEnemyInRange', 0.30, 'DamageTakenReduction', 4)], Notes='Cast only with an enemy in reach.'),
    dict(Id='SoothingWave', Class='BasicHealer', Name='Soothing Wave', Cooldown=16, ThreatMultiplier=1.0, AllowedTriggerModes=TRIGGER_MODES,
         Text='A wave of green light heals every ally.',
         Effects=[fx('Heal', 'AllAllies', 1.0)], Notes='Healing Chorus is 1.7 every 18 s.'),
    dict(Id='ManaBurst', Class='BasicCaster', Name='Mana Burst', Cooldown=10, ThreatMultiplier=1.0, AllowedTriggerModes=TRIGGER_MODES,
         Text='Bursts arcane force on the target, hitting it and every enemy next to it for 160% damage.',
         Effects=[fx('Damage', 'AreaAroundTarget', 1.6, '', 200)], Notes='Duration = radius in world units (one hex ring in hex mode).'),
    dict(Id='PinningShot', Class='BasicArcher', Name='Pinning Shot', Cooldown=9, ThreatMultiplier=1.0, AllowedTriggerModes=TRIGGER_MODES,
         Text='A carefully aimed arrow at the weakest enemy in reach for 220% damage.',
         Effects=[fx('Damage', 'WeakestEnemy', 2.2)], Notes='Reach is the Archer\'s own reach.'),
    dict(Id='Backstab', Class='BasicRogue', Name='Backstab', Cooldown=8, ThreatMultiplier=1.0, AllowedTriggerModes=TRIGGER_MODES,
         Text='Drives both daggers into the weakest enemy in reach for 250% damage.',
         Effects=[fx('Damage', 'WeakestEnemy', 2.5)], Notes='Reach is one hex (melee).'),
]

# Passives: a trigger (when) and up to two effects (what). Triggers and targets are listed on the Documentation sheet.
def pas(Id, Owner, Name, Text, Trigger, TriggerValue, Cooldown, Effects, Notes=''):
    return dict(Id=Id, Owner=Owner, Name=Name, Text=Text, Trigger=Trigger, TriggerValue=TriggerValue, InternalCooldown=Cooldown, Effects=Effects, Notes=Notes)

CLASS_PASSIVES = [
    pas('SecondWind', 'BasicFighter', 'Second Wind', 'Once per fight, below half health, a shield worth 20% of max health soaks damage for 6 s.',
        'OnceBelowHealth', 0.5, 0, [fx('Shield', 'Self', 0.20, '', 6)]),
    pas('LingeringRemedy', 'BasicHealer', 'Lingering Remedy', 'Soothing Wave also leaves every ally a shield worth 5% of max health for 4 s.',
        'OnAbilityCast', 0, 0, [fx('Shield', 'AllAllies', 0.05, '', 4)]),
    pas('Overcharge', 'BasicCaster', 'Overcharge', 'Every fourth Spark Bolt that lands releases an extra burst on its target for 60% damage.',
        'EveryNthAttack', 4, 0, [fx('Damage', 'AttackTarget', 0.6)]),
    pas('FirstVolley', 'BasicArcher', 'First Volley', 'Attacks 40% faster for the first 5 s of every fight.',
        'FightStart', 0, 0, [fx('ApplyModifier', 'Self', 0.40, 'AttackSpeed', 5)]),
    pas('Momentum', 'BasicRogue', 'Momentum', 'A kill makes Backstab ready again at once.',
        'OnKill', 0, 0, [fx('ReduceCooldown', 'Self', 99)]),
]

PERSONAL_PASSIVES = [
    pas('ShieldForTheCompany', 'ftr_01', 'Shield for the Company', 'When an ally drops below 40% health, he throws a shield over them worth 15% of their max health for 5 s. Once every 10 s.',
        'AllyBelowHealth', 0.4, 10, [fx('Shield', 'TriggerUnit', 0.15, '', 5)], 'Plays as a bodyguard: keeps fragile allies up.'),
    pas('Riposte', 'ftr_02', 'Riposte', 'When an enemy in reach hits her, she strikes back for 80% damage. Once every 3 s.',
        'OnHitTaken', 0, 3, [fx('Damage', 'TriggerUnit', 0.8)], 'Wants to be hit: rewards placing her where enemies pile in.'),
    pas('BrawlersBlood', 'ftr_03', "Brawler's Blood", 'Below half health she attacks 35% faster and heals for 15% of the damage she deals.',
        'WhileBelowHealth', 0.5, 0, [fx('ApplyModifier', 'Self', 0.35, 'AttackSpeed', 1), fx('ApplyModifier', 'Self', 0.15, 'Lifesteal', 1)],
        'A tank that turns aggressive when hurt.'),
    pas('BarFight', 'ftr_04', 'Bar Fight', 'Shield Brace also bashes every enemy next to her for 80% damage.',
        'OnAbilityCast', 0, 0, [fx('Damage', 'AreaAroundSelf', 0.8, '', 200)], 'Her defensive cast becomes an area hit.'),
    pas('GentleTonic', 'hlr_01', 'Gentle Tonic', 'Her heals also give the healed ally a shield worth 6% of max health for 4 s. Once every 4 s.',
        'OnHealGiven', 0, 4, [fx('Shield', 'TriggerUnit', 0.06, '', 4)], 'Heals that overflow into protection.'),
    pas('Triage', 'hlr_02', 'Triage', 'When an ally drops below 30% health, she patches them up at once for a large heal. Once every 10 s.',
        'AllyBelowHealth', 0.3, 10, [fx('Heal', 'TriggerUnit', 2.0)], 'Emergency healer: saves allies on the brink.'),
    pas('LastPrayer', 'hlr_03', 'Last Prayer', 'The first time an ally falls in a fight, she heals every other ally.',
        'OnAllyFall', 0, 999, [fx('Heal', 'AllAllies', 2.0)], 'A comeback button when the fight turns.'),
    pas('PreciseIncision', 'hlr_04', 'Precise Incision', 'Every third strike he lands on an enemy cuts again for 120% damage.',
        'EveryNthAttack', 3, 0, [fx('Damage', 'AttackTarget', 1.2)], 'A healer who adds real damage between heals.'),
    pas('EagerSpark', 'cst_01', 'Eager Spark', 'Mana Burst is ready at the start of every fight.',
        'FightStart', 0, 0, [fx('ReduceCooldown', 'Self', 99)], 'Opens every fight with a burst.'),
    pas('ProdigysProof', 'cst_02', "Prodigy's Proof", 'Each kill brings Mana Burst 3 s closer.',
        'OnKill', 0, 0, [fx('ReduceCooldown', 'Self', 3)], 'Chains bursts through weak packs.'),
    pas('Foretold', 'cst_03', 'Foretold', 'Every 10 s she reads the fight, and every ally attacks 10% faster for 4 s.',
        'Periodic', 10, 0, [fx('ApplyModifier', 'AllAllies', 0.10, 'AttackSpeed', 4)], 'A caster who supports the whole party.'),
    pas('LeastEffort', 'cst_04', 'Least Effort', 'He casts 30% slower, but every Spark Bolt hits 60% harder.',
        'FightStart', 0, 0, [fx('ApplyModifier', 'Self', -0.30, 'AttackSpeed', 600), fx('ApplyModifier', 'Self', 0.60, 'Damage', 600)],
        'Few, heavy hits: better against tough single enemies.'),
    pas('HuntersRush', 'arc_01', "Hunter's Rush", 'Each kill makes her attack 40% faster for 4 s.',
        'OnKill', 0, 0, [fx('ApplyModifier', 'Self', 0.40, 'AttackSpeed', 4)], 'Snowballs through packs.'),
    pas('RallyingPresence', 'arc_02', 'Rallying Presence', 'At the start of every fight, every ally deals 10% more damage for 8 s.',
        'FightStart', 0, 0, [fx('ApplyModifier', 'AllAllies', 0.10, 'Damage', 8)], 'Makes the party\'s opening stronger.'),
    pas('PatientShot', 'arc_03', 'Patient Shot', 'Every fourth arrow she lands, she looses another at the weakest enemy in reach.',
        'EveryNthAttack', 4, 0, [fx('Damage', 'WeakestEnemy', 1.0)], 'Picks off stragglers while holding her target.'),
    pas('Ricochet', 'arc_04', 'Ricochet', 'Every fifth arrow he lands splinters, hitting the target and every enemy next to it for 80% damage.',
        'EveryNthAttack', 5, 0, [fx('Damage', 'AreaAroundTarget', 0.8, '', 200)], 'A single-target archer with some area damage.'),
    pas('Ambush', 'rog_01', 'Ambush', 'For the first 4 s of every fight she deals 50% more damage.',
        'FightStart', 0, 0, [fx('ApplyModifier', 'Self', 0.50, 'Damage', 4)], 'Opens hard: place her on the first kill.'),
    pas('SnackBreak', 'rog_02', 'Snack Break', 'Each kill, she snacks on something she stole and heals.',
        'OnKill', 0, 0, [fx('Heal', 'Self', 1.5)], 'A rogue who sustains herself through kills.'),
    pas('DisarmingSmile', 'rog_03', 'Disarming Smile', 'Every fourth strike charms her target: it deals 25% less damage for 3 s.',
        'EveryNthAttack', 4, 0, [fx('ApplyModifier', 'AttackTarget', -0.25, 'Damage', 3)], 'Weakens the enemy she is on.'),
    pas('RooftopRoll', 'rog_04', 'Rooftop Roll', 'When hit, he rolls with it and takes 50% less damage for 1.5 s. Once every 8 s.',
        'OnHitTaken', 0, 8, [fx('ApplyModifier', 'Self', 0.50, 'DamageTakenReduction', 1.5)], 'A slippery melee who survives the front line.'),
]

# Recruitment: starters are owned from the first expedition; recruits cost Faith in the Temple (DRAFT: promotion costs 800).
RECRUIT_COST = 250
DEFAULT_PARTY = ['ftr_01', 'hlr_01', 'cst_01', 'arc_01']

# ---- New-player session (Dec 9): party slots, recruitment and the Training expedition. Added to an existing workbook by
# `roster_workbook.py upgrade` (new sheets only; nothing already in the workbook changes).
PROGRESSION = [
    dict(Key='StartingPartySlots', Value=3, Notes='Heroes per expedition on a new save.'),
    dict(Key='MaxPartySlots', Value=4, Notes='Heroes per expedition once the fourth slot is unlocked (no more than 4).'),
    dict(Key='FourthSlotFloor', Value=3, Notes='Clear this floor (Ascend from it) to unlock the fourth slot for good. DRAFT.'),
    dict(Key='PermitCostStandard', Value=1, Notes='Permits for a standard recruitment: three candidates, pick one.'),
    dict(Key='PermitCostDirect', Value=3, Notes='Permits to hire one chosen character directly (deterministic).'),
    dict(Key='OfferSize', Value=3, Notes='Candidates in a standard offer (fewer when fewer are eligible).'),
    dict(Key='TutorialPermits', Value=1, Notes='Permits for finishing (or skipping) the Training expedition, paid once per save.'),
    dict(Key='RenownPerRoom', Value=1, Notes='Renown for each fight room cleared.'),
    dict(Key='RenownPerElite', Value=2, Notes='Extra Renown for an Elite room.'),
    dict(Key='RenownPerFloor', Value=5, Notes='Renown for each floor cleared (Ascend).'),
    dict(Key='RenownNewBestFloor', Value=5, Notes='Extra Renown the first time the company reaches a floor.'),
    dict(Key='RenownPerBoss', Value=10, Notes='Extra Renown for a boss room.'),
    dict(Key='RenownPerVictory', Value=10, Notes='Extra Renown for a victory.'),
    dict(Key='RenownBase', Value=20, Notes='Renown for the first earned permit.'),
    dict(Key='RenownStep', Value=8, Notes='Each permit earned needs this much more Renown than the last.'),
    dict(Key='TutorialParty', Value='ftr_01|hlr_01|cst_01', Notes='The Training party (starter ids joined by |).'),
    dict(Key='TutorialEnemyMult', Value=0.8, Notes='Enemy health and damage in Training, against the normal game.'),
]

TUTORIAL = [
    dict(Stage=1, Room=1, Title='First Steps', Enemies='Grunt|Grunt', DoorRewards='', GaugeAfter=0,
         PlaceTip='Drag your heroes onto the lit hexes. Red arrows show who each enemy will attack first; blue arrows show who your heroes will attack. Press Start Fight when ready.',
         FightTip='Heroes fight on their own: a basic attack, and an ability that fires by itself whenever it is ready.',
         AfterTip='Room cleared. The icon over a door shows the reward in the room behind it. Tap a door to move on.',
         FailHint='Stand together on the lit hexes so the heroes can help each other.', Notes='The preparation-to-combat loop; very forgiving.'),
    dict(Stage=1, Room=2, Title='Guard the Caster', Enemies='Grunt|Grunt|Grunt', DoorRewards='gold|essence', GaugeAfter=0,
         PlaceTip='Enemies attack the closest hero. Liriel hits hard but cannot take many hits: put Bram between her and the enemies so the red arrows point at him.',
         FightTip='Elowen heals whoever is hurt most, from up to 3 hexes away. Keep her close enough to reach Bram.',
         AfterTip='Gold buys gear in the shop, and what you keep becomes Faith for the Office (Training pays none). Essence rooms give an upgrade for this expedition. Choose the reward you want.',
         FailHint='Move Bram in front, between the enemies and Liriel, until every red arrow points at him.', Notes='Protecting a fragile hero by intercepting enemy targeting.'),
    dict(Stage=1, Room=3, Title='Shield Wall', Enemies='Brute|Grunt|Grunt', DoorRewards='essence|gear', GaugeAfter=1,
         PlaceTip="Bram's passive, Shield Wall: heroes standing next to him take 15% less damage. A light-blue ring marks every hero it covers. The Brute's heavy blow hurts: keep it on Bram.",
         FightTip='Tap a portrait to read that hero\'s ability and passives.',
         AfterTip='The Miracle Gauge is full. In the next fight, tap a buff at the bottom left to strengthen the party for a few rooms.',
         FailHint='Keep Liriel and Elowen behind Bram and next to him, so Shield Wall covers them and the Brute goes for him.', Notes='Passives and positioning; then the buff system.'),
    dict(Stage=1, Room=4, Title='Pick Your Targets', Enemies='Shaman|Archer|Grunt|Grunt', DoorRewards='gold|essence', GaugeAfter=0,
         PlaceTip='Your heroes attack the closest enemy too. The Shaman heals the others and the Archer shoots from range: place Liriel so her blue arrow points at the Shaman.',
         FightTip='',
         AfterTip='One more room. No tips this time: use what you have learned.',
         FailHint='Bring Liriel close enough that the Shaman is the enemy nearest to her, with Bram still in front of her.', Notes='Prioritising dangerous enemies with the hero intent lines.'),
    dict(Stage=1, Room=5, Title='Final Test', Enemies='Brute|Archer|Grunt|Grunt', DoorRewards='', GaugeAfter=0,
         PlaceTip='', FightTip='',
         AfterTip='First Training complete. Step on the crystal and press Ascend: Fenna and Nadira are waiting in the Office to join the company.',
         FailHint='Fighter in front, fragile heroes behind and next to him, and your damage aimed at the most dangerous enemy.', Notes='Apply everything without instructions.'),
]
# Training 2 (director Dec 9): the short expedition after the player has changed the party.
TUTORIAL += [
    dict(Stage=2, Room=1, Title='New Faces', Enemies='Grunt|Grunt|Archer', DoorRewards='', GaugeAfter=0,
         PlaceTip='Your new party takes the field. If you brought Fenna, she shoots from 3 hexes away and belongs behind the front line. If you brought Nadira, she jumps to the weakest enemy and hits hardest in the first seconds, so start her close to the fight.',
         FightTip='Tap a portrait to read that hero\'s attack, ability and passive.',
         AfterTip='The party is chosen in the Office before every expedition. Any hero in the company can go: swap them to suit the floor ahead.',
         FailHint='Keep your sturdiest hero closest to the enemies and the fragile ones behind.', Notes='First fight with the changed party.'),
    dict(Stage=2, Room=2, Title='New Angles', Enemies='Brute|Grunt|Grunt', DoorRewards='gold|essence', GaugeAfter=0,
         PlaceTip='Each hero attacks the closest enemy. Move a hero and watch the blue arrow change to aim at a different one.',
         FightTip='',
         AfterTip='One more room. Finish it and Training is over: your free recruit is waiting in the Recruit tab.',
         FailHint='Keep the Brute\'s heavy blows on your sturdiest hero.', Notes='Placement with the new party.'),
    dict(Stage=2, Room=3, Title='Ready', Enemies='Shaman|Archer|Grunt|Grunt', DoorRewards='', GaugeAfter=0,
         PlaceTip='', FightTip='',
         AfterTip='Training complete. Step on the crystal and press Ascend to return to the Office.',
         FailHint='Aim your damage at the Shaman first: it heals the others.', Notes='Short final test, no tips.'),
]
