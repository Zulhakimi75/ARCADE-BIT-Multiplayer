# Hallowed Bladework — Multiplayer ArcadeBit

A two-player fighting game for two **micro:bit V2** boards in two **Cytron ARCADE:BIT** shields.
Each player holds their own console; the consoles talk to each other over the micro:bit radio.
Built with MakeCode Arcade on top of **BIT-OS**, the cartridge menu system from the
[Retro-Bit](https://github.com/Zulhakimi75/Retro-Bit) project.

![Gameplay](docs/gameplay.gif)

- **10 fighters**, each with two specials and an ultimate. Health, speed, frame data, reach
  and hitboxes are the same for everyone. Only the moves and the look change.
- **12 stages**, chosen after the fighters, or set to RANDOM.
- **VS PLAYER** over radio (2 consoles, 9 rooms) or **VS CPU** (Easy, Normal, Hard) on one console.
- **Street Fighter-style rules**:
  - guard by holding away from the attacker
  - lows, overheads and throws
  - parries, chain combos, dashes and backsteps
  - special moves that recharge, and one ultimate per match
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
   [`cartridges/volume5_player1.ts`](cartridges/volume5_player1.ts).
4. Click **Download**, choose the **micro:bit V2** hardware, and copy the file to the first micro:bit.
5. Do the same with [`cartridges/volume6_player2.ts`](cartridges/volume6_player2.ts) for the second micro:bit.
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
| FWD, FWD / BACK, BACK | dash / backstep |
| A, A, A… on hit | chain combo: jab, jab, kick, special 1 |
| MENU | pause: resume, move list, change fighter, sound, exit |

## Fighters

![Roster](docs/screenshots/roster.png)

| Fighter | Special 1 (FWD+A) | Special 2 (BACK+A) | Ultimate |
|---|---|---|---|
| REN | Lance Rush: dashing strike | Rising Arc: invincible anti-air | Crimson Rush |
| GORO | Sky Splitter: leaping overhead | Ground Wave: wave along the floor | Earthbreaker |
| KAEDE | Wind Slash: fast projectile | Mist Step: teleport behind | Petal Dance |
| ONI | Onibi: heavy fire orb | Iron Wall: counter stance | Demon Flame |
| YUKI | Frost Charge: armoured charge | Ice Spire: spike at a set distance | Blizzard |
| BRAN | Whirlwind: 3-hit spin | Shield Seize: command grab | Kings Fall |
| MORG | Fireball: projectile | Flame Pillar: pillar at a set distance | Meteor Storm |
| VEX | Void Orb: heavy orb | Blink: teleport behind | Void Ray |
| NOX | Shadow Lunge: dashing strike | Dark Mirror: counter stance | Nightfall |
| JIN | Falling Leaf: leaping overhead | Rising Moon: invincible anti-air | Iai Storm |

The full rules, frame data and move behaviour are in [docs/MECHANICS.md](docs/MECHANICS.md).

## Stages

![Stages](docs/screenshots/stages_gallery.png)

Castle, Forest, Village, Harbor, Mountain, Tavern, Market, Graveyard, Crystal Cave, Dungeon,
Wizard Tower and Inn. RANDOM cycles through all 12 on the stage screen.

## Repository layout

```
cartridges/   ready-to-paste MakeCode files: volume5_player1.ts, volume6_player2.ts
src/          00_os.ts (BIT-OS), 13_fistlink.ts (radio link), 14_clash.ts (the game, generated)
parts/        the game's source: clash_a.ts (rules, roster, data), clash_b.ts (combat, CPU),
              clash_c.ts (game loop, netcode, menus input), clash_d.ts (drawing, menus, startup)
art/          fighters.py, stages.py: the art pipeline; fighters.ts, stages.ts: its output;
              fighters_src/: source sprite sheets; fighters/, stages/: previews
tools/        build_clash.py (assembles src/14_clash.ts), build_cartridges.py (the two cartridges)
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
- Stages: **Fantasy Backgrounds** by blueberry-assets.
- Code: Zul (Cytron), with Claude.

Details and licences are in [CREDITS.md](CREDITS.md). The code is MIT ([LICENSE](LICENSE)).
The art keeps its own licences.
