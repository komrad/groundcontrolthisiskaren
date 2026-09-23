# FMC WAYPOINT

*The flight computer wants a waypoint. It will accept exactly one. It will not tell you which. Sound familiar?*

**What it looks like:** a flight management computer keyboard (CDU) with a black screen at the top and a lot of keys.

- The screen's title says **DIRECT TO**. Below it, on the right, is a line titled **NAV DATA** that shows either **CURRENT** (green) or **EXPIRED** (amber). The other text on the screen (the route, page number and the "< INDEX" prompt) is decoration.
- At the bottom of the screen is the **scratchpad**: five large letters in five boxes, one per **column**.
- Under each column is an **up key** (▲) and a **down key** (▼). Each column cycles through **six letters** for that column; the down key goes backwards through the same six. The six letters within one column are all different.
- The small keys beside the screen and the grey function keys (INIT REF, RTE, LEGS, HOLD, PROG, FIX, MENU, CLR) do nothing.
- A big **EXEC** key at the bottom right, with a white light bar above it.

To fix the module: spell the one valid waypoint in the scratchpad and press **EXEC**. Pressing EXEC with anything else is a strike.

## Section 1: which database?

The waypoint must come from the active database. Find it with this table. A "data-link port" is a **SATCOM** or **ACARS** data port on any port plate.

| Aircraft has a data-link port? | NAV DATA shows | Active database |
|---|---|---|
| No | CURRENT | DATABASE A |
| Yes | CURRENT | DATABASE B |
| No | EXPIRED | DATABASE B |
| Yes | EXPIRED | DATABASE A |

## Section 2: find the waypoint

Ask the pilot for the six letters of each column (pressing the up key six times shows all of them). Exactly **one** waypoint from the **active** database can be spelled with them: its first letter is in column 1, its second letter in column 2, and so on. Tip: start with the column whose letters rule out the most waypoints.

Careful: a waypoint from the **other** database can often also be spelled. It is wrong.

### DATABASE A

| | | | | | |
|---|---|---|---|---|---|
| BLAME | BOGEY | CIDER | DUCKS | GRUMP | HALOS |
| KAREN | LATTE | MANGO | NEVIL | OPERA | PETTY |
| RINGO | SPEAK | SULKY | TOPAZ | VAPOR | WHINY |

### DATABASE B

| | | | | | |
|---|---|---|---|---|---|
| BINGO | BREAK | CRANK | DENSE | FUDGE | GLOAT |
| KOALA | LIMBO | MERCY | NOTAM | PLUMB | QUAIL |
| RUMBA | SALTY | SHIFT | TANGO | TWEET | WAFER |

When the pilot has spelled the waypoint, press **EXEC**.
