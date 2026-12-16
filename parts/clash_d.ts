
    // ---------- fighters: frames from the sprite sheets ----------
    let ox = 0
    const MAP_P2 = hex`0001020304050307020a0a0b0c0d0e0f`      // PLAYER 2: the blue outfit (light, mid, dark) turns red
    const MAP_WHITE = hex`00010101010101010101010101010101`   // a hit flash
    // a fighter's frame as drawn: facing, team colour, hit flash and a 1-pixel outline so it
    // stands out from the stage (black; on a dark stage, the team's colour). Painted onto its
    // side's own image (made once); f.cw x f.chh is the part in use.
    const slotImg: Image[] = []
    let silImg: Image = null                                 // scratch: the frame's silhouette
    const silMap = Buffer.create(16)
    function frameImg(f: Fighter, idx: number, white: boolean): Image {
        const key = idx * 8 + (f.face < 0 ? 4 : 0) + (white ? 2 : 0) + (f.side - 1)
        const img = slotImg[f.side - 1]
        if (f.ck == key && f.cimg == img) return img
        const fr = frameOf(f.def, idx)
        const w = fr.width
        const h = fr.height
        if (f.face < 0) fr.flipX()
        if (white) fr.mapRect(0, 0, w, h, MAP_WHITE)
        else if (f.side == 2) fr.mapRect(0, 0, w, h, MAP_P2)
        // the outline: the team's dark shade (on a dark stage, its light shade)
        silMap.fill(ST_DARK[stage] ? (f.side == 2 ? 2 : 8) : (f.side == 2 ? 3 : 6))
        silMap[0] = 0
        silImg.fill(0)
        silImg.drawTransparentImage(fr, 0, 0)
        silImg.mapRect(0, 0, w, h, silMap)
        img.fill(0)
        img.drawTransparentImage(silImg, 0, 1)
        img.drawTransparentImage(silImg, 2, 1)
        img.drawTransparentImage(silImg, 1, 0)
        img.drawTransparentImage(silImg, 1, 2)
        img.drawTransparentImage(fr, 1, 1)
        f.cw = w + 2
        f.chh = h + 2
        f.ck = key
        f.cimg = img
        return img
    }
    function fanim(d: number, a: number): number {
        const o = (d * 10 + a) * 4
        return FAN[o] == 255 ? (d * 10 + 4) * 4 : o                  // a missing attack: attack 1
    }
    // which frame a fighter shows now
    function pickFrame(f: Fighter): number {
        const d = f.def
        const m = f.state == ST_ATTACK ? f.move : -1
        let a = 0
        let k = 0
        const ms = control.millis()
        if (f.state == ST_KO || f.state == ST_DOWN) {
            a = 9
            const o = fanim(d, 9)
            if (f.y < FLOOR - 2 || f.vy != 0) k = 0
            else k = FAN[o + 1] - 1
            return FAN[o] + k
        }
        if (f.state == ST_HIT || f.held) { a = 8; k = f.stun > 0.25 ? 1 : 0 }
        else if (f.state == ST_BLOCK) { a = 8; k = 0 }
        else if (m == M_ULT) {
            const u = UT[d]
            if (u == 0) { a = 4; k = FAN[fanim(d, 4) + 2] }
            else if (u == 1 || u == 5) { a = Math.idiv(ms, 140) % 2 ? 5 : 4; k = Math.idiv(ms, 70) % 4 }
            else if (u == 4) { a = 6; k = Math.min(4, Math.floor(f.t / 0.08)) }
            else { a = 5; k = f.t < 0.2 ? 0 : 1 }
        } else if (m == M_COUNTER) { a = 0; k = 0 }
        else if (m >= 0) {
            // the animation is fitted to the move's own timing: its furthest-reaching frame
            // shows exactly while the move is active
            a = animOf(d, m)
            if (a < 0) a = 0
            const o0 = fanim(d, a)
            const n0 = FAN[o0 + 1]
            const best = Math.min(n0 - 1, FAN[o0 + 2])
            const st = mvs(f, m, 0)
            const ac = mvs(f, m, 1)
            if (f.t < st) k = Math.floor(f.t / st * best)
            else if (f.t < st + ac) k = best
            else k = best + 1 + Math.floor((f.t - st - ac) / Math.max(0.05, mvs(f, m, 2)) * (n0 - 1 - best))
            if (m == M_THROW || m == M_CGRAB) k = f.grabT > 0.3 ? n0 - 1 : 0
        } else if (f.y < FLOOR - 1) { a = f.vy < 0 ? 2 : 3 }
        else if (f.state == ST_IDLE && (f.inDir != 0 || f.dashT > 0) && !f.crouch) { a = 1; k = f.dashT > 0 ? Math.idiv(ms, 55) : Math.floor(f.walkT * 10) }
        else { a = 0; k = Math.idiv(ms, 140) }
        const o = fanim(d, a)
        const n = FAN[o + 1]
        if (a == 0 || a == 1) k = k % n
        else k = Math.min(n - 1, Math.max(0, k))
        return FAN[o] + k
    }
    function drawFighter(t: Image, f: Fighter) {
        const m = f.state == ST_ATTACK ? f.move : -1
        if (f.inv && (m == M_VANISH || (m == M_ULT && UT[f.def] == 5)) && Math.idiv(control.millis(), 60) % 3 != 0) return
        t.fillRect(Math.floor(f.x) - 10 + ox, FLOOR, 20, 2, 15)          // the shadow the feet stand on
        t.fillRect(Math.floor(f.x) - 7 + ox, FLOOR + 2, 14, 1, 15)
        if (f.dashT > 0 && grounded(f)) {                                   // dash: dust kicked up behind
            const dx = Math.floor(f.x) + ox - f.face * 12
            const k = Math.idiv(control.millis(), 50) % 3
            t.fillRect(dx - f.face * k * 3, FLOOR - 3 - k, 3, 3, 12)
            t.fillRect(dx - f.face * (k * 3 + 6), FLOOR - 2, 2, 2, 12)
        }
        let idx = pickFrame(f)
        if (!(idx >= 0 && idx < FR.length)) idx = FAN[f.def * 40]
        const im = frameImg(f, idx, f.flash > 0)
        const axo = FAX[idx] - 128 + 1                                    // +1: the outline
        const fy = FAY[idx] + 1
        const x = Math.floor(f.x) + ox - (f.face > 0 ? axo : f.cw - axo)
        const squash = (f.crouch && f.state != ST_JUMP && f.y >= FLOOR - 1 && m < 0) || m == M_LOWP || m == M_SWEEP
        if (squash) {
            const h2 = Math.floor(f.chh * 3 / 4)
            t.blit(x, Math.floor(f.y) + 1 - Math.floor(fy * 3 / 4), f.cw, h2, im, 0, 0, f.cw, f.chh, true, false)
        } else t.drawTransparentImage(im, x, Math.floor(f.y) + 1 - fy)
        if (m == M_COUNTER && Math.idiv(control.millis(), 80) % 2 == 0) {     // the stance glows
            const gx = Math.floor(f.x) + ox + f.face * 10
            t.drawLine(gx, Math.floor(f.y) - 40, gx, Math.floor(f.y) - 4, 5)
        }
        if (f.parried > 0) {                                                // a parry: a gold ring
            const r = Math.floor((0.5 - f.parried) * 40) + 6
            t.drawCircle(Math.floor(f.x) + ox, Math.floor(f.y) - 22, r, 5)
        }
        if (f.state == ST_BLOCK) {                                          // a guard spark
            const gx = Math.floor(f.x) + ox + f.face * 9
            t.drawLine(gx, Math.floor(f.y) - 34, gx, Math.floor(f.y) - 12, 1)
        }
    }

    // the select screen's tiles: each fighter's head and shoulders
    const tiles: Image[] = []                                // made by allocPictures

    // the big pictures: select screen and ultimate cut-in
    function portrait(d: number, sd: number): Image {
        const k = sd - 1
        const im = portraits[k]
        if (portFor[k] == d) return im
        im.fill(0)
        const cm = sd == 2 ? MAP_P2 : null
        if (PORT[d].length > 0) {
            unpackInto(PORT[d], null, 0, RAW, 0)
            paintRaw(im, 0, 0, false, cm, 0, false)
        } else {                                                 // no picture: the idle frame at 2x
            frameRaw(d, key1(d))
            paintRaw(im, 24 - HEADX[d] * 2, 6 - HEADY[d] * 2, false, cm, 0, true)
        }
        portFor[k] = d
        return im
    }

    // ---------- the fight ----------
    function drawShot(t: Image, s: Shot) {
        const c = pcol(s.owner.side)
        const x = Math.floor(s.x) + ox
        const y = Math.floor(s.y)
        const dir = s.owner.face
        if (s.kind == 0) {
            t.fillCircle(x - dir * 5, y, 2, c); t.fillCircle(x - dir * 8, y, 1, c)
            t.fillCircle(x, y, 4, c); t.fillCircle(x, y, 2, 1)
        } else if (s.kind == 1) {
            const a = Math.idiv(control.millis(), 60) % 2
            if (a) { t.drawLine(x - 3, y, x + 3, y, c); t.drawLine(x, y - 3, x, y + 3, c) }
            else { t.drawLine(x - 2, y - 2, x + 2, y + 2, c); t.drawLine(x - 2, y + 2, x + 2, y - 2, c) }
            t.setPixel(x, y, 1)
        } else if (s.kind == 2) {
            t.fillCircle(x, y, 7, 15); t.fillCircle(x, y, 6, c); t.fillCircle(x, y, 3, 1)
            t.setPixel(x - 4 + Math.idiv(control.millis(), 50) % 9, y - 5, 1)
        } else if (s.kind == 3) {
            for (let k = 0; k < 4; k++) {
                const h = 4 + ((k + Math.idiv(control.millis(), 60)) % 3) * 2
                t.fillRect(x - 6 + k * 3, FLOOR - h, 2, h, k % 2 ? 5 : c)
            }
        } else if (s.kind == 4) {
            const x0 = dir > 0 ? x : 0
            const x1 = dir > 0 ? 160 : x
            const fl = Math.idiv(control.millis(), 40) % 2
            t.fillRect(x0, y - 6 - fl, x1 - x0, 12 + fl * 2, c)
            t.fillRect(x0, y - 3, x1 - x0, 6, 5)
            t.fillRect(x0, y - 1, x1 - x0, 2, 1)
            t.fillCircle(x, y, 8 + fl, c); t.fillCircle(x, y, 5, 1)
        } else if (s.kind == 5) {
            t.drawLine(x, y - 10, x, y - 2, c); t.drawLine(x - 1, y - 6, x - 1, y - 2, 5)
            t.fillCircle(x, y, 3, c); t.fillCircle(x, y, 1, 1)
        } else if (s.kind == 6) {
            const h = Math.floor(Math.min(1, s.t / 0.15) * 52)
            if (s.t < 0.15) t.fillRect(x - 6, FLOOR - 2, 12, 2, 1)
            else {
                t.fillRect(x - 6, FLOOR - h, 12, h, 15); t.fillRect(x - 5, FLOOR - h + 1, 10, h - 1, c)
                t.fillRect(x - 2, FLOOR - h + 2, 3, h - 3, 1)
            }
        } else if (s.kind == 9) {                               // fire wall: flickering columns
            const fl = Math.idiv(control.millis(), 60)
            for (let k = 0; k < 4; k++) {
                const h = 22 + ((k * 7 + fl) % 4) * 4
                t.fillRect(x - 6 + k * 3, FLOOR - h, 3, h, k % 2 ? 5 : c)
                t.fillRect(x - 5 + k * 3, FLOOR - h + 6, 1, h - 6, 1)
            }
        } else if (s.kind == 10) {                              // void lob: a dark orb with a ring
            t.fillCircle(x, y, 5, 15); t.drawCircle(x, y, 5, c); t.setPixel(x - 1, y - 2, 1)
        } else if (s.kind == 11) {                              // inferno wave
            const fl = Math.idiv(control.millis(), 50) % 3
            for (let k = 0; k < 5; k++) {
                const h = 6 + ((k + fl) % 3) * 4
                t.fillRect(x - 7 + k * 3, FLOOR - h, 2, h, k % 2 ? 5 : c)
            }
            t.fillRect(x - 7, FLOOR - 2, 15, 2, 1)
        } else if (s.kind == 12) {                              // black hole: a swirl
            const r = 7 + Math.idiv(control.millis(), 80) % 3
            t.fillCircle(x, y, r + 2, c); t.fillCircle(x, y, r, 15); t.drawCircle(x, y, r + 4, 11)
            const a = control.millis() / 120
            t.setPixel(x + Math.floor(Math.cos(a) * (r + 5)), y + Math.floor(Math.sin(a) * (r + 5)), 1)
        } else if (s.kind == 13) {                              // soul reap: a big scythe crescent
            for (let k = -11; k <= 11; k++) {
                const o = Math.floor(Math.sqrt(121 - k * k))
                const lo = Math.abs(k) < 8 ? Math.floor(Math.sqrt(64 - k * k)) - 4 : o - 1
                const w = Math.max(1, o - lo)
                t.fillRect(dir > 0 ? x + lo : x - lo - w + 1, y + k, w, 1, c)
                t.setPixel(dir > 0 ? x + o : x - o, y + k, 1)
            }
            t.fillRect(x - dir * 4, y - 12, 1, 25, 14)
        } else {
            const fl = Math.idiv(control.millis(), 50) % 2
            for (let k = 0; k < 160; k += 8) t.drawLine(k, FLOOR - 2 + ((k >> 3) % 2) * 3, k + 8, FLOOR + 1 - ((k >> 3) % 2) * 3, fl ? 5 : 1)
        }
    }

    function bar(t: Image, x: number, f: Fighter, right: boolean) {
        const w = 66
        const hpW = Math.floor(w * f.hp / MAXHP)
        const dW = Math.floor(w * f.disp / MAXHP)
        t.fillRect(x - 1, 3, w + 2, 8, pcol(f.side))
        t.fillRect(x, 4, w, 6, 15)
        const hc = f.hp < MAXHP * 0.25 && Math.idiv(control.millis(), 150) % 2 == 0 ? 1 : 5
        const hx = right ? x + w - hpW : x
        t.fillRect(right ? x + w - dW : x, 4, dW, 6, 2); t.fillRect(hx, 4, hpW, 6, hc); t.fillRect(hx, 4, hpW, 1, 1)
        const nm = NAMES[f.def]
        OS.shadow(t, nm, right ? x + w - nm.length * 6 : x, 13, 1, 15, image.font5)
        for (let i = 0; i < f.wins; i++) t.fillRect(right ? x + w - nm.length * 6 - 8 - i * 6 : x + nm.length * 6 + 3 + i * 6, 14, 4, 4, 5)
        // ultimate meter (grey once used: one ultimate a match), then the two specials: lit when ready
        const mw = Math.floor(40 * f.meter / 100)
        const mx = right ? 116 : 4
        t.fillRect(mx - 1, 112, 42, 5, 15)
        if (f.ultUsed) t.fillRect(mx, 113, 40, 3, 11)
        else t.fillRect(right ? mx + 40 - mw : mx, 113, mw, 3, f.meter >= 100 ? (Math.idiv(control.millis(), 120) % 2 == 0 ? 5 : 1) : pcol(f.side))
        for (let k = 0; k < 2; k++) {
            const px = right ? mx - 8 - k * 6 : mx + 44 + k * 6
            t.fillRect(px - 1, 111, 6, 6, 15)
            t.fillRect(px, 112, 4, 4, (k == 0 ? f.cd1 : f.cd2) > 0 ? 11 : 5)
        }
    }

    function renderFight(t: Image) {
        if (!bg || !p1) { t.fill(15); return }
        ox = -Math.floor(camX) + (shake > 0 ? randint(-2, 2) : 0)
        t.drawImage(bg, ox, 0)
        if (ox > 0) t.fillRect(0, 0, ox, 120, 15)
        if (ox + ARENA < 160) t.fillRect(ox + ARENA, 0, 160 - ox - ARENA, 120, 15)
        // the attacker is drawn on top
        const front = p2.state == ST_ATTACK && p1.state != ST_ATTACK ? p2 : p1
        const back = front == p1 ? p2 : p1
        drawFighter(t, back)
        drawFighter(t, front)
        for (const s of shots) if (s.alive) drawShot(t, s)
        if (sparkT > 0) {
            const x = Math.floor(sparkX) + ox
            const y = Math.floor(sparkY)
            t.drawLine(x - 5, y, x + 5, y, 5); t.drawLine(x, y - 5, x, y + 5, 5)
            t.drawLine(x - 3, y - 3, x + 3, y + 3, 1); t.drawLine(x - 3, y + 3, x + 3, y - 3, 1)
        }
        bar(t, 4, p1, false)
        bar(t, 90, p2, true)
        const ts = "" + Math.ceil(timer)
        t.fillRect(72, 2, 16, 11, 15)
        t.print(ts, 80 - ts.length * 3, 4, timer < 10 ? 2 : 1, image.font5)
        // combos
        for (let k = 0; k < 2; k++) {
            const f = k == 0 ? p1 : p2
            if (f.combo >= 2 && f.comboT > 0) {
                const cs = f.combo + " HITS"
                OS.shadow(t, cs, k == 0 ? 4 : 156 - cs.length * 8, 24, Math.idiv(control.millis(), 100) % 2 == 0 ? 5 : 1, 15, image.font8)
            }
        }
        // which one is you
        if (link && rstate <= 2) {
            const me = side == 2 ? p2 : p1
            const yx = Math.floor(me.x) + ox
            const yy = Math.floor(me.y) - 46
            t.fillRect(yx - 2, yy - 1, 5, 1, 5); t.fillRect(yx - 1, yy, 3, 1, 5); t.setPixel(yx, yy + 1, 5)
        }
        const bt = bannerText()
        if (bt != "") {
            t.fillRect(0, 44, 160, 14, 15)
            t.fillRect(0, 44, 160, 1, bannerK == 2 ? 2 : 5); t.fillRect(0, 57, 160, 1, bannerK == 2 ? 2 : 5)
            OS.center(t, bt, 47, bannerK == 2 ? 2 : 5, image.font8)
        }
        if (ultT > 0) renderCutIn(t)
        if (rstate == 4) renderAfter(t)
        if (link && rstate <= 4 && !linked()) {
            t.fillRect(0, 64, 160, 13, 15)
            OS.center(t, "SIGNAL LOST", 68, 2, image.font5)
        }
    }

    function renderCutIn(t: Image) {
        const f = ultBy == 2 ? p2 : p1
        const c = pcol(f.side)
        const u = Math.min(1, (1.3 - ultT) * 4)
        t.fillRect(0, 26, 160, 64, 15)
        const sh = Math.idiv(control.millis(), 30) % 16
        for (let k = -16; k < 176; k += 16) t.fillRect(k + (f.side == 1 ? sh : -sh), 28, 6, 60, c)
        const cue = ultT < 0.4 ? (ultPar ? 8 : 1) : 5             // the borders flash: the parry window
        t.fillRect(0, 26, 160, 2, cue); t.fillRect(0, 88, 160, 2, cue)
        const img = portrait(f.def, f.side)
        const px = f.side == 1 ? Math.floor(-48 + u * 54) : Math.floor(160 - u * 54)
        t.drawImage(img, px, 26)
        const rx = f.side == 1 ? 58 : 2
        const nm = UN[f.def]
        t.fillRect(rx, 50, 100, 18, 15)
        if (nm.length > 12) t.print(nm, rx + 50 - nm.length * 3, 56, 5, image.font5)
        else t.print(nm, rx + 50 - nm.length * 4, 55, 5, image.font8)
    }

    function renderAfter(t: Image) {
        const w = p1.wins > p2.wins ? 1 : (p2.wins > p1.wins ? 2 : 0)
        const me = mySide()
        t.fillRect(16, 28, 128, 70, 15)
        t.drawRect(16, 28, 128, 70, w == me ? 5 : (w == 0 ? 12 : 2))
        OS.center(t, w == 0 ? "DRAW" : (w == me ? "YOU WIN!" : "YOU LOSE"), 32, w == me ? 5 : (w == 0 ? 1 : 2), image.font8)
        OS.center(t, p1.wins + " - " + p2.wins, 44, 1, image.font5)
        const items = ["REMATCH", "FIGHTERS", "STAGE", "QUIT"]
        for (let i = 0; i < 4; i++) {
            const on = i == menuSel
            if (on) t.fillRect(30, 53 + i * 9, 100, 8, pcol(mySide()))
            t.print(items[i], 44, 54 + i * 9, on ? 1 : 12, image.font5)
            if (on) t.print(">", 36, 54 + i * 9, 5, image.font5)
        }
        if (link && side == 2) OS.center(t, "B: LEAVE", 89, 12, image.font5)
        else if (mode == 2 && streak > 0) OS.center(t, "STREAK " + streak, 89, 12, image.font5)
    }

    // ---------- menus ----------
    function backdrop(t: Image) {
        t.fill(15)
        const s = Math.idiv(control.millis(), 80) % 12
        for (let k = -120; k < 160; k += 12) { t.drawLine(k + s, 120, k + s + 120, 0, 11) }
        t.fillRect(0, 0, 160, 11, 15)
        t.fillRect(0, 10, 160, 1, 5)
    }
    function renderMode(t: Image) {
        backdrop(t)
        if (mode == 1) { renderLink(t); return }
        OS.center(t, "HALLOWED BLADEWORK", 1, 5, image.font8)
        t.fillRect(0, 10, 160, 1, 5)
        OS.center(t, side == 2 ? "PLAYER 2" : "PLAYER 1", 18, side == 2 ? 2 : 8, image.font5)
        t.fillRect(12, 28, 136, 56, 15)
        t.drawRect(12, 28, 136, 56, 12)
        const items = ["VS PLAYER", "VS CPU", "BIT-OS"]
        const lv = ["EASY", "NORMAL", "HARD"]
        for (let i = 0; i < 3; i++) {
            const y = 34 + i * 16
            const on = i == modeSel
            if (on) t.fillRect(14, y - 3, 132, 13, side == 2 ? 2 : 8)
            t.print(items[i], 18, y, on ? 1 : 12, image.font5)
            const v = i == 0 ? "ROOM " + room : (i == 1 ? lv[cpuLv] : "")
            if (v != "") t.print(on ? "<" + v + ">" : v, (on ? 143 : 137) - (v.length + (on ? 2 : 0)) * 6, y, on ? 5 : 12, image.font5)
        }
    }
    function renderLink(t: Image) {
        OS.center(t, "VS PLAYER", 1, 5, image.font8)
        t.fillRect(20, 24, 120, 70, 15)
        t.drawRect(20, 24, 120, 70, pcol(side == 2 ? 2 : 1))
        OS.center(t, "PLAYER " + (side == 2 ? 2 : 1), 30, side == 2 ? 2 : 8, image.font5)
        OS.center(t, "ROOM " + room, 44, 1, image.font8)
        const on = linked()
        const blink = Math.idiv(control.millis(), 400) % 2 == 0
        if (on) OS.center(t, side != 2 ? "A: FIGHT!" : "CONNECTED", 66, 5, image.font5)
        else if (blink) OS.center(t, "SEARCHING...", 66, 1, image.font5)
    }
    function renderSelect(t: Image) {
        backdrop(t)
        t.fillRect(0, 11, 48, 81, 6)
        t.fillRect(112, 11, 48, 81, 3)
        t.fillRect(0, 76, 48, 16, 15)
        t.fillRect(112, 76, 48, 16, 15)
        const cpuTurn = rstate == 11
        const k1 = link ? (side == 2 ? oPick : pick) : pick
        const k2 = link ? (side == 2 ? pick : oPick) : cpuPick
        const r1 = link ? (side == 2 ? oReady : ready) : cpuTurn
        const r2 = link ? (side == 2 ? ready : oReady) : false
        OS.center(t, cpuTurn ? "RIVAL" : "FIGHTER", 2, 5, image.font5)
        const show2 = link || cpuTurn
        if (k1 < NF) t.drawImage(portrait(k1, 1), 0, 12); else t.print("?", 20, 38, 5, image.font8)
        if (show2 && k2 < NF) t.drawImage(portrait(k2, 2), 112, 12); else if (show2) t.print("?", 132, 38, 5, image.font8)
        const n1 = k1 < NF ? NAMES[k1] : "?"
        const n2 = k2 < NF ? NAMES[k2] : "?"
        t.print(n1, 24 - n1.length * 3, 80, r1 ? 5 : 1, image.font5)
        if (show2) t.print(n2, 136 - n2.length * 3, 80, r2 ? 5 : 1, image.font5)
        // 10 fighters and RANDOM: 2 columns of heads
        for (let i = 0; i <= NF; i++) {
            const x = 49 + (i % 2) * 31
            const y = 12 + (i >> 1) * 13
            const a = i == k1
            const b = i == k2 && show2
            t.fillRect(x, y, 30, 13, a ? 8 : (b ? 2 : 11))
            if (a && b) t.fillRect(x + 15, y, 15, 13, 2)
            t.fillRect(x + 1, y + 1, 28, 11, 15)
            if (i < NF) t.drawTransparentImage(tiles[i], x + 1, y + 1)
            else t.print("?", x + 12, y + 3, 5, image.font5)
        }
        // the highlighted fighter's specials and ultimate
        const d0 = cpuTurn ? cpuPick : (link && side == 2 ? pick : pick)
        t.fillRect(0, 92, 160, 28, 15)
        if (d0 < NF) {
            t.print("FWD+A", 4, 94, 5, image.font5); t.print(S1N[d0], 40, 94, 1, image.font5)
            t.print("BACK+A", 4, 102, 5, image.font5); t.print(S2N[d0], 46, 102, 1, image.font5)
            t.print("ULT", 4, 110, 5, image.font5); t.print(UN[d0], 28, 110, 1, image.font5)
        } else OS.center(t, "RANDOM", 102, 1, image.font5)
        if (link && !linked()) { t.fillRect(40, 60, 80, 12, 15); OS.center(t, "SIGNAL LOST", 63, 2, image.font5) }
    }
    function renderStage(t: Image) {
        t.fill(15)
        t.fillRect(0, 10, 160, 1, 5)
        OS.center(t, "STAGE", 2, 5, image.font5)
        t.fillRect(18, 15, 124, 64, 12)
        buildPrev(shownStage())                       // RANDOM: every stage, in turn
        t.drawImage(prev, 20, 17)
        if (stagePick >= NS) t.fillRect(18, 15, 124, 2, Math.idiv(control.millis(), 150) % 2 ? 5 : 12)
        const nm = stagePick < NS ? ST_NAME[stagePick] : "RANDOM"
        OS.center(t, nm, 84, 1, image.font8)
        if (host) { t.print("<", 6, 84, 5, image.font8); t.print(">", 146, 84, 5, image.font8) }
        if (!host) OS.center(t, "PLAYER 1 PICKS", 104, 12, image.font5)
    }
    function render(t: Image) {
        applyPal()
        if (rstate == 8) renderMode(t)
        else if (rstate == 9 || rstate == 11) renderSelect(t)
        else if (rstate == 10) renderStage(t)
        else renderFight(t)
    }

    export function start() {
        scene.setBackgroundColor(15)
        for (let i = 0; i < MAXS; i++) shots.push(new Shot())
        for (let i = 0; i < QN; i++) qBuf.push(Buffer.create(19))
        allocPictures()
        OS.option(function () { return "CHANGE FIGHTER" }, function () { toSelect(); OS.closeMenu() })
        p1 = new Fighter(0, 1)
        p2 = new Fighter(1, 2)
        pick = side == 2 ? 1 : 0
        oPick = side == 2 ? 0 : 1
        cpuPick = side == 2 ? 0 : 1
        stagePick = NS
        if (settings.exists("fvroom")) room = settings.readNumber("fvroom")
        if (settings.exists("fvcpu")) cpuLv = settings.readNumber("fvcpu")
        streak = 0
        rstate = 8
        mode = 0
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, keyA)
        controller.B.onEvent(ControllerButtonEvent.Pressed, keyB)
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { keyDir(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { keyDir(1, 0) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { keyDir(0, 1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate >= 4) keyDir(0, -1)
            else if (link && side == 2) uN = (uN + 1) & 255
            else upEdge = true
        })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // the BIT-OS cover: a samurai (JIN, from the Ronin sheet) under a red moon
    export function icon(): Image {
        return img`
f f f f f 1 1 f f f f f f f f f f f f f f f f f
f f f f f f 1 1 f f f 8 9 9 9 9 f f f f f f f f
f f f f f f f 1 1 f f 9 1 1 1 d f 2 f f f f f f
f f f f f f f f 1 1 f 9 d d 1 d f 2 2 f f f f f
f f f f f f f f f 1 f f 8 d d 8 f 4 2 2 f f f f
f f f f f f f f 2 f 9 9 8 8 f 9 8 f 2 2 2 f f f
f f f f f f f f 2 f c d 8 8 8 8 c f 4 2 2 f f f
f f f f f f f f 2 f c 8 d d c c c c f 2 2 f f f
f f f f f f f 2 2 f c c f 8 8 c c c f 4 2 2 f f
f f f f f f f f 2 f c c c c c c c c f 2 2 f f f
f f f f f c f f f c c c 8 8 9 8 8 c f 2 2 f f f
f f f f f f f f 2 f c c 9 9 9 9 9 f 4 2 2 f f f
f f f f f f c f f f c c c 8 8 c 8 8 f 2 f f f f
c f f f f f f f f f c 8 8 8 8 c 8 8 9 f f f f f
f f f f f f f c f f c 8 8 8 c c 8 8 8 f c f f f
f c f f f f f f f f 8 8 8 8 c c 8 8 8 f f f f f
f f f f f f f f f c 8 8 8 8 c c 8 8 8 f f c f f
f f c f f f f f f c 8 8 8 8 c c c 8 8 f f f f f
f f f f f f f f f f 8 8 8 c 8 c c 8 8 f f f c f
f f f c f f f f f f f f 8 c c 8 8 f f f f f f f
f f f f f f f f f f 8 9 f f f 8 9 f f f f f f f
b b b b b b b b b b f f b b b f f b b b b b b b
c c c c c c c c c c c c c c c c c c c c c c c c
f f f f f f f f f f f f f f f f f f f f f f f f
`
    }

    OS.register(14, "HALLOWED BLADEWORK", "10 fighters, 8 stages", "FIGHT", start, icon,
        "A=LIGHT ATTACK;B=HEAVY ATTACK;UP=JUMP;AWAY=BLOCK;DOWN=CROUCH;FWD+A=SPECIAL 1;BACK+A=SPECIAL 2;FWD+B=THROW (CLOSE);ULT=FWD+B AT MAX;PARRY=AWAY AT IMPACT;FWD x2=DASH")
}
