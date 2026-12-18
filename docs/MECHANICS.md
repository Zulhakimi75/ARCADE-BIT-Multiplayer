# Gameplay mechanics

Hallowed Bladework follows the rules of classic 2D fighters such as Street Fighter. This page
lists every rule and number the game uses. The source of truth is `parts/clash_a.ts` (the move
table and roster) and `parts/clash_b.ts` (combat).

## Fairness

All eight fighters share:

- **100 health**, the same damage scale, walk speed (52 px/s forward, 42 px/s back),
  dash and jump;
- the **same frame data** for every shared move, and the **same reach and hitboxes**. The weapon
  in the sprite doesn't change the range. The animation is fitted to the move's timing.

Fighters differ only in their **two specials**, their **ultimate** and their **look**. No two
fighters share a special or an ultimate: all 16 specials and all 8 ultimates are different moves.
Every attack, ultimates included, can be **guarded, jumped or outrun**, and none is unavoidable.

## Match structure

| Rule | Value |
|---|---|
| Round time | 60 s (time out: more health wins, equal health is a draw) |
| Match | first to 2 round wins; at most 5 rounds |
| Double K.O. | both players win the round |
| Stage width | 240 px (the screen is 160 px and follows the fighters) |
| Stages | 5, or RANDOM |

## Guarding (blocking)

- Hold **away from the attacker** to guard. "Away" is measured from where the attacker or the
  projectile actually is, not from the way you are facing. Cross-ups and teleports therefore can't
  catch you facing the wrong way: if they appear behind you, hold the other direction.
- **Standing guard** blocks mid and overhead attacks. **Crouching guard** (DOWN + away) blocks
  mid and low attacks.
- **Lows** (low punch, sweep) beat standing guard. **Overheads** (Falling Leaf)
  beat crouching guard. **Throws** beat both.
- Blocked hits cause **blockstun** (60% of the move's hitstun, at least 0.16 s). During blockstun you
  **stay guarded** even if you let go of away for a moment, so a blocked string stays blocked.
- When the attacker is right on top of you (pinned in a corner), you guard by holding away from the
  side you face, so corner guarding never fails.
- **Guarding takes no damage at all.** There is no chip damage from normals, specials,
  projectiles or ultimates. A guarded hit still fills the meters (+2 attacker, +3 defender).
- While an attack or projectile is on its way, holding away makes you **guard on the spot**
  instead of walking off.
- When you're pinned against a wall (the stage edge or the screen edge), the attacker is **pushed back**
  on every hit or block. Nobody can stay glued to you in the corner.

## Parry

- **Tap** away (a fresh press) just before an attack connects. The window is **0.15 s**, and a new
  parry can't start until **0.45 s** later. Holding away guards; only a fresh tap parries.
- A parry beats any attack, including specials, projectiles and the hits of an **ultimate**:
  - you take no damage, gain **10 meter**, and a gold ring flashes;
  - a nearby attacker is left reeling for **0.45 s**, and an ultimate in progress is cancelled;
  - a parried projectile, beam or wave disappears.
- **Parrying an ultimate before it starts:** while the cut-in plays, the screen borders turn
  **white** for the last **0.45 s** (PLAYER 2 gets 0.1 s more for the radio delay). Tap away (a
  fresh press) in that window and the ultimate is parried: the attacker is stunned for **0.6 s**,
  and you gain **10 meter** and the gold ring. The CPU tries the same, on HARD about one time in three.
- **Only if you weren't attacking.** If you were in the middle of an attack (start-up, active or
  recovery) when the ultimate started, you **can't parry it**: the borders don't flash, tapping does
  nothing, and when the cut-in ends your attack is cancelled and you're caught open (you can't
  guard) until the ultimate's first hit lands, for up to 2.2 s.

## Throws

- Press **FWD + B** within 24 px of a grounded opponent who is standing, walking or in an attack's
  startup. The throw does 12 damage and a knockdown.
- Throws can't grab an opponent in **blockstun or hitstun**, so blocking a combo is safe.
- Shield Seize (BRAN's command grab) works the same way and does 14 damage.

## Combos

- **Chain:** when a jab, low punch or kick connects (hit or block), tapping **A** cancels into the next
  link: jab → jab → kick → Special 1 (if it's ready). Pressing **B** during the chain ends it with a sweep.
- **Damage scaling:** each extra hit in a combo does 10% less, down to 50%.
- **Knockdowns:** sweeps, rising strikes, ripostes, charges and throws knock down. Anything
  that hits an airborne opponent knocks them down too. A knocked-down fighter gets up with a moment of
  invincibility.

## Movement

| Input | Result |
|---|---|
| tap FWD twice | **dash:** a fast burst (230 px/s), then a brake, about 50 px in 0.26 s; dust behind you |
| tap BACK twice | **backstep:** quick hop back, invincible while it lasts (0.3 s) |
| UP | jump (forward or back if held); A or B in the air for air attacks |
| DOWN | crouch |

## Specials (recharge)

Each special has its own **3-second recharge** after use. The two squares beside your meter show
which ones are ready. A fighter can have only **one shot on screen** at a time. If you press a
special that isn't ready, you get a jab instead. Only basic attacks can be thrown out without
limit. **Thrown shots cancel each other** (Wind Slash, Onibi, Kunai and Void Lob); Onibi wins
against the other three.

| Fighter | FWD + A | What it does | BACK + A | What it does |
|---|---|---|---|---|
| KAEDE | Wind Slash | fast crescent, 150 px/s, 10 | Mist Step | invincible teleport behind the foe |
| ONI | Onibi | slow fire orb that weaves up and down, 80 px/s, 10 | Iron Wall | 0.5 s counter stance: an attack that hits it triggers a riposte, 12 |
| YUKI | Frost Charge | shoulder charge, absorbs one hit, knockdown, 12 | Ice Spire | spike 56 px ahead, never on the foe, 12 |
| BRAN | Whirlwind | 3-hit spin that moves forward, 4 × 3 | Shield Seize | command grab, 14 (a grab beats guard) |
| MORG | Flame Breath | short-range cone of fire, 3 hits × 5 | Fire Wall | wall of flame that stands for 1.4 s, burns the foe (9, knockdown) and **destroys missiles** |
| VEX | Void Lob | arcing orb that bursts where it lands (radius 16), 12 | Void Pull | long reach: **drags the foe in** to 18 px, 7 |
| NOX | Shadow Dive | hop, then a steep dive at 210 px/s, 14; hard landing (0.2 s) leaves NOX open | Dark Siphon | quick strike, 13; **heals NOX** by half the damage |
| JIN | Iai Slash | draw cut that **passes through** the foe, 10; long recovery | Kunai | fast low throw, 200 px/s, 7: block it crouching or jump it |

All of them can be guarded, jumped or outrun; none is invincible except Mist Step and the Iai Slash's cut. The CPU uses every special by distance, not only some.

## Ultimates (once a round)

- The meter fills by **+8** when you land a hit, **+6** when you're hit, **+2 / +3** on a blocked
  hit (attacker / defender) and **+10** for a parry. At 100 it flashes.
- The meter fills at **80%** of the rates above (Update 3 made it a little slower).
- **FWD + B** with a full meter fires your ultimate, **once per round**. After that the meter
  turns grey until the next round, when it can fill again. Unspent meter carries over.
- A portrait cut-in plays. Every ultimate does exactly **25 damage** (a quarter of the health
  bar) when it fully lands; combo scaling and armour don't reduce it. They can be **guarded** (no damage),
  **parried** (see above) and, for the shots and waves, **jumped or outrun**.
- The ones that used to be unavoidable catches are **blockable too**. If you are guarding when
  Kings Fall arrives, the ultimate fails and the attacker is left open for 0.5 s.
  Each of Petal Dance's slashes can be guarded. (Thousand Cuts works the same way.)

| Ultimate | Fighter | Behaviour |
|---|---|---|
| Petal Dance | KAEDE | shadow strikes from both sides, then a finisher: 4 × 3 + 13; each slash can be guarded |
| Demon Flame | ONI | a long beam straight ahead: 5 hits × 5 |
| Blizzard | YUKI | five shards fall in a line that marches forward, 5 each; caught inside the line, every shard lands; stay ahead of its front to escape |
| Kings Fall | BRAN | leaps on the foe, then a slam: 25; blockable |
| Inferno | MORG | two walls of fire roll out along the floor in both directions at 130 px/s, 25 each (only one can reach you); jump them |
| Black Hole | VEX | a black hole opens ahead, pulls the foe in and grinds it: 5 hits × 5 |
| Soul Reap | NOX | a slow scythe (95 px/s) that cuts three times, 8 + 8 + 9, and **heals NOX** by half; jump it |
| Thousand Cuts | JIN | dashes through the foe; if it is not guarded the cuts land: 6 × 2, then a 13-damage finisher |

![Black Hole](screenshots/11_ultimate_black_hole.png)

## Frame data (shared by every fighter)

Times are in milliseconds. They don't depend on the frame rate: the fight runs in steps of at
most 34 ms, so a slow frame doesn't slow the fight down.

| Move | Input | Start-up | Active | Recovery | Damage | Notes |
|---|---|---|---|---|---|---|
| Jab | A | 50 | 80 | 110 | 6 | chains |
| Kick | B | 100 | 100 | 200 | 10 | chains |
| Low punch | DOWN + A | 50 | 80 | 110 | 5 | low, chains |
| Sweep | DOWN + B | 120 | 120 | 280 | 9 | low, knockdown |
| Air punch | A in air | 60 | until landing | — | 7 | |
| Air kick | B in air | 50 | until landing | — | 9 | |
| Heavy kick | FWD + B | 160 | 110 | 260 | 11 | |
| Throw | FWD + B close | 40 | 40 | 300 | 12 | beats guard |

The special timings are in the `MV` table in `parts/clash_a.ts`: start-up, active and
recovery in ms, damage, hitbox and flags for each move.

## CPU

| Level | Behaviour |
|---|---|
| EASY | slow reactions, rarely blocks |
| NORMAL | blocks often, uses specials and the ultimate |
| HARD | reacts fast, punishes, anti-airs, parries blows, and sometimes parries an ultimate's cut-in |

The CPU follows the same rules: the same recharges, one shot at a time, and one ultimate per
match. It picks specials by range (`SRMIN` / `SRMAX` in `parts/clash_a.ts`).

## Balance testing

Balance was tuned with CPU-vs-CPU matches in the simulator, every fighter against every other
(about 360 matches per pass, round time 21 s on average). The last full pass put nine of the ten
fighters between 47% and 61% match wins, with the weakest (NOX) at 29%. NOX's Dark Siphon and
Shadow Dive were buffed after that pass, and that final change has not been re-measured.
CPU results are only a guide: a human player can use guards, parries and spacing the CPU doesn't.
