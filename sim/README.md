# Reading the C simulator

A key to `rail-sim.c` for porting its bots to TypeScript. Port the behavior, not the global variables or the terse style.

| In C | Meaning |
|---|---|
| `P[p]`, `q` | The player. `net` = their network, `crew` = has a second crew |
| `Train`: `city`, `edge`, `rem`, `nslot`, `nt`, `t[]` | City, current track or -1, spaces left, slots, tickets held, the tickets |
| `lasttgt` | The city this train was heading for: `BotMemory.targets[train]` |
| `EA`, `EB`, `ES`, `own`, `railed`, `base` | Track ends, spaces, owner, city has rail, shortest distance |
| `M[r][k]`, `trig`, `finalR`, `built` | Offers, spike driven, final round, tracks built by everyone |
| `remain()` | Turns this player expects to have left, counting this one |
| `noBuild`, `desp` | Route modes: no new track; desperate |
| `rf()`, `ri(n)` | Random numbers: use `BotMemory.rng` |

Leave out the free move for stuck trains (the block commented `wagon toward something useful`), the goober, `force`, `fixedend`, `seat` and all statistics.
