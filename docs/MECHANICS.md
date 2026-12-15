# Gameplay mechanics

Hallowed Bladework follows the rules of classic 2D fighters such as Street Fighter. This page
lists every rule and number the game uses. The source of truth is `parts/clash_a.ts` (the move
table and roster) and `parts/clash_b.ts` (combat).

## Fairness

All ten fighters share:

- **100 health**, the same damage scale, walk speed (52 px/s forward, 42 px/s back),
  dash and jump;
- the **same frame data** for every shared move, and the **same reach and hitboxes**. The weapon
  in the sprite doesn't change the range. The animation is fitted to the move's timing.

Fighters differ only in their **two specials**, their **ultimate** and their **look**.

## Match structure

| Rule | Value |
|---|---|
| Round time | 60 s (time out: more health wins, equal health is a draw) |
| Match | first to 2 round wins; at most 5 rounds |
| Double K.O. | both players win the round |
| Stage width | 240 px (the screen is 160 px and follows the fighters) |

## Guarding (blocking)

- Hold **away from the attacker** to guard. "Away" is measured from where the attacker or the
  projectile actually is, not from the way you are facing. Cross-ups and teleports therefore can't
  catch you facing the wrong way: if they appear behind you, hold the other direction.
- **Standing guard** blocks mid and overhead attacks. **Crouching guard** (DOWN + away) blocks
  mid and low attacks.
- **Lows** (low punch, sweep) beat standing guard. **Overheads** (Sky Splitter, Falling Leaf)
  beat crouching guard. **Throws** beat both.
- Blocked hits cause **0.2 s of blockstun**. You keep guarding as long as you hold away.
- Specials and projectiles do **chip damage** on block: a quarter of their damage. Chip can't
  K.O. you. Normal attacks do no chip damage.
- While an attack or projectile is on its way, holding away makes you **guard on the spot**
  instead of walking off.
- When you're pinned against a wall (the stage edge or the screen edge), the attacker is **pushed back**
  on every hit or block. Nobody can stay glued to you in the corner.

## Parry

- **Tap** away (a fresh press) just before an attack connects. The window is **0.15 s**, and a new
  parry can't start until **0.45 s** later. Holding away guards; only a fresh tap parries.
- A parry beats any attack, including specials, projectiles and **ultimates**:
  - you take no damage, gain **10 meter**, and a gold ring flashes;
  - a nearby attacker is left reeling for **0.45 s**, and an ultimate in progress is cancelled;
  - a parried projectile, beam or wave disappears.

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
which ones are ready. A fighter can have only **one projectile on screen** at a time. If you press a
special that isn't ready, you get a jab instead. Only basic attacks can be thrown out without
limit.

| Special | Fighters | What it does | Damage |
|---|---|---|---|
| Rush (Lance Rush, Shadow Lunge) | REN, NOX | dashing strike, 210 px/s | 12 |
| Rising strike (Rising Arc, Rising Moon) | REN, JIN | anti-air uppercut, invincible on start-up, knockdown | 12 |
| Overhead (Sky Splitter, Falling Leaf) | GORO, JIN | leaping blow: guard it standing | 11 |
| Ground Wave | GORO | wave that travels along the floor (115 px/s) | 10 |
| Projectile (Wind Slash) | KAEDE | fast crescent (150 px/s) | 10 |
| Projectile (Onibi) | ONI | slow fire orb (90 px/s) | 12 |
| Projectile (Fireball) | MORG | fireball (130 px/s) | 10 |
| Projectile (Void Orb) | VEX | slow orb (85 px/s) | 12 |
| Teleport (Mist Step, Blink) | KAEDE, VEX | invincible teleport behind the opponent | — |
| Counter stance (Iron Wall, Dark Mirror) | ONI, NOX | 0.5 s stance; an attack that hits it triggers a riposte | 12 |
| Armoured charge (Frost Charge) | YUKI | shoulder charge that absorbs one hit; knockdown | 12 |
| Pillar (Ice Spire, Flame Pillar) | YUKI, MORG | erupts 56 px in front, never on the opponent | 12 |
| Whirlwind | BRAN | 3-hit spin that moves forward | 4 × 3 |
| Command grab (Shield Seize) | BRAN | unblockable grab | 14 |

## Ultimates (once a match)

- The meter fills by **+8** when you land a hit, **+6** when you're hit, **+2 / +3** on a blocked
  hit (attacker / defender) and **+10** for a parry. At 100 it flashes.
- **FWD + B** with a full meter fires your ultimate, **once per match**. After that the meter
  turns grey until the next match.
- A portrait cut-in plays. Ultimates do about **30 damage**, can be **blocked** (with chip
  damage) and can be **parried**.

| Ultimate | Fighters | Behaviour |
|---|---|---|
| Rush (Crimson Rush, Iai Storm) | REN, JIN | dashes in; on contact, a 7-hit flurry and a launch |
| Grab (Kings Fall) | BRAN | leaps on the opponent, then a slam |
| Beam (Demon Flame, Void Ray) | ONI, VEX | a long beam straight ahead, 6 hits |
| Rain (Blizzard, Meteor Storm) | YUKI, MORG | shards fall in a line that marches forward; you can outrun it |
| Quake (Earthbreaker) | GORO | a shockwave across the floor; jump it |
| Clones (Petal Dance, Nightfall) | KAEDE, NOX | shadow strikes from both sides, then a finisher |

## Frame data (shared by every fighter)

Times are in milliseconds. The game runs at about 20 updates per second.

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
| HARD | reacts fast, punishes, anti-airs, and sometimes parries |

The CPU follows the same rules: the same recharges, one projectile, and one ultimate per match.
