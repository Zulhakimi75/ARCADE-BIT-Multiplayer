# Netcode: how two consoles play one fight

The game uses the micro:bit radio (`radio.sendBuffer`, 19-byte payloads at most). The code is in
`parts/clash_c.ts` (packing, sending, receiving) and `src/13_fistlink.ts` (the radio
glue, only on cartridges 5 and 6).

## Model: host-authoritative

- **PLAYER 1 (volume 5)** is the host. It runs the whole simulation: both fighters,
  projectiles, the timer, hits and the CPU. It sends the result on a fixed 33 ms tick (two packets a tick).
- **PLAYER 2 (volume 6)** is the guest. It sends only its buttons, and draws exactly what the host
  sends. Its own presses go back through the host, so the two consoles never disagree about a hit.

Button presses are sent as **counters** (`aN`, `bN`, `uN`) rather than as "pressed now" flags.
A press is never lost even if a packet is: the host sees the counter has moved and acts once.

## Radio setup

| Setting | Value |
|---|---|
| Group | `40 + room` (rooms 1–9 → groups 41–49) |
| Transmit power | 7 (maximum) |
| Link considered lost | no packet of any kind for 2 s |
| Fight paused while lost | yes; back to the lobby after 30 s |

## Packets

Every packet starts with a type byte. Fight packets carry the low bits of the **match id**, so a
late packet from an old match is ignored.

| Type | Size | Direction | Contents |
|---|---|---|---|
| `A1` input | 7 B | P2 → P1 | held directions; A, B, UP press counters; fighter-select cursor; ready flag; "change fighter" request counter |
| `A2` fighters | 19 B | P1 → P2 | 9 bytes per fighter: x, y, state, facing, crouch, guard, flash, walking, move, ready specials, health, dashing, meter, ultimate used, round wins, fighter id, animation time, stun, invincible, held, parried, combo count |
| `A3` world | 13 B | P1 → P2 | round state, round, timer, banner, shake/spark, sound-event counters, ultimate timer and owner, camera, match id. Sent every other update, or at once when round state, banner, sound events or the ultimate change. |
| `A5` shots | 19 B | P1 → P2 | up to 6 shots × 3 bytes: x, y, then kind (4 bits, 14 kinds), owner, alive and the low match-id bits. Sent only while a shot is alive, plus one final packet when the last one ends. |
| `A4` meta | 10 B | P1 → P2 | menu state, picks, ready flags, stage pick, fighters, match id, after-match cursor, stage. Sent in menus, in a burst at match start, and every 8th update during a fight. |

Sounds travel as 2-bit **event counters**, so the guest plays each hit, block or KO sound
exactly once.

Update 3 put sending on a fixed tick: every 33 ms PLAYER 1 sends `A2`, then one of `A3`, `A5`
(while shots are alive) or `A4` (every 8th tick, or in a burst at match start). PLAYER 2 sends `A1`
on the same tick, or at once on a button press. That is about 60 packets a second instead of up
to 4 every frame, and in the simulator the receive queue no longer overflows.

| Type | Size | Direction | Contents |
|---|---|---|---|
| `A6` paused | 2 B | either way | "I'm paused" keepalive, sent by the paused console every 400 ms |

The ultimate-parry window (the last 0.4 s of the cut-in) needs no extra packet: the host reads
PLAYER 2's held direction from `A1`, the same way it reads every other input.

## Robustness

- The radio event handler only **copies** each packet into an 8-slot queue (if the queue is full,
  the newest packet is dropped). The game loop then handles queued packets in order. No heavy work
  runs inside the radio event: earlier versions built the stage picture there on a rematch.
- The guest ignores world and fighter packets until it has built that match's stage.
- Tested in a two-console simulator harness with 20–25% random packet loss, 15–20 ms latency,
  repeated 3-second link drops, both players pausing and resuming, and dozens of rematches.

## Pausing

The OS pause menu stops the paused console's game loop, but its radio keeps running: it drains the
packet queue and sends an `A6` keepalive every 400 ms. The other console shows **PLAYER 1 PAUSED**
(or **PLAYER 2 PAUSED**) and holds the fight instead of **SIGNAL LOST**. When the paused console
resumes, both carry on. **CHANGE FIGHTER** on PLAYER 2 sends a request counter in `A1`, and
PLAYER 1 moves both consoles to fighter select.
