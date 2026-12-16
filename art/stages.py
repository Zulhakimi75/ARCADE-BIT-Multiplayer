#!/usr/bin/env python3
"""HALLOWED BLADEWORK stages: 8 scenes picked from two 12-scene pixel-art sheets supplied by the
project author (art/stage_src/grid_a.png and grid_b.png; not included in this repository).

Each scene becomes a 120x60 picture: the sheet tiles are cropped 1:1 (no resampling, so the
pixel art stays crisp). The game draws them at 2x with an
edge-smoothing upscale (Scale2x): a 240x120 stage, wider than the screen, so the camera
follows the fighters. Every stage has its own 16 colours, but most slots are the same
everywhere because the fighters and the HUD use them:
  1 white, 2 / 10 / 3 P2 red light / mid / dark, 5 gold, 8 / 9 / 6 P1 blue light / mid / dark,
  11 dark grey, 12 grey, 13 skin, 14 brown, 15 black
The other three (0 4 7) are picked per scene; the scene may also use the neutral fixed ones.
Each scene is stored in MakeCode's image buffer format and LZSS-compressed (see lzss below).

python3 art/stages.py  ->  art/stages.ts (+ previews in art/stages/)"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
OUT = os.path.dirname(os.path.abspath(__file__))
W, H = 120, 60
FIXED = {0: (0, 0, 0), 1: (255, 255, 255), 2: (220, 48, 44), 3: (122, 24, 34), 5: (255, 210, 60), 6: (26, 52, 140),
         8: (64, 124, 240), 9: (44, 86, 196), 10: (170, 34, 40),
         11: (62, 60, 76), 12: (150, 150, 166), 13: (236, 190, 150), 14: (130, 72, 46), 15: (12, 10, 18)}
FREE = [0, 4, 7]                 # slot 0 too: sprites treat it as see-through, but a drawn stage shows it
NEUTRAL = [1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15]    # every fixed colour can serve the scene too
# the colours of the free slots on every screen that shows no stage (menus)
MENU = {4: (255, 138, 42), 7: (90, 200, 90)}
# (source, crop box, name): sheet tiles are 128x128 at (column*128, row*128); the fighters'
# floor is row 52 of the 60-row picture
SRC = os.path.join(OUT, "stage_src")
def tile(sheet, r, c, y0): return (sheet, (c * 128 + 4, r * 128 + y0, c * 128 + 124, r * 128 + y0 + 60))
STAGES = [(tile("grid_a", 0, 1, 42) + ("GUARDIAN",)), (tile("grid_b", 0, 1, 30) + ("DUNGEON",)),
          (tile("grid_a", 1, 2, 38) + ("PORTAL",)), (tile("grid_a", 1, 3, 38) + ("BLOOD SHRINE",)),
          (tile("grid_b", 0, 0, 30) + ("COLOSSEUM",)), (tile("grid_b", 1, 0, 30) + ("OLD ARENA",)),
          (tile("grid_b", 2, 2, 32) + ("MOON GATE",)), (tile("grid_b", 2, 0, 34) + ("RED THRONE",))]

def kmeans(px, k, it=15):
    rng = np.random.default_rng(1)
    c = px[rng.choice(len(px), k, replace=False)].astype(float)
    for _ in range(it):
        a = ((px[:, None, :] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            m = px[a == j]
            if len(m): c[j] = m.mean(0)
    return c

def convert(sheet, box):
    src = Image.open(os.path.join(SRC, sheet + ".png")).convert("RGBA")
    sky = Image.new("RGBA", src.size, (236, 228, 206, 255))           # see-through sky: a pale dawn
    im = Image.alpha_composite(sky, src).convert("RGB").crop(box)
    if im.size != (W, H):                                            # a big scene: scale, then sharpen
        im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1, percent=35, threshold=2))
    a = np.asarray(im).reshape(-1, 3).astype(float)
    pal = [FIXED.get(i, (0, 0, 0)) for i in range(16)]
    # the scene's own colours fill the gaps the fixed ones leave: k-means where the fixed
    # centres stay put and only the free ones move
    W8 = np.array([0.30, 0.59, 0.11])
    fixed = np.array([pal[i] for i in NEUTRAL], float)
    own = kmeans(a, len(FREE))
    for _ in range(20):
        cen = np.concatenate([own, fixed])
        asg = (((a[:, None, :] - cen[None]) ** 2) * W8).sum(-1).argmin(1)
        for j in range(len(FREE)):
            m = a[asg == j]
            if len(m): own[j] = m.mean(0)
            else:                                                   # unused: move it to the worst-served pixel
                err = (((a - cen[asg]) ** 2) * W8).sum(1); own[j] = a[err.argmax()]
    for k, v in zip(FREE, own): pal[k] = tuple(int(x) for x in v)
    use = FREE + NEUTRAL
    P = np.array([pal[i] for i in use], float)
    pix = np.array(use)[(((a[:, None, :] - P[None]) ** 2) * [0.30, 0.59, 0.11]).sum(-1).argmin(1)].reshape(H, W)
    return pal, despeckle(pix)

def despeckle(pix):
    """a lone pixel (no neighbour shares its colour) whose 4 neighbours mostly (3+) share one colour takes that colour (palette
    speckle: invisible once smoothed at 2x, but it costs the packer a lot)"""
    p = pix.copy()
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            c = pix[y, x]
            nb = [pix[y - 1, x], pix[y + 1, x], pix[y, x - 1], pix[y, x + 1]]
            if c in nb: continue
            for n in nb:
                if nb.count(n) >= 3: p[y, x] = n; break
    return p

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
    pre: a dictionary the data may copy from (the bytes just before it; the decoder has it too).
    Optimal parse: the fewest bits, given the longest match at every position."""
    full = bytes(pre) + bytes(data); P = len(pre); n = len(full)
    # longest match (len, dist) at each position >= P; hash chains on 3-byte prefixes for speed
    from collections import defaultdict
    heads = defaultdict(list)
    for j in range(max(0, P - 4095), P - 2):
        heads[full[j:j + 3]].append(j)
    best = [(0, 0)] * n
    for i in range(P, n):
        bl, bd = 0, 0
        if i + 3 <= n:
            for j in reversed(heads.get(full[i:i + 3], [])):
                d = i - j
                if d > 4095: break
                l = 3
                while l < 273 and i + l < n and full[j + l] == full[i + l]: l += 1
                if l > bl: bl, bd = l, d
                if l == 273: break
            heads[full[i:i + 3]].append(i)
        best[i] = (bl, bd)
    INF = 1 << 60
    cost = [INF] * (n + 1); cost[n] = 0; choice = [None] * (n + 1)
    for i in range(n - 1, P - 1, -1):
        c = cost[i + 1] + 9; ch = (1, 0)
        bl, bd = best[i]
        for l in range(3, bl + 1):
            cc = cost[i + l] + (25 if l >= 18 else 17)
            if cc < c: c, ch = cc, (l, bd)
        cost[i] = c; choice[i] = ch
    out = bytearray(); i = P
    while i < n:
        fp = len(out); out.append(0); flag = 0
        for bit in range(8):
            if i >= n: break
            l, d = choice[i]
            if d == 0:
                flag |= 1 << bit; out.append(full[i]); i += 1
            else:
                if l >= 18: out.append(d & 255); out.append((d >> 8) | 15 << 4); out.append(l - 18)
                else: out.append(d & 255); out.append((d >> 8) | (l - 3) << 4)
                i += l
        out[fp] = flag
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
    os.makedirs(f"{OUT}/stages", exist_ok=True)
    pals, datas, total, dark = [], [], 0, []
    for f, box, n in STAGES:
        pal, pix = convert(f, box)
        packed = img_buffer(pix)
        d = lzss(packed)
        assert unlzss(d, len(packed)) == packed
        d = len(packed).to_bytes(2, "little") + d          # the unpacked size first
        total += len(d)
        pals.append("".join("%02x%02x%02x" % c for c in pal))
        rgb = np.array(pal, float)[pix]
        dark.append(1 if (rgb @ [0.3, 0.59, 0.11]).mean() < 62 else 0)
        datas.append(d.hex())
        Image.fromarray(np.array(pal, np.uint8)[pix]).resize((W * 4, H * 4), Image.NEAREST).save(f"{OUT}/stages/{n.lower().replace(' ', '_')}.png")
        print(f"{n:14s} {len(d):6d} bytes", file=sys.stderr)
    print(f"total {total} bytes dark {dark}", file=sys.stderr)
    menu = [MENU.get(i, FIXED.get(i, (0, 0, 0))) for i in range(16)]
    L = ["    // ---------- stages ----------",
         "    // 8 scenes picked from two pixel-art sheets: 120x60 drawn at 2x,",
         "    // MakeCode image buffers, LZSS-packed (built by art/stages.py)",
         "    const ST_NAME = [" + ", ".join('"%s"' % n for _, _, n in STAGES) + "]",
         "    const MENU_PAL = hex`" + "".join("%02x%02x%02x" % c for c in menu) + "`",
         "    const ST_PAL = [\n" + ",\n".join("        hex`%s`" % p for p in pals) + "\n    ]",
         "    // a dark stage: fighters get an outline in their team colour, not black",
         "    const ST_DARK = hex`" + bytes(dark).hex() + "`",
         "    const ST_PIX = [\n" + ",\n".join("        hex`%s`" % d for d in datas) + "\n    ]"]
    open(f"{OUT}/stages.ts", "w").write("\n".join(L) + "\n")
