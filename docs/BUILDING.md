# Building from source

> **Update 3 note.** `art/fighters.ts` and `art/stages.ts` now hold Update 3's art (8 fighters in
> their own colours, 5 stages stored at 128×120 row by row). They were made outside this repo,
> and `art/fighters.py` and `art/stages.py` still write the **Update 2** formats, so running them
> would undo those changes. Edit the code in `parts/` and run the two `tools/` scripts as usual;
> leave the art scripts alone unless they are updated first. Some details below describe Update 2.
> REN's and GORO's source sheets were removed from `art/fighters_src/`, so `art/fighters.py` (which
> still lists them in `CHARS`) won't run until they are taken out of it. The previews in
> `art/fighters/` and `art/stages/` show the Update 3 art.

You only need this to change the game. To play, paste `volume5_player1.ts` / `volume6_player2.ts` (at the top of the repo, or in `cartridges/`) into MakeCode
Arcade (see [TUTORIAL.md](TUTORIAL.md)).

## Pipeline

```
art/fighters_src/*.png ──▶ art/fighters.py ──▶ art/fighters.ts ─┐
art/stage_src/*.png    ──▶ art/stages.py   ──▶ art/stages.ts   ─┤
parts/clash_a.ts … clash_d.ts ─────────────────────────────────┴▶ tools/build_clash.py ──▶ src/14_clash.ts
src/00_os.ts + src/14_clash.ts + src/13_fistlink.ts ──▶ tools/build_cartridges.py ──▶ cartridges/*.ts + ./*.ts
```

Requirements: Python 3 with `numpy` and `Pillow` (`pip install numpy pillow`).

```bash
python3 art/fighters.py                      # only if you changed fighter art or the roster's sheets
python3 art/stages.py                        # only if you changed stages (needs art/stage_src/, see below)
python3 tools/build_clash.py                 # parts/ + art/*.ts -> src/14_clash.ts
python3 tools/build_cartridges.py            # -> cartridges/volume5_player1.ts, volume6_player2.ts (+ copies at the top)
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
  outfit slots (6, 9, 8). In Update 3, the game maps those slots to each fighter's own colours at run
  time (`RAMP`; `RAMP_ALT` for PLAYER 2 in a mirror match). `MAP_P2` and the blue/red teams are gone.
- Grounded frames are anchored so that their **lowest pixel stands on the floor**.
- Frames are stored as MakeCode image buffers, compressed with **LZSS** (12-bit distance,
  4-bit length, extended lengths). Each fighter's idle frame and its attack-1 key frame are packed
  alone. Every other frame of that fighter may copy from those two as a **preset dictionary**,
  which saves about 15% of flash.
- `FAN` holds, for each fighter × animation: first frame, count, the furthest-reaching frame
  (shown while a move is active) and its reach.
- Previews are written to `art/fighters/`.

**Stages** (`art/stages.py`)

- Each scene is a 120×60 crop of a 128×128 tile from one of two sheets (`art/stage_src/grid_a.png`
  and `grid_b.png`), cropped 1:1 so the pixel art isn't resampled. The `STAGES` table in
  `art/stages.py` lists the tile, crop and name of each of the 8 scenes.
- A scene gets **3 colours of its own** (palette slots 0, 4 and 7) and may also use every shared
  colour (fighters and HUD use those). The 3 free colours are found with a k-means fit where only
  those three centres move, so the shared colours stay exact.
- Lone speckle pixels left by the palette mapping are cleaned up (they cost compressed bytes and
  vanish at 2× anyway).
- In game the picture is drawn at 2× with a **Scale2x** edge-smoothing pass, giving a 240×120 stage
  with softer edges than plain pixel doubling. A palette-snapped bilinear upscale was tried and
  rejected because it left dotted artifacts.
- Stages whose average brightness is low are flagged dark (`ST_DARK`). On those, fighters get a
  team-coloured outline instead of a black one.

## Flash budget

The micro:bit V2 build is tight. With the fighters (~58 KB), the stages (~13 KB), BIT-OS and the game
code, about **7 KB** is left before the radio extension (measured with `hwsize`, after the
compiler's 8 KB reserve). If MakeCode reports the program is too
big after a change, look at frame counts in `CHARS` first (run animations and attack frames are
the largest).

## Fighter sprite sources

The sheets in `art/fighters_src/` are LuizMelo's (CC0), Ronin by epuzohr (CC0), and the author's
portraits. **NightBorne is not included**, because its licence allows use in games but not
redistribution of the raw sheet. To rebuild the fighter art, download it from
CreativeKind's itch.io page (<https://creativekind.itch.io>) and save the sheet as
`art/fighters_src/NB_NightBorne.png`.

## Stage sources

The two scene sheets behind the stages (`art/stage_src/grid_a.png` and `grid_b.png`, each a 4×3 grid of
128×128 pixel-art scenes) were supplied by the project author and are **not included** in this
repository, because their licence isn't recorded here. `art/stages.ts` is committed, so the game
builds without them. To change the stages, put your own sheets at those paths and edit the `STAGES`
table in `art/stages.py`.

