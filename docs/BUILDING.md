# Building from source

You only need this to change the game. To play, paste the files in `cartridges/` into MakeCode
Arcade (see [TUTORIAL.md](TUTORIAL.md)).

## Pipeline

```
art/fighters_src/*.png ──▶ art/fighters.py ──▶ art/fighters.ts ─┐
background pack        ──▶ art/stages.py   ──▶ art/stages.ts   ─┤
parts/clash_a.ts … clash_d.ts ─────────────────────────────────┴▶ tools/build_clash.py ──▶ src/14_clash.ts
src/00_os.ts + src/14_clash.ts + src/13_fistlink.ts ──▶ tools/build_cartridges.py ──▶ cartridges/*.ts
```

Requirements: Python 3 with `numpy` and `Pillow` (`pip install numpy pillow`).

```bash
python3 art/fighters.py                      # only if you changed fighter art or the roster's sheets
python3 art/stages.py /path/to/fantasy-backgrounds-free   # only if you changed stages
python3 tools/build_clash.py                 # parts/ + art/*.ts -> src/14_clash.ts
python3 tools/build_cartridges.py            # -> cartridges/volume5_player1.ts, volume6_player2.ts
```

The generated `art/fighters.ts`, `art/stages.ts` and `src/14_clash.ts` are committed, so you can
edit the game code in `parts/` without running the art scripts.

## Source files

| File | What's in it |
|---|---|
| `parts/clash_a.ts` | header notes, constants, the **move table** (`MV`), roster (`NAMES`, specials, projectiles, ultimates), fighter/shot classes, state variables. `//@STAGES` and `//@FIGHTERS` mark where the art is inserted. |
| `parts/clash_b.ts` | image unpacking (LZSS with per-fighter dictionaries), stage/palette building, round flow, moves, hits, guard/parry/throws, ultimates, physics, input, CPU |
| `parts/clash_c.ts` | the update loop, network packing/unpacking, packet queue, button handlers, menu navigation |
| `parts/clash_d.ts` | drawing: fighters (outline, team colour, shadow), HUD, shots, cut-in, menus, select and stage screens; `start()` and registration with BIT-OS |
| `src/13_fistlink.ts` | hooks the radio extension to the game (`netSend`, `netRoom`, `netIn`) |
| `src/00_os.ts` | BIT-OS: home screen, save slots, pause menu, move list, high scores |

## Art formats

**Fighters** (`art/fighters.py`)

- Each fighter's sheets are cut, scaled to about 42 px tall, and mapped to the shared 16-colour
  palette. The **outfit** is detected by hue per fighter (see the `CHARS` table) and stored in the
  blue team slots. At run time, PLAYER 2 recolours blue to red with `MAP_P2`.
- Grounded frames are anchored so that their **lowest pixel stands on the floor**.
- Frames are stored as MakeCode image buffers, compressed with **LZSS** (12-bit distance,
  4-bit length, extended lengths). Each fighter's idle frame and its attack-1 key frame are packed
  alone. Every other frame of that fighter may copy from those two as a **preset dictionary**,
  which saves about 15% of flash.
- `FAN` holds, for each fighter × animation: first frame, count, the furthest-reaching frame
  (shown while a move is active) and its reach.
- Previews are written to `art/fighters/`.

**Stages** (`art/stages.py`)

- Each 320×160 scene is scaled to 120×60 and lightly sharpened. It gets **5 colours of its
  own** (palette slots 0, 4, 7, 9 and 10) on top of the shared neutral colours, and is drawn at 2× in game.
- Stages whose average brightness is low are flagged dark (`ST_DARK`). On those, fighters get a
  team-coloured outline instead of a black one.

## Flash budget

The micro:bit V2 build is tight. With the fighters (~56 KB), the stages (~27 KB), BIT-OS and the game
code, about **7 KB** is left before the radio extension. If MakeCode reports the program is too
big after a change, look at frame counts in `CHARS` first (run animations and attack frames are
the largest).

## Fighter sprite sources

The sheets in `art/fighters_src/` are LuizMelo's (CC0), Ronin by epuzohr (CC0), and the author's
portraits. **NightBorne is not included**, because its licence allows use in games but not
redistribution of the raw sheet. To rebuild the fighter art, download it from
CreativeKind's itch.io page (<https://creativekind.itch.io>) and save the sheet as
`art/fighters_src/NB_NightBorne.png`. The stage background pack isn't included either; get the free
*Fantasy Backgrounds* pack from blueberry-assets and pass its folder to `art/stages.py`.
