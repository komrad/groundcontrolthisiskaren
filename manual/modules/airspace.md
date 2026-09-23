# AIRSPACE NAV

*There are invisible walls in the sky. I can see them. You can't. Isn't that nice for me.*

**What it looks like:** a dark navigation display with a **6 × 6 grid of dots** inside a compass rose. The columns are labelled **A to F** (left to right) along the top and the rows **1 to 6** (top to bottom) down the left side. North is always up. On the grid are:

- two **VOR rings** (cyan circles around a dot),
- the **aircraft** (a small yellow aeroplane symbol, always pointing up),
- the **destination**: a solid **magenta triangle**,
- a thin **magenta line** showing where the aircraft has already flown.

Next to the display are four direction buttons: **N** (up), **E** (right), **S** (down) and **W** (left). Each press moves the aircraft one dot in that direction.

The **RESTRICTED** lamp (flashes red after flying into a boundary), the **WPT CAPTURED** lamp (lights green when the triangle is reached), the compass numbers around the edge and the small readouts in the display's corners do not matter for the rules.

## How to fly it

1. Ask for the positions of **both** VOR rings (for example "B5 and D2"). Some maps share one ring position, so you always need both.
2. Find the map below with exactly those two ring positions (the order the pilot says them does not matter).
3. Ask for the aircraft's position and the triangle's position.
4. Guide the aircraft to the triangle one button press at a time. The map's **restricted-airspace boundaries are invisible to the pilot.** Flying into a boundary, or off the edge of the grid, is a **strike**: the aircraft stays where it was and the boundary flashes red.
5. The module is fixed when the aircraft reaches the triangle.

Each map is given twice: as a drawing and as a list. In the drawing, `|` and `---` are boundaries, `O` marks a VOR ring and gaps are open air. In the list, every dot says which directions are **open** (you may fly that way) and which are **blocked** (strike). N = north/up, E = east/right, S = south/down, W = west/left. Moving N lowers the row number, S raises it, E goes towards F, W goes towards A.

| Map | VOR rings |
|---|---|
| Map 1 | A2 and F3 |
| Map 2 | B5 and D2 |
| Map 3 | D4 and F1 |
| Map 4 | A2 and E6 |
| Map 5 | C3 and F5 |
| Map 6 | B5 and E1 |
| Map 7 | C1 and D6 |
| Map 8 | D4 and A6 |
| Map 9 | C3 and E4 |

## Map 1: rings at A2 and F3

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |                   |   |
    +   +---+---+---+   +   +
 2  | O |           |       |
    +   +   +---+   +---+   +
 3  |   |   |       |     O |
    +   +   +   +---+   +---+
 4  |       |   |   |   |   |
    +---+---+   +   +   +   +
 5  |       |       |   |   |
    +   +---+---+---+   +   +
 6  |                       |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open E, W | blocked N, S
- C1: open E, W | blocked N, S
- D1: open E, W | blocked N, S
- E1: open S, W | blocked N, E
- F1: open S | blocked N, E, W
- A2: open N, S | blocked E, W
- B2: open E, S | blocked N, W
- C2: open E, W | blocked N, S
- D2: open S, W | blocked N, E
- E2: open N, E | blocked S, W
- F2: open N, S, W | blocked E
- A3: open N, S | blocked E, W
- B3: open N, S | blocked E, W
- C3: open E, S | blocked N, W
- D3: open N, W | blocked E, S
- E3: open E, S | blocked N, W
- F3: open N, W | blocked E, S
- A4: open N, E | blocked S, W
- B4: open N, W | blocked E, S
- C4: open N, S | blocked E, W
- D4: open S | blocked N, E, W
- E4: open N, S | blocked E, W
- F4: open S | blocked N, E, W
- A5: open E, S | blocked N, W
- B5: open W | blocked N, E, S
- C5: open N, E | blocked S, W
- D5: open N, W | blocked E, S
- E5: open N, S | blocked E, W
- F5: open N, S | blocked E, W
- A6: open N, E | blocked S, W
- B6: open E, W | blocked N, S
- C6: open E, W | blocked N, S
- D6: open E, W | blocked N, S
- E6: open N, E, W | blocked S
- F6: open N, W | blocked E, S

## Map 2: rings at B5 and D2

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |               |       |
    +   +---+---+   +   +---+
 2  |           | O         |
    +   +---+---+   +   +---+
 3  |           |   |       |
    +   +   +---+---+   +---+
 4  |   |       |   |       |
    +   +---+---+   +   +   +
 5  |     O         |   |   |
    +---+   +   +---+---+   +
 6  |       |       |       |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open E, W | blocked N, S
- C1: open E, W | blocked N, S
- D1: open S, W | blocked N, E
- E1: open E, S | blocked N, W
- F1: open W | blocked N, E, S
- A2: open N, E, S | blocked W
- B2: open E, W | blocked N, S
- C2: open W | blocked N, E, S
- D2: open N, E, S | blocked W
- E2: open N, E, S, W | blocked none
- F2: open W | blocked N, E, S
- A3: open N, E, S | blocked W
- B3: open E, S, W | blocked N
- C3: open W | blocked N, E, S
- D3: open N | blocked E, S, W
- E3: open N, E, S | blocked W
- F3: open W | blocked N, E, S
- A4: open N, S | blocked E, W
- B4: open N, E | blocked S, W
- C4: open W | blocked N, E, S
- D4: open S | blocked N, E, W
- E4: open N, E, S | blocked W
- F4: open S, W | blocked N, E
- A5: open N, E | blocked S, W
- B5: open E, S, W | blocked N
- C5: open E, S, W | blocked N
- D5: open N, W | blocked E, S
- E5: open N | blocked E, S, W
- F5: open N, S | blocked E, W
- A6: open E | blocked N, S, W
- B6: open N, W | blocked E, S
- C6: open N, E | blocked S, W
- D6: open W | blocked N, E, S
- E6: open E | blocked N, S, W
- F6: open N, W | blocked E, S

## Map 3: rings at D4 and F1

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |           |         O |
    +   +   +   +---+   +   +
 2  |   |   |           |   |
    +   +   +   +---+---+   +
 3  |   |   |   |       |   |
    +   +   +   +   +   +---+
 4  |   |   |   | O |       |
    +   +   +---+   +---+   +
 5  |   |           |       |
    +   +---+---+---+   +   +
 6  |           |       |   |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open E, S, W | blocked N
- C1: open S, W | blocked N, E
- D1: open E | blocked N, S, W
- E1: open E, S, W | blocked N
- F1: open S, W | blocked N, E
- A2: open N, S | blocked E, W
- B2: open N, S | blocked E, W
- C2: open N, E, S | blocked W
- D2: open E, W | blocked N, S
- E2: open N, W | blocked E, S
- F2: open N, S | blocked E, W
- A3: open N, S | blocked E, W
- B3: open N, S | blocked E, W
- C3: open N, S | blocked E, W
- D3: open E, S | blocked N, W
- E3: open S, W | blocked N, E
- F3: open N | blocked E, S, W
- A4: open N, S | blocked E, W
- B4: open N, S | blocked E, W
- C4: open N | blocked E, S, W
- D4: open N, S | blocked E, W
- E4: open N, E | blocked S, W
- F4: open S, W | blocked N, E
- A5: open N, S | blocked E, W
- B5: open N, E | blocked S, W
- C5: open E, W | blocked N, S
- D5: open N, W | blocked E, S
- E5: open E, S | blocked N, W
- F5: open N, S, W | blocked E
- A6: open N, E | blocked S, W
- B6: open E, W | blocked N, S
- C6: open W | blocked N, E, S
- D6: open E | blocked N, S, W
- E6: open N, W | blocked E, S
- F6: open N | blocked E, S, W

## Map 4: rings at A2 and E6

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |   |           |   |   |
    +   +---+---+   +   +   +
 2  | O |       |   |   |   |
    +   +---+   +   +   +   +
 3  |               |       |
    +---+---+---+   +   +---+
 4  |       |   |   |   |   |
    +   +   +   +   +   +   +
 5  |   |                   |
    +---+   +---+   +---+---+
 6  |       |         O     |
    +---+---+---+---+---+---+
```

- A1: open S | blocked N, E, W
- B1: open E | blocked N, S, W
- C1: open E, W | blocked N, S
- D1: open S, W | blocked N, E
- E1: open S | blocked N, E, W
- F1: open S | blocked N, E, W
- A2: open N, S | blocked E, W
- B2: open E | blocked N, S, W
- C2: open S, W | blocked N, E
- D2: open N, S | blocked E, W
- E2: open N, S | blocked E, W
- F2: open N, S | blocked E, W
- A3: open N, E | blocked S, W
- B3: open E, W | blocked N, S
- C3: open N, E, W | blocked S
- D3: open N, S, W | blocked E
- E3: open N, E, S | blocked W
- F3: open N, W | blocked E, S
- A4: open E, S | blocked N, W
- B4: open S, W | blocked N, E
- C4: open S | blocked N, E, W
- D4: open N, S | blocked E, W
- E4: open N, S | blocked E, W
- F4: open S | blocked N, E, W
- A5: open N | blocked E, S, W
- B5: open N, E, S | blocked W
- C5: open N, E, W | blocked S
- D5: open N, E, S, W | blocked none
- E5: open N, E, W | blocked S
- F5: open N, W | blocked E, S
- A6: open E | blocked N, S, W
- B6: open N, W | blocked E, S
- C6: open E | blocked N, S, W
- D6: open N, E, W | blocked S
- E6: open E, W | blocked N, S
- F6: open W | blocked N, E, S

## Map 5: rings at C3 and F5

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |                       |
    +---+   +---+---+---+---+
 2  |       |       |       |
    +   +---+   +   +   +   +
 3  |         O |       |   |
    +---+---+---+   +---+   +
 4  |           |   |       |
    +   +---+---+---+   +   +
 5  |   |               | O |
    +   +---+   +---+---+   +
 6  |           |           |
    +---+---+---+---+---+---+
```

- A1: open E | blocked N, S, W
- B1: open E, S, W | blocked N
- C1: open E, W | blocked N, S
- D1: open E, W | blocked N, S
- E1: open E, W | blocked N, S
- F1: open W | blocked N, E, S
- A2: open E, S | blocked N, W
- B2: open N, W | blocked E, S
- C2: open E, S | blocked N, W
- D2: open S, W | blocked N, E
- E2: open E, S | blocked N, W
- F2: open S, W | blocked N, E
- A3: open N, E | blocked S, W
- B3: open E, W | blocked N, S
- C3: open N, W | blocked E, S
- D3: open N, E, S | blocked W
- E3: open N, W | blocked E, S
- F3: open N, S | blocked E, W
- A4: open E, S | blocked N, W
- B4: open E, W | blocked N, S
- C4: open W | blocked N, E, S
- D4: open N | blocked E, S, W
- E4: open E, S | blocked N, W
- F4: open N, S, W | blocked E
- A5: open N, S | blocked E, W
- B5: open E | blocked N, S, W
- C5: open E, S, W | blocked N
- D5: open E, W | blocked N, S
- E5: open N, W | blocked E, S
- F5: open N, S | blocked E, W
- A6: open N, E | blocked S, W
- B6: open E, W | blocked N, S
- C6: open N, W | blocked E, S
- D6: open E | blocked N, S, W
- E6: open E, W | blocked N, S
- F6: open N, W | blocked E, S

## Map 6: rings at B5 and E1

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |       |   |   | O |   |
    +   +   +   +   +   +   +
 2  |   |           |       |
    +---+---+---+   +---+   +
 3  |           |           |
    +---+---+   +---+   +---+
 4  |   |   |           |   |
    +   +   +---+   +---+   +
 5  |     O |               |
    +---+   +---+---+   +   +
 6  |                   |   |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open S, W | blocked N, E
- C1: open S | blocked N, E, W
- D1: open S | blocked N, E, W
- E1: open S | blocked N, E, W
- F1: open S | blocked N, E, W
- A2: open N | blocked E, S, W
- B2: open N, E | blocked S, W
- C2: open N, E, W | blocked S
- D2: open N, S, W | blocked E
- E2: open N, E | blocked S, W
- F2: open N, S, W | blocked E
- A3: open E | blocked N, S, W
- B3: open E, W | blocked N, S
- C3: open S, W | blocked N, E
- D3: open N, E | blocked S, W
- E3: open E, S, W | blocked N
- F3: open N, W | blocked E, S
- A4: open S | blocked N, E, W
- B4: open S | blocked N, E, W
- C4: open N, E | blocked S, W
- D4: open E, S, W | blocked N
- E4: open N, W | blocked E, S
- F4: open S | blocked N, E, W
- A5: open N, E | blocked S, W
- B5: open N, S, W | blocked E
- C5: open E | blocked N, S, W
- D5: open N, E, W | blocked S
- E5: open E, S, W | blocked N
- F5: open N, S, W | blocked E
- A6: open E | blocked N, S, W
- B6: open N, E, W | blocked S
- C6: open E, W | blocked N, S
- D6: open E, W | blocked N, S
- E6: open N, W | blocked E, S
- F6: open N | blocked E, S, W

## Map 7: rings at C1 and D6

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |         O             |
    +   +---+   +---+---+   +
 2  |   |   |           |   |
    +   +   +---+---+   +   +
 3  |   |   |           |   |
    +   +   +   +---+---+---+
 4  |   |   |               |
    +   +   +---+---+---+   +
 5  |           |   |       |
    +---+---+   +   +   +   +
 6  |             O |   |   |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open E, W | blocked N, S
- C1: open E, S, W | blocked N
- D1: open E, W | blocked N, S
- E1: open E, W | blocked N, S
- F1: open S, W | blocked N, E
- A2: open N, S | blocked E, W
- B2: open S | blocked N, E, W
- C2: open N, E | blocked S, W
- D2: open E, W | blocked N, S
- E2: open S, W | blocked N, E
- F2: open N, S | blocked E, W
- A3: open N, S | blocked E, W
- B3: open N, S | blocked E, W
- C3: open E, S | blocked N, W
- D3: open E, W | blocked N, S
- E3: open N, W | blocked E, S
- F3: open N | blocked E, S, W
- A4: open N, S | blocked E, W
- B4: open N, S | blocked E, W
- C4: open N, E | blocked S, W
- D4: open E, W | blocked N, S
- E4: open E, W | blocked N, S
- F4: open S, W | blocked N, E
- A5: open N, E | blocked S, W
- B5: open N, E, W | blocked S
- C5: open S, W | blocked N, E
- D5: open S | blocked N, E, W
- E5: open E, S | blocked N, W
- F5: open N, S, W | blocked E
- A6: open E | blocked N, S, W
- B6: open E, W | blocked N, S
- C6: open N, E, W | blocked S
- D6: open N, W | blocked E, S
- E6: open N | blocked E, S, W
- F6: open N | blocked E, S, W

## Map 8: rings at D4 and A6

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |               |       |
    +---+---+   +---+---+   +
 2  |                       |
    +---+   +---+---+---+   +
 3  |       |           |   |
    +   +---+---+---+   +   +
 4  |   |         O         |
    +---+---+---+---+   +   +
 5  |   |   |   |       |   |
    +   +   +   +   +   +   +
 6  | O             |   |   |
    +---+---+---+---+---+---+
```

- A1: open E | blocked N, S, W
- B1: open E, W | blocked N, S
- C1: open E, S, W | blocked N
- D1: open W | blocked N, E, S
- E1: open E | blocked N, S, W
- F1: open S, W | blocked N, E
- A2: open E | blocked N, S, W
- B2: open E, S, W | blocked N
- C2: open N, E, W | blocked S
- D2: open E, W | blocked N, S
- E2: open E, W | blocked N, S
- F2: open N, S, W | blocked E
- A3: open E, S | blocked N, W
- B3: open N, W | blocked E, S
- C3: open E | blocked N, S, W
- D3: open E, W | blocked N, S
- E3: open S, W | blocked N, E
- F3: open N, S | blocked E, W
- A4: open N | blocked E, S, W
- B4: open E | blocked N, S, W
- C4: open E, W | blocked N, S
- D4: open E, W | blocked N, S
- E4: open N, E, S, W | blocked none
- F4: open N, S, W | blocked E
- A5: open S | blocked N, E, W
- B5: open S | blocked N, E, W
- C5: open S | blocked N, E, W
- D5: open E, S | blocked N, W
- E5: open N, S, W | blocked E
- F5: open N, S | blocked E, W
- A6: open N, E | blocked S, W
- B6: open N, E, W | blocked S
- C6: open N, E, W | blocked S
- D6: open N, W | blocked E, S
- E6: open N | blocked E, S, W
- F6: open N | blocked E, S, W

## Map 9: rings at C3 and E4

```
     A   B   C   D   E   F
    +---+---+---+---+---+---+
 1  |               |       |
    +   +---+---+   +   +   +
 2  |   |       |   |   |   |
    +   +---+   +---+   +   +
 3  |         O |       |   |
    +---+---+   +   +---+   +
 4  |       |       | O |   |
    +   +---+---+---+   +   +
 5  |               |       |
    +   +---+---+   +   +---+
 6  |           |           |
    +---+---+---+---+---+---+
```

- A1: open E, S | blocked N, W
- B1: open E, W | blocked N, S
- C1: open E, W | blocked N, S
- D1: open S, W | blocked N, E
- E1: open E, S | blocked N, W
- F1: open S, W | blocked N, E
- A2: open N, S | blocked E, W
- B2: open E | blocked N, S, W
- C2: open S, W | blocked N, E
- D2: open N | blocked E, S, W
- E2: open N, S | blocked E, W
- F2: open N, S | blocked E, W
- A3: open N, E | blocked S, W
- B3: open E, W | blocked N, S
- C3: open N, S, W | blocked E
- D3: open E, S | blocked N, W
- E3: open N, W | blocked E, S
- F3: open N, S | blocked E, W
- A4: open E, S | blocked N, W
- B4: open W | blocked N, E, S
- C4: open N, E | blocked S, W
- D4: open N, W | blocked E, S
- E4: open S | blocked N, E, W
- F4: open N, S | blocked E, W
- A5: open N, E, S | blocked W
- B5: open E, W | blocked N, S
- C5: open E, W | blocked N, S
- D5: open S, W | blocked N, E
- E5: open N, E, S | blocked W
- F5: open N, W | blocked E, S
- A6: open N, E | blocked S, W
- B6: open E, W | blocked N, S
- C6: open W | blocked N, E, S
- D6: open N, E | blocked S, W
- E6: open N, E, W | blocked S
- F6: open W | blocked N, E, S
