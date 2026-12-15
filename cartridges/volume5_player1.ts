// ============================================================
//  CYTRON-RETRO  (BIT-OS 6)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 5: BLADEWORK P1
//   HALLOWED BLADEWORK  10 fighters, 12 stages; this console is PLAYER 1 (blue, runs the fight)
//                       radio link: add Extensions > radio in MakeCode Arcade
//
//  HOW IT WORKS
//   Every game is a self-contained module that registers itself with
//   OS.register(). Picking a game stores its id in flash and resets the
//   board, so the chosen game boots with ALL of the RAM to itself and
//   nothing is built for games that are not running.
//
//  HOME          Left/Right choose, A open
//  GAME TITLE    Up/Down + A: NEW GAME, CONTINUE (saved game), MOVE LIST, EXIT
//  IN ANY GAME   MENU button (or hold A+B in most games) opens the game menu:
//                RESUME, MOVE LIST, SAVE GAME, game options, SOUND, EXIT
//  High scores and saved games are kept in flash per game.
// ============================================================

namespace OS {
    // ---------- game registry ----------
    export class Game {
        id: number
        name: string
        desc: string
        tag: string
        start: () => void
        icon: () => Image
        moves: string
        constructor(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image, moves: string) {
            this.id = id; this.name = name; this.desc = desc; this.tag = tag; this.start = start; this.icon = icon; this.moves = moves
        }
    }
    export const games: Game[] = []
    let volName = "BIT-OS"
    let volShort = "BIT-OS"

    // called once by each game module (at the end of its namespace)
    // moves: "KEY=ACTION;KEY=ACTION;..." shown in the MOVE LIST
    export function register(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image, moves: string) {
        games.push(new Game(id, name, desc, tag, start, icon, moves))
    }

    export function volume(name: string) {
        volName = name
        const c = name.indexOf(": ")
        volShort = name.indexOf("VOLUME ") == 0 && c > 0 ? "V" + name.substr(7, c - 7) + " " + name.substr(c + 2) : name
    }

    function indexOfId(id: number): number {
        for (let i = 0; i < games.length; i++) if (games[i].id == id) return i
        return -1
    }

    // frame timer on the global clock (game.runtime() restarts per scene)
    export class Clock {
        last: number
        constructor() { this.last = control.millis() }
        tick(max: number): number {
            const now = control.millis()
            const dt = Math.max(0, Math.min(max, (now - this.last) / 1000))
            this.last = now
            return dt
        }
    }

    export function flipped(src: Image): Image {
        const c = src.clone()
        c.flipX()
        return c
    }

    // read-only number tables are stored as hex buffers in flash (int16, little endian):
    // no start-up code and no RAM, unlike array literals which are built element by element
    export function rd(b: Buffer, i: number): number {
        return b.getNumber(NumberFormat.Int16LE, i << 1)
    }
    export function rdf(b: Buffer, i: number): number {
        return b.getNumber(NumberFormat.Int16LE, i << 1) / 1000
    }

    export function sgn(v: number): number {
        return v > 0 ? 1 : (v < 0 ? -1 : 0)
    }
    export function clamp(v: number, a: number, b: number): number {
        return v < a ? a : (v > b ? b : v)
    }
    const KEY_LAUNCH = "os_launch"
    const KEY_SEL = "os_sel"
    const KEY_MUTE = "os_mute"

    // stock Arcade palette: the OS screens always use it, so every game's menus look the same
    const DEF = hex`000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad10a6dd8e2ec4a4839f5c406ce5cdc491463d000000`
    let gamePal: Buffer = null

    // games set their palette through here so the menu can restore it
    export function palette(p: Buffer) {
        gamePal = p
        if (!menuOn) image.setPalette(p)      // from a menu option: applied on RESUME
    }

    // ---------- shared services ----------
    export function hiScore(id: number): number {
        const k = "hs" + id
        return settings.exists(k) ? settings.readNumber(k) : 0
    }

    // returns true when this is a new record (only writes flash when it is)
    export function submitScore(id: number, score: number): boolean {
        if (score > hiScore(id)) {
            settings.writeNumber("hs" + id, score)
            return true
        }
        return false
    }

    export function launch(id: number) {
        settings.writeNumber(KEY_SEL, id)        // remembered as a game id
        settings.writeNumber(KEY_LAUNCH, id)
        control.reset()
    }

    export function toMenu() {
        control.reset()
    }

    // short non-blocking beep, rate limited so it can never flood the scheduler
    let lastBlip = 0
    export function blip(freq: number, ms: number) {
        if (muted) return
        const now = control.millis()
        if (now - lastBlip < 45) return
        lastBlip = now
        control.runInParallel(function () { music.playTone(freq, ms) })
    }

    export function center(t: Image, s: string, y: number, c: number, f: image.Font) {
        t.print(s, 80 - ((s.length * f.charWidth) >> 1), y, c, f)
    }

    // text with a 1-pixel drop shadow
    export function shadow(t: Image, s: string, x: number, y: number, c: number, sh: number, f: image.Font) {
        t.print(s, x + 1, y + 1, sh, f)
        t.print(s, x, y, c, f)
    }

    // bevelled panel: fill, light top/left edge, dark bottom/right edge
    export function panel(t: Image, x: number, y: number, w: number, h: number, fill: number, lite: number, dark: number) {
        t.fillRect(x, y, w, h, fill)
        t.fillRect(x, y, w, 1, lite)
        t.fillRect(x, y, 1, h, lite)
        t.fillRect(x, y + h - 1, w, 1, dark)
        t.fillRect(x + w - 1, y, 1, h, dark)
    }

    // horizontal meter
    export function bar(t: Image, x: number, y: number, w: number, h: number, frac: number, c: number, back: number, edge: number) {
        t.fillRect(x, y, w, h, edge)
        t.fillRect(x + 1, y + 1, w - 2, h - 2, back)
        const f = Math.floor((w - 2) * clamp(frac, 0, 1))
        if (f > 0) t.fillRect(x + 1, y + 1, f, h - 2, c)
    }

    // image from rows of hex digits ('.' = transparent)
    export function pic(rows: string[]): Image {
        const w = rows[0].length
        const im = image.create(w, rows.length)
        for (let y = 0; y < rows.length; y++) {
            const r = rows[y]
            for (let x = 0; x < w; x++) {
                const ch = r.charAt(x)
                if (ch != "." && ch != "") im.setPixel(x, y, "0123456789abcdef".indexOf(ch))
            }
        }
        return im
    }

    // standard end-of-game card; games call it from their renderer
    export function endCard(t: Image, title: string, score: number, best: number, isNew: boolean,
        bg: number, fg: number, accent: number) {
        t.fillRect(18, 28, 124, 64, bg)
        t.drawRect(18, 28, 124, 64, fg)
        t.drawRect(20, 30, 120, 60, accent)
        t.fillRect(20, 30, 120, 16, accent)
        center(t, title, 34, bg, image.font8)
        center(t, "SCORE " + score, 51, fg, image.font5)
        center(t, isNew ? "NEW RECORD!" : "BEST " + best, 61, isNew ? accent : fg, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) center(t, "A RETRY   B MENU", 77, fg, image.font5)
    }

    // ---------- saved games ----------
    // A game calls onSave() in start() with a function that returns its state
    // as a number array (or null when it can't be saved right now) and sets
    // saveLabel (e.g. "LEVEL 3"). CONTINUE on the title screen hands that
    // array back through loadState().
    let saveHook: () => number[] = null
    let loaded: number[] = null
    export let saveLabel = ""

    // three save slots per game: slot 0 keeps the old key, so older saves still load
    let slot = 0
    function sk(p: string, id: number, n: number): string { return p + id + (n ? "s" + n : "") }
    export function onSave(f: () => number[]) { saveHook = f }
    export function hasSave(id: number): boolean {
        for (let n = 0; n < 3; n++) if (settings.exists(sk("sv", id, n))) return true
        return false
    }
    // the saved state when the player chose CONTINUE, otherwise null (only returned once)
    export function loadState(): number[] {
        const l = loaded
        loaded = null
        return l
    }
    // save now; quiet = no banner (used for autosaves at checkpoints)
    export function save(quiet: boolean): boolean {
        if (!saveHook) return false
        const a = saveHook()
        if (!a) { if (!quiet) toast("CAN'T SAVE HERE"); return false }
        const id = games[curGame].id
        settings.writeNumberArray(sk("sv", id, slot), a)
        settings.writeString(sk("sl", id, slot), saveLabel)
        toast(quiet ? "AUTOSAVED" : "GAME SAVED")
        return true
    }
    export function clearSave() {
        const id = games[curGame].id
        settings.remove(sk("sv", id, slot))
        settings.remove(sk("sl", id, slot))
    }

    // ---------- story dialogue (shared by the story games) ----------
    // talk(lines, names, faces, colours, done): each line is "S:text" where S is a
    // speaker digit indexing names[] and faces[]. The game is frozen under the box
    // (pushScene); A types out / advances, B skips the scene; done() runs at the end.
    // colours = [box, border, text, name tag]
    let tkLines: string[] = null
    let tkNames: string[] = null
    let tkFaces: Image[] = null
    let tkCol: number[] = null
    let tkDone: () => void = null
    let tkBg: Image = null
    let tkI = 0
    let tkN = 0
    let tkWho = 0
    let tkRows: string[] = []

    export function talking(): boolean { return tkLines != null }

    // story(): queue a scene; it opens a few frames later from the game's own update loop,
    // so a game can call it anywhere (even in start()). pal: colours to show it in (or null).
    let stQ: string[] = null
    let stNames: string[] = null
    let stFaces: Image[] = null
    let stCol: number[] = null
    let stDone: () => void = null
    let stPal: Buffer = null
    let stFrames = 0
    export function story(lines: string[], names: string[], faces: Image[], col: number[], done: () => void, pal: Buffer) {
        if (lines.length == 0) { if (done) done(); return }
        stQ = lines; stNames = names; stFaces = faces; stCol = col; stDone = done; stPal = pal
        if (stFrames == 0) game.onUpdate(storyTick)   // hooked on first use only
        stFrames = 1                                    // wait a few frames so the screen behind is current
    }
    export function storyPending(): boolean { return stQ != null }
    function storyTick() {
        stFrames++
        if (!stQ || stFrames < 4 || menuOn) return
        const l = stQ
        const d = stDone
        stQ = null
        // a scene with its own palette stands in as the game's palette while it is open,
        // so the menu dims and restores it correctly
        const g = gamePal
        if (stPal) { image.setPalette(stPal); gamePal = stPal }
        talk(l, stNames, stFaces, stCol, function () {
            gamePal = g
            if (g) image.setPalette(g)
            if (d) d()
        })
    }

    function tkLoad() {
        const ln = tkLines[tkI]
        tkWho = ln.charCodeAt(0) - 48
        let txt = ln.substr(2)
        // greedy word wrap, 19 characters a row beside the face
        // (the box holds four rows; whatever is left, even a short last row, goes on a new page)
        tkRows = []
        while (txt.length > 0) {
            if (tkRows.length == 4) { tkLines.insertAt(tkI + 1, ln.substr(0, 2) + txt); break }
            let cut = txt.length
            if (cut > 19) {
                cut = 19
                while (cut > 0 && txt.charAt(cut) != " ") cut--
                if (cut == 0) cut = 19
            }
            tkRows.push(txt.substr(0, cut))
            txt = txt.substr(txt.charAt(cut) == " " ? cut + 1 : cut)
        }
        tkN = 0
    }

    function tkNext() {
        if (tkN < 80) { tkN = 80; return }
        tkI++
        if (tkI < tkLines.length) { tkLoad(); return }
        const d = tkDone
        tkLines = null
        tkBg = null
        game.popScene()
        if (d) d()
    }

    export function talk(lines: string[], names: string[], faces: Image[], col: number[], done: () => void) {
        tkLines = lines.slice(); tkNames = names; tkFaces = faces; tkCol = col; tkDone = done
        tkI = 0
        tkLoad()
        tkBg = screen.clone()
        game.pushScene()
        controller.A.onEvent(ControllerButtonEvent.Pressed, tkNext)
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { tkI = tkLines.length; tkN = 80; tkNext() })
        controller.menu.onEvent(ControllerButtonEvent.Pressed, openMenu)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            if (!tkLines) return
            tkN += 1.5                                  // typewriter
            t.drawImage(tkBg, 0, 0)
            t.fillRect(0, 80, 160, 40, tkCol[0])
            t.drawRect(2, 82, 156, 36, tkCol[1])
            t.fillRect(5, 86, 28, 28, 15)
            const fc = tkFaces[tkWho]
            t.drawImage(fc, 19 - (fc.width >> 1), 100 - (fc.height >> 1))
            const nm = tkNames[tkWho]
            t.fillRect(4, 72, nm.length * 6 + 6, 10, tkCol[1])
            t.print(nm, 7, 73, tkCol[3], image.font5)
            let left = Math.floor(tkN)
            for (let i = 0; i < tkRows.length && i < 4; i++) {
                const r = tkRows[i]
                t.print(left >= r.length ? r : r.substr(0, Math.max(0, left)), 38, 87 + i * 8, tkCol[2], image.font5)
                left -= r.length
            }
            if (left > 0 && (control.millis() >> 8) % 2 == 0) t.fillRect(150, 112, 4, 3, tkCol[3])
        })
    }

    // ---------- banner messages ----------
    let toastMsg = ""
    let toastT = 0
    export function toast(s: string) {
        toastMsg = s
        toastT = control.millis() + 1600
    }

    // ---------- game options shown in the game menu ----------
    let optLabel: (() => string)[] = []
    let optAct: (() => void)[] = []
    export function option(label: () => string, act: () => void) {
        optLabel.push(label)
        optAct.push(act)
    }

    // the A+B hold also opens the menu, unless a game needs that combo
    let combo = true
    export function noCombo() { combo = false }

    let muted = false
    export function isMuted(): boolean { return muted }
    function applySound() {
        music.setVolume(muted ? 0 : 128)
    }

    // ---------- move list (shared by the title screen and the game menu) ----------
    // each row: key (yellow), then its action (white) just after the key, never under it
    let mvKeys: string[] = []
    let mvActs: string[] = []
    let mvScroll = 0
    function loadMoves(g: Game) {
        mvKeys = []
        mvActs = []
        for (let p of g.moves.split(";")) {
            const e = p.indexOf("=")
            if (e < 0) continue
            mvKeys.push(p.substr(0, e))
            mvActs.push(p.substr(e + 1))
        }
        mvScroll = 0
    }

    function drawMoves(t: Image, name: string) {
        panel(t, 8, 8, 144, 104, 15, 8, 12)
        t.fillRect(9, 9, 142, 14, 8)
        shadow(t, "MOVE LIST", 12, 12, 1, 12, image.font8)
        if (name.length < 11) t.print(name, 148 - name.length * 6, 13, 9, image.font5)    // only when it clears the title
        const rows = 8
        for (let i = 0; i < rows; i++) {
            const k = i + mvScroll
            if (k >= mvKeys.length) break
            const y = 28 + i * 9
            if (i & 1) t.fillRect(10, y - 2, 137, 9, 12)
            t.print(mvKeys[k], 13, y, 5, image.font5)
            t.print(mvActs[k], Math.max(60, 19 + mvKeys[k].length * 6), y, 1, image.font5)
        }
        if (mvKeys.length > rows) {
            const h = Math.max(6, Math.idiv(72 * rows, mvKeys.length))
            const y = 26 + Math.idiv((72 - h) * mvScroll, mvKeys.length - rows)
            t.fillRect(148, 26, 2, 72, 12)
            t.fillRect(148, y, 2, h, 9)
        }
        t.print("UP/DOWN SCROLL   B BACK", 12, 102, 11, image.font5)
    }

    function scrollMoves(d: number) {
        mvScroll = clamp(mvScroll + d, 0, Math.max(0, mvKeys.length - 8))
    }

    function drawList(t: Image, items: string[], sel: number, x: number, y: number, w: number, step: number) {
        const blink = Math.floor(control.millis() / 250) % 2 == 0
        for (let i = 0; i < items.length; i++) {
            const yy = y + i * step
            if (i == sel) {
                t.fillRect(x, yy - 2, w, step - 1, 8)
                t.fillRect(x, yy - 2, 2, step - 1, 5)
                t.print((blink ? ">" : " ") + items[i], x + 4, yy, 1, image.font5)
            } else t.print(" " + items[i], x + 4, yy, 11, image.font5)
        }
    }

    // ---------- in-game menu ----------
    // MENU button (or holding A+B). The game is frozen with game.pushScene(),
    // the stock palette is switched in so this screen is identical in every
    // game, and the frozen frame is shown dimmed grey behind it.
    let exitHeld = 0
    let exitLast = 0
    let menuOn = false
    let menuBg: Image = null
    let curGame = 0
    let mItems: string[] = []
    let mSel = 0
    let mView = 0           // 0 list, 1 move list, 2 confirm exit

    function dimMap(): Buffer {
        const p = gamePal ? gamePal : DEF
        const m = control.createBuffer(16)
        for (let i = 1; i < 16; i++) {
            const l = (p[i * 3] * 3 + p[i * 3 + 1] * 6 + p[i * 3 + 2]) / 10
            m[i] = l < 45 ? 15 : (l < 120 ? 12 : 11)
        }
        return m
    }

    function buildItems() {
        mItems = ["RESUME", "MOVE LIST"]
        if (saveHook) mItems.push("SAVE GAME")
        for (let f of optLabel) mItems.push(f())
        mItems.push(muted ? "SOUND: OFF" : "SOUND: ON")
        mItems.push("EXIT TO BIT-OS")
    }

    export function closeMenu() {
        if (!menuOn) return
        menuOn = false
        menuBg = null
        game.popScene()
        if (gamePal) image.setPalette(gamePal)
        exitHeld = 0
        exitLast = control.millis()
    }

    function menuPick() {
        if (mView == 1) return
        if (mView == 2) { toMenu(); return }
        const it = mItems[mSel]
        blip(988, 30)
        if (it == "RESUME") closeMenu()
        else if (it == "MOVE LIST") { mView = 1; mvScroll = 0 }
        else if (it == "SAVE GAME") { save(false); }
        else if (it == "EXIT TO BIT-OS") mView = 2
        else if (it.indexOf("SOUND") == 0) {
            muted = !muted
            settings.writeNumber(KEY_MUTE, muted ? 1 : 0)
            applySound()
        } else {
            const base = saveHook ? 3 : 2
            const k = mSel - base
            if (k >= 0 && k < optAct.length) optAct[k]()
        }
        buildItems()
    }

    function menuBack() {
        if (mView != 0) { mView = 0; return }
        closeMenu()
    }

    function menuUpDown(d: number) {
        if (mView == 1) { scrollMoves(d); return }
        if (mView == 2) return
        mSel = (mSel + d + mItems.length) % mItems.length
        blip(660, 20)
    }

    export function openMenu() {
        if (menuOn) return
        menuOn = true
        exitHeld = 0
        mSel = 0
        mView = 0
        loadMoves(games[curGame])
        buildItems()
        menuBg = screen.clone()
        menuBg.mapRect(0, 0, 160, 120, dimMap())
        image.setPalette(DEF)
        game.pushScene()
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { menuUpDown(-1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { menuUpDown(1) })
        controller.A.onEvent(ControllerButtonEvent.Pressed, menuPick)
        controller.B.onEvent(ControllerButtonEvent.Pressed, menuBack)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, closeMenu)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            t.drawImage(menuBg, 0, 0)
            if (mView == 1) { drawMoves(t, games[curGame].name); return }
            if (mView == 2) {
                // quit confirmation: every line is at most 16 characters so it stays inside the box
                panel(t, 16, 30, 128, 60, 15, 8, 12)
                t.fillRect(17, 31, 126, 15, 8)
                center(t, "QUIT TO BIT-OS?", 35, 1, image.font8)
                if (saveHook) {
                    center(t, "UNSAVED PROGRESS", 52, 2, image.font5)
                    center(t, "WILL BE LOST", 60, 2, image.font5)
                } else center(t, "BACK TO THE MENU", 56, 11, image.font5)
                center(t, "A: YES    B: NO", 76, 5, image.font5)
                return
            }
            t.fillRect(118, 0, 42, 13, 15)
            drawBattery(t)
            const h = 34 + mItems.length * 10
            const y0 = 60 - (h >> 1)
            panel(t, 24, y0, 112, h, 15, 8, 12)
            t.fillRect(25, y0 + 1, 110, 15, 8)
            const n = games[curGame].name
            shadow(t, n, 80 - n.length * 4, y0 + 5, 1, 12, image.font8)
            drawList(t, mItems, mSel, 28, y0 + 21, 104, 10)
            if (toastT > control.millis()) {
                t.fillRect(24, y0 + h + 2, 112, 10, 7)
                center(t, toastMsg, y0 + h + 4, 15, image.font5)
            }
        })
    }

    function installExit() {
        exitLast = control.millis()
        battNimh = settings.exists("os_bat") && settings.readNumber("os_bat") == 1
        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - exitLast) / 1000))
            exitLast = now
            readBattery(false)
            if (!battWarned && battPct >= 0 && battPct <= 10) {
                battWarned = true                      // once per game: time to save
                toast("LOW BATTERY " + battStr + " - SAVE!")
            }
            if (combo && controller.A.isPressed() && controller.B.isPressed()) {
                exitHeld += dt
                if (exitHeld >= 0.6) openMenu()
            } else exitHeld = 0
        })
        controller.menu.onEvent(ControllerButtonEvent.Pressed, openMenu)
        // banners (autosaved, low battery) along the top
        scene.createRenderable(1000, function (t: Image, c: scene.Camera) {
            if (menuOn) return
            if (toastT > control.millis()) {
                t.fillRect(0, 0, 160, 10, 15)
                t.fillRect(0, 10, 160, 1, 1)
                center(t, toastMsg, 2, 1, image.font5)
            }
        })
    }

    // ---------- title screen (same layout for every game) ----------
    let tItems: string[] = []
    let tSel = 0
    let tView = 0
    let tIcon: Image = null
    let tHas = false
    let tLabel = ""
    let tAsk = false                // asking before a new game overwrites a used slot
    // left / right on NEW GAME or CONTINUE: the save slot
    function slotTap() {
        if (tView == 1 || tSel > 1) return
        slot = (slot + (controller.right.isPressed() ? 1 : 2)) % 3; tAsk = false; readSlot(); blip(880, 20)
    }
    function readSlot() {
        const id = games[curGame].id
        tHas = settings.exists(sk("sv", id, slot))
        tLabel = tHas && settings.exists(sk("sl", id, slot)) ? settings.readString(sk("sl", id, slot)) : ""
    }

    function startGame(cont: boolean) {
        const g = games[curGame]
        loaded = null
        if (cont) {
            const a = settings.readNumberArray(sk("sv", g.id, slot))
            if (a && a.length > 0) loaded = a
        }
        settings.writeNumber("ls" + g.id, slot)
        tIcon = null
        game.popScene()
        installExit()
        g.start()
    }

    function titlePick() {
        if (tView == 1) return
        const it = tItems[tSel]
        if (it == "CONTINUE" && !tHas) { blip(220, 60); return }
        if (it == "NEW GAME" && tHas && !tAsk) { tAsk = true; blip(330, 60); return }
        music.powerUp.play()
        if (it == "NEW GAME") startGame(false)
        else if (it == "CONTINUE") startGame(true)
        else if (it == "MOVE LIST") { tView = 1; mvScroll = 0 }
        else toMenu()
    }

    function title() {
        const g = games[curGame]
        loadMoves(g)
        slot = settings.exists("ls" + g.id) ? settings.readNumber("ls" + g.id) : 0
        tAsk = false
        readSlot()
        tItems = ["NEW GAME", "CONTINUE", "MOVE LIST", "BIT-OS HOME"]
        tSel = tHas ? 1 : 0
        tIcon = g.icon().doubled()
        const hs = hiScore(g.id)
        image.setPalette(DEF)
        game.pushScene()
        scene.setBackgroundColor(15)
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(-1); else { tSel = (tSel + 3) % 4; tAsk = false; blip(660, 20) }
        })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(1); else { tSel = (tSel + 1) % 4; tAsk = false; blip(660, 20) }
        })
        controller.left.onEvent(ControllerButtonEvent.Pressed, slotTap)
        controller.right.onEvent(ControllerButtonEvent.Pressed, slotTap)
        controller.A.onEvent(ControllerButtonEvent.Pressed, titlePick)
        const back = function () { if (tView == 1) tView = 0; else if (tAsk) tAsk = false; else toMenu() }
        controller.B.onEvent(ControllerButtonEvent.Pressed, back)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, back)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            if (!tIcon) return
            const ms = control.millis()
            // diagonal light stripes drifting across the backdrop
            const o = Math.idiv(ms, 60) % 16
            for (let x = -120 + o; x < 160; x += 16) t.drawLine(x, 119, x + 119, 0, 12)
            if (tView == 1) { drawMoves(t, g.name); return }
            t.fillRect(0, 0, 160, 25, 8)
            t.fillRect(0, 25, 160, 1, 9)
            shadow(t, g.name, 80 - g.name.length * 4, 4, 1, 12, image.font8)
            center(t, g.desc, 15, 9, image.font5)
            // cover art
            const bob = Math.floor(Math.sin(ms / 400) * 2)
            panel(t, 6, 32 + bob, 54, 54, 12, 11, 15)
            t.drawTransparentImage(tIcon, 9, 35 + bob)
            panel(t, 66, 32, 88, 54, 15, 12, 12)
            for (let i = 0; i < 4; i++) {
                const dim = i == 1 && !tHas
                const yy = 38 + i * 12
                if (i == tSel) {
                    t.fillRect(68, yy - 3, 84, 11, 8)
                    t.fillRect(68, yy - 3, 2, 11, 5)
                }
                t.print(tItems[i], 74, yy, dim ? 12 : (i == tSel ? 1 : 11), image.font5)
            }
            // footer
            t.fillRect(0, 96, 160, 24, 15)
            t.fillRect(0, 96, 160, 1, 8)
            t.print("BEST " + hs, 6, 101, 5, image.font5)
            t.print(g.tag, 154 - g.tag.length * 6, 101, 11, image.font5)
            t.print(tAsk ? "OVERWRITE? A:YES B:NO" : "<" + (slot + 1) + "> " + (tHas ? tLabel.substr(0, 14) : "EMPTY"), 6, 111, tAsk ? 2 : (tHas ? 7 : 12), image.font5)
            if (!tAsk && Math.floor(ms / 400) % 2 == 0) t.print("A OK", 130, 111, 1, image.font5)
        })
    }

    // ---------- boot ----------
    export function boot() {
        muted = settings.exists(KEY_MUTE) && settings.readNumber(KEY_MUTE) == 1
        applySound()
        const id = settings.exists(KEY_LAUNCH) ? settings.readNumber(KEY_LAUNCH) : -1
        const gi = indexOfId(id)
        if (gi >= 0) {
            settings.remove(KEY_LAUNCH)     // removed first: a crash always lands back in the menu
            curGame = gi
            title()
        } else {
            home()
        }
    }

    // ---------- home screen ----------
    // state lives at namespace level: MakeCode's compiler crashes
    // ("calling non-function") when a button handler calls a function that
    // was declared inside another function, so nothing here is nested.
    let sel = 0
    let icons: Image[] = []
    let big: Image[] = []
    let his: number[] = []
    let saved: boolean[] = []
    let sx: number[] = []
    let sy: number[] = []
    let sv: number[] = []
    let t = 0
    let bootDone = false
    let launching = -1
    let last = 0
    let slide = 0

    const BOOT_T = 1.8

    // ---------- battery gauge (home screen and game menu, top right) ----------
    // The ARCADE:BIT runs on 4 x AA cells in series (about 6.4 V fresh, 4.0 V flat)
    // and the micro:bit has no battery sensor, so the pack is read on an edge pin
    // through a voltage divider: pack + -- R1 --+-- R2 -- GND, with the middle to BATT_PIN.
    // BATT_DIV = (R1 + R2) / R2. The default 3.0 (R1 = 200k, R2 = 100k) keeps the pin
    // under 2.5 V even with fresh lithium AA cells (7.2 V).
    // The percentage comes from the cell voltage under load through a real discharge
    // curve (alkaline or NiMH), not a straight line: AA cells sag fast at first,
    // stay flat in the middle and drop off at the end.
    const BATT_PIN = DAL.CFG_PIN_P1
    const BATT_DIV = 3.0            // divider ratio (R1 + R2) / R2
    const BATT_VREF = 3.3           // ADC reference = the micro:bit supply
    const BATT_CELLS = 4            // AA cells in series
    const BATT_CAL = 1.0            // trim: multimeter pack volts / gauge pack volts
    const BATT_MIN_VALID = 300      // raw reading below this = nothing wired: "--%"
    // percentage at each cell voltage, 0.90 V .. 1.60 V in 0.05 V steps
    // alkaline (Energizer E91-class curve at a ~100 mA load) and NiMH (flat 1.2 V plateau)
    const BATT_ALK = hex`0001020509101b26323f4b565f6364`
    const BATT_NIMH = hex`00000103060c234158616464646464`
    let battNimh = false            // chemistry, chosen on the home screen (B button)
    let battPct = -1
    let battV = -1                  // smoothed cell voltage
    let battNext = 0
    let battStr = "--%"
    let battWarned = false
    let battMsgT = 0

    function battCurve(v: number): number {
        const tb = battNimh ? BATT_NIMH : BATT_ALK
        const f = (v - 0.9) / 0.05
        if (f <= 0) return tb[0]
        if (f >= 14) return tb[14]
        const i = Math.floor(f)
        return tb[i] + (tb[i + 1] - tb[i]) * (f - i)
    }

    // one reading = 8 samples averaged; then smoothed, with hysteresis so the number
    // never creeps upward from noise (it only rises by 5 or more, e.g. new batteries)
    function readBattery(force: boolean) {
        const now = control.millis()
        if (!force && now < battNext) return
        battNext = now + 1000
        const pin = pins.pinByCfg(BATT_PIN) as AnalogInPin
        if (!pin) return
        let raw = 0
        for (let i = 0; i < 8; i++) raw += pin.analogRead()
        raw = raw / 8
        if (raw < BATT_MIN_VALID) { battPct = -1; battV = -1; battStr = "--%"; return }
        const v = raw * BATT_VREF / 1023 * BATT_DIV * BATT_CAL / BATT_CELLS
        battV = battV < 0 ? v : battV + (v - battV) * 0.25
        const p = clamp(Math.round(battCurve(battV)), 0, 100)
        if (battPct < 0 || p < battPct || p >= battPct + 5) {
            battPct = p
            battStr = p + "%"
        }
    }

    function drawBattery(s: Image) {
        // icon: 13 x 7 body with a tip, level bar inside, percentage to its left
        const x = 142
        const y = 3
        s.drawRect(x, y, 13, 7, 1)
        s.fillRect(x + 13, y + 2, 2, 3, 1)
        if (battPct >= 0) {
            const w = Math.ceil(11 * battPct / 100)
            const c = battPct > 50 ? 7 : (battPct > 20 ? 5 : 2)
            if (w > 0) s.fillRect(x + 1, y + 1, w, 5, c)
        }
        const low = battPct >= 0 && battPct <= 10
        if (low && (control.millis() >> 9) % 2 == 0) s.fillRect(x + 1, y + 1, 11, 5, 2)   // blink when nearly flat
        s.print(battStr, x - 2 - battStr.length * 6, 3, battPct >= 0 && battPct <= 20 ? 2 : 1, image.font5)
    }

    // boot screen: the Cytron logo (blue disc, white stepped C) with CYTRON-RETRO under it
    function drawBoot(s: Image) {
        s.fill(1)
        const pop = Math.min(1, t / 0.35)
        const cx = 80
        const cy = 40
        const r = Math.floor(24 * pop)
        if (r > 0) s.fillCircle(cx, cy, r, 9)
        if (pop >= 1) {
            s.fillRect(cx - 7, cy - 17, 20, 7, 1)        // top bar
            s.fillRect(cx - 14, cy - 10, 7, 20, 1)       // stem
            s.fillRect(cx - 7, cy + 10, 20, 7, 1)        // bottom bar
            s.fillRect(cx - 8, cy - 11, 2, 2, 1)         // the curved joins
            s.fillRect(cx - 8, cy + 9, 2, 2, 1)
            s.setPixel(cx + 12, cy - 17, 9); s.setPixel(cx + 12, cy - 11, 9)   // rounded corners
            s.setPixel(cx + 12, cy + 10, 9); s.setPixel(cx + 12, cy + 16, 9)
            s.setPixel(cx - 14, cy - 10, 9); s.setPixel(cx - 14, cy + 9, 9)
            s.setPixel(cx - 7, cy - 17, 9); s.setPixel(cx - 7, cy + 16, 9)
        }
        if (t > 0.45) {
            center(s, "CYTRON-RETRO", 72, 9, image.font8)
            center(s, volName, 85, 12, image.font5)
        }
        const p = Math.min(1, t / (BOOT_T - 0.1))
        s.drawRect(40, 100, 80, 6, 9)
        s.fillRect(42, 102, Math.floor(76 * p), 2, 9)
    }

    function homeMove(d: number) {
        if (!bootDone || launching >= 0) return
        sel = (sel + d + games.length) % games.length
        slide = d
        blip(880, 25)
    }

    function home() {
        image.setPalette(DEF)
        scene.setBackgroundColor(15)
        sel = indexOfId(settings.exists(KEY_SEL) ? settings.readNumber(KEY_SEL) : -1)
        if (sel < 0) sel = 0
        for (let i = 0; i < games.length; i++) {
            icons.push(games[i].icon())
            big.push(icons[i].doubled())
            his.push(hiScore(games[i].id))
            saved.push(hasSave(games[i].id))
        }
        for (let i = 0; i < 40; i++) {
            sx.push(randint(0, 159))
            sy.push(randint(13, 96))
            sv.push(randint(6, 34))
        }
        last = control.millis()

        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(-1) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(-1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(1) })
        battNimh = settings.exists("os_bat") && settings.readNumber("os_bat") == 1
        readBattery(true)
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (!bootDone || launching >= 0) return
            battNimh = !battNimh                      // battery type: alkaline / rechargeable
            settings.writeNumber("os_bat", battNimh ? 1 : 0)
            battPct = -1
            readBattery(true)
            battMsgT = t + 1.6
            blip(660, 30)
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (!bootDone) { t = BOOT_T; return }
            if (launching < 0) {
                launching = 0
                music.powerUp.play()
            }
        })

        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
            last = now
            t += dt
            if (t >= BOOT_T) bootDone = true
            readBattery(false)
            slide -= sgn(slide) * Math.min(Math.abs(slide), dt * 7)
            for (let i = 0; i < sx.length; i++) {
                sx[i] -= sv[i] * dt
                if (sx[i] < 0) { sx[i] += 160; sy[i] = randint(13, 96) }
            }
            if (launching >= 0) {
                launching += dt / 0.45
                if (launching >= 1) launch(games[sel].id)
            }
        })

        scene.createRenderable(0, function (s: Image, cam: scene.Camera) {
            if (!bootDone) {
                drawBoot(s)
                return
            }
            for (let i = 0; i < sx.length; i++) s.setPixel(Math.floor(sx[i]), sy[i], sv[i] > 22 ? 1 : 12)

            // top bar
            s.fillRect(0, 0, 160, 12, 8)
            s.fillRect(0, 12, 160, 1, 9)
            shadow(s, "BIT-OS", 4, 3, 1, 12, image.font5)
            s.print(volShort, 46, 3, 5, image.font5)
            const n = games.length

            // carousel: selected game in the middle, neighbours at the sides
            const sh = Math.floor(slide * 44)
            if (n > 1) {
                const L = (sel + n - 1) % n
                const R = (sel + 1) % n
                panel(s, 2 + sh, 30, 40, 50, 12, 11, 15)
                s.drawTransparentImage(icons[L], 10 + sh, 36)
                s.print("<", 4, 76, 11, image.font5)
                panel(s, 118 + sh, 30, 40, 50, 12, 11, 15)
                s.drawTransparentImage(icons[R], 126 + sh, 36)
                s.print(">", 151, 76, 11, image.font5)
            }
            const bob = Math.floor(Math.abs(Math.sin(t * 4)) * 2)
            const x = 50 + sh
            const y = 17 - bob
            panel(s, x, y, 60, 76, 8, 9, 12)
            const border = Math.floor(t * 8) % 2 == 0 ? 5 : 4
            s.drawRect(x - 1, y - 1, 62, 78, border)
            s.drawTransparentImage(big[sel], x + 6, y + 6)
            const tag = games[sel].tag
            s.print(tag, x + 30 - tag.length * 3, y + 60, 1, image.font5)
            if (saved[sel]) {
                s.fillRect(x + 36, y + 2, 22, 8, 7)
                s.print("SAVE", x + 37, y + 3, 15, image.font5)
            }

            // info panel
            s.fillRect(0, 97, 160, 23, 12)
            s.fillRect(0, 97, 160, 1, 8)
            shadow(s, games[sel].name, 4, 100, 1, 15, image.font8)
            s.print(games[sel].desc, 4, 111, 13, image.font5)
            const hs = "HI " + his[sel]
            s.print(hs, 156 - hs.length * 6, 101, 5, image.font5)
            if (Math.floor(t * 2.5) % 2 == 0) { s.fillRect(x + 45, y + 67, 13, 8, 7); s.print("A", x + 49, y + 68, 15, image.font5) }

            if (t < battMsgT) {
                const m = battNimh ? "AA: RECHARGEABLE" : "AA: ALKALINE"
                s.fillRect(158 - m.length * 6 - 4, 13, m.length * 6 + 6, 9, 8)
                s.print(m, 158 - m.length * 6 - 1, 15, 5, image.font5)
            }
            // launch transition: the card zooms to full screen
            if (launching >= 0) {
                const k = Math.min(1, launching)
                const x0 = 50 * (1 - k)
                const y0 = 17 * (1 - k)
                const w = 60 + 100 * k
                const h = 76 + 44 * k
                s.fillRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 15)
                s.drawRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 5)
                if (k > 0.6) center(s, "LOADING " + games[sel].name, 56, 1, image.font5)
            }
        })
    }
}

// ============================================================
//  GAME 14: HALLOWED BLADEWORK - the full two-console fighting game
//   (the whole of cartridges 5 and 6; PLAYER 1 is blue, PLAYER 2 red)
//
//  MODES      VS PLAYER: two micro:bits over the radio (same ROOM on both)
//             VS CPU: one console against the computer, 3 levels
//  FLOW       mode > fighters > stage > best of 3 rounds > REMATCH /
//             CHARACTERS / STAGE / END MATCH
//  CONTROLS   Left/Right walk (hold AWAY to block, down-away for lows)
//             Up jump, Down crouch, A punch, B kick, tap forward twice: dash,
//             tap back twice: backstep
//             FWD+A    special 1          BACK+A   special 2
//             FWD+B    throw (close) or heavy kick
//             FWD+B    with a full meter: ULTIMATE, once a match
//             tap AWAY just as a blow lands: PARRY (beats anything, ultimates too)
//             Tap A while your hits land: jab, jab, kick, special 1
//  ROSTER     10 fighters from the packs the user gave (LuizMelo's Martial Hero,
//             Fantasy Warrior and Evil Wizard packs, CC0; NightBorne by CreativeKind;
//             Ronin by epuzohr, CC0) and the user's portraits, each with two specials
//             and an ultimate: beam, rush, grab, rain, quake or shadow clones.
//  FAIRNESS   every fighter has the same health, power, speed, frame data, reach and
//             hurtbox: only the specials, the ultimate and the looks differ.
//             Specials recharge (3 s each) and a fighter has one shot on screen at a
//             time, so only the basic attacks can be thrown out without limit.
//             Guarding works like Street Fighter: hold away from the attacker
//             (wherever they are), blockstun can't be thrown, and an attacker who
//             pins a fighter to a wall is pushed back instead.
//  DEPTH      lows beat standing guard, overheads beat crouching guard,
//             throws beat any guard, armour moves absorb one hit, counters
//             punish attacks, chip damage on specials, combo damage scaling.
//  STAGES     12 scenes from the blueberry "Fantasy RPG Backgrounds" free
//             pack, 240 pixels wide with a following camera.
//
//  Tech: fighter frames and stages are MakeCode image buffers, LZSS-packed and
//  unpacked only when shown (one frame per fighter is kept, flipped and recoloured
//  for its player); PLAYER 1's console runs the fight and sends it (fighters, world,
//  shots and match: 4 packets of up to 19 bytes); PLAYER 2's console sends
//  its buttons, with presses as counters so a lost packet loses nothing.
//  The radio itself is in src/13_fistlink.ts.
// ============================================================
namespace Clash {
    const FLOOR = 104
    const ARENA = 240
    const ST_IDLE = 0
    const ST_JUMP = 1
    const ST_ATTACK = 2
    const ST_HIT = 3
    const ST_BLOCK = 4
    const ST_DOWN = 5
    const ST_KO = 6
    const ST_WIN = 7
    // move flags
    const F_LOW = 1
    const F_AIR = 2
    const F_KD = 4
    const F_OVER = 8
    const F_GRAB = 16
    const F_ARMOR = 32
    const F_INV = 64

    // ---------- moves ----------
    // per move: startup, active, recovery (ms), damage, hitbox x0 x1 y0 y1 (in front of the fighter),
    // flags, hitstun ms, push, forward speed while active, hits
    const M_JAB = 0
    const M_KICK = 1
    const M_LOWP = 2
    const M_SWEEP = 3
    const M_AIRK = 4
    const M_AIRP = 5
    const M_PROJ = 6
    const M_RISE = 7
    const M_ULT = 8
    const M_RUSH = 9
    const M_SPIN = 10
    const M_CLAW = 11
    const M_CGRAB = 12
    const M_STEP = 13
    const M_SLAM = 14
    const M_THROW = 15
    const M_PILLAR = 16
    const M_COUNTER = 17
    const M_FKICK = 18
    const M_SHOULDER = 19
    const M_VANISH = 20
    const M_RIPOSTE = 21
    const MV = [
        // st  act  rec  dmg x0 x1  y0   y1  flags        stun push vx  hits
        50, 80, 110, 6, 8, 22, -31, -25, 0, 200, 50, 0, 1,                  // 0 jab
        100, 100, 200, 10, 8, 27, -24, -15, 0, 300, 80, 0, 1,               // 1 kick
        50, 80, 110, 5, 8, 21, -14, -7, F_LOW, 200, 40, 0, 1,               // 2 low punch
        120, 120, 280, 9, 6, 26, -6, -1, F_LOW | F_KD, 220, 60, 0, 1,       // 3 sweep
        50, 400, 0, 9, 4, 20, -18, -6, F_AIR, 300, 60, 0, 1,                // 4 air kick
        60, 400, 0, 7, 4, 19, -24, -12, F_AIR, 260, 50, 0, 1,               // 5 air punch
        200, 0, 300, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 6 projectile
        20, 280, 450, 12, 2, 14, -46, -10, F_KD | F_INV, 600, 90, 35, 1,    // 7 rising strike
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                              // 8 ultimate (scripted)
        120, 180, 260, 12, 6, 22, -30, -18, 0, 380, 100, 210, 1,            // 9 rush elbow
        120, 420, 260, 4, 4, 22, -26, -14, 0, 260, 40, 110, 3,              // 10 spin kick
        220, 140, 280, 11, 6, 22, -34, -20, F_OVER, 340, 90, 150, 1,        // 11 overhead claw
        60, 60, 380, 14, 6, 20, -34, -4, F_GRAB, 0, 0, 0, 1,                // 12 command grab
        0, 300, 120, 0, 0, 0, 0, 0, F_INV, 0, 0, -170, 0,                   // 13 step back
        260, 0, 300, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 14 ground slam (wave)
        40, 40, 300, 12, 6, 18, -34, -4, F_GRAB, 0, 0, 0, 1,                // 15 throw
        240, 0, 320, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 16 ice pillar
        30, 500, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                         // 17 counter stance
        160, 110, 260, 11, 8, 28, -24, -14, 0, 340, 100, 60, 1,             // 18 heavy kick
        150, 260, 280, 12, 4, 20, -32, -10, F_KD | F_ARMOR, 420, 110, 230, 1, // 19 shoulder charge
        0, 350, 100, 0, 0, 0, 0, 0, F_INV, 0, 0, 0, 0,                      // 20 vanish
        0, 160, 260, 12, 6, 24, -32, -16, F_KD, 500, 100, 80, 1,            // 21 riposte (counter hit)
    ]
    function mv(m: number, k: number): number { return MV[m * 13 + k] }
    const CHAIN = [M_JAB, M_JAB, M_KICK, -1]          // tap A while hits land; -1 = special 1

    // ---------- roster ----------
    // each fighter's outfit is drawn in the player's colour (PLAYER 1 blue, PLAYER 2 red)
    const NF = 10
    const MAXHP = 100
    const SKILL_CD = 3                   // seconds before a special can be used again
    const NAMES = ["REN", "GORO", "KAEDE", "ONI", "YUKI", "BRAN", "MORG", "VEX", "NOX", "JIN"]
    const S1 = [M_RUSH, M_CLAW, M_PROJ, M_PROJ, M_SHOULDER, M_SPIN, M_PROJ, M_PROJ, M_RUSH, M_CLAW]
    const S2 = [M_RISE, M_SLAM, M_VANISH, M_COUNTER, M_PILLAR, M_CGRAB, M_PILLAR, M_VANISH, M_COUNTER, M_RISE]
    const S1N = ["LANCE RUSH", "SKY SPLITTER", "WIND SLASH", "ONIBI", "FROST CHARGE",
        "WHIRLWIND", "FIREBALL", "VOID ORB", "SHADOW LUNGE", "FALLING LEAF"]
    const S2N = ["RISING ARC", "GROUND WAVE", "MIST STEP", "IRON WALL", "ICE SPIRE",
        "SHIELD SEIZE", "FLAME PILLAR", "BLINK", "DARK MIRROR", "RISING MOON"]
    // projectile: kind (0 crescent, 1 star, 2 orb), speed, damage
    const PK = [0, 0, 0, 2, 0, 0, 1, 2, 0, 0]
    const PSPD = [0, 0, 150, 90, 0, 0, 130, 85, 0, 0]
    const PDMG = [0, 0, 10, 12, 0, 0, 10, 12, 0, 0]
    // the animation each special uses (4-6 attacks 1-3, 0 idle, 2 jump)
    const S1A = [6, 6, 4, 5, 5, 5, 4, 5, 4, 6]
    const S2A = [5, 6, 2, 0, 4, 4, 4, 2, 0, 5]
    // ultimate: 0 beam, 1 rush, 2 grab, 3 rain, 4 quake, 5 clones
    const UT = [1, 4, 5, 0, 3, 2, 3, 0, 5, 1]
    const UN = ["CRIMSON RUSH", "EARTHBREAKER", "PETAL DANCE", "DEMON FLAME", "BLIZZARD",
        "KINGS FALL", "METEOR STORM", "VOID RAY", "NIGHTFALL", "IAI STORM"]

    class Fighter {
        def: number; side: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hits: number; hitCd: number; stun: number
        crouch: boolean; back: boolean; wins: number; flash: number; walkT: number
        inDir: number; aiT: number; aiHold: number; meter: number; chain: number; combo: number; comboT: number
        armor: number; inv: boolean; held: boolean; scale: number; landed: boolean; grabT: number; invT: number
        tapDir: number; tapT: number; lastH: number; dashT: number; ck: number; cimg: Image
        ultUsed: boolean; parryT: number; parryCd: number; parried: number; cd1: number; cd2: number; inH: number
        constructor(def: number, side: number) {
            this.def = def; this.side = side; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = MAXHP; this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hits = 0; this.hitCd = 0; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0
            this.chain = 0; this.combo = 0; this.comboT = 0; this.armor = 0; this.inv = false; this.held = false
            this.scale = 1; this.tapDir = 0; this.tapT = 0; this.lastH = 0; this.dashT = 0
            this.landed = false; this.grabT = 0; this.invT = 0; this.ck = -1; this.cimg = null
            this.ultUsed = false; this.parryT = 0; this.parryCd = 0; this.parried = 0; this.cd1 = 0; this.cd2 = 0; this.inH = 0
        }
    }
    // shots: 0 ki ball, 1 star, 2 orb, 3 ground wave, 4 beam, 5 falling star, 6 pillar, 7 quake
    class Shot {
        x: number; y: number; vx: number; vy: number; kind: number; owner: Fighter; alive: boolean
        dmg: number; hits: number; t: number; cd: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kind = 0; this.owner = null; this.alive = false; this.dmg = 0; this.hits = 0; this.t = 0; this.cd = 0 }
    }
    const MAXS = 6

    // ---------- versus over radio ----------
    const VS_SIDE = 1                    // tools/build_volumes.py sets 1 (PLAYER 1) or 2 (PLAYER 2)
    const side: number = VS_SIDE
    export let netSend: (b: Buffer) => void = null      // set by src/13_fistlink.ts
    export let netRoom: (r: number) => void = null
    const LINK_MS = 1200
    let mode = 0                         // 0 choosing, 1 VS PLAYER (radio), 2 VS CPU
    let link = false                     // this console follows / runs a radio match
    let host = true                      // runs the fight (always, except PLAYER 2 in VS PLAYER)
    let room = 1
    let lastIn = -99999
    let oPick = 1
    let oReady = false
    let ready = false
    let aN = 0
    let bN = 0
    let uN = 0
    let rHeld = 0
    let rA = -1
    let rB = -1
    let rU = -1
    let p2a = false
    let p2b = false
    let p2u = false
    let evN = 0
    let evM = 0
    let rEv = -1
    let rEv2 = -1
    let matchId = 0
    let rMatch = -1
    let lostT = 0
    let mBurst = 0
    let sendN = 0

    // ---------- state ----------
    let p1: Fighter = null
    let p2: Fighter = null
    let shots: Shot[] = []
    let clock: OS.Clock = null
    let round = 1
    // 0 intro, 1 fight, 2 ko, 4 after the match, 8 mode menu / link, 9 fighters, 10 stage, 11 CPU's fighter
    let rstate = 8
    let pick = 0                         // this console's fighter (PLAYER 1's in VS CPU)
    let cpuPick = 1
    let cpuLv = 1
    let stagePick = 0                    // 12 = random
    let stage = 0
    let menuSel = 0
    let modeSel = 0
    let rT = 0
    let timer = 60
    let shake = 0
    let sparkX = 0
    let sparkY = 0
    let sparkT = 0
    let bannerK = 0                      // 0 none, 1 ROUND n, 2 FIGHT!, 3 win, 4 K.O. win, 5 time, 6 draw, 7 double KO
    let bannerW = 0
    let perfect = false
    let ultT = 0                         // the ultimate cut-in: the fight stops while it shows
    let ultBy = 0                        // 1 or 2
    let ultSeq = 0                       // scripted ultimate timeline
    let camX = 40
    let aEdge = false
    let bEdge = false
    let upEdge = false
    let streak = 0
    let bg: Image = null
    let bgFor = -1
    let prev: Image = null
    let prevFor = -1
    let portraits: Image[] = [null, null]
    let portFor = [-1, -1]
    let selN = 0                         // PLAYER 2 asks for the fighter select (from the pause menu)
    let rSel = -1
    // radio packets wait here and are handled in the game loop, never in the radio's own event
    const QN = 8
    const qBuf: Buffer[] = []
    let qHead = 0
    let qCount = 0
    // ---------- stages ----------
    // blueberry-assets.itch.io "Fantasy RPG Backgrounds" free sample: 120x60 drawn at 2x,
    // MakeCode image buffers, LZSS-packed (built by art/stages.py)
    const ST_NAME = ["CASTLE", "FOREST", "VILLAGE", "HARBOR", "MOUNTAIN", "TAVERN", "MARKET", "GRAVEYARD", "CRYSTAL CAVE", "DUNGEON", "WIZARD TOWER", "INN"]
    const MENU_PAL = hex`000000ffffffdc302c7a1822ff8a2affd23c1a348c5ac85a407cf08cdcff2824383e3c4c9696a6ecbe9682482e0c0a12`
    const ST_PAL = [
        hex`8a837affffffdc302c7a1822c0dcdfffd23c1a348c524c51407cf06c6564a39b8d3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`8a9069ffffffdc302c7a1822ae8a5fffd23c1a348c716a4e407cf0b9c59c49483b3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`bf9a62ffffffdc302c7a18227fc9f4ffd23c1a348ca3a28c407cf07c7e645e463e3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`483e3dffffffdc302c7a1822d0e2e2ffd23c1a348c6593a1407cf073695baa987c3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`4f514fffffffdc302c7a182293aab3ffd23c1a348c597588407cf02b2f346d6d663e3c4c9696a6ecbe9682482e0c0a12`,
        hex`ab6d48ffffffdc302c7a1822161521ffd23c1a348c594036407cf04132302b23293e3c4c9696a6ecbe9682482e0c0a12`,
        hex`211d24ffffffdc302c7a18220b0f17ffd23c1a348cc19970407cf0382b2d15151c3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`2e3039ffffffdc302c7a1822131321ffd23c1a348c3d4056407cf0aaa9bc1d222f3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`65c9dfffffffdc302c7a1822232b35ffd23c1a348c2d4552407cf017181f3877943e3c4c9696a6ecbe9682482e0c0a12`,
        hex`20242affffffdc302c7a1822595e4fffd23c1a348c7c6c50407cf0454c46353b3b3e3c4c9696a6ecbe9682482e0c0a12`,
        hex`574c44ffffffdc302c7a1822312c2fffd23c1a348c403b3a407cf0657172201a203e3c4c9696a6ecbe9682482e0c0a12`,
        hex`3f302cffffffdc302c7a18221b181dffd23c1a348c9c7d5f407cf02a23255d45383e3c4c9696a6ecbe9682482e0c0a12`
    ]
    // a dark stage: fighters get an outline in their team colour, not black
    const ST_DARK = hex`000000000001010101000101`
    const ST_PIX = [
        hex`080fff870478003c000000ff44449497999977970f99977997050002000c000d10f5b90b00992010449b99993b797713007b7b9907102040ac2b1020307c971500994500773b99790500779779200023107d09203001d090997b1d00ff9770977799777977e377b7060023102040c4a9900e0e00b7779b42106b0006002000fc010020404470979979901e773099797997410011002120722030743600b70079777b2030ffb9bb97b9bb9990095b79a92030947b3c00794020b7b77b798b007907420099770970a02030440c907810ce3a00797bb7601001109797770790aa2040040d975f10df97b99797b9a70090770e441097070920603f0091006610b837118400ea009999a72050c468b0302601271099ec007b9b21003da98050447c99996601420058f9202000ee1099a0202041c2106f9997b79b6210b7b76811bb77b79f009999aa2060c479a07b1015207b77bb7b9d0014e010202014201044801066014400dd9b04017799b7210009aa24a0102030bc7b00bf300947018121b390a92020602044041e007beee801797b073c10b999b9a79990a020300130a9f610b98eda0197b77ba600e810202014351120309003017770a200bd01aae101b97f100a20004160304401748612a5015f018e221e0120208040ec43215c0097b9201077979b199b9f00209044003d0025011c005063024b009f002030142030bc0212077977bbda0080103e01204001400c4502930177b98322bb021e0120a016610077799d0279bc00691120409d1180501470992011221399e8a1123e0100214120404474902579440399c1014900971e118081320100c1c1103912799b3f135e0050203081609e021d139be200773e116480312070705c13bd01b77b1f02241e012030418141a3019aa4226212e309977f20202080504470a9a081125e11e8021f202010112060c183ab00c6326201fe002040005144db44cc6f0370076a13777979a96060a17000aa090084028e20007979a91f2140b0b101007b0990c30397b779a04070742080b004a04402bbb77b2080fcc271ef02090909009a99f399b79f3020b04109a000dd7045000a909720f0030009dfa900a99ab71f03b70b7e20f002a00aa0909abb9c016799770720f002b20109b0b81313999920f0037202008a141a24c0f003c70a907b1f20400020f0014100f30090262460f005000a009adc4060a0f0029a009a40f00aaa0a759060409760f004aa0aa960503c9d1220d09ca000a7005120f002af41a00099a140a720f002995faa0a09a9705b057760016a00f101a0d00479e40190001906fa20f003aa600200099a9000fdb920f20290a00a0a90092b0a00ff02b9e0f002c470052000f1aae81120f0030f0099a0000aef090aa00020f002a9aa90d7a000a06100aa40f004a0aaa7900a003b00fc009a20f004a056410000a057047020f0027098008fa0900a992010df3020b0c1ff00a0990a9000a9091baa0980f0039c0a960382208900c0e0f203b6135f01200020f204bd1000a9aca801a0f003099a160490fd207a3e20f0020c000900aa05032300cdb020f002040010001510aaa9de60f003000aaa0a3f00aa0a770aa079c0f004a00a993e11180700c0f3051405090a3608bf4420c2765f040aa006010000797e25b42070c424413c010aa9f51500217720c062365a1142000063006a10302080c424c0124211a0094702a0b20620309aa03900c6032705e0b1453706db000a09ba01c000609501102020ad0c9400a990f8159020f00394764101a0994202a0907060b35511202077551390e40009200300e2322030c4461a113a02e0006003a0a0f220409adf009e02aa0009792420f0021711008303250079cc0020e015cc3a0307a122999f466b1113069e8436119c009a5611061277fe81430000adaaaab94bff4144c4cccccca000c59a4212e0011620622807079be617040990ff134316e90790bd772072a9aa9a7b8c360d7880011200021b99799ab0c041f4ac03cd600a4d007097a090964000707720607a2c27dd0170fc19016305a90a0a0977e93d796040aaaab09ba400b700fb0000600090ae9a070a8847056147201097ad0002009d019a3ef9019eb70909904908dd09e2204077ad020c10201090a0790b99a9211bb0a235b10220003c00889913ba095b0777a8196a0940400a870a77a910037403fd009d04a0bba0ab180a9aaa9760500adf990ba0bbbb6f000a0a34dc039802e0e6000aa9e8022020263c00070a2000db0797202118000a4604a74052aa60005f0137027208601c02340b07135331c02177a9fb007040007c14dd130610aa70b92049810a0001b701ba15fc041c0486000a42110cb722239213b90a471090d20094ff043f00d08519b713211f0000c3b9972610d3139a05e9000aa06970a71963179a52000070b336f9a7bb143100a0ad000a0733c0cc6327200000a00b0a0110f1a9bf024300bd040abb0790f909a12120009000707b973e3306997ba99a090101ff00030a977f0816222010af182f1cd119fcf81367010a7900b7b77778e110f9008d08cbc4ccc4b001fc390383240070777b00b979096110ca03b777bb1cde02f1ac4412f4009e089c7b7ba94023038408af005d65d914220090fc06ce45097e77bb60301d6aa99adcbc1044010a099a211cb7a75e40900477a09a7911a93d049e85100a7977abaa1320500c583b001804dd1390aa8804aa6304082e042060dd00a05f08e1163e006713c4c3132060c420103b05e309a00a4dd92511a0ba89142050947b0150fd030006250023009af001a920805b01973603aa094712dac30600c0054803bd11205d0f0bdf00de075e1400240149047d122050ab1cbf01e5031e15c835141c102060c42b014f10aa9a00df118a0265272020`,
        hex`080fff870478003c000000ffaaaabb7777770000ff999c999979a7a7aaffaabaaba77aabaaaabfab777a4477442010abb57a2000702b0000771e00aa7fba7a777a7aaaaa0600be2050ba7b7707071f0074fb77aa4000ab7a0077a79dba2000774447200034100ace6010999970370001000a00157715007b20407a0c004e001a20fe01300a7007777aaaabcda72030aa7a540001907aaaffa000a77baaaa77474147202001f000ae0026002000442060f08e0001104b0003000a04077ac1a78000204061001f40012047741f07a00007a7130020401c9029a7bb000e010407204420101600997a2c00430044740c001700aa0faa0707700910402074002a10ec40303200774412000a7077f68050baab97107a0a00c0ed703b10aaa7b800a7ba7abc93102020bbaa44ae831099df990900790aa011aa7ab944b220e030ab4aa41f00703f070790c900707700d00163ba4a74009000a0207a742c109f0090700a99ad100e21abe174521020301200e0707077a7feca00aaba4aae7a7074022030ae0f02dd1100229a01e211a600737aa0f000a030aa07401c00182122f8101f007aa73f1120300f009e37009970000921103901bad09141bf10a0316010902002990c3700000ae4417a7a2070d4210cbd210352a7071f30203021c22d0080a7011f2020113350b2121800b011a7c37ab74080fc40be11c1310aa7027d02472041371022405930db004e00917a60703a82a6500a7e022040aa2b7a471600e70410ee96202210bb7a0a20607a77a7af017ae22013993e013811210077774ab24050bac201814170077e11477cbe214050bbab47a70a1c001241010901027e104a871080600b02ff0a0090091911111179911f000901aba7007020717f7aae777a70c0907d001c1e320500a77770e07033327f83c3a7a73100e070af310561a7aa0e9d017770743f2120401a3075000e1f1077a70700030803204094314e2290a7aa0720805b00403601074704073f23c313a9021c04e060c74474078713be028411a7a7f1074a001e2060234a44a77a4060420603e8019e00be40e020446200530000fe04412100e413006a00f660504aa76e020090909d7c4010480107a7e70a40208053aaafd100a001cc012390a50127770700b100a0610a5f2501706f7077704020800a00b100003c2083104110f0002000a0504e0540207f991d91199900078400142e002080abf7209cbc10041181100300042000bf2300119b21a031a2138f090770702090bd140100070832019e200510446090d403df00122089041100210040202040432d017075003b20c08400004004440078bd2120405f10407007c060112f990909072100705b202040eedf0000700a9f11d9ddddf0de006020016030210477079901c9a00642248c5020801e23fe1009103c20f00180814000700920c0d614041900a1309980007e714030010140426c032220d077074000900c206009091f80a06099e02340301f80603000fc112000df100c1020f0021c10a21062110020b03c326027c33220c03f203d3081307820c00140e050990940d420a04177730043009d129f0586014420b0820120093e50010020c0f2105f8099119c2020de33201090d621bf508000002020233220332050a32360008a42e0508e82020000c96270183020807004ff0382709c20508042d316602340b0ad47e08207a74080097f20007b47742040070977702104004260200062012000404640122020ec50054920107020702102a10501401200a1499d006000a3347c210742029cc79c99c9dc037f121d010070409f362020ad05810240135f12076010810420706b0801135b14ff2120104738b51320609205700099e0304010cb044030007a2050ff167a70ff400099dd9d9d99c935094f0204cf0377472050bf0897777a043304c93f00600590877004703200ad252010e80877e7aa0704c405fe0700709704a8045108a7631540407308a1235704d7044494820074e505077a2080526c071f5641002f010a9e196060a420166101c0e9430f11474e0a07ed70e06707070800c0c019279199098c03ff04079f082b09c82040ec079d114420113f0070002edf06aa0ba74050bb201b9b212904701942007083060721086045683e3a673383100bd2040a09607063aababf4048042147aa4cd515f0207021171711e740a70a0700b80d0020508006079099bf00c91e41200a09a7a4a70080507e1738800682238e2aa7aa7b20002148e0201102185f24c00361270a740ab7a0aa07c050aa4a823707f3c00c1702ce1147a0077009aae301605074d10510092520ff080d70cf0ba0aa2907a058db3adb091c5e39450a07aaaa6071202156073e672007e0770a0a0201c317062020eaba0e10a51096019e2b400827aa477a2e018031a7c249c759a42f033100aa6700a03aea2000078370909a1b01209f01b30720607ad28d0a773f01ff08994019eaaa005e1b9410021720111108e7136b35ff1ac446202060ab360ae625ca25777a11a0a610ff0a004cab2a1d80031403cf77770970ae027200ab7078771340414100079909079f01e4940062397b8a00a040aabb7bea131907a100790811bbaa4703a7ab741461204029622160023a12362b12aac774047aa7e3132000c43f2c5e1a7a9404820a2400000c5177a010803b6a0b706569e7ef178eaf000a77a0612ce0dcc41ca71f7a0aa0000a2000407d731138466dfb01b100a07b77030520406c594b8b20a70a82017774350008e304601201d00ae90148016f20c0cd807c2120102b0e207063049011e75b0a4430030b017ba1102020620997fe0201797b1c0d02ac002b10e0604a103b057d906012aabbbbab7a825c004021`,
        hex`080fff870478003c000000ef441141da07000099999799a99a0400aa05000100aafd9a0e10790000141111ff09990000909e9e093fa0abaaaabaaa05000130af9b9979772020002000006fe99e99ba1500babb2060ff9a99779700001111fd415f209ee99e909ae00feeeeeeeb0400012020004000fa2010907e00e99ed0a0ea5f9b9799e9ab8020ae0510fe205099000999ea0090ffea9aae79dde97add9e01007d9e7d972000602071fe400000e9d090d9e97bf7e7aa794030a9aaa9a9fa405071a010d0a079dde7ff7adde9be9eafaaaab87f2062002010141191401090ffba9a99979a7797eeffee9b97aa9e9e99ee5fe9aa9999972020713e007f9d770799eeeabed60077ee999d9c20a9a9792020fd442000d0a09a979a99ffaa90ae900990e99ab62040b77920214444a000aeffeeaafeffea779ed77bdddd2000be99999a2020fd992020c1d0f9aa0970ffaebbeb77ae797777ffe99a97bebaaabbaaef7ba97979602044110caf00a9bb79ed00995611ea5fbbaaaaaeea3e019a2000fa00014401009c00e9ba9aff7997eeea0aa9eeeae4b8003f11ba4c002011144144ff1444c40900baabea7f70e779e97907aa180047779eccfd000100e010414310fd9964007ae7aa9ed707f3baeebe3120b0447c0099bbbaeb1810aeaa9adb01aada5f1079601011112020c4abff0900aa9ae9eaaa9a93fb7a7c00fc00792300207094ff990999900b909999079bfb9a3d00fc00220020306120cf9499d9003f011b1199aaf17a2010a21020900900d00d9390aba012400097801020104400607067022010a5003b000300260040219a20209c203079a9dd101d00976820101902205094c5120090f902d020101e00605020a0e01f20ba99e89b01421020809c202000aa996221109b1d202070c20094a960208e290297779a690220e080309bf07d4120801e002000c4b9000d2420001f20ea9d31206014801140002f0d909e77c502775a132080f6a220c4993f00997e77770f7e7d77992400400164002080ff090d909977aeeeeee37ea71b037f2020c090aae93dae60007aa9e9ae60c08040fe5701e999997ee7ee9edc20c001209999091903dd7dc7aeda9d690020f0000f0399e91dae5d019baa9add11242020c0ff99a9abaafb7b9997e397bb0e0360e00100b9ababffbb9bba99b9aabbbbb59b20c09c2010e9ba9f24ead99a280220c09499b1039b9dffbaab9baa99a979baf9b9e22220a0999779e9009b90fb9a03b977470220f00079fb79a90c049ba999ba7bd7bb9aa920c0c47f0079b98c0b15a0007bb9640020b0c110790c0512df02b97bbe0420d0c100201037909aa94000999720f0001300d04030bc009e0440f00097800009907f9abab99a79ab974223fe209094799779b70e0d3b009adc10a999a720e08000ffa70e0000b9ba99fbc779a977c0e020206503bbaa3feebe797a97a960c10111fb799720009aaa9ba997f19b7e1520b001017797ab003f009b99ab97a98d0620f00387a99b00e6003c1040f003f90509f1ab220460f20120007997999ae770997a3c0120f005999a07ef9799909e20f0059c99a0bfac9a999eaa9a20f00700769b029e9940f0069497d0bd00eb797d80f00694af0490eeeea3eaae20f0060f0049079720f00b79777979a060f009007909dc01c81c2240f0036104ae420620f002419c8f770090a93c04191820f00014194194013b00aa798011214020a05ef615a9a99ab983137b20f00049c131061f0690441020f00271c011d3b90e230667007aa0f00071975f77999b9b005f11aee214fe40d094979799ab00703f07b9a9a9b99a062720a0fb119c5404bbd97700bbefbbaba99920e01411976e2000b9d907ac08a9a0c205fc20d0df1079a9d79070904a2000aa40f000c1bf1385067dc00073a09a1e2380a07199009a01e70ad09d3f0120f00500799943d9dd000180007e2320a0747e023f7099d907909e61002a09fe20e09770099a990990f57026059940f001949709a0ffeaee0a007db7aabaeb9aaa60f002e03b0909d7add88108a60540f00000be9801d7dd7fa9d77d97a9aabac0e0ff09b07ae77aaedda0f37add201040e10ca0bfeabfea7aa7e7baabc403aaedbb40d2c4901300e97a7de27b00bb23069f4020700cb97aff9d99e77a7097aea9f3bf9e1d48209009aad7f9ffffe0eaaeaeaaa9fff79e779bc0e20990d997ff79e77979e9aeaebbf39e77812620b000907790afe9d9d7a01e03aa40f0010c1b90d09709d997b9210d0a0143fe20609c0000a079e0d9e3a9da20100802c0d0940090ffd070e09a9a7daed7f4dc1420e0a4bb030daeea9ac399eede11e26440800100adaa89ee0200df069ea01840b12010d023b9aabf3b2d0a80d1001f19b8020dbb7d03ba9b1f10e0580141fa05207b13e60727050c0340c0094010b705926410a97c2780b00b650bbc06b943009d460240002131e07099201037a9abbb4006babbfe13be09ce2080f49a901f0af802000010c2001c103f1a60809c3e1a1c074020bc201a00b714c490099f009a8ba9d940107b62018a05208011f994e008fb2a009a99b97aa0eb03411a604bbe131f00ab1f01aaa5ea3a00ba8c28c090743915e933beeec00b1f03eaae87018090fdc49507aa77e79ea7ee61d9581c8808801020607c007317ffd7e99e77aaaee9998fd79daaaa8a026402003c44f0000cbe0bb30cbb11ee997d9dcfffbf909ee01020309c00cbaeba140897d6085600eeaae42605461bb9c000c00d4494d0ffb0aa9ad7e099a9d9b9ee3b1da000ea9ee9001d7bfe2030a400a07bddd7a06fffaf70ee5515e99a430de3bbab40096e076010a400dddeeb00babfaf792020ee999bdde74201ab9a06072020948f0d000da95010563dfc09e7f2433ea7602dfc0090d00daafdeabb00aeab9aaaaeeec22050a9a6162030600d0c00a7ae5fd77de9aae9450aba613dd8f005e0109f1dd09dbf0dae7d97e9ba974000a742026301aaf4e7032010093a12d09077979faee99e799d200042057987e9bbab460020707c02fd039afb99e9600077ddddd7e9037a97a6036000`,
        hex`080fff870478003c000000fd9901209abb999b9b99ff99b99999aa9a9077eb777c1410900300000097dc14000120b90b901300a9adbf99b077b7999a202009cfa000009c1f40113099a9bf9a9900990090201099e7a90999605001100b99b0ff9b97a99d00007997762f40990940809bb9c97f20d7a970772030a9040000007bc4ac2150097997002000efa07077e95460000014ef44b7999b771099ab797f970b99daada0903f20fa3e00092010ccb799997bf9aa38001200b70ba9aaaae7a970073b3081100000bbbfb9997909a99a18009a079a0b99200017103f10ba2000219d791710aa09aade00090090fad34000c0304444bc7999b39baa41101500aaad4040999900780040104444e2104110b9ce5500daaa9a38103a007bb7959e2030747f11907800c7009a5c20103f20b077776050c41120d620000bb94600ca5e307b97ab77e0604074fd00972010b9764600aa0a373000b9778050864000a9a72010a70086007f1000b109e50120016030aeccfd009b34420120107a40107b77010029207e2010c9c7aca9aa9b41109620007c9015009021102030141f4444a499cae01020301700e30990be00600020304144a4df7a9997daaafe00a9ad33aaca20001e20777700412000fdccdf109ba909a0adaad17a97007e206020a94020ac9af6be10aa9c4000a97cb700143f4020109aa010447d0180002500ffaaada977070e0979dc2060c02044ca9a9f109a0eafdaaa9d9919107c80a044f744acaad811ac99dadd999a20200140009005022010a4ae6110acac798500a920809ea4f1012020c41502a321bb20a0a9d80a02202102027779e61199b9b9aa208060617777792d019be19c60c0451320409a13cc97d97411002080aec05044c497cc108f09d90a9b2090405201009ae7a99a0ac500409097b0a0c2403011e1003f1365212070e709fc2033c010eaaa99da99ea219927014080c8226030a460034000cfa9a9a99a8080805244443fb79eaa090acc67011f029000d12021c000ad03aa88031f70977ee04041444414c4e985038f09dab99b409060402000c48f799779970303620360f101440bc4b97f01c70e011200c091a060e17c9f21e414e0a16060417c770199e10310005b422080a0026202b304cda980020a97e0f0002010aacac19c22012000a0c1804082029a9a25a963009a80f001e121aa92152000ea60f00044411144c005b999aae1d97f91808161101505aaa90afc2090808044a4ad9a999bc7d9aa09209080804301bb9b5b9ba920f007d47a41019b6515981f7069342030a4ca3d01470509d5e9df710e8090cdfb027a97d3aa0a2090c080c420139ab93baa9a207077009922002040fea00199900900aa9aee98ffb0606065059b094000a08099fc400520534474a799c9aae59c7f22b7c080206044acccc9cc44142010704040c09044a4af7ca7a99a60319e80f00144bfc17997aa7999401097fc454120b07cc7a99a799b6220107920409322206079cca4068e80129779072031e0a12000a75c5f03df00a97907a120978004762080a99c1e00aa907786006b977046129900a24494fa16745e03200077402079779040278e1f309c4caa8605e702031100f85f102000407094997074a9ffc97c7a77a9ad9d77c377093d006300a06580140944bfa9c99cca97da201007e0bd0649034082fa1480077aa9ddcdaa2010009b5f0020909c9a9b9a7cc0009ada2007bb1400fcbf060091a49999c9a99af9a7e7254000be0b007b772c1415805044ac60007a1d08e5001e6010000bf0798057ff408000be7f06aa9ab97977c00600f700b0b720a199499999d7ddaa9a9700974000b000f30b0066282060441494d91dad1f44090bb98107006801201ae606ad7d52e900205007006043f34cc49f039946f0a9099b67090b00a005806271a00001fdaa204009900909909bbc9e01608090c941a9205000bf9b09bbb00b09e09091ef9099c1a02050e90f99790ff9082092cc09aa4c40502f99970f990101bfe100000afedc20c414fcda4aa1daec2020dc01009a20009f779bfea050c499ccf9da0d00f399b9120056289eb00b00e9b0a2082030f9e70000d90dfc061001300900b90bb0909c690040504444048e10404197cb0009ff009f0a20205091a05349adfd558000906000996402fe20304c44c4c1af4a9c78c0100a0620009990b0b98000be20704444af9d97e04097cedb1900b090207001109f9d39a18051db0609b0b0408001106700aa4140519600e0bb2102fc20509f0044140c1414ace377c72040d91120b044c4413714ac7c20509ee90112c0603a42427c2060f090bb7a0a205078bf1020104070090fbb00c0704a2050742060a960002060c4e2070e0100111174a0006211400160011500a050cc8342c9140455034001f30f9920004050040000ffffff0fff0f00f000e0f8c2712070fc10c9a9caac0adf0ab079b97b3e037b093b00e020a044414aa2128639e7cab97c2001441ab79799920051ac21057e13a9a205c805005f9090bbb0b0c20a790056bf4c1404aaddade72970ff0009bb0f09009bb0f799797940614c1409aa3baada6000aa9a7b3e006202fbb09fc091ac4190aada1bdaddc208ba7b611060220c01e6806394a05f0081100a79903709e090c0029f77880a2050fbd4fa3c14aada9aaa09162000f09e9f0170a10520605f001faaddddddade90438151f0493b0706d186064c040081d0caa1ba9f920000b0940003f00c070bf94141141c4970708aa87b0979e9f00ff114090e50714f7117474660890779e00770f09b05f0299799740c2ddccdc027f77e95f03b000919f20004060242841f91a1d0697ff000bb90b0079779bec00810110a17ce012900090dfe99fb0007053077979e480514420a45d221d06979e0f2ca34b2090c4ac595b7744050b43008080c4083e98ab444051030020f00a4300cda120f00c11971c9a20f000c17b0020f004`,
        hex`080fff870478003c0000003d440110cccccc4c092001003d770110a0aaf099011020f006ffabaa0a999b9999b9fa20f000c4202000aaaabbbba7f9b99f20703f5074202007bfaaaa900b90aa2040c4f821005fa020109a999baafb7820e03f308120ba99a0906040f5447f607c2040a0aaa00ad790abbb2040c45fc07777bfb70aaa0a00094040c4fc7fd00100b0aa0aa09bb0c700004720a07f50e3100a0af99000617fd077770a9709f30ab020d03f7007a70b90d1095f0020405fd00781000af9f8bf0020f0031e007700070a9b8fb90b00005a10dff000e210a9c7b099a0c040bdb1c040099ae69f00007720a081500077773baa90fe010000c760a0de31c6e240b900605020606190070af3b00a405061b070770770862010aaaa8000410020d08130a739aa20f00161607077a74030c1003820f0024422200047744c3e0220f003a4a5022010c77e82c291a720207759745fa0c381b7a020207c20b0462271b70ba04020a0817097603073774c7f822090fb09a02020c54740f004a75e0220f002c15000ba050920f00b0bff01c0010a0060f0006122c7ba990b2030be83e060a777e100fe02800220d0e043b97997f19b4022203080e1b7bfbb9bcbb9904030c720805f309009870b90b95f04a102203061c2077fb9b9909999f9094000d1c7200041902030701f00999fa5004103cc61c0a030b7dd14bf510a4000711081f00199df0409e202ec2020c1d0079b9d009b999fe1bac00440d020103b25bb99f9a1b902017000c01020501d100099823e20bb5e05010410001f002060caf3909b1f100300999fb90b32a004c43f200051f7f91c3001004f0999aabb600020a0a419101e20409999aa996000a0005f701877001e300620baa96000a0301c00e70c000035110170099aaa7c20503f009af999ff9f3b40bcfa0501000f9aaa9b20404473440439808140b90bb04002cee0204414fc35400170bb9bc8202030012000ac1ed0bc019b99f5b0a00144a003440cf9b9f19b30015511014000009990fc6900200047747700999b39b91a6001200bb0b004002710eb9c0fd620b961a00b00b0c6be02b09be001b7802350f909bf000009b09bb08200007100eb1101204160f9b9a016008fb0b9bbbb80112050766199fdb97603a090900bbb99f1bb80023ba00120a9aa00a00faab0b00b8c014001d6403f40aff9b9000a2000aa9a129bf99f801017b1b9a00a0b9ba0d804d901ff1020b06700c0140590fdaadb06b000990900b0ca40e0c01415a097055e0009b07c40113d80f999090b0c3d0087a09a0afb00be0020907d109abb09b060000aca9b53010bcb00bb4041ff2f42b6009b0afd092000b0b9b9bbb9b057bbbb9b2020f9de00f94b049e7800b09baa9b7d001601bbe30bb0b1116901a7020a99abfba0bad4009b999babbafd0fb5040a0bbb00b0bbbc90014000bab9aaaaf6009b970090bbf00409f506bd00bbf39b005431200099aaaa0993000a0600f7109064004301bb73b00010322b0090ab0a7a008da9203000a919027803466200f1b9871782002040bb000bb0d8640301406701aa0ad900b0f93cec05202090a0ab90bb22df0013f999c001cb11b0f4011e0020008fa09a0b00d5003c0201009b33b9f940004807999b7f2040201b0bb08300bb9b201002145c009f9909aa0caf2030c1000bc59b9613901f102202a10090a9d7acaa0a2030002000ab99df00aab9090a5f100bbb9c2a00e908aaaababf000e170a57009b0b8c00b95f01092010aaa000ac2010a004009082010a3eaa00bbb0aa0b9b1d206101b2a010a03b004000ba0b3e0099bf09a00090aa0b8401a0d02411aa0156005c00a9dd00aa0a0d90922690a0120017001f024010a60e100aab7e00df000a2d109a50b5007100e40020100a7c10aae0110faa00ab9a1f022002dd02e20270021209005b0020400aa9b02641920110bb8f1440000b20201a100ae7a9a00a4d101f200bbbb06df0a0120aa02010aab019000bb0ab20200a37191f0002122b20623410bbad177b010b009a9b77040a5e01b06e130023010707ba017820edb0b407b09ba0000b09b007b009f940002300eb0019017f0030ff005a13fa063e009b09420620230239449b6a1146109300e3001720690023a0aaa7096f002100b98520dd200ca400c3160000ba110e1050042703dedd010b00a0bade01b0bb005b104020f210e0009f1023107b121d0631bba10160028c21aaaa6112d90300f500be221d0060144000b922e5113821ce7b12ffb9b099099f10f9a9f080201b1005206e00b0b0f9bf0c03033d219b9920009932da40561207ffa0b0190b3e028105c9117a122065201f0073214401fd04bb04001f07b060228230b3237a059b99981b0043a0bbc2049310c2225d0099eb00024f05098101ce205a154d0102029b31066114000b1f05310132103f016b03dcd922cf009999a0470199cabab030bbe301009b093800aa190074124e000ba0c301cf405304063e11abba2500741112006a00274102ef200aff109620b22513104b0320501e8a10bb99b9ac4000ef005503c300b0910c485106008304bb990dbf5221ab0a731445002010e13292a702906c1320100ae4102b139fe85e02b90047000b6d1000fb0f3d90100400aabaa933024d0d4f9f0bb900ba024825abfe1563ab9ae5100c264d00b90b3a02783215910403129faa9bba2030040e058202a06202d3053c12ec258f01306900c0131511b405bb99b02aab120a8e10ac0804900024fc2104004e0131a0521042000f23b0a0c023f7248624009aa00e024d00a1002000af240a008024ba6200ff21b0a900ab105d909c15fbc90aa401b010107c6d04db2409aaab0a0a11101f09909bb9fb73017f020f10c9aa97001a05b0c731d60aab903b9f9b901500f9ab4012fc141c1d240610ba00a0d902da02a51104e4049200ba8042023658176817f70002ff2600`,
        hex`080fff870478003c000000fd4401007a9779aa774aff44f44f9aa74aa4a7ffa49a7999799977a7ef4a99aaaa2030949799fe2020ff9aa9aa4a47a477a477792200a74a9a20503faa9999aa79aa01002000efaaa79aaa20007979477e4070aa7a77aae9770100fd7920004a4a9a777799fa2000fa2060a4aa77aa77bbe77e2100a94aa44700a92fa99a79978080aa5e003f10ee3800aa9a9b6500a49a99fa202099c040aa9a997aeed8201060001600a4942000a94afc4a002040a9a97a99e7eefe6100a94a4aaa4a979af8300040002060ba97aa9a9aff9a77ee7ee7a9aa9bc61710aa7a801020601210a40fa3fd77e7000a100400794000aaf379778040f910997a9777f9772801bf10aa4a7a9977f1790d112070f500977799a9fe1d009a49a4aa7499a7b3a97a2a0120304aa44c01a9bfa4aaa444944ace107ade410197a977a740509a77bfa97a77a9e7ee5400aaff49ab79aa74a77a996b997a8f00a9204097a90111ffee9e79999aaba979bb4974ef004979970071aaf27900e74000e800a9aa79499e6200794aaa94410100419adf7aa97a7ee7403194993ee2009a99a44a798c01c040f7a977aa1e1077e799aa9fab9a99a944fa01f20149cba49a80409ac00101107e99bf9a9994794a94f10077d05412a0400012402077a8009497fdaa90009a79a779a99abd4a00427779aae75310947fa9aaaba497a9942f01cf9797794ae050ee00aa77760800f4a4a010794a9ac101739797311120604a77a4a03259ba6000801099999401794080f7a444ff2000a9b9a497aed9119499798f0097c0409911972000bb319a0049ca12a412e051319440209b016000b99a980001023f7997997799776050ec00f7a44a4f80109994a97a7797a9a9220399977920405394976000e501f413127aff0154f1020d027980504a1803777f10f794a79a5c00494aaaa4f5773e10974040aa949a9af64021e9a9c20074a949fa319aa213a30040414a7adf11e01207aaa99b43009d011f00a200e040ec72018031994ae10099a999c1aa5e00bf00c05050013f02ee778b7e947c139a80001f30c050a7ea9103e72100970901499a97d39aa91f40a050773f23ee770d7a5d009b94db20010360615a41881e0339025c00971d011f10a051aacda9ae01049da300d302aa49905a21bf2060402214a4f713bd034461a49c001f504040f2109a497010405f000e03fc100e000300e04077d601137ae0c11082009a1f00800001108a0052b71803e9401135029f0497f8c020ed004051a94a997a7e3b777e00039a994a5b027e100043206053020260319f04180442202071a61300aa79df14a011a4a0009acc1e302050a44a40438013a4aa00db031c116310005240020120e020670104014080517af10120501c05fe3090044220404aa015604080008a257741228ce075c01544943505a9010150797c60550013aababa4aa4200061ab40206320e0606010a4a42000e0b30462029a107e1020a0aaaaf4606323c0002011431220a04a9a580340000108049b23242220705a15a45d00d3aa4ad813803097a08099aa434bb4bd002100ce033b00a760c0a7994a44c0204304a95f11a99a0081a4000199a45e0260144a0040222342408111212020fc127d12e06314730020404ae21299a1017e01e112066041a49720402527bc13c300e611384040fa00a4009999b77f1140311c2500c0629aaab4d601a4001d0070fb144c001d04a070baaaa43602183c032101640179a91c2022114050661721994940005d049977c303d421304040abd516b97f11a4aa054bdd1679a202c070a31008402e1186dc00977a6300c064d61001909a98bf04c112c07344a43e50c5039987a4f47a8100a0702337c0009a84a3000e05445f05832320803243a707794a4420201e100053832156220ed7014aa47ab2139e11c090a20414bc012a05a74c04a794018010c0407ee323d4ad99a94b9a5400e443010d064a03248074990a905b99a9a7059977c005791110fe8090a49ab9997a9aa96fab4a49791909aa9aa604e01f11c042c0243d02e901ab7a995f974aa4744a4d06a4c062de4010aa99b9a90508abe9579777a98b029933007a80800d9aff04949bc210040148006a0208a5154080b80549a8119d01be10c6009c090420804aba4afd08c200792177840120008904a0709a872247027b4a94b800faaa7a4a53113480803c00aae9169e9ed7015d00f2c11097208026039a99ea99a3e770f91324298e004400814aff9ae997eae977e90e1c980127049a4a9753002050d702ffbb9be7a979e9e90e9500290597eb1377720020607a1e751997e97907200062006110f0ed042048df3135037a77ee0e33d5e01d02e6024477f6022060cfa99aba7b8000b100dde064dd092408a9d20a2080aa9aba01ddea3101dde0777c08aa44734a7aa090200099979760000f00d0e09ec91a85088e062060ef49aa9a7bb412e00e00230e9ec230cc1420709b96004000bf0eee00e0a77e03019af03613c07076053500ea77090e4f000097e0e9126100a980801c84080001e97ee9c609a2002321e66080a7ba3c173925999b0ed2811baa61102040a4000199007797a979c610a99ae78100b0c20041002060e002dda05319fa61ee280a6301230140b07ad013009b9ab99e15aaeee55160907924d1098801e9bb0a6d1879e2102080ee91034999ab3f087a97a740da02400020a082089a000200aa6102e0cd03660020704d027800a799ba6f4a79974a5c0749e74e01de20c0ba99abba7f00994a92a415e9630520c0a4cf01bb03aaff44797a97979a9a97f0c00060572000d60cab9aaa9bc034004e168f05a0a0b42bfb09a97a61aa6b1bca001c0320a04a945f00039fab75030127e600470b6070401061fa1e013d06800661057a9ac121c22060a905081d29cb0acb1274a9cc60b0c000aa4498002a317777237aa7c0a0b3192113a99713c21738d31d4060960044a494ba065d00480907410720009a20a040004450005d990905a9a4a9ba04970c0644605040109a1f07c710a6014aa60188c501e07140304a2310a702420a7a0197e70460b02004970bdd260610210d219a60908d027800da2d99c11040e000df00df1724216b014000407120400100802000c714cd03201040536e143500a402dd01a47e003b15ae0d6030`,
        hex`080fff870478003c000000ff44444fa0aa4aa44afb44f40a00aaf4444f44fff4ffff4f4444a400f9a01e0020100aaaaa4444bb00900e2000000a0400a0efaaaa00a01140444404ffa04a44449099ebbbeb9b9901000903000000aae799a90a2a0043004444aafe5d0044f4a999aaaa4af5f45900ff0300ff44a44ff104613060102000aab949aa31002a006b000110a40963004800f66020444a19009990d7aba1aa01105d00800020000a4040a4fd400400aa99e91dfea0e88b0024202610002060004a4aff44aa099ae909a00f2349a4e70093101e000a61202010ae2100aaa4b0bf10a9742099f3aa4a4030c02044a4a04aff4aa4aa9abe0909a0c2020000370060000811403044a4fc1e0005009f004aaa090ffff400f04a4a0faa0adc7e10204044aa0aa3109499ffa9aa0909000a4a008f90a94490a400a04001000aee02014494003a019a9999ff49909000a900a0fafe6051444440a4a0a444db449f9900a0a425009900e39f490601821020304aa4a0fe06009fa9099009a0a43e7f11ba00a990004101c010fc5b108211449f090b9009ff0044000a90099a09e04711a0603f018010590009a0aa3d90c1019aa0a0a020902200a6201090009711d701900711a4b8c0700120202000aa90850090bf0090090a0aa920c0a905902200aa7f00c800492260800100d30fa97b003a02992700a0002999692220a00920104480201d00b0ff3020e0c0002801049060e04a79046030b811909499008062e6e140a40440301f00fa90babc402020a04404a9002020997f09a0999a90a994c0e0f74990006030a099f0003b0904a0d0afa9b020106510c4e410c0e094c001e0001902a499e99f5c2060a094d9019999aa3d0a6423040a499040820110bb9f0bdf010900f45e03af709d00a073012097000a090abb00e6130090a01e0220c0909be9b7e99ebb9b01e9a0a10099f19a450120018071f490b90affa0aa0f0ba00a4aaa9fffff00af0ae810a09190ff0e4aaff44f000040e30040e503ff22c0a0b9007effa94af4090f4099a99e0e000400400ae5022080e9bf9917f74af400590249f06e117f01622040709ae9a9aabf440440af09f020109a7090549a12a0218e004af40a0a00067f0044a47e1480a03901a8042813042e3020d0a47801cb040e505f2020b08100e513a05420022303004412200a268000a44481106020a0600221102440501211aaac4069050a1f120111060071defe09152d307a007e2100812f991ef70a7e50003e12e054de0130e009e9a9cd43440ff84000e0016091f490e9aa0901a06934d104f3059f00041120407804f799bb9914400aa9af00bc021540809a99b99e140240cdaa291090a9dd0040b2f44fedafb5200afae4059fa90a289d326035d64094b705f098111a04482d0120606364a9130580209aff04ca40624a9441a420101d13a00a139a40db2443204a5b05e13140203e170609a09a490a880261334e5461aa04099600c024948010d0c00060105341e001a4200000a486b91094a98900400065202040a0ec94061d00a0aa45009449a4b89e32200040504a4404941604801a0740003e578082d4264c0702059ac2800040c073ff16c01020400aaa8c204040304f0a8300440120300f0a60000ae0000a201020211f10851001a434272300010040109e00c0101f200ba0a4e30704dd052011e0113d31904010e010fc00d90204bd052021a0882011400020204a9f00bc029a0004954940519abd03402d00c030a03e5d04e9aea4aa0480312200f2a0000940100051aa00909e194f2021e041499a602020508b17e3af4a76012002a0000a94f97880306054d607afa4a0aac0117d0a8f004f0f490aa0a0723c1b01de00a494a99a9918a022807d056910c0332030ff01d011e0320be80002c0533c01a07b18faa409c02910a801a700a21401303a11a0aaa79a9ea4c0056842aa9d110a3c0043d313aa00ee0923222040e1992107101480205704aa0ab9302010fe234514df06aa0f60401e00922000f4641920200a80009b00aa41aaa0528101f50220105f30aa3109807218ff33f1015c14a201c742ca08aa8140060013102030d22003216902a4483f030f1267019a2e0620204a7a106c501907094aa48f094a04402010e0327a508c200909a08c022010c0509020309d013e042010aa710145009af82050b5048f00aa99b9d70e80411003219210804140200300e0099e39a06b30ce080400f0250120603fa0444ae9a909c1052120f0bd04c4002051e010faa4f409303108c005b0029011a4043f102060114476170100fc060041078008e01748a0211a215205993d09f1009ac8008607090a9aff1320200112350af4e70f0909d4006a19a4f499c1a45d01460320112010a011949b94ef358100af9f15400334fe10a445a482119410109b3a4005aa61421cd20030110a0a4ab9046f03ab110f0aa99499c0529301600024023816009400a81b4f04a93e02e062920d1290d913b603000e05ca139a78061ac043a010909eaf402050e0ca082c01de31a0222000ea9b4f83aaa0b62020405f57600760200b448400209099a01920516104a92600802010bd072a031d00c0509900c222aa08e00340502000992d00311680312200b7a44a9460604f992924aa0040431c00981340708001c0000057e245114a3606ef10201090de1ba067c3562440102020440b34c0c994550bcf3721f4e02a711420509b139473122050c83f124080c02b4076078d10f4fff840005f1260904a449aa00053904a3c045500908115a420cb825e0240c608e509a729e144807b0ff300fa3c0d5f104400a4fa79f41f3620604aa490f0fb3c06ad05aa0f9c02805d3844f30a05330201004a1c1081327f6005032c7b5c16699420c1b818a45e0a4fff0c02001a006d03e0965a11ea02a437bb016a25004061a5311f405206050020904121c51a0d00de1944f436034347bf5723300c641483000f40e50240635334b50006a608a94ab804830cec13e087e4149d00160399a940ba04c1080a00a3124010`,
        hex`080fff870478003c000000bf440a00a0a04401a0aa7faa4aa44444a4a01e00de20004faa4a4f20d044aa77a4444a2030aa4aff1eb0761f00aa4a0700a4aaaa2020d25d704a1a002020af2020a00af021102c3003200140a4aaa44a0e1500afa0b06210392024101c40594a59101020a0004010f416107e2080aa44afaaaaa01110427f20007200ad00440020504ad1000e8710afaab020100f001920f3105286204aa1004010044030f43a307e34304444b0bb0a0bc700cfa0aa4404204101004f4ffd441e304444077b0aa03f000a4aaa4af440419210d74a444a0700aa6510b0b7ffbb00a40aa04a4a4fe30a40205019101c014af40aff4a44bb77b0bba4001fa00aa0040060414d009700f94aa110590070777bbbaa3420001e10b0a210a4001b102201f7a44a048d004af4700beb0aaa20100a3f2000f40abc03118020fa04f4a44f00a4f3a0a43900de300000a0af3f00a04f4a4f0420004b01482000b701c300a006008030f4fb00e6c401a440203001100400aa38430020309c00a40b00210040008ba4fa2020a4a60123012040b0f9403d015b110ab7777b0b6e2700077b778200aaa07f21fa200200be414fb0777777ff0b004a77b7770ba0b7aaaa4020500a408032f4fe1e00b700ab04777bb7e7bba0aaa40001204a0aa0f63c42f47a3a0000a04ab0e7b70b7b201040404f4aafaf0040af0a5c01ff8100b07fa0a00077b70ba421013c2040cd02004aaabbc310b2107faa00a4bbbb0ba41901fc00416201004f040770778b4044ea02ba9d01800120804a7e120004a400b077fae520f657410000c050ff0aa440bf7af004bb07abe61200e1002d01793120301300aafa705fa0077ba7bba801a47c01fc4340e040a40407004477df400b0a007b2901f470fc0f0220a000a4774a7407ffb070f0aa0ab440f4f9bbe00020e0af40b777a0ffabaa7bbaabf4c7b7fd0720c0a07a77047770ff704774a70077700bcf4aa7aab0a40020800770ff0700777707b74a40ffafb704b04a40a070b94a2040a830b077071f000b7f040744f47ba44a7701c9773940df32003d000120a0a47bbab0d60100a077ab60a0ff7b77779791c907aadf070a774aa08b01aa7bfc194160407b77c719119165bc9f000723039f02744740c0ff971111117ba707709a010374f801040b1930e7407bff77d7c9cc1979b777fd0769027b00000aab0afc830120707777c7ccccdcff717777a7bbbbaa7741bbb60007129c04406020009c2000bfb707ba0a00bb7600aad0be120100c06020007ce310b00a0f40440aa05d009a042060d512ebcccc03310a3802a0a0bbe07c022010e73020100140b70a403e7c01a40baa00ab20704051426501705700f730802020b07b0200c1b77f12a1146a1520506150b77777774baa2000aa0a708090d03100c3005e0028004b7431bab0f8e304c972423070b77b770785071610b0871040118b201200b0885b002000261204134001702b100713bb7b94032500ab3d000150a0520e2e000b007b5e00421117702090e7007bbba510c401aaba77d8585220406721b0b0c520a74be23e054ac633e0510730b0bbbb8e2000400aa7210312103d000ae428320e10b0200040100abaabf0fb4003304070fe1077b7aabac700b040d816441020f00070bbe09f029c11bc22a090602007b4b0f22c040a0513c0d0007077bbf0fb0499255d2020d07bb0ab77e10b83160f1060d1ed150b000b3fb7aaa4b7bb771da00a51df4004a7bfa718067777f87d02534060704a0040740b7fba07aaa0b7a00bfe53b8d80440708e06b0a0702a020061bb9d027f414060c81740bf41041f0abbb0000b5722651080713e4b000bbf40777bba014a06d44e00a4100a4071408407a4faf77b7bfa61060a77bbbbe147dc2520603703c01770a74f3e7f067a77b0070b9d22a065de0818bb4b440f2000aa4ae7777b0a2050008100bbab803008bf162a02a400bd162060aa164031ff640668070d064a446904a075c0200012081710861638133d130007768070aaa4650777faf4090927ffa40a7c0021000ae50420501b400a640740af7800eb00e131f8281220609804a0444f00bb85aa98004015207e3320304b21aa6ff07a7000c20207a41d22f85c3702372020044a07b7700770abbb7d221a102070901041017f00077770fbffff9f00d82162a4102031a0aace017b70f1f0a21920f00106104704baabf1703807d86420a0a00aa7040fa0a070b7f8549a304080b7071f0b04b7bb4b3c212f002814f400415802701503040b44a0cc6a11e415b00b2020a755a0a04b04a0fd084abd00801077e00100e6202030e00801109009b4051f10e20181ba2080c00176007109d509bc180a0fb77b07ba251420412c15b208fe1f3aa44a770ab7bbb7a0b40120701c2a3f4a200070f0060be1abc0116040e12a2020f4af4a847e08ac04ab8018e0405d029f5aaf3e0b02a477b00bb02090242088d81ac1088403aae30188212050b028170416002100f4fb0940b0105102904090f8003b110100ab28006121071ca06900010a4aa0910a332b222106120207a48063601a222b1f3b20204faa007b0702465c21a4e04a3c9b0b22120ab0bbb7c2008039c21b034a1801002120232100bb0a784a1a6059594b4444b40bb909c6601040baa708a050bd6bf40a01b02318190082109502ca351300624141babe151d23d3029a521808001d0090342ccd1922003920a0e13600354ae0150ce04042409a52a5024aa44040fa13c0203a271c31804b0802afe300c64111040a80203f20815aaa70b47510e20baac000ba00e11a4be09413de3c40219d002022f4babb030a4b5d075d02c0002040002c1f215f4af4bab0b00a070ba20860c200e2405c5205200a17770b0c0a60dd11680c803b0170401cbb00a617606a1820209b7c3e2da70607705e0341406802602d1523a041dd11bba10cd0c516408d80252040f411130440622000f4203017208060a444630c181b0110122060440ac04016002c0142202040580e6221d65d2000a48510008322cf12a0405a9e56103a1c7f1d600010c04001b0403016004a2030530b20e000800d540e2030`,
        hex`080fff870478003c000000bd990130ff99b99b09209fffbb94994444499999dff999f949442030ff99ff9f949f4f4b449449df9494f9b44b200044bbbfbb9b9ff999bb203049ff44f9bbf999994494fc41301f0047b4bb4bff99fb494b2020494444f4b4fbf4491e004f99ff4944ffb94b4b447747499be744994f20300100f9b499d7b444447100f93d0049f99d996500f9b49b20704400b4bfbb4494bf44f44d0004ffa0aa7a9977449f94eb794720109f40109fb4b45f4b49949fbb6d1074d7005f0077b74499203049981077499949400099b94b9c00ff94c7aa0aa04a74b7f99b2030d7104f4b94f99fff49f9449f99444947ff774744440aaa4a77fb9b74200094494944a7ff7794bb4b4499f9ffffb4f99f44747477777f77070000a074972010ff994477777477f774b3bb94bd0044019f741100777f1a00a0aa9a94772000ff9fb44744744777493d44360194ff94b9c1002000df1c0007007a09000000bf49947477974f720049af47494bf9a1109f2000776f4707a0a7070000001800ff44790aa047474977f744b4f48601b49b79771fa77a77007077002000a0103eef00a07a7f77bb1e017e01ff7b447477aa777a77ef7a74777aa010744710fe1111aa44b74bf9b7f987b49449601001002000c02074fb77c71f10aa7a744b993fb7f4b94b997b01018310e0b7002000a110ef00d1007a9f4fffb79bb94b49bbbb77e1472000df002020270047770affaaaaaa004744b79b1bbf4b1c027777b70020302e11fb77a76010000a4747bb5e200049bb4b772a227b2010f94730011f0000aa0a00aaf94a03018a01b4bb474fbbce830274b7b700013e2000a0bd002000a047f9448201b4ffbb97b4bbbb4499bbe57720004b9e30a010a0a079ff949f9f999fb9bbf431b480027101a002497465000021fd0aa10099f44949f49f9e63004bbbbb994900a00074f85f10611003004074444b4b4f9b49b494e6104b01b4a010fe5f20a0a400004a0c9717447fb73d00441e004900e9027e2000770a000001aa4401fba07403029474b794b4cb474b3002f92030b70177aa8f7a77a7c7b101e6013701491377b489122000b4600020212311f97a05008c0177a7a0744704e8015002b420206b1101502000ae002f4a47944bc8014420201a40704701fa02fc028e00a0447f8e12622050747700e402080299990d11df70004a794b6c13bbb438a000c9118e014477441f00cd12ffaaa400fa774b49f98f49b9bbb4800376105810977974b311a110077094770e032f44b9bb442000aa7c001f00db4799d3114947c110474783444bde034411271341101f30997e7b424744b49b4b4fb1031c201041004474947a13a0031e30977444941003444a027a0110857a81109414004204ce01200047a7944449e1202010c140009433497424000a149f74ef204b002010002020580191147e00946303c300c0cf205d002000c00077316f0097776549a314f9421440004bb42612fe4914777494479944a9b97a1800c60399ff4f9d009453444b900420207a61014991008b7a4943004726049103c514446420305f10479c219f107794ac00bb49443100494bb420207abb77471e1444f47f0610993947aa216200b9bbb940601a002ff9ffa7aa200047cd14c220e69e01bb4b2020550244949faf79a0aa4ffa04a04010a7c5aa20004b68052010dc007744e79949793602d7040047942f7474aa7aa000b461012000f04c10b60004027800447f0aa06ff447a4aa43114b449205aee0124749974000941e0097ac0b03a50377aa2100944101bb5d4920244947971b22742403ffa00a7a9477a7aaaa0ec2114bbbb960104d00f600b6107da4ee01009747aa7a4110834b9b80221d101d11d9008100742f00707a47bf00979d10d305a000031e20f603c2223605aa80004ae0a0108201c0405e00602577470a7f70077a774aa77a3600a020100002fd005d0181004ff611773f97144a799a79331023119e2020949444f42e12130074cf7a4774796701340094b4ccff00203044741412c12097448bf479291147d206df03201074cf979474f94020ab15a794e374490700a12120404a9944319f5000fe01960047994803ad228e204049447a20103a2706019983947989009d00100700232f06940f44f9999f9d12e8003e020710002e01a000c0202e12bc06a1301a00200000c322200000212000cd0302242120ab117c0e10205074749974941d002035107800c8075d000011bb010040201290229419003b10944a07ae209e014020306220d81288312000071044ff040020507a120130851382300103c0233f10622090ff20509f002040a444c50280bf20db0023016510202080146900740794ca7963331700a010c50720200d94203079475d0563124400a030f0911222010023df004a0a01448347770112e02068103f25c0600a274a747a93141b114f3f110400fc9f124010974497770a707faa44777947994f8b14505f218d10a101c02294230647a105802b17430020248001e211a0030d007731a9200008100300a7440d183503c1b4e201e04282253c168d030077457fde12473f0461012033a72220be4a16a747a7777fbe074419475d034021749720008f007a353f07a079777f44400320604ec00074a44a3b03670447c6061e07087aca7a475d0020008010e6ff02747a39062c08c0aa773eb015aaaa74779a4020e01054eb10c30247cc0301ff03aa8300ff7aa7aa9a7bb44bb48c001a401047a75001c7272104a781472b082f013f02c0214000b50097ba0d19a00508007a971f007a81b4a20540273f14c021fb063910aafb4a4a09007a7b7444bb394740245517744a7402118004ef00a04a4a28009a77740f4b7b977420009f102000c50069a75d0001004ae004aa94200051b42020aa0820107f2538a0e0100fa9aa7a49401001092019110a73747a3c3067090a00a4b10964760505199b20103b0274aa8348f6c618a497de007779b7775147a024af064030a01f00aa24006b799ada09a7d8077bb7aa0ab28d02479c00511a000a3f10000777aa479516f8172010a000da118c80308005a0a4dc091516d1097b7ae0397920907aa7477a21100f7aaa44bb200077044010ca00fe1c001a00000a40a7771620307a4b4020493c086f0aca176194b70a2010b00820107bb7a01af8ed1496183406940aa0f707874aaaa740000200b9074000793ec00044770410f03301fe02326b007a2010810aaab760202010185f009402c658aa7a0106070018018020003d04d10a1b290a49ff015d10aa03477b8011340800145a1840502100061d1b4a7b000a2d041a10c4102323e8b910f80a82104ac0219ff9fff4190760100a732b77a7ca0c874a0aa0a21060206d1455180a731001c00267101a11a0681630210b6010d4005d101c1160315d00beac110a70a447aa602049b39479db10805100a0cf3ac16f7494a777c03c9f741b0150414244222010121477603d47f718901e232540eb1a2803b9a012ee14776374a72b1101600101a07a7403042030930c479001a2521e1001008b18c0203041105f0ae211241021100aa0b3a74a840b2040ff994110a7943910a712aa09107a2e1a003ef98b9fff932ca71920460b2a02aa0147b7013a01402d9c34c8086203c3030822140a022e0594404e0100a3124a015843005c02c704949f0b059440188280009f5b0d9e26ca123c007c009f8349f4e9154060390676051f007a8377f90600870c522a2070bb1949ff777a4777f47f7a4423bbf9b10e16102060f9190c3e06bea2069f7b949ff91d20f901442000`,
        hex`080fff870478003c000000ff999999a44a444444bfa094949949aa090044ed090510a440050049aa00df00499999942010a999aa0a00a91b1099202049061040d700004a3740a44900a9abfc2070051094790000aa999b99495210a79a320040209bfe2060a4440000a4aa497f4407744477974a2000b54716109a060074940a10aaff4700000aa09a9909fd905c00afa999990a9ad609000a9a5a000025009900be4000490aaa99491700497b9a94aa004b4499492500af499409aa01109a80000aa74944499310041094b61049d9773c006510a947400099a9d14ad83020707b107a12300000ff4494909499a4a09a7ba9a092209949ab409c00e394790d001701400049aa949f49999044943721e500a97d4b5b00947994449443017c6011b80049994944b446112857104e210331948021a0a900821137aaaa0a200094000800b500c794ab47203088106f119974fe40209470777747944a3f99a94077749920105f11daa30174bd0074491c004000f63f007447d201a9a0000077a09a9a4d004479775311fd747800a4409ab99b94ee4c00499494200190a99afb4490ec10940a777777161301a4900a02aa7c005600c000f509f901ba360077779774977777446000700e000400949d9435000000a79c01030209743d002000470310747797af109e4a11000074a0c200ae0079cb77778400992000c400099a679aaa406e01e0004904bd017f7a44747977479039019e6700794744047f0002014979a4e0007c0199a047742e01fd7a3d004744a7774774d9942000f900940aa001a9aae7a949a441021d1074970ac3009920006221d702e00290a0df04aaaa44791c0077a73f79079aaa994720009f20ef9449a94a200149a4a0ffaa99aa99a47a77e7ef57cd9a4a6310447a99eebc009494a94100aa49a9ed0a610044747e0057dd4aaae32097c3017a2200902010a0db94096700a0aaaa009a9ed79490997a020acb01aaaa27a00040a0018002a40d000422f17736011701f3019999aaaa781b00c0002c000a4a99b9fc02f83f010130062344b4aa99a9be8003a04909aa9a441294f14421304400930194a9aa0aeba4aa400099fd00a974470c901220304744a6118c12680120003e7102a74a49aa9a28011423ce014099a9742b1220100499f3f0a0c100130099999a99c1b905105e00320000110513a0a9c7aa4aa9e501b10166039499ff9a49a94494a49a00fce011a501aa0a990a4ab45f4999ba994a3b00993f02a6ee00aa0a3714a00144d002900f09b0949aa6130c02600031038f94499a0b860160132d119947a049a986035e031901a91e00b0440071132000bf0199aaa602a4d21800993102f5009a1403a9a4f834132000ef039ba9aa04a03e9b009ba9a4a0ab4e00aa04e4f602ba0074200080029999ab9e0f009a999a94c704060194859a8500a0f1138004c002a403a0ff49909479a9447447fd774c03b44a94a9a9aab020006f009f127904aa4a6a0197ee3403aa44974f0499aab0f1a940403f20ee01a44a9b94df7e77aaa074bb0044abc3aaa020002011b5007e009a99ff0a79a0aab9905ea999448901fc11baa94f0120009a9c75118f00aa40aa9d03ba1294e2e304aa7104cf0320009b9999f7b99aaba1000a9aa99a2ca8026d009ab9cb019a38052010849f205f009a0c024b025b000120aad39a096814602499210190a929003011230279a000a9f30260002c00250120a9b9470147a4011403f194381520c0ff04baa9990ab190ad00db32200044492080aaef909a0990f404494797b17ae1029505e000479720209b7ac2000af20344a4000f9e308300afce0060002020fd006e01aa7f094f040f0ff0000400ef0f000fa0f402494947fc0006bc009999baa9aaa0050be200a0e500e700df002010e9027e60459aaa9aba90043c00905d20060040006706774025d1120b07baaa9021117f40ee2240006010d820215d111d00aff04020f00f63a0ba602020501e01a9aa57100a40709b20c0abac0401802000690665772080a9fc5001209abba0100c2050d406aba940a03202e001605058201060a080204979a0900a609072e010440506a0510aaaabec053f000ffa00f0ff62116011388316a0325917a940fa60013d30204021200060119e11f501906031a00131ab69102040c020b9a980017b027794f0aaa061a0aaba007105a92300a09002410060012320a002dc4f042040b99ab9e10099aafb44a90471aabab94994a544c0309a7d010708099213a41d44c5034a940a0d0433152040309502310326009e12a0a0870057035ca0004040aa99ab1a03ab282384012480030980714c00140093109b0c5b052040a9abe00120001105e000f05800b82006300910aaa94a44d977800056149a9bab1590a4408c23a0036b05ff0370032000aab603447a0042010ab20314170c000a610070e00120101f0083280a49a02b1001a48e007a05c1100405200060244e03ffa0a49a9a9449d7a929777d04a4109020009a80147510fafa004a62034747d70a9088370091210101b94010e0249f04a07fb97499474a474920001f944aaa090aa60440252005c1b973003f00320600050e199aa493a9a02005a014447f079415a0e605014a948707590749a994799a6c01203004aa9bb93f009fbaa49994b496041f06091f49a499a00958082020fe161b0a99460094b99529501a500428700320302036aa55069aaf061901fd9439069ab49a900a49e82020ea065700aa5c0699449b789b169e087401a00a994bc0105f949b44aa00d004ba4f18b549010aa95b0694b44c029a530a4b2010e0069a7702aa9202b4fc314f219aa2049909e026941f40474a49091a00db24361a6426208e05942017600794773905380f130130a7184744748f015314c0810aba01271b1005d5116f1aa4490841009601e017a0e0070d01a2180130eadc2a947602b9f002aafa49ed044000aa9a8f079474476cef190130aa0a0e23aa90e608849a03971090b506e315ef000600aa9b0a4022000b4acf00a0184b249a18e005a75d000e08496407a028f7990ab04f10a479749728a339bf006c0b9a5f03aa20004b003e8d014a44977474b609b30ab1995c09fc000e16a9496029aae39aa44b04fd29e300097774861c1a04490f02401cbe00eb027747a977443c09600000160ae000ca190344a000994107ab0a774086390a55754509e019cf0ae50194d220114a80020c10747f09d5cd339a79671abc0899998b00e012f39790de00603a775eada0939a4489103a02744919a01a499f999a4a4777dc00790a975f97a000907a401049130174c02abe0b991d0b9977447c0a2da7de07447a4200992e08ab0130e000f601200b121a0a74c5000100560e0b94bbcc2bb96a26aaa4023197bf0af500231b77afe016bc13982a034014670144947c31d204774377706101df1c4901a026949b04208c07ff0a421120005a1b4044208022140907140c745f1b99a011b817251c24f41b4010aa340ac6000a4000b51280390ba54c420b20172c012b10531c4b006300cf02ce4c270ac0002101812d340b0b447a60184a20102e102a03c02a29992b1a5011a42000470d107d3000e50960006014df0c2804a5024e253a019b99f99102009a6d08480499e5faec010a6804a81d9999f00ca907e12aaa0fa01cee5c7b00d70b826900041e118910e02de816ba094991a95d09432d5a02a47500e110a4a0a0000c3a391ab1100910041110abb0ff0620200c00831049aafe03993fa9ba9b999b0919057f00767705aa904000b9990b371065bb5300aacd06a60049a455090663330000`,
        hex`080fff870478003c000000fd44012094dd70447474374744440300077009100120eda4201074740a0077a474f620007444030007700747ff04004007004700407c20002c10a7aaaa74a42610ff4747744a00704704ff7477477777047074ee60409499a04d00747777fe0c007400a774704477b777077e0b0000005d007447749709200066200d00001d00ff770000e007aee00edc40202300aa44aa81004777eb44773500745f000470e7ff70400e4700004a447f4a47447774d9092050fe7600074a77e700074053047e80105400449d00742020ff74774a04407470745e6000007ee47e400044b3007f47440409a74a440800fe030007a07740747707ff0e0700e4b74400009c1e00800007dd40fb00400047df440b4777702c107447f7047704a04074a44a4a7c08004b20007700474760001f0770404407e020c220fb00fe200044a44400a744a4bba4a437017a477a80114a001a104621ca1008004a00281115003f0022a000740f107a100320477c102e108f474a7a0080000001a9114473a4aa061003204aaaa416000faa07770041001e101a50093024061091004a1e10e021471a21bd107806000310741044a470778020874474a7c0109f102c104c114aff47a47447aa07004ae0404020203d22ce11ce2070777a802500e02135221e00c6006132de100983744ae6016100f7211a500330740ea600e77a448601603031204630fc0320250074944744aa7a082020176020b040330040403a3186217e03304a44479747aa56008020004f012f0020027d204020000147c0a000ad01a020bd502321183347743f7977aa7774a7c040d7607ee96094a977aa00472011c000015a115d111e13431086020a70e0341060112010774183617a4744050ac30147a211c060a61160120600002000a0115f110011bdb1263085001e100860001a90035077a8101d00a012510224dd1003007ae630060077ce13409000fd100370653120301a2001005a50031000fd03250020305743033193015013a020005c042020a07035000c5002002010a000017a20f00121042060d203b750a9300c107020809a609d30e030a777470003b84040da90b71447774ac040700080a17d312000000385101c044040c33100e33066446011e02280300620c0400c104e080144004760101405a480414089908030a004a0b0a04180400041047020607721e3302000a744aa2040001ac20321821020112010dd20e303e350006c34e7032030b11100726340c51220100082022020bd409d40207281038051e0603d7af200a77447a4801120607c06600330407447a7449e01004400975560513b01200360014010207100a506e6812810a010200080407733a92208a03200230400747d414342c330711034bd232023a4cf01444af70403250e0330a4aaaa7d052000912001f004d8c020e52101f00370046011a470dfaaaafaaf4f0540ffff997a0a105e00affaff05840047fe2000af9974a4fa0fb9ff0fa4fa94490aaaaa3f0fa947aa4f4b3f142010fe890404ec74a477cb09ff7aa447dc9c74aafa7fc9b9474a9799b02040ff707ab0770e70a4b7ff0997777a99009c777b04091b0004b9ee7e7d01de60404aee70a4cf0077aaff44979c740a7790799f474ab7e7702000e000a4fd7791004a7aa4aa4aa4fe9b009a7904aaaa9b49f5470e004a20707a0974a4ffaaff9074aaaa4fa9fe20004aa747aafa77faf62030a77765009c70a400ff97cc44aaaa979c07ca2000f4c001cc5f1600014470ffaa447a9977a49090bfcc4baa9709094000c03f49470a09000940004001fc200080007fa44a4f997bffaa7404b977aa04c9bfbc444a7407b92030a7f680004fa4a000fa4a04a4ffaa7a7004aa0094bce66a0074a7203060014a9499f6e0004aa43b01fafa0aaa3f4a97bc47aaaa76032050ff0a499077a4049099df74f49a0009a00094409f477a909949203060014affb40077a44a7b7074ef0a79c0992000affa47614a2102200060022000aaaf8020df4f7a7a40cbe000fa973fab47aaff44aae0002040ad9a9b01aa4f20014a33084aff7a09a7474a0a9940fc2102201070aa749b9c07efa4009bb94001fab074ff949b4b47a797b09bf74077700c0900a770aaff94abb904a4b7700bff74aa0a9999777a4ae6a526ba4b3d0040324a74b99f07a4fa4ab7aa007504aa9faab4a440afe03020004aef70faafaf7301aaff4f7f4aaafaffaa7aaf66009fa4afaaffaf2002c3024701700c16152378190130d322e509bb0225a7c62400ae11c9327054030a200212307711237a000610b80268017c00414ab1091d0020101415091100331a52da1970fa049403a41e000b802462e6007056005a10012040000004dae06544261940740b0070073c8230202077a407702027a517345b10407077201044447903e010ba261770d010b070070400741777b7978020441e00c0194500f170350a6e30b719a7c00047780b07805657004400b0bb01403f4bbbbb44c000ae0a8025fee330a4909999b999b91e23507b9b00a0c000e0447d00730abb20001f60bb7b90a010de80570700a0b02010999bf820b04025922074b04b9999cc1f1043407b99206002280abbbfb99b9999bb0940500be1b0ad0bb6081b00e00077a007de140099994b9b82500b90d8c000b001403070a7dc109b99105f6080404020011049fc2020000300c00520e040c047a5061840c1209bbb374b0bcb20a040b75e20a5000020308020c0002070be007c007f20e71002200040a04880302040025120106f12fe2040abb09b9cc9b9bbe6df304b44c080752277a7071f9bcccc99bba08140519e21069f11c99c20001c20a410e00020101d4a2040007ab05d10203006104f7b9070aad60240500041013c5d0060700b9070a72047e1302f049b999b9f10b43c0260417ab408aa70420000aa903d41b400c220200a61017a003d314b8fb44b44b440721e32e700a0e77407770e3301000b4099d460212040473a1309c20cbb0bfe00030b40b74747970063a0045f0a004c4013077964017d990510099b990904e012046007204c7a5e035b23b1068053800750c040922d0b30ea5677002144ae0370203b080c290e2060074777200010230c37205137972ca407209a00201001772060b41b71068979320060184f001820708659ef17447a40022000c024003a3c8358695908102030`,
        hex`080fff870478003c000000fd440140499499449999b80600012008204944442060994b44941410491f30012044260006205094490e001850018020501530c05a201f902050702043000100a49939999600012090994920501f20fe9c20e9909909999909e220100920503f101f4049e9ae7faaaaaa0aa0a0aa280043009020209d007600d9404f39108602004994b4102020f660bc1094fd49390049e0aa009009c34044e020f900db4008004999ff0400009a90eaae9003900937002010dc1041400c0073001f0099e4aea7401020206700f47d50090004ba0040a00a7e07a70e908300200077013f502900fff40909a000a4a79a877aaa9e204031217c21292090ff00909070e70aeaaa73009a60400180f44f949e003f4977770ae0ae2000a040ec81107e30a4905c11afe777cf9770a70a2040fc704944fbe9902c00947eaa77074370ae20501c3073012100e45b016faaa0777a2000aa4a0061744152c7507780000a000a2000c64011494f1c201b00a33044ffff7777a7a9aaaeaa4ab10020303c225f2099940c10f47f77774a0ee7aaaae000f0a01179123f518a21f079a7e04f7a77a7a02010400099c801f8ad229f01a21100497900a78f77e70a998010c0203e22997c2d0120109490900a70c100d1a060002040b620946d004949ff44e04a0440700e7a1f7700eaaa40911220209900f7f99f90850094f4a997fe20009e7777a0777790f999a030970099a9a79a99ff4f9904fa0990aa99ff4079aa77777aaaaab84523c0103900a07797870009ff0aea9ee99040a97a1f77e7ae00a0600080211b21fdf99e10f9e07e07e000ff4074e7777a0aaa0ac39a048020a802a030e302aa7effa7e090f07aeae7aee1ea89011310c0610d1099fa701f0eea9049e71e0180008a00fe20c0044e40a4a709493faae77aa77e0a1a0040e0ff9a49e04700407aaa9777aae72000402092202094ff99e9090af07a7a774beaa764039a20301b439028207ff9a4aa99e977ee7f10f3aa9ada0020d090a44a94377477773e00aa0a1b0320d0ff00904994f97fe7a7bfae779ea000aa809004dc80116f2149747761010e00c3a0aa4030a04040302010797eb86101c00060a004909f2050702ca1028200aa4a209009820156147c201020017a07eae7a7e050e30990bd1225106030a77ea74640107a4a20502543a050aa4203e10ac0006031f61020909404770f77709a00d01180a346106a003f49447f77770021031b20f005304010f214201044f97ae71f770977a7aa2044205031255f09909494f9e000a92080f83d4352256413f970a7aa7007eea70a205000235e20481080013d7aa802eeae9a948c012020ecbf1420000999e7104999f9ffaa7077eaeee79a99702060150090254030499a77e00293ee0a004360209420506303945daf1f00aa0049010044c0053c20a0e20399947fe7080093443800532030632694e9075c00d10070d63020437f400110e007aa2f30c012000011d7162120fe10ca01af0a009e122406241280135815a466ac041800bf900009409f49471049b39990bf61a026900940000a1e1f040900a0a0c0316d5030103be90a2d159490408a05602008bc20c2314a100476208d003c00202010df7017206f04b315003f40a042f9011c242046339904996c20c0302d01100300827611002030aa60404b50011009409d102010004103c0205d007f701461004b0094a61600eb05803008218ce4508200949432100601203049000041d920c60292013f3020200e011e2004100391304032029210841120102512482230130463109f0f021400aaa0000020207e302f412000c601341060103100b860603d2006109009991806a020a0106100fb315f6147004006166e00b48130a801400267ea4a9f17099c20204040400909b70184304903ea9a520246262000a0004615f2001c5717521299779a68227231c030b140f7312701fd07779a261190848e041f10aa0d10202096110100a9a020000110c61751103111403000a08d9aa030a9e720b0a0202000705d4ec02390efad2030006010364080709abb29497f20c040401799d9972545ed2030a0201f10f64040d94de2109909a47df0de18e501404020400074d1dd1601307d90a72109a00060612010821f407c4040dd225f100011590070379049496515af7da74120c00bc09ad702f4e60240406021c42338e050a5011104af7d9aa92180323660804a948223e47d40b1a0403799004a0031e47d823260601400410254a08030904030e210cd19ec7901813849a920609090a9e4c0124020a03f104e120af97795904915904001991e108051902c03105c03f0770e020a0c026001601e10601060027e207c16497a2e122013032040a0323331ed20a026108012f84023e224205090007a900af046134010461020a009007ad783dd97fe20ce02e0402020fd330a1f90d7e70a9ab42441146031fc20400d104aa977777ea74179c0122d1a401420500c239af50686f7067e97512ae06320104d209a7b99a420007a77f7a95f23b854102060c0239a097b201047c26014444030ee33131acf0094790ed517ea97093c06af333d012024eeb00400099a5f10a7a07ac0750a1d01e0215f01204001054aa4df77e7a04a0920009490f02000542420400015999a09e00e970a9449044f106031821180107efa11909400f4a97afd00003c0120600211c0200356ca2120503e0680a020204d66381d5d2040113698070980270ce06600361255fd26a16523304900a013208082489f3520406070d903d62100a96660304310a0105926e55b4a17a0304001500e00e20ba626ea2c0e004f2030004f0080179f1bbc36a23bf11c60215445005d1db5152110ab176b1e405020207e281820102d20421894096c3700375f2100a124ee37a0b09a1015230b21c61a40060000014250`
    ]
    // ---------- fighter art ----------
    // LuizMelo's free packs (CC0), NightBorne (CreativeKind), Ronin (epuzohr, CC0) and the user's portraits; built by art/fighters.py.
    // Frames are MakeCode image buffers, LZSS-packed after their 2-byte size; FAX - 128 / FAY: where the feet are inside each frame.
    // FAN: per fighter and anim (idle, run, jump, fall, attack 1-4, hurt, death):
    // first frame, frame count, the frame that reaches furthest, its reach
    const FAX = hex`8c8c8c8e8e90908ea8a68a8aaaaaa684a4a2a2908ca8979496948e989398c7c6919190aeadb0b4978f9ba88e8e8e929292928e9292918a888886878b948c8c8c8c9393939388909486848b8e85849087939393928f95929ba09292a9a07f7f938b928c919fa1a19093bcb8a99abbb7b5948f8c8c8f8f92958b8b8b8b938c909090989a9a979aa4909090909f9c909090969696969699968e909190848a8c8a909292928c94908fa0949ba08a8a8e908a8e`
    const FAY = hex`29262725242423263736272535364a2225252525290a292b2a2a292627413a3a1c1d234d383327252829072a2828262626262a2a2a2a37323232262d232b2b2929242525242b31312e292729401f28062b292a2d2e2a303b3836322a3443202b082a2829262525262a28282c2c3a393926072b2a2a34363527282828261637363c232623262f222e46393f4751323108262624202324263c3c2b2b042a292a2a2b2a2b28282a2a2a2a353b2a282a2a2a26`
    const FAN = hex`0003000e0304000c0701001207010012080402380c04024a10040242ff0000001401000e15010008160301181903020f1c0100131c0100131d0403192104023c25040325ff000000290100112a01000b2b0300102e04001332010010320100103304034c3704034dff000000ff0000003b01000d3c0100123d04000d4104000e4501001345010013460402414a040244ff000000ff0000004e01000c4f010031500300145303010e5601000b5601000b5704021c5b040243ff000000ff0000005f0100146001003061030213640302156701001167010011680403176c04012fff000000ff0000007001000d710100257203000e750302157203000e7203000e7804003678040036ff000000ff0000007c01000c7d01001a7e0300118104000e8501000e8501000e8604023a8a04023aff000000ff0000008e0100038f01002d900300189303001990030018900300189604032b9604032bff000000ff0000009a0100149b0100009c03020b9f04020da301000ea301000ea404022da8040328ac040336ff000000b001000fb001000f`
    const HEADY = hex`00010104050007170100`
    const HEADX = hex`0e171510130d08082207`
    const FR = [
        hex`7802bf87041a0029000190ffd90c0fa01760ffcf17f002f0ffcbff0f0b406009500100c0ccbbff0030306066661870c07bcccc5e30e06e66663960f70080cf1730e0eeee6efdf6178088ffcc0088bb7f88e6eeeeee66ff5d705f8888f88f881800681700e5068c808801201800e6666634a39018508817a000f045000100f1fb1800d2c01820ff8f88080001b1120001007c0018d0312018b0cb00de3140e88e88681870eeee79ce18807970eeeeccfc1830f64800686e1960eefecccc7c18200f1168ee6e66ff09313beece181088f8cc281109011bee663931eefc4800391168316c18008031e00e2221cfcc311022b0f1000099510110189000c90101f00300270129f20631f00459b2`,
        hex`10022294172694f70e90f7018c77f688f701145082846700830780b7a20460567c87fe04b10678d7f661557467ba0769557077109e676cf70168f7026457f614b060c75ca780144058a71460548714505067f2046880a0304c871400a1002b06488778076e8bf66f2c01eef23044278c276610686140278807a805f03cf70c38f70334f703002860`,
        hex`10020094171cb56bf50190f7018c7744658897cd6400ce54836780777f0714307c9757507897004d5574678b7770879e676c7768f70b64f7020060f7005ca7144058a7146054978c305087c188800715204c8764176307ff0f104897f120470744a7605b6740d73f77003cf70238f70334f7032860`,
        hex`fc015f87041900251af502f614f000c366f6aea513205a878d566ef6440755a076fea9c568077876005f23918814006377be078065247687cc13cc8c79343a7080021414209bc7047914b087f867372e64b825145028800414502e17f0db105c174e00b20414004906ec3565148f4d2014006627205c6c175407cf8c08220766205785ee3817cfde101400563864370000e5251400662127000f100520c308343150442714300dc71cf900c008f701c099d100011083760110`,
        hex`fc011f87041900243ff50097a5d3d4823f75f628f00040750180529714606f8013e042060c76dd3490071460d207803a7914e68b87cccc8c8d3470774980161414106827708d6468c57701f87b376a64f92014f0024f1014907027221410eecf777944450880fb6779144015007118140079307c076417c8140020ae082c317837cc00fa05605c5725470dc0061060f6fa2858378b013620200c18b2f10014f00230300130fc14500400`,
        hex`24021f87041b002473f50299a5d6e4449a8513f001f014d069874e13fcaf17006697ac071410bf978903140047073187e3ffcf89035b1714708088f8018c8d249e87ca141430b0b714101f8700143042044b87c03742041480a34714b010b624148084271410ee926411071400a029106a009e508d14291008c810006360f6904778174b0080e8ac088005218c37a12447202d1127001c06f00005106f2078206c27a23414007591712613e0ee19c7d8f101cf5df7011390`,
        hex`24021f87041b00236fd595a5d1d41814f00d3cf000a6f503f06f4e9776033900956062a7cc14000cd3171370f89a14f000806706bf88de061480880788cf8814c0dd2414009707646000142056144fa0c954bf80c9649f703e5738c90484876a170e88e8090711470014002400ca146e081a218d1429103430236ef690477817f134e044378c371dcfa1446666f6150027001c0620c048151014006c3749666028107156827741606520b95078f70145f7029976000100`,
        hex`88025f87042000268175fc69e559c014008e4760f6d744cc2870605a576e072e6527704d50e06e13403df04c508008e6ee5047ff060e834768e66e146013143e1461078473a714106627501490c76614606800b2777f371410136063773a6068065f57002760141043471450703714204f606c37303c206a676837146060f66467de140d80b200606614206017bb05f200c040055d375c17770005156f076fff20aa165827dd349d173b77f0bc086f10096e66b7ab206e61a7707614f00c6ff7004898666697a7f900c097800150fca6f70101c04ec0`,
        hex`0c061f8704370037080024d001904dd11cf009100d39f0ff39f0161d39f00965f11cf009fb34a701b0b0fc1df0080bc0cf39f009bc4af706ceb66af70155f00980c7f9045540fb7601f00021881cf00039f009cc041547fff003ff1cf0089f091cf007ae0639f008001cf009ed36521751f1010f3a1c00702ab76a00ca3962576b29bb6ace391c6035000f00081c60d259d32966ab2a1c50d6591c40008990da39535aa9b0de291cf005e2098b5a005b0ae1e0b00970201cf00239001a688ca0086d41502174016e6e9b564006598bbb0036394050bf1bb0b21c50a33af48b1cb00300e088711ce0c3da1cc0c7aa1cd0204bf316e0501cf01e67f30bbbf30ac010c0`,
        hex`0c061f8704370036080024d001904dd11cf009100d39f0ff39f0161d39f00965f11cf009fb34a701b0b0fc1df0080bc0cf39f009bc4af706ceb66af70155f00980c7f9045540fb7601f00021881cf00039f009cc041547fff003ff1cf0089f09d8591ce0ae06246a670110f61d901cb0661c90ed361466374c09f64581f0f5361c50a5090ccaa9627766f65e71ce391c806c8000d2797227a99ad6791c30dca0da39535a001cc0de191cf005e2098b5a5b0a70b0b0396070201c1036ab2f391a58e8661de0446e110720e8b50b805a6e71f8265114bb0b1cc0806c42e050916c62508221f06cf23515481cf01f4ef30af04ef3091cf00a046af30bbef30ac00d90`,
        hex`1c05bf87044100270001f00260ad0f0940f00c1360661460ff1a1460ff1450ffff295014902850c3660f14403b7014000940c0fcb614f000cccc14e0c0cc6240883f00006e01000003001400aa1d30881440114f20081450e0fc142029108f88008088b8fd8b1400ee6601001011f229108801101410e0ee6611f414102900801450ee660611710f1400290014606e6600143075013c30f814006606601430ab11ff1480661430f114408fce3c10f6110027101480ee66d71f11011480086a00ee6ece1430e1feff2200d810808817ee0e101420ee1430df30b100061420eeff3d102c411450292014c0f829204c411450cefc0f88f8281440d7007810ee0611f87f411430100621935128111460c014f001776014500080114f5014f00a3d606321144029500c200014f0027c211560483014f00a66200d3014700015000c4014801d7014f002573001906c120014f02965e0a86014f01051d0f92014f01651c000836114d03db0854114f0023da0d48114d0003d90116229804d7227f0002980b89427f00000da7101a027f0008c420c50`,
        hex`4c029f87041d00251bf59e01006e1014001b951420a107d11b85fc27140083100d1b751a00c93729101b5508801b05432129001b95042129001b95f630141029001b95142000d11ba5f03001f01ba5ab3014806b6814401b35273001e01b6514005227a2171b55f8647707121b558014801b658014701b952268001b854e5836101b559fa714f0011b450120`,
        hex`b8051f870434003516304bf5051cf00db464031cf008dd1cf02411dd71f008d123dd1d1cf0ff1cf0ff1cf068dd01101cf02124470880f309fc10fb0304f90380319a490bcd0c945a88b84dba1c00cccc75fc1c7068b21a6066f61cf0058c01106a20ffff100a1c90f829f68d6f6017fcff5c3a1c80460a0f8067293800605a793aac1719001c20f00c643af57ae0eed770682af96ae18a006c2a37001c30e51aa39b3a4a5420012b101dd09c7b050b1df00500092b1df0050d1b00266b01e0e0002a5b1ef0032e4b01f00532ab0601d00f00`,
        hex`9c051f870433003616304bf5051cf00db464031cf008dd1cf02411dd71f008d123dd1d1cf0ff1cf0ff1cf068dd01101cf02124470880f309fc10fb0304f903801157494b8d0c945a88b82d47260b1c40cc23ccfc1c80be090100f628171cf00523fff61c20100a1c90e6f8098500a61c10fcff5c3a1c80ee2819f0583830605a1848eeee4369f0643a00f5fa03683af96ae18a6c2a37001c30e51a00a39b3a4a5420012b1dd09c7b050b1ef00600fa2b0a5b01c00d2b0e1b1ef003970b121b18181101f0061cf00af000`,
        hex`60111f87046f004a1ea02ed001f005011027f0144ff03ee0c04ff00777f0151ce14ff0050077f01628f015a7d14ff00728f03c0bf2004ff00628f0160077f01528f03baf36c7f03822f30128f02a3a3728f06000eaf30228f051772428f08902f50328f02e80f21128f01048f229b6f503a4baf64d1a28f00f60ae3baa28f00ee0bc0bf028f00e80400afe00d73a28f007680adc19450d592928f006ec09002820190aa69669e17c1a2c2a664de2f602004f3028206a0c0af708f54a2820b45d28f00400f42aa41adb6d6ef702444b2d1d28f00c4f200428f017950de87c6dfaf701655e28f016640ec3e86ef0c028b0802b580b88e8e0e40e103b86f801d21c283080e8ee83eef6430e28f0082900a82b5c0c6610e221c3f802cf3ea33fe0e10128f006c82e61f81d7ea81227f902e50bfcff5e9e0e28f008ccffcc6e9e28907970282041c029004e8ec7f901501f7400ccf50e809ff90151804f007300b50e236e28f004e001ee292f291028f0024de32800cb602890284de350f00551e0f094010d28f001c7f3007310d128f0037ad0d011d141f1010651e0d01d1dfb0329d0271028f006299000942028f0062970bb30b350edfc03188028f0090060f00328f03ec9f000d5fc0228f039c9f04628f00fc9f03e00baf146a1f05fc9f01e79f00f15f40328f03179f00e8ef4040028f03179f00da7f50328f00b51f00bee9451f00a08fa01004ff00e51f00a59fa034ff00e51f008aafa054ff00e51f006009bfb0627f0107af00281fb0527f01529d0cffb0927f01500cd9092fc1326d0`,
        hex`cc041f87043d002219f5004887056545f66de56022568c861c06f014c038a8032770a0048f00807d177c874c1400141466f66097142066767700a1141410660687a714209c77c824781444af878c546827c014f0032d07e862b08c14f004d407e86e3d60dc24b4048861e84008db40b4241430eef68b072cc34714208008900566f230a62722c338e0f1001410d427f829775411e6dd04fcff56971430ccffcc4052971440ff084f9705053800ccb10700149037105d0707797800bd2715106ef7015487f70183f702f0cc000d17f000dd14e097d0dddd13f0011d13f00014f0000d7dd114e00000d1ddddedd223001014f0043df00214f0141165f0188ec39065f019caf01914e065f0531065f01814f0001015d114f0000014f0161014f0011329`,
        hex`1c05221c152538854cf50214f051f008a614f019a1c0e2062dd8de1614c0c01400f03214d0fc4d008dc0f08f770414c001808b1414e0780414f025b524c9b00828790814b0bb37f88f08e08a07847b481450886c276318fc371420e802b9086f8217f8371430fb08010014100416111400ff0a084e201400f027143000dc58ec27641018001460e81714c0e407729225e80500d3888088f81440882d890a083c008f13b91e181609e67a10a9cc69008c88e66e6a99f61608ff0c14d000ffcf0c18fc003da01e32ee6e6fd12511d3990e83426066f670b1fe3729a00d300029b014302778d38214a0ce41faa8e2510814f002a2b314f00010c7d314f06aa0f00196280214f04e1014f05a`,
        hex`1c05221c152538854cf50214f051f008a614f019a1c0e2062dd8de1614c0c01400f03214d0fc4d008dc0f08f770414c001808b1414e0780414f025b524c900ba540e085808f00fce6404684125c108025a27e0dd04145013108306fc3714506220180fb0171460fb58eecc16110014000400c958c007d8171420dc58ec270064101490e81714c0a1205a185010f09021f8144029800a083c008f13b91e18f21609e610a9a5100c88e66e006a991608750714c08927d1060fb21e1203ee6e15c80e00290015b00d10420101f63f902130429aba6114f002d2a85d50101490d3f227a22314f00010c7d314f06aa0f00104962814f04e1014f05a`,
        hex`ec071f87046500251c802cd014f0ff8214f0341014f00c6a681470427714606001f614f000ea88145027801460e398144090f97614803b801450ee74971430e07beef614c08000ee6e2f99c01410811614c0f5057f7814408888d1e63ba014003106e627a0001031b1811614f0023ba00018142013a0a7801811360627b08814f000800214f00188143050a014f001af0014303d80cebd0618118e1490132a1811981a00c8706619cf1cc403f00006189241d016142000e62c016239141035c81450ff8e29e0ee211714209e68016ffff00f182a140010c4142469010f6e09cc093d101011b66618e06eb821eeccc8098f4d081430006ef321dc09cc1420f8d880082a14d0fccc0c80f88c0708b3d9cf0c14e05c0714f000c0b1ccb42029c014f001c01f14f000f00214f0010014f00278f00014f0ff208614f0b4fe0900dcf0c77cf623`,
        hex`70061f87045200251cf503ee96c6f502021340f614f0006e8727f00c4ef000c0873bf00a5dee3bf000e0eef627f0006ec5e064050514d080ea0613d088e63be0c78888e627c02d15e7b700803014203bb0552527c088b8ba0427c00014f0002905411514a0554550a0423814a010ce1514203d806a288e14909738c4072cc880ea17cf8c1410e629009231825415cf9e0714002c01e6371410c84c14002c1166ff1238a525fc14101e68016ffff00f9c28140011178a95066e3a000f98381410ea16e0596eb82194288f08b9476ef321c0902814000d9a8c2828101490fccce30c80e00514908418f0cf0c8014a0735714e0740751f200680014e0c00871f8019d0899f814f0d5fa0114f002a0f00014f0ff0014f097820815f000a4c514f0a7dbf00114f00f`,
        hex`78020094f7ff94f7ff94f744`,
        hex`90011f870431000a0c407547bd54ba854780e04480ffef0830eea9eeef4508f004ce0840cc4a33f00e0746ffffcc0115cb0550200850c423040840880860d313170088c8d24636fc1810b707fc901080c80e104088c8cc10203e3408a02030f788e8fe0800b0bbbbeb458e0830fb2b24284008e0e008509b6e8e53346eee3810d800f6016e08301748fe06084039375f08303125fe3841f608404758600850383004210008f005f00400`,
        hex`5804bf87042e0029000150ff780a6001b01840f0ffff0f17903fe0bfcccccc0c1f0001008e1890c0eeee190018303190ecebccce1860681770d0cdecdb00e0485088081860bfbb1fce00e0ee0e771018003170cdf05500eeee8f200a008808de3250c0fb0fe0185000003d804a60d0ccecee470018e0c3c0dd1800d730bf101860ddcc35ee1890607850dccdbf00eff001ffcceeebbeceec0000f7bbbbfb1870f0ffbfbcfe2800cbeb0e00888868fd6f1780bbbcbbbbebcdbfefce8c6888887460ffd7ffcfbd5e00dc20018e88fd861970ffffefddddccf7cecddd1810686666880d881850fddc14001c00180031003d863140ffffbcde140049103418000110067830cfcd2c101870fe4f41f0cfddcddd0cd0ca1b108c1500862e3049100fc0d61800cdcd3020fbc791dcdcba3000cd080188ffbb18e0dc7fdd0000b0bbbbbb18b0450018000d181021811820d09500c039c118001422060018104970dcdc710db52149201870c0cccde521cc18404960d0cd2f10182000bbabfbbf1860c01830004e10bbb1ff617018407920b0fbb972dd6dcc1830ccde1820bb0b8f50361830cdccaf10fbbfca61184003ddcdd90061008041110089109010843a01aa00681850111308200620bb08e15101d018f00680498318a0498349b00818f00619f00549f01f80da10`,
        hex`28041f87042c002b00f71601d000570001d0b501e826425600d742266e7200678e18208b06001b40005701378f00e35500671947ac6100571830b97300574090d70057d1d60097bf970007cea710de18d0ccecebcc980200ff7cc70200c7eeceec0e000b02f42c631700eb0007ffebebce38700619700047beedcf7006e71600d0660027e846a91218500027a0464970020047cde866484200c7ef62008718000368b8d86000a7f0a000f7069502006701fb30a01c10004718c000f71018c000f70f00186000b7e17100571820000718d0002710a00400e7183700f71dbf00f707717400f715009ff60631f00732f00431004af00401f70b`,
        hex`40041f87042d002a00f7165e0000f70300294600e7a13600f704f04000f70067720057321830883f2100d7ff80460600f701001807186000b7d10300f700d7a000c78175e7cdcecea74030a0cceceb39cc980200f702eeceec002730608e0047ffebeb003762610037be43cdcf00279e420057e806cde8362031500047a04619700047cde8466300904a3000e7186000070d002718006800c50200f727950200f7051c1000f7022e1300f71a00b53100f73d18c00037480000e7183700f768289ff61e49f00719f004807af71e00aa13`,
        hex`50031f870423002a42f30618f0042b61602fd09f8227f310b8f306e8f305ffbb47f00307ffffbf18f002ba462ff00118f0034937b20150fb817718900ffb0b50f0898f8002ed77fed5375e0028a6ccfbccec1910ccfcff8f88ee2f80f0cccc1d18ccecfe17bbff862f80ff440031101800a3fb6f837001178e07ce1810bb496f7c55b420efbe073020bb5e104050613000781018104710c982ce0b0397ceecfc18000fdd71cb06dc83dccd99086e164e1818404c06de96c405ce0cbd130f1d642b11cbe417201810bfae61a700fccbdcacc908fd13fb6f1880cf7103ccf04f18151476431810dbdddd0cbde01820b0bbff8b1870ec58bd0218700761bffc4307c018502e0771dfedde3050007687f8028fdddc00ce37530170c611c00dec18f000dd015d1418f000cd034f030034f200f60618f002`,
        hex`a8020787041c0087c6920bf70587f30630518821a70d430110cf7ab0af014a30c0730bfb55c37b41effbcb2d27dc3050a042f0efec5d17cccc5dfe14228608800037ff5b17e20110fc5d1278002956dccc0e5e4302ecccfebf9512bf48546ff0bbeb0e5c12ccfeae058a19008b8a66bf740260101810bbfdff98410000bcbfeeceb5ce3d02be1820fb8b3a63cb9dec4600eccc8e30305563dd7bd1ceb801ecce8cb8fd92df00c0ec0cce3302eccee78e86684997f901eedcdc301800e53118503007fecb300090177c9157f841edcecccdec18322412181860ddd747c2b8ff2c071552f218a0fc9b1601e0f0cfbdde2618f003efcda02601e0fbf9c107613045f001482318f0055df0030000`,
        hex`14031f8704270026c1d2edf202e8f2014000f30194a229f30a7eb2e4f30997f3028029f0161bb06b14f000fbff7ae0d704d8a72014f00677754661da120a30bc14608665e7f0cbfbf1379a85ffc0ccb4d2020100fcde75ffcc1440fe2c2710146000e01510fe3c13cd41f3fbef9a071500febbbfb8666f50ffbfc6073717ff861460efbcbfeece3c108e6686885a66f8021300ece7065f031544dd9b01ce5c02ccce13101440e097bbfbced302ec77389452ffe1ee4703e30714609807fccbcec4fb0214a0cf2218f0101480cbdd086708bf121400bf8f21c302a162da184ecd11fffffc231770406f81232ff0dfbdde14708b6123d002c9dd71169aa2fbaad1c202dd010014f000ae1001d04db00120`,
        hex`30041f8704260036c661dea601b0261cf00afecfd72601f003ecc00135164201f001c00e171cd0c841f210ce5470fc8f11b565bbeb0c00eece405166e7352044280233172c518f1a2006cc41bcff37071c3051121c20e75187c1eeebf406e4101b101c10083ed062dccdcceebb00118927f81c000a531000debcbebeffb1fc1b501c00e876fbdba702bbf8a2141c40ec86edcebebbbb028a22f625b8f036ab26ef0069b7f406231cdd9f028707bb10f69291f80601db38201c2027079e83fc36cb061c207386682c570047ddddec8921b205136818530447ddcdca18ecf1cc19102e814146d0edcccc21ee4e339ec51c0023278099611cb080e416c6a6cc664317ca1673a79936cd242f371cf001c04e15ba060d54f0026a2547c0dddd7f171cf0037300bd1c30cd661385c0cdcb077210bdbf701c1014041c8050330dccbc1c2004e6001a71dd1017aa248c1001111c701cdb275510ccfefb6422b4851c40e03907e0003e14fb901c40d00cbb4bffbf51b1c01c50e6178b6cb10e1c80b0ff8bafb61c8099f30023480001f001`,
        hex`f0057aa81241c2d2c0cc00fbe9a69e01f001ccccfbbf556001f004f0cfdcccfbcbdf5346f005bdfb61be53114a30d91623f000ddcd730463c0ec244053c72340cc1d9714c07a11643624e023009a05806400f000730224c0c9012330d50124207612f6a249c069012350c08331c902fb2a13f054772370b5034840fbff8f885d086077cddc0d3b61dc6c200e7115ff00067762230046606c11002410ef3790646105d671c8126911b347c300602410a60677160160eecea0072842a1bf0582167c520b1d00bff0fc0792a669805b01fbcebebb4fbbcbfece2f073385dc62820acb27dca000cecba757122470070301ec4c132400d78775a9e3172450e3870024b0ef072480ef5787a2fb472430eb830a24a0dd9703dcb3002430dbf5033721044b10fc10fbd6f209d5271f08cff202246001cd4b39fa9724e0fc028c1167a8acd3026d000c12b84af0036d001e98d3f30424306049f00a1e18f51224f00bfa27fbfff569a0b7f0022410f602874501f003d03022bb31bf2b686cf003e112f0bfd5f1021b73020523b043f8062b235f44eef707ab238cf80d006d10075349f00a74f80f80f8138cf81298e8`,
        hex`e8091f87044f003ab723fbf605f7504220f00ddd40f02d20f02eb61401f00ac020f04e0c627120f004cd0120f00db25120f024ee450040f008963561f10920f04dd62620f069a1f20ee1f1106c20f02d60f00dd01d20f00cefce20f00c2c9bca01e0b0fb20f00cf0fcfa06d3650820f00d00f10da1f20ed03a1901f10bd57401f00347fbdcdd42f00c1685c2f005dda4c70044e3676542f00720f00e05f10d82f00dc30067f40b00803a28f50ba8f30da02c62f00b41f00ca200c3f00b11c0f10ac3f006fc060ede1620f0053b1cdfccbbffeece20f005ffff17bfcdcf2100cf2af30520009d00efdcbbccef41f004ffffee991bb60a03008cfbc20b01008bf01538774920009b17ccccce8c83fbbf2130a91c01006b570c08ecbfccccecce8cb82030ffd820205b58fa17ddece50cce8c0b88b81f10fb2020606061002f08fc810120008866666686f841ffa54884a220300110f2f303cc2b08e5ec5810f8d1f305420980888899f6c5dd41a088f6c10021f005c0304100e009df1073f404ccecad18212005bf23fb03ec6322201044aa6280a1212221016f64fb03040141406f16fc04c44204202021f002c0e442b60cea894d96227200e07141f001234082f007114c27f3012ef80c20f00f0081b001f00140d0`,
        hex`a8091f87044d003ab723fbf605f7504220f00ddd40f02d20f02eb61401f00ac020f04e0c627120f004cd0120f00db25120f024ee450040f008963561f10920f04dd62620f069a1f20ee1f1102c20f02d60f00dd01d20f00ce0274701f0062c9bca01e0b0fb20f00cf0fcfa06d3652020f00d00f10da1f20ee11601f00bcf20f00ff56482a1f005dd42f00c3605e2f00d61f00f05f30cc003cddc05c882f000c3f02f87f40ba03a61f00ac1cd4a66e7f305e8f30d620088f40dcccd7c425a83f200ff0bfffff6631cae1ff004bfbbcc130bce20f005ff0fffbfcdcf9e07792a20f0047b0779de990a41f004ffffee1b0001ae20008cfbbfc30bbbeb3a80a2737cee9b178e0c2050bb1a0080f8350c6b571d00ecccccecce6b8cb82030ffc91c8808b7497afa17dd431dce8c88b81f1099fb20207679ffbf60382000881f66666686f8201065ea2030a60110fb6f15fb029f088c5810f8ca82f107ecd300f6c4cd4190ec0c181f104b8c01c0eccce009e2a962d0010c2110fdce04a20c3df12065f203452d01fb64ba4190432c201084fb041f190d1d2021f1034180200021f004952cb0401017fc0401d04362221020f00a231081f0050150616f000180a3d2`,
        hex`a802bf87042a001c000180cdf9cd0e9010e0d0cccd0080ed0610b088681090dd00883d801080dc0c8088409010004d0810a00d884f8010008010a0cbccdd10b0cd10004090ddddbd865f9000edec868e8000ef00feff6f2090f0bbfbfbff661080bbbbffffffce0d500e00b01f001060e000eb00bf1f100f1040ee0c80fdfb1f60e0eeeececcb8940e001f40cc1010f81010b840ecaf00cccc882f00db10400cde10006886fb8bce40cc0cbdc0200088668686ce30c0bbccdc10108888862030c043cccd1040205011000f0068ce50d210106011000d51cc01000cb053fbbfae501020f09f2066f210f7cddcdd10208f668688ee4410d0dddc9400ffff8b7a0e0060d110decdcded1000f98f7100c011f0efddddcdeecf008b68062020ffffdebfddddbeffbb8f4941ffffffcfddcddceebc86fc10302a00cfddccddcc0eb87f401000d200dddc0c1060cf3fcde0dcdddc0d10601b0077d0dddd1050f0efcccf210230500096610130`,
        hex`98021f870429001d99f20aa9f20279a243cccd4aa21000927679228c49a209d01f0010a08c88a210e03f0030a05bc18e4fa0b0bc98b2fb98b210791298f23d00359862bf1f3198721040269842bfcd11069892c69a3198720050309862fe4010009832a84298621e514e9832ffff6620609832cbb751269842cb80cd3298526f44101000fc98022502f0ff8b868880296654009812dda812887a0220005e9822feffbf6b5f110698426fecbbcefb98a2ddfe98c2001070983210709832105098320d3698f202`,
        hex`9c029f8704210023c6f202ddf201680014f00045b2144091662c8327f00140f301f292e82760f9f300abf301b03bf000b0fb8f8414d08802bf4fc034257d4111320cc49fb22422ec832214802602ecf6981420a0755a02ec863ab07416ec6386f827963c0614106866c48001c013001400ae66b16614202960dd01882117bf863042cc0d04349735170cc300ec8402ee508b171602c0cc67ffbbbbfb421400bfdc140003cccc1d00a157590378008f00fd47825452d08207d712e855582229000c1282108b7d576a12dcd9140023817809dd160729008bbf07e16014206cc200b7621420`,
        hex`9810df87046a004d13b011017406f70501b01028f0151111114ff0140028f014270079f0124f1028f012271028f0114f2000a1f01128f016273028f00f4f40a1f00f274051f00e004f5051f00e28f016276079f00c4f7028f00c27800079f00b289051f009779028f01879f00827a028f008004fb079f00828f02679f00627c028f01779f00628f015009fd079f00628f00051f00428f02979e0c41527f0008828e0492728f0130877f0026c651978064028f0153ff1035b1a01a0791716f101b0cbc50c0a29c5f001d0fb79b0572865f1012a1a21f0b88acf2614f102c910fb50f00d7438705f073e81821763f102d0cddd97663800077b2703f203ddcced28505108198f50f001fb5adcfe0a307928d41000daf103f70b8649b02828f0007b6bf82ce7381c8a3828f002f0ffde1e182820c1581028f001e300e71cc707ecd818d2309ff0013cfb0cad18ccdccdcc107928f0034432085030f62800e83828f003be28201fccccec68f6bf59c7f0015b4d9e2b00ec8868bb074aeff002bf49ecbb083a1dec417928f002df26007079307919593928f002efdecd192170502090498ff1020b11c0ccec13092780b666c54a31f406d0b931406a8228f006c028f015711a285010e428f002bfe0cb00a50028a059945942ffbf68384e0050c028f00466001050f0135d040c05f709f942ffbf9001181028f005c183230000681022f50528901028e05170c49f3028f00fc00595672028f004ccc00428d0cef710103e2028f0106630a1c589f6030028f00151f0003d50ddf60d48003c308df60d1360002ef70c9710283048f80c3a7092e62990628000baf60006fb04d1f7080ff0052ac088e028f002b0f0020079f001aff00328f01679f00d277128f01679f00cebf80b00f0f10477f01429f00b16f20028f03acaf0087dfa0e06f3050051f006cefa10a6f30551f0041ffb126ef407d1fa154ff0140078f30b61fc24d9fc16a1fd182a705aff0fa53018f000`,
        hex`94071f87044500380811c61301f00504e22301f005cdee3338f0041cf00986011cf00701c0831401f0059f2401f0068a0155f0098df008042b4501f004dcb9c31ca078618df0020b060471f00755f009cc55f00af961e2f00171f00b55f00801c055f00a7814c5f108c6f00971f009ad1455f025608df00955f00a0e05aaf00a1cf008d1bdef560601f000b0fb0daafb65573855e0c1760824181cc0da65dd1cd0e6851cf000b2750c1ce0de85d0cec5c0fa95c5c016a621ed65451cf00271c03ea6d01cb08459446f418b91b0e496df121d70ff62b612fa93b03f06f7b7dd05397ad61c3081cd1a4286a61654394092a68030cfc4a4043a20bf37d075150816cdcc49fee3dbc005dcc51a1c00fc28dbe81c10691a1c008e6ed0f0ffcf39db1c20700a66666631911c00c3dfef4f091c20bb169bbccece11dd52061c5094a8ff1a40dc2a1cc003f0bb361186251bd01a5134312800c0daf5010f7d062787a434111c00000038123739e0381080888038c03940003a172a3739b01c506b02abe01c4090f902401c50f9f403a9306ca16e62a2f409c0bbf6080300c01bf0087030f6f5070b70`,
        hex`78071f87044400330811c61301f00504e22301f005cd111638f0060a3438f005f7430801f001b4011cf007d08df00a8a0155f008f7448455f0031cf009005f3501f00493358df006010c71f00955f008c0cc38a455c0f9616ff102187c0671f00737f108c0cd55f0096c02c6f02401cd1bf109fa1639f00855f00871f00a55f00b20739c71f002e2f00800d1bcef5601f000bed9fb0daa01a0f0cb70f108b0dd8071f0091cd075951cc000a61ce0cd85c0c8cd19b896e995fbe19014b600bd50f30769f70671a09dc7d0a78180c6960099366ff006ac381cf00771503c1518c21c500a6806bf10d8dd8d4093a6a4633750801cf000c028abc67f5bbe34b7861b60ffcbffd0651aecc386b760dbfe92811acdcf963760db6a1aab0668cc89d0310beed19f1ab70666660dfb1cc0effc410a3a00c31680978e7010cbecdd6b061c30acc8fbc074065440fb865540b20be00ace0c608301010009fd0072076a03b68b00f90406221cf0ff009bdb941c106ae1ca6700de16a4f3041c50a5f9011c102501eb7b1cc0de39006868080038f00300f011bf35101cf000df11f0a49d1c80bdf308005430a0f5070d90`,
        hex`6c051f870445002708922960148000a24314a0f61328f01214f0a2dcf0162cf10214f028c0c30314f08cfc1728e06952017010bd35fb14e0bf13f00000cb293650b000b96214f0201a1714e06480f7688d68c3754bc0ebeff500ddcb07274006c5660003512e85776052851460c4752b612790529f30b0bf647f07dd2147bb53670810048b10de278b00513b3049251480c7ccecec2d255d55a908cccca9ee1440c274dc2800681380c0ec990a141088f69665f0ffcc61ce5100280076199c54efcc8a09f0140042159e201300bccedccd8a14c0cf7600ccb9051420da20ff3fffbe1dddecec870a19051c2860c409ecccec20061500c049f3bfecc019140000bf666b8e8b40dfdddd28003a4bd854dc02a713e01490b4094a58aadb2816290020a678f6301420a50014900ca41aa4601ca3682800668666337792655862003d00050b01305b873573`,
        hex`3c031f8704290025c5f201aec21a34a014f0149034eef20bb88401a0dd14f000d0f7cdcccdfbd3ddccdcedcc7ec327001d800a67d254dc0dc015a33b20480362d0270046c4c0cd30270014c0651114c0cfddef059ac4f9fb231728c0bdffff0b86f070a36213ec01c6c0ddddfefb3bff8f28a0bdcfdd1e1350868fd0ddfdcf28101430d021c05fddddfddfbe4563cf4c302fddccbdbf4963f09b15140071dd261005420700c0dcdc6001eea988ff00ce2401cdec66e9f6a4028a40ff3a00cddccc9fec88b8f6bf3843c832dcbfeccc6888b86bc650f0d1ce62001a07d917b6af50cbcc6ddcfe1180881587bfcccd260980e9031450f0e802a63214602c181871281480f002edce2b3614808c0070e132e26820280533ffffbfe0135014101c0814305b006890010818380a1460887603061438287010580e7a01bff030`,
        hex`18045f8704340028c7f2051124f3019b110114d0688014e09a0211103dd0dd0214e0b401113dc0961214f004083db0ae121460c03c34801114003d3020a9164e01b6121470d616bbba221400a63d20c00cb9069f12bb1470cce10c6e01c24214103d00c0cc0c01e0c632f8011440b924ca22080014100f1100c0ec14105505be2214200d012105cdcc0b177a211430030263ccce141056221310d1dd9f16dbce8e1470d11d5c15cdeefbce8c7f56111dfbf6cbdfcdeedccdec140088fbde1430ffffbbef9302eceef8c01625354402defecbdddde3eece2810ea321400dcedff47dbddedd00730170e13f05b02b7ddedbf2c2286682850cfe3cbd129106421073310fbdcc3bfdde402e915fa329a04ffdc4ddd2400edcf3d0014008bfe228db1e320ddfc51100253a331d001cd511014100613b741411014106b231c14503c10f0ff8b0d2081f2008d000014f07901f02b49e314f01901f03eddf000`,
        hex`2804a787042c0067fef606fb17f004c013fbcbce2618e0ecb301281601c007ccceec2f37a6102085dd1048308cd1365362eb0ce72618309d70ff31bf16271850b662bcff2f001820a417101870cde6064770661860dc205c022f7060648e071880f017632e1790a720a64078571800cc61079502bf20a52031505e27f400e606fbd5201840f9d081020100ec68866888b5f61110601830ccdc4500cdebccec8b02665b83ffffcecbbcff6808ece626b363f0ff3ffbefbcbffbdb180078027cbe620017efccdcedcb30107618b0ffefab02cdcce05d17b84d7530020107dded0f0a0088cd683090fcdc1800cf06f0ffdccd038f80fc1cdcf5120db015bbff96f0a702110007cf06fe0676c781c0cf8b12d0cddd9e36809f765746aa0231a08756cf36d076c013cd013f663190cc0b33e7266724424943dd97166d114f1018108b5e8720181087363000394418200da142f103618b97210f27ce26d132ff86693435c01830c08953b068184048300300c02776182032083fd6304029d380e9f60718f005d1f608e095a0d618f00248f00500001810`,
        hex`d4001f87043300070b303310040005c02b00d0040008100420141004400dd00400b00156008f1012110fa77c9916e0050bf0ffef0e2211fe04000df0ffdf0cc0ffbfcc0cccfcff0cfe060eaa82050d0410ec08300c3f040db8a4016a053e15dd0ce00400f0560400b0deb300dfcc00db970475cbcf00fbe300b0cf0c8304027400bb9e01f111a61104503e1303230108`,
        hex`d802bf87041e002a0001f0020b5616f00300b018f01dbb11d00818f0046180183047e0184047e0888819207447e01830e047d088ff860710b61810d0bc189068660710be761700cdce46908866061820cfc0ddeccc75801830b00bdfcdddcdecc69f6088e8ef86bb66665a00dbdccddbcc6e5210888847206866ffb666ee00ccbedcccf3ec6e2100b74080888feeff6be6eeccccbbddccdb8c861820808631008088efc8dcecce0200cbccccf83b00182031108088cccccdffccc8ecbedcec8c88f16618208b100400cccdceeebfc6ecbeec6b86187068ff888b88b8eeeeeee63fecbb6e66886648308c10efc88c88e84800cebe6ffc2e20185088868c88c8cc7fccccbceebcb8682f1078182061109000cccceeeb8d30fe18508088860688c8e8378eb6ceeb008866bf001830ba4b01084d006866081b0186d5686200683551664d10660657c0ddcc5f1086304080180013806f05007b016e6210805113104d007f21dc8e18108051805140960100ed861800cb6ff201d04100`,
        hex`600242481c2800fc1314f0053ffc0153fc02b04ff014003bf00314f001f80b017014464f00236ca40ab46116370cc01f5c80b8643ae0710b1b7cb917c216bbd0dc170cde2436b88be88e3d00e0ebf9cd7518103cb8688668e6c70ec0ec52080f0c0c3c68e67fee68eeeeccbedb4918fd66a9288068cedceccc0e1400dccc6e9b07ac373d078808a3becb5d0b9217002cc8000c8ec7cebecb000ce71b1400e88bff8888eeeebec8bbbee813001410cb1c8c291cccecebe07200b01b1518f40bf30beceece61bc8928d100c200681cecee9d00fc621014108068680f88ec97ee68e8d5076b42282711681b0680870c8608bd0c1410e717c01301f5282701fc0be33be01bf86606a117d0cd3d104021dc3b692a3d0c04db3b5477c05110d7eb3410`,
        hex`600202481c2818fc1614f002e1eb14f0053bf001edeb60d13b76e014f0023b901546bb0b237c1c0707892abb00c01f5c1c1c2920310b1b7cb9171410b00b171c144c8b88663d10dcfc0b3e08104cb8ff868668e8cbcdbbdcdc0f1c0c4c88ee68d907edebf1cd0b1ca928082c0eccc8bcf9ce312bac47c8cccdeccbe3ecbb322c522b1410cdcebe0fc6edebbee80b14300110fc0b27cfbcb8fb4baf108c291cf80bc168a5006f1c1508f40b550cccec71eedb6b8407f03bbbcc6c1f5cef8068680f50008e66eeb9ccd30b034c686806202dc6e0bc091410e717fe10041106ddcd583d10e32be02b6686a207dd3d203440215c2760f41bed68db5b547709d05110d7db605a11`,
        hex`ec029f870425002611fc0f14f052bb0014f00299fc1214f001ed1514c0811814f0143d006214f001b014f0020a19dcacb866aa2c2c65177b7c68ef2810cc1570e90b9f68ebcbdd0da0085967b8c6c40bbbcb9f0c15002a4080b8af686888eeaa08cc5309ec9d06c4268068b60d09db0bdd624b09bea11bda2b2200bebe2900f8130014105c1888dcccbbccf0bb17e808b10ba81c88cedcbcffecce8866cbcc66b6f6490780684c18c8cd8cec970e806b2500b841173f2c888fcd8ee60e50073e4c9c1c888788ecbbed0781077428984c6821b81d2daf0cf54c940c8fa4270c009366681a1c3a000658190d418630f210c6382b2c0e10c60d884cd9e1086c1c2cfc0014f0018014f001b35e0150`,
        hex`ec029f870425002611fc0f14f052be0014f0013eec14f03d151614e0150014c0f518a1e06b0c14d0c7d07d0766c23cc0ebccec7b8ce61410dccceef960725b6808ebcbdddddd53edbb590b1430b86807e89608e7bb6b660c5b42076888eed5c80c0c86590068c42680b81db60d09eb88664410920b6438df88ccdccc8e1210686663866807085c18ec07bbcc39107001003c00a81ca70cbcecce2c0cf8fd1bc50b291088c8cdbcbcd90e5f0014000860282860881f88cd6e860e6c079c5c6e101788ecbbed07607228ec30980cf3668bf42b636c88b68888258fbf20602730ed200658190c1004a157c6386b04b8880cb1e16c1c2cfc000214f0018014f001b35e0150`,
        hex`ec021f870425002611bc25fc0214f03d4016ec14f019b0fc0214c0a02914d008aa17008cfc0114108e86012ce2180f2c1470e11c03d06bde2a40591420620815501c09bb88061400c0cc6b5d6b80c23808f814005b1b2950140888f8f3bece9d08fe6b0080bfb87f68f6becbcc8e662810fe1440b6686888beee86f16697080e1cc4168068e6ccc3cdec8c0826071410643886ccc7dcce6b270014505c18c8cc87ecbfbcb60b032ca82c8f0cdc83eebcf708270050202900a31cebc3ec0e3d00111c78003f3ccd6ee1e66b005000b4206e1088888c998eed07221966660c2d981c68f8354d1500142088e68c888f00a4270c00f19c623169188c4cc6086151801c1a14f802b628d4c7804c29f00014f0016000f4c7`,
        hex`ec021f870425002611bc25fc0214f03d0416ec14f01308c42522bc4e3c14c0c41ba014c0b81814f02be1cc14806014808b5106143068087b7cf81420cc313cfc28104b08f8beceddddcdfc14101540b88868f6becbf9cc3d09146080b8686888f014000100ce17c4268068e6cc8fcdecbbe61420920b643886ffccdcce6b66e8ee6ef83c0714105c18c8ccecbfbce23c1886ba1ba81c8f0cdceebc87ec6886940051004c28a31ceb87ec0e802800150078003f3ccde36ee6da103e4ce01888888cc98eed97983c68352d7f8de68c03888fa4b7f13cf0b7b200c608afc74014e8b62825c0804c29f00014f00160f4c7`,
        hex`d8024048fc062efc1db8eb46fc0618f00c47f006b047f01c0ebef0048088b818f002bc0718f0024b1ce05f10fa06ab56033c7d07eb0800f83e181840102b68bf8688e8cf0b00cccc2018409b688b4e4700cc6c8ba06b1807f669187f3608bbcc8c68663060fc6a1b6c076bb6e0cebc66fce93b1870e8ee8be8bece916bd03b7820430066601ce90bbc416618001a00185005081700eb740cf047301820db181800dcbdbbbbf88c2c18803200ccccbdfb86ed8d189068864c18ddddcc4788b6bcb50bb81b5f408b19003fe8eeeecd00c05f003300ba4730681e1188e8bb6008d0716b9c005d6c511d88beceea191c1770074e8068c818105d008e71966620b8c8081060d17718300001b0e4d7d85750d8`,
        hex`20030787042148fc04b9eb18f00c5ffc1eb90b002ff00318f006a6fc1618f006fd0aa6fc03783a18d002485cb0bdec57071800a670484c1810c568be4ccc1e10486cfd07ccbca7cbdddd8c08451766483ce67fcc68e8eeccbbde1500e1cca82c482cbc07b60cecccbbce1710ccece6f126f027ccdcefcdbcceeeb518eeee6efc4f2b485cee6bc6ecb8eef1ebe92b5a37e70788b8ebcc3bbcc65818b88bb8304c18000e302cecdecdb018a84c482c4800662c0cdccc3a10306c88664b288f8c38dbce2f0c489c0110ec1f88c883cc8c609c7a00dd0b369a0888c8470c6668203daa3064251c4e106bd72c485c6868cf0783888e7e00472c18507a00630ceb9f0b8808c0bc2f1c18606006a10966b663215320577c1800252005c0e508664a1157dc5518a86cd4c104a86c01c066281e`,
        hex`20030787042148fc04b9eb18f00c5ffc1eb90b002ff00318f006a6fc1618f006fd0aa6fc03783a18d002485cb0bdec57071800a670484c1810c568be4ccc1e10486cfd07ccbca7cbdddd8c08451766483ce67fcc68e8eeccbbde1500e1cca82c482cbc07b60cecccbbce1710ccece6f126f027ccdcefcdbcceeeb518eeee6efc4f2b485cee6bc6ecb8eef1ebe92b5a37e70788b8ebcc3bbcc65818b88bb8304c18000e302cecdecdb018a84c482c4800662c0cdccc3a10306c88664b288f8c38dbce2f0c489c0110ec1f88c883cc8c609c7a00dd0b369a0888c8470c6668203daa3064251c4e106bd72c485c6868cf0783888e7e00472c18507a00630ceb9f0b8808c0bc2f1c18606006a10966b663215320577c1800252005c0e508664a1157dc5518a86cd4c104a86c01c066281e`,
        hex`20030787042148fc032ffc1e890b47fc14a6fc0c0400ec47f00cb018f00647e0173ca6fc00783a988efc0131209f28cc6c48dc4710c038620b487c6f176800bee208b407ec2d17484c6b66fd07ccbbdcaddd8b08ecc8130086483ce87fcc68e8eeecbbcd170073ccbc4417e9288888ce210963ecee9d081700882b8068f0273fccdccdbccebe16008f1c1e48acee8bd6ec350c690018607e0100b8ebcc8c1ce12b00382328487cca07ec1dcc2100192cf61840868ea80ccc1ccdcc68210818603108662f100c1d2f2c6a489c666000cc1204cc6c181018083d632105010ed0d719e60b906c1ed01788bb0fb079084950486c6f80f60bbb4c01cd8e171cdc785c490080f8cbed1dc0bc7cb508786c00800680687521e700cc865500488c8068ee068122c0866e10ad7818000c70a86c081810b8d843f80500`,
        hex`7009bf8704560037000100106c051001f00510011cf00811111cf00a6a39f0081139c0800950c0061c10e439a01c60bc1c2039a0800800c50b1c300b1c2039901c50c0bc110e1c2039901c50d05440399038705306101c203980881c40dd1c60c439701c50cc1c6039701c40d0cd741c703950801c40cdcc6e1c60edc11cb0c0dd1c80b0eb0eda1c40001c10dccc1c8000ced9ee1c803700cc66a870c0ecfa3920881c20dddcccec66cd06a770cc8e37201c00ebd099cc8b001ca06e0636008b00006bcbcd3710861c80e0681c007fb88f08c0cccbcd8a00f41c60de20881c008b6686cc77cdcbcc370066e60c1c90fd086e006866dbccebccdfeb666666c61c908008ff88b8888866e6bcbbcd8b1b0066b61c609b01000bbe8b008866b8ccbb1b1066fca850d83080888b868886ebeece1cf000081c006b8666e7e6eeee1cd0f5108088861b68c6a4008e881c2013621c00fd083d00e8cccd0cc08eb8ae0037002f726888882000c88fcccc0000760037101c7088bb86881f00dccd0c5621687837001c7010008686c8cd3700120821680f331c606652202ba3335113888647f30033518889011cf0056400641cf002804088b8001cf00580681cf008010038d0682243731cf0075fe41cf07960e4001cc0d1f4071cf096fd001cf05be9e51cf0165500281cf03faef60d1cf040101cf025001cf00b8ff70904abf70a1cf00a001cf00a1cf80b1cf00955f07c39f00b0001f00b56f00b8ef10a1af300`,
        hex`30045f870426003208000d35f00981d151f00a39b06665ac2b39b01c50c0356e39f00088414cc06b72f0001c5031cc383a39a01c50cd8babf000386030543039908e081c20c0cd1c403980101c60385039801c50dd1c6039701c4007d0cdec876639601c5074086860d3fce089691c10cd1c90b0ccbc52391c30d0cdcc6cdb86cc3c52298919b00bc0ddb84c5c516052291c306c09e3081c906606211d725f00dc5129977b00008e1c1083f8882b0abf0937004b977507800e620cc6dcbc6e0c0f0d707d562c3e1a0966b6cdbcce2a1df46bfabf3086d30c6866cebbbbf16bc518f87b19298888b8681786cbbc1b20664868bc10dc198f686be8ee1c408c600e2a881db89c0dceeebe1cc0522919090bcecec0008bf82c6378f610151d8fdccc00ec5f08dfa0c20d087e2000cccc0c00b06852191a9a8880330986881a493910cabe0f666888dc37009b30d1a8c0000186521001f00219097a911fdf52d9399000e1c841bd52c93990d49001d038f009e97c000160`,
        hex`30045f870426003208000d35f00961d151f00a39f005ac2b39f004c06e39f00226413cc06b72f0021c30cc383a39c0061c30cd8babf0023840543039c01c2003c0cd1c4039b01c30385039b01c00c78000dd1c6039a01c0088d0f3cdec87663990b00b8008d9d074081160fce01c808888cdcd1c90b0cc52390b1000882fd8cccc6cdb86cc52391c1060ec07b84c5c515239f116eedc1a19261ca06606ba1a2308de3720977bb700008e1c0008663d088cf1de1a294b97750780b8688607c8dcbc6e0c0f0d707d562c1a091f66b6cdbcce2a1df46b9137fd86d30c6866cebbbb6bd8c518f87b192988885500cbbce21b20664868611adc19686be8b1ee1c408c600e2a88b89c0dce63eebe1cc052291909cecec000e18bf82c6378751d151ddccc00d1ec5f08dfa0c20d082000cccc4f0c00b06852199a88803309e386881a493910cabe66688821dc37009b30d1a8c00086521001f0020019097a911fdf52d93990e1c841bd52c9003990d49001d038f009e97c0160`,
        hex`30045f870426003208000d35f009cdd117f004c06c511039f004c06b4639f008c0eb8a2039c0413ccc1c208039d01c40542039d01ca039c01c20c011cd1c4039b01c20d0385039b01c2063ddccb75a39a01c0080003c089c1df1021c0088d0cd1c703990b0670b80086d09a376fce01c80df8888cdcc6c1c70b0ccfc52390b100088d8dccc6b02db86cc52391c10002cb05b5c215239921c20dc1a193880c05f0999373851dc51296c3101308e1c10f63d08a18cbf093700f1977517b89d0cdca38cde5119f06b4d308f1a098b6f88cd8cce2a1d66e6d5ab378b888b9b0ccebb889c19200cab3d7708cbbcfd381c60611adc191f688be8eebc37301c803900be1b00b866eeeebe54d068061939cecec0001c306378751d151d8fdccc00ec5f083790c21d087e2000cccc0c00b06b9f1c1a9a8880330986881a493910dea006430d88dc37009b30d1a82c1a52100601f0028068c5d808fd0139f003e1d839b00052c93990d49001d038f009e97c0160`,
        hex`98061f8704540026a8f3099c2415b06667b8c06c87653e63c06b1490262930c0eb3c801440cd062c1450623d30cc3c2014602910c0cd14f00011d0143065603d10dd3c3014a0e607a414b03d00cd14405180c014e0113c4f0014e0c0cdcc8c6546146027d1cdcc4a5b1480ec465b1470c48c08284018156084081821000085d81460be3a6b14703b00664b80651c14506dc0081430b81b1480666440b88b29501480ebdecf5986167cc86c2940140056191420ee787b401400ac58c8eece1d144038bc074c081410eceedca14014003c0c0d4309ccecee8e1440b12706f01cccee790914207f188c180110f36808fb862900c88888ec0c1808149068e814003c0007877408818e233829104932931cf93d1470000168091af727147039100b3814703d100000e314603283c86c4693c85874f60288f6030428f02914f0671014f00343f61414f08e30f50214f017002af7149ff01763f00114f00377f0154ff016daf01559f602009ef0153bf01f`,
        hex`48025f870418002d28f0000f40f0050a18f005f018f01dff5ff00518f0055ff00747f016b3bbbb131047e0b0bb19000b5f00ff0fb0bb785cf05400fdf01700bbffbbb0ffbf75bb18400f2400f066f61810affbffbfff0720cf7b0b0c0f00ff8bf6590731202f101800efefccccfb651788dc881f88bfbbffbf3100182095507f80d888f8ffffbb1800d44f301840809e07b81210ccfefc4e30ad5088188808b0bb1f0fbbdecdbb49004760c14017ff00bf0500ff47009010e16003b0fb40005d109600220ca0390a210018001d0001100e00a8103150ea0049000478700140bf523178b08c1a3c700110`,
        hex`00039f870426002347fc1614f0f1ccaa14f000c014f001cc14f014c014f010662166b4081430c426e10766dc171440deb02c88886f66170066dcefddccbc0fac4c88f886e0b208bc271410fc071910c8cc8e5f886bb6eeee2830864c28fe6608ce6bcbceeecc8cca1400804900002700a9096bce73ccdc14304800b68b88f80cc7ee68e8a10c7d0914308c888fb8bbbbbbac0c1d0c144066898c50003c00ee6f080b2c1b1986c21430cba5101410c4301420c86ecc0c00064a6806000d500066bcf8d728e54cf30786686b86ee0c1450b7008600db00b4081470941c0e6c2068c6b61450f487a20070c800ea103310`,
        hex`6002bf870419002b0001d080690613e018f0238817f00400685ff01dbc47f03518f001bbbbbb8047600bfe0950b0bbb86f66b686ff8888f6ffb6ccccbcfd0c2e608bff6666b6887f888866f666cfcc45607ff0bbfb8800c66c1800f7f8866f6530ff0660ffff00bbbf8f8888dc8cee180088f66b2b30ff2b66d7ef8fb812108c1820680f3e444020feecce8b12100130fa4710c0902033ddb3ec8fe78868868e002f0066cbccfbccec181030f32333f37f66668866bb68660110efcfcccce0a82032de33fd00a210bc88686f66867366661500c0600000b8330036460066660cd1bb6f210117f000af00006f0e7ef105dc18f0050d000d90`,
        hex`6002c210f9da6010f922810810d91800f8666b66bf10a98b10496f6809065af8180f0300b66f2b00d810397c11001820bffebffbbfc226edbe051066ff4440c03ecfe3bebc107968161039e0de3d8bd3fbda06b62e197e001049006f32333233f10868cb1500faae06f6105920c33c0380420b07cb1019f938e7872d000010190bf6f610f902688f6010f936`,
        hex`60024210192981f81718f006f8f83657f91d0847f01c708ef00210990f6910096b6ff68218f76f66e60f89b0bbbb6f33fff6e4081800f6cb45701009c70b00cf1029a705f8380ff0afff008b6610198e8216667df61840cfffeff68ba806ebb88e18206f1059e0fbcce5ee10796847000f3900eedddf338e8f88661039f8ff7e0f49003033ee33631079bbfbcf0f4900eedc1029861b8c88c40666ff6000e6975a0085801019ff09e11200d7003bf100f6043df8016226dd96f10530a0`,
        hex`60024210192981f81718f006f8f83657f91d0847f01c708ef00210990f691009bbfbf6821871ff80080f791700bf66f6e408fa5208bf8487b6bbfb0b00f1cf10191900f84800ff0fb07f88668f88c8dc8e18107c0c060120f6fefffebf1110f3c88b18304450ecefbceef01820103967060f3900ceede3e1fedf089e1907100f49003233db3233f0088866de18f6667df60f5920333d3380f326e6940666f8e118e6978666860380882709786009611200be60019009f63df8016226dd96f10530a0`,
        hex`9c025f87042100241080608af6014014f002a3f80214f05515e7540611e7680df7018214006c53f9013cf0011af700140046b7b0e7bb66bb14003d90b0fb6ff3cbcd9e172980bb666fdeedcca200ccfb1480f600804b08803306660d5914000614007c69299278bb6688ceee65193e148088ff88deec0027e488576f88eb4b19682740ffa20931f84309fa08881700b090001410638b8b3607a2092410bccbea08f7fe6f633800b8f88f86f62710c0cccd00e0bcbf3e7f8c8688866bf6ff2109fccb006e1120d331b3f366cf88fff666d306f340303ff732b38e5000888ff6fff9003a102810333cb3b0687fffff806f666fcf06a143bb0f92266ba13f01bf06e684f80000a3060120`,
        hex`88021f870420002510804bf80214f002350814f046cb14f000c0bea876145005ccbc768014409f061470b440e29676143066db14e066f6ef51979e14106666f8bf1d971430f69dcf40886b8f08af251e71bb7b6bff5c00686f6866e270dfbbf6e6cd0c9e08668ffb000c51506b06c08e8076b31806c08c60fb0600f138fb00c02259006b0fc0befa232900d8776b8fe8cc8e7a1410dc9f70fb8fb8ec6329221481ff4b005120da40f00a084c00f3666615101440fff0f6f6ce1400b66ff05709f648cf6bff3fe66b8868b866f0f76f6f66205abedce3febb668fb7066f66bb62503097de32836e070f0401eb49007f003ec3330388f823172658b980bb280001d0b037600110`,
        hex`88021f870420002520904cf802dc04e88cf81314f005aee668aaf6016800cca1eb28f0013cf001b7e6d118cc29c08011080f0729c01019c029c0242914f00279fbf5b0140080b8bb6b1e81cfbb6b660677084398bb6bd76fce0c6f18f61480f6f6e5ddfa18f6e208cf57fb06007d8efc1868860000cba440bc14000a390800c0fc1460b0f3bc8e1420cb70fb8f88cc7a4a296bb670f88f88ee4c29936fcf27107d20f80e00b116689366cf10261500bf88096819607b6f66863966f0ff6f1e177dffe581e06e36b36c49077effa03ede3efe8f86b8063e018030d332eb8bcc1601807f3323320b8b68ff14a09d20680af0bbfff8590170b001fb0d80`,
        hex`88021f870420002410804bf80214f002650814f031b0c7861450cccf14e011ccee961450ba8680143027a0fb3879cce1a61400808868b63ca71014001f180969143080911817c7a528d64098fb8f2710681d81bbfbe7ffcc8e15192780fbf6e639cd141044916b06c0fa1832069aaa78fba9266686dd9728008eecd5083307c0cb2940b06b8f9fe8cc6ef6f62e193c708fcfe8ee6effb106177180ffbe9b00f66f6f6606b5370039f00a08750068bff87a063b40fffff0f6f68b886868bf6f68f6ff66ce1430cfef6b3fe66b1400ff806ff7ff66c64f40bedce3fe5f668ff8ff601400bf6240ef30de32836e070f00fffbffff18513ec333038825f823176619003e81bb0fa0cb50000e90`,
        hex`90024787041b10f90068f80518f00eef4fc6928048ccaed6df38c07ee647106675ef95f600083300b6fbcbabf6014f886f666b51584770809808c42f05f7b80b4c062718f1a7b0bb6766666f693847a0bb6bf808346726f3a0b08a05cf8e983868553e1820b88f88debe18105e60df6606f0fff0c6088888e3ccbb7600c3001840eb6f3fd56f4220cbbb0586186000e0ff32cce3be8f88cc68efcb68f6f6489a33dc337fecf6c6cd0c0b6b18a0fe1009e33b8886ce6b06fc300047700000020030009f8b88b666063316fee96f3b6f0f18f002fbff664b16bf10edfc1890ffff6326f6cccc13ccbb35d01840cfb0d17b0618000086a918603ff2039090`,
        hex`a8029f870418003155f81a1c2008c01cf00938f00aeff609dcf805ac4601f001b0bb726ff008bb962853f00360ffbf8318de1ca0d0dddd1d2f11cdcc97ccdb0b53b0dd1b003721ddffddeccc6b00680688fc730554d06bf600ec6b86f47d068e05cb54b780fb8f00736b666c168508c6cccc5d987f60f68808bb6b681c3057cfccfc3a40f0a010806c06f1bbbb081c20c177f0f660ffcdff8816bb66d406d7c8c0f2e7efeefe54091810f6fffffc6a5970491eecde6f88883f6bc66cf666669a0614a1ffe33ee3f686866fc6ed8c390066f61ca02223321bf38f5607c68c782955b0a9203fbb6fc88c886ffc00ab09fdcc20a08088fb6fcb8c029000861c206f6a5898df10cd01a2f8010001601c10`,
        hex`fc029f87041b003155f81a1c2008601cf00938f00aeff609dcf8056ff008b0bb6ff008d3fb66671853d0dd0110b0fbe3ebcfff2614b11b1011d1dda7cddb0b53b01700d00920cccfcc00cd6ba6f0052c06bb66f58f1c10608fd0b0fbb6087fb86f86068088f62316ccd8b09b088b6fb4063e0666cfbe8c67f000f0ff066c16bbf420001c006f7b89f0e66e36edf33719bb668e26ff66c0fbcc0cc759ef32d322ee961d0066bf3830061108566030afd33ccb6f1c00c6210068f96f86590130332332f366af86ff66cb1c00f813c920ff0000038088b86fc6df8c6886f86f30f900b0b8bffb6fc88c688f6409b62697e8bbff69007f0986c70984f8013e1c106f66660fcc1df003f74133ccccadb01c90c0ccc36a66f200001f3a01f0051c10`,
        hex`b006bf870447002e0001f001105415f00201f00a010400c017f00080051055cc18f000882f10bc18f000864900abc00c18f000081800cc18f00080c70600111830b1b05f0010c05277201099100160681100c118203b1111197088880618105f20571111115e70684800161820f5101800d11880f8ffd6112c18504a6080861800b618704a3005880110f61800271017200a2015001f688888ff6f189031002d105f868868f66618701c0400fd80150088cb886f6f6ff5061860cc0400c1bbff883f68ccf6666f66730018407ffd1dcdcc8c8bf63100e788f60f8b108f40b1dbfbffffefbbf866880088fbf666188011ec33eec3ffff88ff06008866667d06188011bcddebfed300fe18d0c13ee33383b8bb9fff0060666678301830d1ffeece330300bb6b00e5f018300148500a21b00b003d001800cc1d11b1ef506c61de4900cb1d11c118e0006841f6440018f001902018f0017b210118f01b008f1118f0275e8218f035330118807970182000506118f0100c2018f0107950121018f01a544000a9d0292018f0010b50187049203f631870003120226018800f0087301810917052b00018f002696018f0016190e2a018f00649f00018f00600118118f00161e0599118f00249d0d19118f0030031b061a22ff00249b03695319066a52ff00400199056d62ff004179532f0010f80`,
        hex`90021f87041b002982f60536f60366060821f701181095f6018018f006471018f0019a18021830dd2fa01810ad367ea6e128c546b11d47f0034847a670f0bf18501036b86780064e06ffcb3b61c67656d70566b60f50d03120807e36203a98c716171040191890d01900df584cbf0501701d0d462011096f86083eb6918ef88f88b618102759d20130c0c308611068af88f06ff7f0ff6ba10986088086fdf8c798e63c3f3e3c8ff3fb6f37017690f006e0cebbe1eb96060f88f88ea000ff00efec338bb8fb0f3c2819499020333c3329093020ee28f900bb00886506e6cccc01ccacb06711360118005f6a0160310004b70658f2006060201810`,
        hex`b0025f87042200270910d083f6010814f002b4650180dd14f022e54814b08f370814f00278a068290c14b0d6184208f390003b209d0614a0271014c03b2014b03b3080790614f00d4c2914b060292c271410fbb988ad10c90668ffff1400c0e61400b0bb4906b036666fc672ac05ee140028008888bc0510a695286fdf5a0620298c77166fbe1410c0edfbeebb620988e3886b3c2073067e08eebcfb99bb23100400686f7306b701ed7fbfbbfbbb6f6888fb08f366f69a161400ccbffbfffe3c106880686ff688087eaa20ec6bffbb6f800d107ac00686be30bcf6ffffc8408df6dc4900ed44301420763000130006400904516847f90072f90194168fe6cccccc025a1450720acc508a6a3d5012019db88050200c`,
        hex`68035f87042400290910d087f6050818f006bc6501c0dd18f02af98818f01e90a0002989189011991b911840af2618a00620049738189008062085371880473026374018900d1718f002a63085471870805f20cc2f401820fb88de178e1060b68cb4571800b06b910647008709f6bb66cbca490d6060182088ed8e3f2966cf8849cb6feff1b8702918408849f0ebfbee8dbbb60988881d10180023510e8fbebcfb68880927173e07ff7e1740c0edbfbb6b6b8819e6341066860b31af10bffbb69d8b44006800608909096be0bfeb6b66ff06804a21665df61870d0fef66b60f88407361850c0fc93796886a6500100e1060b70252701f00218f01e60f86619ce4bf9016100e6cc01007270017031c01800376b01a00cb066f9015862`,
        hex`28091f8704490040a6f61851f0014c26c03ff00c2060bfd020c05bb6367608e03cf1363ff0058006c0cbdb3037f906205a383ee120605f407ff005062030ef14f0bdf0025f0001e73e80886800eb3dce20f00a866ff6bf7754d8f70111682c065d0620f00580fb182020eff1041e5f00f6ff66f620f009360920105c181220e08088c8fb096f26197c20f0027d00e866ffffff71522420d0c129ff7d1020d0f07819bc20a368ff890940f0001510b03f00c6e36b6f5f2020d041006fe6889f6f8608686f931720f000e6bffebffbf66b866a076ff8201057a80110d03ec332bcf3bbf6045a20e000b0de3c8fb3bbfb066217880920f0003ebfe33263b6fb662020ccedcc20f00020c34000bbff0fee2000cbcccb8ff304fbbbfbdd0f8100cb0cc020f004b0b63fbbf6608666efd053cffb01676f0b6b211120f006e6bee23ace10f405b0e6cdef3a30f4066bdc48243a7ff404730aec409061f301cdfea50061f00036c6aff40101f50a546051f50400c721d000cff607f9b6eff60627f70e20f016a1d020f01fd8c70020f03f8110c1f00e20f00b81f06f62f132e3f12a02f9050020f01612f90602f90df2f80e6de85ff00c41f006f2f80500faf80eeaf80ddaf80c1ff00763b0d1f703449d01f005001ee0`,
        hex`78039f870437001f7ff80d10d088e698c6680032782f100800bc4c5a685326c0ec4fb090b60888b6bc820610a0680860ff1080801168e70745588d10864c254a861000c0207010b086080f10ac051d308888bf6c8668ff6f081f6088df68f8f666861f708886e768668fd6591f10b8f86ffe10608ef886888cf866fe3f206fcf66bf6bf666df0880f8ffff1d2023f37feec3bf6b0680f86e508fe3dd23be75088c08ae20e0aff32e336b1040c0f11032bfce3363bb6b06ea05b67bccbef130b0fbfbff2100fdb692696bbb660f6666fdf60f61b0bb6bb6b0683cca0801506beb6fb0a3161060bddb7ba100b0e6cdccb1ce1620b000d0e6d810dfa898486aa25210c01d31c041f00fdd2af90dd041c001d041d04768215051f00e41d092f01e31e01ae3d01d92f00dd000`,
        hex`38025f87041c00287ff6020814f014558014f0018b0d902014f001223bf001b9322920faa82032233be03ee33333fa14ee16ed56e0bbff5a2118e04f00cdee1440b3e8085ee5170000ddec2d473214007dbf4f10c0dccdeccb3c15fa6100be14000b00ecc8dd6fcdccbefb332020b30800ffef0edc8cc8ddccbef9ff0c00290020f3ebeeffffeececc8edcccbcbff7fbffb029103233cccdffcecceeecebccccbbfbbbff14100b0032c3ccffdccdbeccbecbecbee7bbfbff10091a0033c3ccffecbefbccbeeefbbffc28101410ce3333bbcbcc7ffccebebbbfbbff14107fb0bbfbce3c33cc0100ce1310fbfbbf14002900b33e161410eecb9b00ff4f00140029006b20322600eb8900bbbf1510fe1410bb0b223ebbfbbbe5dc8a00fb9f00f920bb0b20ffbbb3bbfbc0ddccfe762900bffbe529bb00f372006f00c0cdbc9f00bfcb103a2acf09ffd506dc1410ff2c211c21ca0120cc2f00ff28200180b0fb007600`,
        hex`e8008f870438000437411604f001c0dac907cde605c06c0c30c08b1204806e2400080000ed1724005a18fb668604006800608868c3008004009405821504f000b8e8be2000de0080b8f6a507ff220400fb0400480004008004d04c20f9880400b407b8bf00003bfdc39400bb00003e3300fff02322003012c2007f60cf3300603fef3f08a92fa0080800005800009505000560b11800`,
        hex`b003bf870427002b0001f00480b50817f0048818b0c00e083086da18100d1870cc0c2f308688aa0600dd2f70cc464086071010ba18d0882e100000d04960c0a5ee75a00106203700cc77100cd8752001106130111d1820cc6d796847306150d1d1c0ec1700e7cd6c68bc50612010d1cc7fccec00c0cdcc662f50f70000dc181011ccbe0eae92006c68061860c15f10dda3cc0b2f10d320a0500c4700cdeebd00d0cc6c1a91d0dc10e22f00bc76002fa01800cdeccdf2a500602fb0c200ccccceb89fbbbbbbc88b2f904000ceffecee8e6eebbbcc8efe2fa0c0cccbccec8be8dfeb3ecb886618b0bcccbfeee388866b6c18d0ecffcccc3ee86bcb6c86fcd6806010cccbeeee880b6fc0cc866831c0cb3c7c01cfc08c866618a03100cdebf50b07006618c000cdccccddee20016c666661a000cddbbbce4f01008c18d0666bbb00ec1800c0688649b006b7bbcbbe08108c6c31c0e0e9bb780031006caab000e06bda09408831b0e06b302000009560abc0801840000cc1017088196815f30531f0068068adc0e66063f0070c4af00678f30400001800`,
        hex`b00342c0182947f51cbfc8d7b8c088c0bf88b6c08800ce052488864720d0802f879118d748c0983020fa63bf60bc304d24186094641217008c46302189300c13c10818606140d0ced818230338c0a847007107dcccccc0c82b00c10b17101145c0587d2935048c66c2c0981cc4399d031e89c923ec00cbcc0618006b4ab13205ceeccf66e6e36ce674c068ce68e7b6eb8e17b0c018eece8873b6bed7b8c058b8bb8c82b7fec0188cee8868cb6686cc38b7c03808cd2dd86100ec8ecfcc0dc06ea7d8c008bbdce018f001c200c6041800fbd7edbbcce7be0cd01545018086b600f7ee0ec018f00008bbcbbbac4e0018e000b0c018dc11f800e0522a10c0e80418d0bb2a10cc81d984490042208082e9cb4218005cf80360118819f005a618bff85200`,
        hex`b00342c0182a2cf00547b7078517f00360182064c088014068cf23c07800e0ef4580703484840829c0f8000839c0b80100ecc50e18000c0a4561801217cc0d318604566150c0388866c0a8070061cec0085b13c0a82f00be0e060404c0d843000ba6034845c0687d295f050aa8b81c2f106c1b00023118603319e6ec00c0bc2fa0fe27cee88eb7bbbbbc20caccce1d04bee7ebbb8e2fb0c018eecebcf3e6beefc8c038c8b8bb8cfc38b7c018ec3ee8bbcb6b9c50c7c028c8cecdf0c83100cecfbc8eccdc8ff800c008b61c73ddc08fe8c200eeeb0ca7f800d700edbb0f1a8d2ce866b6e700bc0e080918d006b8ce51bba618d7c8c058cc2ae8e0292041c0c200d8d82930180032b0800f30818083e961678df805190016f3064bf0056028c6e0f16878f31c00460800`,
        hex`f0021f87041f002dc0f80648b70160543418e8f402867905d046f00308a88894dfb44930d11ef9001d182087640d4404584920d11b394e139158d0951436b754dccc2a64d0dc1400305081cd93540c10181030303f03eb70cd691cac3857138c7a88d0dcbf087a1840687a98cd1d11cd4730ea2f20607a601c6c21bbbb8cec2f204e68d0dc1810606bbbcbce8b17008052699c010d00bfc0bcebeecb8c28b71dff11dd30ceccbbbeceec1820897711c16f04ccbc8bd58c2b106018701087043ece47cccb68db1418802704ee1800e4ed00060166a077d9288ecebc61bc43049f97d9083a09bbbba918f98818800a19beeeebbcdcf8a90849a8e404cebececc00f78d868830a8c0ecbc00e5ecb309d09200b4a70cbb0031be701a2201a9c8eebcbc04a908247a361e72cef11801f001ccfe3a01e000e7240180`,
        hex`c0021f87041d002e0800788801a00878787b648423d01df500b62317286490624452d1b8106680d4571d0d9400181880e353490011110239f3949210be30f00300c00111cdec74018e1860d00c117b1854594374cd5e1860c0cccd0d18f001cbdf04b630901dd19010b0b617008c74074161201d902088b8c86a03f58829871c08010edcccec9bc8bc9e0468889d03f34011ffddeccec8ee6ee66cd2d10468b9033440d04e09ccce8f6ee6eccc182001101830c17e1f04ce68b6cc0ec821008c1327da78e36c18002b679765ecc78b8808124abf17da68eceee76e00e01d28fea5ceecebe76b00c018d0c208ecbcebf90e423a1798cccb0be0be790b131a31c0b0bee0ee5b340201c0eef21801f0017a6818d01bc9dc78000fb0`,
        hex`38031f870422002a2bf0044d0290f504022ef0046676f504970230f0051820f0885f50001820f07818b022620b6518308f181c3018a9186070491011c1ec1238590c536f0d0011d13500c0ce183034a8504900101810ccbee3363c531bd0d11820c0ceae491b64f104361800cceb29d7dd1cb312f008f85f40ce3949001d1011cd009de018306066c6e749a9031d33d1dc9733f416c6cc1b5118306fbc60bbcb6f0566cc1a616f10dcd1dd18006beba21531c8c63082393020bbeb83050100fe18701cd1cc00e3ece8f3bece18c02c04cceeece89f6b8b88c8cd8e506120c1fef108e3b8bb8c8888d085cd8092cdcb0418006b0652c9ce1fccbcbbb8081840f86152094fecbbbbe841171d01802972068600eebe0e000d05db05dd759b191deb68018086681600ed464511c4d40497218818001f007a70ee0bc6f1288008fbb9f15801e0e06b1696f204e0bb54f805e018c0`,
        hex`c0021f87041d002f0800788801a004787801b0d018f00649f006acf003c1a861f014511061f006781801f002cd0a79cc2339804858e2946c3918505c11c214189000f5dc5723dd6708ccccc806ac8d14aa34c1cdbe148dfc038697866c881800681820b103ccbfcc68bbbb8c8c9c0468f018001400bf1417108e68b6b6cbbc8b4110865b352f30ce8c1f8cebeecb8e0275a7487a089fbbbebe8c8623001880ce8e0f00bebb8b730018d02f1000d04608e533ef88661460a6c8edcc3f0cc1eccbeceeae1401c09fc0be0ce0cb1458d177809fc8ec00ee0e1100a61080d69455c00c2209ebe2048066cf066688683b659d00ee003e781880666686886e75a9006300e0a7185c08d9d800b010100438d91850805b88`,
        hex`c8041f870426003b5ed43df00660666e13f000dddd1dc303ccdc7920f898f505a2071604cccc8dc6ccb9bc883622e0d0dddc9402c687ccecbb4b2802396ad04010be384100d104eaf50406eebcf5184f03de85f6038006c0ec2017dc8ce986ff6887c00eb917cd6888a27304088945dba7ca13d0980808189304d0d90100ec6ec0005c03ac03f9884400f0c9ecc0ecee06ccb503e93488861fc00c04ccbec70600c8f7584ec141013ecee8e718ffc83f60eea104bb3e33f388cc07b9c788ecee6bee73338bfbf0042040663b88ffb87a8070ecac048bb88b88b0f705ffc0bccbeceb8b68cf33c06865c8c1611dd17b1a5e013623f80510d14416c0ecefd8c5728e8116c0cc6e40d941a0c5058c2820f006df266a02ec2af805d16120ad020081f2028110e51a8a11075961d06523181b4248f30bdca0d94bd190d901e06803f1068001501aca8ff91821700df40d41f01042f00d6000c8f90609b962f0090400`,
        hex`d8041f87042c00383d17798801e02c7d7801f001d1d01cf008d02b641df002eddd1df009ddcc92f008d0ddccdddcaff008ddcc1d1df008c1ccef1cdd006e57f005cdccdcc1118c491df000eb04255773f000cdec31cb6b0385791da06ccc6b2913056e3af00060ccbcaa27cccc71698ec67700bcbe6707dd03dd04089cd9591c50c0ecbb3329301568001ca04e00691437191cf0025400a104510089801c0072b0ec7e086ec97266eecfe00b00dc72c90140cebce9b6380037f002cc18016e666bf36c8637f0005001ee88bbb6f1bbee6539992b05b8e63eb38cbbc0b659eeee1c20fee78f16eef1be020a95f801be19eeb8ebbb79c80d05a7f001ecebebcb7929c471f0001c10cc40007dd9312100b0dbdbd186018c6e8bf80310d102d4296c38f206b110e53b01f0011cf00a390010e4f8063910c6f000c7626d65f905e421e3f0024c867956f00860881df00986026858f10100f669bcca1ec079f409a7f2029260`,
        hex`1005bf87042e003600011011fc062001e0880800001011cd011bf00388881c1039f00388063c1c3039f001808808801c2039f001018036008b00010039f0008a101c3039e00837301c3039b00ca60008106f101dc0c7c0cd8c53301c405690cccc35cc1cb00d1b90cc860a201c501311dd52503710068b701c203a30bfc0cdcccc8c661cc0d16bdc0c1010d61b0088664330ee1c6011ddbc0f00bb8666f866018a201c90c1cd0b00bbf3bb8681211cd0d1cdbb88a38bbb37006d301c80011c00eb3f886bb6868c686e40c480ff1011ec3e8eb8f6ccf3bc661cf000bd003e83b866e7ccbe66c2401c90ccccec7f8eb866d0cc68863950161ca0e3e817016c1c30e5001c60ffccbccceceebe00002fcd8c866855008093101c50ffcdeccccceeee0000bddc5520806886681c80ccffcbeccece0000d0cc7fcc66666088860d0301e6fb60cccb560088216c66864f660601608d701c00001c1043d0cd8801c7408d604f01c08b11708901c6501c603352c0dd0c3751101c6089b22a301cf00310a6c188921c400455701d70100b50df711d600a6039700073407c9039c05ea01c707af0011ce0b2800037f00839f00022a137f0081dc0fed3569019e400abe157f001ddf4041e1035b0`,
        hex`34039f87041d003260a884f400d0400ef50847f5050e2585980ed51c00d153f0020209401d39e0357939f0000e453920c8a01cc30232740010dc56508212bb04c58c2886cd3950fa044f038c8c0c72a8394011c137101b6939308f30271011cd371093b6cd0c192629d9dc2905dfb6d0cc552011cdf1c83710b2b8393011cdb8c6381a002eca3920dbcdb60ea51c60e63900c8ec0eb50160d1ccbc3fbb886866cbccfdc73930dbee3bd604ccbc1cf00100cd9dc82a0566ccec7fd80236ee478eb8b6f264e7b8d504eb3f00003149af900e55dc191c0097003890b1098a0e05d01c00661b104a881c10cce00e0571000e05bb05499acccebec0f21425005a09ac006822056a00dc121c10d00e7501f000d00e6588f8031c50`,
        hex`d0041f870433002a0800788801a004787801b0d018f005c26130d061f00630f005ab00d191f01d1061f005d091f01d10911d19f005d94401e0cda73930f0001c0079f00518f006391918f002d83979f00191f00618202a89f100c161201159e1cd1830a019f679f00010d171e110cc0c88fb00117ef000106c6b0611ec2ff00024086b0017f0028868667bc0ddddf0016806be1cf4f003c9c0124b18e0bc8e5818f014e0bb2dbb3af104ceee19f004c04f3912057619c00cbe6210dccc6c08a1e1cd183096055d165f76dd0cec3c18103507bb6666802069e70a39c018003d16b688663889170be4b0091800682e00ed8810118dcfbcbbb6c060274f89c0cccf1d8cbeb8ee56b079dcccdfd18c88b8f66edac0ccbd1c1810bb66688618cbd1e5dd18108c6e07499bc0dcdddfcdcc88b806bc07888810076c301062069e10cc1810938be8000209508c9f071960c7717e0665c01fa200c7f905fd4832f0010400`,
        hex`f4041f87042d00340800788801e0544c7801f001d11cf0091d39f009d0d278841cf00055f042009a4439f020593901f004c14639f00910dca1f10355408ef009cdaaf00acc8ef00a39f00ac11c001755f006cc869e4df70500d0c1dc570471f0066b9d0690f007d068c69e1801f00306c81c00df3a13f702e69c2a01f004eece461cf008e0be97581cf00238f0080038f0098434091cf008b055f00a6c39fdf104c5f108ccc3cb111d207f051bd0510a1dd1f10d3a1a48371cc0dc11cd6e9fbfc8cccc68ddc9ea2a11b7dde0ebae076868e8c1c07fccbeec10d1b0bb1c107c5fdaf20aec1cc1bebf1b10798855d0e00711cd88065d06e5c61ce0d07f06a200c066c692e900683d381673d1fd40b10c68018693f207730ac7bb14baaff207761772c0061eb00000`,
        hex`50091f87044200432df00671e423f00c14d8c8e4f5038624f01088a8158ff02f24f0119bc0cc24f00edcdd3e0324f00bc011dc2015987423f0078c23898bf00224209c72b861f1008888c8c445d9f100d17e79156bb6eb688088bd699c38e22400b6bb8e67f00ba919bbf76b8ee824f00bd10080b6e7ebbebe9af7062440ec8ee8738ebb2470aff20101e0ce24f00effc00de38e8eb8ccbbfcb3c801a0d0ccbbc3ec6873d868d9f00ac009e3cc6e350a7824206cf80424003ecc6edca3059c0cf900ab81ecccecee19930166f87616847b3467beccccbecec300cd7905ee0590f804ae0aecb3c3ec0e061a931024f0026b00bcccc7b0ce0c121adaf00738020e0071cb400bb0f00549400000b00400896024f0080130bcd959b1f1058f2a0c096046f00d72006e6a30432021f100554a39c867806df0046068de6c9621fa0471c6741c246049f0028068cc2400301a00ff4c49f002d500cd0d249092f00463cd1c87101c4069f505d0cc87100c246049f004dc011900404056fa053c00008700247049f0020e46fe7514f607248025f000006ec6561095f607109025b02af80015f70aeeb7008df704f6c70f783ef702dd79ebf7081cf00124f023004ff80157f812bcf70124f01249f007809124f0065af80680b8f8158af8058df00234d26ef00158f30025e001307cf3018ce0e9f20223c010117af4026f800266001055f4057092cb6301f00b2420`,
        hex`88039f87043800207bf405016068c07873264610c0e1143ff00810c0cc0c261080c0cda0021070cc37041080300f20150310500f20cc8811661104f78888cc9e606088888e3c11002f5860bbebee3c961c08fb886e8b8011ddbbee8beefe93d1ecbb107011d1dd67dccdbc10605213cccc1000be5140d1d1e0eebb0c88cd9fcc3bcc8cc60408101060fd665b03eec3ecc6cd86fa9714800904ccececcecced0bb4080601b70068c0bccdce38080cddec074f016688ffc0cceecceecbbed0f410004310804a04ce0eebccba2528d66b35ee00b0f7086e4a9543cc1f1ace0400c054c00410ba970760f280d0ec0093b8ec6966cb355c678644b7b6c6818abac810cb10a088c6cc10a0680306c0ef199c9221b0180110c031f0000a7cc2ccd6c2dd073b008a31c062d014fb7a1040d131c01d10c031e010c00031f00030d331d021d052e031e0`,
        hex`b00300c0f8ffc0f8ffc0f8ffc0f86b`,
        hex`f4004787043b171554440410607d02a80c5068240410c86038cc0410ec2a8c02ee0700ee7702eee703bd0291cc920708301400e818100420cddf6eeec0d1ec1000cb88ffc0ecbe8c00ccbeccde3800dd00c0be420488160f000068c6e01504408416b102a500c818cd04806e14c004f00dd000048028f00f`,
        hex`6803bf870424002a0001e080fb880815f000000088888bce16f0018088882ff0021600b8869d062df002b8868818d0160086f768886830c08088b6bbff8bf6866886b6bb0bf7b0b0fb1750d181b8bbffb3b3fb8686b83bfbefbfbbbbff1740d08cbcffbbbbb3bbfbbf683fdfbbfbffbb0b2f50dd6b5c25000100f3f6ff2d000f1750ff10c1b8bbbb6b88b67ffbffffffbbfbbb7560db10bd2f0068682b00fffffbbfff46400cd00cc1ede847104310010068f140ddceccf7ddccfb1820fbbdbdff7d887650ddccccccd19d10fffbbbfbcc1c6fb6fff70bb0fba810dd1dccccb3dcbd71004800dfcc7b00fbcc64003040bbbcbc003100cfc1f5f16310bff010d0eccc006e2e00bfffbe1200cdfd2d20ddb0a940ccbefb7a20ffd1bbccbfd7700010ddc1000b3f88b8bbff1b1c38014e71f71100bb0f1088b616dcd786888869a1b0191080c8afcd6cbb86cab1b03121c1358de2f100bb9f0010010ff2014a000310113ef202832018f00549f002cc1018f01d0061f00818f03590f01d4760`,
        hex`74021f87041f002809c3ea2020084ea152b6bbbb1d031601bfaa33ff10c18db6bb3bbbbb1f0f8088b3bb2f38d4082600aa0110689118bff8376b10008b1988b828e84810b12700521050284e272000d1bd3b40f918bf1410efc0cdc1cc1120bfbbebefcfffff86f300d1eccef3dcdd5e1814001fdbfc86fee901ffd0ddcdccddbcdc3500d818ccfd6b8b00ffd0ffcccdccd0fdfffbfbf6ba18d1ccd018ff00cdccdfccb0bbbfbf1200bffbcb1bdc14000fc8310a00bbebaffbfbffdf281008c718d0fbddbc4c00b68bfbfb1f6fcdfcfbff4a33ddbdd810ff8886fbbfcd6d688bea3831d10c02b3bc0166b6cdfd6c21a20b80b88868dbfdccb798b0bbfb3f888837d8cc8658f400c1881089ac3827001d8ccbb114101014c0a8f7070014f002fbf6026ef70214f02a64f0028cf001b420`,
        hex`68037a701929aaf01280888b66a6d7a02f201500041033c02f03681600b6d36688f18746006b583988b6fd8b4ba0b88866666886c76686b6411812794822f86fd9885829e073cdcc2a09bbfbb96f58394560d08df670093b0bfb6f5809fb2959911247028919529a08bbb6035e60d16d10b82b001858191840580910dc18100400f5183e9f51ddceec10cd48107039936866f14028191da1194019db5f6bb6ffbbb0fb28dd190033ecdd9e001800cfcc4029c020ee3010fbcefb5829ffc1bcd0701918201d030d00bf58391cdcdae919b0c250ecbb5829fbff3fdfdcbfffbf08d118b23395dd16006057051f29138171d02f01b0bb3b29316d99d14700c5bf401968315a19701800d0cc5c51fb005313101c8077f204d118f0050040f91f10f93664f80c18f04890f005f060`,
        hex`c8035f8704300026abd068bef0018c47d0b9f0028088aec73b2099f00088c4ae583b908b4fe0841914e0b888c16829c08cf1023a000300b4a080680d6685d180881320b5a05f000120023c80801450d0c1a0c02700750014b02788888f1630afa06f5a0a50a03e1400ff86b88b8607993109effbb6bb6f2b918088bb053b6209ff6210065514000110161505b07559881400881a013015304f00a851055c1a0120bf1420b61400b1c1bd1510a00a07002b004f20ccdcec26305830008c14101fcc6bdc1430051000008d1300bfced7cdfd6f6250fba92afbbfdf00cd0dbff39e40f000ff10cdfefbbfbf00c1b90d6f0a186bcdbcbf5b00dc791cfa05b455ccddedbf9b0afb1b1c3d81ddccddfb0bef00bbebcd1480cdceccf5bc1d16cde687ddddcc0c5a14000bb998dddc1410bbcda883d0cc140022140cd83b1a14d0b004371a1ef915d014f00128f0023cf02b79f90c`,
        hex`dc031f87043100251cd04bf001e4124043e013f0016de3b100c3c7131066afc002130068f2d05b133cc04d1031d113306014c04d0052003bb0270068b830aaa6272086bb14905442fb14e06887b8fb8f8c80762014e0011086ebfbbf8d70808a3086fbffdc8d709d4068fbff65608088fbf86f130086f6ffff8f3a1460b81400688668f0042860e3886828208e193b70b8bbbf0c353a00658088602a279014209e099c27901420f8bfbf52a514101f71db28004e957d0acfccfd90b5cead0afbc1bc8eb57610dcdcda78a0c0a51adbcc1410fff08c305b560abf1e6e1a01106930d17ffbbbffbf00cdfc1430fe4130d1edffbf0f00c1f0e204a00a2b40de0affbb00d0f90cf55514000cdcddfefbcfbf0bd01c74501400ddce21dc371b8075df05d40abda3004c898e1400ddcc0c1410f59828000c1700b00b14a0d014405ee81214005cc88524cfc83b10e3f80314f016c0f802eaf80100b490`,
        hex`40049f870436002535e04cf000807077f00113f0026df300e1f00188886814d0701310c3c08b0329d0808866491140d3a08103ad193ca0d0d13b106864080014e0283050903cd268828c9072001430a16814f0008d803b001470f0b934883ec53088666688b88509b624a827401900430aff142080121168462500f6bf1300dc34860468b4107166a81907455d20b6fb6fa3198c1340270168687009012016458086d00af8bf1430d99014403c658003b8b8f61913901400b02a1390b609a014403c911230ae5001208c2720bf1ab6a56d12101edbe91a4c0a6b231ee51afbbfcbcc6a2a001b1410ffcdfbfbbfbfbfc10dd21430f0a205bb04bc5c0ab3dcbb1cf0a270ccdded9c0ab0f3db1c9a0a7a50ddcccdfbdf0b00b01ecc9f80cdeeebdcbcd015cd2288ddddccad0cef0300cd2890dc1410fbb700d00c1470d0cc1400b00f0b00d00d01f91570f802e3f8026ef9020082f90351f00214f03e78f002a0f0020b70`,
        hex`9c021f870421002866f012f1f000043118d0577d23132068668b50a913121037b68688a0481000a607fa117fb688b86b88b8f01410e7cdcefb38001912b8fb8bf6c733d0e18f08b8bbb66b4f66b6bbbb52194a00110d0241bb7909890811005208b412fe2504b56620106f05008b6b8913ddbffcbbfbfdfdbf1619bbdffb8f8688864f00cdbcefbffbcddc1420bfff8bdb6666c900d0dc3f091bdcfc3e29c920b6080dd08edc5ffbbbcbcdfd1400869208fe0110ddeeeccefbfbff7fcdfcbbff6f68684c117c14001c09fbbfbfc1bc7700de5f51ddddccbc9500dcdcf41400ff50d00903fbbffb188f1cb0ffbf0d312739550900abddfcc808ff2669f0b912c1b1fc67191460042910fc92090f3c8504ca6200fb10c10425775946fb14bf00140000b52a001d65100085f711f2f70314f03d64f0028cf002a887`,
        hex`f0020787041f70c9080301f00318f01d74014616f0023bfbeef3010a021902fb0bd1ffc08c66bbbb8b8b68f61d08883b388810c1bebbbf8b68b8ebcf8870098bfcc9081750ebbcbb8b8688e7d6cc6c7029695010bdf63dbf4009b8b6ccf115098879fdd140098b6686b6fb1d7dcc70790dd000d1cc4702cd887009db1c70791009dcdd4cde180100cfdc02095889dca7022e4029c1fc668751dd191058491c28293040cddccc660928091820f9d15819e724d0ccccbcbf8c01106400ffdf6100ec19474addb7bdfbfb7009bfff7900bffbfff0185000ddbcbffb9b6bbeff1911fd16197151d07a8f008bc100ffff1cbdc010f4a05920130b6d016b66c8d1638668e4a4cf206701c18648b2148829d4138c60c2bb0ef205ebf70e58f9350060f006e6f7054770`,
        hex`b8041f87043c002800f6113ff502b2f502403df00214f03e8cf00226f606d8f7113bf002dc14f01423c10d14f02863f01577f016cddaf001447a00017025f50139f502a89914c082a26330aea2b0253385bb1430500bbb8f4fb080cf68863bbb8060f73988867188457b8c0313106868b614704cd00351136668fd1a2741fb630a76b40b8666a80aff0ff027213bbbbb580a8b6868be1a3736ff10b1bfbbb86666684388f611103e30601bb014b613203588aa20d114006866e70b1410bf886608000dd0f004fbcc2800883b6f66710b240bdcddd9bbcc3b140086861410ceccc7bc1cfc070b983b57006800ffddddccbccfbdbfbf3c1430672600cddccc6e1b400b8e14300000866a05f114810bbe2c3b102861d0dd1600bf701ba871721420bbad0b1480f0ccfb52110a3ca000303cb03da0c831000c298028cd4c14102960301932f03c416640000b3051212a503d4029103d2c14801510040d7c0850f0ba10c3e791a03358eff7010ffb0fb0ff`,
        hex`68045f87043800281bc0cc37f60123c00cb6f50014f0007602c1c5f50315f0006d1c16f001cccce8f600cccc8cf700dc14f004b8f600c1cc1015e0c10c2d106bc6111014000152c079168013c0520377e02cf7023cf801982616e1003b11d13be0d01dcdb1b13b105bd0c114b0111cb01386d8b045dd0500bd2ea9ba0305006d1b5ad60120c01b05001d14a0f0dead1d2700d16b4292d04e00d0bfdddd8668dc0d14601d7dfc0400dd8d68dbddcd70ffcd0f0010d1bd6666d31cdd44002443fdf2198688e7ebdddd931001201bbc88bf6866668886c1bd15f0ded720f0ccbf66f60968cbb9fce805d33511bcff38146679e82710143010d1b1bb1400af6888c6fc1210bbe315103b11b146046888b612201241cbc1be5a14b60c2b22130110be1400bbfb666666202b6ffedc101111d1dd11fbcfcfccccbcbf2750f60411e1ff1ccddcddddd1fcdcfc63002c3b1ddcd1cbddd1bfddc1bbcbc1fbc94acd2fdcccecff702bcf2700143099d0240bbc10bfbe63103c81bc90450b201b049bcb04bb5d0b009bd15e6724bbff1cbd1783fc21106fb0ffcfdd2970c0e1582197fbffcc2970c070317f00dcfa29701c9921f0ffff1ffea61460e0cd0720e21bb09050f0001f302900c00b1550084015001e0198c261f0ba0015e0910014f000ffffe6f700009917`,
        hex`0806bf870440002c0001f00310150118f0040018f01d1011f00f18a01ef00331110100a2f00576f002101116008ff003b11047f00101f0ff01f04db0ff18f004bbde18f002b00fbbfb18f00233ffbdff2ff003bbbbfb0f17f000806f888888b817f004888814b03bf00f17306bb6069eb02e40978b888819a0fb11000110b8d7888008be82f017408888401600c1021850176077301850b01870001920c1122fb01830c05217806140312098a33018903120108c18e03110d0f9cd17909240d11c01d1bd9e18f001d0cc011d18c04930c1d7cc1c8d18b0f86130ccccf9cdbf908251d0ecccc1bbfdbb18f00010ecccdcbbfbf9bbdb806030d0dcccbcbb11bbdc90183093010b181019701860100100259118501d020b3e91dc7118f00d001940668241f2093160775018f012491014f3021018002ff002181044f303802ff0041800ceb20091703030`,
        hex`c8038787042808f60467f004c91018f00480cc18f00799f00488880a8810f1108888996818f0022f00688618f0059ff105b81011f101cf21a0f401e6213ba0f400be32a0e480914271e4184009e1a7c22fc018d00f2cd7d201303bb018f004f358b417500b308f88f40300997301a95d601840808854e17376403140ace388d4639910b9dc1860307ac11c008864f8cced8588740080231b4960c10d52182068042a910aff094611d90a4017000d10ec0a3300d92a883488010bd0ae2518104c4088041c414400009a18000fd94a10dc0b0bec5bf006f591be0e2f50d1c6680b01f70358640031d018f01d88640160`,
        hex`480d1f87046a003a08f61d24f70d3f603220f00c11a9d57208cccc7e90209001c01e202380e9c51f702230901360a08221a00c1c2072a6618001006e23108436a61f901c20400491419003030c082010e4a03f80c1a5205e1020804170003f004110651020f0023f202600e4d03fa0c71111c120d041403f201c1159c1a31020f0011c1122001144202095d75e409517474120f0001c1e101f30004100e3b161101e80252120c01f10df30000fb261405e101f8041e01fc020d07c900221e0109ba020f0008c2820d0b182ab2853cdbf20f0051f10015202eca1b0c3ccfc5f90013020f004ac2110d14bdbbcabb2bc407c3523b093023441a0716b11d233d0c141b020501ca100ae21b01c0eeda220700940db1cbc20a0bc0078c711c1c7cb1dcd20800b8c0120cb1dd3dbd15f1c2050bfe5c1bd1ce7bbd1dd418039d4d1dbfbf31b114180eae9bbcbbd8bf9d1677122b200dd11b1dc67ddcdd8667120a0d0cd81011fcbdd1dfc1c826044a22601ffd1ddcfdddd1cfd1cfe20f003d01dd1ddc1cfddeffccffc1e20f004cdccec9fbcffdcff1c560da4f203cdffceccdcfbcfcfc1edf9fb6150c4c200d1ddbbfbf31bfd430001f105d0c1ffbb671bc1d1080e41f105f0ccc706a068829bf500331d220020f006ee820910f049016441dcf5008b0910001dcd04ae1320f003bb203088349afb0120100a3434431048f600f005101d8d1e108300a6dbfb051d88cd9520f0081ca8f60410e51120401158fa0167111188c8904f35d38e0aa220301100f1012733880a1025c120f0068c6713411144f708c7250020f0091f2040d220a060f201039180f2024ed50420f005b80101c0f2034743911420f006f3210022005ff2051a27041020f0069a1753f800b39e00b9260835fcf8082020bff003d936dff007ea150020f00a6000a0007ff00879377ef305236120f00b0310115f30bef10920f00c5ff00c4e683ff00d005ff0073f4020f0077cf4063ff01c20a00d800257301cc63ff00b41803ff003001041501f50329ed001314079f50601c032109e6784dde0f3110cbd7735f201da971cf10101002180f7f40276025e7020f004996156f5031753007c0056f50315705efc04507a5aba16f0005dfc05401720331620f00541107b249dfc0601e83800ddfc07195020c0`,
        hex`c8065f87043600391230c0f307e1ccbdf3071d1001301ff00dcccc0c0021f0227e2021f00a209021f00241a021f00220a000c7f00141b042f00020c021e020d062e020d00041f01e20e041d020d041d020e041c061e07041c020f00041c061f02e00bccb3240090c2b40e3d03fe57520f003609a61f0025ec2630080b8b82010fc41f006229903c820f00902242000bc61f0052124024100bc96d6213072444100b180207020db54410020d09d04fa74b6201062c03e2080ffffcbccbc8b8b0120648d1b0120f64b0720f001bcbfbe35ce582ccfcccce76ca75cbbfbaeaf0b8868682010bb62e110e91d050c21006bc007ff6ff84e20c0d0001dd6053c17b62010378f86cb20c0cdcc2f1c01206e20008688c0e3b110ed5e0699ff680c9a1cffff0d0520b0d03fddcdecdcbfbf1d0020102cda1040c0cccde60cfb0100201024262243b2cdb301d910eb5f10b4221663d2ddcde41ceba71d601020e001d02000801d4610f42221d1e010e80140415028e4af0661284140aaf400b3b2215461200a00c020e0f0b920b020f00759002b492110f30f20f001bb134200424061f0000950000ed5f905dc6941f0038a700462f005347af041f00ccd40`,
        hex`68071f87043b0039f1f60981f60f36f60fa241f077d020f00d3d2601f00ad161f00edc6a61f00ddc41f00dc1e3f00d111c41f00ccb10c120f00e1c61f00ec2f00dcc0d1220f00cf184f50165a5bf008a0cf60320f00e30187b64f60441c030e0bb0336ea01a025b331a0b056f6005290f01f0b20d0c024642030098b8d641f60781b0f008022c02070761b010020e0e3403f00ffd7fff0fb20f0006b6e148688b83c30a77ca441b1bbbb9f2566f42010c4f101d1c50b668666684a891c6f24f201dc96054100b8a0077bff8f77d4d0c0cdcdb01ce16b8b0520008a0021b0d0edccc7dcedff280c5a1cb70c688b4ad0b4d0790cdd8c0c2030bf830d3e41b010dccdccbec71c2020f986380c21bc10cdccccfec4c61c7f2068e7001a5d6260cdcc5ffbbfffffeb671d8f40001639e5d1dd3c10fb573d40f000900d10be2d601041208cf802662001201041005586c5f2018fd7008861208fe0ccaa5b38ff77008620306bd8f502fbbf0f808866b8f62110fb0a31f302bbcc0868013216f9022010920674212020f003f02226686b68e00d3cb5f9055b166866b8f39fe221901986cd2e21f0086888800382f003a5462186d7f6052060d1ff0061a08b7ef10181b01a20f00cb87ff00b00001ff00d2070`,
        hex`9c021f87042100261ff0014ef001e712a446f0050140ff77b19121fbdb07b8f9b6547312093bfb6b8866978688681350b10e393e00b6eacf59d0fa01880104ff8fb817fb8b086a391d5d08be08890817bbfb8b663910510214007308b014007a492f292800bc8c1b19bf46c921d1cdfa5841101249dc5010f2de08dc530078200dd0ccddae0c00beffbff2086fa030dddfeebcdbbdbf6529ccfd7b66861430ccccecbeff037f68bbffddecffbf3c20ffddddccbcbfbf88885f68b8fb1b1c2109f08c00ebd0ccc2120bfc0168d6dcdc4229a020ddbd3bd01088e827ccfcffb4045322115b029920cfc1f1bfbf5279083910bd6bffbf6891b0e90410d190f10100e4f602caf802e2f702f6f70351f00314f02978f0153b40`,
        hex`d8001f870434000712303f13040008080304703d006029002d00611004f00600ac1004501440c0100410f71004f00e2800790b3c0004608088b80f0410ef8888bb0f37080b88bbfffb0bb8fbfb0fbbbfffbf0bb01bbb0f00ddffdc0b00dccd0c00c0ffdc0d00c0cc0cc0ccefcc0ed0cc1000cec10cff00cdcd0dc0dddd00`,
        hex`7802bf87041a002b00010020f30008071001e020000002fd8017f000220200008008fe19f00022220002885585fc1e0047c022828252555dfbc2ec19d05225525555efdd62e30631d0555522df555ddd6c6611506088fe18302800e02de2e362fe301005555500688866dc0b107120deb26b2f1050559f55d58688681820010008ef00e6fc6b0d10555555ef658668861850d0ddedffbc6f666606e05d55ef556d86883160d0ddddffeefb866666b6ebeef3ee6601201860febbdedd7fedb63b6666e6dd0110fd0d49302dede6bb3f687f26cdbcdbdddd880110feb350e0edbfeeee2ecdf7ccfb68489000000df07f66cdcccccdbccb4620fbddcd484000e0030060ff680600cde6ee2222f9ee3a000d61ee00d0cd0c3f00d0cc6e66864b1015307fecee00ec00e063d9107fdccd666633666347505fee3e00d00cb3200c0d00f7eeee0e19405ee83edc9ded1000ee3ee305006c712ec7283ede182029500130c0eee73e0ed09c500170e0ee03083c8001a018f005e058b00110`,
        hex`78025a94172a7c20208278f3052044f002f886105da12d508208282855fd5218f00028852855d525fdc29ed58220522255d5dbcd36ced5820020022522cbcd6ec856802b315a0228c03782362e713455019347ed30970cbb639447853c05ce67e0fbd6bf0d205555158866be186008d0ddecfe5a05008fd05515d59d01d8240110ddefd2cdbe3b2700b3eeeef16ee524e6403e07b3bbddddf36cbec907fd94d0d26cbe7ffb6366d2ccbbdc6327fe4074defeebeeced2ccf4fa17010086a950d0056fc65fccccd2dcfe30106c6060ef00003c0e4a15d0ec2e3f22e2eededddd5727d4467f50cc0000cdec66d7107de693563e000e00608610edc5461066668a56ece30ebb00dd0d20cd00307e87e02f25e2e3dd8616ee99168a81f98218509eb1e0e3e300dd70faf1000b0764f70001000c00c018f0030032009a500170`,
        hex`a8025f87041c002a0a2002b0f301d8965717f003c4f705222219f00320226988c791c4675597028d282ff0016e0b02d582ddced520083200b7d52d32fed520006902d5f7cded6edcd700085255d78d32de10375019908268370cbe63c4470500e3041860f3debf0d204113868866865e9c41d0ddcebbf314d0b9227c51053040ddddedfe6b1900cfb3dddd8d15956e07b3bbcfdddd6eb3bf151980d0d2ff6cb6fb2e22d2cc3ef69337dddd1c67fceb2e22af22cdcc6bae2586cb50d07b0defd405ddcdbdce9d35ec6f2701103c00b70000d0eca4b6055e06cef0680407500d00cdb9ecc337c4770e00600d0050f9c5eb08227800ece30e00e1cdc7268a00c71647502ce2e325ddb616eec91672818218509eb1e7e0e3e3421001d0eceec00c94f70001000c0018f004320054570170`,
        hex`dc035f87042300340d508279f30421500b27502401f001c310229ef7015504ee1500085020ecf705028022fb002072f0048002200002fd288ef0052802002528253cecf000c514800080251b12aaf00591224bb2e1441c30288f02e3a0807ce92455212852dd55eed535fa1b408646662852d5dde67d6e473005551560883607641c60e4022d1145280888685107ce4460822282f635ad138186e06305d276d1121d001c308d8666e7e6cce5cab01c20e022889f6686d85d2dd2c68010603fb6632e22c22d44300170fd0d1c008068b6efc5dddfed6666cece88b53066ff666866cceb6e6666b7decdec1cb060bd8808c67fcdccefdddd2c2254b0ffddcdee3b66c2edddf3bc3f63265ba92dddecbb9fe32d580cdd01983850dd8f3dbfdf265104362601b02ddfdd66bbbf5270f205e0c2f7bb5b6d1cf005dd05632edde638f0060300dc34f803c0ee1f0ec00e00ee04d8e4573800f9ed8f78caa0e03ceec3dd38141001306fb082e2c3f800e9e85e4d28e3e300dda6f0053ec1f8010201400eddf802557089580160`,
        hex`30040f87042600d64494f7044c8001f0020a3520283bf007081cf00938f00a1c00cef000b2b077821df0060302222256f00628a72222521625def002227b028244c5f0051c102555f0071c0072b0600355b988381355a08068860930028e1903ddc5ee8a88a2158573ddc3cde346369d1561181c6000d8275252e5df479508887e8839000728628d2b3099481c8044190f308e9600818688d50509a9ad3855c7555d62db95b850100060b3bb632e5806c2ddcd1ca00dbe1c008068b3cfc55f08ed7638c0de304618cceb6e5100d7e6cddd27b1b5dd08d2ccd7ecefd5970822cfa7ddedffec3b66c2cdcdbc6ffce4285490d02dddeebbe31f6d52dccc0e6c06616936596f3dbbdbe6c500cccca9e13f2dcde6bf3f52a75636d8e7c2bf5ec62801f001ddf06e792e55f8000130e50300cc01584ad0c80e8a086e6ada01403eee00f9ede478209900e06eeed0f1dd14100130a7b082eec3cda417f0008d38ee380014f906e04bf306c0010e32f90265f908`,
        hex`a0041f87042a003517f00001f01936f02410904101f006d2211cf0060839f005162055f0090c263154f005808239f005b81181921ca073802277028ef00688822239f0064f00802222f0021df00528d10329822fb0b666882303257290da05beec578828d25dc539806098573642301c003ceefa785d0686ec0e605003cdeeb9555085889cf105248988526e0f302f048578bc781e50f23555551562c74624b7901c1010ea033b0966f3c71c20ff00ddcd8d6666ce5ef4e0585166063d00ffc6ccdde7ddecec97699c376066063ed900fb5c2e222282760140fd0c2b17ceec3b262282f9d234693840d6bb6366ce7fccccfededddd6da8b07e9e1963d6eddcccfb7507fce1001c90ddd2cdbe3bede7e600cd4eeaa629b3bb6ccf0c0050c581171cc0d86cc7befbdb8210d7c50120debcf3ebc5a9f8007f310d3026e24a1cf005006d093d19f003a028e00ec120467938005350a599a929e6a94901200039b0ad091c3090f0005400b1f9021849b5f90600b9f909bdf904`,
        hex`1c05bf870441002700014080d9680a500170603611c0c03ef7006c3312a0ecee00eefb006d28c0ee030e003e7d030d40e0eeeeee0e3b00efceecc36e11203e3333fa13003320102e5e3edfecfe0d00eec3cccce63368fb66082f003ee3fceb0dfe1c00d05d5521888866fb66065000ddedbc6b66fe14005d55556d868888ff686600ecd3ddddeeff63666666b6dbddddfc070001000600d0ddddfcad860a00363f0500cc01100cbf00002dcd36830f10bef232002201109520e28368dc8f2dccccfb62103c205d00fdff6b6886e6d1ecefe2dbeeee3b00ec02140005003f00680600c0cd11100110f81000011014000050ec6e66706d1098101420091055dccd50202455510920503610146020581001c061d0f11014d013f00001f004101114f000b711111528f001150114f00051ee3ef00055511129e0511511cd5d65f0005151b20101905011481500254114f00b5514f0008c105514f000b755555514b015111300552446b11210553dc01100523dd028309214c02514205190502840518080044c1014a00814f00128001340509014f0015f808855558214208814801f2855882822141015701400d78288286900886b710888eb22827d102227700088889c21003e008208805180210088372882881360808829002e2008b9810c000e30802980204057006530001a003d0029206b203d6027601480351000051046403550262027406a102710a40040c6602f104830c470405001a08013f000208a10b5502980ed202be080f41016f000001480`,
        hex`b8045f87043c00281cf51e6d1ce557ec00ed1cf5013c1c55001cf504393e46161c85dc303309251c1555bb1c45c1ba24061c253b1c45296561111c85361c056e1d351c1561fd1c253a0701401c75bcc30637be4e27e0c28368de1c07fbf86a05d8511c156626d1edefff2ceeee222c666686ba1c65001c45dddd2d1ce5eec1ee02271cc582471c7595772062201cf52907f5012c0451c488101115f00014006c66c49b00155114e000151cf5016f5555118114f000128163d2e7155115b7c41c0551d552a6f4e455d28ed0f404d514d050b155950514d0b400c15532b110924305221ce55204253da0f444251c14f001a2a0505585f7143d908b0450443514b0771014a0201410287b10f4db73632088a9a58080822210f50464008d703015252720c027f243e5251400681500a080882250e3608891101a94d80488885008dcb06304db02584ad4ba145ae4bb140029609c34c8045d24a9d42f23f764030004681025b080df54525026100c80076100a5f4022e35fff4030110`,
        hex`08055f87044000281cf51e6d1ce597ec00ed1cf5013c69671cd5eed61c15e03e1126561c65dc00a93073061c35bb1c45012a016655861c353b1c45651c05881c8525361c056e90441c05fd1c253a077c01401c458666ccbcc306372bdddd1c45de1c07fb4e0026007d861c556626d1edef084524da260835cd2e15a700ce5748141000262709851c95fc501c85717858401cf523c007f5012c0414f000900414f00211f2001551d12545f5001cf501cd048144e555155d51e9d5155115e0d450e0f401f510e0041114c0d55155d5e61dd55555950514d01551d29c3f0014a01211513f0029b01508782014c013205214a0e0f4001c65658080e06414803c0a14e03b006a1a14b025fc08451470802828222522ef225222558071802852de2900882625529481d82d3f2222888852520e052c74ad8555145282438500390008a70028255b045884853e05527d8233b480028800582d100658a488003b0031a501004f10649000752a28c0cd24a2006165ce54f50464a0000d204e901890c424ce74abd44a608195000b0075350b950e20447035708da05b3000a755`,
        hex`b8045f87043c00281cf51e6d1ce557ec00ed1cf5013c1c55001cf504393e46161c85dc303309251c1555bb1c45c1ba24061c253b1c45296561111c85361c056e1d351c15d1fd1c253a071c35ed1c75bcc37c1c45a112e0c28368de1c07e3fb861c3516111c156626d1b7edef2c1c25ce821c6500001c6514101cd56e471ca514401c7595778320621cf52907f5012c0451c4881011b015f000140066c49b00155114e000bd151cf5015555118114f00012ce28e0155115b7c41c0551d54d52f4e455d28ed0f404d514d0635055950514d0b400c15532b125104305221ce55204253da0f444392514f001a2a0505585f7143d90a08b04443514b0771014a020141028e87b10db73632088a9a58080829122f50464a03015252720428188e525140068ca101480225060718891101a94d804888850dcb00463040504584ad4ba145ae4bb142960009c34c8045d24a9d45924f764030068100225b080df54525026100c800761a5f402002e35fff4030110`,
        hex`74021f87041f0026844289f31601f015ccaff301d6f30201107ae03a000111443f50a333010f006003152011b7530414400f0010148013202a002e403120000190730014e03f3014d03cf00029306170602a7008b00c905a9014f00d1101c9000414300930011c00e560092006512020001755eb50151006410b00fe601b313150004c75572003d5397003a514f000931127d000cd01b6f50028d0`,
        hex`d0019f870426001658f5070cf0363ee27272001d35303471670055d58e0c605055d5a4650c00187015ed8d0c5026557f0400c000bdb06f0488d2eded18000cfbbb83e404e6dedddd00af00d3bb83b204cea024e3ffbe6366e6e3ee2eccfed8066cbe3bc8eeccecfdebcd05ddcdb3fbde62e7cdecfb24006c07fb8b5e6fcccceb630c10bcbbdb147d3e0d08d00d3fe668b7011be60dc070d30dd8800c9038f1432a0c90e318f005edfd9600`,
        hex`a403bf87042100370001f00b0b9e13f000b0bbce0e07201cf000bb8fbbbbecee1b101cf0001400bb91eb380007001cc0d01b0008100c6c23101cc0e0be1120b0ee1b00ee1cc0e0ebee1110b0bbeec9bf1cd04900ec39000700ebebf9be1cc02c00eeeebb0beccfbbbbceec3a001ca0be2b7fedebedeebbdbbe2200fc390054b0ebbebfecebeedbeb2c5100bbb28cc0bbfbfdee5100eccc2eeeeeeef9ebb3300180d5e2beebeedbceee3900ebb21c408008660830500c2e10c110bbbb3850c7888868c86048a034000800f986746062d1808868808834583047d180540088881d301c8099886f301d0068660c201c40f3f7ffff0f841060888866a838103920a511331a00ff514088ff66f8ff8fb8b3fb0f3f0f00efecff3f17200130776088f82700ff3f222e10710f878064003800ff8f881f10fc1990a54086f8b88b88fbf21c00061ac03a00668888bb9fbb8bf8ff863a411d70082f00886886a61086c42056f000981d2053c017518688fa301ad06820751036f004a0211bf004a6318052f00271710001f005135201c0`,
        hex`88031f870420003668fa1f144ec4f60260144ee0f602144efcf601144ed00e28f90128144e98181cd0b0145ebefd186cd0452c3900bcf0184318a3a0ebf20dddbe2809ebdebe1cd0be2eda142eeb2000fbeb54f000bfe2e01a005100f70d8cd0142eeeec226a5b00ebfce0d51500ee2e9a196c5c1901a0500c2e10bbfb142e042c67ca51b0048826029003f80d1f40181cc02402dc138668e3114cced44220b7341cb0d53218341c6033f92d1b60fbb8ff5b12e0bb3f333f7133ca3d633e3f07b83bb3dd0d87f0cefee37d88022f18010023d9f2fadd1624ff8b3a006fff718f8cc29c025700bb88bb3500785dd3fc108900bb8b888fe7f20200b773fbf202d7433af602163436f000486fe6f30600d114f9fd08b2f6091bf004`,
        hex`08041f870420003c6bfa261b4ecbf60682e506ce0308ebf606234e0bf705274ed0006e2820f001090a323e20f004c00d721c2f0e5e20f003b0bbebed1600b00f09f92b6218c3e7ebeb2eeebbe3b0eda108c91d20f0002ebecb2fbebebbde3b0efb620020f0002feefeefb21d0e224e2980f0027fbfebe2bbebecec650a2c1e0a1ff102c5ee470edebf108f1908e3b54b2e3610ebde102060dc31c155823ff8028084048c14842020f000e13288406c248fde6d3421308c2220f0016041408489222060f081786040ca23e01830f1331baea702b60786bbbbf30e3300cebeff0710dc90b7064c1e1b23320610cbfe42c70710320ea7f8ff3f8a0e6cf600606913f8c7bb88b8181886f7055908bbbb038fff7ff807e0000d0890f6039d31cf350020f0021430204140f002c623d93e13f708db18040ef706f941682df70645f70a`,
        hex`00031f8704260023857483f000aef4050001a0540bcfdab41314d0c80114e0aa13301450009d144028a788069a4c14a000472485798c030f015111602843271410002531627aa5033a1132111470bb31291040517010421209142051301100bb14008ca93e1460bbff3c00802914708bbff88f88e8bbeb147000cb88b81420be6a19145080689e3c0088e8e2eb972af847683ff8ff8286b82d630e1470ff60f836f288f8eefeddfbe679b0bbf6c506ebcef9ecc57ee7008e66ffbfeee7002dee880e4b69be3efff2431bfbbd2914202be2bbed71fba71917009b78bfeceef31ff6d4a8ce2c14e000ddb2bb61fbfff80114f0014f0fcdf800ebec04f9002bb0ebf5f801f085f201f051ee01000014f002fef8025170`,
        hex`14031f87042700260bf300fd8331b0103af2013c8376d214f0000653f400b3f202cae00084fb027a133d6dbf8edaa4684713957c4700ce21d388e271b0bacf317c10a07a14608bb0eb14a08b660040091490fb9f8f8888e0be96298b30803f88b88bff888869091410feb34068bf88f38f88bbf1be7f19f8574f006f8888b87c630e2e788086fb3f8314103e659886ff2f8388fd0e5588ffb068ff3f8f88eb007ce70a748866ff8fbf0e14001c3a60ab006bf88f23007c8ed50a78fd0ef41f4691fbefe2ee14b0bfb0b0bfcce2cebad1c007ddbebbeced5f0085f801680ae2e88bb0cb14f000006d2a01d0d6f802f000fcf2028ef00014f0043d60`,
        hex`14031f8704270023ee727dd3dcfa034014f001cefa0227f004eb30044e2720066540005b87d100cb30246e98146440496a7a13003c4d3a6a0b24294014203e2010162980001410a503316114b08e2028604f35134d48145009322900b214703713bb67108deb28a0b8ff2800c72828708b3ff8838808bbfb2920f330ff88b88bf88f88efbe76881ebb0b14308088bb3c00f1b81100d2092e61f8ff8388f9f81100788e80f836b288adf83a00ebe26a616bae0d88f1ebda0e8419fa5086ffffb8dc10605f496b68ff8ab8b02bcfe2bbeefb27a03c10bfecb9eecf0f06bfce2cce14c0001f00dcb2bbfb13f90114f001630fb6e1f800ebec18f900b0eb09f901f00299f201f065ee010014f00212f9025170`,
        hex`ec021f870425002642d42bc5d6fa1002cdfa006014f0015c14ec5c9f8ab7002c700018573c0468502c67c71229405069a5120054308879a7111420506a9203f822275020141001057d4227306d176014303d0051eec01d4f2013208b5a02b0d108c49f6010078f3d00c70d3a6e8088ffb88bff8888e3bb2bf465091440603c06f88f882bdc021a746986883b2800e82cf63c0eeebfee723f8388f827ceecbe3c0014702f1400650aebbbe21450b0140d8f88e8fae519e24f40b0bbeb88f6af8f880bb0b200b24751eb8fbbeb6b6f3500cd3914302e0fbcebb2bf940f3100d21f0e31cffbebe2ee0e10cb89b0bbf7cce2cebdd1c0ddbebb60c4ed2b005df8017300bae8b0cb14f0001100452a01d0aef802f0d4f2028ef00014f004003d60`,
        hex`c8039f870428002f44f40001a06610acfa046c012ff00385306082f405ed5ce8c0a0e2f3006d11c7052df00311f401600022680d6819a0b00b0c5618a35a17801188a40160a0b807f0100671113c3dce92d067b0ff061850b0da2e07290b8f806bf8ffbf50b137d7280b83868b38061810b701eb37952a0bc388bb111dc1302f301c3a68b80fbbffbf8ba8301810e80e18207f8088bbff33fb66da01e9d0ce0b1310eb184088ff3f95fecd2ced4e2eebd12a1810f833fff28f209c0aeeceeb196c28df8688f6ffff4412bbeb032dbea10e6020811008119d0d5a10cfbcbbebec602079288688fb06f08810bebbecbbe0fc188001100f00eb22febb5fee0e50eebe18a0f05f007ffbe0ce0b00bbfe87ba3f0f000b0b50ec67000bcb01f0971a10005fb03120f02b1820a4913462001110b0e9df00cec23f7f010219b2e0ac1101f00292ee938031f09f`,
        hex`b0021f8704220022bea1dbf5022ef100e9f8a2e52700f3a4c08886b82788f86f1da2ae008b130c14808e790b68b88f5d0c1480c6016829b8bfd5fd04b82e0c8b8e607a13cea015ff33bba2908011fffff322fba081fa2bffff23ff08a160471c0036ff2770fd1401001500e449719b0160ab1146a7060008ce8f12b8ebfb16b1e512ccfeb90f6d985e203fff0bf2c7c0efbbfbbfeb16cad0ee3efbefebbeb9b000cd32eff3ec2d05193b78ebeb32ffe7deeeed1480421ab2ffebfbbe2e14902ebecebefbefefe22bbe1480eefe2ecfee3ec32ee5095070fbff7feeee3be3eeebb28c9066d70e30bf43001490e0bb7e0f0122390b14a0612fceb88f10f2da0f00993b4adcad0b300f190172d20f000bdff27c`,
        hex`98061f870446002e64fa1fbcf605d4f60520ecf600792304f702c10028fa03801cfa02ec099330e810fa01041ae804fa01d918b8ccf8f901ce18fe2e18e0bc29fee33218f0043e4930c8e9f2b8411918a066bc2932b898c9b0498ee8d12e3ea4d9ee83b6bbeb30a09849cf883feece13198cc98088f3e8be221080c9808068efcfbebb0eb049687449688004bdc268393e260320c2cc18a4155be29018002e00c6ec61008b1c0318f002884f06860880ead22f1068290660dec22f10e11df9561860fb8b5c13c3806898c44e13281347b0886803f6ff2a2e2fb00d03f6072f0042ce40e428c9281ac56d28a7109ec338cc08009e230ac9c01830d02f0047306076185004a828c0d6809c38d5e317059018f44302ea7680840834010221dfa5cf44a71621684e2727988c204204801a04e5a420551038012b019760ba5080b6045b014044857030e526cd149cc19625007f058092d4e221f7e05121e50fe6d40220060030d0fa35d50f67b5a410ec1f87d274201060201aa0af150e318042828c40490000400790702121140037016e061fa18436881a1072724620ff77301506b5a23f6322834a16fdb10f1022329110cc1b16bcb02f22492031d1868801325e005f03c889c8564900ed807101ce1233866668f6012cdcf833816f04c4f126ea02a800726227722f393245d360206823828ae8ce16e73f328345a0095188880f0014c0`,
        hex`700abf87044a00460001f012b05224f011bb23f01124f010bb24f010b024f01050231024f00d232024f008b01b00e02320ee24f00bb02ebe24f00cbbbbebf7bedee224f00ebbeeeeee2c24f00bae102ebe24f011ee253024f00a71ebb400b6108ff009bbbfe224f00a7bd0bf2410eee2eebb6d107c24f0053f00fbee2ee0edda00f50b6af005eb2400ebbe0000a7eebedb8ef006f220ee41002e5bbbebcaf10a2eee0a00204c006624f009de2d12f20d8f00000ca0f20f80cef006259024f00f910024f03390f01130f30f86f988240046f00a8800886888b78868ff23f0098088010068db66f624f00a8886241088ffb96f8cf00b0110fbff8f48f00a88d64a00b83b24f00a6047203b32f7ff8808b3f00c883b63ff21888ef0088f006b3024f0078021001d0153ffff24f0058010804720f82310f28ff0028024208e20ff88b888e647f00206601610d6006888f8178fb88b23f00280af0049102410a80110f9f00619106824200823f0030805065040688c1146f0046c008b6124f007141750fe008024f00308f50066a27bf20318b110c5f10839508808c6f1082450630100dc40cbf10524306df00bd62024d056c0d62004490034a06024f0013f11496133912440d8495025306a31800826a08008688c20f032010066b501688810000b06809670084900260080231f00a44b201e00605891e413386e1066a401005320662300dab0884900f6f183dc40e180b5a0680080f8c122410093406430dab03b10882fe382662530fe32fee08886038f008f22f3654029001f2086fe0ca288688368f828f3e0ce104033b03059006d902ff88ff33f62174301f2048088ff3267f33f3359141e010060e8009c7b2177c423222224104a0068704023b60023b02500ff23324610f28f4168701051d280883fff806701b3513815e2f200d0308c016e00867188da2301f0016840668606b8109900f4814a8086686c00b42086e02000b2d06f606c102621686086209ef50969204af1070222b431604ad3`,
        hex`c8059f87042e0039adf60dcdf60db00020f00cc7f60c51f70f4df70d29fe00abf80020f0041710c4293a20f007eb253a20f003b800eeeb192d412020f006ebee051e20f005f519c1e26d1920f00a5e0e20f009ee09bbeb4c20f0056118fb2bd80e20f004bd3f10d1eb9a0a31ef0130ed1f00efeec302dec2105ef002641a020ae0eee3bbbdd9ed7641451a00b2bbad0ebcf005ebe21a10e0dcf007eb03dd02d6f108d60015f20a5ef90f2100f2fc2b1e20f0098066860880f00aae13b4f2093810263ef0060b348888f674f101302402bf3f886dff009a451f30560f5ff0066010ebb8ffa2f90586783f3bf38f716820f0013c001f20b823f353f9021ccd146020b833f620f0015b157c000e4200bbf3fff0f7014c67b2092000c0e9e41c107f201f2040f0042010f88fe3b68b20f00280102010ff86bb0022277cf1074726bafa059d3984f7044140c6f50600a340e7f80cc80701f006`,
        hex`28059f870429003f26fa10d0f60db00020f00c10f70d54f70d0cfe008ef80020f008303a20f00689e0bf3920f006eee10920f008e218ee48483a20f002d719e23c0e20f003d54649c0654a20e0e83aad09cf2920e0b02b1e98302eeebbef0a1020c0493b21bb872e20f0021f508100bef11920c06a3f00fb1b10fb2111eeedabe8e7b0bbeb20101710e0edbb50e6198022a4346020fe63002bfa2901e23d503d23839040203b7291172070e08300d7be7c33216020e086f6ff782b148240d320bb0e00f0fc58e6a52e8bbb1038933133e3fe7c967e5f00f8ffbf23b308097dce7221fbfff3eb0e66930db8210023325408312113d120009a33006fea1ece0e91ef9537bb021e10f688f9060936eaf6060b0420f00b1f414000f60420f014812069f707c24885f70868a21000ccf709ec140ff80ce6f70ca30067b70af50020f00d00ce0629256ef80c01f004`,
        hex`38061f87042c00478df40001f00cff620024f03118a245f4021f4320f4092420c7f5044770e29611ffb4f107e812de31fbff86c43df509db318b35f6056c20d52086b8078bf88f01f103eb31d421243049f0018c38208f3088bb24f00447302440b8e1fb240024f1007f30244088ffbf798b24f00148a088ff2f836cf107e6246026b224f00b6911f83fb362b4e0b0ce18a4341325f86fd8e000f238f65136256bd080493a10ca3e051091b85dae5c192410600e13b430060766b8fb70997b2a5e692f1fdcf90080e62a3d8f5d43670b1560443ca6f900f0c08c1b4640203ccaf90124101720bebbb5eb24f006f0384cebe224f008307b00e0f03c2ebeebfe24f00639bf42000110cbb2eb912024f0013afe002e5d3decebdd521024f0027bfbbe5d3dfbceeeeb8f0cee24f0033beeef2440bebb2eedb26cf005ffef5f2dbfcee2f7ebeeec30fb05ff0fecbeffcee2eedec2ee2efedc9b0024f003eeefed2111502c6722bebb770096f203ccfead1c742d109800b2baf204c0bebf668e1a01f005fb67fc1000f08ca201f00592fb0a04496024f0350091f0126df01f`,
        hex`d00e1f8704560051b4fa1658d1b95c002cf01227f0149213ae0253f0171af40d58a02cf016084c312cf01a07f1186857f0120e22df0d51f01200f221b374daf03d74f206015077f91015792c5020ecf204abf91dfbf91bb67a2cf014e04b2b2cf01399f06c3c2cf013beeb742c2cf012b091ee5a0c2cf015ae0bcef31b2cf011b00fbbebe2be59102cf011013db2001c2cf010cd0afb2e2e591087fb12581059be660c6bfb12bbebb100fbadfc08fe2ca0ee0bcee2ebcebefe9ffb12bbbe00c0eceeeb042cf00f915eec32002cb045e32b302d008120b21cfcf40c2c0037421ded1e93061ed915b0bbeeff3bff0f21162d10c3bbfbdf3085fb0b440a0c17bb0fdc891065fc0a8888f61e0bff6fd033342a0059f0017256b86d0bffbff733fb8f8b24b0ebcbbefa2cf00060353160f8bf6f88efff3f22f332003fffff1fefeebeecfe0b008f00aaeaf60107b88f7a0c6ffff68fed882110cc0e49fa098886bbd3bb8bd11bb130c0adfc0a888802b20bf82b1010f50d5c38016088fa0c850000d0392cf00ffb1929582cf00ef54c2c50c0f50e0081702cf010ae8058f01bb0f00d5d1d59f016276b002cf011813984a0afac2cf00757305ff00784902023303e1044fd0556f00011f107600f72733b00e5f00ac02ad990213269f20358706830282a4635ff0380684a0876a0fe1338340b4286f00086030c7a201b60841028f10bf82ce0320163fa0086682822f2cc19e0a65080865a6093202622c0960b5df1010a01cd0003008370883f002c10b4eb220926118f0b5740971b2c00c08400b8cc27598c1db33442313f2261832ce0048cda604211383233006010dd1e64c64f120010102863bae104342c5a3c66d22ecd1f2c10db0434f1002041c36540062007f1001d546620007412006a201520b8e12f213b620500fb12c260248ef100ad00665000b32106dd40c1f206005630f72d34512cf000861e2d40890d432e08223fecf205b24c6023105b00be6083f003003f120e2111028200adf408b83e3b5d83350057f00604af228e83f003150017502bf00ebc3f0003f500effc073e0301b52ef50757102ab0b2f5098c57f00082f5128060e0204dfc0f4d106000df2124fb123441c8fc1329f003`,
        hex`30041f870426003211fe1ce7661cf0086001f7091df709f5fd00187e1cf007b0ebca29801cf0030c0939101cf002e00d39201cf002bbe7bbe2ee39100dff03bb2ee29839101cf001c719e2eec9091cf005ee73e2eb49de0b58eeeee2b709701c605903ee311b00efbe229e1e301c302d02c133364a0be0a40e653e78f2261c405f2e00002cee654e0ad46268634bbb0b2a1ca05b001b30221700ee9c38ef323920b65100612a7300e00b930130bbeb6bbca10e1c90b8fb0f74201c908953844e6a0a69601900869107bbbb845ec30bbe1c50b1065f1eca03fff87e1c10f0eebeecbe3f9f3e9aeb178bcb07333322100100ece7becffe704e842088bbff6f66f66f86b123c00eb4984b88b8651e8f4cfe00c480682cf40000017004e41cf014cdf3000836176171f003e900007af903522061a539a01e241df00435f0028b31004bf405`,
        hex`1c025f870413003111fe180dc396041c3030630dc06c25678964941813300009504c11f93c72181420115ebf153a2007b0bbebd0082d2d115ede015e313aa608ee641dbbbb2240501a0c7e0130b82ebecebeeb860d63ee2ce7197060362ceefe710086a00debbb3f101c20a0134721ff97ffceb25800ec19001c80ff3dff8f20cb2dbe0b860e01101254508663261c00d04c2dca29494e0cbf025e06bfb31e111230351905411b68bf561023fb160de5571c609d86f90cfbff367a1d01e8801388b81c000120ee53dd1c06d01662c927308b1dbb3d883106609612001f7221200d67142401b05c10`,
        hex`fc000787043de850511a9506991604f013fed9072ee200e0e2ee00dfddeeee00d00400e02c7bee00370900bbebfb04700fbbfb00be04400c00f9060420fde50400e0eebeffb0eeab22f3620eeb1400ef200036aaf606ff0400e66000ef9300bf8894003a1c04f001f0d7069e1c0440b0a004004c0c0460ba1c0430bf0400bbc604300fb03700bc00140000b0010f`,
        hex`a003bf87042e00260001b080fb881812c0000088dd88de13d080d81d8127f000110d9627e08d1d27f000d84ef00027f002886d014ef02400dd27f00000d14ee07b008827f000f0bbdb110b40db8f687650fbc8d7408088d6085180f80a708f4f508806b8454012503170f0ffff766008560950f80f0a40603a608b6961b64e60ff8f27500088933088d7f8ffff1460861420808877ff8ff876c080f8ffb060dc14002820f0f68f14d088fff368866c503c200880ff88f36f884e60143088b6886ff9f6c46014208888f8886f3cd8701440888ff88f2e82283073bff8b17014206888ffc6009e14d00f80ff861e51a030f887ff0800b30011406c103700f62f0f00606814506f31008600d3866f2f005151601d00ffffce3800066066a150611068f8f16f79008c011550868868f61f8fff86f8ff2f10160040107f6000f888f8f86023007a2920f05430b888b8082500cf0f00ff6605001400ff0f52db100825001400885030804400043911141060e8512510bc1029818d0000d0300181e4610c80`,
        hex`a0037648f90281d870e8801ddd7ae067881dd15bf90147d90088f4f500ef8018880163d0d8cdd8d900c05875608d0d14d0d11dcf110001103da0bc091111c90128b0b0001129003cb01188de4dc010018011c4d01110dbfc1b48e9c0fe48f900f0ff04d00348a91048f9162a684879444548f9ff1a48f92f0048e988f61f3948a90e000248c9080c1048d9c52148d9142048c903fff68410f1a65b1948d95ba966db000110`,
        hex`a0036a48192438d08884f80088dd0ef2009ddd63f10088ddd1fdf000bff801812648f900dd8882d96ff9031827f00156f600b64ef00210d16ff900d88d9ce060bbbbde1420d101ffd278ffdddb4f201d118c0c57806879ffd00356008ddc8cb839615e0a35808dff8f2f41802614043237466780487941614879147048699c3268486980008f9577483900d3c88deb0348b9b04d040f801851403208f649b86fac571305e925aecd00fb00180c31866f00887dbf5905ffbb88dd1d1430fa86060812008ffffff8d8c1dc674a9a16280048a91420688bc80a064f9248198f34a91420fff8f3ff8f4282b5250f888bdbf9dd14702605f66f08808d69d8755448396fa514bbcb1440764849680f0505bf0d001620329035ff3406920508d0142048397fff8686f86fff6f95064062604809b5054310ec1548298b6c056084157019e0406825cd058ff87e0038cc10485929008ffb6878304819398b60157b008f88d83e317143e25c09c10b0748a9b705dd0dd004acb2b10110e05b`,
        hex`f8029f87042f002037c06fb8803bd8dd75a0881dd14ec92fa03b88dde3a580188c59a9f43861f017c962661f40fa66d88d3e10321f60d032397d66108d6d201f506780d8d88c201050bfbb9c20063f60b88f3f306e60e0b669581050601f6023472e45b2071f90f0ffe54784cf381f008f182016454e0010a08847f6ff6f4f40ef334c58f01020318b3f2460307814f8860e057f50776ff88fbd030f0080331092fe24b83f007300f62655c4070f1873006a100e008668ec23c0302c152168e427713010005010f63a146655268a09f80f10607108088a09ff404e1f10680ff010609000ff9c003c924804006ff8ff6f8e18ef209c280519008f88081e41200568e6620886f6e7308d2586f88fd9680c31d0486f0f1e7a60f6fa6000082e8a00b88bb808e09f185049c4280a212f2066fff8338bfbcc50010066f68910bb7800b838fa62`,
        hex`b4039f87042f002302e570e80821d0d553a6a05be047f90188f4f500f908b662e0d88d5bf900dd884ed000b24ef0021d20f9004ef00100114ef00080cdcd90f600b8c847590170f8ef223bf000882b697eb501b060b47827f00a005404c86850f703b1b514f00f9c140160a259061480f08f5c559d5806007805da30cf0880f88b5908fc8988861f8886f888fb470982687f158768f88fd1191460ee000100bf4188111028a01400ea0814a088d105078fffff2f057750972914408379c5681f0a6814005281490908867908979813006ff60f8058713e1c008088f6ff68a798bc1581f65c19a0a1de019f05fc40297666385c093d90b005f68ff6260904921ff68888fb885c2941927019c848198c707039601480de0968881dfb5cc966f6ff98114fa0704900b490`,
        hex`c8035f870430002447f9128c47f914891d47f91520f9128047f9039de04ef00100551847f9011147f900804ef00000b7050614e0f88fd750f766a8041e607ea574fb44344760b478f00ff027d00047772780147027708257279014f00ac87800316889052770c925b487a4141f508f04141360ca5588ed140068180c684732518013101460ee0088600af8d6088e298188f88f1b067099bb156f87f8bf8827806f49900897c9f8a7f88fb81490640068690588ca82a88674108b4d05dd9168ffe786f60f63201770f8fff8a3680f28215330d015f67009083814104041cc356f6868da101600223d566f961af090c4156f9539146035809b008f7009f6ffeb0a7760e884295d0bb660ffdc20080060396f4d7bf209f888fb7c10c7800766f6ff4f00858b84698a490130`,
        hex`a0030248f952d19858278062e021090ee948f93d051148f928ff48f902d00348f91258504889001450eb1448e9bf6848f9ff48f9092d0948f92400150048d96c3548b9682548c95e2148c900605548a9bc504899145048f90d`,
        hex`48041f870422003cf62443f003358064f7f1020170d06df00540608dd8cbf503e6e4788d18e6e801801081d87188df5801d0ef2811888c41a0b9f0159541108dd8d84190ffa30b000f400749170ad13f80f8eb1c112130f0c548108d817ddd0361ffffcfd10b1fc9f7d1cd884265ffff10b176183088b82a5710d88c1a5555f0b707fe8603dd1e05b84830782000100a41108808f88f2000db800f9a001b8bcd98d81dbb11016a14f88fff34080ffa8904bf9c97108d11ccfc7f0d800860f8ffbcd320f86d09a9692010d111fb880cf5805e19bd372068ffb8681ec8971188ebb8c60711012f1852290a888b0553b28b410888b308638866b6092000e8e1cffd4908f86a1567041ff0000080c6cdfff16f4439020053f20060fb1bfccef316ff88b82205d5f202bfc1e81900200003006f20f001b086c1b0a429d018b8982e72c18f2006f0e69d0ab8ccf4dba220dd8bbbee992080bf1172f2031001c1045e018911f6acfb00212005108c0296490420f0030410f0a400f0f2067a20a3aa43b0009b32410062f0032040462623f0064d21271164274ab6f303fb3e10c5f0040110e30003f86f1d40`,
        hex`6804df870423003c080011110064e801a0090120f00e41f00b501220f00e41f00a14412420f0091041f0098041f00da52741d0085888273941a0f0385749238270145000bf1317303f79619020107947c207c380be5f40f8fff08ff68830b8ed0b24c186080b05ff0068f0a9173b8941508a04f88fff663700600f7509ffff20804100bfcdcc0080080085098f9d001e0888ff6f7e604130fec1f82e0193009d308619e8a711fc2188e6071101de10490a8806714130be20000fff68ff86df108ffc20106bc10e8bf80fff6f00e3041e1020009df2011b0064390200eef20011603c001317200086c96af5a2013010ba00d205fef204c42968f21536f303403001f6a2103ff305c14620f004f9260630e0f001020190ff47aa01f000391641f00b870120f00b21f0d50962f00b872223f00988478ae9f00333fb6f533a01f006f86f1d40`,
        hex`a805bf87043c002b0001e081b91814f000010018d18817f0028047111d8d2ff00430f0032f008118f002bf1881d8c8d1082ff00188f71d1c1161e080d8d1d87711111131e01881181700bd1131d0dd1d888d18f00180af118188c81820c149a080af1c81cd1c18201118a0b0f3cf112f3018c0688f8888f588183081479088bb00005988a81018b088883e008018308e798080886807101830aa8088962f31801d18a0f046201e008f1c7a301850808886073018406c51578088062f20f8aa408d7940fb80680910f088ff0880f8182053515f30888b880b00bc532118706880868018000f38aa30187001008ff88f700018902d801830888b0f0088541118601d6818006888bb0b1118a015008f8fff8ffb1810f2101870f89f886fff886fc60018b068a7f6ff08820118906f6d10f83f6ff86f00688690001860fd600d00fffff6888ff6c78f88ff2300d91018108088ff00f0ffffff6f68ffa70ff68b18006060867600683f8ffff6ff0fffae000871668e1086f64c003500668ff020dc80115400f888f82100ffffef60ffbcff18700f00b8beea20f0ff0088c1307000eff8f688b86821ff0f80abbd6f187080ed00f809108fa70f80ff18800160f652000f0018f0013c1080214bf3011820889218f0420bf4020018108ff00118f006af1147f002a01218f0066af40488a6f003cf122ff003182ff0048f00f8f403d8031181d5f0021800993347e05ef0036d020056f504df430120`,
        hex`680347870424a8f502e86517f000188de84e0110118d1d41d9b220dd2ff202ef80d881886ff10180188dfbd8d117f000d0d188dcdda8d020eb675c30d18c308015b180b7ef881da3208ff618a0884dcf5c20f0ff1f880e298bb9103408571a75880b19f08bea68a46450ff26a40418c002258f2fb0601720e27303bf75a05e105d10f8ffb88c66a1973700f0f505c2590165f80a8f158877b0888b08160018896828e01800401900446c781800f6ff86c7888fb88904a270a71988ff3ff686688ff80bd5b874088bf86f9e09687891b8047808f64f6ff60f88f1987c488f350181b07f6a0130800818017f103180ff090f1c01c000f63100020a78708848b062192001ef70554af0ff51156680d079a8421400bd0a5e0a3ed212108f18f800b1d82a208068800933b0ae05422a40f031d0f3f801312018f0048018a0`,
        hex`18001f87040400045b10cd122f100e0410800000`,
        hex`e801bf870414002a00017066ed660a60008617906666062e093088e68817606b18101910df66888868eb3b40dd00c78c68ff19202d000100e6ecfe1610bbdc0cf0ceccccf416601800cc1700b0bbedceffb86ec6cc66b66b66dd8616108beb6e2f20bb1d77d16ece6000e6cb6c1600efb8eeee6e8020bbbbc1ff1dedbebcb868dcceee1800ebeebb9840bebbc1ffded1ecc88b88becfef6cb8ee6eb060bebb11ff11d1ed8e8e6666d6dfbdee6666b61850ebebffd111d1ee88bbbc86ebd6bdab40e61810e0eec1ffdcbdb6eceebe88d6f96dc440f030ebd1dd00cccd68a300d66dec001810e8687e0751c0cdbb8888db1800f21a20cbc1201930ed8688c6b7bcee8e1a20068c5071bff76666f86d10eeee8e8b0b06e08091c83b501e1118800ea0001770cd2018f00111d0`,
        hex`d0011f87041300292f85af4601c07817000100ebc5dd0d80bb0f07f43230d006869833decc0ccb73dc8eaa2737008888861820ffb0bbdedc8c8888ccc1bc1810de031a0038205814edcb478e666e90071800f813863015fe6007dcd1eebc8866c6ebbeccc047881830d1ddd17feec88b68dc6ecce83473bbbe40347827bc88bee804a6d024eeb8602748208e7000683fc18688b8ebee9a07b833ffc1de8db6cceeec86f018001707a917ee60cc68888b3f88c6e1ee68b6e0205f770dcd5900c661d627c00028741900c7b8c681a847083101306f66f030008f1021682256e6cbe1bedad735e6308060664506e0eef61920860e78e7ccccccec03ee06c1252f40aad1`,
        hex`00026787041590c72e53660618a504a9376713861870a1048f57300505666c17207967b8ce15200dd01504e83f0716107224681830dd0dc0d7ccdd8c17006bce24b8ebfdeea12400cc0c6088881fce6b8ffece88246407a034efecece8bbf003dcfeccf1862c00fa137034dcd18ceb7f8e888bed66dcb690377e1840d111c1eeee885e00e31dee8e171860c007ee8e86dfbe8668dd6b57288886def813bbbb11ddc007eebe876868ddb5040110f020180011c7c18eeeb7101815170068e6da7915e00005fdc63318681deed63066e66ca810bed1de3700c0dc8a0768cc36100100f5662874e057100f00ccecbfeeee8b8808b0b09666ddee0930eeee0ec8a6e60d02d3f1036091f706a9f715`,
        hex`90022787041ba8f502fff50560fff5162ff00c7447f01e18900d47c0606880b023080e043a680810861e050a244a55181016f317688e2924d0491072472118276868ee61351800b016304835fb6806f823bbed0f00cc35f681288651288606e01350081fbbebd88c8e19103010e854ffbbbbedeb8e8cceeccf66b6b66b48303055cddd3fede86e8688e6a5270110fccf344805ddeece8eb8d8fc68181870bebbd11dd1ee9fee8c6666dff0271850ebffbbc1dcd1b06e8beef98c20181870b0ee111d0de69504ecbb18606da18688dbf3bdbe18f0014d11c0cceceec8f816acf1025408e872a75957c0ec00f886188052e80170106718f001`,
        hex`78025f87041a002b17f00060e8f516102ff00d47f01d5ff01e0ea00d2ff00518608eb009d018702fa0d08ea0bf4718101910722108001908531868068e1b103fb0cd0e00c6ecb7172206b8683859146808bfe0cc770766bbb68b87348886cc0906bbee1800becc6f978888e8ec1e1830ceecbebe1820c035f0053c180068081dcdbeecf93818509e60351cdd8ebcf6781840ebae4815eec8884870bb2026e0bfbbc1dcd100e629156b721500eb0a082036eb11dd09111a2f00ec1400bbbb17090085001101807e287915aad1162070a77b416115006da1c2e1`,
        hex`f0022787041fa8f502fff50560fff51647f024505ff00777f00be35547d088c8230d2fc0cb86863a36d04e85e113866661ee183057044770570468cee0230dd049606b067f18a00472056140a6af14c6be69483f34b01800e6c60616c66cbf3518308008bbb0cbce8c6908eb68181860bbbb5fedbf8ecc6f7000b6af480e1860ce3cccf838d83518308008b71dcdee1890eb0e78451cb7ddcefc0e79ee8e6055ddf7d100ec31206bbbbbee73ee8b55318018d100e06128ebe6eeb208669846eb11ddc2c200809120013085a19b06866e024e208678953631fe0894004097954131eca825baa7ad31e0bec30530b0a60840ccec61b0ee718002f804000186c0851ba80510`,
        hex`78025f87041a002b17f00060e8f516102ff00d47f01d76f62ebdf0230032b647d03690f18080589a05c045b0dcddd1e1c8a0276b683a186005ebccccd16f1420cd140500867114bbbb4fedbfb3cc17180100689a383d6e1830ceeccb8de138b8349ca12468081dcdbe4a081880803e3020d11cdd6ebe7920f035f420067800eb4815eee68e68e366b6181509386818bbc1dc7fd100666868ee8b1e28ba93108e682811dd0ded10eee7c6e18b485005b18dceeef81a20178516318088ecb8bb0bebee64f1018b3f5971775dc1`,
        hex`10021f87041a00282ef004ef52c2461014909904f2351c00801440a3161b10a26604865b4327103d1086a0036859ce2770290066887f07688b248a1420e6480588a1246d303b10eeb36b6b101514a06666dd2688b3eb6e3c30dd27e68db3278efc0a4506388d88e8eeee88fcbc40cc2466c681b6be8bfe9257d0dc8cb86e8886e7c6e1ee3d145d25b0ccce7feeee68bc88c6c11300fc6b0410251cd18ee8ee6ee257076bc5043b201418ddecce23888815163b401400def8077800536e86ee140c68bc1400c8d004382800291118051dd18e49009b00da6400881410e0be3c00f06647b6c68c2801e95500080df2004d86ef20b888947483008c14102bc88014800014300e2db714103de8d6c1e08e88e89166156003eb0e0a40`,
        hex`4c021f87041d002813b0335514f0221437f60234f6016014f0146014f00465b087000c130014b006064a27923087435e471766b6065368b0365876154f28cfdd00ec6f14305b25e8ee7f00b0de0d80c88d79381c47483c05ceec682d18750413107e4308bbbbdcddee8ca9379f8b8bb8bbee5e0404051d2bedce1430eb7b0788ce003828bbeeee14208e86881f28bb3fbb111dd1ed66513054103a2b05ee48188e86be29206720ff0600e0bec1dce166e26315bb39002345680500dcec8f8e6bb6c8180087681b15eea7cdbecc7d100400e81c45f0efefcd8b00a6208668e8becf54e08c0c00c04435cef64b58660fdb148e888b686b66084748606341ccecf304024348609fa1`,
        hex`a80580a8f52052557ae5d7f50518a03d406203880caf9318708668c0a51840ff344a6051061840c83320780688468046152368eb626018000414085e15d805121837d0b6161800088e351800a83552181060182048358848350b1840c98030602734bb36009e1786dedc1740b844cbcd0ebf0566666b68dc15208c0848b0eb18506c304038688dcefe27681c74209e3858bbbbcdde5e281810bb358ee804681840111d49281800ad8e450066888078e12719682b1c8b8508681b0080a910c818c5c13f291c170081386728bbe15bdcdd0e10b81c1630b618309fe0ebc1deed6040072066d81745981829201c8b751568b65deeb6b966deecaf38eb18b04fbb0600bef7c61820ce08002cb02815aa6666a616cc655118c083000e7ec82e5196d8770094f2026b9366b694670190ee58003cf302cdb90e3bf302180000010119f002cd06e1f3050110d90598f30318f00531000ef4030b01011df603111a006ff4045ff0032e000218f004115ff0032df5077800e7f41c2ef505180000fef40518f00547f00418f0395ff505a6f51d18f0074af5050018f002`,
        hex`a805bf87043c002a0001f002806c16f00318f006060830f005688817f0031788866810a060185030004a80bb068618508868004a8066af666b66068c00880100e63e4a8066866e66662e103000bdce30706666cb6d181068b5861810cc1880ce6c180080dd68170088ce0c8d6066665f1eb86606805f208868007e18806d660060888602001c91001880166166bc1079201880bff6168186606819306bfe1530c00000f6bbc6cb67d166ec44000100e86e1720ffb0cc0ee0cddedd18efd166cd861910b68e0bfe1720bbcd0eb0de8c68ef1b116ecd3020ee6608fe1830cccc60be86881b7711fcdd1810ee6886a8207fbbbbdd11ecc6be1800e36cd118001700c030bbbbc1ff1ccd6ece6e1e11e197dd86b817006840111810d1ffdcd1eceefe1d1161cfddebbe6617004830bebbbf111111edbee6181086f96618004840eebbc11dd12fbee6cc1148006f161020417fb0eec1de0db61c1800d3c1dc3010030006a920bbd17ddd6801dc1111d16f1c11a9661900f781d018000baf2188fb88b86971001001111166df41688e4820013011001810d6e12168ee1890101830b0eea78868cc28821810010a20ee87ee00ec18705f001840d2a21060311018608f80616018c0100118f00330c02018f002c01018f019100118f006611006a9f00001008f00c1f002098118c030f00400471018f01a482017f0010711c0f002301068f104105ff004781047f4022ff00500970117f0023601002ff0037f012ff004810118f0022ff004b02101f003002ff00663f50546f001`,
        hex`b80447870432a8d5490456f01bc118f005250d18f01c10276501b0d047f005a7f006428ff035d08ff04da7f01d1ef10695f106b6bef005de36f70400d0ee0e18f003d8ecc00587408790187477b196196066e83c227018806668ceb847a01830316640c71840170088cbfb70ff894840971830670088892747dab011378c58a71810866840273f799839eca8282740571830f67a06ee1720b83c40370a22f66bc66b18064047c69040d001701797074017b8ee3966a840900a00cb8c11181810fc40678807de6ebe868b883f88f6dd86e8ee291740479d1d70278868e840a77017c13f6ece8e6686ec4017f606fc88577027bee8ec6bddbfc4f03070a7ec781057317047d11dc3d18e1700903040177087dcec858b1800b84037c0407037ea1aec38602a80915301b6ee0b600a511139e864a28e2bc0eeee3d0b9ab94e0140eeeece697101b0bc18f00500c01a`,
        hex`c0020787041da82561f00518f0077af00519f00800c3f00651f10449107bf01e62f00631f0237b05d416cc7817207610fea2377f1888685e9057d00d10819938668814fe9848b0cbcd0060cdecf219208698382026bbdeeebc4f8866dcec1c18a034e89838ffdeddbcec8be6ec6edbb6ce9025bbeec025e0bbff1c1dc1eeeccbed66cbb6de98386bcf241800ce112fecc88ccd1810b83f086848fe1800d1d1cdbe6ecb66cf661cbbee7e201830be1cdf1d11ece86ec0081ceef896180100e824be1cdec1e6762910b61c66286688b809365f1ccc0dc08c1000f61840716618300120d710b6188b98386bce8e1860b01010cf6b913581061885412097289808aa061980e85300e019305bf800c01910b8a1f10102c918ce0a20`,
        hex`30041f8704260035837145f20401700042e01c801de052401c30c3d052f0071c7010c73039f0035c0039f00501db0236f1038e200049f1071d60212039e0543158f1011b008a1000cff1045cf2045570a8f10687613d4839c06d00f41a061c00601ec010c10000d9b68c2855f001e10fdd166606c01d10382091353c36c23838508666378806800655d0edc8086c00da1e20604c19868e3a60ddec2a383006a919868f06b8373939208c0307971566b005003a370a67f07eca398666cccccb8b8729f8757563091b106866ccb6b8ee1c00b8ebee5360bbcbb88e703068ccece706ce08ea60b0f7bbcbbc1b208b68cdbbebebebb005663167b0bedbfdf11a00b6ee8668c18679e89c092281e0becbb110101f6b8868c16f210199103870a3cbd1a9201c007830860466b0efeecb11be1c30d18888ec3e91bd19dbed8d20886b11f3ce861d303960e0dbc1edc455105400c8fa105590f5476686870800ccc5390a001dc00600bc524f21c6f8799d89c03820c6e5272601e0eb6b78a801b0ec34086eb00e0170c0eceede38`,
        hex`08061f870430003b6ff01660f00e1e500a3ff00c013ff02c119ef00b3a0315f105f05101013ff00af8f1062f823ff00b3ef303e6b27ef00c801f70ba563ff006a2f7009ea03ff00094a360a0c9f7008443223000f8011f1011fc4160307ef0042000a1301f7088006a401f20085f401c07a0308020006f353f30bd313c3409a040860008802090fc211c1707805008880848471f20e030403f00242a262860463f303f11015d4a24621009168662202060105f10a00024992a0f168820205f60103f30231006103888862a1a7f703f2043200028a2901a0e20703f302f4a807a27e621cc210820f0003f08c036883f00a0605d015f6066008ce829889736f61f40016f1f5086e6ec6e8c20302191c16b931a20406f28889de8a1710111b0191b203088e5ecbf20b810578310d1686659bbc02a7107b6b62020eeec61be2100d1bb661bbc204086d18e5e20988780201c81206866b7b6c68d5e108e864b8211bfccccb6c1e6bf820088bc080b2000ee8e6688d897ed3fbfbb111d8eec2100e90af16170086810ef9966bed11def11ed6e6ef40bc6e1eef2801b86cf871502b6c11cd137eeb86b7b00c6610b310aa3ff6066d1deed8fcc8bf22010b1c72020d0eeee6bb6adb8f910c66129316821b0bbba230cb69f00b8c6619838881881a0dd3c7a10cbb13d1288b8dbb3858ca828eeeafa043d1c20f00d4110e8190ce09a41d0eeee5d120100`,
        hex`b80447870432a8f5050d0316f0036018f0057b66e834f6036668ceee17f0023030a51780b90417f000868819009783808b500125f1b51710e92418a08d050890460001202f77671886fa044725eb7a60600d7805666668ee3020d1e808386828e727681825b88e3ed03400b0d00de0d2371810f7e88e66b844bbcccef0cbcc6f1840bb17001855ccdc776ecbbe1700f6dd8619057cba0418401d11ede8ec1810711c4f38785568086ec6b8110071c6fe2818456005dd11ed292088641830658038be31282d059868e04660158bcc432064161850006015a3e0ccb00828692f85c0612066b1be4039f8911820c0ec6711e8f818903b114100eeee8888ceec99463150d80d0810ccecce0498881910ce182001004885c425af520002c80df306dff20226f30a18f0073ff30679f01f91f03600a9f01fc1f01dd9f0a1`,
        hex`84011f8704130028d2f504ef427b1608052030078b47b00f4047238727ac06f41a07d506688337ee00b0de0f0c80c68db11786337f0774048fceec68cb14103c307b07bbbfbbdcddee8c68c02388cf8bb8ebee96033c041ded93c88b1420b206be43177027ee5dee09278e86885727bb6c27d16bb61769274b14eb14108e86f1bb292060141400e0bec1dc8be1669b14bb39005b44a004003fdcec8e6bb6c81800bf673eef00cceecdbecc51140400fde80441f0efcd8b008cf615108668145000e08c0c6b00c07c34ce8357660f0500a7ec8e88bd007f57601c47cc09ec2b047b476047a7`,
        hex`600597870439a8f51d8830952e7088fb68e634f602886868cebbd60e60cd6f8c4388a805ce8e5818803634991368eb6070cdd703da1730866090e0ec8e056b000980261448008b186048004900de13483000907518306016003210eb90653de6601066cc8686482527743becdcd605b6cc668e15786599cd3000181066c046201850bb5fccdc60e6dd80148c173015885048c130056160109055b734bfbbc1dcc11cb11e0668fa7835b86858cdcee0d6b16f6b6668667825b88e7855afccdc6c1e3318681810b87bee66786511ec18b12e082dcc1800bbee4a05b661106030bdbcbf00bcdd86eb171066edb690651dbe48006c1deb218e909598081800fa08dd04007a05eb68864810eb9005dd18ec6678206f66e026182000be9005971cdcb8381188b0387835e086900511feef28af011011c731e0b2750211d019774588885f35e0410d183086101830a5721850801a2096ef9260601840ee474018d000c9b81fa3185008b5a2185000080c18a0dc03600018f00b4800178318f0110047a318a085a418f021f7f302f8f30518f0dfbaf4050018f062`,
        hex`500607870443a8f533540377f5020a0018f002306203cf84b0001840686041046270981850b033b465001f70461800666b88682078df183008809025a9e8306018000674000819458e0e23340000cf18208e35f005a8357e1810b066066008803025fc22081720bbdc0000dbb80f6666600ba415d815782530059700001e9f17de4740b844cb6fcd0ef01c170068dc152088110800351800b6182030301860bbc78dce66307017004855cdce95c818201c8a008e860690551da7ddccccb0081810bbff1468baef20bb6005ddcc6f18208cb815107945c818d1ccbc28001c73be684739a920bebbe14900661800b61c4500030086667f3897ebe1de1820687d104910b8a66731eed178004820881820b661ee7e786040af3818d0660097089168763018800f00e0c7112782c04dcd183000cc0a01d792c118400100c231c5731850ddd3761018f004c8f8020710110e4ff30418f01f97f30518f0360ef4050018f0ff18f0ff1ff60c18f032`,
        hex`080647870440a8f5050d0316f0036018f005796690572eb08668ceee18f001018630a52e7001057f832e70c40718f000c160171018854660d22418906066636808460001202f47d00d612574cc041830ee2744d00d0d17005a9a04ce1820e8681850dd1840f61825eb6ed03400b0dedd7900ff171830e88e66886055a3ee60af1818202108881855dcfbddbee837ddb8ee8b66ecba04305511ed1720eeddeb70ef27305568081010e66eddc507bcb010304011dd11b81000b61368dd2d103055eb80180e2578007c68301820e0bec1dce15720d0a8202200c040a805bc1830ceee5020312f65ef103f20ec5128e861551818205630190068e8105218204e5807ee8ece985818800120985818d000985818d0909080f8021810aaf2032ff00418102ec2f203c0cd0e18f01bd018f007c6f31c0018f0ff18f0ff18f025d8f50518f002`,
        hex`4c021f87041d00262f85e1f500850498dee5ef6613a0e6ee14b03a10ebb214306043501410e6be53358804b243141066de141300fa03d327b417bb68ecbc278688661400cc17ce8dee0b0068de141e143100bfb0cdddeceb8b2800ccfd86e337688600bb1ddd9bd1ed290068ce06354614beff1cccd1cdc68e88b6f9ee1430bb10bb1cc11dcdbf6ebc6666ccb63f2486f6f503bb1c9b04b6e66868f6363886682810dbc11d6cbfeeee8b68cc6b7d68e00fcbc11de6640778104528140043b0bbc8101420ad27336160480011ccb8001490f210b8891018002f816c5410150066b61480ee8e15304e5a916606e0e23582b1ee0b017988bd940110ec8e88ebe9949e0120e0eece8b14d04106880214f0016c14f0025bf2016d16`
    ]
    const PORT = [
        hex`0806bf87043000400001e0f099ff01c020f035eeee19d020f0403f6b33f320f00e3f20f0043ff320f00cbf3333eeeef33301103fff33b3eeeebebfbbbbf9bb20d01e30efe2dedddd9fede3eeee2e8c4020a0336f33e3eece2030eefb8090c820f00140709c003f1e3020603eee53ee3e213020103e20d03641109dbe2050e33eff1f502000ee6fccccedee4000eefe2070baa070f34b00e3dedd20a0337e20a0efeeeedcdd6e2000033e3b20500100408020201100b331d020e04020601020d0ee670033ef04c0100110ec23413e41011020206011802050a31020204f3040e020604060f33c20f0088020ffefcddc20304601d8ae1020803f10ffcf1e50dddd0fbdff63f640a0de3060402000c33f662060e040b3114260bd66ae2040e3e3ee97013e20e0ff022050eeb711c01020c0c051202040f0011c20a06031b3eecb1d20e6002080ec82002000feff5e61ddcccc11cc2080a01020003f5e2220f00b405011dc20f0017e122040cd20c0202207119e20202dccccdc7e3220d02269d23e2020f002f34020ceccda00a620f0013e339802d322efbd20cedc20c0fe032ccccd9310efe28fceccccecc96420705c00bc0a20102c3f00eded6420707a00402043cdcc3c02209002120a00bb803041bf2e8500746b10ee0101000f95f500082040052020f009f31cf0036840014022e0`,
        hex`0806bf87043000400001f005dc7fdccdccccbcebee01006220f003dd20101e1020f005ccdc3f3037bbbbbb1ef001c0cc0110201097ffffff20f017f00d000130bf73ecbe0c6020f002efbcfb20f0000e1270bfccbc0d7020f0155d701f00e020f001118020f0010f8020f00cbfeeeee3ccec2ea040117d70ebeece6bcced2710fe0500ffbf5f0135cc5fa0ce9101ecbb47100130fbeccc20f000ccccffbfbee5bedc21ee4f009ea0cefebb03bbeb2000405020f000c0101710013031ec20f002372020f004eebe60103a42ba2010ee20b0bbcbdd0110edbbbbbb2130eeeedd2090cb4bfbcf2020cdc8102020ec2090a3bfde20400100bd30cc20a0db6fdcfbcf1120b0ccdc20c0d3ddd120700100dca090dedcc7fbdf112040c4402090bfddafddf8bfdc8150eca110eca020c098020600e430c120dd2070bfafccdcddf82070eca221cc3c60032080ecffcbcc7e2020509c40812010ddffdb9e302401bec4a13020c0de2060632120b0cddd024041cd84216001c0117f429b21df402e4000edbbeb2601ce60014140d05a301e30a01020d0ce20c0beee320500cc20f0048200ecbb20000a007220b0fe79042020be0b002000788f0020632010eefb1cc13e20cbdcbe1800ce0b102080ccdc47fbffcbc22087021800ee20a059cb0e02a001deddb912bb4010f8205081302000ecfbbfebdc4e1b02ceccbe20a0a1730ffe2421cc2030a21020f002e004be18252050cee350cbcc0c40f0034250dbdc8420103f00ec5735207041405f50bc0020f0055f552040c010`,
        hex`0806bf870430004000010060a76666660810018088011068178666860700001f0021d020303fb6b68688b8881f2021c07e1f10666688b8bb680810fa01200620c0686686688b878b68b620200e0041905f2088af6668888b4820668800687e20f00166868bb888e8a0108786b8ee41801f30c0004010ee4ec02088e868827020408857001d86204086e8be62703c104130df8b8866b6004130ee6bbc41604050f8666b6620506623888e82602050d5008620106111436686417060501b312050e8416008fa1020e0c3006e0d004e419911203029e6c2412000be2010f6208021100d86206088ee41001a0041c072102e11108668ee8200b6b6102f303a2020bb20606668e8c30020604e4120686688e000025186a20061b6f1512040a020434188866100de1800eeeebb6f2150eeccf02060110041002010ccecbbbb9b668f8220cecd40701601beff66f6ffeeeeccccddc5ecc240ee203023412421eebe5febcdddccbec230e86030fc63310f008e66f6eebebf6fccddddcc4130e8ce743178211011104100bbee66ef2000e9be20e08712e6e300ee6fefcfcddcddbd20a003416886ffe86666ebeecbcdcce7ccbcf6502020e06866eb2fceccccec2351ee204061509986c601c501f6eec0122101f6ec965256316886ea0266ffbb63bb8e2040b662033186687511c3eececc01e34120c01310b6bec9ebba022030b83763f841668e2f66b66e862362e820604120c05d0092430140c0506150cd23b68e701f504080e541a30066e68d20607880700341d70066e60d80a56318f88320208110e60d66632090824002e1000c20f00b0c246240b9b421302c340020f008ce4420f0091630631020f0050b3420e00081a00e00f8b4658120305f15bbc56fb5102f0020c041400d6566`,
        hex`0806bf87043000400001f02d60db666f20f00cf66620f00bf0ff7dff1ef009ffffffbbbb20f00b25bf20f009603f0020f00bf61f1020f01247f0ff0fbcf0041f002020f6c6f00229f61f202000f020000f2f001d90776666662050ffff6faa001407005c90f62100bf60301d000100d7f0fbf61121ff8c20f0f6cf868866bba0304030bfbdf9ff921020206f6ffff666af8866ffbb2000fb2050c1fbddfc1e10dbddfb6f667fbfedff6f8866f68050de0120bbeefef62010ccbcfffff6bfbcff6686889f68bfbbfbbf20301a00fbbd6f1f10ffffefcd08206f3f868888b6bbfbb9202010e3bfc10c006a200d00eebcf67dff200068bf6b66f69640ffbfddfeff6f66ffffed330610dcbd4120686686fd682042303333333ff3f3ff3f07000100fbceccfbe7ff668801202050222222fd331f303f33ffbfdccc9b6fff2090000021001c00ceefcc3e33f64900eedcbcf482102080f02120ce11ed333fffef3ef3bfce03112090f70033232110dc113232ff13c133ffcbcefe6ff482206f823f2000e31d2d221b33eea310fc6f850120b04210ffc3c12232d33c33ffa7cecc6f212020803363203eff2222c33333f3cedc69fb0b012090f01f102232a800ae200063bbeb311186208000786000221040306f6666ff250210e07020004120203063751165022060733f033e01e3202222e32000f03c000110c0637a312233deed7f2232ce3c336f0fa402fc421020b023331c2d223247dc333338003f10b682305d2013c3cc271016206081212070191001f305019f01054360b182f30060b17ef4010c0081c3f3046f867ff40da0f40cb6c320f00100960301f0ac`,
        hex``,
        hex``,
        hex``,
        hex``,
        hex``,
        hex``
    ]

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

    // ---------- packed pictures ----------
    // a MakeCode image buffer, LZSS-packed after its 2-byte size (see art/stages.py)
    // LZSS: pre is a dictionary the data may copy from (a fighter's two key frames)
    function unpackRaw(src: Buffer, pre: Buffer): Buffer {
        const n = src[0] | (src[1] << 8)
        const out = Buffer.create(n)
        const pl = pre ? pre.length : 0
        let i = 2
        let o = 0
        while (o < n) {
            const flag = src[i++]
            for (let b = 0; b < 8 && o < n; b++) {
                if ((flag >> b) & 1) out[o++] = src[i++]
                else {
                    const d = src[i] | ((src[i + 1] & 15) << 8)
                    let l = (src[i + 1] >> 4) + 3
                    i += 2
                    if (l == 18) l = 18 + src[i++]
                    for (let k = 0; k < l; k++) {
                        const s = o - d
                        out[o++] = s >= 0 ? out[s] : pre[pl + s]
                    }
                }
            }
        }
        return out
    }
    function unpackImg(src: Buffer): Image { return image.ofBuffer(unpackRaw(src, null)) }
    // a fighter's key frames: the idle frame and the middle of attack 1
    function key1(d: number): number { return FAN[d * 40] }
    function key2(d: number): number { const o = (d * 10 + 4) * 4; return FAN[o] + FAN[o + 2] }
    // the dictionaries of the last two fighters drawn
    const dictD = [-1, -1]
    const dictB: Buffer[] = [null, null]
    let dictNext = 0
    function dictOf(d: number): Buffer {
        if (dictD[0] == d) return dictB[0]
        if (dictD[1] == d) return dictB[1]
        const a = unpackRaw(FR[key1(d)], null)
        const b = unpackRaw(FR[key2(d)], null)
        const both = Buffer.create(a.length + b.length)
        both.write(0, a)
        both.write(a.length, b)
        dictD[dictNext] = d
        dictB[dictNext] = both
        dictNext = 1 - dictNext
        return both
    }
    // frame idx of fighter d, unpacked
    function frameOf(d: number, idx: number): Image {
        return image.ofBuffer(unpackRaw(FR[idx], idx == key1(d) || idx == key2(d) ? null : dictOf(d)))
    }
    function buildBg(n: number) {
        if (bgFor == n) return
        const small = unpackImg(ST_PIX[n])
        if (!bg) bg = image.create(ARENA, 120)
        bg.blit(0, 0, ARENA, 120, small, 0, 0, 120, 60, false, false)
        bgFor = n
    }
    function buildPrev(n: number) {
        if (prevFor == n) return
        prev = unpackImg(ST_PIX[n])
        prevFor = n
    }
    // the stage on show in the picker; RANDOM cycles through all 12
    function shownStage(): number { return stagePick < 12 ? stagePick : Math.idiv(control.millis(), 900) % 12 }
    let palNow = -2
    function applyPal() {
        let want = -1
        if (rstate <= 4) want = stage
        else if (rstate == 10) want = shownStage()
        if (want != palNow) { OS.palette(want < 0 ? MENU_PAL : ST_PAL[want]); palNow = want }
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
        stage = stagePick >= 12 ? randint(0, 11) : stagePick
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
        if (m == M_PROJ) for (const s of shots) if (s.alive && s.owner == f && s.kind < 3) return false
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
        ev(3)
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
            if (shot || att.move >= M_PROJ) tgt.hp = Math.max(1, tgt.hp - Math.max(1, Math.idiv(dmg, 4)))   // chip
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
        applyHit(f, o, mv(m, 3), mv(m, 8), mv(m, 9), mv(m, 10), (Math.max(ax0, o.x - 7) + Math.min(ax1, o.x + 7)) / 2, (ay0 + ay1) / 2, false)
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
                    if (parry(f, o, false)) return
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
                    if (parry(f, o, false)) return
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
        } else {                                               // shadow clones: four slashes from all sides
            f.inv = true
            const n = Math.floor(t / 0.22)
            if (n > f.hits && f.hits < 5 && !o.inv && o.state != ST_KO) {
                f.hits++
                const sideX = f.hits % 2 ? 1 : -1
                f.x = clampX(o.x + sideX * 20); f.face = o.x > f.x ? 1 : -1
                if (grounded(o)) {
                    if (parry(f, o, false)) { f.state = ST_HIT; return }
                    if (f.hits < 5) { o.held = true; o.state = ST_HIT; o.stun = 9; applyHit(f, o, 4, 0, 300, 0, o.x, o.y - 22, false) }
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
                if (m == M_PROJ && f.t >= st && f.hits == 0) {
                    f.hits = 1
                    spawn(f, PK[f.def], f.x + f.face * 14, f.y - 26, f.face * PSPD[f.def], 0, PDMG[f.def], 1)
                    ev(5)
                }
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
                if (mv(m, 8) & F_AIR) { if (onGround && f.t > 0.05) { f.state = ST_IDLE; f.move = -1 } }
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

    function separate() {
        if (p1.held || p2.held) return
        const d = p2.x - p1.x
        if (Math.abs(d) < 16 && Math.abs(p1.y - p2.y) < 30) {
            const push = (16 - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1)
            p1.x = clampX(p1.x - push)
            p2.x = clampX(p2.x + push)
        }
    }

    // ---------- shots ----------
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
                for (const x of shots) if (x.alive && x.owner != s.owner && x.kind < 3) x.alive = false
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
            s.x += s.vx * dt
            s.y += s.vy * dt
            if (s.kind == 5 && s.y >= FLOOR - 2) { s.alive = false; sparkX = s.x; sparkY = FLOOR - 2; sparkT = 0.1; continue }
            if (s.x < -16 || s.x > ARENA + 16) { s.alive = false; continue }
            // shots cancel each other; the orb wins against smaller ones
            if (s.kind < 3) for (const x of shots) {
                if (x != s && x.alive && x.kind < 3 && x.owner != s.owner && Math.abs(x.x - s.x) < 8 && Math.abs(x.y - s.y) < 10) {
                    const sBig = s.kind == 2
                    const xBig = x.kind == 2
                    x.alive = xBig && !sBig
                    s.alive = sBig && !xBig
                    sparkX = s.x; sparkY = s.y; sparkT = 0.15
                }
            }
            if (!s.alive || !canHit) continue
            const r = s.kind == 2 ? 12 : 10
            let hit = Math.abs(o.x - s.x) < r
            if (s.kind == 3) hit = hit && grounded(o)                // the wave runs along the floor
            else if (s.kind == 5) hit = hit && s.y > o.y - 38 && s.y < o.y
            else hit = hit && (s.kind == 2 || s.y > o.y - (o.crouch ? 26 : 40))
            if (hit) {
                s.alive = false
                applyHit(s.owner, o, s.dmg, s.kind == 3 ? F_LOW : 0, s.kind == 2 ? 420 : 300, 60, s.x, s.y, true)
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
        return u == 0 || u == 3 || u == 4 || u == 5 || (u == 1 && dx < 90) || (u == 2 && dx < 50)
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
        for (const s of shots) if (s.alive && s.owner == o && Math.abs(s.x - f.x) < 50) { threat = true; low = low || s.kind == 3 || s.kind == 7 }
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
        const s1 = S1[f.def]
        const s2 = S2[f.def]
        if (canUlt(f) && r < 0.35 + lv * 0.15 && ultRange(f, dx)) { startUlt(f); return }
        if (o.state == ST_JUMP && dx < 56 && r < 0.2 + lv * 0.12 && s2 == M_RISE && special(f, 2)) return
        if (dx < 22 && r < 0.12 + lv * 0.06 && throwable(o)) { startMove(f, M_THROW); return }
        if (dx > 70) {
            if (s1 == M_PROJ && r < 0.3 + lv * 0.1 && special(f, 1)) return
            if ((s1 == M_RUSH || s1 == M_SHOULDER) && dx < 95 && r < 0.18 && special(f, 1)) return
            f.inDir = 1; if (r < 0.2 + lv * 0.1) f.dashT = 0.26
        } else if (dx > 30) {
            if (r < 0.12) { f.state = ST_JUMP; f.vy = -270; f.vx = f.face * 65 }
            else if (r < 0.38 && special(f, 1)) { }
            else if (r < 0.46 && (s2 == M_VANISH || s2 == M_PILLAR) && special(f, 2)) { }
            else if (r < 0.75) f.inDir = 1
            else if (r < 0.85) startMove(f, M_FKICK)
        } else {
            if (r < 0.22) startMove(f, M_JAB)
            else if (r < 0.38) startMove(f, M_KICK)
            else if (r < 0.48) { f.crouch = true; f.aiHold = 0.2; startMove(f, M_LOWP) }
            else if (r < 0.58) { f.crouch = true; f.aiHold = 0.3; startMove(f, M_SWEEP) }
            else if (r < 0.7 && s2 != M_PILLAR && s2 != M_VANISH && special(f, 2)) { }
            else if (r < 0.76 && (s1 == M_CLAW || s1 == M_SPIN) && special(f, 1)) { }
            else if (r < 0.88) f.inDir = -1
            else { f.back = true; f.aiHold = 0.4 }
        }
    }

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
        if (ultT > 0) { ultT -= dt; return }                  // the cut-in stops the fight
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
    function hostSend() {
        if (!netSend) return
        sendN++
        if (rstate <= 4) {
            pkF[0] = 0xA2; packF(pkF, 1, p1); packF(pkF, 10, p2)
            netSend(pkF)
            pkW[0] = 0xA3; pkW[1] = rstate; pkW[2] = round; pkW[3] = c8(Math.ceil(timer))
            pkW[4] = bannerK | (bannerW << 3) | (perfect ? 32 : 0)
            pkW[5] = (shake > 0 ? 1 : 0) | (sparkT > 0 ? 2 : 0)
            pkW[6] = c8(sparkX); pkW[7] = c8(sparkY); pkW[8] = evN; pkW[9] = evM
            pkW[10] = c8(ultT * 50); pkW[11] = ultBy | ((matchId & 63) << 2); pkW[12] = c8(camX)
            netSend(pkW)
            pkS[0] = 0xA5
            for (let i = 0; i < MAXS; i++) {
                const s = shots[i]
                pkS[1 + i * 3] = c8(s.x + 16)
                pkS[2 + i * 3] = c8(s.y + 32)
                pkS[3 + i * 3] = s.kind | (s.owner == p2 ? 8 : 0) | (s.alive ? 16 : 0) | ((matchId & 7) << 5)
            }
            netSend(pkS)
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
            oPick = b[2] % (NF + 1); oReady = b[3] == 1; stagePick = b[4] % 13; menuSel = b[8] & 3
            if (st <= 4 && b[7] != rMatch) {                       // a new match: same fighters, same stage
                rMatch = b[7]
                p1 = new Fighter(b[5] % NF, 1); p2 = new Fighter(b[6] % NF, 2)
                stage = b[9] % 12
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
        } else if (t == 0xA5 && ((b[3] >> 5) & 7) == (rMatch & 7)) {
            for (let i = 0; i < MAXS; i++) {
                const s = shots[i]
                const k = b[3 + i * 3]
                const alive = (k & 16) > 0
                if (alive && !s.alive) s.t = 0
                s.alive = alive
                s.kind = k & 7
                s.owner = k & 8 ? p2 : p1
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
        } else if (rstate == 10 && host && dx != 0) { stagePick = (stagePick + dx + 13) % 13; OS.blip(880, 20) }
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

    // ---------- fighters: frames from the sprite sheets ----------
    let ox = 0
    const MAP_P2 = hex`000102030405030702090a0b0c0d0e0f`      // PLAYER 2: the blue outfit turns red
    const MAP_WHITE = hex`00010101010101010101010101010101`   // a hit flash
    // frame idx of fighter f, flipped to its facing, in its player's colour; one kept per fighter
    // a fighter's frame as drawn: facing, team colour, hit flash and a 1-pixel outline so it
    // stands out from the stage (black; on a dark stage, the team's colour). One pixel bigger all round.
    const silMap = Buffer.create(16)
    function frameImg(f: Fighter, idx: number, white: boolean): Image {
        const key = idx * 8 + (f.face < 0 ? 4 : 0) + (white ? 2 : 0) + (f.side - 1)
        if (f.ck == key) return f.cimg
        const im = frameOf(f.def, idx)
        if (f.face < 0) im.flipX()
        if (f.side == 2) im.mapRect(0, 0, im.width, im.height, MAP_P2)
        if (white) im.mapRect(0, 0, im.width, im.height, MAP_WHITE)
        const sil = im.clone()
        silMap.fill(ST_DARK[stage] ? (f.side == 2 ? 2 : 8) : 15)
        silMap[0] = 0
        sil.mapRect(0, 0, sil.width, sil.height, silMap)
        const out = image.create(im.width + 2, im.height + 2)
        out.drawTransparentImage(sil, 0, 1)
        out.drawTransparentImage(sil, 2, 1)
        out.drawTransparentImage(sil, 1, 0)
        out.drawTransparentImage(sil, 1, 2)
        out.drawTransparentImage(im, 1, 1)
        f.ck = key
        f.cimg = out
        return out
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
        const idx = pickFrame(f)
        const im = frameImg(f, idx, f.flash > 0)
        const axo = FAX[idx] - 128 + 1                                    // +1: the outline
        const fy = FAY[idx] + 1
        const x = Math.floor(f.x) + ox - (f.face > 0 ? axo : im.width - axo)
        const squash = (f.crouch && f.state != ST_JUMP && f.y >= FLOOR - 1 && m < 0) || m == M_LOWP || m == M_SWEEP
        if (squash) {
            const h2 = Math.floor(im.height * 3 / 4)
            t.blit(x, Math.floor(f.y) + 1 - Math.floor(fy * 3 / 4), im.width, h2, im, 0, 0, im.width, im.height, true, false)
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
    let tiles: Image[] = []
    function unpackImgCached(d: number): Image {
        if (!tiles[d]) {
            const fr = FAN[(d * 10) * 4]
            const im = frameOf(d, fr)
            const tl = image.create(28, 11)
            tl.drawTransparentImage(im, 14 - HEADX[d], 1 - HEADY[d])
            tiles[d] = tl
        }
        return tiles[d]
    }

    // the big pictures: select screen and ultimate cut-in
    function portrait(d: number, sd: number): Image {
        const k = sd - 1
        if (portFor[k] == d) return portraits[k]
        let im: Image
        if (PORT[d].length > 0) im = unpackImg(PORT[d])
        else {                                                   // no picture: the idle frame at 2x
            const fr = FAN[(d * 10) * 4]
            const src = frameOf(d, fr)
            im = image.create(48, 64)
            im.blit(24 - HEADX[d] * 2, 6 - HEADY[d] * 2, src.width * 2, src.height * 2, src, 0, 0, src.width, src.height, true, false)
        }
        if (sd == 2) im.mapRect(0, 0, im.width, im.height, MAP_P2)
        portraits[k] = im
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
        t.fillRect(0, 26, 160, 2, 5); t.fillRect(0, 88, 160, 2, 5)
        const img = portrait(f.def, f.side)
        const px = f.side == 1 ? Math.floor(-48 + u * 54) : Math.floor(160 - u * 54)
        t.drawImage(img, px, 26)
        const rx = f.side == 1 ? 58 : 2
        const nm = UN[f.def]
        t.fillRect(rx, 50, 100, 18, 15)
        t.print(nm, rx + 50 - nm.length * 4, 55, 5, image.font8)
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
            if (i < NF) t.drawTransparentImage(unpackImgCached(i), x + 1, y + 1)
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
        if (stagePick >= 12) t.fillRect(18, 15, 124, 2, Math.idiv(control.millis(), 150) % 2 ? 5 : 12)
        const nm = stagePick < 12 ? ST_NAME[stagePick] : "RANDOM"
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
        OS.option(function () { return "CHANGE FIGHTER" }, function () { toSelect(); OS.closeMenu() })
        p1 = new Fighter(0, 1)
        p2 = new Fighter(1, 2)
        pick = side == 2 ? 1 : 0
        oPick = side == 2 ? 0 : 1
        cpuPick = side == 2 ? 0 : 1
        stagePick = 12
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

    export function icon(): Image {
        return img`
f f f f f f f f f f f f f f f f f f f f f f f f
f 5 5 5 f f f f f f f f f f f f f f f f 5 5 5 f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f d d f f f f d d f f f f f f f f
f f f f f f f d d d d f f d d d d f f f f f f f
f f f f f f f d d d d f f d d d d f f f f f f f
f f f f f f f 8 8 8 8 f f 2 2 2 2 f f f f f f f
f f f f f 8 8 8 8 8 8 d 5 2 2 2 2 2 2 f f f f f
f f f f f 8 f 8 8 8 8 d 5 2 2 2 2 f 2 f f f f f
f f f f f f f 8 8 8 8 f f 2 2 2 2 f f f f f f f
f f f f f f f f 8 8 f f f f 2 2 f f f f f f f f
f f f f f f f 8 f f 8 f f 2 f f 2 f f f f f f f
f f f f f f f 8 f f 8 f f 2 f f 2 f f f f f f f
f f f f f f 8 8 f f 8 8 2 2 f f 2 2 f f f f f f
c c c c c c c c c c c c c c c c c c c c c c c c
c b c c b c c b c c b c c b c c b c c b c c b c
c c c c c c c c c c c c c c c c c c c c c c c c
b c c b c c b c c b c c b c c b c c b c c b c c
c c c c c c c c c c c c c c c c c c c c c c c c
f f f f f f f f f f f f f f f f f f f f f f f f
f 2 2 2 f f f f f f f f f f f f f f f f 8 8 8 f
f f f f f f f f f f f f f f f f f f f f f f f f
        `
    }

    OS.register(14, "HALLOWED BLADEWORK", "10 fighters, 12 stages", "FIGHT", start, icon,
        "A=LIGHT ATTACK;B=HEAVY ATTACK;UP=JUMP;AWAY=BLOCK;DOWN=CROUCH;FWD+A=SPECIAL 1;BACK+A=SPECIAL 2;FWD+B=THROW (CLOSE);ULT=FWD+B AT MAX;PARRY=AWAY AT IMPACT;FWD x2=DASH")
}

// ============================================================
//  HALLOWED BLADEWORK: the radio link (only on cartridges 5 and 6)
//   Needs the micro:bit radio. In MakeCode Arcade: Extensions > radio.
//   Each console listens on radio group 40 + the room picked in the
//   menu (1-9), so several pairs can fight in the same classroom.
// ============================================================
namespace FistLink {
    radio.setTransmitPower(7)
    radio.setGroup(41)
    Clash.netSend = function (b: Buffer) { radio.sendBuffer(b) }
    Clash.netRoom = function (r: number) { radio.setGroup(40 + r) }
    radio.onReceivedBuffer(function (b: Buffer) { Clash.netIn(b) })
}

// ============================================================
OS.volume("VOLUME 5: BLADEWORK P1")
OS.boot()
