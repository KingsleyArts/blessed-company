# Nadira the Duelist (rog_01_duelist): design sheet (round 1)

Existing advanced class, promotion of the named character rog_01, Nadira. Name, role, numbers and skill text are copied unchanged from `data/`. `docs/gdd.md` has no Duelist entry (expected). Only the `Look` section is new. This is art only: it changes no rules and proposes no data rows.

## Identity
- Character: Nadira (`rog_01`), Female, adult (early twenties), `BasicRogue`, personal passive `Ambush`: "For the first 4 s of every fight she deals 50% more damage."
- Class: Duelist, promoted from BasicRogue (`AdvancedClassData.csv` Order 2)
- Role: MeleeDPS
- Blurb: "Steps to the strongest enemy and ties it up. Parries a hit every few seconds."
- Basic attack: Twin Daggers: "Fast cuts with both daggers."
- Active: Challenge (cooldown 10): "Steps to the strongest enemy within 3 hexes and strikes it for 180% damage. For 4 s that enemy deals 25% less damage and the Duelist takes 30% less. That enemy becomes the target."
- Class passive: Momentum, kept from BasicRogue: "A kill makes Shadowstep ready again at once." (`PassiveData.csv`, unchanged). The Duelist has no Shadowstep: for her a kill makes Challenge, her active, ready again (`src/core/advancedClasses.test.ts`, "keeps Twin Daggers and Momentum").
- Advanced passive: Parry, added on top of Momentum: "Once every 4 s, a hit on the Duelist is cut by 50% and the Duelist's next hit deals 40% more."

## Data rows (quoted unchanged)

`data/AdvancedClassData.csv`
```
Id,BaseClass,Order,Name,SwapsAttack,Provisional,HP,Damage,AttackPerSec,DefensePct,ActivePower,ActiveCooldown,Blurb,Notes
Duelist,BasicRogue,2,Duelist,0,0,,,,,,,Steps to the strongest enemy and ties it up. Parries a hit every few seconds.,Director Dec 16.
```

`data/ClassData.csv`
```
Name,RoleTag,BaseHP,BaseDamage,BaseAttackPerSec,BaseDefensePct,AutoActionId,AbilityId,AllowedStats,AllowedTargetTypes,AllowedTriggerModes,MoveSpeed,AttackRange,PreferredDistMin,PreferredDistMax,RetreatDistance,SmiteThreshold,ExtraAbilityIds,PassiveId
Duelist,MeleeDPS,160,13,1.3,10,TwinDaggers,Challenge,Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Range|Lifesteal,Closest|Weakest|Strongest|HealerFirst|ArcherFirst,OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow,380,150,0,150,0,-1,,Parry
```

The promoted hero also keeps the `PassiveId` of the BasicRogue row, `Momentum`; `Parry`, the Duelist row's `PassiveId`, becomes her advanced passive.

`data/PassiveData.csv`
```
Id,Name,Kind,Owner,Trigger,TriggerValue,InternalCooldown,Text
Momentum,Momentum,Class,BasicRogue,OnKill,0,0,A kill makes Shadowstep ready again at once.
```

`data/AbilityData.csv`
```
Name,Cooldown,EffectIds,AllowedTriggerModes,Notes
Challenge,10,Challenge_1|Challenge_2|Challenge_3|Challenge_4,OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow,Duelist active (Dec 16): steps to the strongest enemy in reach and strikes it; it deals less damage and the Duelist takes less for a time. DRAFT.
```

`data/AbilityEffectData.csv`
```
Name,AbilityId,Order,EffectType,TargetSelector,Stat,Value,Duration,Notes
Challenge_1,Challenge,0,Leap,ChallengeTarget,,1,3,DRAFT Dec 16: Duration = reach in hexes; the enemy with the most health in reach that has a free hex beside it
Challenge_2,Challenge,1,Damage,AttackTarget,,1.8,0,DRAFT Dec 16: Value = damage scale
Challenge_3,Challenge,2,ApplyModifier,AttackTarget,Damage,-0.25,4,DRAFT Dec 16: the challenged enemy deals 25% less damage for Duration seconds
Challenge_4,Challenge,3,ApplyModifier,Self,DamageTakenReduction,0.3,4,DRAFT Dec 16: the Duelist takes 30% less damage for Duration seconds
```

`data/AdvancedTuneData.csv`
```
Key,Value,Notes
ParrySeconds,4,DRAFT. Duelist passive Parry: seconds between parries.
ParryCut,0.5,DRAFT. Share of the parried hit that is removed.
ParryBonus,0.4,DRAFT. The Duelist's next hit after a parry deals this much more.
```

`data/CharacterData.csv`
```
Id,Name,Gender,Class,Starter,PersonalPassiveId,UnlockFloor,Weight,DefaultParty,Order
rog_01,Nadira,Female,BasicRogue,true,Ambush,0,1,false,17
```

## Look
Nadira, the same person, now a trained duellist: a sly street thief who has learned to fence.

- Body: unchanged from her approved sheet. Adult woman in her early twenties, slim and athletic, medium height, dark brown skin, half-lidded amber eyes, sly confident face.
- Hair: unchanged. White, short, messy and layered, a thin braid across the top like a headband, one upright strand. No hat, so the braid and strand stay visible.
- Accessories kept: teal diamond drop earrings, teal cloth wrap on one forearm, teal lining, brown leather belt with brass buckle and drawstring pouch.
- Outfit: fitted midnight-blue duelling coat with split tails, teal lining and narrow gold trim, closed to a high collar over an ivory stock; chest and midriff fully covered (rule C4); a short half-cape on the left shoulder, teal inside, held by a gold clasp with a small ivory plume; dark leather gloves; short black shorts under the coat, black thigh-high stockings with brown leather thigh straps and brass buckles (as on her Rogue sheet); brown knee boots with buckled straps.
- Weapons: right hand, a long slim duelling blade (a long stiletto) with a gold cup guard; left hand, a shorter parrying dagger with a wide gold crossguard.
- Stance: side-on fencing guard, turned slightly to the right.
- Colours: white hair `#EEEAF0`, amber `#D8A040`, dark brown skin `#5A3828`, midnight blue `#24365E`, teal `#2A9A9A`, ivory `#E8DDC4`, gold `#C9A24A`, dark leather `#4A3226`.

### Changed from her Rogue sheet
Halter crop top replaced by the closed high-collar coat (rule C4: chest and midriff covered). Shorts, thigh-high stockings and thigh straps are kept from her Rogue sheet (director's change). Black cowl and chest knife harness removed. Twin short daggers become a long blade and a parrying dagger.
