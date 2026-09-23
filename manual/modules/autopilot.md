# AUTOPILOT MODES

*The autopilot is sulking. It will only talk to you in code.*

**What it looks like:** a dark mode control panel with four big square **backlit buttons** in a row. Each button has its label printed on it and its own backlight colour, which never changes:

| Label | Backlight colour |
|---|---|
| HDG | yellow |
| ALT | blue |
| NAV | green |
| APP | magenta |

The left-to-right **order** of the four buttons differs between aircraft. It does not matter: always go by the printed label.

Above the buttons is a small **mode display** (flight mode annunciator) showing mode names such as HDG SEL or ALT HOLD, plus a row of small **stage boxes**, one per stage (3, 4 or 5 in total); completed stages are filled green. The mode names on the display are for information only: they are **not** part of the rules. Below the buttons is a long red **AP DISCONNECT** bar that flashes when a mistake is made.

## How it works

1. The buttons flash a **sequence**, one button at a time, each with a beep. The sequence repeats until the pilot starts pressing.
2. For every flash, the pilot presses the **mapped** button from the table below, in the same order. Stage 1 has one flash, stage 2 has two flashes (the first flash is the same as before, plus one new flash), and so on.
3. After the whole sequence of a stage has been entered correctly, the next stage starts with one more flash. When the last stage is entered correctly, the module is fixed.
4. Once the pilot starts pressing, the flashing stops. If the pilot presses nothing for **7 seconds** in the middle of a stage, the input is **reset**: the sequence plays again and the pilot starts again from the first press of that stage.
5. A wrong press is a strike. The input resets and the same stage plays again from its first flash.

## Mapping table

Pick the column using:

- whether the **tail number contains a vowel** (A, E or U), and
- the **number of strikes** the aircraft has **at the moment of pressing**.
- **Exception:** if there is a **lit YAW** annunciator, count **one extra strike** (0 strikes → use the 1-strike column, 1 strike → use the 2-strike column, 2 strikes → stay on the 2-strike column).

Strikes change the column immediately, even in the middle of a stage.

**Tail number contains a vowel:**

| Flashed button | 0 strikes | 1 strike | 2 strikes |
|---|---|---|---|
| HDG (yellow) | press ALT | press NAV | press APP |
| ALT (blue) | press HDG | press APP | press NAV |
| NAV (green) | press APP | press ALT | press HDG |
| APP (magenta) | press NAV | press HDG | press ALT |

**Tail number does not contain a vowel:**

| Flashed button | 0 strikes | 1 strike | 2 strikes |
|---|---|---|---|
| HDG (yellow) | press APP | press ALT | press HDG |
| ALT (blue) | press ALT | press NAV | press APP |
| NAV (green) | press HDG | press APP | press ALT |
| APP (magenta) | press NAV | press HDG | press NAV |

Example: no vowel, 0 strikes, no lit YAW, the sequence flashes NAV then ALT → press HDG, then ALT.
