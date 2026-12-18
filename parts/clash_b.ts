    function animOf(d: number, m: number): number {
        if (m == M_JAB || m == M_LOWP || m == M_AIRP || m == M_THROW) return 4
        if (m == M_KICK || m == M_SWEEP || m == M_AIRK || m == M_RIPOSTE) return 5
        if (m == M_FKICK) return FAN[(d * 10 + 6) * 4] == 255 ? 5 : 6
        if (m == S1[d]) return S1A[d]
        if (m == S2[d]) return S2A[d]
        if (m == M_STEP) return 3
        return -1
    }
    function mvs(f: Fighter, m: number, k: number): number { return mv(m, k) / 1000 }
    function reach(d: number, m: number): number { return mv(m, 5) }
    function other(f: Fighter): Fighter { return f == p1 ? p2 : p1 }
    function grounded(f: Fighter): boolean { return f.y >= FLOOR - 0.5 }
    function pcol(sd: number): number { return 5 }
    const ACC = [2, 2, 2, 2, 8, 13, 5, 5, 8, 1]
    const ACC_ALT = [8, 8, 8, 8, 2, 12, 8, 12, 2, 2]
    function altOf(sd: number, d: number): number {
        if (sd != 2) return 0
        const d1 = rstate <= 4 ? p1.def : (link && side == 2 ? oPick : pick)
        return d == d1 ? 1 : 0
    }
    function facc(f: Fighter): number { return altOf(f.side, f.def) ? ACC_ALT[f.def] : ACC[f.def] }
    function mySide(): number { return link ? side : 1 }
    function c8(v: number): number { return Math.max(0, Math.min(255, Math.round(v))) }
    function linked(): boolean { return control.millis() - lastIn < LINK_MS }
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
    let RAW: Buffer = null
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
                    if (o - d >= off) for (let k = 0; k < l; k++) { out[o] = out[o - d]; o++ }
                    else for (let k = 0; k < l; k++) {
                        const s = o - d
                        out[o++] = s >= off ? out[s] : pre[pl + s - off]
                    }
                }
            }
        }
        return n
    }
    function paintRaw(img: Image, dx: number, dy: number, flip: boolean, cmap: Buffer, two: boolean) {
        const w = RAW[2] | (RAW[3] << 8)
        const h = RAW[4] | (RAW[5] << 8)
        const nb = (h + 1) >> 1
        const cb = ((nb + 3) >> 2) << 2
        const sc = two ? 2 : 1
        const odd = h & 1
        for (let x = 0; x < w; x++) {
            const X = dx + (flip ? w - 1 - x : x) * sc
            const base = 8 + x * cb
            let runC = 0
            let runY = 0
            for (let j = 0; j < nb; j++) {
                const v = RAW[base + j]
                const y = j << 1
                if (v == 0) {
                    if (runC) { img.fillRect(X, dy + runY * sc, sc, (y - runY) * sc, runC); runC = 0 }
                    continue
                }
                let c = v & 15
                if (cmap) c = cmap[c]
                if (c != runC) {
                    if (runC) img.fillRect(X, dy + runY * sc, sc, (y - runY) * sc, runC)
                    runC = c
                    runY = y
                }
                if (odd && j == nb - 1) break
                c = v >> 4
                if (cmap) c = cmap[c]
                if (c != runC) {
                    if (runC) img.fillRect(X, dy + runY * sc, sc, (y + 1 - runY) * sc, runC)
                    runC = c
                    runY = y + 1
                }
            }
            if (runC) img.fillRect(X, dy + runY * sc, sc, (h - runY) * sc, runC)
        }
    }
    function key1(d: number): number { return FAN[d * 40] }
    function key2(d: number): number { const o = (d * 10 + 4) * 4; return FAN[o] + FAN[o + 2] }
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
    function frameRaw(d: number, idx: number): number {
        if (!(idx >= 0 && idx < FR.length)) idx = key1(d)
        if (idx == key1(d) || idx == key2(d)) return unpackInto(FR[idx], null, 0, RAW, 0)
        const k = dictOf(d)
        return unpackInto(FR[idx], DICT[k], dictL[k], RAW, 0)
    }
    const STW = 128
    let STCOL: Buffer = null
    function makeStCol() {
        STCOL = Buffer.create(ARENA)
        const side = (ARENA - STW) >> 1
        for (let x = 0; x < ARENA; x++) {
            let c = 0
            if (x < side || x >= side + STW) {
                const d = x < side ? side - 1 - x : x - side - STW
                const m = d % 40
                const p = m < 20 ? m : 39 - m
                c = x < side ? p : STW - 1 - p
            } else c = x - side
            STCOL[x] = c
        }
    }
    function stageInto(n: number, half: boolean) {
        if (!STCOL) makeStCol()
        const src = ST_PIX[n]
        const img = half ? prev : bg
        img.fill(0)
        const end = src[0] | (src[1] << 8)
        const rb = STW >> 1
        let i = 2
        let o = 0
        let row = 0
        let next = rb
        while (o < end) {
            const flag = src[i++]
            for (let b = 0; b < 8 && o < end; b++) {
                if ((flag >> b) & 1) { RAW[o & 4095] = src[i++]; o++ }
                else {
                    const d = src[i] | ((src[i + 1] & 15) << 8)
                    let l = (src[i + 1] >> 4) + 3
                    i += 2
                    if (l == 18) l = 18 + src[i++]
                    for (let k = 0; k < l; k++) { RAW[o & 4095] = RAW[(o - d) & 4095]; o++ }
                }
                while (o >= next && row < 120) { stageRow(img, row, next - rb, half); row++; next += rb }
            }
        }
    }
    function stageRow(img: Image, y: number, base: number, half: boolean) {
        if (half && (y & 1)) return
        const sh = half ? 1 : 0
        const Y = y >> sh
        let runC = -1
        let runX = 0
        for (let x = 0; x < ARENA; x += 1 + sh) {
            const sx = STCOL[x]
            const v = RAW[(base + (sx >> 1)) & 4095]
            const c = (sx & 1) ? v >> 4 : v & 15
            if (c != runC) {
                if (runC > 0) img.fillRect(runX >> sh, Y, (x - runX) >> sh, 1, runC)
                runC = c
                runX = x
            }
        }
        if (runC > 0) img.fillRect(runX >> sh, Y, (ARENA - runX) >> sh, 1, runC)
    }
    function buildPrev(n: number) {
        if (prevFor == n) return
        stageInto(n, true)
        prevFor = n
    }
    function buildBg(n: number) {
        if (bgFor == n) return
        stageInto(n, false)
        bgFor = n
    }
    function shownStage(): number { return stagePick < NS ? stagePick : (prevFor >= 0 && prevFor < NS ? prevFor : 0) }
    let palNow = -2
    function applyPal() {
        let want = -1
        if (rstate <= 4) want = stage
        else if (rstate == 10) want = shownStage()
        if (want != palNow) { OS.palette(want < 0 ? MENU_PAL : ST_PAL[want]); palNow = want }
    }
    function allocPictures() {
        RAW = Buffer.create(Math.max(RAWMAX, 4096))
        rawImage()
        DICT.push(Buffer.create(DICTMAX)); DICT.push(Buffer.create(DICTMAX))
        bg = image.create(ARENA, 120)
        prev = image.create(120, 60)
        portraits[0] = image.create(48, 64); portraits[1] = image.create(48, 64)
        slotImg.push(image.create(FMAXW + 2 * OL, FMAXH + 2 * OL)); slotImg.push(image.create(FMAXW + 2 * OL, FMAXH + 2 * OL))
        for (let d = 0; d < NF; d++) {
            for (let k = 0; k < 2; k++) {
                const m = Buffer.create(16)
                for (let c = 0; c < 16; c++) m[c] = c
                const r = (k ? RAMP_ALT[d] : RAMP[d]) * 3
                m[6] = RAMPS[r]; m[9] = RAMPS[r + 1]; m[8] = RAMPS[r + 2]
                CMAP.push(m)
            }
        }
        for (let d = 0; d < NF; d++) {
            const tl = image.create(28, 11)
            frameRaw(d, key1(d))
            paintRaw(tl, 14 - HEADX[d], 1 - HEADY[d], false, CMAP[d * 2], false)
            tiles.push(tl)
        }
    }
    function place(f: Fighter, x: number, face: number) {
        f.x = x; f.y = FLOOR; f.vx = 0; f.vy = 0; f.face = face
        f.hp = MAXHP; f.disp = f.hp; f.state = ST_IDLE; f.move = -1; f.stun = 0
        f.armor = 0; f.inv = false; f.held = false; f.combo = 0; f.comboT = 0; f.dashT = 0
        f.flash = 0; f.grabT = 0; f.invT = 0; f.cd1 = 0; f.cd2 = 0; f.parryT = 0; f.parryCd = 0; f.parried = 0
        f.t = 0; f.hits = 0; f.hitCd = 0; f.chain = 0; f.landed = false
        f.inDir = 0; f.inH = 0; f.back = false; f.crouch = false; f.tapT = 0; f.lastH = 0; f.aiT = 0; f.aiHold = 0
        f.ultUsed = false
    }
    function resetRound() {
        place(p1, 90, 1)
        place(p2, 150, -1)
        for (const s of shots) s.alive = false
        camX = 40
        timer = 60
        bannerK = 0
        ultT = 0
        ultPar = false
        ultLock = false
        parryMsgT = 0
        clearEdges()
        rstate = 0
        rT = 2.2
    }
    function startMatch(rematch: boolean) {
        matchId = (matchId + 1) & 255
        if (rematch) {
            p1.reset(p1.def, 1)
            p2.reset(p2.def, 2)
        } else {
            const q1 = pick
            const q2 = mode == 2 ? cpuPick : oPick
            p1.reset(q1 < NF && q1 >= FIRST ? q1 : randint(FIRST, NF - 1), 1)
            p2.reset(q2 < NF && q2 >= FIRST ? q2 : randint(FIRST, NF - 1), 2)
            stage = stagePick >= NS ? randint(0, NS - 1) : stagePick
        }
        buildBg(stage)
        round = 1
        resetRound()
        mBurst = 12
    }
    function stopAction(f: Fighter) {
        f.held = false
        if (f.state == ST_ATTACK) {
            f.state = grounded(f) ? ST_IDLE : ST_JUMP
            f.move = -1
            f.inv = false
            f.grabT = 0
        }
    }
    function endRound(w: Fighter) {
        if (rstate != 1) return
        rstate = 2
        rT = 2.8
        ultT = 0
        stopAction(p1)
        stopAction(p2)
        if (w && w.hp <= 0) w = null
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
    function checkKO() {
        if (rstate != 1) return
        if (p1.hp <= 0 && p2.hp <= 0) endRound(null)
        else if (p1.hp <= 0) endRound(p2)
        else if (p2.hp <= 0) endRound(p1)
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
    function canAct(f: Fighter): boolean { return (f.state == ST_IDLE || f.state == ST_JUMP) && !f.held }
    function throwable(o: Fighter): boolean {
        return grounded(o) && !o.inv && !o.held && (o.state == ST_IDLE ||
            (o.state == ST_ATTACK && o.t < mvs(o, o.move, 0)))
    }
    function special(f: Fighter, k: number): boolean {
        const m = k == 1 ? S1[f.def] : S2[f.def]
        if ((k == 1 ? f.cd1 : f.cd2) > 0) return false
        for (const s of shots) if (s.alive && s.owner == f && s.kind != 4) return false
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
    function gain(f: Fighter, n: number) {
        if (!f.ultUsed) f.meter = Math.min(100, f.meter + n * METER_RATE)
    }
    function startUlt(f: Fighter) {
        f.meter = 0
        f.ultUsed = true
        startMove(f, M_ULT)
        f.inv = true
        ultT = 1.3
        ultBy = f.side
        ultPar = false
        ultLock = other(f).state == ST_ATTACK
        ultH = 9
        ev(3)
    }
    let ultLock = false
    function ultCatch() {
        const d = other(ultBy == 2 ? p2 : p1)
        ultLock = false
        d.move = -1; d.state = ST_HIT; d.stun = 2.2; d.exposedT = 2.2; d.vx = 0; d.inv = false; d.armor = 0
    }
    const PARRY_WIN = 0.45
    let ultPar = false
    let ultH = 9
    let parryMsgT = 0
    function watchUltParry() {
        if (ultPar || ultLock) return
        const a = ultBy == 2 ? p2 : p1
        const d = other(a)
        if (d == p2 && !link) {
            if (ultH == 9 && ultT < PARRY_WIN) { ultH = 0; ultPar = Math.random() < 0.06 + cpuLv * 0.14 }
            return
        }
        const lE = d == p1 ? lEdge : p2l
        const rE = d == p1 ? rEdge : p2r
        const tapAway = a.x > d.x ? lE : rE
        const win = d == p2 ? PARRY_WIN + 0.1 : PARRY_WIN
        if (tapAway && ultT < win) ultPar = true
    }
    function ultParried() {
        const a = ultBy == 2 ? p2 : p1
        const d = other(a)
        ultPar = false
        a.state = ST_HIT; a.stun = 0.6; a.move = -1; a.inv = false; a.vx = 0; a.grabT = 0
        d.parried = 0.5
        gain(d, 10)
        parryMsgT = 1.2
        sparkX = d.x + d.face * 8; sparkY = d.y - 24; sparkT = 0.15
        ev(6)
    }
    function spawn(f: Fighter, kind: number, x: number, y: number, vx: number, vy: number, dmg: number, hits: number): Shot {
        for (const s of shots) if (!s.alive) {
            s.alive = true; s.owner = f; s.kind = kind; s.x = x; s.y = y; s.vx = vx; s.vy = vy
            s.dmg = dmg; s.hits = hits; s.t = 0; s.cd = 0
            s.dir = vx > 0 ? 1 : (vx < 0 ? -1 : f.face)
            s.ult = f.state == ST_ATTACK && f.move == M_ULT
            return s
        }
        return null
    }
    function clampX(x: number): number { return Math.max(10, Math.min(ARENA - 10, x)) }
    function parry(att: Fighter, tgt: Fighter, shot: boolean): boolean {
        if (tgt.parryT <= 0 || tgt.held || !grounded(tgt) || tgt.state == ST_DOWN || tgt.state == ST_KO) return false
        tgt.parryT = 0
        tgt.parried = 0.5
        tgt.state = ST_IDLE
        tgt.stun = 0
        gain(tgt, 10)
        if (!shot && att.state == ST_ATTACK) {
            if (att.move == M_ULT) { att.inv = false; att.grabT = 0 }
            att.state = ST_HIT; att.stun = 0.45; att.move = -1; att.vx = -att.face * 60
        }
        sparkX = tgt.x + tgt.face * 8; sparkY = tgt.y - 24; sparkT = 0.15
        ev(6)
        return true
    }
    function blowSide(att: Fighter, tgt: Fighter, shot: boolean, hx: number): number {
        const x = shot ? hx : att.x
        if (Math.abs(x - tgt.x) >= 1) return x > tgt.x ? 1 : -1
        return tgt.face
    }
    function applyHit(att: Fighter, tgt: Fighter, dmg: number, flags: number, stunMs: number, push: number, hx: number, hy: number, shot: boolean) {
        if (rstate != 1) return
        if (parry(att, tgt, shot)) return
        if (tgt.held && !att.held && att.grabT <= 0 && att.move != M_ULT) return
        sparkX = hx; sparkY = hy; sparkT = 0.12
        if (!shot && tgt.state == ST_ATTACK && tgt.move == M_COUNTER && tgt.t >= mvs(tgt, M_COUNTER, 0) && tgt.t <= mvs(tgt, M_COUNTER, 0) + mvs(tgt, M_COUNTER, 1)) {
            tgt.face = att.x > tgt.x ? 1 : -1
            startMove(tgt, M_RIPOSTE)
            att.state = ST_HIT; att.stun = 0.45; att.move = -1; att.vx = 0
            ev(6)
            return
        }
        const ultHit = (flags & F_ULT) != 0 || (!shot && att.move == M_ULT)
        const side = blowSide(att, tgt, shot && !ultHit, hx)
        const kb = -side
        const heightOk = !((flags & F_LOW) && !tgt.crouch) && !((flags & (F_AIR | F_OVER)) && tgt.crouch)
        const blocking = grounded(tgt) && !tgt.held && tgt.exposedT <= 0 && heightOk &&
            (tgt.state == ST_BLOCK || (tgt.state == ST_IDLE && tgt.inH == -side))
        if (blocking) {
            tgt.state = ST_BLOCK
            tgt.stun = Math.max(0.16, stunMs / 1000 * 0.6)
            tgt.face = side
            tgt.vx = kb * push * 0.6
            gain(tgt, 3)
            gain(att, 2)
            ev(1)
        } else if (tgt.armor > 0 && tgt.state == ST_ATTACK && !(flags & F_KD) && !ultHit) {
            tgt.armor--
            tgt.hp = Math.max(0, tgt.hp - Math.ceil(dmg / 2))
            tgt.flash = 0.1
            ev(1)
        } else {
            const scale = ultHit ? 1 : (tgt.state == ST_HIT || tgt.state == ST_DOWN ? Math.max(0.5, 1 - att.combo * 0.1) : 1)
            const d = Math.ceil(dmg * scale)
            tgt.hp = Math.max(0, tgt.hp - d)
            att.combo = att.comboT > 0 ? att.combo + 1 : 1
            att.comboT = 1.2
            gain(att, 8)
            gain(tgt, 6)
            tgt.flash = 0.1
            tgt.stun = stunMs / 1000
            tgt.armor = 0
            tgt.exposedT = 0
            if (!tgt.held) {
                tgt.move = -1
                if ((flags & F_KD) || !grounded(tgt)) { tgt.state = ST_DOWN; tgt.vy = -150; tgt.vx = kb * push; tgt.stun = 0.9 }
                else { tgt.state = ST_HIT; tgt.vx = kb * push }
            }
            if (d >= 12) shake = 0.15
            ev(0)
        }
        if ((tgt.x <= wallLo() + 3 || tgt.x >= wallHi() - 3) && grounded(att) && !shot) att.pb = -att.face * Math.max(push, 60)
    }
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
    function hitTest(f: Fighter, o: Fighter): boolean {
        if (f.state != ST_ATTACK || f.grabT > 0) return false
        const m = f.move
        if (m < 0 || m == M_ULT || mv(m, 12) == 0 || f.hits >= mv(m, 12) || f.hitCd > 0) return false
        const st = mvs(f, m, 0)
        if (f.t < st || (!(mv(m, 8) & F_AIR) && f.t > st + mvs(f, m, 1))) return false
        if (o.inv || o.held || o.state == ST_KO || (o.state == ST_DOWN && grounded(o))) return false
        const rc = reach(f.def, m)
        const ax0 = f.face > 0 ? f.x + mv(m, 4) : f.x - rc
        const ax1 = f.face > 0 ? f.x + rc : f.x - mv(m, 4)
        const ay0 = f.y + mv(m, 6)
        const ay1 = f.y + mv(m, 7)
        const top = o.crouch && o.state != ST_JUMP ? -26 : -40
        return !(ax1 < o.x - 7 || ax0 > o.x + 7 || ay1 < o.y + top || ay0 > o.y)
    }
    function hitApply(f: Fighter, o: Fighter, m: number) {
        const rc = reach(f.def, m)
        const ax0 = f.face > 0 ? f.x + mv(m, 4) : f.x - rc
        const ax1 = f.face > 0 ? f.x + rc : f.x - mv(m, 4)
        const ay0 = f.y + mv(m, 6)
        const ay1 = f.y + mv(m, 7)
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
        if (o.hp < hp0) {
            if (m == M_PULL) { o.x = clampX(f.x + f.face * 18); o.vx = 0 }
            if (m == M_DRAIN) f.hp = Math.min(MAXHP, f.hp + Math.idiv(hp0 - o.hp, 2))
        }
    }
    function closeHits() {
        let m1 = hitTest(p1, p2) ? p1.move : -1
        let m2 = hitTest(p2, p1) ? p2.move : -1
        if (m1 >= 0 && m2 >= 0) {
            const g1 = (mv(m1, 8) & F_GRAB) > 0
            const g2 = (mv(m2, 8) & F_GRAB) > 0
            if (g1 && g2) { p1.hits = 1; p2.hits = 1; m1 = -1; m2 = -1 }
            else if (g1) m1 = -1
            else if (g2) m2 = -1
        }
        if (m1 >= 0) hitApply(p1, p2, m1)
        if (m2 >= 0) hitApply(p2, p1, m2)
    }
    function guarding(o: Fighter, x: number): boolean {
        const sd = Math.abs(x - o.x) >= 1 ? (x > o.x ? 1 : -1) : o.face
        return grounded(o) && !o.held && (o.state == ST_BLOCK || (o.state == ST_IDLE && o.inH == -sd))
    }
    function caught(f: Fighter, o: Fighter): boolean {
        if (!guarding(o, f.x)) return true
        o.state = ST_BLOCK; o.stun = 0.25; o.face = f.x > o.x ? 1 : -1
        f.state = ST_HIT; f.stun = 0.5; f.move = -1; f.inv = false; f.vx = 0
        sparkX = o.x + o.face * 8; sparkY = o.y - 24; sparkT = 0.12
        ev(1)
        return false
    }
    function stepUlt(f: Fighter, o: Fighter, dt: number) {
        const u = UT[f.def]
        const t = f.t
        let done = 1.0
        if (u == 0) {
            if (t >= 0.12 && f.hits == 0) { f.hits = 1; spawn(f, 4, f.x + f.face * 12, f.y - 26, 0, 0, 5, 5); shake = 0.3 }
            done = 1.1
        } else if (u == 1) {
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
            }
        } else if (u == 2) {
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
                if (f.grabT > 0.2 && grounded(f) && f.hits == 0) { f.hits = 1; o.y = FLOOR; release(f, o, 25); shake = 0.4 }
                done = f.hits ? 0 : 9
            }
        } else if (u == 3) {
            const n = Math.floor(t / 0.16)
            if (t > 0.1 && n > f.hits && f.hits < 5) {
                f.hits++
                const reach = 24 + f.hits * 14
                const gap = (o.x - f.x) * f.face
                spawn(f, 5, gap > 0 && gap <= reach ? o.x : clampX(f.x + f.face * reach), -12, 0, 170, 5, 1)
            }
            done = 1.4
        } else if (u == 4) {
            if (t >= 0.3 && f.hits == 0) { f.hits = 1; spawn(f, 7, f.x, FLOOR, 0, 0, 28, 1); shake = 0.6 }
            done = 1.0
        } else if (u == 6) {
            if (t >= 0.25 && f.hits == 0) {
                f.hits = 1
                spawn(f, 11, f.x + 10, FLOOR - 4, 130, 0, 25, 1); spawn(f, 11, f.x - 10, FLOOR - 4, -130, 0, 25, 1)
                shake = 0.3; ev(4)
            }
            done = 1.0
        } else if (u == 7) {
            if (t >= 0.2 && f.hits == 0) { f.hits = 1; spawn(f, 12, clampX(f.x + f.face * 56), FLOOR - 22, 0, 0, 5, 5); ev(5) }
            done = 0.8
        } else if (u == 8) {
            if (t >= 0.2 && f.hits == 0) { f.hits = 1; spawn(f, 13, f.x + f.face * 16, FLOOR - 16, f.face * 95, 0, 8, 3); ev(5) }
            done = 0.8
        } else if (u == 9) {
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
                f.vx = f.grabT < 0.2 ? f.face * 300 : 0
                if (f.grabT >= 0.2) f.face = o.x > f.x ? 1 : -1
                const n = Math.floor((f.grabT - 0.45) / 0.1)
                if (n >= 0 && n > f.hits - 1 && f.hits < 7) {
                    f.hits++
                    if (f.hits < 7) applyHit(f, o, 2, 0, 300, 0, o.x, o.y - 24 + randint(-6, 6), false)
                    else { o.held = false; applyHit(f, o, 13, F_KD, 600, 100, o.x, o.y - 20, false); shake = 0.3 }
                    ev(7)
                }
                done = f.hits >= 7 && f.grabT > 1.4 ? 0 : 9
            }
        } else {
            f.inv = true
            const n = Math.floor(t / 0.22)
            if (n > f.hits && f.hits < 5 && !o.inv && o.state != ST_KO) {
                f.hits++
                const sideX = f.hits % 2 ? 1 : -1
                f.x = clampX(o.x + sideX * 20); f.face = o.x > f.x ? 1 : -1
                if (grounded(o)) {
                    if (parry(f, o, false)) { f.state = ST_HIT; return }
                    if (guarding(o, f.x)) applyHit(f, o, f.hits < 5 ? 3 : 13, 0, 300, 0, o.x, o.y - 22, false)
                    else if (f.hits < 5) { o.held = true; o.state = ST_HIT; o.stun = 9; applyHit(f, o, 3, 0, 300, 0, o.x, o.y - 22, false) }
                    else { o.held = false; applyHit(f, o, 13, F_KD, 600, 100, o.x, o.y - 22, false) }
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
        if (f.held) {
            if (o.state == ST_ATTACK && (o.grabT > 0 || o.move == M_ULT)) return
            f.held = false; f.state = ST_DOWN; f.stun = 0.4; f.vy = -100
        }
        const onGround = grounded(f)
        if (f.state == ST_IDLE && onGround) {
            f.face = o.x > f.x ? 1 : -1
            if (f.invT > 0) { f.invT -= dt; f.inv = true } else f.inv = false
            const sp = f.inDir > 0 ? 52 : 42
            if (f.dashT > 0) { f.dashT -= dt; f.vx = f.face * (f.dashT > 0.08 ? 230 : 120) }
            else f.vx = f.crouch || (f.back && threatened(f, o)) ? 0 : f.inDir * f.face * sp
            f.walk = f.inDir != 0 && !f.crouch && f.vx != 0 && f.dashT <= 0
            if (f.walk) f.walkT += dt
        } else if (f.state == ST_HIT || f.state == ST_BLOCK) {
            f.stun -= dt
            f.vx *= 0.85
            if (f.exposedT > 0) f.exposedT -= dt
            if (f.stun <= 0) { f.state = ST_IDLE; f.exposedT = 0 }
        } else if (f.state == ST_DOWN) {
            f.stun -= dt
            if (onGround) f.vx *= 0.8
            if (f.stun <= 0 && onGround) { f.state = ST_IDLE; f.invT = 0.3 }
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
                if (f.t >= st && f.hits == 0) {
                    let sh: Shot = null
                    if (m == M_PROJ) sh = spawn(f, 0, f.x + f.face * 14, f.y - 26, f.face * 150, 0, 10, 1)
                    else if (m == M_ORB) sh = spawn(f, 2, f.x + f.face * 14, f.y - 26, f.face * 80, f.y - 26, 10, 1)
                    else if (m == M_WALL) sh = spawn(f, 9, clampX(f.x + f.face * 34), FLOOR, 0, 0, 9, 1)
                    else if (m == M_LOB) sh = spawn(f, 10, f.x + f.face * 10, f.y - 34, f.face * 95, -230, 12, 1)
                    else if (m == M_KUNAI) sh = spawn(f, 1, f.x + f.face * 12, f.y - 9, f.face * 200, 0, 7, 1)
                    if (sh) { f.hits = 1; ev(5) }
                }
                if (m == M_DIVE && f.t >= 0.22 && f.vy < 260) { f.vx = f.face * 210; f.vy = 260 }
                if (m == M_IAI) f.inv = f.t >= st && f.t < st + ac
                if (m == M_SLAM && f.t >= st && f.hits == 0) { f.hits = 1; spawn(f, 3, f.x + f.face * 12, FLOOR - 4, f.face * 115, 0, 10, 1); shake = 0.2; ev(4) }
                if (m == M_PILLAR && f.t >= st && f.hits == 0) { f.hits = 1; spawn(f, 6, clampX(f.x + f.face * 56), FLOOR, 0, 0, 12, 1); ev(5) }
                if (m == M_VANISH && f.t >= 0.25 && f.hits == 0) {
                    f.hits = 1
                    f.x = clampX(o.x + (f.x < o.x ? 24 : -24))
                    f.face = o.x > f.x ? 1 : -1
                    ev(7)
                }
                if (f.grabT > 0) {
                    f.grabT += dt
                    o.x = clampX(f.x + f.face * (m == M_CGRAB ? 14 : 12)); o.y = FLOOR - (f.grabT > 0.15 ? 8 : 0)
                    if (f.grabT > 0.35 && o.held) {
                        f.face = -f.face
                        o.x = clampX(f.x + f.face * 14)
                        release(f, o, m == M_CGRAB ? mv(M_CGRAB, 3) : mv(M_THROW, 3))
                    }
                }
                if (mv(m, 8) & F_AIR) {
                    if (onGround && f.t > 0.05) {
                        f.move = -1
                        if (m == M_DIVE) { f.state = ST_HIT; f.stun = 0.2; f.vx = 0 }
                        else f.state = ST_IDLE
                    }
                }
                else if (f.t >= st + ac + mvs(f, m, 2) && (f.grabT <= 0 || !o.held) && (onGround || m != M_RISE)) {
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
        f.x += (f.vx + f.pb) * dt
        f.pb *= Math.max(0, 1 - dt * 10)
        f.x = Math.max(wallLo(), Math.min(wallHi(), f.x))
    }
    function camGoal(): number { return Math.max(0, Math.min(ARENA - 160, (p1.x + p2.x) / 2 - 80)) }
    function wallLo(): number { return Math.max(10, camGoal() + 8) }
    function wallHi(): number { return Math.min(ARENA - 10, camGoal() + 152) }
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
    function missile(k: number): boolean { return k == 0 || k == 1 || k == 2 || k == 10 }
    function stepShots(dt: number) {
        for (const s of shots) {
            if (!s.alive) continue
            s.t += dt
            if (s.cd > 0) s.cd -= dt
            const o = other(s.owner)
            const canHit = rstate == 1 && !o.inv && o.state != ST_KO && !(o.state == ST_DOWN && grounded(o))
            if (s.kind == 4) {
                s.x = s.owner.x + s.owner.face * 12
                const inFront = s.owner.face > 0 ? o.x > s.x - 4 : o.x < s.x + 4
                if (canHit && inFront && s.cd <= 0 && s.hits > 0 && o.y > s.y - 8 && o.y - 40 < s.y + 8) {
                    if (parry(s.owner, o, true)) { s.alive = false; continue }
                    s.hits--; s.cd = 0.11
                    applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (s.hits == 0 ? F_KD : 0), 300, s.hits == 0 ? 120 : 10, o.x, s.y, true)
                }
                for (const x of shots) if (x.alive && x.owner != s.owner && missile(x.kind)) x.alive = false
                if (s.t > 0.85) s.alive = false
                continue
            }
            if (s.kind == 6) {
                if (canHit && s.hits > 0 && s.t > 0.15 && s.t < 0.5 && Math.abs(o.x - s.x) < 11) {
                    s.hits = 0
                    applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (F_KD), 500, 30, s.x, o.y - 20, true)
                }
                if (s.t > 0.65) s.alive = false
                continue
            }
            if (s.kind == 7) {
                if (canHit && s.hits > 0 && s.t > 0.05 && grounded(o)) {
                    s.hits = 0
                    applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (F_LOW | F_KD), 600, 90, o.x, FLOOR - 4, true)
                }
                if (s.t > 0.6) s.alive = false
                continue
            }
            if (s.kind == 9) {
                for (const x of shots) if (x.alive && x.owner != s.owner && missile(x.kind) && Math.abs(x.x - s.x) < 9) { x.alive = false; sparkX = x.x; sparkY = x.y; sparkT = 0.1 }
                if (canHit && s.hits > 0 && Math.abs(o.x - s.x) < 9 && o.y > FLOOR - 34) { s.hits = 0; applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (F_KD), 400, 80, s.x, o.y - 18, true) }
                if (s.t > 1.4) s.alive = false
                continue
            }
            if (s.kind == 12) {
                if (canHit && grounded(o) && !o.held) o.x = clampX(o.x + (s.x > o.x ? 42 : -42) * dt)
                if (canHit && s.cd <= 0 && s.hits > 0 && Math.abs(o.x - s.x) < 14) {
                    s.hits--; s.cd = 0.2
                    applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (s.hits == 0 ? F_KD : 0), 300, s.hits == 0 ? 100 : 0, s.x, o.y - 20, true)
                }
                if (s.t > 1.4) s.alive = false
                continue
            }
            s.x += s.vx * dt
            if (s.kind == 2) s.y = s.vy + Math.sin(s.t * 7) * 9
            else {
                if (s.kind == 10) s.vy += 520 * dt
                s.y += s.vy * dt
            }
            if (s.kind == 5 && s.y >= FLOOR - 2) { s.alive = false; sparkX = s.x; sparkY = FLOOR - 2; sparkT = 0.1; continue }
            if (s.kind == 10 && s.y >= FLOOR - 4) {
                s.alive = false; sparkX = s.x; sparkY = FLOOR - 6; sparkT = 0.15
                if (canHit && Math.abs(o.x - s.x) < 16 && grounded(o)) applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (0), 320, 70, s.x, FLOOR - 10, true)
                continue
            }
            if (s.x < -16 || s.x > ARENA + 16) { s.alive = false; continue }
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
            if (s.kind == 13) {
                if (s.cd <= 0 && s.hits > 0 && Math.abs(o.x - s.x) < 12 && o.y > FLOOR - 30) {
                    s.hits--; s.cd = s.ult ? 0.09 : 0.25
                    const hp0 = o.hp
                    applyHit(s.owner, o, s.dmg + (s.ult && s.hits == 0 ? 1 : 0), (s.ult ? F_ULT : 0) | (s.hits == 0 ? F_KD : 0), 300, s.hits == 0 ? 100 : 20, s.x, o.y - 16, true)
                    s.owner.hp = Math.min(MAXHP, s.owner.hp + Math.idiv(hp0 - o.hp, 2))
                }
                continue
            }
            const r = s.kind == 2 ? 12 : 10
            let hit = Math.abs(o.x - s.x) < r
            if (s.kind == 3 || s.kind == 11) hit = hit && grounded(o)
            else if (s.kind == 5) hit = hit && s.y > o.y - 38 && s.y < o.y
            else hit = hit && s.y > o.y - (o.crouch ? 26 : 40) && s.y < o.y + 2
            if (hit) {
                s.alive = false
                applyHit(s.owner, o, s.dmg, (s.ult ? F_ULT : 0) | (s.kind == 3 || s.kind == 1 ? F_LOW : (s.kind == 11 ? F_KD : 0)), s.kind == 2 ? 420 : 300, s.kind == 5 && s.ult ? 0 : 60, s.x, s.y, true)
            }
        }
    }
    function doInput(f: Fighter, l: boolean, r: boolean, dn: boolean, lE: boolean, rE: boolean, aE: boolean, bE: boolean, upE: boolean, dt: number) {
        const h = (r ? 1 : 0) - (l ? 1 : 0)
        const fwd = h * f.face
        const o = other(f)
        f.inH = h
        const away = h * (o.x - f.x) < 0
        if (f.tapT > 0) f.tapT -= dt
        let dash = 0
        const tap = (rE ? 1 : 0) - (lE ? 1 : 0)
        if (tap != 0) {
            if (tap * (o.x - f.x) < 0 && !f.held && f.parryCd <= 0) { f.parryT = 0.15; f.parryCd = 0.45 }
            if (f.tapT > 0 && f.tapDir == tap) dash = tap * f.face
            f.tapDir = tap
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
        if (f.state == ST_ATTACK && f.landed && f.move <= M_LOWP && f.chain < 3 && (aE || bE)) {
            f.chain++
            const c = CHAIN[f.chain]
            if (!aE) startMove(f, M_SWEEP)
            else if (c >= 0) startMove(f, c)
            else if (!special(f, 1)) return
            if (bE) f.chain = 3
            return
        }
        if (!canAct(f)) return
        const air = !grounded(f)
        f.chain = 0
        if (aE) {
            if (!air && fwd > 0 && special(f, 1)) return
            if (!air && fwd < 0 && special(f, 2)) return
            startMove(f, air ? M_AIRP : (f.crouch ? M_LOWP : M_JAB))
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
    function ultRange(f: Fighter, dx: number): boolean {
        const u = UT[f.def]
        return u == 0 || u == 4 || u == 5 || u == 8 || (u == 3 && dx > 30 && dx < 120) || (u == 7 && dx > 40 && dx < 120) ||
            ((u == 1 || u == 6 || u == 9) && dx < 95) || (u == 2 && dx < 50)
    }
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
    function clearEdges() {
        aEdge = false; bEdge = false; upEdge = false; lEdge = false; rEdge = false
        p2a = false; p2b = false; p2u = false; p2l = false; p2r = false
    }
    function drain() {
        while (qCount > 0) {
            const b = qBuf[qHead]
            qHead = (qHead + 1) % QN
            qCount--
            handle(b)
        }
    }
