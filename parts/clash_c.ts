    const PACE = 1.0
    const STEP = 0.034
    function simFor(dt: number) {
        let left = dt * PACE
        while (left > 0.0005) {
            const s = Math.min(left, STEP)
            sim(s)
            left -= s
        }
    }
    function update() {
        const dt = clock.tick(0.15)
        drain()
        if (wasPaused) { wasPaused = false; clearEdges() }
        if (link && side == 2) { guestTick(dt); return }
        if (link) { if (!hostPre(dt)) simFor(dt); hostSend(); return }
        simFor(dt)
    }
    function sim(dt0: number) {
        let dt = dt0
        if (rstate >= 4) return
        if (sparkT > 0) sparkT -= dt
        if (shake > 0) shake -= dt
        if (parryMsgT > 0) parryMsgT -= dt
        if (ultT > 0) {
            ultT -= dt / PACE
            watchUltParry()
            clearEdges()
            if (ultT <= 0) { ultT = 0; if (ultPar) ultParried(); else if (ultLock) ultCatch() }
            return
        }
        if (rstate == 2) dt *= rT > 2.0 ? 0.3 : 1
        doInput(p1, controller.left.isPressed(), controller.right.isPressed(), controller.down.isPressed(), lEdge, rEdge, aEdge, bEdge, upEdge, dt)
        if (link) {
            const held = control.millis() - lastA1 < 250 ? rHeld : 0
            doInput(p2, (held & 1) > 0, (held & 2) > 0, (held & 8) > 0, p2l, p2r, p2a, p2b, p2u, dt)
        } else cpuThink(p2, p1, dt)
        clearEdges()
        if (rstate == 0) {
            rT -= dt
            bannerK = rT > 0.8 ? 1 : 2
            if (rT <= 0) { rstate = 1; bannerK = 0 }
        } else if (rstate == 1) {
            timer -= dt / PACE
            if (timer <= 0) { timer = 0; endRound(p1.hp > p2.hp ? p1 : (p2.hp > p1.hp ? p2 : null)) }
        } else if (rstate == 2) {
            rT -= dt
            if (rT <= 0) { afterRound(); return }
        }
        stepFighter(p1, p2, dt)
        stepFighter(p2, p1, dt)
        separate()
        if (rstate == 1) closeHits()
        stepShots(dt)
        checkKO()
        const tgt = Math.max(0, Math.min(ARENA - 160, (p1.x + p2.x) / 2 - 80))
        camX += (tgt - camX) * Math.min(1, dt * 6)
    }
    const pkF = Buffer.create(19)
    const pkW = Buffer.create(13)
    const pkS = Buffer.create(19)
    const pkM = Buffer.create(10)
    const pkI = Buffer.create(9)
    const pkP = Buffer.create(7)
    function packF(b: Buffer, o: number, f: Fighter) {
        const m = f.state == ST_ATTACK ? f.move : -1
        b[o] = c8(f.x)
        b[o + 1] = Math.min(127, c8(f.y)) | (f.cd2 <= 0 ? 128 : 0)
        b[o + 2] = f.state | (f.face > 0 ? 8 : 0) | (f.crouch ? 16 : 0) | (f.back ? 32 : 0) | (f.flash > 0 ? 64 : 0) | (f.walk ? 128 : 0)
        b[o + 3] = (m + 1) | (f.cd1 <= 0 ? 32 : 0) | (f.vy < 0 ? 64 : 0) | (f.vy == 0 ? 128 : 0)
        b[o + 4] = c8(Math.ceil(f.hp)) | (f.dashT > 0 ? 128 : 0)
        b[o + 5] = c8(f.meter) | (f.ultUsed ? 128 : 0)
        b[o + 6] = f.wins | (f.def << 2) | ((matchId & 3) << 6)
        b[o + 7] = c8(f.t * 50)
        b[o + 8] = (f.stun > 0.25 ? 1 : 0) | (f.inv ? 2 : 0) | (f.held ? 4 : 0) | (f.parried > 0 ? 8 : 0) | (Math.min(15, f.combo) << 4)
    }
    function unpackF(f: Fighter, b: Buffer, o: number) {
        const s = b[o + 2]
        const m = b[o + 3]
        f.x = b[o]; f.y = b[o + 1] & 127; f.cd2 = b[o + 1] & 128 ? 0 : 1; f.cd1 = m & 32 ? 0 : 1
        f.state = s & 7; f.face = s & 8 ? 1 : -1; f.crouch = (s & 16) > 0; f.back = (s & 32) > 0
        f.flash = s & 64 ? 0.1 : 0; f.walk = (s & 128) > 0; f.inDir = f.walk ? 1 : 0
        f.move = (m & 31) - 1
        f.vy = m & 128 ? 0 : (m & 64 ? -1 : 1)
        f.hp = b[o + 4] & 127; f.dashT = b[o + 4] & 128 ? 0.1 : 0; f.meter = b[o + 5] & 127; f.ultUsed = (b[o + 5] & 128) > 0; f.wins = b[o + 6] & 3; f.def = ((b[o + 6] >> 2) & 15) % NF
        f.t = b[o + 7] / 50
        const x = b[o + 8]
        const hurt = f.state == ST_HIT || f.state == ST_BLOCK || f.state == ST_DOWN
        f.stun = x & 1 ? 0.3 : (hurt ? 0.1 : 0); f.inv = (x & 2) > 0; f.held = (x & 4) > 0; f.parried = x & 8 ? 0.1 : 0
        f.combo = x >> 4; f.comboT = f.combo > 0 ? 1 : 0
    }
    function peerPaused(): boolean { return link && control.millis() - peerPauseT < PAUSE_MS }
    function hostPre(dt: number): boolean {
        const on = linked()
        if (on) lostT = 0
        if (rstate >= 8) {
            if (rstate != 8 && !on) { lostT += dt; if (lostT > 5) rstate = 8 }
            if (rstate == 9 && ready && oReady && on) { rstate = 10; ready = false }
            return true
        }
        if (!on && rstate <= 4) {
            lostT += dt
            if (lostT > 30) { rstate = 8; return true }
            if (rstate <= 2) { clearEdges(); return true }
        }
        if (peerPaused() && rstate <= 2) { clearEdges(); return true }
        return false
    }
    let lastAlive = -1
    function hostSend() {
        if (!netSend) return
        const now = control.millis()
        if (now < txNext) return
        txNext = now + TX_MS
        txSlot = (txSlot + 1) & 255
        if (rstate <= 4) {
            pkF[0] = 0xA2; packF(pkF, 1, p1); packF(pkF, 10, p2)
            netSend(pkF)
            let alive = 0
            for (let i = 0; i < MAXS; i++) if (shots[i].alive) alive |= 1 << i
            if (mBurst > 0 || (txSlot & 7) == 0) sendMenu()
            else if ((alive != 0 || lastAlive != 0) && (txSlot & 1)) { lastAlive = alive; sendShots() }
            else sendWorld()
        } else sendMenu()
    }
    function sendWorld() {
        pkW[0] = 0xA3; pkW[1] = rstate; pkW[2] = round; pkW[3] = c8(Math.ceil(timer))
        pkW[4] = bannerK | (bannerW << 3) | (perfect ? 32 : 0) | (parryMsgT > 0 ? 64 : 0) | (ultPar ? 128 : 0)
        pkW[5] = (shake > 0 ? 1 : 0) | (sparkT > 0 ? 2 : 0) | (ultLock ? 4 : 0)
        pkW[6] = c8(sparkX); pkW[7] = c8(sparkY); pkW[8] = evN; pkW[9] = evM
        pkW[10] = c8(ultT * 50); pkW[11] = ultBy | ((matchId & 63) << 2); pkW[12] = c8(camX)
        netSend(pkW)
    }
    function sendShots() {
        pkS[0] = 0xA5
        for (let i = 0; i < MAXS; i++) {
            const s = shots[i]
            pkS[1 + i * 3] = c8(s.x + 16)
            pkS[2 + i * 3] = Math.max(0, Math.min(127, Math.round(s.y + 16))) | (s.dir < 0 ? 128 : 0)
            pkS[3 + i * 3] = (s.kind & 15) | (s.owner == p2 ? 16 : 0) | (s.alive ? 32 : 0) | ((matchId & 3) << 6)
        }
        netSend(pkS)
    }
    function sendMenu() {
        if (mBurst > 0) mBurst--
        pkM[0] = 0xA4; pkM[1] = rstate; pkM[2] = pick; pkM[3] = ready ? 1 : 0; pkM[4] = stagePick
        pkM[5] = p1.def; pkM[6] = p2.def; pkM[7] = matchId; pkM[8] = menuSel; pkM[9] = stage
        netSend(pkM)
    }
    function guestTick(dt: number) {
        if (shake > 0) shake -= dt
        if (sparkT > 0) sparkT -= dt
        if (ultT > 0) ultT = Math.max(0, ultT - dt)
        if (parryMsgT > 0) parryMsgT -= dt
        for (let k = 0; k < 2; k++) {
            const f = k == 0 ? p1 : p2
            f.disp += (f.hp - f.disp) * Math.min(1, dt * 2)
            if (f.state == ST_IDLE && f.walk) f.walkT += dt * PACE
            if (f.state == ST_ATTACK) f.t += dt * PACE
        }
        for (const s of shots) if (s.alive) { s.t += dt * PACE; s.x += s.gvx * dt * PACE; s.y += s.gvy * dt * PACE }
        const now = control.millis()
        if (netSend && (now >= gTxNext || (gEdgeDirty && now - gTxLast >= 12))) {
            gTxNext = now + TX_MS; gTxLast = now; gEdgeDirty = false
            pkI[0] = 0xA1
            pkI[1] = (controller.left.isPressed() ? 1 : 0) | (controller.right.isPressed() ? 2 : 0) | (controller.up.isPressed() ? 4 : 0) | (controller.down.isPressed() ? 8 : 0)
            pkI[2] = aN; pkI[3] = bN; pkI[4] = uN; pkI[5] = pick; pkI[6] = (ready ? 1 : 0) | (selN << 1)
            pkI[7] = lN; pkI[8] = rN
            netSend(pkI)
        }
        if (rstate != 8 && !linked()) { lostT += dt; if (lostT > 30) { rstate = 8; ready = false } } else lostT = 0
    }
    function pausedTick() {
        if (!link) return
        wasPaused = true
        drain()
        const now = control.millis()
        if (netSend && now >= pTxNext) {
            pTxNext = now + 100
            pkP[0] = 0xA6; pkP[1] = side
            netSend(pkP)
        }
    }
    export function netIn(b: Buffer) {
        if (!link || qCount >= QN || b.length < 7 || b.length > 19) return
        const i = (qHead + qCount) % QN
        qBuf[i].fill(0)
        qBuf[i].write(0, b)
        qCount++
    }
    function handle(b: Buffer) {
        if (!link) return
        const t = b[0]
        const now = control.millis()
        if (t == 0xA6) { lastIn = now; peerPauseT = now; return }
        if (side != 2) {
            if (t != 0xA1) return
            lastIn = now
            lastA1 = now
            rHeld = b[1]
            if (rA >= 0 && b[2] != rA) p2a = true
            if (rB >= 0 && b[3] != rB) p2b = true
            if (rU >= 0 && b[4] != rU) p2u = true
            if (rL >= 0 && b[7] != rL) p2l = true
            if (rR >= 0 && b[8] != rR) p2r = true
            rA = b[2]; rB = b[3]; rU = b[4]; rL = b[7]; rR = b[8]
            oPick = Math.max(FIRST, b[5] % (NF + 1))
            const rd = (b[6] & 1) == 1
            if (!rd) oReadyArm = true
            oReady = rd && oReadyArm
            const sq = b[6] >> 1
            if (rSel >= 0 && sq != rSel && rstate <= 4) toSelect()
            rSel = sq
            return
        }
        if (t < 0xA2 || t > 0xA5) return
        lastIn = now
        if (t == 0xA4) {
            const st = b[1]
            oPick = Math.max(FIRST, b[2] % (NF + 1)); oReady = b[3] == 1; stagePick = b[4] % (NS + 1); menuSel = b[8] & 3
            if (st <= 4 && b[7] != rMatch) {
                rMatch = b[7]
                p1.reset(b[5] % NF, 1); p2.reset(b[6] % NF, 2)
                stage = b[9] % NS
                buildBg(stage)
                for (const s of shots) s.alive = false
                camX = 40
                ready = false
                gTxNext = 0
            }
            if (st >= 8 || b[7] == rMatch) {
                if (st == 9 && rstate != 9) ready = false
                rstate = st
            }
        } else if (t == 0xA2 && ((b[7] >> 6) & 3) == (rMatch & 3)) {
            unpackF(p1, b, 1); unpackF(p2, b, 10)
        } else if (t == 0xA3 && ((b[11] >> 2) & 63) == (rMatch & 63)) {
            rstate = b[1]; round = b[2]; timer = b[3]
            if (rstate == 4) ready = false
            bannerK = b[4] & 7; bannerW = (b[4] >> 3) & 3; perfect = (b[4] & 32) > 0
            parryMsgT = b[4] & 64 ? Math.max(parryMsgT, 0.3) : 0
            ultPar = (b[4] & 128) > 0
            if (b[5] & 1) shake = 0.1
            ultLock = (b[5] & 4) > 0
            sparkT = b[5] & 2 ? 0.1 : 0
            sparkX = b[6]; sparkY = b[7]
            ultT = b[10] / 50; ultBy = b[11] & 3; camX = b[12]
            if (rEv >= 0) for (let k = 0; k < 4; k++) if (((b[8] >> (k * 2)) & 3) != ((rEv >> (k * 2)) & 3)) sound(k)
            if (rEv2 >= 0) for (let k = 0; k < 4; k++) if (((b[9] >> (k * 2)) & 3) != ((rEv2 >> (k * 2)) & 3)) sound(k + 4)
            rEv = b[8]; rEv2 = b[9]
        } else if (t == 0xA5 && ((b[3] >> 6) & 3) == (rMatch & 3)) {
            for (let i = 0; i < MAXS; i++) {
                const s = shots[i]
                const k = b[3 + i * 3]
                const alive = (k & 32) > 0
                const nx = b[1 + i * 3] - 16
                const ny = (b[2 + i * 3] & 127) - 16
                if (alive && s.alive && s.kind == (k & 15) && now - s.rxT > 5) {
                    const el = (now - s.rxT) / 1000
                    s.gvx = Math.max(-400, Math.min(400, (nx - s.rx) / el))
                    s.gvy = Math.max(-400, Math.min(400, (ny - s.ry) / el))
                } else if (alive && !s.alive) { s.t = 0; s.gvx = 0; s.gvy = 0 }
                s.alive = alive
                s.kind = k & 15
                s.owner = k & 16 ? p2 : p1
                s.dir = b[2 + i * 3] & 128 ? -1 : 1
                s.x = nx; s.y = ny; s.rx = nx; s.ry = ny; s.rxT = now
            }
        }
    }
    function startLink() {
        mode = 1; link = true; host = side != 2
        lastIn = -99999; rA = -1; rB = -1; rU = -1; rL = -1; rR = -1; rMatch = -1; rSel = -1; ready = false; oReady = false; qCount = 0
        lastA1 = -99999; peerPauseT = -99999; oReadyArm = false; txNext = 0; gTxNext = 0; lastAlive = -1
        rstate = 8
        if (netRoom) netRoom(room)
    }
    function leave() { mode = 0; link = false; host = true; rstate = 8; ready = false }
    function keyA() {
        if (rstate == 8) {
            if (mode == 0) {
                if (modeSel == 0) startLink()
                else if (modeSel == 1) { mode = 2; link = false; host = true; rstate = 9; music.powerUp.play() }
                else OS.toMenu()
            } else if (side != 2 && linked()) { rstate = 9; ready = false; oReady = false; oReadyArm = false; music.powerUp.play() }
            else OS.blip(220, 60)
        } else if (rstate == 9) {
            if (mode == 2) { rstate = 11; OS.blip(880, 30) }
            else if (!ready) { ready = true; music.powerUp.play() }
        } else if (rstate == 11) { rstate = 10; OS.blip(880, 30) }
        else if (rstate == 10) { if (host) { startMatch(false); music.powerUp.play() } }
        else if (rstate == 4) { if (host) postMatch() }
        else if (link && side == 2) { aN = (aN + 1) & 255; gEdgeDirty = true }
        else aEdge = true
    }
    function keyB() {
        if (rstate == 8) { if (mode == 1) leave(); else OS.toMenu() }
        else if (rstate == 9) {
            if (ready) ready = false
            else if (mode == 2) leave()
            else if (side != 2) rstate = 8
            else leave()
        } else if (rstate == 11) rstate = 9
        else if (rstate == 10) { if (host) { rstate = 9; ready = false; oReady = false; oReadyArm = false } }
        else if (rstate == 4) { if (link && side == 2) leave() }
        else if (link && side == 2) { bN = (bN + 1) & 255; gEdgeDirty = true }
        else bEdge = true
    }
    function keyDir(dx: number, dy: number) {
        if (rstate == 8 && mode == 0) {
            if (dy != 0) { modeSel = (modeSel + dy + 3) % 3; OS.blip(660, 20) }
            else if (modeSel == 0) { room = (room + dx + 8) % 9 + 1; settings.writeNumber("fvroom", room); if (netRoom) netRoom(room); OS.blip(880, 20) }
            else if (modeSel == 1) { cpuLv = (cpuLv + dx + 3) % 3; settings.writeNumber("fvcpu", cpuLv); OS.blip(880, 20) }
        } else if ((rstate == 9 && !ready) || rstate == 11) {
            let p = (rstate == 11 ? cpuPick : pick) - FIRST
            const c = p % 2
            const r = p >> 1
            p = Math.min(NF - FIRST, ((r + dy + 5) % 5) * 2 + (c + dx + 2) % 2) + FIRST
            if (rstate == 11) cpuPick = p; else pick = p
            OS.blip(880, 20)
        } else if (rstate == 10 && host) {
            stagePick = (stagePick + dx + dy + NS + 1) % (NS + 1)
            OS.blip(880, 20)
        }
        else if (rstate == 4 && host && dy != 0) { menuSel = (menuSel + dy + 4) % 4; OS.blip(660, 20) }
    }
    function toSelect() {
        if (rstate > 4) return
        if (link && side == 2) { selN = (selN + 1) & 127; return }
        if (p1) { p1.held = false; p2.held = false }
        ultT = 0
        bannerK = 0
        for (const s of shots) s.alive = false
        rstate = 9; ready = false; oReady = false; oReadyArm = false
        mBurst = 12
    }
    function postMatch() {
        music.powerUp.play()
        if (menuSel == 0) startMatch(true)
        else if (menuSel == 1) { rstate = 9; ready = false; oReady = false; oReadyArm = false }
        else if (menuSel == 2) rstate = 10
        else if (link) rstate = 8
        else leave()
    }
