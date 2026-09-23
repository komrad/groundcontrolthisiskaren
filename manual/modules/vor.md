# VOR IDENT

*The navigation radio only tells you where you are if you ask it nicely. In Morse. Like it's 1952.*

**What it looks like:** a navigation radio with:

- A **frequency display** at the top showing a frequency between 108.00 and 117.95 (MHz), for example `114.25`.
- A round **IDENT lamp** at the top right. Its lens is **white**, **amber**, **green** or **blue** (the colour is visible even while it is dark). It blinks a three-letter station identifier in Morse code, over and over, with a long pause between repetitions.
- A round **needle gauge** at the bottom left with a small **flag window** that shows **TO**, **FROM** or **OFF** (OFF is a red and white striped flag).
- A **dual knob** at the bottom right: a big **outer ring** and a small **inner knob** in its centre. The outer ring changes the whole MHz (108 → 109 → … → 117 → back to 108). The inner knob changes the decimals in steps of 0.05 (.00 → .05 → … → .95 → back to .00, without changing the whole MHz). Click the right half of a knob to turn it up, the left half to turn it down, or drag it sideways.
- A **SET** button between the gauge and the knob.
- A small **speaker grille** with an **AUDIO** button. Pressing AUDIO makes the radio also beep the Morse identifier. It changes nothing else.

To fix the module: decode the identifier, work out the correct frequency, dial it in and press **SET**. Pressing SET with any other frequency is a strike.

## Section 1: decode the identifier

Ask the pilot to read out the blinks as **dots** (short) and **dashes** (long), and to say where the **pauses between letters** are. A dash is about three times as long as a dot. The pause between letters is clearly longer than the pause between blinks inside a letter, and the pause before the identifier repeats is much longer still.

| Letter | Morse | Letter | Morse | Letter | Morse |
|---|---|---|---|---|---|
| A | · – | J | · – – – | S | · · · |
| B | – · · · | K | – · – | T | – |
| C | – · – · | L | · – · · | U | · · – |
| D | – · · | M | – – | V | · · · – |
| E | · | N | – · | W | · – – |
| F | · · – · | O | – – – | X | – · · – |
| G | – – · | P | · – – · | Y | – · – – |
| H | · · · · | Q | – – · – | Z | – – · · |
| I | · · | R | · – · | | |

Look the identifier up in the station table. Every station has three frequencies: **PRIMARY**, **ALTERNATE** and **STANDBY**.

| Ident | Station | PRIMARY | ALTERNATE | STANDBY |
|---|---|---|---|---|
| KRN | Karenville | 114.25 | 109.60 | 116.85 |
| KRM | Karma Point | 112.70 | 115.35 | 110.15 |
| RKN | Reckoning Bay | 110.45 | 113.90 | 108.75 |
| NRK | Narc Island | 116.10 | 111.25 | 114.60 |
| MRN | Mourning Glory | 109.35 | 117.20 | 112.40 |
| MGR | Manager's Office | 117.00 | 115.15 | 111.85 |
| DUG | Dugout Flats | 113.05 | 108.90 | 115.70 |
| GUD | Good Enough | 117.45 | 110.80 | 113.15 |
| WGD | Wedgie Downs | 111.65 | 116.40 | 109.10 |
| GWD | Gawd Almighty | 108.55 | 112.15 | 117.60 |
| BVL | Big Vanilla Latte | 115.90 | 109.85 | 111.50 |
| VBL | Verbal Lake | 110.95 | 114.05 | 116.30 |
| FLT | Flat White | 112.25 | 117.75 | 108.35 |
| LFT | Left On Read | 116.65 | 111.00 | 114.95 |
| TEA | Tea Time | 109.20 | 113.45 | 110.60 |
| ETA | Eventually | 114.80 | 108.20 | 112.95 |

If the letters the pilot gives you are not in the table, a letter pause was missed or a dot and dash were swapped. Ask again.

## Section 2: choose the frequency column

Use the first rule that applies.

1. If the flag window shows **OFF** and the tail number contains a **vowel**, use **STANDBY**.
2. If the IDENT lamp is **blue**, use **ALTERNATE**.
3. If the flag window shows **FROM** and the aircraft has **3 or more engines**, use **STANDBY**.
4. If any letter of the station identifier also appears in the **tail number**, use **ALTERNATE**.
5. If the IDENT lamp is **green** and the flag window shows **TO**, use **STANDBY**.
6. If the IDENT lamp is **amber** and the aircraft has an **empty port plate**, use **ALTERNATE**.
7. Otherwise, use **PRIMARY**.

## Section 3: corrections

Start with the frequency from Section 2, then apply **every** correction that is true:

- If there is a **lit ELT** annunciator, **add 0.10**.
- If the **last digit of the tail number is odd**, **subtract 0.05**.

(If both are true, the net result is +0.05.) The result always stays between 108.00 and 117.95. Dial it in and press **SET**.
