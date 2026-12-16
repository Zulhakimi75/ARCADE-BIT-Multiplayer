#!/usr/bin/env python3
"""HALLOWED BLADEWORK fighters, from the sprite sheets supplied by the project author (LuizMelo's free
"Martial Hero" family of packs, CC0) and the author's own portrait pictures.

Every frame is cut out of its sheet, scaled so the fighters stand about 42 px tall,
reduced to the fixed fighter colours below and stored in MakeCode's own image buffer
format (so the game makes an Image straight from it with image.ofBuffer), LZSS-packed.
The outfit of each fighter is drawn in the "team" slots, so the game can show PLAYER 1
in blue and PLAYER 2 in red: team light = 8 (blue) / 2 (red), team dark = 6 / 3.

python3 art/fighters.py  ->  art/fighters.ts (+ previews in art/fighters/)"""
import os, sys, colorsys, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "fighters_src")
sys.path.insert(0, HERE)
from stages import lzss, unlzss, img_buffer

# the fixed colours (shared with art/stages.py)
PAL = {1: (255, 255, 255), 2: (220, 48, 44), 3: (122, 24, 34), 5: (255, 210, 60), 6: (26, 52, 140),
       8: (64, 124, 240), 9: (44, 86, 196), 10: (170, 34, 40),
       11: (62, 60, 76), 12: (150, 150, 166), 13: (236, 190, 150), 14: (130, 72, 46), 15: (12, 10, 18)}
# the outfit is drawn in three shades of the player's colour: light 8, mid 9, dark 6 (PLAYER 2: 2, 10, 3)
NEUTRAL = [1, 2, 3, 5, 11, 12, 13, 14, 15]
# anims: 0 idle, 1 run, 2 jump, 3 fall, 4 attack 1, 5 attack 2, 6 attack 3, 7 attack 4, 8 hurt, 9 death
# per anim: (sheet, frames in sheet, frames kept)
CHARS = [
    ("REN", 1.0, lambda h, s, v: (h > 0.9 or h < 0.03) and s > 0.5 and v > 0.25, [
        ("Idle_12.png", 8, [0, 3, 5]), ("Run_9.png", 8, [0, 3, 5]), ("Jump_10.png", 2, [0]), ("=", 2),
        ("Attack1_14.png", 4, [0, 1, 2, 3]), ("Attack2_15.png", 4, [0, 1, 2, 3]), ("Attack3_53.png", 4, [0, 1, 2, 3]),
        None, ("Take Hit - white silhouette_13.png", 4, [0]), ("Death_18.png", 6, [5])]),
    ("GORO", 1.05, lambda h, s, v: 0.1 < h < 0.24 and s > 0.3, [
        ("Idle_19.png", 10, [0, 3, 6]), ("Run_21.png", 8, [0, 3, 5]), ("Going Up_42.png", 3, [1]), ("=", 2),
        ("Attack1_17.png", 7, [0, 2, 3, 6]), ("Attack2_40.png", 6, [0, 2, 3, 5]), ("Attack3_31.png", 9, [0, 3, 5, 7]),
        None, ("Take Hit_27.png", 3, [1]), ("Death_45.png", 11, [10])]),
    ("KAEDE", 0.8, lambda h, s, v: (h > 0.88 or h < 0.05) and s > 0.33, [
        ("Idle_22.png", 8, [0, 3, 5]), ("Run_35.png", 8, [0, 3, 5]), ("Jump_30.png", 2, [0]), ("=", 2),
        ("Attack1_41.png", 6, [0, 2, 3, 5]), ("Attack2_43.png", 6, [0, 2, 3, 5]), None, None,
        ("Take hit_32.png", 3, [1]), ("Death_51.png", 6, [5])]),
    ("ONI", 0.76, lambda h, s, v: 0.58 < h < 0.75 and s > 0.4, [
        ("Idle_49.png", 4, [0, 1, 2, 3]), ("Run_38.png", 8, [0, 3, 5]), ("Jump_44.png", 2, [0]), ("=", 2),
        ("Attack1_39.png", 4, [0, 1, 2, 3]), ("Attack2_52.png", 4, [0, 1, 2, 3]), None, None,
        ("Take Hit - white silhouette_16.png", 4, [0]), ("Death_5.png", 7, [6])]),
    ("YUKI", 0.84, lambda h, s, v: 0.45 < h < 0.62 and 0.13 < s < 0.4, [
        ("Idle_24.png", 11, [0, 4, 8]), ("Run_7.png", 8, [0, 3, 5]), ("Jump_34.png", 3, [1]), ("=", 2),
        ("Attack1_46.png", 7, [0, 2, 4, 6]), ("Attack2_55.png", 7, [0, 2, 4, 6]), None, None,
        ("Take Hit_6.png", 4, [0]), ("Death_37.png", 11, [10])]),
    # the new packs: Fantasy Warrior, Evil Wizard, Evil Wizard 2 (LuizMelo, CC0), NightBorne (CreativeKind,
    # free for any use), Ronin (epuzohr, CC0). ("=", a): reuse anim a; a 4th/5th value: row, rows of a grid sheet
    ("BRAN", 0.93, lambda h, s, v: 0.54 < h < 0.68 and s > 0.28 and v < 0.55, [
        ("FW_Idle.png", 10, [0, 3, 6]), ("FW_Run.png", 8, [0, 3, 5]), ("FW_Jump.png", 3, [1]), ("=", 2),
        ("FW_Attack1.png", 7, [0, 2, 3, 5]), ("FW_Attack2.png", 7, [0, 2, 3, 5]), None, None,
        ("FW_Take hit.png", 3, [1]), ("FW_Death.png", 7, [6])]),
    ("MORG", 0.8, lambda h, s, v: (h > 0.95 or h < 0.02) and s > 0.6 and v > 0.5, [
        ("EW_Idle.png", 8, [0, 3, 5]), ("EW_Move.png", 8, [0, 3, 5]), ("=", 0), ("=", 0),
        ("EW_Attack.png", 8, [0, 3, 5, 7]), ("=", 4), None, None,
        ("EW_Take Hit.png", 4, [1]), ("EW_Death.png", 5, [4])]),
    ("VEX", 0.58, lambda h, s, v: 0.77 < h < 0.88 and s > 0.6, [
        ("EW2_Idle.png", 8, [0, 3, 5]), ("EW2_Run.png", 8, [0, 3, 5]), ("EW2_Jump.png", 2, [0]), ("=", 2),
        ("EW2_Attack1.png", 8, [0, 3, 5]), ("EW2_Attack2.png", 8, [0, 3, 5]), None, None,
        ("EW2_Take hit.png", 3, [1]), ("EW2_Death.png", 7, [6])]),
    ("NOX", 1.3, lambda h, s, v: (0.7 < h < 0.86 and s > 0.4) or (0.54 < h < 0.62 and s > 0.45 and v > 0.12), [
        ("NB_NightBorne.png", 23, [0, 3, 6], 0, 5), ("NB_NightBorne.png", 23, [0, 2, 4], 1, 5), ("=", 0), ("=", 0),
        ("NB_NightBorne.png", 23, [0, 4, 7, 10], 2, 5), ("=", 4), None, None,
        ("NB_NightBorne.png", 23, [1], 3, 5), ("NB_NightBorne.png", 23, [22], 4, 5)]),
    ("JIN", 0.67, lambda h, s, v: 0.72 < h < 0.93 and 0.24 < s < 0.46, [
        ("RO_Ronin_Idle.png", 7, [0, 2, 4]), ("RO_Ronin_Walk.png", 10, [0, 3, 6]), ("RO_Ronin_Jump.png", 6, [1]), ("=", 2),
        ("RO_Ronin_Attack1.png", 5, [0, 1, 2, 4]), ("RO_Ronin_Attack2.png", 5, [0, 1, 2, 4]), ("RO_Ronin_Ultramove.png", 9, [0, 3, 5, 8]), None,
        ("RO_Ronin_Hurt.png", 2, [1]), ("=", 8)]),
]
PORTRAITS = ["ChatGPT Image 15 Jun 2026, 07.37.01 1_33.png", "ChatGPT Image 11 Jun 2026, 22.05.06 1_48.png",
             "ChatGPT Image 12 Jun 2026, 22.29.23 1_8.png", "ChatGPT Image 12 Jun 2026, 22.43.00 1_23.png",
             None, None, None, None, None, None]     # None: the game draws the idle frame at 2x

HEAD_FIX = {"MORG": 7, "VEX": 23}
HEADX_FIX = {"VEX": 8, "NOX": 34}

# a fighter's own recolours, applied after the outfit: GORO's blade (pale lavender steel) is red
RECOLOR = {"GORO": lambda h, s, v: (2 if v > 0.72 else 3) if (0.6 < h < 0.82 and s < 0.3 and v > 0.5) else None}

def team_split(rgba, team):
    tv = []
    for y, x in zip(*np.where(rgba[:, :, 3] > 128)):
        hh, ss, vv = colorsys.rgb_to_hsv(*(rgba[y, x, :3] / 255.0))
        if team(hh, ss, vv): tv.append(vv)
    if not tv: return (0.4, 0.6)
    return (float(np.percentile(tv, 33)), float(np.percentile(tv, 67)))

def to_slots(rgba, team, split, recol=None):
    """RGBA array -> palette slots (0 = transparent)"""
    h, w, _ = rgba.shape
    out = np.zeros((h, w), np.uint8)
    op = rgba[:, :, 3] > 128
    N = np.array([PAL[k] for k in NEUTRAL], float)
    for y, x in zip(*np.where(op)):
        c = rgba[y, x, :3].astype(float)
        hh, ss, vv = colorsys.rgb_to_hsv(*(c / 255.0))
        if team(hh, ss, vv):
            out[y, x] = 8 if vv >= split[1] else (9 if vv >= split[0] else 6)
        elif recol and recol(hh, ss, vv) is not None:
            out[y, x] = recol(hh, ss, vv)
        else:
            d = ((N - c) ** 2 * np.array([0.30, 0.59, 0.11])).sum(1)
            if ss > 0.2 and (hh < 0.14 or hh > 0.95) and vv > 0.25:     # warm (skin, wood, leather): no greys
                d = d + np.array([1e9 if k in (11, 12) else 0 for k in NEUTRAL])
            out[y, x] = NEUTRAL[int(d.argmin())]
    return out

def cell(spec, i):
    """frame i of a sheet: one row of n frames, or row r of a grid of `rows` rows"""
    sheet = Image.open(os.path.join(SRC, spec[0])).convert("RGBA")
    n = spec[1]
    r, rows = (spec[3], spec[4]) if len(spec) > 3 else (0, 1)
    w, h = sheet.width // n, sheet.height // rows
    return sheet.crop((i * w, r * h, (i + 1) * w, (r + 1) * h))

SHARP = int(os.environ.get("SHARP", "2"))      # 0: plain LANCZOS; 1: area; 2: LANCZOS (premultiplied) + sharpen

def scaled(im, s):
    """scale a sheet cell: premultiplied alpha (no dark fringes), then sharpen and lift contrast
    and colour so the detail survives the 16-colour palette"""
    from PIL import ImageFilter, ImageEnhance
    if SHARP == 0:
        if abs(s - 1) < 1e-3: return im
        return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    if abs(s - 1) < 1e-3: out = im
    elif s > 1: out = im.resize((w, h), Image.NEAREST)              # pixel art: no blur when enlarging
    else:
        a = np.array(im).astype(float); al = a[:, :, 3:4] / 255; a[:, :, :3] *= al
        out = Image.fromarray(a.astype(np.uint8), "RGBA").resize((w, h), Image.BOX if SHARP == 1 else Image.LANCZOS)
        b = np.array(out).astype(float); al = np.maximum(b[:, :, 3:4], 1) / 255
        b[:, :, :3] = np.clip(b[:, :, :3] / al, 0, 255)
        out = Image.fromarray(b.astype(np.uint8), "RGBA")
    rgb = out.convert("RGB")
    if s < 1: rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1, percent=110, threshold=1))
    rgb = ImageEnhance.Color(ImageEnhance.Contrast(rgb).enhance(1.12)).enhance(1.15)
    o = np.array(out); o[:, :, :3] = np.array(rgb)
    return Image.fromarray(o, "RGBA")

def main():
    os.makedirs(os.path.join(HERE, "fighters"), exist_ok=True)
    frames, ax, ay, anims, sizes, splits, owner = [], [], [], [], 0, [], []
    preview = []
    for ci, (name, s, team, anl) in enumerate(CHARS):
        # anchor: the idle body's centre and feet, in sheet pixels
        idle = cell(anl[0], 0)
        a = np.array(idle)[:, :, 3] > 128
        ys, xs = np.where(a)
        cx, fy = (xs.min() + xs.max()) / 2, ys.max() + 1
        split = team_split(np.array(idle), team)
        splits.append(split)
        row = []
        for ai in range(10):
            spec = anl[ai]
            if spec is None: anims += [255, 0, 0, 0]; continue
            if spec[0] == "=":                                   # the same frames as another anim
                o = (ci * 10 + spec[1]) * 4
                anims += anims[o:o + 4]; continue
            keep = spec[2]
            first = len(frames)
            best, bestR = 0, 0
            for k, i in enumerate(keep):
                fr = cell(spec, i)
                bb = fr.getbbox()
                fr = fr.crop(bb)
                # scale around the anchor
                frs = scaled(fr, s)
                slots = to_slots(np.array(frs), team, split, RECOLOR.get(name))
                ys2, xs2 = np.where(slots > 0)
                if len(xs2) == 0: slots = np.zeros((1, 1), np.uint8); x0 = y0 = 0
                else:
                    slots = slots[ys2.min():ys2.max() + 1, xs2.min():xs2.max() + 1]; x0, y0 = xs2.min(), ys2.min()
                left = (bb[0] - cx) * s + x0
                top = (bb[1] - fy) * s + y0
                if ai not in (2, 3): top = -slots.shape[0]       # on the ground: the lowest pixel is the floor
                frames.append(img_buffer(slots)); owner.append(ci)
                ax.append(int(round(-left)) + 128); ay.append(int(round(-top)))
                reach = left + slots.shape[1]
                if reach > bestR: bestR, best = reach, k
                row.append((slots, int(round(left)), int(round(top))))
            anims += [first, len(keep), best, min(255, int(round(bestR)))]
        preview.append(row)
        print(name, "frames", len(frames), file=sys.stderr)
    # packing: each fighter's idle frame and its attack-1 key frame are packed alone; every
    # other frame of the fighter may copy from those two (the game keeps them unpacked)
    for ci in range(len(CHARS)):
        k0 = anims[ci * 40]
        k1 = anims[(ci * 10 + 4) * 4] + anims[(ci * 10 + 4) * 4 + 2]
        pre = frames[k0] + frames[k1]
        for i in range(len(frames)):
            if owner[i] != ci or isinstance(frames[i], tuple): continue
            buf = frames[i]
            p = b"" if i in (k0, k1) else pre
            z = lzss(buf, p)
            assert unlzss(z, len(buf), p) == buf
            frames[i] = (buf, len(buf).to_bytes(2, "little") + z)
        print(CHARS[ci][0], "packed", file=sys.stderr)
    rawlens = [len(r) for r, _ in frames]
    fmaxw = max(r[2] | r[3] << 8 for r, _ in frames)
    fmaxh = max(r[4] | r[5] << 8 for r, _ in frames)
    dictmax = 0
    for ci in range(len(CHARS)):
        k0 = anims[ci * 40]; k1 = anims[(ci * 10 + 4) * 4] + anims[(ci * 10 + 4) * 4 + 2]
        dictmax = max(dictmax, rawlens[k0] + rawlens[k1])
    rawmax = max(rawlens + [8 + 48 * 32])                 # frames, and a 48x64 portrait
    frames = [z for _, z in frames]
    sizes = sum(len(z) for z in frames)
    # portraits: 48x64, the outfit in team colours too
    ports = []
    for ci, p in enumerate(PORTRAITS):
        if not p: ports.append(b""); continue
        im = Image.open(os.path.join(SRC, p)).convert("RGBA")
        W, H = im.size
        sc = max(48 / W, 64 / H)
        im = im.resize((round(W * sc), round(H * sc)), Image.LANCZOS)
        l = (im.width - 48) // 2
        im = im.crop((l, 0, l + 48, 64))
        sl = to_slots(np.array(im), CHARS[ci][2], splits[ci], RECOLOR.get(CHARS[ci][0]))
        pb = img_buffer(sl)
        ports.append(len(pb).to_bytes(2, "little") + lzss(pb))
        pv = np.zeros((64, 48, 3), np.uint8) + 40
        for k, v in PAL.items(): pv[sl == k] = v
        Image.fromarray(pv).resize((192, 256), Image.NEAREST).save(os.path.join(HERE, "fighters", "port_%d.png" % ci))
    # previews: every kept frame per fighter on its feet line
    for ci, row in enumerate(preview):
        W = sum(max(sl.shape[1], 10) + 6 for sl, _, _ in row) + 20
        out = np.zeros((80, W, 3), np.uint8) + 40
        x = 10
        for sl, l, t in row:
            for k, v in PAL.items():
                ys2, xs2 = np.where(sl == k)
                oy = 70 + t
                for yy, xx in zip(ys2, xs2):
                    if 0 <= oy + yy < 80 and 0 <= x + xx < W: out[oy + yy, x + xx] = v
            x += max(sl.shape[1], 10) + 6
        Image.fromarray(out).resize((W * 2, 160), Image.NEAREST).save(os.path.join(HERE, "fighters", "%s.png" % CHARS[ci][0]))
    # where each fighter's head starts in its idle frame (select tiles, portraits): the first row
    # with 5 or more pixels, below any staff or flame (HEAD_FIX overrides)
    heady = []
    headx = []
    for ci, row in enumerate(preview):
        sl = row[0][0]
        y = next((r for r in range(sl.shape[0]) if (sl[r] > 0).sum() >= 5), 0)
        y = HEAD_FIX.get(CHARS[ci][0], y)
        heady.append(y)
        # the head's centre: the middle of the widest run of pixels in the 8 rows from there
        best = (0, 0)
        for r in range(y, min(sl.shape[0], y + 8)):
            xs = np.where(sl[r] > 0)[0]
            if len(xs) == 0: continue
            runs = np.split(xs, np.where(np.diff(xs) > 1)[0] + 1)
            for ru in runs:
                if len(ru) > best[0]: best = (len(ru), int((ru[0] + ru[-1]) // 2))
        headx.append(HEADX_FIX.get(CHARS[ci][0], best[1]))
    print("heady", heady, "headx", headx, file=sys.stderr)
    print("frames", len(frames), "bytes", sizes, "portraits", sum(len(p) for p in ports), file=sys.stderr)
    L = ["    // ---------- fighter art ----------",
         "    // LuizMelo's free packs (CC0), NightBorne (CreativeKind), Ronin (epuzohr, CC0) and the author's portraits; built by art/fighters.py.",
         "    // Frames are MakeCode image buffers, LZSS-packed after their 2-byte size; FAX - 128 / FAY: where the feet are inside each frame.",
         "    // FAN: per fighter and anim (idle, run, jump, fall, attack 1-4, hurt, death):",
         "    // first frame, frame count, the frame that reaches furthest, its reach",
         "    const FAX = hex`" + bytes(ax).hex() + "`",
         "    const FAY = hex`" + bytes(ay).hex() + "`",
         "    const FAN = hex`" + bytes(anims).hex() + "`",
         "    // sizes for the game's buffers, allocated once at start (no allocation during play)",
         "    const FMAXW = %d" % fmaxw,
         "    const FMAXH = %d" % fmaxh,
         "    const RAWMAX = %d" % rawmax,
         "    const DICTMAX = %d" % dictmax,
         "    const HEADY = hex`" + bytes(heady).hex() + "`",
         "    const HEADX = hex`" + bytes(headx).hex() + "`",
         "    const FR = [\n" + ",\n".join("        hex`%s`" % f.hex() for f in frames) + "\n    ]",
         "    const PORT = [\n" + ",\n".join("        hex`%s`" % p.hex() for p in ports) + "\n    ]"]
    open(os.path.join(HERE, "fighters.ts"), "w").write("\n".join(L) + "\n")

if __name__ == "__main__":
    main()
