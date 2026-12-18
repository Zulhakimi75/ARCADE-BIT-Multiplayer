# Changelog

## Update 3 (December 2026)

**Fixes**
- **Crashes mid-match**: the game no longer allocates memory while a match runs. Frames are unpacked
  into one buffer that a single image wraps, so the console's own image routines draw them; the
  most-shown frames are kept in a small cache filled once per match. In a simulated 5-minute fight,
  nothing is allocated (Update 2 made about 980 buffers a minute, which fragmented memory).
- **SIGNAL LOST**: the host sends 2 packets every 33 ms instead of up to 4 every frame; any packet
  counts as proof the link is alive; pausing on one console sends a keepalive and shows
  "PLAYER n PAUSED" on the other; the rematch gap no longer drops the link.
- **Slow motion**: each frame used to count for at most 0.05 s, so below 20 frames a second the
  whole fight slowed down. The fight now runs in small steps and keeps full speed.
- **Blocking**: the side a blow comes from is the attacker's side (or the side you face when the
  attacker is right on top of you, in a corner); in blockstun you stay guarded; a blocked hit does
  no damage; when you're pinned, the pushback goes to the attacker.
- NOX no longer turns into a small blue dot when knocked down (his art's last death frame); he uses
  his hurt pose instead.
- KAEDE, ONI and MORG no longer turn into other figures when hit or guarding (their packs' tinted
  "take hit" frames were replaced by their own poses).
- Walking back plays the walk cycle in reverse; standing still while holding back shows the guard.
- Exact trades hit both fighters; no damage lands after the round ends; grab ultimates can't be
  parried out of; block pushback goes the right way; PLAYER 2 shows the right jump, hurt and walk
  frames, and shots facing the way they were thrown.

**Rules**
- One ultimate per **round** (it was once a match); the meter fills 20% slower.
- Every ultimate does exactly **25 damage** (a quarter of the health bar) when it fully lands; combo
  scaling and armour no longer cut ultimate hits. Blizzard's shards now all land on a caught foe, and
  Soul Reap's three cuts all connect (before, both often landed only their first hit).
- An ultimate **can't be parried if you were attacking** when it started: no white flash, and you're
  caught open until its first hit lands.
- The ultimate parry catches taps shorter than a frame, and PLAYER 2 gets 0.1 s extra for radio
  delay. "ULTIMATE PARRIED!" shows when it works.

**Graphics**
- Fighters wear their own colours: KAEDE crimson, ONI black, YUKI ice blue, BRAN brown, MORG red,
  VEX gold, NOX blue, JIN brown. PLAYER 2 gets second colours only in a mirror match. The red/blue
  team scheme and team-coloured outline are gone; a 1-pixel outline remains.
- 5 stages at the reference art's own pixels (Guardian, Old Arena, Red Throne, Portal,
  Colosseum), with transparent skies made light and the portal's swirl kept.
- Slash trails on strikes.

**Roster**
- REN and GORO were removed to make room in flash for the stages.

**Other**
- MENU pauses (A+B no longer pauses mid-fight); the pause menu can show the frame rate.
- Comments were removed from the source.
- `art/fighters.ts` and `art/stages.ts` were rebuilt outside this repo's art scripts; see
  [BUILDING.md](BUILDING.md).

## Update 2 (December 2026)

**Moves**
- Every fighter now has two specials and an ultimate of their own. Seven fighters' moves were
  replaced or reworked: Onibi weaves, MORG has Flame Breath and Fire Wall, VEX has Void Lob and
  Void Pull, NOX has Shadow Dive and Dark Siphon, JIN has Iai Slash and Kunai.
- Four new ultimates: **Inferno** (MORG), **Black Hole** (VEX), **Soul Reap** (NOX) and **Thousand
  Cuts** (JIN). All ten ultimates are different.
- Thrown shots (Wind Slash, Kunai, Onibi, Void Lob) cancel each other; Fire Wall stops missiles.

**Rules**
- Guarding takes **no damage**: chip damage is gone, ultimates included.
- Ultimates that used to be unavoidable catches (Crimson Rush, Kings Fall, Petal Dance) can now be
  guarded, and every ultimate can be **parried** by tapping away in the last 0.4 s of its cut-in
  (the borders flash white). A parried ultimate stuns the attacker for 0.6 s.
- The CPU uses all its specials by range and sometimes parries an ultimate.

**Balance**
- Damage and timings were tuned with CPU-vs-CPU sweeps (about 360 matches a pass). See
  [MECHANICS.md](MECHANICS.md#balance-testing) for the numbers and what is still unmeasured.
- GORO's sword is red instead of skin-coloured.

**Graphics**
- Fighters are sharper and cleaner at the edges (more contrast, premultiplied-alpha resampling) and are
  drawn with a team-coloured or dark outline so they stand out on every stage.
- **8 new stages** from two pixel-art sheets (Guardian, Dungeon, Portal, Blood Shrine, Colosseum, Old
  Arena, Moon Gate, Red Throne) replace the previous 12. They are drawn with Scale2x smoothing and
  speckle cleaned up.
- The BIT-OS cover icon is a samurai (JIN, raised blade, red moon).
- The pause-menu title for long game names (HALLOWED BLADEWORK) now fits inside its bar.

**Performance and stability**
- Fighter frames are drawn with whole-image operations instead of per-pixel loops, and all picture
  buffers are allocated once, up front, so a rematch no longer allocates in the middle of a frame.
- The radio sends the world and shot packets less often (see [NETCODE.md](NETCODE.md)).
- Run cycles are 3 frames and two of VEX's attack animations 3 frames each, to make room for the new
  stages and moves. Flash use: about 7 KB free before the radio extension.
- Tested in the two-console simulator: soak runs with rematches, 20% packet loss, link drops and
  pausing, with no errors. Not yet measured on real hardware: frame rate, and the final NOX balance
  change.

## Update 1

First release: 10 fighters, 12 stages, VS PLAYER over radio and VS CPU, Street Fighter-style rules.
