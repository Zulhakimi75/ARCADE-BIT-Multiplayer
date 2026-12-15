#!/usr/bin/env python3
"""CLASH stages from the blueberry "Fantasy RPG Backgrounds" free sample
(blueberry-assets.itch.io, free for commercial games, modifying allowed).

Each 320x160 scene becomes a 120x60 picture drawn at 2x: a 240x120 stage, wider than
the screen, so the camera follows the fighters. Every stage has its own 16 colours,
but most slots are the same everywhere because the fighters and the HUD use them:
  1 white, 2 / 3 P2 red light / dark, 5 gold, 6 / 8 P1 blue dark / light, 11 dark grey,
  12 grey, 13 skin, 14 brown, 15 black (0: a fifth stage colour)
The other four (4 7 9 10) are picked per scene; the scene may also use the neutral
fixed ones. Each scene is stored in MakeCode's image buffer format (the game makes an
Image from it with image.ofBuffer) and LZSS-compressed (see lzss below).

python3 art/stages.py PACK_DIR  ->  art/stages.ts (+ previews in art/stages/)"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
OUT = os.path.dirname(os.path.abspath(__file__))
W, H = 120, 60
FIXED = {0: (0, 0, 0), 1: (255, 255, 255), 2: (220, 48, 44), 3: (122, 24, 34), 5: (255, 210, 60), 6: (26, 52, 140),
         8: (64, 124, 240), 11: (62, 60, 76), 12: (150, 150, 166), 13: (236, 190, 150), 14: (130, 72, 46), 15: (12, 10, 18)}
FREE = [0, 4, 7, 9, 10]          # slot 0 too: sprites treat it as see-through, but a drawn stage shows it
NEUTRAL = [1, 5, 11, 12, 13, 14, 15]
# the colours of the free slots on every screen that shows no stage (menus)
MENU = {4: (255, 138, 42), 7: (90, 200, 90), 9: (140, 220, 255), 10: (40, 36, 56)}
STAGES = [("castle_courtyard", "CASTLE"), ("forest_path_day", "FOREST"), ("village_square", "VILLAGE"),
          ("harbor_day", "HARBOR"), ("mountain_pass", "MOUNTAIN"), ("tavern_interior", "TAVERN"),
          ("market_night", "MARKET"), ("graveyard_night", "GRAVEYARD"), ("crystal_cave", "CRYSTAL CAVE"),
          ("dungeon_corridor", "DUNGEON"), ("wizard_tower_interior", "WIZARD TOWER"), ("inn_room", "INN")]

def kmeans(px, k, it=15):
    rng = np.random.default_rng(1)
    c = px[rng.choice(len(px), k, replace=False)].astype(float)
    for _ in range(it):
        a = ((px[:, None, :] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            m = px[a == j]
            if len(m): c[j] = m.mean(0)
    return c

def convert(pack, name):
    # downscale, then sharpen the edges the downscale softened: more readable detail at 120x60
    im = Image.open(f"{pack}/320x160/{name}.png").convert("RGB").resize((W, H), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=1, percent=50, threshold=2))
    a = np.asarray(im).reshape(-1, 3).astype(float)
    pal = [FIXED.get(i, (0, 0, 0)) for i in range(16)]
    for k, v in zip(FREE, kmeans(a, len(FREE))): pal[k] = tuple(int(x) for x in v)
    use = FREE + NEUTRAL
    P = np.array([pal[i] for i in use], float)
    pix = np.array(use)[((a[:, None, :] - P[None]) ** 2).sum(-1).argmin(1)].reshape(H, W)
    return pal, pix

def img_buffer(slots):
    """MakeCode image buffer: header, then columns of 4-bit pixels (low nibble = upper pixel), 4-byte aligned"""
    h, w = slots.shape
    bh = ((h * 4 + 31) // 32) * 4
    out = bytearray([0x87, 4, w & 255, w >> 8, h & 255, h >> 8, 0, 0])
    for x in range(w):
        col = bytearray(bh)
        for y in range(h):
            v = int(slots[y, x])
            if y & 1: col[y >> 1] |= v << 4
            else: col[y >> 1] |= v
        out += col
    return bytes(out)

def lzss(data, pre=b""):
    """flag byte (LSB first): 1 = literal byte, 0 = match: 12-bit distance back, 4-bit length - 3,
    where length nibble 15 means: one more byte follows, length = 18 + that byte (up to 273).
    pre: a dictionary the data may copy from (the bytes just before it; the decoder has it too)"""
    full = bytes(pre) + bytes(data)
    P = len(pre)
    out = bytearray(); i = P
    while i < len(full):
        flag_pos = len(out); out.append(0); flag = 0
        for bit in range(8):
            if i >= len(full): break
            best_len, best_d = 0, 0
            for d in range(1, min(i, 4095) + 1):
                if full[i - d] != full[i]: continue
                l = 0
                while l < 273 and i + l < len(full) and full[i + l - d] == full[i + l]: l += 1
                if l > best_len: best_len, best_d = l, d
                if l == 273: break
            if best_len >= 3:
                if best_len >= 18:
                    out.append(best_d & 255); out.append((best_d >> 8) | 15 << 4); out.append(best_len - 18)
                else:
                    out.append(best_d & 255); out.append((best_d >> 8) | (best_len - 3) << 4)
                i += best_len
            else:
                flag |= 1 << bit; out.append(full[i]); i += 1
        out[flag_pos] = flag
    return bytes(out)

def unlzss(src, n, pre=b""):
    out = bytearray(pre); P = len(pre); i = 0
    while len(out) - P < n:
        flag = src[i]; i += 1
        for bit in range(8):
            if len(out) - P >= n: break
            if flag >> bit & 1: out.append(src[i]); i += 1
            else:
                d = src[i] | (src[i + 1] & 15) << 8; l = (src[i + 1] >> 4) + 3; i += 2
                if l == 18: l = 18 + src[i]; i += 1
                for _ in range(l): out.append(out[-d])
    return bytes(out[P:])

if __name__ == "__main__":
    pack = sys.argv[1]
    os.makedirs(f"{OUT}/stages", exist_ok=True)
    pals, datas, total, dark = [], [], 0, []
    for f, n in STAGES:
        pal, pix = convert(pack, f)
        packed = img_buffer(pix)
        d = lzss(packed)
        assert unlzss(d, len(packed)) == packed
        d = len(packed).to_bytes(2, "little") + d          # the unpacked size first
        total += len(d)
        pals.append("".join("%02x%02x%02x" % c for c in pal))
        rgb = np.array(pal, float)[pix]
        dark.append(1 if (rgb @ [0.3, 0.59, 0.11]).mean() < 62 else 0)
        datas.append(d.hex())
        Image.fromarray(np.array(pal, np.uint8)[pix]).resize((W * 4, H * 4), Image.NEAREST).save(f"{OUT}/stages/{f}.png")
        print(f"{n:14s} {len(d):6d} bytes", file=sys.stderr)
    print(f"total {total} bytes dark {dark}", file=sys.stderr)
    menu = [MENU.get(i, FIXED.get(i, (0, 0, 0))) for i in range(16)]
    L = ["    // ---------- stages ----------",
         "    // blueberry-assets.itch.io \"Fantasy RPG Backgrounds\" free sample: 120x60 drawn at 2x,",
         "    // MakeCode image buffers, LZSS-packed (built by art/stages.py)",
         "    const ST_NAME = [" + ", ".join('"%s"' % n for _, n in STAGES) + "]",
         "    const MENU_PAL = hex`" + "".join("%02x%02x%02x" % c for c in menu) + "`",
         "    const ST_PAL = [\n" + ",\n".join("        hex`%s`" % p for p in pals) + "\n    ]",
         "    // a dark stage: fighters get an outline in their team colour, not black",
         "    const ST_DARK = hex`" + bytes(dark).hex() + "`",
         "    const ST_PIX = [\n" + ",\n".join("        hex`%s`" % d for d in datas) + "\n    ]"]
    open(f"{OUT}/stages.ts", "w").write("\n".join(L) + "\n")
