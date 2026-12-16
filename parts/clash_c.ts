
    // ---------- update ----------
    function update() {
        const dt = clock.tick(0.05)
        while (qCount > 0) {                                  // the radio's packets, in order
            const b = qBuf[qHead]
            qHead = (qHead + 1) % QN
            qCount--
            handle(b)
        }
        if (link && side == 2) { guestTick(dt); return }      // PLAYER 2 shows what PLAYER 1's console sends
        if (link) { if (!hostPre(dt)) sim(dt); hostSend(); return }
        sim(dt)
    }
    function sim(dt0: number) {
        let dt = dt0
        if (rstate >= 4) return
        if (sparkT > 0) sparkT -= dt
        if (shake > 0) shake -= dt
        if (ultT > 0) {                                       // the cut-in stops the fight...
            ultT -= dt
            watchUltParry()                                   // ...but a well-timed guard can still parry it
            if (ultT <= 0 && ultPar) ultParried()
            return
        }
        if (rstate == 2) dt *= rT > 2.0 ? 0.3 : 1               // slow motion on the deciding blow
        doInput(p1, controller.left.isPressed(), controller.right.isPressed(), controller.down.isPressed(), aEdge, bEdge, upEdge, dt)
        aEdge = false; bEdge = false; upEdge = false
        if (link) {
            doInput(p2, (rHeld & 1) > 0, (rHeld & 2) > 0, (rHeld & 8) > 0, p2a, p2b, p2u, dt)
            p2a = false; p2b = false; p2u = false
        } else cpuThink(p2, p1, dt)
        if (rstate == 0) {
            rT -= dt
            bannerK = rT > 0.8 ? 1 : 2
            if (rT <= 0) { rstate = 1; bannerK = 0 }
        } else if (rstate == 1) {
            timer -= dt
            if (timer <= 0) { timer = 0; endRound(p1.hp > p2.hp ? p1 : (p2.hp > p1.hp ? p2 : null)) }
        } else if (rstate == 2) {
            rT -= dt
            if (rT <= 0) { afterRound(); return }
        }
        stepFighter(p1, p2, dt)
        stepFighter(p2, p1, dt)
        separate()
        if (rstate == 1) { checkHit(p1, p2); checkHit(p2, p1) }
        stepShots(dt)
        const tgt = Math.max(0, Math.min(ARENA - 160, (p1.x + p2.x) / 2 - 80))
        camX += (tgt - camX) * Math.min(1, dt * 6)
    }

    // ---------- the link ----------
    const pkF = Buffer.create(19)
    const pkW = Buffer.create(13)
    const pkS = Buffer.create(19)
    const pkM = Buffer.create(10)
    const pkI = Buffer.create(7)
    function packF(b: Buffer, o: number, f: Fighter) {
        const m = f.state == ST_ATTACK ? f.move : -1
        b[o] = c8(f.x)
        b[o + 1] = Math.min(127, c8(f.y)) | (f.cd2 <= 0 ? 128 : 0)
        b[o + 2] = f.state | (f.face > 0 ? 8 : 0) | (f.crouch ? 16 : 0) | (f.back ? 32 : 0) | (f.flash > 0 ? 64 : 0) | (f.inDir != 0 ? 128 : 0)
        b[o + 3] = (m + 1) | (f.cd1 <= 0 ? 32 : 0) | (Math.floor(f.walkT * 8) % 2 ? 64 : 0) | (f.vy == 0 ? 128 : 0)
        b[o + 4] = c8(Math.ceil(f.hp)) | (f.dashT > 0 ? 128 : 0)
        b[o + 5] = c8(f.meter) | (f.ultUsed ? 128 : 0)
        b[o + 6] = f.wins | (f.def << 2) | ((matchId & 3) << 6)
        b[o + 7] = c8(f.t * 50)
        b[o + 8] = (f.stun > 0 ? 1 : 0) | (f.inv ? 2 : 0) | (f.held ? 4 : 0) | (f.parried > 0 ? 8 : 0) | (Math.min(15, f.combo) << 4)
    }
    function unpackF(f: Fighter, b: Buffer, o: number) {
        const s = b[o + 2]
        const m = b[o + 3]
        f.x = b[o]; f.y = b[o + 1] & 127; f.cd2 = b[o + 1] & 128 ? 0 : 1; f.cd1 = m & 32 ? 0 : 1
        f.state = s & 7; f.face = s & 8 ? 1 : -1; f.crouch = (s & 16) > 0; f.back = (s & 32) > 0
        f.flash = s & 64 ? 0.1 : 0; f.inDir = s & 128 ? 1 : 0
        f.move = (m & 31) - 1
        f.walkT = m & 64 ? 0.13 : 0; f.vy = m & 128 ? 0 : 1
        f.hp = b[o + 4] & 127; f.dashT = b[o + 4] & 128 ? 0.1 : 0; f.meter = b[o + 5] & 127; f.ultUsed = (b[o + 5] & 128) > 0; f.wins = b[o + 6] & 3; f.def = ((b[o + 6] >> 2) & 15) % NF
        f.t = b[o + 7] / 50
        const x = b[o + 8]
        f.stun = x & 1 ? 0.1 : 0; f.inv = (x & 2) > 0; f.held = (x & 4) > 0; f.parried = x & 8 ? 0.1 : 0
        f.combo = x >> 4; f.comboT = f.combo > 0 ? 1 : 0
    }
    // PLAYER 1: menus, or holding the fight while PLAYER 2 is gone
    function hostPre(dt: number): boolean {
        const on = linked()
        if (on) lostT = 0
        if (rstate >= 8) {
            if (rstate != 8 && !on) { lostT += dt; if (lostT > 3) rstate = 8 }
            if (rstate == 9 && ready && oReady && on) { rstate = 10; ready = false }
            return true
        }
        if (!on && rstate <= 4) {
            lostT += dt
            if (lostT > 20) { rstate = 8; return true }
            if (rstate <= 2) return true
        }
        return false
    }
    let lastSig = -1
    let lastAlive = -1
    function hostSend() {
        if (!netSend) return
        sendN++
        if (rstate <= 4) {
            pkF[0] = 0xA2; packF(pkF, 1, p1); packF(pkF, 10, p2)
            netSend(pkF)
            // the world: every other update, or at once when something in it changes
            const sig = rstate | (round << 3) | (bannerK << 6) | (evN << 9) | (evM << 17) | (ultBy << 25) | (ultT > 0 ? 1 << 27 : 0)
            if (sig != lastSig || sendN % 2 == 0) {
                lastSig = sig
                pkW[0] = 0xA3; pkW[1] = rstate; pkW[2] = round; pkW[3] = c8(Math.ceil(timer))
                pkW[4] = bannerK | (bannerW << 3) | (perfect ? 32 : 0)
                pkW[5] = (shake > 0 ? 1 : 0) | (sparkT > 0 ? 2 : 0)
                pkW[6] = c8(sparkX); pkW[7] = c8(sparkY); pkW[8] = evN; pkW[9] = evM
                pkW[10] = c8(ultT * 50); pkW[11] = ultBy | ((matchId & 63) << 2); pkW[12] = c8(camX)
                netSend(pkW)
            }
            // shots: only while there are any, and once more when the last is gone
            let alive = 0
            for (let i = 0; i < MAXS; i++) if (shots[i].alive) alive |= 1 << i
            if (alive != 0 || lastAlive != 0) {
                lastAlive = alive
                pkS[0] = 0xA5
                for (let i = 0; i < MAXS; i++) {
                    const s = shots[i]
                    pkS[1 + i * 3] = c8(s.x + 16)
                    pkS[2 + i * 3] = c8(s.y + 32)
                    pkS[3 + i * 3] = (s.kind & 15) | (s.owner == p2 ? 16 : 0) | (s.alive ? 32 : 0) | ((matchId & 3) << 6)
                }
                netSend(pkS)
            }
        }
        if (rstate >= 8 || mBurst > 0 || sendN % 8 == 0) {
            if (mBurst > 0) mBurst--
            pkM[0] = 0xA4; pkM[1] = rstate; pkM[2] = pick; pkM[3] = ready ? 1 : 0; pkM[4] = stagePick
            pkM[5] = p1.def; pkM[6] = p2.def; pkM[7] = matchId; pkM[8] = menuSel; pkM[9] = stage
            netSend(pkM)
        }
    }
    // PLAYER 2: send the buttons, keep the bars smooth, notice a lost link
    function guestTick(dt: number) {
        if (shake > 0) shake -= dt
        if (sparkT > 0) sparkT -= dt
        p1.disp += (p1.hp - p1.disp) * Math.min(1, dt * 2)
        p2.disp += (p2.hp - p2.disp) * Math.min(1, dt * 2)
        for (const s of shots) if (s.alive) s.t += dt
        if (netSend) {
            pkI[0] = 0xA1
            pkI[1] = (controller.left.isPressed() ? 1 : 0) | (controller.right.isPressed() ? 2 : 0) | (controller.up.isPressed() ? 4 : 0) | (controller.down.isPressed() ? 8 : 0)
            pkI[2] = aN; pkI[3] = bN; pkI[4] = uN; pkI[5] = pick; pkI[6] = (ready ? 1 : 0) | (selN << 1)
            netSend(pkI)
        }
        if (rstate != 8 && !linked()) { lostT += dt; if (lostT > 20) { rstate = 8; ready = false } } else lostT = 0
    }
    // a packet from the other console (called by src/13_fistlink.ts in the radio's event):
    // only copied here; the game loop handles it (a full queue drops the newest)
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
        if (side != 2) {
            if (t != 0xA1) return
            lastIn = control.millis()
            rHeld = b[1]
            if (rA >= 0 && b[2] != rA) p2a = true
            if (rB >= 0 && b[3] != rB) p2b = true
            if (rU >= 0 && b[4] != rU) p2u = true
            rA = b[2]; rB = b[3]; rU = b[4]
            oPick = b[5] % (NF + 1); oReady = (b[6] & 1) == 1
            const sq = b[6] >> 1
            if (rSel >= 0 && sq != rSel && rstate <= 4) toSelect()      // PLAYER 2 paused and chose CHANGE FIGHTER
            rSel = sq
            return
        }
        if (t == 0xA4 && b.length >= 10) {
            lastIn = control.millis()
            const st = b[1]
            oPick = b[2] % (NF + 1); oReady = b[3] == 1; stagePick = b[4] % (NS + 1); menuSel = b[8] & 3
            if (st <= 4 && b[7] != rMatch) {                       // a new match: same fighters, same stage
                rMatch = b[7]
                p1 = new Fighter(b[5] % NF, 1); p2 = new Fighter(b[6] % NF, 2)
                stage = b[9] % NS
                buildBg(stage)
                for (const s of shots) s.alive = false
                camX = 40
            }
            if (st >= 8 || b[7] == rMatch) {
                if (st == 9 && rstate != 9) ready = false
                rstate = st
            }
        } else if (t == 0xA2 && ((b[7] >> 6) & 3) == (rMatch & 3)) {
            lastIn = control.millis()
            unpackF(p1, b, 1); unpackF(p2, b, 10)
        } else if (t == 0xA3 && ((b[11] >> 2) & 63) == (rMatch & 63) && bg) {
            lastIn = control.millis()
            rstate = b[1]; round = b[2]; timer = b[3]
            if (rstate == 4) ready = false
            bannerK = b[4] & 7; bannerW = (b[4] >> 3) & 3; perfect = (b[4] & 32) > 0
            if (b[5] & 1) shake = 0.1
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
                if (alive && !s.alive) s.t = 0
                s.alive = alive
                s.kind = k & 15
                s.owner = k & 16 ? p2 : p1
                s.x = b[1 + i * 3] - 16; s.y = b[2 + i * 3] - 32
            }
        }
    }

    // ---------- buttons ----------
    function startLink() {
        mode = 1; link = true; host = side != 2
        lastIn = -99999; rA = -1; rB = -1; rU = -1; rMatch = -1; rSel = -1; ready = false; oReady = false; qCount = 0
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
            } else if (side != 2 && linked()) { rstate = 9; ready = false; oReady = false; music.powerUp.play() }
            else OS.blip(220, 60)
        } else if (rstate == 9) {
            if (mode == 2) { rstate = 11; OS.blip(880, 30) }
            else if (!ready) { ready = true; music.powerUp.play() }
        } else if (rstate == 11) { rstate = 10; OS.blip(880, 30) }
        else if (rstate == 10) { if (host) { startMatch(); music.powerUp.play() } }
        else if (rstate == 4) { if (host) postMatch() }
        else if (link && side == 2) aN = (aN + 1) & 255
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
        else if (rstate == 10) { if (host) { rstate = 9; ready = false; oReady = false } }
        else if (rstate == 4) { if (link && side == 2) leave() }
        else if (link && side == 2) bN = (bN + 1) & 255
        else bEdge = true
    }
    function keyDir(dx: number, dy: number) {
        if (rstate == 8 && mode == 0) {
            if (dy != 0) { modeSel = (modeSel + dy + 3) % 3; OS.blip(660, 20) }
            else if (modeSel == 0) { room = (room + dx + 8) % 9 + 1; settings.writeNumber("fvroom", room); if (netRoom) netRoom(room); OS.blip(880, 20) }
            else if (modeSel == 1) { cpuLv = (cpuLv + dx + 3) % 3; settings.writeNumber("fvcpu", cpuLv); OS.blip(880, 20) }
        } else if ((rstate == 9 && !ready) || rstate == 11) {
            let p = rstate == 11 ? cpuPick : pick
            const c = p % 2
            const r = p >> 1
            p = Math.min(NF, ((r + dy + 6) % 6) * 2 + (c + dx + 2) % 2)          // 10 fighters and RANDOM
            if (rstate == 11) cpuPick = p; else pick = p
            OS.blip(880, 20)
        } else if (rstate == 10 && host && dx != 0) { stagePick = (stagePick + dx + NS + 1) % (NS + 1); OS.blip(880, 20) }
        else if (rstate == 4 && host && dy != 0) { menuSel = (menuSel + dy + 4) % 4; OS.blip(660, 20) }
    }
    // back to the fighter select, from the pause menu (PLAYER 2 asks PLAYER 1's console)
    function toSelect() {
        if (rstate > 4) return
        if (link && side == 2) { selN = (selN + 1) & 127; return }
        if (p1) { p1.held = false; p2.held = false }
        ultT = 0
        bannerK = 0
        for (const s of shots) s.alive = false
        rstate = 9; ready = false; oReady = false
        mBurst = 12
    }
    function postMatch() {
        music.powerUp.play()
        if (menuSel == 0) { stagePick = stage; startMatch() }
        else if (menuSel == 1) { rstate = 9; ready = false; oReady = false }
        else if (menuSel == 2) rstate = 10
        else if (link) rstate = 8
        else leave()
    }
