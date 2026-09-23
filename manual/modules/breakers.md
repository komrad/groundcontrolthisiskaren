# CIRCUIT BREAKERS

*Somebody plugged the karaoke machine into the avionics bus. Again.*

**What it looks like:** a black breaker panel with **two rows of four positions** (top row and bottom row, each counted left to right). On the right side is a small **DC VOLTS** display, a **BUS TIE** push button under a yellow-and-black striped **guard**, and a **BUS TIED** lamp.

Each of the eight positions holds either a **breaker** or a **blank cap** (a flat black plug with no label, no light and no collar). **Blank caps do not count** and can be ignored. There are six, seven or eight breakers.

Every breaker has, from top to bottom:

- A printed **label** (for example `PITOT HT`, `FUEL PMP 2`, `COFFEE MKR`). Labels may be printed on two lines; read them as one label. No two breakers share a label.
- A small round **amber LED**: **lit** or **unlit**. The LEDs never change.
- The breaker itself: a black plunger sitting in a coloured **collar** ring. The collar is **white**, **yellow**, **red**, **blue** or **black**.
  - **IN**: only the short black cap shows, sitting in the middle of the collar.
  - **PULLED** (popped out): the plunger sticks out further and shows a **white band** between its black cap and the collar.
- A small **TRIP flag window** under the breaker. It shows an orange **TRIP** flag if that breaker was **found popped** when the module was first seen, and is black otherwise. The TRIP flag **never changes**, even after the breaker is pushed in or pulled.

Clicking a breaker pulls it out or pushes it back in. The DC VOLTS display is decoration and is never used by the rules.

## Section 1: find each breaker's letter

Treat every breaker separately. A label **contains a digit** only if a printed numeral appears on it (for example `NAV 2`, `CATERING 4U`). Numbers spelled out in letters (for example `TEA FOR TWO`) are **not** digits.

| Collar | LED unlit, no digit | LED unlit, digit | LED lit, no digit | LED lit, digit |
|---|---|---|---|---|
| White | I | E | T | N |
| Yellow | K | A | P | E |
| Red | P | T | N | I |
| Blue | T | N | E | A |
| Black | A | P | K | T |

## Section 2: what the letter means

Each letter decides whether that breaker must end **PULLED** or **IN**.

| Letter | The breaker must end… |
|---|---|
| P | PULLED. |
| I | IN. |
| T | The **opposite** of how it was found: **IN** if it has a TRIP flag, **PULLED** if it has no TRIP flag. |
| K | **As it was found**: **PULLED** if it has a TRIP flag, **IN** if it has no TRIP flag. |
| E | PULLED if the **last digit of the tail number is even** (0, 2, 4, 6, 8), otherwise IN. |
| N | PULLED if the aircraft has **3 or more engines**, otherwise IN. |
| A | PULLED if the aircraft has at least one **ARINC** data port (on any plate), otherwise IN. |

## Section 3: committing

1. Set every breaker to its required position. Breakers that are already right stay as they are.
2. Lift the striped guard (click it) and press **BUS TIE**.
3. If every breaker is right, the **BUS TIED** lamp lights and the module is fixed.
4. If any breaker is wrong, it is a strike. The breakers stay exactly as they were set and the guard drops closed: fix them, lift the guard and press BUS TIE again.
