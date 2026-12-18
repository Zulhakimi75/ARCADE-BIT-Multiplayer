# Tutorial: from two micro:bits to your first match

This guide covers flashing both consoles, connecting them, and playing a first match.

## What you need

- 2 × **micro:bit V2**. The V1 doesn't have enough memory.
- 2 × **Cytron ARCADE:BIT** shields, with batteries or USB power.
- A computer with a browser and a USB cable.
- The two cartridge files from this repo:
  - [`volume5_player1.ts`](../volume5_player1.ts) for PLAYER 1. This console runs the fight.
  - [`volume6_player2.ts`](../volume6_player2.ts) for PLAYER 2.

Both files hold the whole game, and either one can play VS CPU alone. For a two-player match,
flash one of each.

## 1. Flash PLAYER 1

1. Go to <https://arcade.makecode.com> and click **New Project**. Any name works, for example `Bladework P1`.
2. Add the **radio** extension. Open the gear menu (or the **Extensions** item at the bottom of
   the block list), search for `radio`, and click it. This step matters: without the
   radio extension the cartridge won't compile.
3. Click **JavaScript** at the top, then open **Explorer → main.ts**.
4. Select everything in `main.ts`, delete it, then paste the full contents of `volume5_player1.ts`.
   It's a large file (about 300 KB of text), so give the editor a moment.
5. Click **Download**. When asked for hardware, pick the **micro:bit V2** (N3) board.
6. Plug in the first micro:bit and copy the downloaded `.hex` file onto the `MICROBIT` drive.
   Its LED flashes while copying, then the console restarts into BIT-OS.

## 2. Flash PLAYER 2

Repeat the steps in a **new project** with `volume6_player2.ts`, and copy the result onto the
second micro:bit. Use a separate project for each console, because pasting both files into one project
creates conflicts.

## 3. Connect the consoles

![Mode menu](screenshots/02_mode_menu.png)

On **both** consoles:

1. On the BIT-OS home screen, select **HALLOWED BLADEWORK**, then **NEW GAME**.
2. On the mode menu, highlight **VS PLAYER**. Use LEFT/RIGHT to pick a **ROOM** from 1 to 9.
   Both consoles must use the same room. If other people are playing nearby, pick a different room from theirs.
3. Press **A**.

![Lobby on both consoles](screenshots/03_link_lobby_both_consoles.png)

PLAYER 1 shows **A: FIGHT!** once PLAYER 2 is found. PLAYER 2 shows **CONNECTED**.
**PLAYER 1 presses A**, and both consoles go to fighter select.

> Keep the consoles within a few metres of each other. Walls and bodies weaken the micro:bit radio.

## 4. Choose fighters and a stage

![Fighter select](screenshots/04_fighter_select.png)

- Move through the grid with the arrow keys. The bottom panel lists the highlighted fighter's
  two specials and ultimate. The **?** tile picks a fighter at random.
- Press **A** to lock in. **B** unlocks your pick, or backs out of the screen.
- Each console shows its own pick (gold) and the other player's pick (white).

![Stage select](screenshots/05_stage_select.png)

When both players are locked in, PLAYER 1 chooses the stage with LEFT/RIGHT and presses **A**.
**RANDOM** picks one of the 5 stages when the match starts. PLAYER 2 sees the choice live.

## 5. Fight

![Round start](screenshots/06_round_start.png)

- Rounds last 60 seconds. The first player to win **2 rounds** wins the match, and a match lasts at most 5 rounds.
- The **top bars** show health. Your name is under your bar.
- The **bottom bar** is your ultimate meter. It fills as you hit and get hit, flashes when full, and
  turns grey once used. Each player has **one ultimate per round**, and the meter can fill again
  every round.
- Guarding costs you **no health**, even against specials and ultimates.
- The **two small squares** next to the meter are your specials. They're lit when ready and dark while
  recharging, which takes 3 seconds after use.

### Your first five minutes

1. **Walk and guard.** Hold away from your opponent and their attacks are blocked.
   Crouch while holding away to block low attacks too.
2. **Poke.** Tap **A** for a fast jab, or **B** for a stronger kick. Use **DOWN + B** (sweep) to knock
   a standing opponent down.
3. **Combo.** When a jab hits, keep tapping **A**: jab, jab, kick, then your Special 1, if it's ready.
4. **Specials.** Use **FWD + A** and **BACK + A**. Try both on every fighter. Each one recharges, so
   choose your moment.
5. **Throw.** Get close and press **FWD + B** to beat an opponent who is blocking.
6. **Ultimate.** When the meter flashes, press **FWD + B**. Your portrait cuts in and the move plays out.
   It can be blocked (a guarded ultimate does no damage), and it can be **parried**, so don't waste it.
7. **Parry.** Tap away just as an attack is about to hit. A gold ring appears, you take no
   damage, and a nearby attacker is left reeling. To parry an **ultimate**, tap away while the
   cut-in's borders flash white, just before it starts: the attacker is stunned and you gain meter.
   This only works if you weren't attacking when the ultimate started; if you were, the borders don't
   flash and the ultimate hits you. Every ultimate takes a quarter of your health.
8. **Dash.** Tap FWD twice to dash in, or BACK twice to backstep out.

![Ultimate](screenshots/10_ultimate_cutin.png)

## 6. After the match

![Post-match](screenshots/15_post_match_both_consoles.png)

PLAYER 1 chooses one of:

| Option | What it does |
|---|---|
| REMATCH | same fighters, same stage, fight again |
| FIGHTERS | back to fighter select (both players pick again) |
| STAGE | same fighters, choose a new stage |
| QUIT | back to the lobby |

On PLAYER 2's console, **B** leaves the match.

## Pause menu

Press **MENU** at any time:

![Pause menu](screenshots/12_pause_menu.png)

- **RESUME**: back to the fight.
- **MOVE LIST**: the controls.
- **CHANGE FIGHTER**: back to fighter select, keeping the connection. Either player can
  choose this.
- **SOUND**: on or off.
- **EXIT TO BIT-OS**: leave the game.

While one console is paused, the other pauses too and shows **SIGNAL LOST**. Resume within 20 seconds to carry on the fight.

## Playing alone

Choose **VS CPU** on the mode menu. Use LEFT/RIGHT on that row to set **EASY / NORMAL / HARD**,
then press **A**. Pick your fighter, then your rival (the **?** tile is random), then the stage.
Hard CPUs block, punish and sometimes parry. Your win streak against the CPU is your high score.

## Troubleshooting

| Problem | Fix |
|---|---|
| MakeCode error about `radio` | Add the **radio** extension (step 1.2) before pasting. |
| "Program too big" | Make sure you picked the **micro:bit V2** hardware, not V1. |
| PLAYER 1 waits forever | Check that both consoles use the **same room**, that PLAYER 2 is on the VS PLAYER screen, and that the consoles are close together. |
| Both consoles say PLAYER 1 | You flashed volume 5 twice. Flash `volume6_player2.ts` on one of them. |
| "SIGNAL LOST" during a fight | One console paused, lost power or moved out of range. The fight waits 20 seconds, then returns to the lobby. |
