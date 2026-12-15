#!/usr/bin/env python3
"""Assemble src/14_clash.ts (HALLOWED BLADEWORK, cartridges 5 and 6) from parts/clash_*.ts
the stage data art/stages.ts (art/stages.py) and the fighters art/fighters.ts (art/fighters.py)."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda p: open(os.path.join(R, p)).read()
s = rd("parts/clash_a.ts").replace("//@STAGES\n", rd("art/stages.ts")).replace("//@FIGHTERS\n", rd("art/fighters.ts"))
s += rd("parts/clash_b.ts") + rd("parts/clash_c.ts") + rd("parts/clash_d.ts")
open(os.path.join(R, "src/14_clash.ts"), "w").write(s)
print("wrote src/14_clash.ts", len(s), "chars")
