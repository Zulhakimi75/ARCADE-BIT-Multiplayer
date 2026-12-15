#!/usr/bin/env python3
"""Build the two ready-to-paste cartridge files for MakeCode Arcade.

    cartridges/volume5_player1.ts   PLAYER 1 (blue): runs the fight and sends it to PLAYER 2
    cartridges/volume6_player2.ts   PLAYER 2 (red): sends its buttons, draws what PLAYER 1 sends

Each file is BIT-OS (src/00_os.ts) + the game (src/14_clash.ts, made by tools/build_clash.py)
+ the radio link (src/13_fistlink.ts), with the console's side set in VS_SIDE.
Run tools/build_clash.py first if you changed anything in parts/ or art/.
"""
import os

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARTS = [
    ("volume5_player1.ts", "VOLUME 5: BLADEWORK P1", "this console is PLAYER 1 (blue, runs the fight)", 1),
    ("volume6_player2.ts", "VOLUME 6: BLADEWORK P2", "this console is PLAYER 2 (red)", 2),
]

def read(name):
    with open(os.path.join(R, "src", name)) as f:
        return f.read()

def build(title, note, side):
    s = read("00_os.ts") + read("14_clash.ts") + read("13_fistlink.ts")
    a = "const VS_SIDE = 0 "
    assert s.count(a) == 1, a
    s = s.replace(a, "const VS_SIDE = %d " % side)
    block = ("//  " + title + "\n"
             "//   HALLOWED BLADEWORK  10 fighters, 12 stages; " + note + "\n"
             "//                       radio link: add Extensions > radio in MakeCode Arcade\n")
    s = s.replace("//  VOLUME\n", block, 1)
    return s + "\n// ============================================================\nOS.volume(\"" + title + "\")\nOS.boot()\n"

if __name__ == "__main__":
    os.makedirs(os.path.join(R, "cartridges"), exist_ok=True)
    for fn, title, note, side in CARTS:
        out = build(title, note, side)
        open(os.path.join(R, "cartridges", fn), "w").write(out)
        print("wrote cartridges/" + fn, len(out), "chars")
