# DATALINK READBACK

*ATC sends you text so there can be no misunderstanding. Adorable.*

**What it looks like:** a dark grey datalink unit. At the top is a **green screen**. Its small top line always reads `ATC UPLINK` and a message counter such as `MSG 2/3`; ignore that line when reading the message. Below it, inside a box, is the **message**: one word in large green capitals, or nothing at all. To the right of the screen are **three message lights** numbered 1 to 3: the light of the message being answered blinks amber, answered messages are green. Below the screen are **six response keys** in two columns and three rows. Each key has a word or two-word phrase printed on it.

Key positions are named **top left, top right, middle left, middle right, bottom left, bottom right**.

The module is answered in **3 messages**. For each message the pilot presses exactly one key. A correct key turns that message's light green, then the next message and new keys appear. A wrong key is a strike and the **same** message number is sent again with a new word and new keys. After the third correct key the module is fixed.

**Spell everything.** Many messages and key words sound alike. The pilot should spell every word letter by letter and say whether a number is a digit or a spelled-out word.

- Possible messages: NINER, NINE, NEIN, NONE, NO, KNOW, NOW, ROGER, WILCO, COPY, AFFIRM, AFFIRMATIVE, NEGATIVE, READ, RED, REED, TWO, TO, TOO, the digit 2, FOR, FOUR, FORE, the digit 4, the word BLANK, the word EMPTY, or nothing at all (an empty box).
- Possible key words (six different ones are shown): UNABLE, STANDBY, SAY AGAIN, WHAT, WAIT, WEIGHT, HOLD, HOLDING, HOLD SHORT, READY, READ BACK, RIGHT, WRITE, LEFT, LEFT TURN, CLEARED, CLEAR.

## Step 1: which key to read

Find the message in the table. It tells you which key the pilot must **read out**. If the exception in the last column is true, use the exception's position instead.

| Message | Read the key at | Exception |
|---|---|---|
| `NINER` | bottom right | none |
| `NINE` | middle left | none |
| `NEIN` | top right | none |
| `NONE` | bottom left | none |
| `NO` | middle right | none |
| `KNOW` | top left | none |
| `NOW` | bottom right | none |
| `ROGER` | middle left | If the aircraft has 3 or more engines: top right |
| `WILCO` | bottom left | none |
| `COPY` | top right | If this is message 3: bottom left |
| `AFFIRM` | middle right | none |
| `AFFIRMATIVE` | top left | none |
| `NEGATIVE` | bottom right | If 2 or more annunciators are lit: top left |
| `READ` | middle right | none |
| `RED` | bottom left | none |
| `REED` | top right | none |
| `TWO` (spelled out) | bottom right | none |
| `TO` | middle left | none |
| `TOO` | top left | none |
| `2` (the digit) | bottom left | none |
| `FOR` | top right | none |
| `FOUR` (spelled out) | middle left | If the aircraft has exactly 4 engines: bottom right |
| `FORE` | middle right | none |
| `4` (the digit) | top left | none |
| `BLANK` (the word) | bottom right | none |
| `EMPTY` (the word) | middle left | none |
| *(nothing: the message box is empty)* | middle right | If the last digit of the tail number is odd: top left |

## Step 2: which key to press

Take the word on the key you read in Step 1 and find its list below. Go through that list **from the start** and press the **first** word in the list that appears on any of the six keys. (The list may name the key you read; that key counts too.)

**Live datalink:** if the aircraft has an **ACARS** data port anywhere (on any port plate), go through the list **from the end** instead (last word first) and press the first word you meet that appears on a key.

- **UNABLE** → HOLDING, CLEARED, READ BACK, UNABLE, WHAT, SAY AGAIN, WEIGHT, LEFT TURN, HOLD, CLEAR, STANDBY, WRITE, HOLD SHORT, LEFT, READY, WAIT, RIGHT
- **STANDBY** → READY, UNABLE, WAIT, CLEARED, HOLDING, LEFT TURN, HOLD, READ BACK, SAY AGAIN, CLEAR, HOLD SHORT, WEIGHT, STANDBY, RIGHT, LEFT, WRITE, WHAT
- **SAY AGAIN** → LEFT, UNABLE, WAIT, READ BACK, READY, STANDBY, RIGHT, HOLD, WHAT, CLEAR, HOLD SHORT, LEFT TURN, WRITE, HOLDING, CLEARED, WEIGHT, SAY AGAIN
- **WHAT** → WRITE, HOLD, SAY AGAIN, LEFT, CLEARED, UNABLE, HOLD SHORT, HOLDING, RIGHT, LEFT TURN, WAIT, WHAT, READY, WEIGHT, CLEAR, STANDBY, READ BACK
- **WAIT** → HOLDING, LEFT TURN, STANDBY, CLEARED, SAY AGAIN, LEFT, UNABLE, READY, WRITE, HOLD SHORT, RIGHT, WEIGHT, READ BACK, WHAT, HOLD, CLEAR, WAIT
- **WEIGHT** → READY, READ BACK, SAY AGAIN, WRITE, STANDBY, WAIT, CLEAR, LEFT TURN, WEIGHT, HOLD, UNABLE, LEFT, RIGHT, HOLDING, WHAT, CLEARED, HOLD SHORT
- **HOLD** → SAY AGAIN, WEIGHT, RIGHT, HOLD, LEFT, WAIT, CLEAR, STANDBY, LEFT TURN, CLEARED, UNABLE, HOLD SHORT, HOLDING, WRITE, READ BACK, READY, WHAT
- **HOLDING** → READ BACK, WHAT, LEFT, HOLDING, STANDBY, LEFT TURN, SAY AGAIN, CLEARED, WEIGHT, RIGHT, HOLD SHORT, WRITE, READY, WAIT, UNABLE, CLEAR, HOLD
- **HOLD SHORT** → CLEARED, LEFT, UNABLE, WEIGHT, CLEAR, WAIT, LEFT TURN, WHAT, READ BACK, SAY AGAIN, HOLD, STANDBY, HOLD SHORT, WRITE, READY, HOLDING, RIGHT
- **READY** → CLEAR, HOLDING, READ BACK, WRITE, STANDBY, WEIGHT, UNABLE, RIGHT, WAIT, WHAT, CLEARED, LEFT, HOLD, READY, LEFT TURN, HOLD SHORT, SAY AGAIN
- **READ BACK** → WAIT, CLEARED, WEIGHT, WRITE, UNABLE, RIGHT, HOLD, READY, LEFT, WHAT, HOLDING, HOLD SHORT, READ BACK, LEFT TURN, CLEAR, SAY AGAIN, STANDBY
- **RIGHT** → STANDBY, HOLDING, UNABLE, READY, HOLD, READ BACK, WEIGHT, WAIT, SAY AGAIN, RIGHT, WRITE, LEFT TURN, CLEARED, LEFT, HOLD SHORT, CLEAR, WHAT
- **WRITE** → CLEARED, READY, RIGHT, LEFT TURN, HOLD SHORT, READ BACK, WHAT, SAY AGAIN, WEIGHT, WRITE, HOLDING, WAIT, CLEAR, HOLD, STANDBY, UNABLE, LEFT
- **LEFT** → WEIGHT, STANDBY, CLEAR, LEFT TURN, HOLDING, CLEARED, SAY AGAIN, WRITE, HOLD SHORT, READY, RIGHT, WAIT, UNABLE, WHAT, LEFT, HOLD, READ BACK
- **LEFT TURN** → LEFT, STANDBY, READY, SAY AGAIN, WAIT, UNABLE, LEFT TURN, CLEAR, WEIGHT, HOLDING, WHAT, READ BACK, HOLD SHORT, HOLD, RIGHT, CLEARED, WRITE
- **CLEARED** → UNABLE, CLEAR, HOLD SHORT, WHAT, WRITE, READY, WEIGHT, HOLDING, RIGHT, STANDBY, SAY AGAIN, LEFT TURN, HOLD, CLEARED, READ BACK, LEFT, WAIT
- **CLEAR** → WAIT, WEIGHT, HOLD, READ BACK, LEFT TURN, HOLDING, CLEARED, HOLD SHORT, LEFT, UNABLE, STANDBY, SAY AGAIN, READY, CLEAR, WRITE, WHAT, RIGHT
