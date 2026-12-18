# VFX strips: rog_01_duelist, round 0

No glow on either (X9 passed without it).

```
s('rog_01_duelist_parry', 104, 100, 6, 52.0, 50.0)  // colours 8, partly transparent pixels 0
s('rog_01_duelist_challenge', 120, 120, 6, 60.0, 60.0)  // colours 8, partly transparent pixels 0
```

| Strip | Plays | Compared with |
|---|---|---|
| `fx/rog_01_duelist_parry.png` | at the Duelist on `ParryFx` (replaces the code arc) | `basic_fighter_brace.png` |
| `fx/rog_01_duelist_challenge.png` | on the challenged enemy when Challenge strikes (the step already plays `leap_impact.png`) | `basic_rogue_stab.png` |

`parry_raw_v1.png` is the rejected first attempt: one arc crossed into the neighbouring cell.
