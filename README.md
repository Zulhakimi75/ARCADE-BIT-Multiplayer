# Hallowed Bladework — Multiplayer ArcadeBit

A two-player fighting game for two **micro:bit V2** boards in two **Cytron ARCADE:BIT** shields.
Each player holds their own console; the consoles talk to each other over the micro:bit radio.
Built with MakeCode Arcade on top of **BIT-OS**, the cartridge menu system from the
[Retro-Bit](https://github.com/Zulhakimi75/Retro-Bit) project.

![Gameplay](docs/gameplay.gif)

## Get the code

| To… | Open this file |
|---|---|
| **play** on the first console (PLAYER 1, blue) | [`volume5_player1.ts`](volume5_player1.ts) |
| **play** on the second console (PLAYER 2, red) | [`volume6_player2.ts`](volume6_player2.ts) |
| change the **game rules, fighters and moves** | [`parts/clash_a.ts`](parts/clash_a.ts) |
| change **combat and the CPU** | [`parts/clash_b.ts`](parts/clash_b.ts) |
| change the **game loop, netcode and menu input** | [`parts/clash_c.ts`](parts/clash_c.ts) |
| change **drawing, menus and start-up** | [`parts/clash_d.ts`](parts/clash_d.ts) |
| change the **radio link** | [`src/13_fistlink.ts`](src/13_fistlink.ts) |
| change **BIT-OS** (home screen, saves, pause menu) | [`src/00_os.ts`](src/00_os.ts) |

The two `volume…ts` files are complete, ready-to-paste programs. Open one, click **Copy raw file** (or **Raw**), and paste it into MakeCode Arcade (see the [Quick start](#quick-start)). The same two files are also in [`cartridges/`](cartridges/). The build script writes both copies, so they're always the same.

- **10 fighters**, each with two specials and an ultimate of their own: no two fighters share a
  special or an ultimate. Health, speed, frame data, reach and hitboxes are the same for
  everyone. Only the moves and the look change.
- **8 stages**, chosen after the fighters, or set to RANDOM.
- **VS PLAYER** over radio (2 consoles, 9 rooms) or **VS CPU** (Easy, Normal, Hard) on one console.
- **Street Fighter-style rules**:
  - guard by holding away from the attacker
  - lows, overheads and throws
  - parries, chain combos, dashes and backsteps
  - special moves that recharge, and one ultimate per match
  - guarding takes **no damage**, and ultimates can be guarded or parried
- **After a match**: REMATCH, FIGHTERS, STAGE or QUIT. **Pause** (MENU) has CHANGE FIGHTER.
- PLAYER 1 is **blue**, PLAYER 2 is **red**. Fighters get an outline so they stand out on every stage.

| | |
|---|---|
| ![Fighter select](docs/screenshots/04_fighter_select.png) | ![Stage select](docs/screenshots/05_stage_select.png) |
| ![Combo](docs/screenshots/07_combo.png) | ![Ultimate](docs/screenshots/10_ultimate_cutin.png) |
| ![Dark stage](docs/screenshots/09_dark_stage.png) | ![Post match](docs/screenshots/14_post_match.png) |

![Both consoles](docs/screenshots/08_two_consoles_fight.png)

## Quick start

You need two micro:bit V2 boards, two Cytron ARCADE:BIT shields, and a computer with a browser.

1. Open [MakeCode Arcade](https://arcade.makecode.com) and start a **New Project**.
2. Click **Extensions** (in the gear menu, or in the block list), search for **radio** and add it.
3. Switch to **JavaScript**, open `main.ts`, delete what is there, and paste in all of
   [`volume5_player1.ts`](volume5_player1.ts).
4. Click **Download**, choose the **micro:bit V2** hardware, and copy the file to the first micro:bit.
5. Do the same with [`volume6_player2.ts`](volume6_player2.ts) for the second micro:bit.
6. Turn both consoles on. On each one, choose **HALLOWED BLADEWORK → NEW GAME → VS PLAYER**,
   using the same **ROOM** number on both. Then PLAYER 1 presses **A: FIGHT!**

The step-by-step guide is in [docs/TUTORIAL.md](docs/TUTORIAL.md). For a single console, flash
either cartridge and choose **VS CPU**.

## Controls

| Button | Action |
|---|---|
| LEFT / RIGHT | walk; hold **away** from the opponent to guard |
| DOWN | crouch (DOWN + away: low guard) |
| UP | jump |
| A | light attack (crouching: low punch, in the air: air punch) |
| B | heavy attack (crouching: sweep, in the air: air kick) |
| FWD + A / BACK + A | special 1 / special 2 (each recharges for 3 s) |
| FWD + B | throw when close, otherwise heavy kick |
| FWD + B with a full meter | **ultimate**, once a match |
| tap away just before a hit lands | **parry** |
| tap away as the ultimate's cut-in flashes white | **parry the ultimate** |
| FWD, FWD / BACK, BACK | dash / backstep |
| A, A, A… on hit | chain combo: jab, jab, kick, special 1 |
| MENU | pause: resume, move list, change fighter, sound, exit |

## Fighters

![Roster](docs/screenshots/roster.png)

| Fighter | Special 1 (FWD+A) | Special 2 (BACK+A) | Ultimate |
|---|---|---|---|
| REN | Lance Rush: dashing strike | Rising Arc: invincible anti-air | Crimson Rush: dash and flurry |
| GORO | Sky Splitter: leaping overhead | Ground Wave: wave along the floor | Earthbreaker: floor shockwave |
| KAEDE | Wind Slash: fast projectile | Mist Step: teleport behind | Petal Dance: clone strikes |
| ONI | Onibi: slow orb that weaves | Iron Wall: counter stance | Demon Flame: long beam |
| YUKI | Frost Charge: armoured charge | Ice Spire: spike at a set distance | Blizzard: marching shards |
| BRAN | Whirlwind: 3-hit spin | Shield Seize: command grab | Kings Fall: leap and slam |
| MORG | Flame Breath: short fire cone | Fire Wall: burns, stops missiles | Inferno: fire waves both ways |
| VEX | Void Lob: arcing orb | Void Pull: drags the foe in | Black Hole: pulls and grinds |
| NOX | Shadow Dive: hop and dive | Dark Siphon: strike that heals | Soul Reap: draining scythe |
| JIN | Iai Slash: cut through the foe | Kunai: fast low throw | Thousand Cuts: dash and flurry |

![The four newest ultimates: Inferno, Black Hole, Soul Reap, Thousand Cuts](docs/screenshots/ultimates_new.png)

The full rules, frame data and move behaviour are in [docs/MECHANICS.md](docs/MECHANICS.md).

## Stages

![Stages](docs/screenshots/stages_gallery.png)

Guardian, Dungeon, Portal, Blood Shrine, Colosseum, Old Arena, Moon Gate and Red Throne.
RANDOM picks one of the 8 when the match starts. Each stage is stored at 120×60 and drawn at 2× with an
edge-smoothing upscale (Scale2x), so the art stays crisp but without hard stair-steps.

## Repository layout

```
volume5_player1.ts, volume6_player2.ts
              ready-to-paste MakeCode files (the same as the ones in cartridges/)
cartridges/   ready-to-paste MakeCode files: volume5_player1.ts, volume6_player2.ts
src/          00_os.ts (BIT-OS), 13_fistlink.ts (radio link), 14_clash.ts (the game, generated)
parts/        the game's source: clash_a.ts (rules, roster, data), clash_b.ts (combat, CPU),
              clash_c.ts (game loop, netcode, menus input), clash_d.ts (drawing, menus, startup)
art/          fighters.py, stages.py: the art pipeline; fighters.ts, stages.ts: its output;
              fighters_src/: source sprite sheets; fighters/, stages/: previews
tools/        build_clash.py (assembles src/14_clash.ts), build_cartridges.py (the two cartridges,
              written to cartridges/ and to the top of the repo)
docs/         TUTORIAL.md, MECHANICS.md, NETCODE.md, BUILDING.md, screenshots, gameplay.gif
```

Building from source is covered in [docs/BUILDING.md](docs/BUILDING.md), and the radio protocol in
[docs/NETCODE.md](docs/NETCODE.md).

## Credits

- Fighters:
  - Martial Hero 1–3, Fantasy Warrior, Evil Wizard and Evil Wizard 2 by **LuizMelo** (CC0)
  - NightBorne by **CreativeKind**
  - Ronin by **epuzohr** (CC0)
  - portraits by the project author
- Stages: eight scenes from two pixel-art sheets supplied by the project author (see
  [CREDITS.md](CREDITS.md)).
- Code: Zul (Cytron), with Claude.

What changed in each release is in [docs/CHANGELOG.md](docs/CHANGELOG.md).
Details and licences are in [CREDITS.md](CREDITS.md). The code is MIT ([LICENSE](LICENSE)).
The art keeps its own licences.
