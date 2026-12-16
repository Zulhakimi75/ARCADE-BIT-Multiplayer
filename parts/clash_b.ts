
    // ---------- move timing ----------
    // the animation a move plays: 4-6 attacks 1-3, 0 idle, 2 jump, 3 fall, -1 none
    function animOf(d: number, m: number): number {
        if (m == M_JAB || m == M_LOWP || m == M_AIRP || m == M_THROW) return 4
        if (m == M_KICK || m == M_SWEEP || m == M_AIRK || m == M_RIPOSTE) return 5
        if (m == M_FKICK) return FAN[(d * 10 + 6) * 4] == 255 ? 5 : 6
        if (m == S1[d]) return S1A[d]
        if (m == S2[d]) return S2A[d]
        if (m == M_STEP) return 3
        return -1
    }
    // startup / active / recovery (k = 0, 1, 2) in seconds: one table for every fighter,
    // so a move is exactly as fast and as safe whoever throws it (the animation is fitted to it)
    function mvs(f: Fighter, m: number, k: number): number { return MV[m * 13 + k] / 1000 }
    // how far a move reaches: the same for every fighter, whatever their weapon looks like
    function reach(d: number, m: number): number { return mv(m, 5) }

    // ---------- helpers ----------
    function other(f: Fighter): Fighter { return f == p1 ? p2 : p1 }
    function grounded(f: Fighter): boolean { return f.y >= FLOOR - 0.5 }
    function pcol(sd: number): number { return sd == 1 ? 8 : 2 }
    function mySide(): number { return link ? side : 1 }
    function c8(v: number): number { return Math.max(0, Math.min(255, Math.round(v))) }
    function linked(): boolean { return control.millis() - lastIn < LINK_MS }

    // sounds: played here and, as counters, on PLAYER 2's console
    function sound(k: number) {
        if (k == 0) music.smallCrash.play()
        else if (k == 1) OS.blip(420, 20)
        else if (k == 2) music.bigCrash.play()
        else if (k == 3) music.powerUp.play()
        else if (k == 4) music.thump.play()
        else if (k == 5) OS.blip(620, 30)
        else if (k == 6) music.magicWand.play()
        else OS.blip(900, 12)
    }
    function ev(k: number) {
        if (k < 4) { const sh = k * 2; evN = (evN & ~(3 << sh)) | ((((evN >> sh) & 3) + 1) & 3) << sh }
        else { const sh = (k - 4) * 2; evM = (evM & ~(3 << sh)) | ((((evM >> sh) & 3) + 1) & 3) << sh }
        sound(k)
    }

    // ---------- packed pictures, unpacked without allocating ----------
    // Every picture is an LZSS-packed MakeCode image buffer (after its 2-byte size; see
    // art/stages.py). It is unpacked into one scratch buffer (RAW) and painted pixel by pixel
    // onto images made once at start, so nothing is allocated while the game runs: on the
    // micro:bit's small heap, allocating pictures every frame fragments memory until it fails.
    let RAW: Buffer = null
    // LZSS into out[off..]: a match reaching back before off reads the dictionary pre (pl bytes)
    function unpackInto(src: Buffer, pre: Buffer, pl: number, out: Buffer, off: number): number {
        const n = src[0] | (src[1] << 8)
        const end = off + n
        let i = 2
        let o = off
        while (o < end) {
            const flag = src[i++]
            for (let b = 0; b < 8 && o < end; b++) {
                if ((flag >> b) & 1) out[o++] = src[i++]
                else {
                    const d = src[i] | ((src[i + 1] & 15) << 8)
                    let l = (src[i + 1] >> 4) + 3
                    i += 2
                    if (l == 18) l = 18 + src[i++]
                    for (let k = 0; k < l; k++) {
                        const s = o - d
                        out[o++] = s >= off ? out[s] : pre[pl + s - off]
                    }
                }
            }
        }
        return n
    }
    // paint RAW's picture onto img at (dx, dy): flipped, colours through cmap, at 1x or 2x,
    // with a 1-pixel outline in colour oc first (oc 0: none)
    function paintRaw(img: Image, dx: number, dy: number, flip: boolean, cmap: Buffer, oc: number, two: boolean) {
        const w = RAW[2] | (RAW[3] << 8)
        const h = RAW[4] | (RAW[5] << 8)
        const cb = ((((h + 1) >> 1) + 3) >> 2) << 2           // bytes per column (4-byte aligned)
        const sc = two ? 2 : 1
        for (let pass = oc > 0 ? 0 : 1; pass < 2; pass++) {
            for (let x = 0; x < w; x++) {
                const X = dx + (flip ? w - 1 - x : x) * sc
                const base = 8 + x * cb
                let run = -1
                for (let y = 0; y <= h; y++) {
                    let c = 0
                    if (y < h) { const v = RAW[base + (y >> 1)]; c = (y & 1) ? v >> 4 : v & 15 }
                    if (pass == 0) {                                  // the outline, a column run at a time
                        if (c && run < 0) run = y
                        else if (!c && run >= 0) {
                            img.fillRect(X - 1, dy + run, 1, y - run, oc)
                            img.fillRect(X + 1, dy + run, 1, y - run, oc)
                            img.setPixel(X, dy + run - 1, oc)
                            img.setPixel(X, dy + y, oc)
                            run = -1
                        }
                    } else if (c) {
                        const cc = cmap ? cmap[c] : c
                        if (two) img.fillRect(X, dy + y * 2, 2, 2, cc)
                        else img.setPixel(X, dy + y, cc)
                    }
                }
            }
        }
    }
    // a fighter's key frames: the idle frame and the middle of attack 1
    function key1(d: number): number { return FAN[d * 40] }
    function key2(d: number): number { const o = (d * 10 + 4) * 4; return FAN[o] + FAN[o + 2] }
    // the dictionaries (both key frames, unpacked) of the last two fighters drawn
    const dictD = [-1, -1]
    const dictL = [0, 0]
    const DICT: Buffer[] = []
    let dictNext = 0
    function dictOf(d: number): number {
        if (dictD[0] == d) return 0
        if (dictD[1] == d) return 1
        const k = dictNext
        dictNext = 1 - dictNext
        const n1 = unpackInto(FR[key1(d)], null, 0, DICT[k], 0)
        dictL[k] = n1 + unpackInto(FR[key2(d)], null, 0, DICT[k], n1)
        dictD[k] = d
        return k
    }
    // frame idx of fighter d as an image of its own size (the one allocation per new frame:
    // the console's own image routines then flip, recolour and outline it quickly)
    function frameOf(d: number, idx: number): Image {
        if (!(idx >= 0 && idx < FR.length)) idx = key1(d)              // never read past the data (NaN too)
        const src = FR[idx]
        const buf = Buffer.create(src[0] | (src[1] << 8))
        if (idx == key1(d) || idx == key2(d)) unpackInto(src, null, 0, buf, 0)
        else {
            const k = dictOf(d)
            unpackInto(src, DICT[k], dictL[k], buf, 0)
        }
        return image.ofBuffer(buf)
    }
    // frame idx of fighter d into RAW
    function frameRaw(d: number, idx: number) {
        if (!(idx >= 0 && idx < FR.length)) idx = key1(d)              // never read past the data (NaN too)
        if (idx == key1(d) || idx == key2(d)) unpackInto(FR[idx], null, 0, RAW, 0)
        else {
            const k = dictOf(d)
            unpackInto(FR[idx], DICT[k], dictL[k], RAW, 0)
        }
    }
    // the stage: 120x60 into prev, which the stage screen shows and the fight scales up 2x
    function buildPrev(n: number) {
        if (prevFor == n) return
        unpackInto(ST_PIX[n], null, 0, RAW, 0)
        prev.fill(0)
        paintRaw(prev, 0, 0, false, null, 0, false)
        prevFor = n
    }
    // the fight's 240x120 stage: the 120x60 picture doubled with Scale2x, which rounds off
    // diagonal edges (each 2x2 block takes a neighbour's colour where an edge runs through it)
    function stPx(x: number, y: number): number {
        x = Math.max(0, Math.min(119, x)); y = Math.max(0, Math.min(59, y))
        const v = RAW[8 + x * 32 + (y >> 1)]
        return (y & 1) ? v >> 4 : v & 15
    }
    function buildBg(n: number) {
        if (bgFor == n) return
        buildPrev(n)                                           // leaves the picture in RAW too
        bg.blit(0, 0, ARENA, 120, prev, 0, 0, 120, 60, false, false)
        for (let y = 0; y < 60; y++) {
            for (let x = 0; x < 120; x++) {
                const p = stPx(x, y)
                const a = stPx(x, y - 1), b = stPx(x + 1, y), c = stPx(x - 1, y), d = stPx(x, y + 1)
                if (a == b || a == c || b == d || c == d) {
                    if (c == a && c != d && a != b && a != p) bg.setPixel(2 * x, 2 * y, a)
                    if (a == b && a != c && b != d && b != p) bg.setPixel(2 * x + 1, 2 * y, b)
                    if (d == c && d != b && c != a && c != p) bg.setPixel(2 * x, 2 * y + 1, c)
                    if (b == d && b != a && d != c && d != p) bg.setPixel(2 * x + 1, 2 * y + 1, d)
                }
            }
        }
        bgFor = n
    }
    // the stage on show in the picker; RANDOM cycles through them all
    function shownStage(): number { return stagePick < NS ? stagePick : Math.idiv(control.millis(), 900) % NS }
    let palNow = -2
    function applyPal() {
        let want = -1
        if (rstate <= 4) want = stage
        else if (rstate == 10) want = shownStage()
        if (want != palNow) { OS.palette(want < 0 ? MENU_PAL : ST_PAL[want]); palNow = want }
    }
    // every buffer and image the game draws with, made once
    function allocPictures() {
        let raw = RAWMAX
        for (let i = 0; i < ST_PIX.length; i++) raw = Math.max(raw, ST_PIX[i][0] | (ST_PIX[i][1] << 8))
        RAW = Buffer.create(raw)
        DICT.push(Buffer.create(DICTMAX)); DICT.push(Buffer.create(DICTMAX))
        bg = image.create(ARENA, 120)
        prev = image.create(120, 60)
        portraits[0] = image.create(48, 64); portraits[1] = image.create(48, 64)
        slotImg.push(image.create(FMAXW + 2, FMAXH + 2)); slotImg.push(image.create(FMAXW + 2, FMAXH + 2))
        silImg = image.create(FMAXW, FMAXH)
        for (let d = 0; d < NF; d++) {                       // the select screen's head tiles
            const tl = image.create(28, 11)
            frameRaw(d, key1(d))
            paintRaw(tl, 14 - HEADX[d], 1 - HEADY[d], false, null, 0, false)
            tiles.push(tl)
        }
    }

    // ---------- round flow ----------
    function place(f: Fighter, x: number, face: number) {
        f.x = x; f.y = FLOOR; f.vx = 0; f.vy = 0; f.face = face
        f.hp = MAXHP; f.disp = f.hp; f.state = ST_IDLE; f.move = -1; f.stun = 0
        f.armor = 0; f.inv = false; f.held = false; f.combo = 0; f.comboT = 0; f.dashT = 0
        f.flash = 0; f.grabT = 0; f.invT = 0; f.cd1 = 0; f.cd2 = 0; f.parryT = 0
    }
    function resetRound() {
        place(p1, 90, 1)
        place(p2, 150, -1)
        for (const s of shots) s.alive = false
        camX = 40
        timer = 60
        bannerK = 0
        ultT = 0
        rstate = 0
        rT = 2.2
    }
    function startMatch() {
        matchId = (matchId + 1) & 255
        const q1 = pick
        const q2 = mode == 2 ? cpuPick : oPick
        p1 = new Fighter(q1 < NF ? q1 : randint(0, NF - 1), 1)              // RANDOM picks here
        p2 = new Fighter(q2 < NF ? q2 : randint(0, NF - 1), 2)
        stage = stagePick >= NS ? randint(0, NS - 1) : stagePick
        buildBg(stage)
        round = 1
        resetRound()
        mBurst = 12
    }
    function endRound(w: Fighter) {
        if (rstate != 1) return
        rstate = 2
        rT = 2.8
        ultT = 0
        p1.held = false; p2.held = false
        if (w && w.hp <= 0) w = null                                     // both fell together
        if (w) {
            const l = other(w)
            w.wins++
            bannerW = w.side
            perfect = w.hp == MAXHP
            bannerK = l.hp <= 0 ? 4 : 5
            if (l.hp <= 0) { l.state = ST_KO; l.vy = -160; l.vx = -l.face * 70 }
            w.state = ST_WIN; w.move = -1
        } else {
            const both = p1.hp <= 0 && p2.hp <= 0
            bannerK = both ? 7 : 6
            if (both) { p1.state = ST_KO; p2.state = ST_KO; p1.wins++; p2.wins++ }
        }
        ev(2)
    }
    function afterRound() {
        if (p1.wins >= 2 || p2.wins >= 2 || round >= 5) {
            rstate = 4
            menuSel = 0
            bannerK = 0
            ready = false
            if (mode == 2) {
                if (p1.wins > p2.wins) { streak++; OS.submitScore(14, streak) }
                else streak = 0
            }
        } else { round++; resetRound() }
    }
    function bannerText(): string {
        if (bannerK == 0) return ""
        if (bannerK == 1) return p1.wins == 1 && p2.wins == 1 ? "FINAL ROUND" : "ROUND " + round
        if (bannerK == 2) return "FIGHT!"
        if (bannerK == 6) return "TIME - DRAW"
        if (bannerK == 7) return "DOUBLE K.O."
        const mine = bannerW == mySide()
        const s = mine ? (perfect ? "PERFECT!" : "YOU WIN") : "YOU LOSE"
        return (bannerK == 4 ? "K.O.  " : "TIME  ") + s
    }

    // ---------- moves ----------
    function canAct(f: Fighter): boolean { return (f.state == ST_IDLE || f.state == ST_JUMP) && !f.held }
    function throwable(o: Fighter): boolean {
        return grounded(o) && !o.inv && !o.held && (o.state == ST_IDLE ||          // never out of blockstun
            (o.state == ST_ATTACK && o.t < mvs(o, o.move, 0)))
    }
    // a special, if it has recharged (and, for a shot, none of this fighter's is still on screen)
    function special(f: Fighter, k: number): boolean {
        const m = k == 1 ? S1[f.def] : S2[f.def]
        if ((k == 1 ? f.cd1 : f.cd2) > 0) return false
        for (const s of shots) if (s.alive && s.owner == f && s.kind != 4) return false    // one shot of yours at a time
        if (k == 1) f.cd1 = SKILL_CD; else f.cd2 = SKILL_CD
        startMove(f, m)
        return true
    }
    function startMove(f: Fighter, m: number) {
        f.state = ST_ATTACK
        f.move = m
        f.t = 0
        f.hits = 0
        f.landed = false
        f.hitCd = 0
        f.grabT = 0
        f.dashT = 0
        f.invT = 0
        f.armor = mv(m, 8) & F_ARMOR ? 1 : 0
        if (m == M_RISE) { f.vy = -250; f.vx = f.face * 35 }
        else if (m == M_DIVE) { f.vy = -240; f.vx = f.face * 50 }
        else if (grounded(f)) f.vx = 0
    }
    function canUlt(f: Fighter): boolean { return f.meter >= 100 && !f.ultUsed }
    function startUlt(f: Fighter) {
        f.meter = 0
        f.ultUsed = true
        startMove(f, M_ULT)
        f.inv = true
        ultT = 1.3
        ultBy = f.side
        ultPar = false
        ultH = 9
        ev(3)
    }
    // parrying an ultimate: press AWAY (a fresh press) in the last 0.4 s of its cut-in, just
    // before it starts. Holding guard through it still blocks every hit, for no damage.
    let ultPar = false
    let ultH = 9
    function watchUltParry() {
        const a = ultBy == 2 ? p2 : p1
        const d = other(a)
        let h = 0
        if (d == p1) h = (controller.right.isPressed() ? 1 : 0) - (controller.left.isPressed() ? 1 : 0)
        else if (link) h = ((rHeld & 2) ? 1 : 0) - ((rHeld & 1) ? 1 : 0)
        else {                                                // the CPU reads it now and then
            if (ultH == 9 && ultT < 0.4) { ultH = 0; ultPar = Math.random() < 0.06 + cpuLv * 0.14 }
            return
        }
        if (ultT < 0.4 && h != 0 && h != ultH && h * (a.x - d.x) < 0) ultPar = true
        ultH = h
    }
    function ultParried() {
        const a = ultBy == 2 ? p2 : p1
        const d = other(a)
        ultPar = false
        a.state = ST_HIT; a.stun = 0.6; a.move = -1; a.inv = false; a.vx = 0
        d.parried = 0.5
        d.meter = Math.min(100, d.meter + 10)
        sparkX = d.x + d.face * 8; sparkY = d.y - 24; sparkT = 0.15
        ev(6)
    }
    function spawn(f: Fighter, kind: number, x: number, y: number, vx: number, vy: number, dmg: number, hits: number): Shot {
        for (const s of shots) if (!s.alive) {
            s.alive = true; s.owner = f; s.kind = kind; s.x = x; s.y = y; s.vx = vx; s.vy = vy
            s.dmg = dmg; s.hits = hits; s.t = 0; s.cd = 0
            return s
        }
        return null
    }
    function clampX(x: number): number { return Math.max(10, Math.min(ARENA - 10, x)) }

    // a parry: AWAY tapped just before the blow. No damage; a close attacker (ultimates
    // too) is left reeling. Returns true when the blow was parried.
    function parry(att: Fighter, tgt: Fighter, shot: boolean): boolean {
        if (tgt.parryT <= 0 || !grounded(tgt) || tgt.state == ST_DOWN || tgt.state == ST_KO) return false
        tgt.parryT = 0
        tgt.parried = 0.5
        tgt.held = false
        tgt.state = ST_IDLE
        tgt.stun = 0
        tgt.meter = Math.min(100, tgt.meter + 10)
        if (!shot && att.state == ST_ATTACK) {
            if (att.move == M_ULT) { att.inv = false; att.grabT = 0 }
            att.state = ST_HIT; att.stun = 0.45; att.move = -1; att.vx = -att.face * 60
        }
        sparkX = tgt.x + tgt.face * 8; sparkY = tgt.y - 24; sparkT = 0.15
        ev(6)
        return true
    }
    // a hit lands (or is blocked, parried, absorbed or countered)
    function applyHit(att: Fighter, tgt: Fighter, dmg: number, flags: number, stunMs: number, push: number, hx: number, hy: number, shot: boolean) {
        if (parry(att, tgt, shot)) return
        if (tgt.held && !att.held && att.grabT <= 0 && att.move != M_ULT) return
        sparkX = hx; sparkY = hy; sparkT = 0.12
        // a counter stance turns any close attack into a riposte
        if (!shot && tgt.state == ST_ATTACK && tgt.move == M_COUNTER && tgt.t >= mvs(tgt, M_COUNTER, 0) && tgt.t <= mvs(tgt, M_COUNTER, 0) + mvs(tgt, M_COUNTER, 1)) {
            tgt.face = att.x > tgt.x ? 1 : -1
            startMove(tgt, M_RIPOSTE)
            att.state = ST_HIT; att.stun = 0.45; att.move = -1; att.vx = 0
            ev(6)
            return
        }
        const srcX = shot ? hx : att.x
        const blocking = tgt.inH * (srcX - tgt.x) < 0 && (tgt.state == ST_IDLE || tgt.state == ST_BLOCK) && grounded(tgt) &&
            !((flags & F_LOW) && !tgt.crouch) && !((flags & F_AIR) && tgt.crouch) && !((flags & F_OVER) && tgt.crouch)
        if (blocking) {
            tgt.state = ST_BLOCK
            tgt.stun = 0.2
            tgt.vx = -tgt.face * push * 0.6
            tgt.face = srcX > tgt.x ? 1 : -1
            tgt.meter = Math.min(100, tgt.meter + 3)
            att.meter = Math.min(100, att.meter + 2)
            ev(1)
        } else if (tgt.armor > 0 && tgt.state == ST_ATTACK && !(flags & F_KD)) {
            tgt.armor--                                       // armour: hurt, but the charge goes on
            tgt.hp = Math.max(0, tgt.hp - Math.ceil(dmg / 2))
            tgt.flash = 0.1
            ev(1)
        } else {
            const scale = tgt.state == ST_HIT || tgt.state == ST_DOWN ? Math.max(0.5, 1 - att.combo * 0.1) : 1
            const d = Math.ceil(dmg * scale)
            tgt.hp = Math.max(0, tgt.hp - d)
            att.combo = att.comboT > 0 ? att.combo + 1 : 1
            att.comboT = 1.2
            att.meter = Math.min(100, att.meter + 8)
            tgt.meter = Math.min(100, tgt.meter + 6)
            tgt.flash = 0.1
            tgt.stun = stunMs / 1000
            tgt.armor = 0
            if (!tgt.held) {
                tgt.move = -1
                if ((flags & F_KD) || !grounded(tgt)) { tgt.state = ST_DOWN; tgt.vy = -150; tgt.vx = -tgt.face * push; tgt.stun = 0.9 }
                else { tgt.state = ST_HIT; tgt.vx = -tgt.face * push }
            }
            if (d >= 12) shake = 0.15
            ev(0)
        }
        // a fighter pinned to a wall (the stage's or the screen's): the attacker is pushed back instead
        if ((tgt.x <= wallLo() + 3 || tgt.x >= wallHi() - 3) && grounded(att) && !shot) att.vx = -att.face * Math.max(push, 60)
        if (tgt.hp <= 0) endRound(att)
    }

    // grabs: the target is held in front, then thrown
    function grab(f: Fighter, o: Fighter) {
        o.held = true
        o.state = ST_HIT
        o.stun = 9
        o.move = -1
        o.vx = 0; o.vy = 0
        f.grabT = 0.001
        f.landed = true
        ev(4)
    }
    function release(f: Fighter, o: Fighter, dmg: number) {
        o.held = false
        o.y = Math.min(o.y, FLOOR)
        applyHit(f, o, dmg, F_KD, 600, 120, o.x, o.y - 20, false)
        shake = 0.25
    }

    // close-range hit check for the move in progress
    function checkHit(f: Fighter, o: Fighter) {
        if (f.state != ST_ATTACK || f.grabT > 0) return
        const m = f.move
        if (m == M_ULT || mv(m, 12) == 0 || f.hits >= mv(m, 12) || f.hitCd > 0) return
        const st = mvs(f, m, 0)
        if (f.t < st || (!(mv(m, 8) & F_AIR) && f.t > st + mvs(f, m, 1))) return
        if (o.inv || o.state == ST_KO || (o.state == ST_DOWN && grounded(o))) return
        if (o.held) return
        const rc = reach(f.def, m)
        const ax0 = f.face > 0 ? f.x + mv(m, 4) : f.x - rc
        const ax1 = f.face > 0 ? f.x + rc : f.x - mv(m, 4)
        const ay0 = f.y + mv(m, 6)
        const ay1 = f.y + mv(m, 7)
        const top = o.crouch && o.state != ST_JUMP ? -26 : -40
        if (ax1 < o.x - 7 || ax0 > o.x + 7 || ay1 < o.y + top || ay0 > o.y) return
        if (mv(m, 8) & F_GRAB) {
            f.hits = 1
            if (throwable(o) || (m == M_CGRAB && grounded(o) && !o.inv && o.state != ST_DOWN)) grab(f, o)
            return
        }
        f.hits++
        f.landed = true
        f.hitCd = 0.13
        const hp0 = o.hp
        applyHit(f, o, mv(m, 3), mv(m, 8), mv(m, 9), mv(m, 10), (Math.max(ax0, o.x - 7) + Math.min(ax1, o.x + 7)) / 2, (ay0 + ay1) / 2, false)
        if (o.hp < hp0) {                                       // it landed, not blocked
            if (m == M_PULL) { o.x = clampX(f.x + f.face * 18); o.vx = 0 }           // dragged in
            if (m == M_DRAIN) f.hp = Math.min(MAXHP, f.hp + Math.idiv(hp0 - o.hp, 2))  // half of it heals NOX
        }
    }

    // a fighter guarding against an attacker at x (holding away, on the ground, free to)
    function guarding(o: Fighter, x: number): boolean {
        return o.inH * (x - o.x) < 0 && grounded(o) && (o.state == ST_IDLE || o.state == ST_BLOCK)
    }
    // a catch that meets a guard: blocked, and the attacker is left open
    function caught(f: Fighter, o: Fighter): boolean {
        if (!guarding(o, f.x)) return true
        o.state = ST_BLOCK; o.stun = 0.25; o.face = f.x > o.x ? 1 : -1
        f.state = ST_HIT; f.stun = 0.5; f.move = -1; f.inv = false; f.vx = 0
        sparkX = o.x + o.face * 8; sparkY = o.y - 24; sparkT = 0.12
        ev(1)
        return false
    }

    // ---------- the scripted ultimates ----------
    function stepUlt(f: Fighter, o: Fighter, dt: number) {
        const u = UT[f.def]
        const t = f.t
        let done = 1.0
        if (u == 0) {                                          // beam
            if (t >= 0.12 && f.hits == 0) { f.hits = 1; spawn(f, 4, f.x + f.face * 12, f.y - 26, 0, 0, 5, 6); shake = 0.3 }
            done = 1.1
        } else if (u == 1) {                                   // rush: dash in, a storm of blows
            if (f.grabT <= 0) {
                f.vx = t < 0.5 ? f.face * 240 : 0
                if (t < 0.5 && Math.abs(o.x - f.x) < 22 && Math.abs(o.y - f.y) < 30 && !o.inv && o.state != ST_KO) {
                    if (parry(f, o, false) || !caught(f, o)) return
                    o.held = true; o.state = ST_HIT; o.stun = 9; o.vx = 0; o.vy = 0; f.grabT = 0.001; f.vx = 0
                }
                done = 0.9
            } else {
                f.grabT += dt
                o.x = clampX(f.x + f.face * 16); o.y = FLOOR
                const n = Math.floor(f.grabT / 0.12)
                if (n > f.hits && f.hits < 7) {
                    f.hits++
                    if (f.hits < 7) applyHit(f, o, 3, 0, 300, 0, o.x, o.y - 24 + (f.hits % 2) * 10, false)
                    else release(f, o, 12)
                }
                done = f.hits >= 7 ? t : 9
                if (f.hits >= 7 && f.grabT > 1.15) done = 0
            }
        } else if (u == 2) {                                   // grab: leap, catch, slam
            if (f.grabT <= 0) {
                f.vx = t < 0.35 ? f.face * 170 : 0
                if (t < 0.35 && Math.abs(o.x - f.x) < 22 && grounded(o) && !o.inv && o.state != ST_KO) {
                    if (parry(f, o, false) || !caught(f, o)) return
                    o.held = true; o.state = ST_HIT; o.stun = 9; o.move = -1; f.grabT = 0.001; f.vx = 0; f.vy = -300
                    ev(4)
                }
                done = 0.8
            } else {
                f.grabT += dt
                o.x = clampX(f.x + f.face * 8); o.y = f.y - 22
                if (f.grabT > 0.2 && grounded(f) && f.hits == 0) { f.hits = 1; o.y = FLOOR; release(f, o, 28); shake = 0.4 }
                done = f.hits ? 0 : 9
                if (f.hits && f.grabT > 0.7) done = 0
            }
        } else if (u == 3) {                                   // rain from the sky
            const n = Math.floor(t / 0.16)
            if (t > 0.1 && n > f.hits && f.hits < 6) {
                f.hits++
                spawn(f, 5, clampX(f.x + f.face * (24 + f.hits * 14)), -12, 0, 170, 6, 1)     // marches forward: it can be outrun
            }
            done = 1.4
        } else if (u == 4) {                                   // quake across the whole stage
            if (t >= 0.3 && f.hits == 0) { f.hits = 1; spawn(f, 7, f.x, FLOOR, 0, 0, 28, 1); shake = 0.6 }
            done = 1.0
        } else if (u == 6) {                                   // inferno: two fire waves roll out along the floor
            if (t >= 0.25 && f.hits == 0) {
                f.hits = 1
                spawn(f, 11, f.x + 10, FLOOR - 4, 130, 0, 14, 1); spawn(f, 11, f.x - 10, FLOOR - 4, -130, 0, 14, 1)
                shake = 0.3; ev(4)
            }
            done = 1.0
        } else if (u == 7) {                                   // black hole ahead: it pulls, then grinds
            if (t >= 0.2 && f.hits == 0) { f.hits = 1; spawn(f, 12, clampX(f.x + f.face * 56), FLOOR - 22, 0, 0, 5, 6); ev(5) }
            done = 0.8
        } else if (u == 8) {                                   // soul reap: a slow scythe that drains
            if (t >= 0.2 && f.hits == 0) { f.hits = 1; spawn(f, 13, f.x + f.face * 16, FLOOR - 16, f.face * 95, 0, 11, 3); ev(5) }
            done = 0.8
        } else if (u == 9) {                                   // thousand cuts: dash through, then the cuts land
            if (f.grabT <= 0) {
                f.inv = true
                f.vx = t < 0.35 ? f.face * 300 : 0
                if (t < 0.35 && Math.abs(o.x - f.x) < 10 && Math.abs(o.y - f.y) < 30 && !o.inv && o.state != ST_KO) {
                    if (parry(f, o, false) || !caught(f, o)) return
                    o.held = true; o.state = ST_HIT; o.stun = 9; o.vx = 0; o.vy = 0; f.grabT = 0.001
                }
                done = 0.9
            } else {
                f.grabT += dt
                f.vx = f.grabT < 0.2 ? f.face * 300 : 0                 // passes on through...
                if (f.grabT >= 0.2) f.face = o.x > f.x ? 1 : -1        // ...and turns
                const n = Math.floor((f.grabT - 0.45) / 0.1)
                if (n >= 0 && n > f.hits - 1 && f.hits < 7) {
                    f.hits++
                    if (f.hits < 7) applyHit(f, o, 3, 0, 300, 0, o.x, o.y - 24 + randint(-6, 6), false)
                    else { o.held = false; applyHit(f, o, 12, F_KD, 600, 100, o.x, o.y - 20, false); shake = 0.3 }
                    ev(7)
                }
                done = f.hits >= 7 && f.grabT > 1.4 ? 0 : 9
            }
        } else {                                               // shadow clones: four slashes from all sides
            f.inv = true
            const n = Math.floor(t / 0.22)
            if (n > f.hits && f.hits < 5 && !o.inv && o.state != ST_KO) {
                f.hits++
                const sideX = f.hits % 2 ? 1 : -1
                f.x = clampX(o.x + sideX * 20); f.face = o.x > f.x ? 1 : -1
                if (grounded(o)) {
                    if (parry(f, o, false)) { f.state = ST_HIT; return }
                    if (guarding(o, f.x)) applyHit(f, o, 4, 0, 300, 0, o.x, o.y - 22, false)                 // each slash can be guarded
                    else if (f.hits < 5) { o.held = true; o.state = ST_HIT; o.stun = 9; applyHit(f, o, 4, 0, 300, 0, o.x, o.y - 22, false) }
                    else { o.held = false; applyHit(f, o, 14, F_KD, 600, 100, o.x, o.y - 22, false) }
                    ev(7)
                }
            }
            done = 1.3
        }
        if (t >= done || done == 0) {
            f.state = grounded(f) ? ST_IDLE : ST_JUMP
            f.move = -1
            f.inv = false
            if (o.held && rstate == 1) { o.held = false; o.state = ST_IDLE; o.stun = 0 }
        }
    }

    // ---------- physics / state ----------
    function stepFighter(f: Fighter, o: Fighter, dt: number) {
        if (f.flash > 0) f.flash -= dt
        if (f.cd1 > 0) f.cd1 -= dt
        if (f.cd2 > 0) f.cd2 -= dt
        if (f.hitCd > 0) f.hitCd -= dt
        if (f.parryT > 0) f.parryT -= dt
        if (f.parryCd > 0) f.parryCd -= dt
        if (f.parried > 0) f.parried -= dt
        if (f.comboT > 0) { f.comboT -= dt; if (f.comboT <= 0) f.combo = 0 }
        f.disp += (f.hp - f.disp) * Math.min(1, dt * 2)
        if (f.held) {                                         // the grabber moves this one...
            if (o.state == ST_ATTACK && (o.grabT > 0 || o.move == M_ULT)) return
            f.held = false; f.state = ST_DOWN; f.stun = 0.4; f.vy = -100                // ...unless it let go
        }
        const onGround = grounded(f)
        if (f.state == ST_IDLE && onGround) {
            f.face = o.x > f.x ? 1 : -1
            if (f.invT > 0) { f.invT -= dt; f.inv = true } else f.inv = false
            const sp = f.inDir > 0 ? 52 : 42
            if (f.dashT > 0) { f.dashT -= dt; f.vx = f.face * (f.dashT > 0.08 ? 230 : 120) }      // a burst, then a brake
            else f.vx = f.crouch || (f.back && threatened(f, o)) ? 0 : f.inDir * f.face * sp     // guarding: hold still
            if (f.inDir != 0 && !f.crouch) f.walkT += dt
        } else if (f.state == ST_HIT || f.state == ST_BLOCK) {
            f.stun -= dt
            f.vx *= 0.85
            if (f.stun <= 0) f.state = ST_IDLE
        } else if (f.state == ST_DOWN) {
            f.stun -= dt
            if (onGround) f.vx *= 0.8
            if (f.stun <= 0 && onGround) { f.state = ST_IDLE; f.invT = 0.3 }     // a moment of safety on wake-up
        } else if (f.state == ST_ATTACK) {
            f.t += dt
            const m = f.move
            if (m == M_ULT) stepUlt(f, o, dt)
            else {
                const st = mvs(f, m, 0)
                const ac = mvs(f, m, 1)
                const vxm = mv(m, 11)
                f.inv = (mv(m, 8) & F_INV) > 0 && f.t < (m == M_RISE ? 0.15 : st + ac)
                if (vxm != 0 && m != M_RISE) {
                    if (f.t >= st && f.t < st + ac) f.vx = f.face * vxm
                    else if (onGround) f.vx *= 0.7
                }
                // shots
                if (f.t >= st && f.hits == 0) {
                    let sh: Shot = null
                    if (m == M_PROJ) sh = spawn(f, 0, f.x + f.face * 14, f.y - 26, f.face * 150, 0, 10, 1)           // wind slash: fast
                    else if (m == M_ORB) sh = spawn(f, 2, f.x + f.face * 14, f.y - 26, f.face * 80, f.y - 26, 10, 1) // onibi: slow, weaving
                    else if (m == M_WALL) sh = spawn(f, 9, clampX(f.x + f.face * 34), FLOOR, 0, 0, 9, 1)             // fire wall
                    else if (m == M_LOB) sh = spawn(f, 10, f.x + f.face * 10, f.y - 34, f.face * 95, -230, 12, 1)    // void lob
                    else if (m == M_KUNAI) sh = spawn(f, 1, f.x + f.face * 12, f.y - 9, f.face * 200, 0, 7, 1)       // kunai: low
                    if (sh) { f.hits = 1; ev(5) }
                }
                if (m == M_DIVE && f.t >= 0.22 && f.vy < 260) { f.vx = f.face * 210; f.vy = 260 }      // the dive
                if (m == M_IAI) f.inv = f.t >= st && f.t < st + ac                                    // cuts through
                if (m == M_SLAM && f.t >= st && f.hits == 0) { f.hits = 1; spawn(f, 3, f.x + f.face * 12, FLOOR - 4, f.face * 115, 0, 10, 1); shake = 0.2; ev(4) }
                if (m == M_PILLAR && f.t >= st && f.hits == 0) { f.hits = 1; spawn(f, 6, clampX(f.x + f.face * 56), FLOOR, 0, 0, 12, 1); ev(5) }   // a set distance: never follows
                if (m == M_VANISH && f.t >= 0.25 && f.hits == 0) {
                    f.hits = 1
                    f.x = clampX(o.x + (f.x < o.x ? 24 : -24))
                    f.face = o.x > f.x ? 1 : -1
                    ev(7)
                }
                // a grab in progress
                if (f.grabT > 0) {
                    f.grabT += dt
                    o.x = clampX(f.x + f.face * (m == M_CGRAB ? 14 : 12)); o.y = FLOOR - (f.grabT > 0.15 ? 8 : 0)
                    if (f.grabT > 0.35 && o.held) {
                        f.face = -f.face                                        // swing them over
                        o.x = clampX(f.x + f.face * 14)
                        release(f, o, m == M_CGRAB ? mv(M_CGRAB, 3) : mv(M_THROW, 3))
                    }
                }
                if (mv(m, 8) & F_AIR) {
                    if (onGround && f.t > 0.05) {
                        f.move = -1
                        if (m == M_DIVE) { f.state = ST_HIT; f.stun = 0.2; f.vx = 0 }        // a dive lands hard: punishable
                        else f.state = ST_IDLE
                    }
                }
                else if (f.t >= st + ac + mvs(f, m, 2) && (f.grabT <= 0 || !o.held) && (onGround || m != M_RISE)) {     // a throw ends only once thrown
                    f.state = onGround ? ST_IDLE : ST_JUMP
                    f.move = -1
                    f.inv = false
                }
                if (onGround && m < 4) f.vx *= 0.8
            }
        } else if (f.state == ST_KO || f.state == ST_WIN) {
            if (onGround) f.vx *= 0.8
        } else if (f.state == ST_JUMP && onGround && f.vy >= 0) {
            f.state = ST_IDLE
        }
        if (!onGround || f.vy < 0) {
            f.vy += 820 * dt
            f.y += f.vy * dt
            if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; if (f.state == ST_JUMP) f.state = ST_IDLE }
        }
        f.x += f.vx * dt
        // the walls of the stage, and of the screen: the fighters always stay in view
        f.x = Math.max(wallLo(), Math.min(wallHi(), f.x))
    }
    // the walls a fighter can't pass: the stage's ends, or the screen's edges (both stay in view)
    function camGoal(): number { return Math.max(0, Math.min(ARENA - 160, (p1.x + p2.x) / 2 - 80)) }
    function wallLo(): number { return Math.max(10, camGoal() + 8) }
    function wallHi(): number { return Math.min(ARENA - 10, camGoal() + 152) }
    // an attack or a shot is on its way: holding away guards on the spot instead of walking off
    function threatened(f: Fighter, o: Fighter): boolean {
        if (o.state == ST_ATTACK && Math.abs(o.x - f.x) < 70) return true
        for (const s of shots) if (s.alive && s.owner == o && Math.abs(s.x - f.x) < 60) return true
        return false
    }

    function passing(f: Fighter): boolean { return f.state == ST_ATTACK && (f.move == M_IAI || (f.move == M_ULT && UT[f.def] == 9)) }
    function separate() {
        if (p1.held || p2.held || passing(p1) || passing(p2)) return
        const d = p2.x - p1.x
        if (Math.abs(d) < 16 && Math.abs(p1.y - p2.y) < 30) {
            const push = (16 - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1)
            p1.x = clampX(p1.x - push)
            p2.x = clampX(p2.x + push)
        }
    }

    // ---------- shots ----------
    // thrown shots (they clash with each other): wind slash, kunai, onibi, void lob
    function missile(k: number): boolean { return k == 0 || k == 1 || k == 2 || k == 10 }
    function stepShots(dt: number) {
        for (const s of shots) {
            if (!s.alive) continue
            s.t += dt
            if (s.cd > 0) s.cd -= dt
            const o = other(s.owner)
            const canHit = rstate == 1 && !o.inv && o.state != ST_KO && !(o.state == ST_DOWN && grounded(o))
            if (s.kind == 4) {                                       // beam: many hits along its length
                s.x = s.owner.x + s.owner.face * 12
                const inFront = s.owner.face > 0 ? o.x > s.x - 4 : o.x < s.x + 4
                if (canHit && inFront && s.cd <= 0 && s.hits > 0 && o.y > s.y - 8 && o.y - 40 < s.y + 8) {
                    if (parry(s.owner, o, true)) { s.alive = false; continue }
                    s.hits--; s.cd = 0.11
                    applyHit(s.owner, o, s.dmg, s.hits == 0 ? F_KD : 0, 300, s.hits == 0 ? 120 : 10, o.x, s.y, true)
                }
                for (const x of shots) if (x.alive && x.owner != s.owner && missile(x.kind)) x.alive = false
                if (s.t > 0.85) s.alive = false
                continue
            }
            if (s.kind == 6) {                                       // ice pillar: rises where the foe stood
                if (canHit && s.hits > 0 && s.t > 0.15 && s.t < 0.5 && Math.abs(o.x - s.x) < 11) {
                    s.hits = 0
                    applyHit(s.owner, o, s.dmg, F_KD, 500, 30, s.x, o.y - 20, true)
                }
                if (s.t > 0.65) s.alive = false
                continue
            }
            if (s.kind == 7) {                                       // quake: every grounded foe
                if (canHit && s.hits > 0 && s.t > 0.05 && grounded(o)) {
                    s.hits = 0
                    applyHit(s.owner, o, s.dmg, F_LOW | F_KD, 600, 90, o.x, FLOOR - 4, true)
                }
                if (s.t > 0.6) s.alive = false
                continue
            }
            if (s.kind == 9) {                                       // fire wall: stands, burns, stops shots
                for (const x of shots) if (x.alive && x.owner != s.owner && missile(x.kind) && Math.abs(x.x - s.x) < 9) { x.alive = false; sparkX = x.x; sparkY = x.y; sparkT = 0.1 }
                if (canHit && s.hits > 0 && Math.abs(o.x - s.x) < 9 && o.y > FLOOR - 34) { s.hits = 0; applyHit(s.owner, o, s.dmg, F_KD, 400, 80, s.x, o.y - 18, true) }
                if (s.t > 1.4) s.alive = false
                continue
            }
            if (s.kind == 12) {                                      // black hole: pulls, then grinds
                if (canHit && grounded(o) && !o.held) o.x = clampX(o.x + (s.x > o.x ? 42 : -42) * dt)
                if (canHit && s.cd <= 0 && s.hits > 0 && Math.abs(o.x - s.x) < 14) {
                    s.hits--; s.cd = 0.2
                    applyHit(s.owner, o, s.dmg, s.hits == 0 ? F_KD : 0, 300, s.hits == 0 ? 100 : 0, s.x, o.y - 20, true)
                }
                if (s.t > 1.4) s.alive = false
                continue
            }
            s.x += s.vx * dt
            if (s.kind == 2) s.y = s.vy + Math.sin(s.t * 7) * 9         // onibi weaves (vy holds its height)
            else {
                if (s.kind == 10) s.vy += 520 * dt                    // void lob: an arc
                s.y += s.vy * dt
            }
            if (s.kind == 5 && s.y >= FLOOR - 2) { s.alive = false; sparkX = s.x; sparkY = FLOOR - 2; sparkT = 0.1; continue }
            if (s.kind == 10 && s.y >= FLOOR - 4) {                   // the lob bursts where it lands
                s.alive = false; sparkX = s.x; sparkY = FLOOR - 6; sparkT = 0.15
                if (canHit && Math.abs(o.x - s.x) < 16 && grounded(o)) applyHit(s.owner, o, s.dmg, 0, 320, 70, s.x, FLOOR - 10, true)
                continue
            }
            if (s.x < -16 || s.x > ARENA + 16) { s.alive = false; continue }
            // shots cancel each other; the onibi wins against smaller ones
            if (missile(s.kind)) for (const x of shots) {
                if (x != s && x.alive && missile(x.kind) && x.owner != s.owner && Math.abs(x.x - s.x) < 8 && Math.abs(x.y - s.y) < 12) {
                    const sBig = s.kind == 2
                    const xBig = x.kind == 2
                    x.alive = xBig && !sBig
                    s.alive = sBig && !xBig
                    sparkX = s.x; sparkY = s.y; sparkT = 0.15
                }
            }
            if (!s.alive || !canHit) continue
            if (s.kind == 13) {                                      // soul reap: a slow scythe, three hits, drains
                if (s.cd <= 0 && s.hits > 0 && Math.abs(o.x - s.x) < 12 && o.y > FLOOR - 30) {
                    s.hits--; s.cd = 0.25
                    const hp0 = o.hp
                    applyHit(s.owner, o, s.dmg, s.hits == 0 ? F_KD : 0, 300, s.hits == 0 ? 100 : 20, s.x, o.y - 16, true)
                    s.owner.hp = Math.min(MAXHP, s.owner.hp + Math.idiv(hp0 - o.hp, 2))
                }
                continue
            }
            const r = s.kind == 2 ? 12 : 10
            let hit = Math.abs(o.x - s.x) < r
            if (s.kind == 3 || s.kind == 11) hit = hit && grounded(o)     // waves run along the floor: jump them
            else if (s.kind == 5) hit = hit && s.y > o.y - 38 && s.y < o.y
            else hit = hit && s.y > o.y - (o.crouch ? 26 : 40) && s.y < o.y + 2
            if (hit) {
                s.alive = false
                applyHit(s.owner, o, s.dmg, s.kind == 3 || s.kind == 1 ? F_LOW : (s.kind == 11 ? F_KD : 0), s.kind == 2 ? 420 : 300, 60, s.x, s.y, true)
            }
        }
    }

    // ---------- input ----------
    // one fighter's buttons this frame: held directions plus fresh presses
    function doInput(f: Fighter, l: boolean, r: boolean, dn: boolean, aE: boolean, bE: boolean, upE: boolean, dt: number) {
        const h = (r ? 1 : 0) - (l ? 1 : 0)
        const fwd = h * f.face
        const o = other(f)
        f.inH = h
        const away = h * (o.x - f.x) < 0                       // away from the foe, wherever they are
        if (f.tapT > 0) f.tapT -= dt
        let dash = 0
        if (h != 0 && f.lastH != h) {                         // a fresh tap: twice in a row dashes
            if (away && f.parryCd <= 0) { f.parryT = 0.15; f.parryCd = 0.45 }      // and away: a parry
            if (f.tapT > 0 && f.tapDir == h) dash = fwd
            f.tapDir = h
            f.tapT = 0.25
        }
        f.lastH = h
        f.inDir = fwd
        f.back = away
        f.crouch = dn && f.state != ST_JUMP && grounded(f)
        if (rstate != 1 || ultT > 0 || f.held) return
        if (dash != 0 && f.state == ST_IDLE && grounded(f) && !f.crouch) {
            if (dash > 0) f.dashT = 0.26
            else startMove(f, M_STEP)
            ev(7)
        }
        // combo: a move that connected cancels into the next link of the chain
        if (f.state == ST_ATTACK && f.landed && f.move <= M_LOWP && f.chain < 3 && (aE || bE)) {
            f.chain++
            const c = CHAIN[f.chain]
            if (!aE) startMove(f, M_SWEEP)
            else if (c >= 0) startMove(f, c)
            else if (!special(f, 1)) return                     // the chain's last link needs special 1 ready
            if (bE) f.chain = 3
            return
        }
        if (!canAct(f)) return
        const air = !grounded(f)
        f.chain = 0
        if (aE) {
            if (!air && fwd > 0 && special(f, 1)) return
            if (!air && fwd < 0 && special(f, 2)) return
            startMove(f, air ? M_AIRP : (f.crouch ? M_LOWP : M_JAB))       // a special still recharging: a jab
        } else if (bE) {
            if (!air && fwd > 0 && canUlt(f)) startUlt(f)
            else if (!air && fwd > 0 && Math.abs(o.x - f.x) < 24 && throwable(o)) startMove(f, M_THROW)
            else if (!air && fwd > 0) startMove(f, M_FKICK)
            else startMove(f, air ? M_AIRK : (f.crouch ? M_SWEEP : M_KICK))
        } else if (upE && !air && f.state == ST_IDLE) {
            f.state = ST_JUMP
            f.vy = -270
            f.vx = fwd * f.face * 65
        }
    }

    // ---------- CPU ----------
    function ultRange(f: Fighter, dx: number): boolean {
        const u = UT[f.def]
        return u == 0 || u == 4 || u == 5 || u == 8 || (u == 3 && dx > 30 && dx < 120) || (u == 7 && dx > 40 && dx < 120) ||
            ((u == 1 || u == 6 || u == 9) && dx < 95) || (u == 2 && dx < 50)
    }
    // the CPU's special k (1 or 2) when the distance suits it
    function cpuSpecial(f: Fighter, k: number, dx: number): boolean {
        const m = k == 1 ? S1[f.def] : S2[f.def]
        if (m == M_COUNTER || dx < SRMIN[m] || dx > SRMAX[m]) return false
        return special(f, k)
    }
    function cpuThink(f: Fighter, o: Fighter, dt: number) {
        const lv = cpuLv
        f.aiT -= dt
        if (f.aiHold > 0) f.aiHold -= dt
        else { f.back = false; f.crouch = false }
        f.inH = f.back ? (o.x > f.x ? -1 : 1) : 0
        if (rstate != 1 || ultT > 0 || f.held || !canAct(f) || !grounded(f)) { if (f.state != ST_IDLE) f.inDir = 0; return }
        const dx = Math.abs(o.x - f.x)
        let threat = o.state == ST_ATTACK && o.move != M_COUNTER && o.move != M_STEP && o.t < mvs(o, o.move, 0) + mvs(o, o.move, 1) + 0.05 && dx < 50
        let low = threat && (mv(o.move, 8) & F_LOW) > 0
        for (const s of shots) if (s.alive && s.owner == o && Math.abs(s.x - f.x) < 50) { threat = true; low = low || s.kind == 1 || s.kind == 3 || s.kind == 7 || s.kind == 11 }
        if (threat && lv == 2 && f.parryCd <= 0 && Math.random() < 0.05) { f.parryT = 0.15; f.parryCd = 0.45 }
        if (threat && Math.random() < (0.18 + lv * 0.2) * dt * 12) {
            f.back = true
            f.crouch = low
            f.inDir = 0
            f.inH = o.x > f.x ? -1 : 1
            f.aiHold = 0.35
            return
        }
        if (f.aiT > 0) return
        f.aiT = 0.36 - lv * 0.09 + Math.random() * 0.15
        f.inDir = 0
        const r = Math.random()
        const s2 = S2[f.def]
        if (canUlt(f) && r < 0.35 + lv * 0.15 && ultRange(f, dx)) { startUlt(f); return }
        if (o.state == ST_JUMP && dx < 56 && r < 0.2 + lv * 0.12 && s2 == M_RISE && special(f, 2)) return
        if (s2 == M_COUNTER && o.state == ST_ATTACK && dx < 40 && r < 0.1 + lv * 0.1 && special(f, 2)) return
        if (dx < 22 && r < 0.12 + lv * 0.06 && throwable(o)) { startMove(f, M_THROW); return }
        // a special now and then, when the distance suits it (each recharges anyway)
        if (r < 0.22 + lv * 0.06 && (cpuSpecial(f, r < 0.11 ? 1 : 2, dx) || cpuSpecial(f, r < 0.11 ? 2 : 1, dx))) return
        if (dx > 70) {
            f.inDir = 1; if (r < 0.45 + lv * 0.1) f.dashT = 0.26
        } else if (dx > 30) {
            if (r < 0.34) { f.state = ST_JUMP; f.vy = -270; f.vx = f.face * 65 }
            else if (r < 0.75) f.inDir = 1
            else if (r < 0.85) startMove(f, M_FKICK)
        } else {
            if (r < 0.34) startMove(f, M_JAB)
            else if (r < 0.48) startMove(f, M_KICK)
            else if (r < 0.58) { f.crouch = true; f.aiHold = 0.2; startMove(f, M_LOWP) }
            else if (r < 0.68) { f.crouch = true; f.aiHold = 0.3; startMove(f, M_SWEEP) }
            else if (r < 0.88) f.inDir = -1
            else { f.back = true; f.aiHold = 0.4 }
        }
    }
