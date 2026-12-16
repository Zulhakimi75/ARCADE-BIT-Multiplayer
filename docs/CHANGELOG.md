# Changelog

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
