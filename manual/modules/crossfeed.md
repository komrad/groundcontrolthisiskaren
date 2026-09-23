# FUEL CROSSFEED

*Fuel goes where you tell it. Tell it correctly.*

**What it looks like:** a light-grey fuel schematic behind glass. On the left are three **tanks** numbered **1** (top), **2** (middle) and **3** (bottom). On the right are three round **feeds** lettered **A** (top), **B** (middle) and **C** (bottom). Between them, each page shows **one to three pipes**. Every pipe starts at a tank and ends at a feed; a tank never has more than one pipe, but several pipes can end at the same feed. Pipes are **red**, **blue** or **black**, with fuel visibly flowing through them.

Each pipe has a **valve** (a round valve with a yellow T-handle) just to the right of its tank. A valve is **open** when its handle lies along the pipe (horizontal) and **closed** when the handle is turned across the pipe (vertical). Clicking a valve closes it; a closed valve **cannot be reopened**, and the fuel in that pipe stops flowing.

Below the schematic are a **PAGE** display showing `1/4`, `2/4`, `3/4` or `4/4`, and a **NEXT PAGE** button. There are always **4 pages**.

## How it works

1. On each page, close the valves of the pipes that must be closed (tables below) and leave the others open.
2. Then press **NEXT PAGE**. Pressing it on page 4 finishes the module.
3. **Closing** a valve that must stay open is a strike immediately (it stays closed).
4. Pressing **NEXT PAGE** while a valve that must be closed is still open is a strike, and the pilot stays on the same page to close it.

## Counting pipes

The tables are indexed by **how many pipes of that colour have appeared so far**, counted over **all pages from page 1 up to and including the pipe itself**:

- Count within a page from **tank 1 to tank 3** (top to bottom).
- Every pipe counts once, whether it was closed or left open.
- Example: page 1 has a red pipe (1st red); page 2 has a red pipe from tank 1 (2nd red) and a red pipe from tank 3 (3rd red).

Keep a running tally for each colour. Nobody will repeat earlier pages for you.

## Special rule: APU feed

If there is a **lit APU** annunciator, **every pipe that ends at feed C must be closed**, whatever the tables say. Such pipes still count towards their colour's tally. (An unlit APU annunciator, or none, means this rule does not apply.)

## Occurrence tables

Close the pipe if it ends at one of the listed feeds; otherwise leave it open.

| Red pipe occurrence | Close if it ends at |
|---|---|
| 1st red | C |
| 2nd red | B |
| 3rd red | A or C |
| 4th red | A |
| 5th red | B or C |
| 6th red | A, B or C |
| 7th red | B |
| 8th red | A or B |

| Blue pipe occurrence | Close if it ends at |
|---|---|
| 1st blue | A or B |
| 2nd blue | C |
| 3rd blue | B |
| 4th blue | A or C |
| 5th blue | A |
| 6th blue | C |
| 7th blue | B or C |
| 8th blue | A, B or C |

| Black pipe occurrence | Close if it ends at |
|---|---|
| 1st black | A, B or C |
| 2nd black | B |
| 3rd black | A |
| 4th black | B or C |
| 5th black | C |
| 6th black | A or B |
| 7th black | A |
| 8th black | A or C |

No colour ever appears more than 8 times on one module.
