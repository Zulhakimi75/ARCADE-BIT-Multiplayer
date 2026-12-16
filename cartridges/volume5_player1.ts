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
            if (n.length > 12) shadow(t, n, 80 - n.length * 3, y0 + 6, 1, 12, image.font5)     // a long name stays inside the bar
            else shadow(t, n, 80 - n.length * 4, y0 + 5, 1, 12, image.font8)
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
//             tap AWAY just as a blow lands: PARRY; tap AWAY late in an
//             ultimate's cut-in (the borders flash) to parry the ultimate
//             Tap A while your hits land: jab, jab, kick, special 1
//  ROSTER     10 fighters from the packs the project author supplied (LuizMelo's Martial Hero,
//             Fantasy Warrior and Evil Wizard packs, CC0; NightBorne by CreativeKind;
//             Ronin by epuzohr, CC0) and the author's portraits, each with two specials
//             and an ultimate, all ten different from each other.
//  FAIRNESS   every fighter has the same health, power, speed, frame data, reach and
//             hurtbox: only the specials, the ultimate and the looks differ.
//             Specials recharge (3 s each) and a fighter has one shot on screen at a
//             time, so only the basic attacks can be thrown out without limit.
//             Guarding works like Street Fighter: hold away from the attacker
//             (wherever they are), blockstun can't be thrown, and an attacker who
//             pins a fighter to a wall is pushed back instead.
//  DEPTH      lows beat standing guard, overheads beat crouching guard,
//             throws beat any guard, armour moves absorb one hit, counters
//             punish attacks, combo damage scaling. Guarding takes no damage at
//             all, and every attack (ultimates too) can be guarded, jumped or outrun.
//  STAGES     8 scenes picked from two pixel-art sheets from the project author, stored at
//             120x60, smoothed (Scale2x) to 240x120, with a following camera.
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
    const M_ORB = 22        // ONI: a slow fire orb that weaves up and down
    const M_BREATH = 23     // MORG: a close cone of flame, three hits
    const M_WALL = 24       // MORG: a wall of fire ahead that burns and stops shots
    const M_LOB = 25        // VEX: an orb thrown in an arc
    const M_PULL = 26       // VEX: a tether that drags the foe in
    const M_DIVE = 27       // NOX: a hop, then a diving kick
    const M_DRAIN = 28      // NOX: a strike that heals NOX
    const M_IAI = 29        // JIN: a dash that cuts through the foe
    const M_KUNAI = 30      // JIN: a fast, low thrown knife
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
        120, 180, 320, 10, 6, 22, -30, -18, 0, 380, 100, 210, 1,            // 9 rush elbow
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
        0, 160, 300, 10, 6, 24, -32, -16, F_KD, 500, 100, 80, 1,            // 21 riposte (counter hit)
        260, 0, 340, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 22 onibi (a shot)
        150, 360, 300, 5, 10, 44, -30, -12, 0, 220, 30, 0, 3,               // 23 flame breath
        240, 0, 360, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 24 fire wall (a shot)
        220, 0, 320, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 25 void lob (a shot)
        200, 100, 360, 7, 10, 64, -30, -14, 0, 420, 0, 0, 1,                // 26 void pull
        120, 700, 0, 14, 4, 22, -16, 0, F_AIR, 340, 80, 0, 1,               // 27 shadow dive
        150, 140, 300, 13, 6, 32, -32, -14, 0, 400, 60, 0, 1,               // 28 dark siphon
        140, 150, 440, 10, -6, 18, -30, -14, 0, 380, 40, 320, 1,            // 29 iai slash
        120, 0, 280, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,                          // 30 kunai (a shot)
    ]
    // where the CPU uses each special: the distance from its foe, min and max, by move
    const SRMIN = hex`0000000000003c000028001e000032002d0000283c003c00283c1e28001e32`
    const SRMAX = hex`000000000000c81e006e28501600a00046000064c800c82d5a8c465a205ab4`
    function mv(m: number, k: number): number { return MV[m * 13 + k] }
    const CHAIN = [M_JAB, M_JAB, M_KICK, -1]          // tap A while hits land; -1 = special 1

    // ---------- roster ----------
    // each fighter's outfit is drawn in the player's colour (PLAYER 1 blue, PLAYER 2 red)
    const NF = 10
    const MAXHP = 100
    const SKILL_CD = 3                   // seconds before a special can be used again
    const NAMES = ["REN", "GORO", "KAEDE", "ONI", "YUKI", "BRAN", "MORG", "VEX", "NOX", "JIN"]
    // every fighter's two specials and ultimate are their own: no two share a move
    const S1 = [M_RUSH, M_CLAW, M_PROJ, M_ORB, M_SHOULDER, M_SPIN, M_BREATH, M_LOB, M_DIVE, M_IAI]
    const S2 = [M_RISE, M_SLAM, M_VANISH, M_COUNTER, M_PILLAR, M_CGRAB, M_WALL, M_PULL, M_DRAIN, M_KUNAI]
    const S1N = ["LANCE RUSH", "SKY SPLITTER", "WIND SLASH", "ONIBI", "FROST CHARGE",
        "WHIRLWIND", "FLAME BREATH", "VOID LOB", "SHADOW DIVE", "IAI SLASH"]
    const S2N = ["RISING ARC", "GROUND WAVE", "MIST STEP", "IRON WALL", "ICE SPIRE",
        "SHIELD SEIZE", "FIRE WALL", "VOID PULL", "DARK SIPHON", "KUNAI"]
    // the animation each special uses (4-6 attacks 1-3, 0 idle, 2 jump)
    const S1A = [6, 6, 4, 5, 5, 5, 4, 5, 4, 6]
    const S2A = [5, 6, 2, 0, 4, 4, 4, 4, 4, 5]
    // ultimate: 0 beam, 1 rush, 2 grab, 3 rain, 4 quake, 5 clones, 6 inferno, 7 black hole,
    // 8 soul reap, 9 thousand cuts
    const UT = [1, 4, 5, 0, 3, 2, 6, 7, 8, 9]
    const UN = ["CRIMSON RUSH", "EARTHBREAKER", "PETAL DANCE", "DEMON FLAME", "BLIZZARD",
        "KINGS FALL", "INFERNO", "BLACK HOLE", "SOUL REAP", "THOUSAND CUTS"]

    class Fighter {
        def: number; side: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hits: number; hitCd: number; stun: number
        crouch: boolean; back: boolean; wins: number; flash: number; walkT: number
        inDir: number; aiT: number; aiHold: number; meter: number; chain: number; combo: number; comboT: number
        armor: number; inv: boolean; held: boolean; scale: number; landed: boolean; grabT: number; invT: number
        tapDir: number; tapT: number; lastH: number; dashT: number; ck: number; cimg: Image
        ultUsed: boolean; parryT: number; parryCd: number; parried: number; cd1: number; cd2: number; inH: number
        cw: number; chh: number
        constructor(def: number, side: number) {
            this.def = def; this.side = side; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = MAXHP; this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hits = 0; this.hitCd = 0; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0
            this.chain = 0; this.combo = 0; this.comboT = 0; this.armor = 0; this.inv = false; this.held = false
            this.scale = 1; this.tapDir = 0; this.tapT = 0; this.lastH = 0; this.dashT = 0
            this.landed = false; this.grabT = 0; this.invT = 0; this.ck = -1; this.cimg = null
            this.ultUsed = false; this.parryT = 0; this.parryCd = 0; this.parried = 0; this.cd1 = 0; this.cd2 = 0; this.inH = 0; this.cw = 0; this.chh = 0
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
    const NS = 8                         // stages
    let stagePick = 0                    // NS = random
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
    // 8 scenes picked from two pixel-art sheets from the project author: 120x60 drawn at 2x,
    // MakeCode image buffers, LZSS-packed (built by art/stages.py)
    const ST_NAME = ["GUARDIAN", "DUNGEON", "PORTAL", "BLOOD SHRINE", "COLOSSEUM", "OLD ARENA", "MOON GATE", "RED THRONE"]
    const MENU_PAL = hex`000000ffffffdc302c7a1822ff8a2affd23c1a348c5ac85a407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`
    const ST_PAL = [
        hex`ed8511ffffffdc302c7a18222c2b27ffd23c1a348c111928407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`f7782effffffdc302c7a1822352830ffd23c1a348c231c26407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`0e2641ffffffdc302c7a18220862a4ffd23c1a348c111618407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`27110bffffffdc302c7a1822a80200ffd23c1a348c520e04407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`d4a662ffffffdc302c7a1822ebe3ccffd23c1a348caf7e52407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`416c28ffffffdc302c7a1822976f3fffd23c1a348cb19052407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`0c1a38ffffffdc302c7a1822164158ffd23c1a348c0e2a44407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`,
        hex`511312ffffffdc302c7a1822c36017ffd23c1a348c331314407cf02c56c4aa22283e3c4c9696a6ecbe9682482e0c0a12`
    ]
    // a dark stage: fighters get an outline in their team colour, not black
    const ST_DARK = hex`0101010100000101`
    const ST_PIX = [
        hex`080fff870478003c000000df777767667701207f77fbf7ff0160bbbbfb7777eb474420b0772090f44474a2203077200001302180be200044cc20200170f77f20f00d4080bb44186000207060e07747405021b0a070af7444447720a07f20f011ff3e0451bb4bf44777202061c048a060ae0020a0f7072040504420f004fd7f63514bbbf4ffff7ffd4720d0ff7ff737ffbef17b6330010160e07f373afa6fee7474440100b44b2000fe20d1e322003aeebef45e20107477f74f2030ff4460ff37330000a04ebbf4bd472000e4bebbfb2020fff66470aaaa130240ee7b77ea6020b42020f723812e0000bf5000e0eefbbb010044d7bbbb7b20b07f202055e0b3ee7b2030602067767c51779733aaa220804b4000603276528340a47d002080be2030660110ad7f0331222a8000ee2030bbf4c0002060762020332e2302370000422030b7be60402110fea4223733ee2e220020bd4ee000f7f77fb7404067fe417033773f2a0e3044c5be6021f78d012080614133e3efe3ee4e7f20104b4444f9f400232090f73ff3f3ee154ebf114f60024f40308140215256fb11b4440062662050f7822205f700534f810320801e22611280534377742000805058522060b4207075678e10bbb200bb4bffc102c820406003a022f71d1001404b748a20504b80134fe00005041c3044703c10ca01a0630f00bf00000a11a0d7201c00352140530610b7200074e2b73074ae0301102050fbefbe7fbb44b40000ff7fb500624300741f2053012040ebee203049bb5200a152449f0020d04e7310a7f7f7f71d342074e420004bee20004bbb741b614777472974a2502010bba000beea03601038ee146010203047bbb72010200161cb67001200c4003d0047476041dfb4beb7eebb4020eeeca14bb430202075132d10eb20204b0e2000e4ecee6100141024100730c747eeee200040024010eeeef34bb4b650ab304f4eebeeb3bbbfe0408710b4fb3c107f7747447b55024e44eb2000d8a030402009037b7fb123bb4b7f4feeee4eb4bb7e208005be0702b420001f1020004d00b800a26010eb203035009c017fe5414f41b4560324002a0020108011be1502f77b7747203077b4bb4e4fe4bb4b442010a030eb2000ac9b0140407fb41d00b46c00748d474040ebec20003f202a004489742000e831b7800040411f00b4bb4bbb1001ebbe775703e4945f002010ee2030be0806dd20ebe080006a00b715ce202030ebbc4420ba011e1051108511e131b44040d402323f20eba020e26647b480401f01d1b79800e00020a0442050bb443f77b7bb74c7fb20404153bc72002090ccfb47b42050f74820b075022010778610e011f740808ce022b410ecfb6e04c04220b04b8d479612ecfbc41073142643f7dbbfbba0324bb4a90577ec837bb4a1304901c923440100337b1fbbeb4bb47b202022407c25ecbc01a0307bbe4a03fecc7bd8b50101a02050fbee20007eccc17b3e047e20e90104102060f4ec57ebeeee4010ee0120be7702daeb31b72030f7cc16007eecd5fb2010bb0310be8730f4b7fe4040cbbeeeeef4ecfbffe4cc0ccceceeeece95ee2110ee3b03e40800c004744de79713ecfea4034027f74303b17f49080001c031efee4d00cc477e44b3fb02b8052b22743e05a403266004bf4d002000e49e10fefd44f703b4ebebb44b7bfc20006020b7b4ee4b4bf70fccfeff4421109a132b02bb13f3ebbc20006011ceee7ef7debb33eeeeefee6600eeb4885b1120004021bbb3007a15e0687f63e4e7e003e012e0137eb4770048ea05fe11fe477f2000a02374a01362a902ffbe13d104ca03e4fe4500054f4000e72044dc034b0664010140c4ad04dd02ee6014e02114107f43221f6043a904de242050ebb1001995ae28354f4be7c0444f9f006f1cbf6661664fe7eb400000010e101cdf56e28844ebeb050180482080062156f4eb7701a001802620b09f538fbe4bb4b7c03620a02043fb03eebc002120e08056462080773e374d77c0a677bf207084587760671a4904f72070f67f61502057d81646c077f6ff80502070c03767405020a242206bb205408840cab4002820c8829708743c1ac000e404000a60d8f73fe3aa3af3eb446038a107fee0b8eeffaf2a002033c7e7bb77275420203f60eeea3f33ea0a0030b4203acc06bce0387e60aa2a222220097241eefc0b6505240b80603e292ea009e4202a4e247bc029df71f7ea02530050bf092010bb2030fb2090ff37e30200550550553350b0009adf81ea2abd092030b1b4b7052050bf79aa2a7e0055d88030851600caa7742030b0eef86706a03a20a0f7eeaea2aabf0a05004eee74ef17b7fdbb40da3f33e3aa0a208332732031200040011f523b32379fe3aaeaeee7200acd357ffca079fd41333e33f3ebbec0201a19292020c051de291c59774f042000c02176209a206cc716c02b416041f72170a0e2032a80a2607d66405048622cc0ad409076820620907be002017420904103820be0690013204ea27b10c51680f005fc4340904f40300232212e42809ef7403d0154de60c0734f20800a1d41f7c0904720807d43a07a004e`,
        hex`080fff870478003c000000ff44444744b44447b4ef4444447704007447779401000510f7110077203004004bd54b2050742070742000bbbbaa2030bb2050442010744060bb3febe7bbbbee4464001900b01b10360001002080b7bb4400bb15bb20604420d0eb2010a01072103660204f776090eebe2000a050ba2060772030ebee4f600077e7444747203040d0ee222287004044f520004120a0010020a702a047e50020507420b0553f5500550542bbb32062001a40e0552200054a81002220fd000a207074203050203038213e00206014090080205520807720406f3020601f43ee474447582140802030a10e20301c6020e043104ec030747c6100c0d0be040000401500f880012010e0e0eeee0420bad14b1f008001a3607f2080ebef43eeee9f00c001c420a760ffe06123eeee4422dd30607177006220f0000840b28432123177a090a062203025202220e07720c000e320f016f720f0257b53aa60707720904f1750f73941ffa7777fff40805233ff01007f95ff01607f60b0740410434347120b1074205073337b20d04063092055b420204b2070742060740910409e0320300313c213e8504000475800454b20707420c01a122131772030017420507313c0103c20c0b2ff322020c0b43301e040603d90465120e0ff77b43a614861f76060f4ff20c0770a20b0f720c07f2030aa0220003f104c20f005003174ff20f005a030775a54000180ec030061dd300b00209020819d00a060900e8060309e0080f0047720f011770a20504440f007f720f00e5723e0a000a201ff20f00ec0f00620f009c04120f00c280260f00c0a20f00f4720107fba00c0c08a06603328203320f005a0f00eff20f00f7440f00d20f12c20c0d080c2e0e0a0f21460e07420f04d3a0350a0c0af45206081227f20f00647db720060e000f40bc07420f00760e4e0e2a0e4c0e2045936e0f103774065777680a6a08520f0070a0700b7c045744731c508c0825d000220504420b080712080ae25209017370420e0402874c000261060b04020606980b817dc1640b0a07a8d22df48a378440460a7ba5947c07840b001e0e0d72e3708c37920e0992074407920e82040a0798020e0a41020f0078079c10020b040094b1024284000833a20e0448646a0b920e01547a0a0476049b79c0b003a2c61997fe03a2030e4be80504b617fa440800120772461a0dceba01a74f8a04020b1e04a500500bfbb802060e0eb801b20005c21a06120c0b7d9bb9c5080e0000520004fbb14f71860f00455010044c00ba06140dc86a00b47bbb6780570c01201304ac1b42030a0a02060a51320f009ae00e3224b7d1220f0049d0b00204eb42022e0d0748031bfeec4014b2c213320f001b4bf40024f60728a70502090e021c31b20e0bb40124f408c8200ccb41c00203000c30e008012b401479f15c04c00ac2030dc0e7c2320400080dd`,
        hex`080fff870478003c00000057ffff770130f70a20f70800aa01707720f0017720807f2010ff4620507ff7020020d010007f21301b7f7f5e107fff60b03b206340001e203f9020a05c6040e01800a46020e04001503d3020e01fe027a020f001f720f0070203107f407060e00b114830e82020e0280850e9002070f720707048311e000a4a10f7a0517f20700b50400042008a20b0f72050f7281120702120f73220b07720a00d1077f720100c62048000c0a1f72030ea5120d080203d1008c2502070f7517f69320a62205038002cd72168220700010070a0306042857f9c717020005110e0d055820f0220107f20a001f00320f0043fe220f011b60208f5400213a2b2f700723a03b82183c20820705c317e327760a337a13e12a31200a0e2c663ff110c31090020703c323d51c0102020209171297020f0043f70bf0b1a7452000160700707304502a701fc2c132030666606000060440600285077762135022030f77533ca55b400d542f78051b5b407b0217fa060da303b1221540720a0b7507d074064077700b0ff2030504021e310ca11225007a420f74040702e005b001f007b3270f7ffe4008420200081660110221020006000b7227643ff20312581203007b6132070234044012041204723b7a010172356131060440140644210f060002420008071461f1042507020106001a220c066206080304080665800667b6646c11046440670750080202140617700bf01c101e420a01000d777b07020f00504202070b009b0fe00205004ff116230e020d4004840008060160066c3400b00602020110020809920e06060e000400020d00ee2406006002020a0903f502020c366062000541120701f2088480c81404040bbff7345bc202000a160e9002010e02077407084888818c36160200091644420f0030002c0031cde11208064060000317607a0518620a00070206060401d001e5146926000f0a001ed027f53072040888a2060408503f0e011601320f008008240a26659106040bf20e0012022f7a6006306409c302010f720407f080044e1426522447f0120f00de10420400460845f30660300db000021e00340500e9a51666044a913603240230c104220f00c772050dd42fa032020072080096056016422069b36f515e2362061a346642000e8022020f74014b7a0df0120403a141b050035772040b020e804e217c0343b35c084000044e04500e3c82e1080705d794060e022a3244045457f95c8074060e06680a50740031420d064a77000d67009300f2a00068060835f7ac47020202e2ac09620907f2020c0e4d0003120e02d68f720f00525870420e04ada7f20a0c8baa077b72aaf43489433af16a0c77f1d293d89f7604b4060b88ae180f8083e24a0d120e077733288b34a3d42e0307f204095500f20f71061692060104120c07740a06d32142400c45a20498098003a20d05381cbab20e00040a0c04060ab20f00f42b2801c20f00dc0eb21f740f00bb202083020907fea07205020401cad2a8081590b20807f1b0220b080ca054163c0aaa05afdcc20e0e151f78020f004967240c240d17eed60e120f00df7a0834020e04c46fb50a0e0ffd47a7f001b7b6d034050622128ba1e232010`,
        hex`080fbf870478003c0001307773777705000b20f0f0ff019016142070770100702010100020b0b81f3001202020f000ff20f0070781704100200060e0209001c01e1007be1d1033737707307eb00ffc20005f4033aaaaaa3333ff7a3300f00f00ff0f23000fab3020f003031000cb607d30ff37332222a2aa2272f440302060ff2070a32a22228a2040f020b070610020b040c0a3767a00aa2201005235ee20907c6d110500a7aa223a231e1033555520008070f000c70020004b332a20302220101410f020609dff401037a3aa1f00212075113e600020d0fe10334500a0f006bd10b13a205020e1be513323201077721d00ff83414081737733200023aaf7a0b10c0020a022c0b14810146030a031730022f000c21e52071200951020d25f52060020f00481725d1020f01f00711101409c21a0f0001f70b91120f009d90148a0f0067b33c0f00607656060f0047764800460e001c00f151028506a1201e0164005f020f00af020f0085e1020d0a0b0c95011f06a223fe0e9600020809b549d504840501dc020b00f20f00ba1120fbfc1010fc411c090b9a0043289712a610f3061f0202040704d50d23030730f10c370f7209060408452c21270077a4081f02090477377030d13f42020cf20f020b0444444771f7047740f0ffd20a701ad601a78127f200042446413a652ca23805e020e102050070320304120202047f73334779c20774432335f77f77f000f20520f1321d73743440100338323434449046e0040b2371f2020107720f003fd4401407477774033443a2100ff20c03473332146971012c112777621aa424239004156a941ad07409244226270071300733374f7b641403174242040690026c510337320506d007020b041005370342070403022409007c80169f7205120d07460003f4480005ca07020e07f44032060ff20c08a9e114f20d073200021605e0144157760b0772070443911200080a3307901030682474615f7ffe0518030ae3e600777372d00f00072f05020c0eb15830020b0777d607763022173c6014044311520e003201020a3105f12380006080a10f767081d422a17046036f6214044207f01ff06a0513f664307f0e10220c0ee030a75f01f200f44004074f12580e42000e332341e0120f0034fe612007f2000406000a0b43357005420e0004580f4051753a0b408bfa4111020900f40b520d580e5208000608283b5a0756074c0e540e020e640c068e6861545a0e57720607f00a072201f80a250a0a61f75889100a64a40d00020e040e061e79fe080f70c20e05a9020f8020012163b7120f003fc9760e87de0a0f80a20f00828001c62f000208b3365133f80b8e079e137be0b1805206040e0aa2aa2433a33b725df8b20502220a3c20b410aa03a60caa03a207080ca33e03b70e05a431382222050aa3337a01be620fb07aaaa7c0020f00937aaa7252a805b3380ab20e03520a0606c44220ce03b7560b00051c200aa6030b0a0cc2080006cc0eb37331d01330baa2ae20c0220404824c05b5d217f33a72aa2aa3a0a2080d5ff2015f020603040003a0ac2c03c0060404108803042013a3a803d1700fc05e06d04eb20e01b906092730021203d04c6c27f8ee95920f00cc0ee`,
        hex`080fff870478003c000000fdbb0100be0dd07e7777fdee01200e00e77707773a01007007000e000015202020a9e721302010002000002080007c20404c00eb00ee770758005707007020700e1500773710b5000300b020a0beff8210d0312201000e0001000db0590061105460200140dd2010e28c30b06c00b401204030bb77100d22011002a22c20e02090015020200720f008201020901320a0304190020b402030e060e84b10a1001f10e78d00de000e2c4080c160e0772c10eb200040907e1e50dd00707e70e73f11642000a0b0b741212000e0ee2a1158202046012060ebbb20007e206033ebde1b002080e7eb5400c2118a2000be21107e8c012080b631ee0f07007e702030e1012010e0513d0720300b00ee700a002030143e20c0407e9521bbe201eb118e011a40407060407e0702321300415295ee2090ee7932be100162420d71e05e2220709710fb0000620219e70132a090ed0763316a1062104f77e707b05e006060e07500a0362037017402380020b0703e400d04aa020243e020a06060cd51c11220f00b80c00020601a03cd4140803e012070ee1a415075094007e000222090412111ed3700401320e0b0613162026321750b2070de2000e707eb20501d070d210fe00780322020570068a13118038131db20b0e0e72060522141702070ce20eeb7417edf028dbe0a00d0d720b041402b02bb5841221301c0700d70205070204079bb0103c070ddd07ed72040f23f03be2020409004d07e0011772020c21382347bbd0420800344b4203081127b6084d40096400034633420a0de2020d00d2334207084a1124060eb43940a102020e051440b00e020402d40102d14c133604089446161200072e0502f004070d701dd01008a112a4240202060174020a0c4c060204070571020c04080e77e908223384253042040702030a131be4a4070eb40b0e7b600fa010d200045d0ca20eb420680302060ee2020a570a0210ee2054070042020bbc420308b210b2103803020c077e04a2050ee40b0be57101803be2040e5076245de20106021ebebee5020e06040e0402010ee20c0de20c010222520e01b072050eec0902040a05124491120b07720b06950dee1044090917ef032f8032c355ec1140081d79240600761449d1507601020b0e770ff128020b71440f0000e00dd8b1611d7202060603057273f03991220e0486e51e0026c23d0e124e0a0e079168e40337e77d70218209098310f4040136c10601020a019072050e2090029db20208080be20b05ba105a0908de72070babb401080122090bb9e20302a2222be2050c020708440b00950dbe03060e06022803077a440902135be205040e00721300b102070e8152080f7310b6062202080e18280625b201240831e2337002040ee88601040834084778042a1272080dde8821400742021706050ed47446001100903b717c04120804d44207002cf05dd200240801d0020606157a02184801020a0742060402320d04980b080014720f006423a8a0220f006d22620f008b74020f00b7c0180903ee0800520f00a0d20f00d007b0320905fe02000a94720207ee04020c820f007b8076050e720203fd0772730205040305eb066177d002090dcb0a225147020008071bcc0222080777220e077632780f006e7072720f0094fd4d0077e20f001db90721f10d7727707a0d0245d2c70773a452c7720f0034244040008203055e720f01e2d20100020f008202090d1702030eb1a608044205072008020003c00a03220e0780d4030209027132272ff002010a2590860402080472222d220005e2020607720807a9f100d222d7d0daa0dc0e0f9d4bf101a12020a00dda2f420c09f30404020da7770228fa27777e020f0003b12610d0739a020f005b9122a0200c2104011520410e72031df2042201007033a00390020304030`,
        hex`080fbf870478003c0001200bf6020044bb013000bbbbffffb4fbbfbbb00000b0ebeb4e1d00ff01c0bfbbfbffbebb0bbb0000eeeeddbe2010bbffbb20b0befb9dbb20000be04e204001d0be7bbbeb2030e4bb4e0e20b0dbfbff0720efb42100b04ecf04004b4467000190bebbdfeebeeebb4f20300eb0062010ebbb192021507500200082001fb0ee00b044405074007910de07204bbb4fb72050e400db00440130ee444240eb4e97bb7bb7e20000205021c0beae2020ebbb00210174050077f3774402002430e44e44eeffb4eebb7be7bbee0bd020505310b810e230bf8000fe7bfbe7be2020e074770000ec59005a3044e46040ee7e47c4e50020004020109e400361bbb4f7ee7eb74a0070040000fa0410bba0c1ebeeee4ee77fbefb0f4044000edd115476516451ee6700e40001407000bf74400000cc0c2610f0c777bebe230058011700e7bb882020280020100020305b011611b035bb3f310040107e7720909c00210b0b107f0148020f217761220b114e2070b0bfffe7013f0074202063cc082030a3302e300eb05f10b77e774e4101c10c2020e76cc13042300b00200044747801a42000603047dc012080e0402044264060e0442040b8210e20e0a021fe2050bb4ebbeb4044471d7e6020ffbffb5811e6326030ffbb44b04b04704774e377e72000ddc24020e4b07b47b47e77204055229a12eb81007d442020b4bb7e44744000d37777c002bfa24e6110ebbe13bb4e203060c0eb780241000800d61c00477720204ba0424ee47feebeebee4bbe0bd00397eb4e4420007420c060107b8a20100e2030448040a13001314bfbbebb8c01b0eb4474e7620111770073a6127b030ebb4c018220104720405002ea0103009d2277550e5f014e20007740007420204890028123052044f2132020772000d8e0505e11e130e40bdf10b0eb7f74777447477447a0013b11c162127b44b49f10df10aa0711ee2080d18222745e004b3e4222fbb7ebbb4e20106030c71111ccf3113f315d00004b47e7bbff20001e1120400cec148777bbeed5133101cb103e1144fc20402112704b47befffbecfe211f004ee42090c100745f5455e547b46011007514dbbb4eff0074778050d140ef555555b520604044bbd1742010de0240404c2000b4ed7c2010bd1140beeb7e443d00fe20601141bebb74e7ed13b7ee81132000bbd301bb0274047c20208110ee5ebb47b74304c1b0eb103d029d2022032050e0778420000201b0ec12202041124040e13fca005055e4ee3d230c331220007edd006050d116103b022040410020100210604022013821bebf2350b8247f01fe102050cc20500b205050bc012101205016207b4060e0201048a11060600322ee3806206044202099476030c4244bee3803cb160ed1e09e029e018080cc2080400e81005f01fe212051a0301c057e1240d904a00020a0cdcce6147044e0b605c021205020245f300cbbe4ef70e7eeee48104e44e050bd436004e0217f100b20200b2060e17720a01621df11ca1244e07498bb0120507f10cc80801020407e38800060807f100cc00cd204df130eab124e40446102a0302090d702257b68104720d08030e0a3035f018461102050e420a0410320209e10740c2090c0600e0b61027903bf10a080006336a01038085104dd1180308053203200830220103e10205120b0413220205f33a22090eb602220206022772090708305741e36c12383008211206070c144a00361362040a25160240c4c8b045020500b12152070a0240c270c0050e0334010b02f45204002ff20406010ff13207080643d0280034bb5772010b020c0e016cca000a95440408040402050470017c02ee0005eb5442050bbf6084080c5cce2275020007e082010eb4431043e0720603e417bb49e180031c104a005bf0020205e10551274b4728067ee203040a04474eec925e22010e0b90980402048c800b049eee139d8184080a01830bb0116166b07bf0b5216b04080fd997b1a4d007d00ee4e20701faafbdf1620ea0620b0190780166810e4a016a80988c01020373d704b2200670820207420e30460388702db29c736b761002070c5472020471e279d494211e4bb614be20260405e47604844be82049304b02000a05774e039e140449d0ea1010400e00236c01a7468593a42002119e44203eb0ea40362a1077e200080c83f28bb0ee5136174261320009d038059bbeb207088a105b61a006ae7e0192002205044557e2080b02030ee207000209046b602f0b49c08e410191c0e7009820233444002a0394000e001203004c020903346be081f0a800220404eb00f47ee7777910413467f033f0578fe18a605202040ee77742080f0be05570ca11547134b4e304b0c25176060e7ee3b0cfe198b2220508d449f5a4b478010bf23513b407300ebd4022040bb0b4b3f03049f4aa92a4bc310c10a40402e0b3f340020204b2720001b09a011dc482023042043eeb42020f6112012ff4bee25221c892220304e0ee07105172c4519706129a5082030a7120440eb8d17b422a34210bbe01b04e0e803eb48e042fc1a098c4487032020e0c022e22911ee74248c3c2010bb04e080be0020108932e17c6010871a2080471c2040ac404be44b2010ec09400c4813207e6c8d207b20308c0370a010e8331d7d0c01707b611c0be0ee8bbb40803ab47620c1112050fb9e20100eb07077a01ea2ee4b0fbefbff0b87122030d804c42b3a681abf21104ebebb680467020170e001`,
        hex`080fbf870478003c00013070fd770140f4ff0f700000ef0770770716000f0077f977214020504744f7ff0f7030201740415020604444041030423f007020f003124020402170742040ba7d00071310ff0007207000d420901730f020a0705f5044075b7000bf20f07020a00721106144a010ce104090e4804474a100624c10072020480061c07447410012b930f06800a9300f2421e29020309b0770882047ff20408280f06fffffff7f80304f4476017c63012070747007f0404101bc88012020044f07ff01800f2e041047777720704074014d1078b8200b0002004774777f20307fbf4474400470440110c05e200a30400020a01730bf204774506b0120d0a03009620020100020400f774074705b2080213e1040302577e04007200080a07428112060e860207b01ff307420700747474a2040774152073902a021473c00f1042040c392285040770770e504604077a40101d07077f00b77070832448e010142a130bf11849f0120004789228372623220327064602221a244413018337f7040622020d29c0020201f5090100721422050381300ed10ea224f77f7859322034ff0ff07f035122030449703ce01c07744076103205074f7517740704d01a01107e063ff351390e0427c0180118f110fa0039e304b5f4407747047fe40472b3218800230009e2004492010e0414110f24a0040e0110b13ff7f4404144020a0c174200047200032102020c05900fd110520531220122010744787044b7480005c2481208b10403060028020ac0060000474b4041a32fe7723774747747f07440813008500201077220220a2c0002022a48f13b414f040b123007f20207481002400b1034e0186525610f60377c020001e223c017220de5222337f77f374473d105501f0000047810751024333ea21ac100011a91300a63a10f00f7d702040040011744d0ffa0074ff77356231f4062442201074b8101200823403750006010c2000bf11404420308265a134fd121c87224e0044f40020b0da021d131e402244fff00f7e422163c410422340003c008a025e722040072030023e73073d11c3653f00d22566061f534570807004209083c6203070206041f47d205e534000c1202070449dc0282030ff1020014720f005002040c012080097e351113004cd364e21db21206040d0042090396520e03a44fd30444462510460b0bd420b03474090746023124d2770be4060b07440121c8220d01177205040708090742010fc1140e001070833205120e0cc317c03c0711f204460618111704090fd5520e0044130642151623300a101c0414bffba0320a2012070a2277211e0330463036c3800a36032112030203320302268c014d52100a0034b0740130d0863006378ff0385169a2014ff1318ffff15043f30940b99f4c533740003e0231b05c203730ff0c16744247f7407202444ce04260144d005a1a4032144be68904400ca23a6350700f0a0064025f087ff0f4f4404c0b410164000747e40150700b4747470e0e409f74a108035b4110242081d367f30806910604540150705200103581b2174137f772014ef0407c015e111bc27e8a231000820304711084b47074433031b20475a32602820344060000220104454326a3320509e16400660564046482050a0a67a26a126806077004710a02021b8a030406707db485f31090b00601914007f31a201bb5109000c2085001cb011a04774ff003f959e31271800e057a1684058b6016a10401824bb202000402b461720f009ff165e30812a5f552040c0c0082a189e101d0242222090f77f8300ffed11a818ec1a20e9a20070f77747404019470700f7525fc9702002c01770e0590020d040a0212000a03ade175b2a3e5874204020006ab73133075e38e02700205060c080ba26e021a05a1e08fe51c011806a4702c06a47995860922070bd19a36a4020014760228050a2348a5520d040c1a04b006009a04b222cf247a15420602009e251048475641200c0392a022050800ce15400090b2040a3dc20350d09a04a839a4646407130009da2aca128e0ad6b20701f4004f1364070407c70d3183860e00a2070510020407c20783b77204090e087381d39c03d4040409949533e3a3400f820f0504080df52f700b630401d883004ddc0e03d70c043`,
        hex`080fff870478003c000000357701800704007077019020009a1820071700f7ff20f0010120073628307b7720c0ffff20301f10bfaa7a77bb770713007f9e40b007000070340020107b6e6710f7f7ff0150bfbb2010fe6640a04473be77f77fd7e777f73810f74d0077b7b9bb4020013040447a2020b7bf7777bbbbbb7b0510b7fbbbbbe070a04474ee77e7777fb71b000150b7bebbfc7d004100a7aa7070aa448374beb20014003b003c002710befc7a006100704a4a74a0448420004010be5700015020203f0044ffa4aa4444447dbc7ba440002090eef900d400aa1e10ddc020004030fe7020007d00fa002744d7d4dddd2010f74020ebeeb3eebbc510201070a481114a0f44d444742000606020602801c82120a01080b0ee2020da41aa4a1b44f4c0307bb71b114020208117a7aa4a0021eb20814091c30045734010ebbf005f012431be6020ef370077a71f0034777e328001eb9811203077b780105b105e0410aa7ab77ee000ebfd014060b0022038127311fd712902bb8012c85112221007007e7b125f9277ff082010c3212010ffb01221a0201220100577e83107cc013e701f10a0112070204710bd92502001e02440332d00310017f7ff7fac00f7b010b6200323cf3a330070202040c00733867010f7301c0020905f030620309f333303070726001c0003e220103020409c000510300333833307270020901f300150200007f205003a0b101c00f70000730c7a401e30a33a5e002000ea5014007820007c300100aaaa3a770910e0085134104100c3135610333aa353aa3728101e1030204070bf2001000c101b1020104921591051113551fe2030a337033303000aa820103430490073484430203003f700003a40707737037034dd50202033e0307733181100710c921180207030200077004040fc508fe7ee7e374200160021000ae43c11b600702012222077e7eed1eea6615d012060331945403473ee7ea710850170303a1b02ac3a20606100d32000ee013073e133c0101a004010594533d3342de020303ee32030032070ee1087433e002721c9200031205007de2020ee0e30333f000e03b13020403513606133a37c30448f44e43e77c1211a009441ee3f3333733333e35d028f357420006020702010eeee33940087733303a6620212a0715100ee6fee4e74034f1033708e01203f004a00a07138906701037a0169009a60307040153303a4505601e78903a801606070d5319630d721e7150ea1123a20700321205110d7212a20003720f00b7e40100a40515642182d0320f0064f020330802020602032a0b70020001e10381140903040610704c0104300a32080c07081210d113130405f0320c000316200032120204720202200833a8200c320be1303200060e08100653020a0a0802101651020a00a226070aa2000e03020600020309a32133a33a221c030332051b8256042289d100041203000a04307205064113a2030772040777070aa0420500c1304803130772002602020102c05882062d11340123720300051b495372020308802c070a0b220207020b09b07bfee444e7433032a0003b4a205f0043020913e33d33303c64a70f733c0841f12110533a3a10ae90811432030403477a0930ee400148d030ae0b3fd104aee032fe0ee03e321107e200032000ce00220844a0e06451701802120013c8023c745d33ee07063406030f82040dd244a01d33eee7ee3a220307e20205a17c04703ac01d0b73eee704f21e333203430f8203457013f040070a7ee0ea00131e03046010031102673601570184426e8136035730040331014a521120813aa2e0880420020018027a2350970ab13601600e001a07469aa0016189d10e04020e0303020101a05409684e941863333c03636707f0609203081a31e17c026cc01761a20443f500304cb32e5200a4027e14680772020e80200c020b61580522070bf01801300a8ff86e62018773f20202448fff77f101619381b1739400807c0117323a0f8034707f73360164038189007115202de1803af32f3562d24ab570029a918a41350f7227fde8bab390720907fd3fb7f700321b0003683bf7b11f71400004c091cb7a0a31b042000e9bb238020207f955773b77ee23500eb9f7a310a4080aaa47752a02a7b003ca03ab7207040c00bf26510bee08a205ba0aa77708943200c007c77603b40005c300a03704a200c805b250b803b004c440445a4801bbb2040bf0b20307b20203d4a2000d4d44df4a00b605cfa1f2b77202070a0aa0a30a1aa008c181b40707e000abe1cdd57d4fdbc80acbee20bbb200d24be31640072201c404c7be9008040242335a10b7a20504140eb000c207c22e03cf7a08c49113e40a7c300200120602d1a102331e80b91347f3f1c80118bff7fe0ab7b2023dc1d6301aa4bb7be4202bbe32b323be720007424039d007799057ab77bdb0d00411be33d4d002012502bb86b82b260320100453e0f0080bea0b840c0166b`
    ]
    // ---------- fighter art ----------
    // LuizMelo's free packs (CC0), NightBorne (CreativeKind), Ronin (epuzohr, CC0) and the author's portraits; built by art/fighters.py.
    // Frames are MakeCode image buffers, LZSS-packed after their 2-byte size; FAX - 128 / FAY: where the feet are inside each frame.
    // FAN: per fighter and anim (idle, run, jump, fall, attack 1-4, hurt, death):
    // first frame, frame count, the frame that reaches furthest, its reach
    const FAX = hex`8c8c8c8e8a928ea8a68a8aaaaaa684a4a2a2908ca8979496948e989398c7c6919190aeadb0b4978f9ba88e8e8e9292928e9292918a888886878b948c8c8c8c93939388909486848b8e85849087939393928f95929ba09292a9a07f7f938b928c919fa1a19093bcb8a99abbb7b5948f8c8c8f8f92958b8b8b8b938c909090989b999aa49090909f9c9090969696969699968e909190848a8c8a9092928c94908fa0949ba08a8a8e908a8e`
    const FAY = hex`29262725251d263736272535364a2225252525290a292b2a2a292627413a3a1c1d234d383327252829072a28282626262a2a2a2a37323232262d232b2b29292421242b31312e292729401f28062b292a2d2e2a303b3836322a3443202b082a2829262525262a28282c2c3a393926072b2a2a34363527282828261637363c2327272f222e463f47513108262624202324263c3c2b2b042a292a2a2b2b28282a2a2a2a353b2a282a2a2a26`
    const FAN = hex`0003000e030302100601001206010012070402380b04024a0f040242ff0000001301000e14010008150301181803020f1b0100131b0100131c0403192004023c24040325ff000000280100112901000b2a0300102d03001330010010300100103104034c3504034dff000000ff0000003901000d3a0100123b04000d3f03000e42010013420100134304024147040244ff000000ff0000004b01000c4c0100314d0300145003010e5301000b5301000b5404021c58040243ff000000ff0000005c0100145d0100305e030213610302156401001164010011650403176904012fff000000ff0000006d01000d6e0100256f03000e720302156f03000e6f03000e7504003675040036ff000000ff0000007901000c7a01001a7b0300117e03010e8101000e8101000e8203023a8503023aff000000ff000000880100038901002d8a0300188d0300198a0300188a0300189004032b9004032bff000000ff00000094010014950100009603020b9903000b9c01000e9c01000e9d04022da1040328a5040336ff000000a901000fa901000f`
    // sizes for the game's buffers, allocated once at start (no allocation during play)
    const FMAXW = 111
    const FMAXH = 81
    const RAWMAX = 4448
    const DICTMAX = 3604
    const HEADY = hex`00010104050007170100`
    const HEADX = hex`0e171510130d08082207`
    const FR = [
        hex`7802bf87041a0029000190ffd90d0f5017b0ffdf17f002f0ffdbff0f0b40600f1770d08d77ff008f163066660f1770b7dd8808165066ff186080d78f8d081650f6178088ff1f880088668816002e005d705f8888f88f8818006817009b0600189099891850a39089c9981700180098170018909f99a5880100f61800d2c0891810ffb78f880901b1ff9f1810f97418e031209818b0e0eeee3120bf9899c99c88691870eedbee8e18109999180099696d661880d8fd1830f99f1800dd661860fed88d18200000e99018000801ff18308edd883fffff99f9880019001800fe3951eef888f8ff8098b1ff68413b018031e00e22218f11d83100b061c680dd8201015018000819807961f9e10829f204318059f208`,
        hex`10022294172694c790f70b8ce7f688e791049484971d46ff80b70060267cd7f630b10678b7142074e7f60f70d79e47086ce768e764d7f6144060e75ce71400c858e7a71454e70950c74f07996985064cd79994072b1648877827f62b6f661400004477997437409706883700f03c9738f71134e7f5e1`,
        hex`10028094071c3594e790e78ce7447588e70f1284c700831780d7f644007cd757000878b78f2774e70670e79e076ce768f70a8064e760e75ce7140058e7a72454e7064a50d7995007064ca76447fff1009048977807472744a7605b5740e70f003c8738f71134e7f5e1`,
        hex`fc015f87041900251af502f6146086a374f60f13d05a77407527000f8013e0a9c568270e70c93463778e248083f986140076778e2414103a8090403a07140057a79907f134b087f91410f399ff190524869999889905992e040614802e0514102e07c505f90f5c374e009999cc8969288b00ec054017ee7700ff280726177427001420de54078f980922070a2067ee5017dfde104e2764374c179100022749171420880f1014306050dd10444714300de78f13e0d00887084161990101e0f80ea0`,
        hex`70019f870412002518d552040fc014f0014065b574141016a714c080f931861410526775138888140066a71788988f4214695906e30790478f99f9d88d14605c471400dde78898699a061440ff99997f899999dfff9f69e4271c14306c079999ffab0520973d002f99ccff8f0477ee0337fb05021470de18077a1444971427862728770c10077ac6ee88d51614c072f601`,
        hex`28021f870422001d3ed5175709c5abf00808400f27408f2fa0d02c08002f90ddfd20b5dd3f4060044ce924105066f6c737164668684715805736801050f07b25e00410507022345247411446146f889802073a29309944006f88881070e304016fb907f2578e04bd06100071455a37941060c2149910909f1040746789ae72078c98095437ee3b270985801050de6407930010605c2709e0c0106c37541737374c27888d0850cc345d576c072040f6805188b94803f60f23463c5610d0e250ac56b0a114f368e7c1804dd7f80c80`,
        hex`88025f87042000268175fd9257524787fd8e476804ffc155f89155405a076e47ed0527c081075565ff1955758f70470850678898ff8347a168146013347b07141000146088a28f27988b47dd34143099c776992614409869b2777f37f8ef06136044630714406668665f171430061460048c474307067077292057074f006c978053276a076877146018116467de14900b66661801f66047f3045e175b07605d175c17d610052514006fffaa0620580706217111d32820878814304e97038d88e61887b8a55114f00ea11708d2418814f000cd0127e0970001d0f8a6070028e04ec0`,
        hex`0c063f870437003700671401f00849d11cc076a00d39f01639f0ff1d39f0096df11cf009fb0f1df008b0fd1dd00a28899f39f009bd4a977fe7c7f00943096a1cf0089f55f0099955f0099d091cf0019434671cf009f939f00890bb078df0078f0455f0001a7a9939f008ce06fdf0061507ab190769868851f101540a1c20270a37391cca79134af986986b09bb2ab659b19e1c809f391c70d9fd337a699aab3a0fd659d99d1c8080aaeec79edd994600be4704b1eef98399f96f1a1ce0e2298b6a730a9980b0e970108f0a1c30b4e9dd077b2a9901666df10050117f1a0e0856e0ee401c00001db0a2473930b72a1cc06569f44b1ce000286c1cb02cba1cb080b01cb04bf316e0e0001cf00867f326bb9311e410c0`,
        hex`0c063f870437003600671401f00849d11cc076a00d39f01639f0ff1d39f0096df11cf009fb0f1df008b0fd1dd00a28899f39f009bd4a977fe7c7f00943096a1cf0089f55f0099955f0099d091cf0019434671cf009f939f00890bb078df0078f485550b3781a7a996a471c30f61d90c4ce061c80661c901507ab196986000c0a33295191540a1c70a509ca89134a2df91c20f60fb6899e1c7042178500ea99d9d2199a57a92ad679d9799d1c703db1ee9edd9955005cbe271ce0f999f96f5a9f1c9000e2298b6a730a7000b0c970108f3ad60708b4e9dd077b5a066ee1d107676adfd96788f900bb6b1cd0809fc04908502190c05092f034d26cf22215281cf00a024ef324f04e831ce06af326be93a9e00d90`,
        hex`1c05bf87044100270001f00260ad0f0940f00d1360661460ff3a1460ff1450ffff0914f0002860d7660f0f3bd0004f60d0fdb614f000dd9914e0d0dd6240887f0000f6010000011410d39d0f13301440111410f909f2145060142029108f990080ff98f98f88980066ffdf0100101111211099893d8814206066ff1114002910f380880100141066ff0f11f50f140011147099f6ff007414102910881450ff0f601430ab11ff1480661430f11420985e3c30f61100111420891420ff9f8899666f1f11015a143099141009901400661430af31f3ff9f9f00997f0099d76606101420331400999979990741144033ffff9927007014a0291014d0291088990f14b05f93f90f88f814401178308d330611f89914700120937110001460802114c0422214b080214f4014f006523db010142029b01114f0061015a028483014f00466801014c0111310145050018014e0318013e00114f02c1063e00414f01751e00114f0175180869114e03d700885a114e03de0001490e9c13ba02990004dd2279029e0b894277029e0e1b4273000f6c41390`,
        hex`4c025f87041d00251bf535081bf53b25881bf5010814801b458d4276a117cdd11410f809b3601410100d261b5569864200c937d11b45140087880860051729100745140098e427000421d11460b71400f60f4029201b451400270014002910ff148012f040f01b7536070f02311b756b686df01b558999c458e0fe1b5531895000a2571b558998ce771b5555801480fe1b55901470ee1b455222a8f81b354e98001b158813820093e17d990c70`,
        hex`b8051f870434003516304bf5041cf007b478731cf008dd1cf02411dd71f008d123dd1d1cf0681cf0ff1cf0ffdd01101cf0134cb3e880f309fd9f1c2004f912802a99dece090900f0987c2a99690b8f881cc099d409b00a1c30090afafe18f61c40ddddf988888ec427698f98f509182b1c30eee7d3ddfd06081ca0f66f0f1ea810ffee33d95c0a38a03c081d0f3830f3d99dd90a2c281c007c974b1c20f03e93dd991c50e79f98098900d7703ef999d5f9f93a991c0069efa03003f5dd151b990100e99e996941063adae80a1c50c09b9ccb69dd6b0001e0090b1df0040d6b85cad2792a4b1ef009001ca09bea01e0368b`,
        hex`9c051f870433003616304bf5041cf007b478731cf008dd1cf02411dd71f008d123dd1d1cf0681cf0ff1cf0ffdd01101cf0130cb3e880f309fd9f1cd004e9c97a1ca0df9f0900f0987c2a9969081808fa4a1c4099d409b00a1c209417fadb290f1c30ddddf988886ec427698f981c40fff61c208feed3ddfd06081c602a3af61ea810ffee33d95c0a38607b4b1df03830f3d99dd90a2c281c30be4369f03e93dd991c509f7b9809d3a03ef999f9f93a75991c00691ca03003dd151b7d990100e99e9969063ada40e80a1c50c05b5eea052b1ef00699f12a0069fa010d2b33311e305dea5141d8f1091cf008003411`,
        hex`60111f87046f004a1e80711401f013091027f0084ff04a114ff01577f01336154ff01480770028f02b82e14ff01428f037e8644ff015015077f03b28f030e9d2c7f03a1128f03c1028f065551128f0641028f08d1128f0421128f03240410ab6b5fdfa07287027f00a28f01360270009f028f0060d7d00e30bc40a28f008684a00442d28904be0183a4f10a69669e1402a07989966e30de2a64fd02840ed00880ab74fd028500f32c74fc028500f1883d74fc0cc3a98f928e04fd0180e7c28f013f40ae99e9969ff2890b0a1e04f2028f0114f2099f0cd0df6090f28f00a800b98581bdd0d6891a1e001ff29002800ed2d731e28f0068e1e893ea56028e00128a0e10e9f80520f1a28f00630bd1bf89dda6ea81227f902cee50bf9ff9f3c8d28f00899ffc7ddd99d439f8b8928b0d09d47dd99ff28a051e0490c99210c47d9fdff9fa951e04f0009911308644128e0f07003ba7341fa01eeee7e0ee02870cae017ef91ea34e4df0000c8f91e0aeb6ef500d128707af009d01111d1412183eb27c01d1d5babeb27b040457b4cec0b966d9bc3ec0bc10119e10013ec28c001f00d28f045c9e04ced28f01ec9f0651110c9f057baf147a1f06501a1f03e156428f0361079f00e83e328f03579f0150051f00f4ce490f10c0051f010ede44ff00b51f0118de54ff00951f013aaea004ff00751f0139bfb0227f0127ae081fb0a27f00f29e000cffb0e27f010cde092fc1226e0`,
        hex`cc041f87043d00221965a2942ce5a0180413d0220613d01c06f04dd0f60c2770a024009044167c773c3414102c606750249899769780147027709414409c8780145006ae878c3498616927a0c40714e08c04e99e2d9718272014c0272099f03d077870dc041198b41439076e68ff150014303317380531c217bd179009604a2714309a01089fad5806f6d427c904f8f39d09036770173e33f9fff99f3416e4973399ffddd9f429001480e31400d09ddd996c9d513c209399dd04d9fd14a0749d005d17ffee71303e037237145b477ec80983f713f0bf09da49dfa7941450a489dd13f0011d13e014f0010d39d1140001d0d1dddded2218a32814f0033df00214f0151165f0181165f013caf02d4d0165f06310d143f11a3de01d1ff2000214f0161014f0001339`,
        hex`1c05621c15253875507514f05cf00f14f0251bd0ff2df8009df9c60627c014004df014d0fd0f8d20a8b70914d028520514702f789914f027ff2805c900e608d89809140004d899f98f1308607b1814708969055e08012050fc17f1041b05140069b1076f821747ee3393148034181410d9f407cef207ff88694e301400f3d9799d1450dc583e93dd997f05ca1410991460f90f0014c030033d003b008999e9ffcd05f090e7f9889814102d9988df991988411013a9dfdd0501141001a803ddf990006a0916a87507141045b180a90119011ed286186fd1ec0915d0ff86e927f60f97e22407abf20029b0ff40274814a0d857aba2fa68bfe20fe7f20d94c753e0a30114f07911c4f30114f052100014f05a`,
        hex`1c05621c15253875507514f05cf00f14f0251bd0ff2df8009df9c60627c014004df014d0fd0f8d20a8b70914d028520514702f789914f027ff2805c9103d8808b89809f00fe10504b8b999a5255a57e03eff2f0598001430d628fc07f1041b051410b1172319d7ee9399145099fb58ee99e1d9f407f2071e05c958eef9d9799d1450dc583e93dd997f05e214b0f90f001450a19099899979e95010f090f98898e96420ce2c89df9988411013a9dfddf80501141001a8ddf9ff0999006a0916a8751714608977ef291ee2b618226fd260151083d2c7180f97e2531010abe214b0d278d3e20fd3a2e7f228c7534ae0a30114f07911c4f30114f0521014f05a`,
        hex`ec071f87046500251c802c6014f03b0a14f0ff1014f00c061470427714d0f8050014e0f80514802760648027507890f966a214e0f614a03b40b4e06014e0801300663b0014b088270014b07406c84b0804a174166f3b0014a0808857986fff2cb1f1bd06ff14f002cd0f14a018f1a90627b0801803118f2226ce99143027a0144027a04a1430ff14d09f14904a27191410da8c908814109e991480f08f8e0c0719110014003d60bc06f81b9f19c403996f29009231f2091798df19d8136f2c016239e416ebd91d1440ff8e293033ffe798999914008f216ffff0270f00300d0749071014249c19a66e0933936f001410092920f6fe1b103399d9fdff9f09f710110d897833f9d99dd8141050843c00dd9914e0f999070980f80708b3d928a0ef6814c0605c27dc0029e0c80029e01f1119fa0000140001e014f002788014f0ff01e014f0ae127a00dcf0b57cf635`,
        hex`70065f87045200251cf503062ff5030213e0f614f0006e0727f01267877d953bf02721f627e0b31727e014e080c3770e785827f000d30727c0688614e08014104e3bc0886886f10460c0692d054827c014d09325f914d069456614c049ff69153bb09914108c90881410bb9c991480f08f887d05ffb19014003d604005f89f1440067c9241760898df99ff001400382900e6376815d99dff2b082a183c12081420989999fd141068018f6ffff00f9c28cd05111799950020280f80089ece051400097cb8319438d9fdff9f09b907b00d379038600014009f00d4889ef3dd9928201490f999098008e00514608448f028a0736714c0e0250109510229d0dc0029e071289de899f8080004ba14f0053de014f0a014f0ff967815d0bf190214f0b40114f021`,
        hex`78020094f74494f7ff94f7ff`,
        hex`90015f870431000a0c40dfbdb4a3ff8f1a37e0040830ef0830ee49ee463608f005de0800e635884e2037dfdd882635ddf8cb15c316a8088023040840990860990810f9f7ff99890810df8df8ffde7610dfddf8df0810d8dd9bfdffb027d8dd10208907994208209808300f0020200d07fce7370bc69c0830f6da232840db140850b998d0250850668698cf4696020830f6213717584900ef565f38415728380508a04758600850f6684108e00071560400`,
        hex`5804bf87042e0029000150ff790001a018d0f0ffff0f17903fe0ffeeeeee0e1f0001006218a0ee0110181031a0d0ed1880cd661880dded330048408608567670ffef1820f0182068186069f055004710f05f2066083250cf20f2ffe018208f208088e6186022e2a700185000880626184022228e101860601870d7c03818f00fd770a580fff2ffc20031006f6666f6ff17802ff31800ff32efce9e69696666ed06ec60dffd4500deddee3fce6e6996999919001850efddddedee0400cd6e99df66666696661850fdd15a186069190099061850de18a01b96067830dfed480061001820f1991b0090405f00dd0de0dd8fedddce6e7600900091500f1f202202d0dd90007800c7a175221810ed080169ffbb18e0ffdedd0000b0bbbbbbaa18b00018000d1820ff18b0e0a3dddd390118e02c12dd18300f2818902d124930fb1860201700187058820118e04900ffbf18d000183051fb61005f60a532dec210ff189000d4321830220118f0136d01060018909050850e1810fb18800830f000191068b56683f3048818f005806818f006062049f00518f00631f003481349f01d801810`,
        hex`28049f87042c002b00f71501e0ee80002718a0b5515a76e88618402a36063c00d718408f06000800b70137638f86d106009718406686a9521320ff00075f50ff021400a790774000d7d12618f0134837477000e70f00a70220316f570600a718270007971200b745fe18076ebe0201170077ee0087936906006718606930001877de2a1860990913000077ee004778205a0087000067f60f009700008710baa4006718c00067fb18b00057f7038018a0004718e000679f06329500f70ffb4200f71dbf00f7059f0418f00a00e7fb00f70565fb00f7086600d7383566686ef60501889ff60631f007763231e04a0062f00f01e7`,
        hex`40045f87042d002a00f7160000c7a1ee0007595618a0e846f000c7ee4a00876f00f70668009718a08000d7ae1722668888e452ff00770f32b8036800a7bf6780660097d7e71018e000e7d67000e70f00b720010037410f00a718270007851200b7fe18072200076918979102005796a7020087adeee86696991877de186096096632000087ee00470f131800006711000057c4120087000087baa400670418c00067fb18b00057f70318a00047a018e000679f06329500f70ffb00f71dbf8a00f705fb00f705fb00a718e000e7fb0a00f71db000f708889ff61dff5249e04af70404301349f01c001810`,
        hex`50035f870423002ac8f2046072f30394f7102ff005602ff004065ef0284e96068017f00318f002a24618f017613705e8c0c70f52c4768f181005a8ee2f2088479079e3ed07bd12feff8f682f80bbf0ed1850bbff68de85ff37ddede01840fb6fa58043179cb7161800bb6f0fb4801820dd421820ff0895180047171810fbeea795e2eb02de18300f2f001d78dda2182000181035081471de18100c46cc130f8847002b6123130ee423076f8868c087600008211830c087022041bb0e1618f00a0f430a061800565690f087ae0318306788dff007184000087637f06718000e0362d877362418e04a9e16ee18f004d0921018e00018f003`,
        hex`a8022787041c002701e0600bf70587f3024a3d960f18f0052f7ab0fe0088092033300f18c05853efff5616187098d103d1400120cefe14026010808b0606d820ed18504d121800683cf0405d27eeedcefe4e054827228956ef7026180019206f8a561820c9dd183068056ff2621820edcea16e18c05d0717001800b61820061018f0069973bf01181066c71219978e0002180000f037176018104d25613730a7408706162218a0e826c2a867520dda9800487718b01857480718b0485748b030770019f2046e0618f01c17f004`,
        hex`14031f8704270026c1b2971001e04568e8f201088ef30929e329e06683f314c188291093e3a80515e014f015b0ff010613e0c80514f0128f1546b1da221253182760de027d31e3ff1a1727101460cca3070120cefe13004f40ffed3414607965ff1528eeed14004b03923d57ef242714006f53671420ddeabf06ff6777f21420edce6e03666677630508130014104f032564004b0214001310e4786200f402172813400014305b48b087070714f008c08767587b0122f3520d5b603703d0470de4628113422b03fd370797406133c8370d95910166ac17c2f200e60614f00588c513f000`,
        hex`30045f87042600369d650f00f700061cf012feef49061ce0b15135161bb0c04b511c7056e335115480cc168888f01c0423311c10516688688888f01c1000414b172c618f8886885d88cc5122ff0f6f50ff1c2008e701f4a6e420ff1c40e0861ce0cd76865b17fff244171c401b601c00f2d6b72290f61c4008ec8622f33ec901eeec9669ff2558f09685dd8502ec96026957f4761c20de861c1099f99241f8661c6029176900bb21fc861b001c30f6400087981870000060271c100477db071c3062073413c2b446d128ec995520ded42337601623001cd02747de2606d52b271cf0052f271cf0054233270d1a271ce087331cf00abd1c30e8e1001cf016a532be1c2060888828d995f9421c20608002081c80f14977eebbbb02048808801cb06039371c1052006fa02a4a0dfb0a0ac188c3a049763710dfd09165ff6f01081cb091d63db61bf006`,
        hex`f0051aa81241c2d2d0ee631601f008e03317ffff0e23f00cf02400620623b01e06c3f2fffe005616fd3058360229d3228c102450531723e024105c5428184723e068640d24506f23d09463cc4810d0368f6822902380d0de1e2470660800082390f16726160ebf370f6686900723400b257062010d24506c2424f0126ac02953fb50cc57052023d0deb7064231d3b09c77d02031ee24c08c40375132ffc417bf47089d96cba7a402decb176a1384548c1000d78724107707d727dea5e3772440e3870a24e0de24a09624a0fb779030fb37846ca0078822fc1307786de01321dd8013581cf309d5171f08aab240e3d511ff03bffb25f007052806e801e0d50161350292f00bdeee17d617b7f00b24f012ed15b6000424f00b11366f21e7f49a2616350624f02d43ddee1b1324001fe81b930d94260368686bf0095f04eee7b3e12b5849f009010d37f80474f81380f8128cf81c98e8`,
        hex`e8091f87044f003ae121fbd6afc22a20f0ad2020f06f0220f08b0020f03021f2ad0020f0840d8a20f023359a20f00c40c004eb20f00e01dd1ff008884820f00d41f00d380542f00b48150062f00c41f007eb7520f007eb4841d042e020f00d5805f10ec3f02f82f00eedee82f00eee20f00e02a2f02bd065f1035f7dc601630c1ff004371c71ff730d20d01b77ddefee110739ce20f0085b07ff32cf41c04b77f71fdded5c07ce9effbf4dbb01108b88d1392060ef201077edce6e2040bb6688011095864b6cde2040992030b50d86878888686b8c60106a2c1f10fb402020790dc3630029721ceb2cf60d0e4484b2207096b208d2f3031f116ed0083c747d21e000609969534941f0050799f6bfb28982e0e33c248c41e002bc2cbbd54821e00202dd2c051964f208302101350920f02521306f864ffc03c45203fb6fbe0183c0a44ce67bc10141e0a0c4b282fc012683e02162e00e2ef50d0d0220f00dee8ef50d40d0`,
        hex`a8091f87044d003ae121fbd6afc22a20f0ad2020f06f0220f08b0020f03021f2ad0220f0adffbcfa04359a20f00c40c004eb20f00e21dd1ff008884820f00d41f00ddf20f00f62f00608ba7582f02c61f010ed21f0072b4962f00e25f12db9d004f11120f02b00edeea2f00eee22a2f00eed89f2005f7d1b1c0e1ff0051c10b20400ee20d01b77ddef2f08dd91ce20f0077d003c07ce41c04b771f5e20309effbfbb01100b003a75862060ef2010edce6e2040abbb881f10684b7cde204099fc2020fd0a688688880860406b6c80206a2c1f0004091e0088f09d18f128721ceb2cf6ff3e10a7d02030cd96b208ff6f2d2e20e00e6ef2d018f686829dce609969f64cc49d41e099f6c10021f008edcb2c00428004e2a30ce32920f02721201559a6e211ee634af65941e00e4120751941e0cc9d3c41306f866f9c62e0ff6f20a001632062e0436222006820f00126930020f0022683071a01e066d3`,
        hex`a802bf87042a001c0001802269220e9010e0201000800610b0db886610b0686010900280ab680010b00610b08810b080da10a02210f01f8668b090f2ffbb6f661090bbfbff1090b06a1000ff0d500e0f00bbff1060afe00000bf1f100f1040eef70e60bf1f60e0eeeeeed3ecf90e001f40ee1010f6ffbc3e10104000edec660f002f7c3d50101066f66f660610407fd0deee966966661000da5030dd100099991080ddedf210006910d0be50deddddee71603f00fd501f00ed0ef0ae7099dd01001040666610700f0166da1020d0101000f0101000603e10f001f0dfddddfdc000b100861020ffff2100101071304a00dfbfddeddefd226f6f30ffaa1010de3300001060ed10100d9e1060dfede0dd10906e00d00e1070f0efee85101000215087b2`,
        hex`9802bf870429001d00a9f21d68d810b06b0310a0880610a082682c40b038b3208210f00c2210f00d98c255f098f25f2298c22298a2ff3f010a98b20298f21d069892991298923812889892184398d206886210f00598320da6a842000698624f31069842fe54bd0798f20cfd98c2fd98c2fd98f215`,
        hex`9c021f8704210023c6f202ddf20121430466e300e3062cf3063be084e37ff300f9333814e013e04fe0b0fb8f4f2097c29414b09b326fbc970e9f02b9b7ee01de8302cdb737021400f2361a729b32890fda87cc01ecff0606983212ec40621214e08036995650309b02061178e0c416140020273062b2020e909978291034720212dd6f66961480062612d0dd7b1814f00b78102c07f312025482dd6422b72258721420fc227d47080621c915103306df70ab1014302f71006ca294461490`,
        hex`9810df87046a004d13b01101750001f0121028f0151111114ff0132828004ff01579f0121028f0151128204ff01104012028f0371128304ff010294028f02877e02af2f0111028f01f1127f015119ef01279e00428e051f0131028f02279e077e028e04fe02801b028f03079f0141128f0251128f01d9fe04479e028f0151128f01c9fe079f0106828f006182be828f0169ff002d10d01e828f00384058041d83ff1032800c7f0122b060af901c5f001d063ff0de9b828f0032536f00f2890e456f2052810ff28f00deb3900303302276060502863e123375000205c323aa803f2033a1708776f28f007d03067f0004a5852f2009c474f4028a07ae261174f30008a2828e06d40cb07490c7760283051e289f0f327ec1cec4f3028f0050a28ee02b31cec102928f00f2909592e24e5337d522800ed5109910d6628f00adec900a02820d53828e0536d28f03cdd28900604ecf5070b11e0822da91914f60b581fe0410228f0340028607e10e80328f00fcc0028d0610128a0f742261028f014001028f013005d0405d72890ed51fc14f1d018913480010121e32880c38528f000678128f00de75b010e91aa7ee75b6c28a0cef70462e668f6010062f602284051e0b1e6cff70a08eb65f60d13104428f02879e01028c051e057eb1029e00076d7a9f70606dbd1f70e0fd001f001b4da28e020b7f70879e0afe028f01779f0130128f01779f014010028f01629f01017e29ef00928f01879f01107e3004ff00951f01307ea4ff00528f01879f01380fa086ef41180d1fa1649fb2761fc2cd9eca1fd242ae05aff1410009bf005`,
        hex`94071f870445003820129fa2abc2801ce0ada41cf02455b00cb31cf00a8df02620541cf00cfef026221cf03f2053f1450271f0253419f22670f14400e1f15df20f1cd0879908fbf5015768c1f608dd1cd0da051c80e0e6801c706fe01cf00a608abaf609c5801ce0fd01df0ae771801ce071d042e778481c900056b6b804fe7a62964935456a405b39e008853ae4b41e65f01cc09e453750ddcbcdff1a1ade0d53b095cacdfe683740f79a4106ee1c00cefe3740701ce06c1a89004dc2df1fdd9f0a081c104a161cc0ef67068906a40aba16088ca00e061c60991cc01a10aa1038400055b01a211e166f8095acb43014ddc549101c603da0fa391c50661cf0111f9da43c01662a1772d071201c0036178ee01c3010c6701ce0867a1ce0f04a421ce0158420a9e01cb0fbad1b4054f01e005480`,
        hex`78071f870444003320129fa2abc2801ce0ada41cf02455b00cb31cf00a8df02620081cf016fee01af15d2071f02953f127a8f140fff00d1afdf15c22e1f127f20f1cd087891cf00214576855f008dd1cf019681ca0e2d61cf00a60609aa0c6d995c580d4e6fddf69a750a9c03c971c6071e0801ce00d5b978a1cf019dd78618ff4171ce0ca4a689052e13a45b76a1ce0f01cf00437700f20f8c17105311b37806470d09f15c346c03690e23a9d0acf461cc07706dede00db3666b2ea2ac606e706e8061ce06d0006e206ec96d216b4bcf20a1c30df26c01cb0f61a72001c7012c283060e002160380776e9dc3926009f720b1cf01300019dcd3cfaf2041c8039e0760c1c20a16b001ce07f071cf001f63c1a101cf0014211a01a001c00a9e01c10d278ddadbd9354e01df00901ed0d90`,
        hex`6c051f8704450027e8811d34abd20814f0f92ca114f03b2014f0ae877841f9005ac9949a4614f03be014f00d063c508c70682014703876fa73ea7514600d168614f00b4c5666b360de0d27a025370df533418f1400244a2f0494498a50dd562812073a6f00513b30ff14c02d25778a02c118dd14507055061945051340c5474ae814eca9090fa9691450660e15429c44ef14404125b859b619ee140040b619b48914409909b0693f1a9f282084ac89e21a6f3c1514f001bc89634a0f00b899b9000401c7603446031b71d2b83a088e08a7ab143066ba76705bf4507566050014e00e586251801480fe660a60`,
        hex`3c031f8704290025c5f201ae32a3b22014f00deae214e0f2d213f001223ae00100656827f00082ae0314d0800614f003404fc0192376e063e0605398b58814b0492fb00014d0ffe80414d0fdbf02096077504962f0060814d019030a02063b90dfdd2d232f9814102213d0515047061400270026433fa952fd2720800932dc226c124d130c529906e0026632a988ff26002b07ec66750385671a6212de680399f9680359524d108014004c0314604d03ee121410b160ef0c1500dc059099c53014e01968d6121065590c634f00d7320f289814502498050014606090002018f5429c33143091de143090131210061828149000021420dd1460e7648281a251`,
        hex`18045f8704340028c7f2051185f301c3110114c09602140094e311112816e3141042e3113dc08014f0063d205014e070570720a212113d50ee67146067111470356714103d40e00ed14609ff14f0084f30e0880714405120b34740ab22144062203b5014001520e0740643cefed2221460b10114400014400b21d214206ef91214503b0280262d661460ffff2107de94361440c42112d806ed1410c7024442ddff21ef3b001400ea221440fd5b12e8076418071440df7c121c2296661460a71fdded19000c0090144010ffffddefdd0df0ffd3340309fa62ff6422dd3f0500fe629bf1ff2223fd0d7b11f2421180e3485110f652b7411420fa4214600d406520fe3281e28d1014f06701f03d0114f0160079f03eddf013`,
        hex`28040787042c0007f354fed618e0feb651ef40061840fee60e18e0ed1870a050a54c05cf26d1462a76ef1890ff588f802e377136ff0693720f5f3069f018b0fe16ee2f606686125354ce2618800818f011ee8e70887807121870ee950247478818b01702d5002830241840e826eccb066618007817c84667c9013000694902058822feaa2412ecd5220048c7df180096147a321867ef5e002f1800610018807c29123802d3e09699696150547f52e4020f0a009930a0fe180070cf066a009e161880d1dd0dcf1634f4056e86f08b00d10dcf16b61606c781202fb606cf1605549fe6318080cfe62804cff60031404865185062306f1018507349fa1218e000e31131207903086045b636b942fb510418f00dce4600410366861850e534277618503fe68e4712e9f62d00a0f61f18f01d00d012`,
        hex`d4005f87043300070b30020430452004f00df004100e110450009996e41a010400ef22010c200df0fff7df0dd09400ddfeff0e05ed3e06ed09058a050420b7101915aa73040eb310d02a01b004300d4bb0dbc800dbb7000450bbe01449dbe4045b15bb2d01af138804600477137b4308`,
        hex`d802bf87041e002a0001f0020fb50001f003c018f005b00b18f004f36a11d0080730cb17c0800847905a18e0bc47d088881920fb2fd03a1830d047d0b8ff8f5f20be00bb10f818808b68f60710bd761700cdc846908866065f20ef10119cdd7570b88888fd691800e00bd1d1cdecedcf120060061820eb96e8ff69660010fe1fddddb7ed6e691200966947206bff6686668e00dcfb1cba170066131066880918108fffcef8868ccecdffd1dfcc6c8f666648108668fe1810c811ecccecd8bedfdbcdcc669818306698fd061800cddd11cdd68d3ffb1dcc6c866618004910fb99f90401c111ce8ecfbf8dbbedfb8688184098ff99688e8b88f899eeff8eefedbbfe969866fd681830909969d8b188ffe8ded1ddcebef686e78869694900eb20999986ff8188d8ccccccbc8b9f8d866869684810493099fe9000cccdbcbbcddc96f768966918508096690fff88c8888c8fd8d1cc9f6e89998669d800012099ff990680b8886866085fd1cdcc86699000683541ff996600b8988e6908c710ddcc8e00120165419866f700806f0e10d0d16e88aa4700dc664198211086c71111bf6e896866f6dd9651869a89619df000f6d66f0217e26901f60820`,
        hex`600222481c282ad05a4b01e0be14f0013fcc40ad5b14e03bc0045ca6ec4ff014fc0d90d3f6ff4f30238c80073cc00bc01f7ce42aaa2c1b7c9d07b52abb10f9dd170c143cb88be99e66ff0f00e0bfd1ddec6efd69103cb8688668e608ff10bdcfddcdfc6669fcbc071400f88fc8f688deffccfb1fddcd966666d76086981410de080c8ecddffe1dcd6e9814006688eb06008b0bdd590bb8dfd1f3cc86e807a407f6008818ffcdd1ee68d8bedfecf9f61410fc1be88b888899ff8e9ed6bf8cf89698fc430c3f076888818888dcffd1c1cdebff898866d8f70b7a0bf40be9cdf40bbbcee79c8866db1b2f17968088ffcccceceedfc1dc86e369991400b517ec0b8ccef82dc8ec0b689814006974373308936696e80b070069e70be41bf67632089886cb0b8c8f68e30b5ee04bf8966e065b1d69710c71dc5c27dc2b692a688969db0b5c9961d13a8666ffd7eb86d30b`,
        hex`600222481c282af0002b1b2cfc14bd3cc0dd4bb001e04fc0d53b3bf013d03b9ef00d60ebf6668a200b237c809b984b66090800fe1f5c8a278822261d0b1b7c883886f90a8a10171cfc143ccb078898660fd1fbdf1eddcd6e69104cf866ff8668e9d9cdbb1ce1f80f0cbc0714109fc86666eedfc8b1bfc16d0b0c60867d98084c0dcdc9fcdb072cdf60668806009007ddd13fedd9edbfd19c031ca407fdf61400ced1ee681fc1cfcbec6f88fc07fc1be88bff8888998eeecfbd86f81300fb0b3f0768888188881fdcd1dddeb89110f70b7a0bfef42bcdeccdedcb9998e99619182f1796f01bccecfbe7cc6d99ef2bb517f90f88ff88ec8c6688c1ec8638ed07eb0b742780889bc508000cf23d1068e43b1109886806d1e7cdfc89e31be05bff86680f0f001dec880cdf3b26014507c5984202e1db00db0bc0a1d0690198d74b9791101c`,
        hex`ec029f870425002611fc0214f05fbc850e14f000fcc3b0528c14e0acecbca461dc14f005be14c05618bb14f000d0e614f001c00b8c01dcacb866d0f10f5509cb007b7c8b681f0ff6470ace0dd57c8b8868db97cfd101a008cc1450821bbbbece08ddddecce0c6340b9ee760beecfdc1400cdccedfd0fb42c80f8b6cd11cc77efcddc1400dcecff4f0c7e8b1096dd1dcc9e880c0cead50866ac0c08140089ddcd7fffdcffd6cccced7b08faa80c888c00dc1dfcb1db7f8666d8cc66e69814007c29001400d16ced0b903f1cf7e88866d317b9808b88bfd16e8f010096060998fb69969217f8889888b1d3e8663b08ac280f181868d80f8188f8e8b70b29006d081a2c3f999681888ff8012d1309fb68ce472c690888f8683d660d21669996ce5538c6081d6f944760ef0d883ca4b7453811f6eef100b20d29f0006617f20150c0`,
        hex`ec025f870425002612a0f037302214f04bfc14c0124c01e0efe0fc0214f03a20b218a1dc1480f578e15c9848269a48e3f00b3130194b931806b0036e232b68660f7b5cebf81420f39c897507d54c8b88f9b1ffdbddddc166889668f96614404a0bfedbcc8c66a7866886850c6320bf450bfc7f8e6f66998868881400feb41c80f8efddc1ec8b8d88010098687900c50b6e0086efdd11ce9b1300898886f85907ac0c140088ddb1bf81ff8699889688986608faa80c98b300dc1de6bdec7f66896889886686a40cfe2900d088dcdde9ed3b9f68969668692700d317fbff8083d8c1f8cf9068f5669c7c695b00618e8600e79966997208803c68d8811f88669e660026107409f720ff99b681888ff88600f83d004e103d40008868f806780b018a2cbd4c0900f8f666810014e8846c14703d70da817c5cfc0729e00050c0`,
        hex`ec029f870425002611fc0214f05fbc2214f001fc83cc522c14f00f8814f00873cc9214f006bb14c02919bbc7cc1b1a0b3cda281480b099d00f6117a5073e1450808b68180f2c1aca07de8e5c8e8868dbba08dd6daf896966966530bf740cb81fcf1dc1dc68121c1440760b9deee30b6e66983d00b42c807ff8bfcdd1dce86f8f0bf1680a0c4f0c911b96dd1dcc179e66868608881410ed00b500ffddc1bfdc6f966668e9862800a80c887900dd1dfc7fb1ce66668968995020fe291088d8d1fcbd0868baf10868ba2c9989883c00d12f6e8f01909c006914003c289fe88888e18897109d0099fc14001818d881886f8ef6fa973766893099b688888fe968e810362988472c69088829f81400539199a5196f94a714e8224538f616f200141029e066eef20150c0`,
        hex`d80244482c46fc18d046fc18ff9b01e0bb47f01c45b047f005ff18f005473063ecb818f001224818f818704baca610cd0c713407fe1720b83b0800c1cd6ffc692ceb2b860080f8ff8f7f88c80f00d1dc98703bfe4b1c999900b888998f9e4700d16c96991830c21799fff680b8e668ff08fb5fd18d66668e1850681407ff88f86f6bf6b01ebde76f8f88b81b9f4b690b88ffecce68e6fe1e6999f36866bb17004c698088cc7fccdcdce8bd6f88000c799818007727998980883109bfebed9d88868877100ffe563769f68088d1ddb11fbf8e61899646001800a630f7f98f881800f1ff9f61fc6c1818509989bbd06888ff1111cd669f618668f366868f0cbe408bb88088ffe899991100d09688da661809be30890e4c01e8fe45016502690f090501e93788641147bcde085a1817305f3008c51047f6d9089c10cd1d354198dd2067b8d888e4208f61663909320d8871c86009b53850d8`,
        hex`20039787042148fc04bb420018f019c0690b5ffc0577fc05bd17f004d0bba6fc1c9dbca6f016686f06a62077ec68c996a67048bc091800a6dab886c8600cbe6c487c88c81b4740cc68f8e72b47101e0b88968cccbc7fdbd111d1ccccce486cff98cfccf6c68eccfb571eddcc380c1d482c984700ff98d811cccc8ccdbfdbc1cc0100edcf482c880bfe5f00cd1dd16dd88cd89fcddceceecea80cec27f8ff008988c1c1e66f1f7fcc89ee8e6966f6d03bff6869f888898868e6efcc6dcff9ac088888e8fe485cf9889188c81ccd5fcd1ed19988010098487cff8c88cdcccc8811dde7668898b200486c6988c87fcdcc8c981fd3fe4c08bc8628314089c886cd4b0cddcb6c88170c991800484c8f68ff6699c8cc88d88c86c7686668a80c485c870c66cc7f8838c9cd688866a82cfe4940b96069668e8e88e388d12f0c7810486cd08866ffef0c8808106186689996540096510f803e0c0a10cd6d967a009668b081666fdf22b81800a80cb17189668fcd6c662ca83c1ae266dd44f20466a81c`,
        hex`20039787042148fc04bb420018f019c0690b5ffc0577fc05bd17f004d0bba6fc1c9dbca6f016686f06a62077ec68c996a67048bc091800a6dab886c8600cbe6c487c88c81b4740cc68f8e72b47101e0b88968cccbc7fdbd111d1ccccce486cff98cfccf6c68eccfb571eddcc380c1d482c984700ff98d811cccc8ccdbfdbc1cc0100edcf482c880bfe5f00cd1dd16dd88cd89fcddceceecea80cec27f8ff008988c1c1e66f1f7fcc89ee8e6966f6d03bff6869f888898868e6efcc6dcff9ac088888e8fe485cf9889188c81ccd5fcd1ed19988010098487cff8c88cdcccc8811dde7668898b200486c6988c87fcdcc8c981fd3fe4c08bc8628314089c886cd4b0cddcb6c88170c991800484c8f68ff6699c8cc88d88c86c7686668a80c485c870c66cc7f8838c9cd688866a82cfe4940b96069668e8e88e388d12f0c7810486cd08866ffef0c8808106186689996540096510f803e0c0a10cd6d967a009668b081666fdf22b81800a80cb17189668fcd6c662ca83c1ae266dd44f20466a81c`,
        hex`200327870421482c2fec0b2ffc18894ba001e0e88b01e05ff006a6fc05fecff005bb9ced0cbef013686f06a62c77ec69a1965f7048bcda17512191488c865c600c8e3ccddce8487c8bc81b7700fb0b1700ccecd1e72bfe484c88968ccdfb1ddd9fc1ceccedd6485ca01b66dfe68eeebfd11009dc9cf6483c9800d807d811cccc2f8ceedfcdd70b6d880b483cfeeb08cc1dd1bddefbdcefccdcecfe485c89f800ff88c8cdc1e6661feccfe8eeee69f007484c9888ff688868e6ee6d1ee1eb6f6f120869487c8188c8ff1ccd8d11cd998888fc2f0c487c8c88cdccee119fd1de6688981800485c96fff988cbcdcc0111c1e5cee61b66481031306989ccdbb81d1204cd6c18006889bc1800d4478f68f60bd503d0cfec866866901c486c98ff7b0fb07802cd6e8866902c7e49406680f603fc0b320a8f9e8999964b00485c18001f6dbddf119186a90086f99651df0fd066cdce0a10cd86df88986669ceb071688c3db8102289008898780c187006248066d81880b84887ec18d0`,
        hex`7009bf8704560037000100106d0001f00810011cf00811111cf00a69011cf00839c0800950c0061c00cc39301ce06d0f1c0039b080081b000f09206c0e1c0039201ce0c7106d0c1c0039201ce0d06de8700039201ca00b1c209d0610351139c0881c40d1911c0039c0ad885440ddec1c50111cd0d0d3dd8c1c0039b0801c40d1cdf5fe1c60111cb010ddcc6e2e1c60b0df0e1c40001c00370037dc6c097060dede1c7037103bcc66a87080b8088b201c20bfddddcced66066e70c8f98837101c10cfd0dccddcdbfe961c90680836008808da1c00d137006f861c808069fe1c00f88f08c011cfd13fccdcfe669906de803810ffbbf6ffdcd1cfdddc9fec6f96c60d1c40123180ff888b686619cdcbcddfee666696d61c906008ff88b8888866c6fc9b97ff6f66010001c36084000b7b889b1c0038ddff660120ed068b508668c1108b8689df9688d8bfff1cb06698fd091c006b9666cf88ebbbfb691cb06089691c00867ff8c6cc8c88bc891c20fe136260969806008889ffc9dcc101808c8998dc37002f826689983101c8dc3f1c0000eb968837101c70ff989988f988881ccdcd0dce10996937001c709099bf699696d8c1dce33169fb86001c8080999966d873ddcd2b839f829999964723041ce05530061ca0d7921cd00f63aa2049861cf004dd21891cf004dd218627c4461c8090061cc0b8a31cf088001cf00d45011cf0ae101cf050e9e51cf023101cf04115001cf05e101cf025001cf00a6d91abe7061cf025000100f80a1cf00b55f08839e001f0250056e08ee11af317`,
        hex`30041f87042600328c10fcf123c4e1650809508139601ce0c0fe39302effa900c00e1c206672301cb0cbb00ce228d672401ca0f00cb2312066ab6038e0ddf9abe0802e1c40101d69e4e08054101a291168e4601ca01a296e1d611ca0371073ec661d711cf00800fcd08959de1c20ddcdcd66957ded0ddc1c703700cc6c66d870e88e0c89291c20d0dd6d091c109f791c60cfddddcdede40b1c70ed662ce2085119f01c3700fce83bbc6bff068088ff88001cf19f1eddcccd66070d398066fff680b8fbffcf1dfd7f1ccdcd6c6669de1c90ef689f88b86b08d1bcdebfec6c6666f9ddbaa18f7b888b590ccebfb8fbc518f9199b61841088b88988684796d3bd50196f09c27006b01dff68686ec688fdfb6bf4fe38496c691c10f686f6c88fb8be9f691c905239fd08ce3fcccc8cc89b6851291c70fa8b09802d0d1d1c00c898d8b30c3770521988061601cccd3f0100b06839683760653d7f89896f88c8d1dcba3dfc3750a85866698b1dcc0df6603866081cb0698611dd610d33e3ba4dc5b839a089661cf0038852391cf00452490f39f008d48001e069001ce01c8112e0`,
        hex`30041f87042600328cc0fce18bf921498139708aecfe393016c00e062029667230a4cc0ee228d672401cb0650c312066ab601ce0ddf9ab508e1ce0101d69e4501cb01a2968d4e4601cb080e3086e1df102f00c3f0088d0ddec661d711c90bb80081c9000fcd01c8088df88d1cdcd666570ed0dfe1c60008818ddcc6c66364a70e88e1c6088186d091c90f7808c080a50bbddddcd79ede40b1c70cd6608805439e31edd3700e83bbc6b068008fff88888cc8c1eddccf3cd66070d398066f680b8ff6866cf11f11ccdcd6f6c6669de1c90689f1a09fff666d1bcdeec6c667766f9ddd5ab8f888b590c2fcebfb8fbc518191970bc107fb889886896d3bd5019f46f09c37d06b01d68686ec64f88fdfb6bfe38496c691c10fff686f688b8be9b69f81c905239fd08cecccc88c8b39b6851291c7086685900183fcc1d1c00c898b30c3770ee5219880688f900cd0100cfb06839683760653d89896f6f88c8d11a296f9937507ea85869698b1dcc0d60387b66081cc08611dd0d00e318ba4dc5b839a089661cf003524989f3032252490f39f008d48001e0691ce01c810012e0`,
        hex`30041f87042600328c10fcf11f360b26c4f108d0f639708aecc6fd3116c0a644281de67230a4cc0ec628f91436421cb00c382069ab401cd0ab1899696f621ce0cd6ee4501ce01153cc66a8621cb08051096f1df1021ff00c0088d02d0be1721c909f1008d0cdec1c30022dd07e1c808888d1cdfc666570bb880d1c600088185300666c429d1c6088186d0966982a8a938c081c601a09cde40b1c8066dd088b39f81cdda40996ee6abb80981118f33d089d1c3710dbf91c9b9a66f6090c8f88ff1d811bcdcc6c6669f61ca0689f1a098b89d18dd7deec6c7208c6d5ab8f88ff8be8f8ffdcbfb8f8f0c6281970a00051196886cfbce9f63639c37d06b01d8b689e6fe6bebc981cc086981c101f66e6f6eee8b20c5480a24dff8868c9cedecc8ccce81c30f347192968aa00dccc1d0f1c00e898b30c4f7152394c0affcccd0100b06b3f98fc3760653d89996f88c8d1e61a29ff993750385d69f688c71dcc0d603837503c5d99c64711d10d00e3ba5d6cf30768750d8001e0c4581cf0055249e1ff039de001e069001ce01c8112e0`,
        hex`98061f8704540026a8939ce415e06667b8d0fe871526b8d0f614206657a8d0c63c106bb8dde614104663b8ddf914203d706d186914f0030a659011b0286e14e0bb0a14303d80cfd1ec6f0051b0450cec66dc14303d7011cccd14d010c193cc6c060b51a0d1f40b14d0c1a4081c14c0113b00724b181460ee576696ee14d08e3a6bd81460a76e6969d5078a281d1450f1376966cf1430ff161460ee2b76612d6b1c14e0bfc3d8b550bd9f165cb8c6fc1db5406ff6150898891400f3c68e1fb41460fc1c0e1410cee8145006ba6b1888f71c8ce81e1530fe79089c184319dcccc888143039f8b127290088dc88b6086a893f9698698668860408fb76ff606998ce6d88ed68fe1490806669c68d88e13366080757413d668d6f0998110a496260b70d889700144029406000918f612a14805c088014703d4066a400932940f632932940f646f3010610748688f61328f01614f07a1014202fe614f0a40030e514f01616f7149ff01d11e714e000f6144ff02a0adaf0150114f014103bf032`,
        hex`48029f870418002d45fc035dfc1ab01a18f005f018f005ff0018f0055ff01d47f016e7ffffff472040d0bfbbffffff0c00fb0fb0bb0cfa1350f00400bcbbbbbbff7fcfb0ffbfffbb0bf740bfff0ff0ffffbf1800fbfc16000720dfccccec0d007fff8bff86889eb931107dbf1f30cfccccfc014f18af1d8891bf1600fb3730fbfdff8a561898fbffffbbe9bf04003020ffda46f888884db8121055fe0600a4080fa959ff188808f0bb0fcb5ee311fb49002f00c190ff6f00f38fb04b0018001fdd1c11b50f3261fb4000bffbf800fbafffccccfd567dbb1800f06a1600bf49200c6371ff081d1024170025c13f414154d15048b2`,
        hex`00031f87042600232af002173c14f0ff691d14b09629dc14f000c1cc14f000e9ce28008fd1cc14f00f666f6649081420534d80720b1e0c86f80c73cd0f3c1941296f668818001f1dd1ddbd0fc40c19090309ff968988889866d6cdee1420998988140098d8dcff9c9968868e88ddeced0f8b1c98093c00cccdecffcef8dece88cded0ffe1b188989008818cc11bfdd1df81ecc1d143096ff8998b68f88eeccee7fce66c6eeeecc6e2820df9998e68d88170c8966bf696f66ff86062b2898dff98c88dddd3c00ce8f7a1c0006ce2789668f88a70cafdcf91e662709091b2899bb998f282068196e14000cfe4c38990f88eb8888e89f66668d66993c0029308fff80f8f696666b96cc7ceb08c4379699ff00b8fe090f688fe89614206f2d3f1cfe1d23c9e678002d48f46789f01872de00182d`,
        hex`6002bf870419002b0001d0805909132018f02f680001f0046917f00493900f18f00547f01c8047f006a6f00166af699680f80d500b42609fff99666fb6968888ffbfff6fddccfc0c1850bbbf9bff66fff9891800f9f7f61f1c456060bbfb8b7700dff11800f886ff7d30ffff0f60ff00bcff9fbf8888119d88883100fbfd0018302fffef9fb998b612009c8d1810f8064440206ff2ddde98121098980510fa4710104b202211f3dd9fef8866969f2f20f61bddf7ccbc063010f32332ff7fffff88f6cbf8ff0100bff9cfdccc100d302012fbe2002a0069b188f96fff6999f6ff01000001fef070f896ffc888699f6399ff24c1ac00f700fff63b912ab2400e7ef1051d18f005010d90`,
        hex`60025610f9da600610f904f910f902f61049dbff1b10899b9b1100b9867f8888f999ffffd1947747bbfb9f1049dd0577370f1309cbe96fc5081c10499530f6effffd3ffe3f98899888db98ec1810f6ff9851321f9bbebd121099b818201069e0ff1ef113f388f896bfbd8e1700966fdfd1103900fff2333233ffff8ff9bb1b88ad16996f1c104920af122102801009cb3b0799b399f9f908a29868967d066904df1009c1be1019260710f93d`,
        hex`60021210192981f80199f81c9818c06d64b1f80595065ff0050657f91c0657f90647f0186fcf668680f90f5942709999d966ef054e16cfc10f79c099dfb96fffff9669069ff9fbff1b9487bbf90b001fbd6d6906f999f6001049f06fff008e6610198e883110fe18501fffefff8b6888cf88c89c8c28199868d0fb57ddde8f1210992f10684f16fe1b303211328d8f88f6c399961d00c7060f2910292e22bff3ffff986fccdb169fa7fbdfcd0f09403922f416969f8d89f69f99f808a1b8989f69ff8088f9830609d1bb201200ae2610e9572089f8011596f10530a0`,
        hex`60021210192981f80199f81c9818c06d64b1f80595065ff0050657f91c0657f90647f01866cf668680f90f5942709969af6bff968610191b0f8980bf99999fffff966e18fffb6fd16588bbf90f001f616dc818a70546381209e0981009e718118e10198058fffdfffffef9899988881899798c18204450edcffded5109f218008b48100f6900d3e1dfbffd899866b68f171066fbcfd10f3900322f3233bfffff8f986689ac169ff7ff1ccd0f392022212279802b006300f69f99f97800fca18830169f8098f69ff9047860eb69ffc701171010e9572089f801011596f10530a0`,
        hex`9c021f87042100245f968a5614f00dc160b7f80214f0521527fbe69ce7f8002310bd28e021273ce0cc14e06107e50d14c0996f1501a1666fbffa8c00cc9c9069f6d615007a510001678866f65e1d52002bd1ff1480869b0980c2069588b3bc061400c20669f914806fd788ddeebe06f9148098ffd7885ee56129001490e993f22d190fc248b301f88f8869d5f614000698100114308f8bee07078f88882410b1d600ff00f961fff3998988df99f88f99091a12eccbfe0500fdff32818f988fd9990a0a69180cc07c191221bf83f3ff986ff9d316d0bef330303f22f38d500098ed9fb206c11cd439332df35ff069f6ff80e3061f0691ff9b9b0f006099f616f51c4291c8040096f9cf0100e7fa00dc40`,
        hex`88025f870420002110800877f81559980b4614e0c1cc14f0011f14f001090d14f00164f001cd14f0016340d3641440aab4e0d114b009de17bf14e090bbf96f14e0f999f614b006f82d083b050170b0be6f0900ef8869696f3c876bf65fdf05808868f61480bbf6aff65dd58997068f148006b70091ec3d09f90914a060eb9989ab06001480960095f5bb1410080081ff98dee5c589eb06897e05d35514009e89f8e816a2072348f88fb89899e58b1410e1d6389f00b88888eb96ff1310c95531f600fffbf6bf1d07ffff8f8898fb1d0c5f38fdff62f1867f9889690bff869854513fe01f31e2ffffa40916077dcb8a50d3312388883b01f76666ff1a5a323f3d22ff80989f6f00606ff95d0ca19af669968a0809b6ba01bb1090`,
        hex`88025f870420002410800877f815759814f079990510d1dd0db4e01fc1dc0000cd14700f093525ebf0ef147006143010cd10ce14c0d00cccf10814708089df8898b9cfcc5261b0beb78f0998a218bf1d3c676bc766dfe5b62885084259f6f6f55d144000146006009199b61410b9eb1490609909196f9e288096009dbe4c19148098ffff885eb5ff66f66f8e14b0de6e68bb09ce082358f8998f9a0058196f06073817008eef8888f9f9d480f600ffdff68f8888bf1c99f0fd7fff62fd869889693c9aff20df3182ffffb866fe50aad33182b888b96ffe1390323f2292809866dd66b4e86f6989b6e1b0bb004f90`,
        hex`90028787041b10094cd6934618f01dbfa90126e9ad26cc2fc0608930cc5a9ed0f99f14efcd95e6069706f799ffcbdff801886f99f9fd0f85e9808888f99ff9de14b06606809668189f063ea2a09b696f9686862847a03fb96bffff9f9881287ca76fbb6f001fdf28686fcc90ff60999f881cbe9889f388985e101049f0f6f088bff98688991cb90e0908ee18602bff2fda28f91bf6eff6ff8f085c60d0f2d1ffc2fe9f88dd6919f9f7f6ff887580331d32ddffffd6550d0869f6f6f989174010598896def90ff766f6f6e99902002000ff8999b66f0ff666660edce8bb6fff1890156674004b06756f0511fe188096ffbf1d007f9966ffd1ccccbf35b03e1830cccccc1f0c98d11800964a06000da7da99250701f002f601f60c70`,
        hex`a8021f8704180031e3f80a1cf034d8e82a01e0f61cf009064df003ee06201cf00338ef37e82840e7ffe60f221046d1ce7035d51f0f53b0ef82d15d7ffb0068098800ffabe072fd05ed3606f608f6ffcb7431feda769f0069f6888f88ff88f999f6cfcc110bfec290f68908bbff68867ee7089ff9dfccfc0da240fd0f3810999888fb9f98e603196ff67407be60f0fffffd861600bb6696886899fec0b8d0f22f22fe8b899f9899669666d806dbb820ff12ed1c6688986bdfbf6cf96f6f660614b12fff32efff9f966fc69cdff966f666661ca0222ffb32f33f09691f8cf89fef99f6660ff0e188b96fff168c986f9999f61fef11d11d06a3a199ff9ffb1c817c0799f91fdcccb9ccab812a78f66ff90700b0010c0af90d`,
        hex`fc021f87041b0031e3f808fff81575e844d8f80f01e0f96ff009342809e7666ff008f1fbef072f3914e160ffd31ff80c00373090e1d55f060060f90f34b00937cccc0051f33c82f905fd05fb668bf97715abd0ffe0fbe608b9668f0fdf8088fff6ffd8d0f688df889ef668862e0999f67bcf01e277f0f60689b606979b9f994a199fec081c60efb7f23ff31c206f960600f6dffff610cc017450ef22ff1322ed8f889866e6dc8219dc18c06c0c3a60123dff1bff889869df9889f788986ff7b8322f32f3ff669fff69169c8988fbf9661cb0d0000002803e3200d68c6886f8ce0687e1ffb9ff6fc98c688f99d799f6bf22e9bb301088f91f9699f91fcc8c92297856075ff90fc1ec012ef2020879312b1c0f13f20108b931cd1cf0027b51010c5ef90d`,
        hex`b006bf870447002e0001f00110550001f01d0135f004f00510c118f000d5982f10fc18f0006f4900c00bda18f0000f1800e10c17e0900f5f001100cc0c7ce0681100ab10ccc920011890691100c1edcb0a101111197088990fea18100b183011186080f889b700001f182010111980807ff988f8ff1f110d18307e4a70809f88f96fff0f00fc181031608898988688ffe36f6f18005f1031508888983ff98898ffffff18403140d1880100470018901b04008098af968898db2f100f1860befe0400e1b8ff89f9ccf6f8180073001840fd11c1dd91ff98ff96968899f60ffc8b108f40f11fffff3fbf9ff9f68800882f00187011ff3effeed3ff99ff06fa18100f188011fc113ffd7f9f69ff00889ff61890ff21f3233382889996df00f096f9ff1880d133bfd3330200bcbb180069d218100148200a51c0a70199699fffcc1d11f1ef305381603f96ffcf1c11b118d03100224810c11870c9619010d11870bb7254781018f01b1118f02a0118f03f1018a0851118b01018f014c95218f00879e0102018f01d5430a9b0287318e01118504980243f6318a0112f4018e001874060438401a018f00b0018a09ac047f00118f00b100218f0170018a0d2e147e018c089e147e00031c019e247d018e0d9e22fe031e066a5002fe019e056d62ff003179588e645b0`,
        hex`90025f87041b002982f6050d13f000205208a72718e095364ee6066a17e1f804944e0601e0f8d6141cc020e1a899825f100c7e3687c9ad06f13047c01015ec9ff700063f07bf77104a30f476e588ef05db3b61f4668688f6af99f6df0031a0806b0888e788f969300531908089881b98961800f696185010362409dd681b006f66f69d9101909f698988998d1810b6b1885ff99f88cf9118000618a0ffc089f8ff9986988ffc3e098579ff30ffffbf9bbf6f8f08808ff99391df7ffd3ffe3d9ff96f5607bc960630700fd013e196160ff388f9050601903f3d338ef39869180027b920333d23c700009b1e01f72671e888f0bf96f6cf11d11d1cd008be9606bfddcccc0ff8f10069027900b076589c8060007032`,
        hex`b0029f8704220027a026b4f615114214f036801440b2b814f00868e90c14b091661215d60619d9cca2075cc9105214c09914503b800667170c14a03360064f1014b0f900141074a8eb80f68a10ccc347f888886a76108f82161c3e3790fb93067ec5008988f866ff1fd307ffee0000b0fb898988ff998d998898889669f50f86081f38099b988889e7889d8f4f1951272dffdeeb9b8fd016fc7b09686ffffe2728ed319b3b8f8899e3899613006e06cb101d3fffff6ee3fff699ff8998fa500686271050ddfffbf6b65319f9d026008908aa20eebf6eff3b6f80880d008cf7fff68fbe303e6f96f61cc8503559d16f66dc60880601208306960471ea0668ea2a075ce899ebf6cf7e020f06a29969bf6fddcccc0fccb8f9ff1201090c3db050200d`,
        hex`68039f8704240029a056b8f61a114a18f0429018f035991880299906b6976a29e90c18d0600620c00f18d0d24730cc4830cfd91018e06809b247201c1830cfd9cd0118c090765f20d0cca870fb8888ed40ef60cfc10c186090f9886d88f707f9892709ffce1730df300160f0b012009889dd8e9f1999f6dfd6481fff772fbb8f0b07896c861800f966ef054f38effeedb98fda24179b6f19ff6611590ebdffb1ffb88f88f6998ff848003e071740d0ddefbeff7ff9fff6986f8699e6097b8f081860bffef99343007f9900f08968ff88cd50ffe0dff366ff0f8080387c2a1f0a185050fe9f8300a449579fff081860fd937968b6994b090f037999250701f0029618f00679991880e091b9ffcb1139fb027ff6bfcdccdc1d061bb0de0d32d1cccc0fb0f904b00c00e3f205d718`,
        hex`28091f8704490040a6f60cece601e085083ff00d09966020f0085b86e0e8067b101b3ff00a6006c0cfdb300296f906c0e7273e5114e950472f6147e979ccef44fdf003680010cd0177bebde0886900cccb20f009688f966fffbf771420a04b77f8e3896f140620605fe0999896f399f6f21120f00586f9ff6f15f920f008980307f6bd162010fbe0379918893a07660620405de0e388c88d19714220e088898833f8661f1020e0600f3f10281af169202040e01510e08889f8f3c66b209007890f00ffd69f896f9f0868620720f0023faffcff6fff520798203010fe84e33213229dbbff00e7806ff6207069a9133db29fbf6906009f921720f001f37f3f2263b66996009a17f3c1dc2080e15a122132ff77b966082000cfbccf8f33fe7ae2b669069099f6df730ce02030ede99f9b662000f9cfd053bbf2003bff0b9fff9cf063fbf200effd0f1094e1e1ef9bd10d30f40bf9debea54ff400ed04408061f302e1404061f00636c6aff40101f5050016b251f50400b721e0cf96f9f608efe627e7a820f02133e620f02a0120f04d11c1f011100081f06b62f133e3f13d1ae920f02612e902f90ef2f80e0020e0fad802f90ff2f80efaf80feaf810daf8061fd000e1e89bd022f008e8f8081ee0`,
        hex`78031f870437001f7fd810d06bd6de1cc69900fb0c8f980600cb6d0c53a6103b183e780010de78a60600c10cceb8cd0cde7a9609f0ff0c1f806968c56fcd97989505bc04628688f6c5991090882b06102023268188f38866ac051d4088886186cf68ff9f084c504708f9fffb96861f508988989ff8f7f68f881040b88888f9efc8f8669f10508df89fef9681f9663f20ff1fffff966f96f90980f866fe5e3022f322d3bf6b0ffa1000f62e303e11239cbef7ff00f88b48d0ff2e22576fbb691000f6200101c818ff23f3bb6b06f099f9efffc16b0cec376f9bf6eee215c1b10cbe49bb6909ef9999ff0b4b61b6f3ef79301a06df79eeffe0f91e81d7f91eddcbb1efc6c8ddde021fc21e30d244d210d093d2750241f02a14f5e841e01041f01f0092f03d31e092f020`,
        hex`38029f87041c00287ff602e2f80208107cf8011470fe750d902014c0b32745f90153322014203ba03229209b1490abf2f31410d04f103127509bd6dd27c009f600ee1440b2ebfbfbff07009d0000d1edbd1d6140e3b3beff291710bfd1cdecdf30036120bcfbbfbe3d0081c9d1ddcdeffcff3ff31410b3fffffffeef0bd19cd9ddcdbffefff3ff330f140062ffefbcffcecedc9818bfcd3c3ffffff0291032ff32dcd1cecceeedcbefd1ccfb331400fff30fff0032c3dc1dd1fcddbffe1fed3eeff31206bfffbbfbff23c2dcf1fb7fffddbeccff3f3e1410ff33bb3fde3f33ffcf6fdcfcccfb1300ff3f1400df30bbfb1efd5000cccdcbbcbb2600f314007c093b3fff2133ccccccbecfdcf9fe89101410f0bbff2032ffdcddfebb1dccfc3ff93f15001400e0bbfb0f22ff3eb3ffef11cdcc3ff5f37800f3c518fb0f203bffe3fe3f10ddccfef3793f65003a18bf3f0063dc005f0010d1fce33b00ceee28adef1900b30e3b01fdb3101cac63281569d13fdb00dfdfc13001f34e00`,
        hex`e8001f87043800065635c0180440ad980470d06b6f066908006caa3c006b04006808406e04006c6a2840680a36901800f9997406ff6800f0886800808825f97e0568821504008908100430ffb8990088e8d90080fb981e12066f0000b8ffaa0400fb04006f0420800400909404702800694c00890400200038ffef000039d30000d1ffeb00003e3300f023ff22003012d200f0d6ff330090262f000032152f2407dfc817008d0031175129`,
        hex`b003bf870427002b0001f004805d0917f003108c0b10b00108306b8c9b3000011870d1014630ab8f8b0600112f70bb073088698f072018701c072081895530164960c01b1020987520611037403bc10b0e108b890818006160df111100cc0c0700616bb98857508c3011d0bd5c0081f7bc6808b69010d1ccbb7fcc0010d888b6188860fd1c181011bdbb0d0010d7cd6866eb70c15f10ddbc6d0b35109f88e770d00d12003bcdcc0900ddf88b1a01d0707b10111820dd8c9b982f91ef1ec16c1dbd00f0ddf8fd8661a1d1ceccc3fc6bdfff3fc8bf8860a1cdcbffec3388683333cc8bfd0877a1cccbcc3cc388df2b32c3b88618b0bccd7fee838c99b9f89818d0ffccc833e8bb8ffd96fd6949a0c1cccfee33bcdf0b10818f6931b0eccbfb31be07009d9f99b600de31a0eb81bb0d98006b99d9661a024aa0cebe0e01f196fb690f18a0e1bb1cfb0eef0000619f18c0fc6600bbbe0b6200f986cf18a00877bcccbb0c22f8b60819a077b0bb0f5322c1699b18b0ddf609409b66061890c068cd06cb429f66dbb227506b662d08fdf204988b15f305bb31806ca077fbfb0b19f003bcbb0632f004041880ceb00b91f3051800`,
        hex`b003aac01829aaf5050822f505092ff00498b1061412a584ad308b8b6ec5cb650d9c268f70340878bc0f46202d1fc0d8bb0e7510b975521766651cc22218d9501d51bc0d5e20d06e621e584a08c108bf6bc210cb9dde6208ddccffc0787630eb7f0100d1dcccf90fc0787e0620b1090011ccdc5f00f8e770700066030080ddcc8de9bfc0a876100c0e04ccbfbbeebe91cecd6c7d19c0cc66fb990ba8a8cc8ccf38ffdf3f3ffcb99859a1cccb7f8ce3cc683be3bc03013a90a8cfc018eb3ecea801c0c8ffe883889b6fbcb8003ec0f80098fbdbbfb62007c0b83f3ee3bc0b11fc780531b07fc63dc3c101d0fed708fe31b0cb81bb1c01d0f9f99918004ac0bebb00d0fbf99980893531b61cbb0b80b7f8996918c0fb6bc00810d9fd2d15c0c8ecbbad018b692e64d260660fea01ff070901b03b90bbb0106d6bfb28d76f0aae31008ffbbb49d00929286f9b66bbcbf203bf69b96a40c96915b616f30599bff85300`,
        hex`b00322c0182a2cf0057667a6c668d935e7e45999142236e5b8086eb5b02f3029f87034a8870b802588c0d89108b818009f246190bd0e010e00807189d9502f66c018088f096e523acf52ec1700c188fb46620949ffcbcc0080ddcc6ff6fcc0684739e0eb0110c8ddf36c68c0880620b10600d103cc6c06098c75f1046603ee187918fe90b9d18c00c08d6689dd091890cec1e87d19e0bcfb8b98fec788833cb3bbefff388809c0c8e833cccfbe33338c6001c0d883b8e72bfe839001c0c8ec83c8e788669cbd008fa8bccc8c3f3ee8bbd66f693807c0c87fe38c86d1fc98b649c0ffdf31bec1dcd0f899fee4c7c1ee81bb1cd180799d0819a8b8ccbbbb0ca708d1999907c0c89e059118e0fbfbeec018d16f9c18c008b8cc266a17f89f9621c0e881570a18b07b60fbb120f18b6f8628b75e03418b6f960831b00b853297bf668643f80466dc4019e098398916e319329bbfbfd838ace7016ba7f8051850d8e818a039b3`,
        hex`f0023f87041f002d00abf50618f0048f8f690b00e8b4a94816061020fff401790518f00106094562d1739635446cf4316c62bfbb3e82d10cae55ad8c3556101d30100d1740cdebb8b84768013070d88cf6f50fd864016369d8dcf8b8f2f0741cac0802331d8c8fbb187888bf08a3308cf826069e771155c3dd8db90336017969bf20bbfbc38cf89c0408004960181060bbb7fb8ebf0914b60b9c91105f6e2f328fcc0d00901890ff8d30c3c8b6f2ceb8da4f11b6cc71c18cda08bcbfd78169096e00f67988cce8df338ecdcff990189066fe1880ceee33cedcccfdbf999608006886f270ecffce8c3eb8db6c6c96e79606b0f207fa75cbbde8ffcebb6bc8666996b8fef488d0cceccc6cebdedffc11bc9666c3a8ccfcffcccbfbdbbc00618ff7886b96af96bcf800edddcd0502f66bfbc2a80cfebb00be881168f699b4b760b7b6febcb210b1884dc2cb25bdddf704de2f006dfb030e10b0`,
        hex`c0021f87041d002ecc1130f0057bf401c1bb782838e54004c2516490688b0c494057c56989d751941048900b42a618c08088e75730c089995001b311c149821860100c0e8181710860505808186080118d18807dcd18508fd1cd8d011870fb61119229f0ff18ddd1e388801800a968902069f8185fdc88bf88ff04781d1800ff02d1cdcdd66cf688ef88b98880a281e183ecff8ebcef6c88888868df66666b6966d841ceecff8ecb6ccbbdcc9898bfb9f96fffffbb1840e1ffcccc3ec3b8f9d80cf518da41694930cccbec3e9fc368f9dc0b6d61aa48ce7fcce8839b08d01e3d61fe9148fccc9ce8bb00c0fc220622b9cccbcdebb300fbc0db18c0d0cc8fecbcefeb01101b18c060cd8bcf0ec0be0d720a1dd2c0cb73c01e7c1a01e09cbf0dacf70401fbc4a792e801e0f4c7`,
        hex`38031f870422002aaaf505434007e5182ef004be4508e6660930f0041b38c3f0004051069ef5037507d82848e018300d1c507310e11850e75511c101d012a5cd102090180031401162191023cbeca83018508f180df7045e46116843077531182010c1089e35f906bea759110d00c1bf8f4069b5ff38551cb312cc0f28d710ed1d4316b00cab36968f88fd011840ed11111c00c0e65f30fff91800fe571cd1dcff00d09eb0ee8bccccefc8bfc8110762dc11ddff00d068f8cfd1ccdce7dc888d137130206c99cfebd1ddbb05c818b0efe8e97ffe8bccddcc8dd81482fbd1cc2209e8b98fbbc8f7c1cc016882c1cc8c3e7f83e8f98c888b10e009761880eeed1800fb0088a306fe22a9ebccb883b80800f5886d2a0f3a89ecbbb3bcb66f0488ffbc06ff0b9a69ecefccee3e09350168b68cf3c8bb12057b54ccc6ecbfb50b1e1769f30580bc18508bf7ccc600c2288bf88868dc3d011077bc0bbb08200c186829c7164641e7f618f005b60b54f80500b6c8`,
        hex`c0021f87041d002fcc2130e026a54084e018f00649802db249f00661f0361d1860d055c73160500849901d3968ddddf3c80d608837321088ccccebdcd1ad86ce7543d81d11ff81880b188bc8fb8bebb8086110c1a82318ccbcff6f9ffc888f8889fbf79b88063018becc8bf6fffffb88986f998bf8eb889f6015888f18dceccc7f86b9bbfb3cbf880100fb8b886f53bcdeec1b9cff882332cf8e88bb89fd09eb75ecdbcdccb8ccffbbfe6c8c8b8cdc18fe1870ccdbccccc89e6b7fcff8989bddcc1c1880ffcbceeccd66ce00f1dfb6fb00d008bf88dfdcff3cdeeecb00f0b9fbfe50a1bd1c0181b8cbbeefcb0086f63bd190fb0b6fb09b00b6e33788c8b56657dbb100c809b60729809455ffc00110ddbcbf6e00ff00609609bb8b6bbbfe2559c1bccbeb00fb0c7e180069f69b96b6f8a970fdbbcc3a60b6b6668f082cc3d78d18f68fdbe70905104f89`,
        hex`c8045f870426003b40d50001f00d9d0f76f006dcdc11209025e0dcffbdccccdddd91dfccf3bc0cbd38dbe0ddddeece9fbccfcebcebf3716ae08167dfdcbc280760088d0be8f50477bbbcbeff16dcb8f883f603ef0b10edcb4a106c8b6fdbbb0ca3f9030bcb05008169b768bbb9af06880980e5cbfdee11188f88019b988bfbc08c20e038fec60000efd8888b886303888f9b7d083db0bc80e8ee0fbe00ddb87325818f0b1fb0ccccff3bc89e0600d9cd9bfcc8385ec0cdcecd398e6b9f33f3dbfd994a57a7b8beffede8c3bb22338b88fc0769c7d8e883bb3333b9f9c989f7015511bcdce883bee7bb3388e03401e0d1bccc7feeebb6bbbf686cdd39fe41e0fccfee3f1ccc1fd380664069c1e10cf810f688db690021fb04c1018014ec66188d6848e2c920b9b6615021e31e22e7dc6df620f007c910ccdc6c748c6889c91d3027ccdc0c81f005046c0baf15dc6a78d3db413039378df30773f896abe846b586f60b42f00b376966bbabf30c9fb620e012ca0d0b21f00c90b90dc4fae8eec36ee321fb9d6af9f90512ca01e068a3d0b0f401`,
        hex`d8041f87042c00386d2832f0052be5301de08378aaf0021df02511ccde8039e099ec49043af007bc1d1d9062c7cbef1c11008857f005cdcbdcb91153661de0beccb673f007c1d7bed66c27301d1df000f8cdf3ce0bec2578f001f0d1bcdeeebc288cf6bb1cd00f00bebbbb0c7a10cd6689a609c8dd981ca0d0eccb1c00c16c7f6b8888b8bc8899f2b8fdeb3709d88c8fb98888d788f88877b0ed320880cdd7f8890b90009892c0becded0e84049fb8b7f702c3c006cf0011fc8b5bb7b94aecefe70b00cc37106fe1ec83e89ffcb6bbbc863710ecd88c7f338cbbeb9e8b881c20fe6ab9ccbc33ec3b32b3fb8c8826f800cedf8c3ee8edeb1c0098061ce0cceecc7f3c98e9b3b38b6954e0ffd0cc3ccd3bbb9bffe7db8c66c72130b1eced39cfe8db0010da0971f0003cedb7bebbcb94006f66c5f00021ef00c01c1159078cb80fdca9f2048409cc8df8c9f207d8cc3dcdacf207dccddc0c1ce09c6549dc4679c2e88db70593fc06f1c6b0ba06ca8656f0086b69661cf00760f78869f68ff0088868fbff85bf91f00788090792f0081c9092e0000039f009`,
        hex`1005bf87042e003600011011fd0001f003880b000010119d011bf002f888bb1c1039f003b8f30f681c1039f00280b80cb0281c1039101ce08b8b2011391053e0990b1c5039e0c0bbc33039f00001c70088cb08006f001de010c8e79868091c4056d0c1cccceb88081c90011b908c6f00f61c90111d525088888c88d90f8b300150cd0d1b40c8ccb79cfb0b1cb0c11c572018bfddcc8c89b6001cb011fbdcfc0f00bc9ff68898fbb90b1cd0c1cd0f00bfe7bb9f8881111cd0d1cdfb7fbbbefbff99bb0b1cd0ff011111c83fccbbfbcf9f8cb9660501c4b01011ffe833ceb8ff1cfc96fdb61cf000cdec33c3b8ffdfd1fb66b60f1ce0ecccff3cc3b8f6d0cc6999fdf61cd0c0cecc3883b8df0080cc6c867120fcffbe1c70bcfcede8e3bf00cd778c9b6baa00b0bbbba970ffb1bcce8cb3eb0000ffd1cdf8b6860080f6bd9f1c90ccdbbcce1000d0ffc88c6f9690698f01fd981c70d1eecbbeccbcfe4602c8ccb86666660ffb01808d80cccf00d1fc7e10008dcc9df6bf0fa9b0df110e001001ed12dc6cf39bf6c550fac1d08801fb018f1c9089e22a301c706c92a68188e20055501de09500df611de00a00395073c0007c7039e05e101ce05d90fcd15cd039e000cee037e039f005e3e31bd040a152f006abe10001e035a01ee035d0`,
        hex`34031f87041d00320ef50a4c680ee583b86b4765fde50e0539500ee50801b0c52039b0bc38b957dab0c0387968780ef501df6086c2d80188860e7079dc42622e188888b8060185391d7b60b808cc8c884790b704de5e50d8ccdcf8cea7b1111e9451108d8c9c0e05569593098626291cd1a203df064fa8a132d11fdfcdcc8898c20039b01b20e7fbdf8c0e150ac1db0100ff1fc1ffff9f8898c9fe26e1bd1e008becbbbb67ff9669043720a9cb310809dffb83cc69b653f200e1eea6f2141dbe93388ec0880e259cfb6bb971e7d0cc8838c39fb8fb10cc68390037d0ec6fcd38833908006c863129d5bce580cc0e15de9400cc96eb9806eb06691c90ecdeccf7e3eb008701bb8986000f816996b8cc890e05dc08cc06cfbc9686907009499aeccbb7cccdbc0900c8cc0d0596f70800808d80ecdf00d19dbc7f12cd6c6668689ce2680386f639f301eb584b52`,
        hex`d0041f870433002acc2130e026a5a084e01870cdc818f01a79f0211179f03510210d18f002fca59dc718f0060c18708fa8011c61f0051890d8a8187078b8f270d8b82691f005bd01f830a9e01ce23918e0891b183079e0ce0f11ed0591e001dfbb0011c10d18e0fcf66f0f11d1dcc1f7016e0017f0029fffbbbf10ddcff100810a9b24c03261e0edf24079e00b18f01c7c0566cbf104bebf1880a38a1ebb1b42ba51d8bcfd11d8c8fc42b200f70cbd0e9605d8cc6c96f78b00891860dd0dbebbfd0eb801ccccbb9b9680f418306331c01800d0dccdcddfb69b6698894980c1b9ff0e0080dddc689bb0f766990918808138bbfb7710cd8cf3069099061568ffbd119ceeb8fb998dfadf20692f60dcbc118c88cfb8fb6966c3a99e0b1cd1de1800ff66999618cb11d1ff8888f8bf8c8988b9fd8cb8a2d1cd8c88fb0b7f118c9b8888bc083080f7c1cc115e1c8188b686d3f8887351e8101cb343888df9ffd51762e311818b88881bb9cb8df104c8fb298a95ba11f30500261c`,
        hex`f4041f87042d0034cc014bd0a1e80051f0071cf009a1a0c5e01cf00955f03720a839f02629cc1ca0b3c71d55f009db72b096b8641cb0f0b70155f00a8ef009b101aaf009e71c000c5590dcb8116b06ee1cf006e11cf054f108f60bd1ce55f00766cfbd7280a2b8c6cf7bbd0e21f80600eccd0b72f0079391cec670f9e7be38d0678afe610b1cf10838c034c91cf008f0bb39f009edfb1cf008eccc52f108cf111cf20721d8cc21b2ca11d10106fa751209dfe0cccbdb11cdbf66ff188dcc687bd9c0ffcccfc8111de0eed1bfddd868b8960838c0fbdf381011b03e6a0b6866fcfd09f2caf81111fdffc1bfc86866886bb655b0bdffce1c11cdb90fd1689fbb8688f8b6a1e46d13809fff1b8dcc005ebb418910df810069860809f10760b638c78bfbe939f00966fb8623f3095500`,
        hex`50099f87044200432d909df505b83023f0092356b10424f00ef88bb4c52ff502950048f01088b3f0118846f01048f00e819f8d8888888922f00702298dcf88cd1c8b48a0afe1ddccba4405ff24f00ad0d8882400b1f3898f24b0bdc79b9899c9e76c8909d9f1042f2abfb6eb4fb880c888ff5138e20d5706cfff8e8866d3f001a999fbbff3c3ec24f0052e5ab0b62fb3f9be90a83de100e89e3bbee7bbb80f30b443b420898ec73b82bb9d0a2460b6e00d327fc6be3b1cbb68b63ff109ffc8ffc3eebb18b698fdf610f209cce8e3c8fe18e3bc892420f74a24e0ec3e1edff9186c9bbb4c116609fe24f003cece3c8cbc80cd3b966993016b960b844b73bafffbcd8cbcce00c166bf6606b8fb0bc0d0f203ccffeccbe8b3bc0611669f696fb6ff00f4f202410bccffbc1cc0db0c10f86ff966daa0f7aacccc0300dcededbc09f60683f2090000e0922a16f67ef90053ba0be19521f205063990a2e392e1f9ff0b4320a58cc6d1e2fb1667306d8024e0f91b1c6c36b4f9096bef1e243028866be0d3cc1e2100ff6c1137fa04bd0d482450057afee01c8700ae50116af30551ee8700246049f006011900119b6300aff505870024205e6a0ee6f1a5fbf5044ab60020968ee6568095e624d084c62ae8c0ca00dcf7078de71ac7d19a3ef70bdd69ebf701eae70024f0254fe857f81444f80924f00949f00ed21549f010005af803b8f81124e025f00ed202c8f8079c71ede80047e07cf3018ce0e9e225e059007ab46fe001019c142de770e2cb6301e00feb`,
        hex`88031f870438002005f501f9d41fb01b8f6810b009b010a04b0410c0980eb0101043848c9810302128dce7ddcc6120600118ccccf8fb8608e3578dc8cccc1cf78bf8080256bb898888fbdc861f58f089b98c8bef88888b815256ebce687e2486fbffffc86e060c91efffee8ef65691bcb68bcc0e64e814116c10000f5081c8cfcc1dbc8bf006104030ebdffbc66186692b41ddcc7f338c888f818b686b13ff908800cccc3ec39df78fc1962015b09b9900ffecbcccc38c0cd86cff980f0100bb9669c0ffbcdbcecccb0cd16cff66b600686688bcc0ffcceb8d3ec66b10f8ff996668f60b00b0cdffcceccb019bcc0098efff66661fcc10cdcc3eff00f0c1060068696b1670201dddc901cb7d00a6085763ebb00f0d04082a82bc0088b63aa2c1bbcab1686babb1ebd9cf1f928b04e9018ba7cfcda610a0ff0c5e0a9cb2dc95c2b1841026ef891e31d07cc26210d7a90c003120e89a36c93120519a2fd304d350d3010110d031f00e30d3bfe362e031f00e`,
        hex`b00300c0f86bc0f8ffc0f8ffc0f8ff`,
        hex`f4005f87043b00088b3498040005880400b62e080c2008108814040055861000dc3002ed0400be0b07bfee00c1ec3e103504cdd7ccccbc0400ec0400bec1de0800c0cccce804008e80ffcccc38c0cdbb23c0ff11883b80c8d6bb10ffbcbbbc00c8fbdd007fc8bc1100d0fb116b06af1f000069b816fb0400992268409129180490a945c0911204d00a18401004c0c00cd004d0`,
        hex`6803bf870424002a0001e080f788090001f0019999cf00ee2df00288b90b17f0008b8899fbb89b18e0c0988899bbfb9b9918d08c8bb896b9ef999999082db08c3fbbfb8bf61700b9fb0330f0fdff17501181f8ff3333fff39999393bf3eff3fdff1850108cfcffbbf3bf33f39ff83f3316000ffe2f501d69ffbbbf9bb96f3363ffff180003002f50ff81ffbfbb9b89b9ffd9ff1810d97010f12f1099bbdfbb6ff6ff3f46500d10df05c1b1bfbb6000bbfbf6311098095c40e3ee111cf7ffbbbb1810f1b16f88fb990c1830d1deeedc11fbfbbf3020111b9fb9fffb03f0a8201d11dede1e3bf1ff1810bb1f114b201820ffd1cedeedbffdbbfb7fbff3ffbbcfc1f17900f73fefff8d10111100ff1fffbfbfff32280018101500fdf0a940e1fefbfb6bfb7fbbffff11c1bff3ee40fe3320b1bfff0f8b69f61fff1b1c9fbb69814a00cf107f8bf61f1c9f999969a1fdf01910b089c161fbfff50619b0f31a10c16198995611d2f3ff6b00010ff2010f8310010001f00418f00749b0cc7018f00e61e018f04d0090f01547e0`,
        hex`74029f87041f00287a93cf4720f70330f3ea306b66f6ff37fff00fa8139f3b7b133f02f791b6bf11080f8098f3f9330208f5216666fffb3fe2e808680a09a203822299f9bb6ffb86883bb2033f33b938ff106166bffbbb98b97ffbff6fff3ff36f30321f61f9bffb6bb3087e286528ffddc1cdf6bfbbfb3bffbffbcfcfff6fb968de250031d31c11d8183bbfffbf1f19fcb9fb9f007f331011edee11fc33007f3bbfffbfc1f16b3e10ef10dde1ed3109fbfbfbde1d0911ccffff8f19e1eef7def0bf0100effbbffbcb1f1c14000f43247f08fbbbadef76001f1c8d0009f810d0fb11f114009999fbfb1fafd1fdfbff4a43f1f20869d41500f10899054411a308b3bbea1500661400669f8803b0b9eb99f6e90806b4a8339b69f719dd9fc9b400c0bbb8a7c1f60facb85b106cf3b803568410bc0ba8f714013cf8151014f0360064e08ce0b4e0`,
        hex`68030a70192919a081da00c2f0001c035508fb98b9f1f0006b999969bb9798890c9ac9bf260919006b636f0ca7a0172041199bc98ea039962d0017103b9b6f2909b565ed9f1400f89f1700f33ff3be1870c1def93b3b9c086bf53640093fe47561ffff3fd5331300f658190f4576fcbfbfbbbb3bb33b3358198b99b85e702f02bf984019c708bbfd88cc361001101cfbbbb9bf10190b19888b98d5421daf10cdf1bf5819bf1710997b69065839eeeece1118009a40291f58099b307a005839eec5115849cd2819010a8829deedf7ff1efb5829ffd1f1ffbcd7002b29105111e158293db629001c1c300009201a5abdf5bb5809be8f001f1cfff3cfbf0900021d673200c0002fb0ff1fdde200061f87dc39a62819999940b921013f1810b9f16918b08b094019dc996b006e58f9021cb0f650f804106940f9340210f9361018f06390e0f0e0`,
        hex`c803df87043000261ab0bcb8641a93204196d5a07d21bb866de0b7689f0876e9680625f100bbde14e0b0989b863be099997d6614d088b99969c843d1bb9b99cdd3889b96a6090bf227a0b82700d1b9b088bb99a814d0f80914200b61906b1210694664909b882600a0401462b81430f274aa9f14307590b8ff99b9fa1410c662709989ffb9b9df8b99666696c37038b3bff3b8bb6f6809fd913bdf33f3b3bbff2a113f3fbee151fb9f3b33bb161530fe4c5a89b9bb3b3f33bf78cd29780a7441bf3bf3ffe1491a444598281af1f1712a02002b203b89fbc209c11c6fda0916007c1510c600fbbbbbfb1f1410ae070a333333f519611400ffaf1ec1f16f6250f2a90abfde8d0a00c101ff045b3000f510540abf141030f3ff3f72c740d0ba0a36001c1c00cd296e4d3411e1bf9d001f1c3d81771dde11200033efc114806fd1ee1dbd36050fc1e657e6c42aee0e1410b998d11edd190dbc05cda810dd1400270a4de913fe331400add60393481ee914f0650079f90c`,
        hex`dc035f87043100251cd00b48f001e814a08c4264f901f912d0b09899bb9b0813c088b9bb59e999c9bb6d09b0c9bb81193ab0999b97999969aab9b813003fc88ba43a0014c0c0e509a109931490bb662720339962a04e20f39976b0ae3b10f39f09769099071af3eb8f09768098141089f3bf6d893b70b8bb1430ff882770e56b9d2068ae02276069f89fde2710f63ff3bfba71fb9f682710f0041460892810b968a4195ef971b9333fb9352a0f55729f333333b3bb2710398233cf93f3f3bb27107d82fb9ff9f9cc09529590b9fb3b1ff91f27004e956bbfbb1fcd6bf1fb79a5b93900d1b18eb5ae8003ff1c1c78a0101400fbaf1f1cff6f150030d657bfffbffbff1edcfbf6f6e215003f69301b043600c1f16ff4e60a0100f31420c1ffbf0f4b00c1e204f6f7052b0003b10a9b1cfb2800100c262af630013eda0afbff03101c875014007f1dee1db1b6bb338005fedf75d1eeeeb10033338a4c8903001b0e1400f5482c5bddef0d00300314a010511d210d94065e281fc69de9fe292bcfc6090fe3f80214f0191179f90fbde9`,
        hex`40049f870436002535e034f00060d1c943908c4264f901b913f000999bde13d0bc99bb6970d999bbf799690613b069bf99997b69861390b0686b990100a50627a0b813100fb8bb13206986bba9b89b15204fa02810e5c9bc219b14c08112143032948c4f1051c0db8b9813409608626088686e1440690900314a9b883b30ba471a30174a88b89611208bd788b93bfe090f3b1098bb4e2430f66f3b260a62409b1100df89b966ffff676a88983e1300b96b6fff6f1400c0413f996b99f9b8bbcd19776a2d803b00f8bf1400f640051d627199141026201470b933f31420fd0f1072b83b3333b3bb7c1300e9826bbbbf33331400ae8f9bbfbbbbbf00fb28909bea1420efb6a561a803ff1e16dca030db301061bfc90a1bccf5f115403f1410d1fbffbfcfefffc1010f0013003030fe5700d0c1f1bfff0bf3ef1d1cf06f8f60c111e17fbffb00f01f1c00a270ffddde11ff0b00f01bbddc9f80d1e31cbd250400f9cd2258002bee0d003233fb00c128901ddd0d0033aff300d00c4088dd1400e08103140001f90cb1e901e96ee982f915110014f050c9e014e0c8e0`,
        hex`9c029f87042100287ef0026bf900882b986612a0b017230f665713201e2d0188b9bb063b538c1169036660096906e53514108c96cd08bf99399b99b9f09b38ffdfc09c69bbbb10003bbfd736fbffb017e10209f9bbffb96f66bf3bf3bf33d733ff6f5702fc0900b9b95c5f084e193fb3096b12fbb2082d661a096fff25009f14083602d5fcfa08f11b09f614008f99fd99b500d0c1e1bffbc1751cb608ffb1089fbbbb14107f1ce1fffb1f1cff1410fd99010069fb060d106bbf11fbbb1fc1f1640089feb600bcbbb9661de3edf719fbfbea08bfff9f69fd893411ccccddddeeddba3800c137096f690b60491d7fdefdf6bbfb1d1c1400ee7251d0eeee7319161cb0d3ff8fe6043851c13c00001d81f1e800fd09076418014f19f50403ba6d5a3b0a11fcff332a002f7e1460ff00ff10c1ffed181d301460bbff3f5600613ac47201333301140085d7f2f71614f03d64e08ce000e9e8`,
        hex`f0029787041f70c9f0477318f02af0d33ff316f00175083bbff30096b8bff9f3f389fbb893c310ff9c66ffbf8b9bfc6fdf8888b8fb031880c1fdffff8f9969cfcf96b8cf3bf38f0b88091740e8bc7fff969999161c617019be28641091ffff69b309b6f781f1ff8899d1b1bffb5d8b1700fb111c18008fcc469f1000d1dcfb700908041fbd1c70791ddede1cbe02fbea28291c5100094540eeedeef71df1bf7019bf1fc1f19cb6315829eedede58492819fffd0230401edeeefbfffbd5fb183011ec29331d23defd0bffbf0100f3410979205b09bb567ff1fbfbff3effbf1830f330bf41517800ff6bbebfd5ff7109f17019332051ffff9ff3cbbc6bbb1810c01030fc3951a6000b00cbbc6fffd71611966ba12baf29cccc9fbcc19f960b15a500411103cccc48b2e069fcf70d40e918f03527f9150047e0`,
        hex`b8041f87043c002800d680f609d0e5403de614f03e8cf01426f606d8e73bf0141c14f014abc10114f0281c77f028b14ff001912214f0016f0ef90453e514f0013f973a0ab58d0e0720b88c2890ae42a08bf0f13f852b281414c088b8963bf99f4f60fa2a80b89b3b33f90f27607710b0f89b993bf61476ff3f130088bf9966f13314001e5a2e0498b99b99f5ff146010ff058898689beb9996542bf07621fffb893f99999b9968ffa70a3706764c2bbffb1d0b99b9f6111079bb5c001400b1bf6b9bd30bddb613109b98e62f2bf1bfbbbb981300bbfff65c0b69ff0900011000d1dcfbbffbbb9b98bbbb27009fff9969060011dedd1cb1110c0b3c0b1410999b1400d19feeedfd1cf164001430f9f7ff6b66640beebddfb1fc2830f21ae0966600d11e4bdddd7010bf14001b3cbe2105ffdefdfffffbffbfbe23bf6fe506407be91bbe1300549bcff1ffbffb2c001480f01cc20d20bf21a7200031212990bc0f40c3243d002172cd4c1410716b209c0c163d306f662970ef07204011b86123303f444069111450ff5950b51c007d526e60dd07c3e7db3708ccef67d4900330ff`,
        hex`68045f87043800281bc0cc37f60123c00cb6e5142067e5ccc5f500c4f503191c161079d0cc0014f0018c0714f013ecb8a6a232cc1015e0c10c10166bc61110140001520079d613000043b617882ce73ce898e616e103003be04f1011d1063bb0b0230f27b0d518051066d8b01d050091666d063b90cb013e1a6906c29a751f3b10611490f01f116710f1663c002f87eb2966f61b013a7670f1b51061661bcd809900a91013001400114f60f11330c6fee1811bf18bf9666696f366d1bd052f3a10f011ff3e770b9966c9fd33d3557f0a1b9f990100c911570a14008820d9f1fb0a700b16fd11003f33ad0f503aff9813006624106fee9c40b1fb9f1300b6bbffb9fb0c0b1e181000116e0066d36666910a270009d4311c114fffdfdddd900a010099c120bf1e11f11cd11d1b00fcfb1cf15a46dc11de11dbbe1200d1efcfc1fb714bc1671edebdf70a37001ffccb0b16b944eeee302bbe1810f09a141021fff26bc830ad0b9d100fc7810e20b3bfff59011470fe0fff2acfed112970d0317324fbffdd59f1d0d851001d0b7ac2f0a40075fe7577d1ae36ffcfffe20610a3411f002930a5800f7a5b7d118dd721ff771773d714a03e60f09fe76310`,
        hex`0806bf870440002c0001f0031013010001f00418f01d1011f00618e01ef00861110100a2f002764019e011018f50b21ae00001f05e01f0ffe03318f00433bdff15f001f00333ff18f002f37dff17f00330bbfbfb0f17f000df90b8bbbb9c17f0019988f788998942c00f008098bf888898bbfb0918a0ffef00c0988818009b6686ed0818a0cb880120f9cb60bd06be82f08fb88801300c48c1127762176088d9322f50bf17301462101820012f40880170c09217805b980931709089198009316067109d8818a0314010d12f807c0a011820c11b01d1f118a07d983a33880111f18801a05d0b31301c116118b0fb61309feedcc1bfbb18a04930ed7fed11ffbb8b88981860fdf81830eede1dfffbbffb008ca9c0101dedbdbf9fbb0000c08b186004520f101800190009611c62bb18104a0018404a7962bbb3308bd830c4613e184049bc18f00131708966820940b02911a9b988f20142120818f0019c67010b1e18f001808898c81413a2e24042c818e0764018e0985e3060e0b90c0275f304f91830`,
        hex`c8030787042808f604965073e91950c9e0910099f004c84011e198d94710e1860d0040f103b9661710bee9183047e02f8988b9b618f0019bb003299130cf516713a0c44952b83fa0941782013b720847c0ef4291ea183018e2d75240bde01840c8c84402483011b5c09763eab8b4884740cc88a4308f8bd4de4311b8ffa0548901a960891a7e53c948a7868b766032a9e60414fe748874811750cb6389e2031850898b1e2b5744008854db2ac267c9be88348b9800c0ff059681361810b8bb7611bbfb910a6a0b7e88441cf1b89b990f9911e7fffff334108844ecc19667f9ff0b682a1810f3f31840a68804bfff0f41681a308844cd67ddbffb805af591fd0e8804dea4f6022fbbbf00a5f6023fbb090f02f70418f005fb17411de792e2`,
        hex`480d1f87046a003a08f60d24f7153fe089013ff00ca9d5cc01107e8020a0c0a01e202380e9153db022a01022d6c15221900c1c0072c61042a01192268c365641e01cc1b226045141e0111063002000e44041e01ca510a313a4304ae3e0c1a43011c43061e01c65405ce4d03fa01111c120d0c0bd5006051011c1a30020c0bd403e20a3100095d71f509507473120c05e301f10894100e31161c0d21788718ccb1f306a8134c280b7003e2041f0071fb020e01f9021e010c09b2020d08cb868a2b1c2ab28ddff9420c01f900152023ddf000190fc605f60016020b0688946101ffcabb249bc407c3523f0930262a00f716326d233d0c14d0301800ba160cd3263f01d0700409042d91cfc0da379bc610b65b1d11f111d2080fdff20c0df111f11d1c13ce170cfd7f11cff11419039d4e7d11ffb41a0eae9ff1ff1f99f46826ccadd11f11d11ebc11920f006ed8101df1111e7fd1e1d448225a2c1111fe6a000f11c20d0b5461111d1bfdf11fdcffd1e20f004ecdfec3ebdff1d0200efc1fca4523eb115dd1efbdfcfcfd1e1fbcdc45214ebfffbdf1ff11bff1e01f106c1ff3fff1fc111ced141515be983dcff0ba39bf500331d220020f006ee413f2010aa63dcf500d50e2000cdaf13242020f2e90f202088341120f0040a2498f11368e6724e11f11e008310115261f60566cd2520f008f9104501c0f6049820500e0120f00469cff13420f0066851cf3025006127d3c91025c120f00601bc8703890540a110e560a101e0e6050040b220e060b2c3e080b29ded20f00ab8014101c0a247c3911420905be81113a892c7ee1133a852ee1153a8b3ee1004f176fcf808c0bff007d936a8371bf902602004df9060e0117fe014ef7ec323e1be3200bcf1075f00bef10abd43a5f9057ff0062ee83ff009407fe03fe020e0cde83ff02920e00c6cf9002054b03ff00241a03fd073c1c01fb09ee03301cca9b996e2c00c089adde012f3110cfe7735f201c0fcb841e0212000f79476e25e7020f0029971da3e61e05624007c007e4b20e05ecc61e00ac020e04ad01061e07b343d9c41e0117d9c1ae4e80800ddecf6ec80e0`,
        hex`c8065f8704360039dd48cc0100a2bdf307cc01601ff00401800c21f022c00021a041f00921e041e021e041e0c7e041e01842e020e021e010cc62c081e041d00061d041d020d041e061d041d020d041e0d061c041e020c041f00ec161f02d00b16dcb32400cc0e3f0043f03ce60a820b01b64efb01c28d6ffaf613845882110fc21c0a76bb704c92000b5fb20d003a163889f2000bc92b8d6fb9b4ce014c9200096d6b081ff28246a054130b803fbcad075b887c8ccccd6d6350bc0061f308999ff401022c0beff3f306905ffcfffcbccbc790c40b0fb0f7198d724ee0b20f002fdff9ff714ff68bbff6fffffcfcc7bccf3e7c2c1bfffb62100cbb69b2b1c8fc391b745fbfbdf6f8b88686b991c9ff8bc2000ecb911ccfcffe90cb8ddf920108ffbc120c0d1ccff11f1bfbfbfbb3bbfee201066b6c0e3b1103deeffde11fffbfbff3fbff1fb2000bb0620c011e1ee1de64030fffbda0020e0cce1dd87fbfffb010060008a2143c2e197eeeefed910eb5f10b4220c2e94eafbbbf62000ffd33d20e025d0e606fbe3004a4dc02141d0bd1029024150280422d2bfe8118b2d20701ae5e2bb9f016f0f61000d39e5e221f04010205026e362600f20f00421500851239de94c623f8ed9dce95fc2cde20421c00ee3f041b0adf005`,
        hex`68071f87043b0039f1a681f61536e62841f07120f02d04f10ec141f00e1c20f00e61f00ec51102f10d1841f004427a20f00dc11c2a61f00d1bc2f00dcc61f00df184c5d6e500ef5a01e0db6320f00dfdc508e6673bca734c30d081c033f361e0b0a03391e04bfb6b1f803f20801b54ff20a06dff20e0fbff1f6066ff20100213c1bb2060f10bef0642d0e9064d51f2110c3020e0c51b66666696b788ff6f1c10e0fba4c1e13e060c696666b6bb201007f30237fbbb9fe30c9bb9491024f201ff1cfcbbfb8bb999b9fa791c8fa6d41010ddd1f1cfbfbb9f96830c2000b696fb890c20b0fdce1cc1ffdffbfbbb3bbf201098b97b6fc820b0ddedee11c00cca20306f6a0d8641501546e1edabbbbf5c00f3201086a8006bdc6f556546eceefe6000ffebca5f109b2000f9410c62b0cdffcfbfffffdbde00402069061a74eafb3c003fbf572d201021d181b18000ff2000012000e572d467bb7a7900b820106f98996643f1004bb38f410089290d82100611f902cfbbb8b999209026e380b8b79bb8f92110f30652f9020386f9059b892010512340e073029b87b99b88ca0d2020c2e0b326b9e39b98e00d71633aef9cb99979b8d89e21e06c9b9933c2029821609de64602ff002080e0ef9b4c81bf6ee79b6920a016e79f7eb16620e0b9c920a0a1e0b80b6ff40c001f0020f014`,
        hex`9c021f87042100261ff0014e002ae9f8d81027d92ca3f68c998898f39999b2672a18f9c68899d7f9ffbf5060fb12196f881a7309c91350b1bfb8010a0940097d9baf55fcbf9f88bbeb03df8f39fb9f09393411fb75fbee28f64e098f3bf38e28ffc1fffffbf3bbbfffb16f62197a092f29bffbfe289125ff7669d19102fa281c14102a497b1cfb1400fbbf1f11c508ed8fc82610cd0219eeffbfb6f21898695039fd1fa0003eedbbee189686b420dddddefdedda099999bbff11b1f7ffbfc962201deefdffffbfb96b6669fb1b1cf7fff3b35e19d0eeddcd19bc810015001f1c6500ba040f39fb3f3f08006986d1fd3f6afe09ff0f34f01e30c1f152290c0889012aff091ba5df23770425d808caf806e2e7f6f7151114f03d78f00b3be0`,
        hex`d8009f870434000728470430f02a04900604000b2001086d01043055b004808004408b04809004305a3403088809088c04008804f0067a20300928000f0088b80460fdc004008088fb0f8bb8ffff0f88fbbb0bbbbfe7fb0bfb2b08bf080bf01bffbf0f00111d0b001dffd10d00e01d0100e0ffee0d10edee0e10eeffd10e00eee10e00d13fc10110111d00`,
        hex`7802bf87041a002b00010080f700080001f002200000026d8017f00088023300088018f0007f8800028855850847e0ff2885885855515825fe19d05825525555dd38fbcf0218c08055558555af551585891160880750d0df25382f82090c000115e5157100990b00bd3056f89ff599070010380088889866dc18101b2039f58f25105155e755918830009d40105191ffb59f988608d01511b711658801009608183022ffd132ff899996f82f6f22286699010036061830ffd511f2fe5e5525b85fff983626550110054930ffdd61383f3f8828c19fbc5f5555880110f560b5ffffdcdd2dc1cdff98ed9917109809184005f0899fd55d25c1b13000489000ff50030080680800d5ff86222222eeeeee2eee0d61fe00102500505533df6389889699134155335f00e500803fb50011f000fa1800694750233e00100efe0a200d0050333333037e194053286e1525220100f3f63f16006c7125283e12cb3de372000e83913b003e02fb1001e3e150320955000201f0043517c0d86013e0`,
        hex`78021a94172a7c20208278434fe744402886e05d2189e008ca015218f0009407df551525520e47d02052bf25551521f62e5fe0885e35022251920841508023315e331088f8de9856370156013d09ed6005ff838975234b02fb6866ce67d053ff8896e83d03ab170805996d411015ee6ffc836889cc1351881910feef531821fe3f8869899fff2e8292997115834011ef1d51ffff5b00f38f69bf636966669699bc5318ff6df2f38f8812ccfefc63478673fccfddddd2dcebfc8fb805892e7150013fff59d555121cfb5c5576aa109808d36602008090007b652893075e555501d476fcd400c000e53388688699fd887e5623000e0030839e2f2681886869a8404706e8f70300d10d20d50090e6be7e772085e82311941792fc9916288782e83fd1333344940796b4e03a00740537e53278001001f0013508f36528c70913e0`,
        hex`a8021f87041c002a7d30b05396e7cc17f005c4f70588281990a4912888e4cdf0017b1795ba0093e7585555afd5881505bce0287207217338eeeaf0003000d5e19e7de09f0858558d3856026ce488df380df3838816105155df0100889888d66113ff3388866d23f31769899c31a403df59fb899989d4031515fc9d251f541221fd9f98695f86ffd5dd851810891860ff11ffff555582ff8fb7333366010063697543183b9df8790052c1fe9327a783ff28f5bf828822c1cd798fda07698250013f53260027c1f15eb135a96185ad0090006b3d2218308d1850e003a5006e4f063e3389b905963616307f9523000e0030838d18f26b03989b582800e80300d1f40e20350030ae772085e859d511c41732c916233a7182c87f3fd13333eeee3333b2cfe033e300a40567e5325004ecb79a5800187058d713e0`,
        hex`dc039f8704230034e4a0a2f3048093282897e3e170829eb77b568062d30050add01f64b400208253f004cd02f900288570500ee82529f3858870f0028c008025885284f4b0dbb228391013921c608f0282f853a1b031592152dd55ee8efc1b60cca12852d15de39eae47300111151b10895e60d89f5555216889ba538115661e44702882889891052c280206776866527ca08899881c103711118552005551cab01c20c91068024b03250c51a18580f6ff6f2922d225889863fc22b19c008098f6df5155dfd58968525de6b13088fd883f06ef8e98995d55fdd51cb0f0f53f8866587fc1cdef55558d221408be1d9525c2ff885291063ffc8f187bb18115d2ffdf85df1801118e238de121119f313f5f8801146638a011cf863fff12704239e252ff795f1b52aae5016f22581cf005dfe00f00552cdff2036503df500e00328337f00432e0970200910d5030cb380f60854fe25811206c17e9172356b01f82e223d1330138bbe82c0025116cf305622487e0e250548755e0001ce0`,
        hex`30041f87042600367ee001e0ab9008b3e065901fe02857f0081cf00ca885e1e7e1821df0060302418253e052522246def00682587b02c5a087825821080c39408ee12225835863c693128503a5821ba0985127e8188869052ef89e825607807852ddddef8eea0e50016a15992960d8525547e198081a308d071c10090a83198163007a2455511ca0442902068a5f36811c1089b8a01c30d90482f82a160c01b8d080f3638928ef2222525574b5058889ba2000f3612825336372b9307f98888893cdef83ba06fd9338c030f13f986658b7c1cdcf3910288272a591ffed3f88522511fc9ffae428992a958511d8ffd39f8518d1ec0e8e331c90219f11f13f5f262725a9e1815fd1863fff1226100552f201cf52ff1b0de24127e6f0637b220e1cf0053103005571386ab9e8038a08328bf20532e53b00f808612009179195ee101120eac007323e1823a7b088e5d333d133011010f90133232257dee01303e04b7392e720dd80a9e011d0`,
        hex`a0040787042a4a0517408af316b5c001f025409c90d0e0f391bfe039808ae02890900c26e154f008808239f002bd4187021cf004cf8022888839f005a60282881b258871f0062222d772a8e844038182bac073609f1372904c180b6052975d558536909881080c5012975dfd8cbc929947717903d13bee88155481889838835a231b86081a205155ab26f1a048001a9a341511166908b7a02d062419bd151c00689622093db189fed1282d8d89885e5255ad01f0b099089f08ff8f16d5fbdd66deb98088088088ff69fb552822229863fd893ab10e8f99986912d3ecfb8b0028010163a553ffff83995915dcfc5e55f7556599a8a010153df51f8f582512dc2707e2a3ea16ff18d1f2ff252800d57d5d92f6011d11f3f385f8087c56051ce01835f2f35f82109cb746a0b5fcef210c5724e7309328e21cc09d8950f838cce639330025c86811eb538ea509a888be24995e289e1521301832fcae18e1c8583e1d3dee2e31e2ada9b1e901e0e508b5d9b9e900bdf916`,
        hex`1c05bf870441002700014080db880001e0808311c050837b006114b05596003514d07f0025030e00f2080d40df20333333023b0053ed7b1998112039ffff331430bf008559f31f310c00f3ffdfdd559982889908be2800339ff5bf016c1015ef118188881420e51191f7f56f89140051555161fd880100690055132dd1ffd28f999999f85f5df75d6998090066030010ff2511fd89686999f85fff383363550110058d00ffd13883988866cdfccf5f5555220110841090c2ff83985525cdcdff88f388896520cb10f18b98891f58d1b1efdd0130a1108900ff88060010c1235d55bf55dd55555d01d43098fd09a000ee3666888866e76686001440a1101155556aa0109841a110361088881051d4581058d10514f0010001f01510116c14c02911511528f001150114f000b9513e20d4b151110151e015bb115d65f000512108b5c0116f1111510514d0511514e088640014008ce05514f000c60114b0155111da1146b111005214d0521420f55514d02514d055255255a1222b029f9013005310020c8358fa3c2052287008008052520c63103ca0805550008d2014904e20bc50106f73555592555210883e1480585588282216002d52ae38122855851520886b7108c78822887d002770602288089e2d002582088051702110880f58828880e67389022e20b981020c00081e3029802040ce121130233401086b403d702730144035700520462044357026200861401430a410887570009a50c420f07099e41370c780b50029e000ed20d9f400f400efe43fa0`,
        hex`b8045f87043c00281cf530e51cf50351fd696019161c35621020321c35f98329101c65d55d902988f79899081c0563f5ff01da3f3321b71469061c15b53ff21c45917c241c1551d28f685a1c251df62699961c15f51c65b5660110831c1539834e05ddf9fc06671c5555cddcfb88fc01301c95bfdd2222dd8db189ec041c350805c1231905d5b15d040087411c2533662607ee4b2e011440861c55aa05081cb5168d9220221cf5291114f002ca04dfe49711110514f0001550b7812651b064177dc41c357dc4118114f000189b81083ce0155530d5e00458cef4e4255211f4f40014e020556f51121152b4e0522145c55f102125528230e522dc19aa93b55516108214b025ce24059e77a08552525219001c952220560514d0de146e153b8052dc148607c925db7377208832153b708088af82558288a1002530a525682005f504f283251c0598528005ae08955080881c058511ab80101800cd0004a4f924584a043ddbeee300bb2429309c64c8041724a9c45934f7441203208081d4a10580d89426300c60000781a524ddeb12b589c5`,
        hex`08055f87044000281cf530e51cf50cd5001c75621020321c05f320f417061c35f12915dfd55500ef908298881c1563f5ffad013f3301007d0489500011eb91b51c55811c6511d28f8d681c15dd5df62620001c05f5a98914001c2566010063ab068d17d139833200dd1c050140da109e1c1555cdddfb4807d85115ca1c55d51c350573410805d123d7dddd5d14108d147050e54f3e66898895151440961c7529081cc5a2a8051cf5291114f002152064a4e414f00115111269c4512545f500cc1c25cdd4118144d5ff0851088650e015521cf5001804f4c42901110d553bd055d51d0563c0950514c0727600523f0030c5515251e0042a14c0227d040564b0222107a2b080073559051c951200a514e0944105522125cd04cb813a30dea050500a82256a14b0823325556b8588221100ea1800251c95853f02592552fd25b89a2282888858581b82852c8485881c1518001681f276122806002d9b858588005b588533b480021400821c04124fcb25df24e0a458140080952b238155289067458a006115ce8499250880e1b42268f9b47e348884abe4ca74880214b00853b06925cc54fc953a2006e500a755`,
        hex`b8045f87043c00281cf530e51cf50351fd696019161c35621020321c35f98329101c65d55d902988f79899081c0563f5ff01da3f3321b71469061c15b53ff21c45917c241c1551d28f68561c251d993e27931c15f51cb5add51c1539834e05dd1c65025e1c5555cddcfb1c35981c9537bfddd21b155d821c45080527c123dd4c001c058287411c25573366891c05964652861c35b25220081cb58d9220221cf52911b814f002ca04dfe411110514f000158450b781265164177dc41c357dc4116d8114f00018013cf000155530d53ae00458f4e4255211f4f40014e0bf205551121152b4e0527d2145c5102125528230e5a922dc1993b55516108214b0257ace240577a0855252521900821c9522560514d0de146e153b805224dc146a0225db7377208832153b707f8088825582885569004e30a52588582700b994251c05b998e51508955080881c05854211ab801800cd0004a4f924584a04003ddbeee3bb2429309c64c8041724a9c4485934f74403208081d4a10580d8940026300c600781a524ddeb12b589c5`,
        hex`74025f87041f002684420001f03ccd11d6f31401107a003ae00111003f50a3131010170001001f20b7531430120f101014701330110820505001a000a80414e03f2014e03c4029e061402aa070085014905a7014f01511011014500110144020103390063120401745eb30141540064110fe800106614cb5572001012be5b9f10114c0935127e0cd01b6e50009e2`,
        hex`d0015f87042600161ea0e20cf0415192e9720c000e74889d72154c34b65327d1984073d1990c60157b8d980351512d93983a04bdf05b1158852d93e806ffbd830c00e6de11557c06fffd86ec04528889390000ffd8fc8398e329eed3ff55dd00103df2ff58ff22cdcccfd5dd0011ffd5f3f35c6811c1ffff696600d55df2fe8bbf52c1c15b88990c00f5ffbf556966893e858976a0003f29cb11230132a860431905d880180038810cf04d32fcf6050de50c806000`,
        hex`a403bf87042100370001f00b0fde13f000b0bbdd0c0700c0bbbe1cf000bcbbfbed231b10bbfd0b36e0fbffffef0d007b00bb1ce050b0ffff0810db05b01cf00020f86520f0e2bdbf1ce0d0ebe50f8710fbf75effbf1cc0e0bbbf55fffe0f0020bffb5f5ffbf5ff1cb0bdbffe5ce2fff30e55ffbf5ee5e5fdbf1cb0bc5ee5efb522ffff5ff2eebefb5ffefee0b0b03bf3bfe5ef2dffbb55f2bbbb3fe5bffe8cb0fbffb325bfbb257f5522e22de25ffefcd0ff5522b5bb235225be6fbbbbefb554408008fc40bb05f22e003ffebb0100e526384098f90f11f720bf48a03400e7060069746062d18089f6d78088061c300f1bc099884f968898f61620d780680510ff88889999fff666ffbe1c803233ff0ff8801089ff69ff698998fff9033d00b9110000f3ff01005130ff66989f3ff39fb8ee3ffb0f030033ed17006e70ff9066b9ffff3fff3fe9222f108a9089730096f9ff9f9f88f3fff619503780692f99f9ef8e1c2006bfc0f600ff669988b3bb8bf8fffb9f08f7d00f009966663f889888986ff6c11256e09f669f8898666f4032e16ffb966636f003f900900086e398f66dd03121a01193980fd632f30730664ef306f86af30960060017f003`,
        hex`88031f8704200036dbf9099c7072bd63dd0d411d952c14ee2c1eb1281e60f70166ffef0ef82799d82f0eb21f2dbf1c1014cef30f9828b5c8682914ee5820b5381061d755be9b0b003009ee5ef608a3b0effe140efeef25ffef55e2f9f5dc0a14de35d2fb5fee8fb2bbff5b1cc0b90e141ebe7f55fbbbee2ff5bbbcdaffbe25bbfb555522eef7eef25b18e155e2c5ecaf2352e2bfa30ef5fcd005b64f13effbc200ebb5a9e5f02d0b8aa19006c60c8954229d13fe1ca08869908988f800f36ff6bb267bb5896999882e840486988f1c10fb68b31c10b5994203f81c70323fca17809b9898a602389f270712143097bb3f32e35d6025031b00ffffffb92ebefff90ff0ef23fe33338f509999067d997d073ff3ff22f2136e9a1c50066004ff933a10dcedf6bd091c0099ee99bbb91709fc08c6982438bb9b983389699932c6613788011068ff84f700e986aa0088156fa0f7010fff6667869888400341f905f68fc0077088f805e10e345322e78998081af7070199f0f402`,
        hex`08041f870420003cdef90c9ff005142eebdc0d481dfb21f906fbccde10260ed7483ee0231e033e0e2020ace897d0bbff0710005f692bcefbe5bffc2db220602fbe2b950f72d327e5773a80e7ef25fb721dcffbee5ffedf0ac3e7efbfff5deeffb0e5ffef55f3e5f5203002be52b55bb5ffb5ff5efee2eefb5efc20001aef33feeff5deeeddeff9192ff5bbfcf002eb357bbfef430e222db22e2735fe47de52fe9b2e5222bf32d60ef288a14b5ef9004b0ea21da33ff2be5fdc45a4400b55f301988f096066f63518dc4339de6fcb96995a0d068e3b0af80006ff32d424662f39f0f60080862000620ef07c31946bad723e1099f688f9dc84114a09e033f6349e60ffff8998f3ff86ebbbf39f330000defedb00d0b5809f9f6bfffff3cf03f7101271f109840a4fd10786386f2300e9336cd604030f6110ee89b8f8740072f10389008988b8bebbcf9fffff89a0f8062100899889863be74d666fc128b066a2e099d205299820f0001f06992610988947689669c883c4ee0d060f3df9050094463ec07376e3f309`,
        hex`00031f87042600230b301b1085e161f94dd06b13b1d16206800683e5890ffad07b0b064f0342eb1450c0e5cc798009644914898806687106761e370844740f00961440c1bf39302802040a6048b93d600f0f60896988b602ab1e7a07e135c16fa003702e14105210a2038698d18682061420f65a6f1100b888e28302e58c00422e682399b388df6900b025bb1490bbff1f88f900fbe28c00263801137f8bf983f859bb2b6e0afe3a588fb98e389f885ff9fedb08ca6e80693bf38fbf88efe55b25fb3e000bfe0448f8fff29ff825eef1ebd00ad10c83423ff289ff7f5ef2ff2ebffbff1a4ffdbcc50668eb52e5ebefd9b23b10e730feff920d0055efe2ee32bfaf5afeec3e7bffbb9209bbbb5e0b14403f2b55bf25ff1c1d3aba8ff725cc0e90d85e55ce02a500eade95f0471ebff6c8f902dd2e37f900cfedbf19f300ef5fe91ff304013037f60214f0021c0551f009`,
        hex`3c031f8704290027ab2a01f02171c38609e190ff57f500746397acfde1698e14f00198690f2a7a0b122ab0fb8ef56b9806f07a406208a33280cf6909f909a300ae2ebbff66eb2489f6fa7714609808df692a3d000b2b12886c0c98323e986e2224039f41052a2a145099bd06813331bf1420732c9b028b68e31114301e182d88f636fb8911e70ea150df89983ff383e000fb2ff9fba010dd3299b8f83ff9f2cc00ef3f0ae3486099be887fff88f6b5bbfff2237ffff9b8f3ff88f9b2bbf3bff24f0062528fff238fdff8b2bb2bff1e896fff7f229ff6efbbeebf6a7a7bccfb0307f8e2bff214706fbebbfe9fbe0fe52f6270bfd0fbeeeff3f8070fe2fe0079d03b52f25bfecfe70000f5b88a4e005bcecc7ce1082799fbef55e22cb511928daa552e1e19e96f0f3670bfde4dbc29f000dcfe65d95a0fbea2fd020c19fd1385f304300f51f009`,
        hex`00031f8704260027fefd08da3193e3410fefe331156feb5dde291069dac4c89744cce44fe58f360227d00900ab900f54710b144b909a61b048de0ab0070024f9140c7b37ff085ec79f88687d028b28706e9688c89801df29846e80c813f4125bbc5c28602600388369b21abe1300fbcb0bf02c89f8ff8f69d50fd608becb190b4434bffbf78f98ef920a52bebbcffe414188eb8ff38ff6eecfbf2bee2fb80e2d4d398bffff88f85feef5bbeefc240e91449ff32f8898efdf2522be635e6a77ff23df8b98ff25e2878810fbdfff338ff92e61b8ebffaae80a0203b9cfd60ecbcbbe52e7b25bf5a90f28a033f35f7bb2ee9bdb3f5de2dc51ea8f55fe3f0fc7fb007e4d69b0cb1206f301deff006ee8b2c002fde144f3020014f010d7e21aed`,
        hex`c8031f870428002f44c48ce604334617e00ff044fe073a6212e59f9df002ef996f660816f00069f66f2b899617f200683a11065ef6001810f64dc2b00fa5029686f9865a28b7b0c407fff60b1286d9a56e4808f0ffff11178609582d792e1720701e30f33f8f1810ce1726fbeb0d9419a41ef0fe1bf9ff48008909402837231820df669e88f3895d0708f8f4680eeb27f21820693e88ffcf8f988988e91e4a28b032fdbf070900f939bbffbfaf9b9998ff77100b4c102e7c18101107bb6f23fb6f45035d50ce0bbffbbf1820ffea13eff33ff2692f10e5ffff8fbffbf2ef920ef809180039f7ff926f89105392eeee8f52e52e2218101e12cd4dbb7f3f55ee3eef22ff4800beb020ff96f9990fa500ffffbb2bf5ff5f25ff23fc1810bf2d3808f000d0fbff52feff25bfe025fbf9ef771fe471ef52f2ff5b9f0250befe2b1870c912bbff33ffe05d0e00bff2f3eefba70015820c0b50e53e6e002efebbfbefb781231a4dfb18005fbb770046b210180067fce3bf47103190cbfc1100db20f3f5d9cefbf52db0cc0dbc19b2200ebafd0203c462b031f0a1`,
        hex`b0021f8704220022b893eac45a13d388f885ebb50c86f2d369995bf3ff3ac096b9620509d7a67f68898b88ff8f0924957f89f6388ff8ff8f6580ff09908866b8fffff3debfa580f99638560e8b687829502f13b001ff6f32ff1400fa217686b405ff22fb960876b080898f280023bf6612609506f00b8f9e00f6a070c70260ffff668688f93fff0898aa7103003a02f8f6dc90fe04083ff099f6efeffe7cbc2410e5d18b0efc5f691b333fff0fefe0fbffeb8b99ffffbff92bcc1a1490229eef2b357e14a0d0005535e9253f1a7e3b883bef35ff5ede820efe7288efefb5f65ff255fbb3bba57e52b55bf2ffefefe55bbe28802ef25e3fee3e5325efb250708f0f9fe55e9e53e214008c802c3ff20f30ffbf553c009e8f7fffb03bec55e2bb14a0f6290bcc5ebacabfbffbe98bbfff14c0fba604f000b9afbc2f003003b00af900039500f2fc05`,
        hex`98065f870446002e64fa1fff4cfa1b05fb40eaf0345a80ee284a30e11c4ad610da2056102afb04dab02fcc043af8e9ff251820ece9fe52f9f31810e0d952f559fbbf9c6200d4e992bfe5a810c8e965f3bf5e7a10bce965bfffe27c1800b0c9bf2385e6fb421a7ea4c95e52f8fffe5b20019e98e993efe25e22008cd9809f982fbe5ff568015c995effe28080692fbeff05fbb00f18a05255ff80969d0868f901f58f89d5025ce98007ff8909510650e92803510644e9cf8bf968863f0738e99806ef960860f02ce98b6999ef890996f917b0c0bbbb3f88989f880006d292ff2f7f8b6898899890f618b0ae640599988904046917c0f9ddff8415669609e8a5f699ffff9f988888686696904da4e428211425b3806d0826088841f8d60552a6cc28470053be86c018667710688630604e258838b408961800f9f916c9ffa80818000688c5b29c289d190f18b090187610ff3c34631830f88f38b3bc141250bb900f8a4788b9887f0606a21813f07c139e5f9e26ff4224f9aff000906f2b5488a410092e512466f0960c71889c09f7359f9999006fff63774f4666e1968804c316b1b0e116066000f1f6af0f9dbaf81666006f06fca9b4170069996906006f3e5bc499969996988d00dacf5b9699b3056966f50509b4b1df69698698666aea88989f969688689650081aa099838898560aba013c0445807e11991f88699688f93402179047007f99669698690f805a72ee4f2166699991006f89696c21092f508988830b9f96a605f837000581b7002f22f36999f1663700fb07a490ff228293f8c010d430b171f62f22f896d7886689ea9099060c96ff9e8a02989608f0ff880c02899679006f991d010f9879f82198de010366998960479089691ea200f9239f9988081ba11717ab9f224800f6c0a1994700f9e32f229c0863b1e51bf92232f369ffd0d7ee013f22f69f0e50fa0169f9ff6cd7`,
        hex`700abf87044a00460001f012b0ea24f011ff23f011bf23f00fbbbfbb9e23f00ef0ffbbbbb0f00e2300bb7023f00f24901fe0ab0050ffbf24b03e89e000f02ef2bb24a0f3e09fff5ff2532224f00c8a0025e7b222fe24a08fe0bbfb2df7f22ebf24f00bbbbbfb5eef22b255fe24f00cbb2f22c7b2bff5248083e14800bf255fbefff5bbfb24f005508810ffef2332e2ffe5bfbbf5bf24f005fe47002e522035ef2e55ff0b6af005ebb2bbfffb2bfe000022fe53fc8ef0068400bbbfe20f00005755fb2fd4f007bff900327410ddbef8f00afb5d5512f20cefbe7a15010537f20c3bbbbb0fc5f2108bbb0b52f30ffb24f011480030f3110cf447e020e1bf97f30c6f00c0fbfed6f00a690096f9966969fd6623f009606689888866fb99f906f40a6866888888776998ff24f00a9f69884900f7fbff8f24f0098688669fe788f83e48909be38988997f8888eb22ff8908b3f008bd886b102bf2ff9823f007f9ff6688988f88b83e6ffb9f986af0076666886988bf88f3ffff8f8820f00206fe6a109689986f88f8ffafff9f880889f00208481086ff88689988ff89b889dd9923f00108f08606009096be6b00f88fb8bb9846f00200fb006f49106f886989886cfe00f9f0066f0ff20186698b01e90823206be00fd950969989fa46f005804d608698698906f624f00390082d50ff998088c5091bf10380ec903f7115b09809330008c0f20b0e11990980b6c3e206921089f9bca3b2e04611f3c024e0c1096d1056b29fa0442029109988d22e61085d1024c0680610f888e02550090029106cb01f21f06f897588e7309f77106009f0c510d65c70990925208801009869fb66ff2e0098f60080f67b08f0977109806900f611db6699010066ff0a0099f6f50f9310099d830066ff3fde491066f6ffff532099087cbe02c1b30f8069fff3dc10d1667a00bc3021e1f60300220f7e200066ffff8698991d01fc37213fa2686f00982ff2a9ff1800b6000f6d109f04000fbcfab1a902ff22f3f68e4296e3680f9223b4002480f9628fbff82ff3699f098f0098eb9996e041866da0f826ffff9f2ff28966f66f99f36966acf202cc106f32f39fbf238f989666986d1006f980903191b0f823222299b79f88986801f6ff610408ef909900f04ac0f8ff235f32ff996669a404868a01f166ae1075a21b223fff986f6b6699a8236601006ff824004225d0f96a004900270021009f95f20533f6966500d61109966771a7e813666626004810ff6700b240b7e1fe89109666f696ff6f86d3809fc2f5068e0096f82366ff006b70dfe023100112d5c0`,
        hex`28051f870429003f26fa10f4f60b27e20071e96ec83dea54d76ecdb8bd1fe048be9a7ce0bb20f00930321f0020f00825efff55f2bf20f007cbfb5ee7be522260f00739005f25fbe1b5204025ded309460925ee2e78ec5ecfe91f192222bb5e2020f640d85fbe1600ffff5e22d8ba0e203012bfebbf1f00eb220f52e2beef2000c00ec2b93511ffffeee23fee52f22ef1f5ab092080ec2ffbfebbfb3be2e2701be2e2e5ff1b20c0eb2eff9c00ff971fe5ff5e682758f2029451f363005bfe432189fb9557a802ff8380c90fab200bf27e558689082189ff00fb0eda0f94ff970468f62070eb009bfc0b1798fff3dc034c54bb3ed310b10c00f03f136f9d0ef18bef07b9217b110c33effefc270e7968f8f8ffbf2ebeff6f0000cceebbfb9feed20e33e30d5f709688e8fe090e2222fff3ffef3ee7bfbffbbe392090b8befb77ffff6f6600ce0e00d0f1005f668969883b4f1ff60cf7057f66968888f8999f68fe068041069a04020175542ee5f30f2010008620f007998620007ff005ab151109897968c9f3070a096998898985f708276f996610066afa0a697db005e9096909c6cfea0f68b41aea20e0a7e400457544f90c01e0`,
        hex`38065f87042c004713b099daf301b860dc493395f30b89886824f00f885398968feb7ec4885f156f8ba07ef6e4969689388f6847b288889ca9136f11ff143deff5038e10683efa02feff9f660867f407570d6a21028e5806092cf7050080f9003f6666398bf88f8d73a7e5bd89900098b98b38500209acb1f0015e33698690003b241006385af60041410120b8f39fb60224e0399689412530f33f8b24008fe01a24509824202ffe2470d1e1ae01da2420f224f00a88f6a206f83f93b388b4b04b448924208403860e7b078f680900ccb72de9128d107f966988f98688ff39d9c3fb0b73145e00de185d05669687f6e90f98bba409ba557208f847f6ff09650e49805b09bbc8391a4651f9081030bb7299d80bec99941405e131bb5c7ee52440dee3bf9dfb575dfb5eff245062ecfb4e4a30b2bb5b485049e0cb25002e0800ef25bf2420bf24c0b620ef00d0f2bf7a0ffb5eb27b2ff248f00520cfeb2594007fffbb5bb5efe5ff2480ce1491f9fb2517016500252fb355f2444122ebbd5e142dfbdf5ce25b25fe24f005525feff2ffffbf2400f2ff5efbf5bf6cf003ff6f5f22e57d3ea1095ee2efe2252440fe22e10b25ee5e2522529f52225efe5e2d3101e031f72f25ff661c2225b2bb3beff254fb04cdfe2e3c30b20033ffb5ba3292e0bcff625215fe0803f20e50ff01e7e298ff11d50749f01024f03300eb962bfc0a6df01e`,
        hex`d00e1f870456005195b301f017d4029201f017f92770eff30e90b6ca5efb0a893b690858f017896808aff0145820862cf018666607f118942d4dfb0faa2198dc33f1127a33886886daf018f606222cf01793daf00e0bf90c34bf0b8b51abf92b422be0bf2cf016b50a58f013641cbb2cf016dff053bebffb2cf015f3effb25ff58f015f022ff5eb27e2cf015bb2bf25222fb08f1137ff0bbeb25fe52fe58f013cec00b25b22e4c0c2cf010c0bba6330c22f2b2002cf010bca50c22cf22b2efb2b00057f0115f2fcf25b2fb5e2c7068fd0a320f9f55b22f5efe9ffb0f281df23f0050e5ee5ff52c50a3fc0b2ea90b25fbbf58c009aee02900522d00ff650d2fdf89fefb01bc2d0072fa05b3fce3c398ffffff2c0047eeffb02d0015f50b4816664508e93b09088700ff09f5096ff999ff969999698696fc0ff2f21cb09803b4f50796f9339f6788fffb960a9d2f0ffbb46cfe67e9b9f3fff3f3b92eefbb8f89382c10eb1ebcf5fb7ff200086739f9ef6f88dff32622f2ff0120cfec17f3ccfe08000ffeb70f202607fbe989c81bfff6339903e61100cc02a1fc035e3c989fe323bb8b2c00c307e41410adfc08e2083f96b88b8838f36e0c07cb8430e52c00f905109a1c5fc95eeb9007886896e40c43082c00c3cc38e12f9966896853106f75082cd03a2beb86b2008898963608030a9497f70d550068023d982cd03de88800016064ebe8e62c60dcf00c153d59f014652d505860b1e01fee2b909929328984f006462c8099067e377a0e58f00f09124069968c5058e089d9b0889fee10062cf00498862c60d43aaa0a9e0205eec8c0395950b24c889e2157f0020f636566624189f15e9e01ff88dbf0021fff6066f9ff930acf60760acf889f326fa00b82e0f900e9f6e210b271962c002f22f2742403b6e16863ea9996f62c00998f2c6f70608869fd30770e0ffc9530f302f82f22628f9872f5eb990b1d1303ff6ff677423d99c9023f22928f900145db684a00120ffd0406de4a99962c00c8840074c2193b6f6b2d834098969d999c019f22f6a0d24805f927ff6f962c20954099171c0801818fa0027ccb0d0cc22dc910ea1c98422c40f22c00afca2800014098d20d350f571099a4136f8fe6f1008000e801408d0c350a982c30f9f988e0b0a4fd412d606c0e5700966999a1960d057be352352c6086ae206046ab04f68969d2f9602f30f666107f9908988698f9867b132433355ce0968a0c6b03f0b7063b102586d2f30206e446a51409bf01dd10e82b00f972e5e1090e33f96f66f03000370d55f406732fff9f88f8936f965600390096fe5337fb06f88a2d0688212e96ac94d7e51e92f611995554892595ec08a06ff70f55c4a852e53106e430962b70f87ff506007f80f609809669965af511c180ee0d89062e9527f5033643068088b006d100a90386590530d1babf6f3e72238680f0ff88750f3df70280a2bf97213bd701e0346166262af012ff0076f503`,
        hex`1c021f87041300315cf309edb68a672e118e9899891c40e03138118e4799998993302f0d7248bcad4715906901f912205baf09eb26115eecd1021c01ff094800efe5ee7fbbbbffbbff35bb1c40fd68471688f8f99fbbffffef5e53bdbb3bffff9325fe113e8602967203cf06bfff52be5bf2effecbeeefee55e5ffd547608688f7888688360c22f55ff2fffbe2cc2cebbb5ef2b6114e6889c2058888ea0bffff5b32bb2fe225befb95ff830e0fdf20661a02730068ff095c25b20bd0eeee4fe222ee52651e4426fb40164f8f980f504c0d062b33490e741c00181633da0defbe8b2d03bdbe4a20fcffff32984c6fd3e3899e06310d0fa06dbd259e1c50383eb3fb500dfa03becea6e288e633950d0110eeffa8e4bc5f046a2d6f482f322610335e1c60660ff0f6530109697f082010f34f111b9638a42043`,
        hex`fc005787043d2b53f0663cbc044055bb0400bf0850bb0430ff0450fab012b22508e200502222fb0025040050252200e0ff25e200fb2eee00fcff5fff00bc5ff300bcffeffe00bcebfb00bdee0400bebbfb4300ffb0bbfbfbfbfd06feb5bbbff3ff2022b26fb05e55ffffb0ff5e2fe0bbef2fa9006b0dcd0dff1e072f7800ef48f219ab1104f0043084100440f3f609a80800860c0430ff0490bf0400bb3e0400fe00ff0fb0aa0ac0000256230f`,
        hex`a003bf87042e00260001b0807788180001d088118114f0126f881811014ee081113af00068622014e04ee0884ef03900114ee065004ef00190c4000b4089987650db99881e50f89f14f009999965090930f012001340989913406bffff6260096150f80f14f0094d991450ff8913001e4099b830c7f8ffff140076501a31ff99e8b01014e0d970998820999f889c14702820889f996c001460982f880888891400f9150114f00cf1981410d800149088999888e9f87f00b371895e00f999f888b10014f00c50100fb2008a00b480f96fff0900f950609f090411a79f990fbb102550892301fff22410902e0014f009998898999599ec00ff8c01ff15600100f97024101410560167428808000d104c122014f005ff0f52001400f014103b88ff4f30f9ff9fa401141002bd00086440d330294114f006bc710c80`,
        hex`a003404829a5d570f801296514e0c6c41120f915911114f002c0d0e608119cc06100018100a08054433c2014e048d911d00114b0006dd91048f9271048f98248f9ffc4100048f9000e0048d92310483914b048d90c198048c9202948a9338914c047e9009100`,
        hex`a0034a4819245dd8885d289fc48814f012300104e5e00df90521f9121818b5f5014ef0001c560614f01110111848e94e1048e9ee27301101896f689889880642208818330914e0477948097e30019f1d002f37c828324734c9695714e07848d9b20948c980009fff34898eb741ffff8014f0024f605c39f825ff090008b2402820f848091400da1f4199340998891400ff98c4170b14f00b9814004859145088895a48c988340998f9fa090014f00d9e5000f80ff8ff3b21b470f9a39f09d90bce034899f94829088634f900ff08db0014f0064e004509994c53005b058880488917000f4769c09d46fa1a702914f00448397c458fff49f86400483999a401141098b306590164404a4b0f8195030014f0010282b2095602bf42`,
        hex`f8021f87042f00205cc86f081bb9090810d0b9b411c1c8e3a00b0910d00817c94e265d60187338a3652e106e67711040367c5610e01818011020888968d6095e9089ba0010f0021a599892f1a8895c38735788880810308f4810f003b2082f4008db203e30f010c0e9884f4010e0f09621808f88ba9e60095c1889880fb869ffd198ee04a117111188c4078989d0510973004a0010e089d2189989f9f8e050a608ff989f89f9fc4f2130208999f98f98f932a2000010f003d608f9091808a0401d894000990ff010100948100058552810e0f038fff9b408091e018ed84899ffffb208e700d4489988d408e318d088091e5a10e03146f00c1030c46890f91000c048c000db110010b06070ad21a469`,
        hex`b4039f87042f002397e070e8080910920014f0108047f90320f901623014e048a1e5f9e84ef015113a0014f011806e8946aa68881114e0460814f01288e6088096d9b40827e02a0814f0120b0827e0984214f028ff9b22d559bd4028200f2040a008301c09240a7d08fc7980140099438889bd19824814e0ee40885c19e398f9be34704a5a198f98991414903a109914208f810814f008961997ff8f9914100852615c299911098328736a5c1990443114e0848903f9ff9449846914105c09d1297069825c390ff8a80110481914f00bd956f024146070799014307059992e124f100014e078b05ce9`,
        hex`c8035f870430002447f9378047f9150b18188df5010114f0024ee042164ee0110133e94e0014f011809086aa684709ea01d09832610f14f00a888909725950f8a757b478f00ff0764500b448bf2320a95a4714f0084e8014f00ad707b03b6014f004c6603a60ff8fc66088481350ca651430ff7f3814f008908e05cf808988f99028707a999fa79889981500c7819921098f679899ff97828219f99f28005814f0025b993b00f98f83a9006410f39f897600b691f9ff99f9a50f1420ff14f0029869f9700909803c01401184797009da1016008449994011001400835914e098794e10f9187164ed465d0b09b640847990ff3a0a110f3b409d00f401f0c73014e084990006207099`,
        hex`a0031a48f9521148f9d7988848e9260048f931150948f9e58048f9028848f94b543534e90414e034298f487950704869aeb334e90048f912`,
        hex`48041f870422003c1510b8e0c0e8e58820f02c18a5a019e6888118cd0120f009108167051cf0058f984c20f00e411088182039917711076998824520406e381911210013290f728240815332ff361f110f1fc9ef101888813e50f9ff1083f1f91d067d006d0120f015030688ae471709f99fd70790da131f73ff9824a6a60a9009002000c59f2010981508881741708898eb1190cc17f1d320f9ff89a3880f20f00e699a64159920009f8c2a08291a9988e7c796093d08ffc38f8fe0086004b9895e6af1ff3fff889898f98952095f06ec20f010c6eaf88f20109889895c1f20faea89818820309f182aec01e02040ffff20f025808188c7988909ab2011328be201814af70001821911acf204051001250261f9272a24f008830a20f0251011a532404e6b20e0af311b0a23904de1f9271a0020f01406e1a310096b`,
        hex`68041f870423003cc71400c984e884210020f02d1120f00b41c020e041f00d100621f0098f9820f00e411082c0ce0727791082801559520833590f823020909227f83f6920f00e21e0f0f9fff09fa1f99d30ad0124919a10f9d01890a6a917ffff3b1941a09077089ffbff9f20108899ff99ffa820f00e65a16209900c18fff320f96fff89880f8aba89009a088840007804490a993e0886a1b6090fff9f99ff8f9ff99ff9e18f53197de2b208c809f8ff89e872097f0620f01e901c008f88981f98f99889891f201aeb17000220309f382a01e038002010670020f01a1e039a88988909d32a20b0129a4ca25954f30bfff9470a20f02900c38a0401e0333bff42b0b2e93b0a23904de109f9471a20f02800296b`,
        hex`a805bf87043c002b0001e0817b180001f0018018118118f01aa3181118202fe017008846f002810f1818110818f00875e0600061f000f22e0011011062c0111118814418308cc0813040620018f012887620c618e068880100180092c066863966aa1018f0166088683831aac0a38888f330da402e608693308fa98818f00cbc60064d2068185008fa1840661810f068f60880a4da40d450087c2007001818b0684f8886ff88950018f013601c01d3666847104d001818708086bf6666888666861810809c189048106fff86960018f01488bf66f6ff06006818a06ffd066d00666f666f0066eb66661880601b01fffff6af6666ff6f18108818f00f66ff886866666ffff6ff1f0f6f868888d8501910010069f634000120186851ff0f9000dcd2001900f0fff118f01060f613ff8f1800222080186060202422ceca000f80f61800bae2f60f8700680618407ae31a3318f07c084218f01880d62018f03181e4486388e0f43303810818f0035b338ee046e018e06bb4004680`,
        hex`680387870424a83526e0c970a8c4011818f01088e10de98881a9f503c338f6e0c318016b3818f00b56678b408fff4218a0895c00cf280b380e69890e115590d3070018f0128984389fda089a01a0989028988f050994a989ce5d28f98f9846b08429f0f9d4d20818f01288180099311598982cd3707020ff99ca08882e1068681e5b2599ff8889001418f0088488c46c09720898174074a87409f9893c754078a89fff0f98f10858b204401922200918f00d8428b90078001910149e3988a8f9d904f005007898bf31c39900067918e097b8a9588ff80c19b0c16880f833e02a19f94a18b009f0f46918f0149018a0`,
        hex`18005f87040400040a448004200622100000`,
        hex`e801bf870414002a000170bfddfb0a50ff00981770ffbff7fbff0e0910eefbbbdffd9b1770bbbbbbfbff03be09008bbbb8d3ff153011f700f1fb1910bbe3eeb6bfbb8b88b8dbcc1610f2ff1c0df0d8d1dcbfbbfdbb1400bb888888893ffd111700f0ffb1d39ffbffcfddfbffffbfb98bbf88889988cefc2f103ffff31111f3ccf8fffbffdfd3f188889889eef7ccbe0f8020f3e11de1ff938c88fb11cefd88bf88c8ec88ffbf18203efff3e1d311e2c888bbfff21ffde9ccbeb8fff399b930304800112d328cffffbf1f91ccfbbf3bf79999991840d111d133ff99888c8b1ff1f99fbf9bb99989bbdb1810e0fff3b113fdbfccee8eff891ff199b9b6b889f7b9fbebd820ec111100ffccffbf89881ff1b8ff8898bbb989f8ebbbde075110c18b881800bb89de1a00fbb9d3fc2061d0e1bf8fbbdfbd88b8f6009bf7b80fb15081fffff300ff00808888e898b80b2db08081fedf54501116208e710601f003f30f18602ff00c`,
        hex`d001df87041300290f7090bbb3bb0f9cf5029303ff3f0c303e8e7d600130ff7817a907b1179bfe6833f31b3e01cf1d883dffa907ef30f3bbcb035924fff0fb1fdefdbfbb1175fd3000ff9f069998896a20ff3efb111131c9feff4dfc4b00ffbb8f0793070c4024ff91d3d1bf8c89ffdfdffdc19f8b8ba2149b01fe7024111d1132c898f8ef1df2c18f1710b9b8bcfe5874b28cb8feffd18fe6d727eeebba305804ee3b88ffbbbffb118f99e9c8efccbcffebb236d1d3f1df6fccc8cd8b1800cc8cdfeef3ffbfe9d95030ccbdff5b05cf81cebb58089bf988180078778988dff1bf3bfb3fd707bb8b0878779107fe0a068b98bbb33bb9bffc1870bb05bbdff19f88b8bfb899b9bb8b0b31973fff1fb198bf9999b88bbb98eb188030ff1d4e0088d58b9f049948a00f9752bd8b050f18702078e7`,
        hex`0002d787041590c70e0a406f0bddbc177033bfbb0e25e8f6276fb68b89845f03ff2f037f2795ef2063301020bf051069033b41cc3b418606c1271620ba061cc430ff01101d11b1bffbbf7dbfa61799b8c8cc031820ffd10df0bfbbd8ff8fbbfe1e8824cc9cff1024fffffcddcfbb9bb9fb1dfffedd8f89c8cc88f8fc420870241d11f2cbbc88ffcbe1f9118fec9cbbd3ff8bf1050100e370042133ffcc8bfbfffb11c9f8bffff99b9999fb703491ffd3d12eee9f888bf8ff11ffbf99999b9bbbfb9b0c4810fe111d11ed6f83cc8cb8e804b8bb6708d7bbefbb0111fe6a04ffccfca205002599b99b9beff8fe3025811ef1dffc89887c180048158bb89beffcfc137fffd1d300801cbe5004ff1c888b98bb998bbbfbf681a877fffb898b0f7f00dd8d8888f9bbe2769aa028de09308d8889213b66ef080382309091f70603a9f714`,
        hex`90021787041ba8f5023341a07974fff5149af0640f47f03330efc490478003f6542580080b91f3ffefff2e0926bbb8880c71f001076b085df38704bb8e8b5361f3382877bbff892408fbee9b6150b1f017203a18a8150fbb582081490390071920b95f05c015f059107ffbe1ffef1fe1bc7207f33bbb18403035913f8efc971be19f790089184050583d3fc9febfbbebbe17001830fe50481dd13ece8eb818f3d2f1185030652eeebcbbfcf2051890edfbf1131130effe9988bc18b0d0fb11bf1d0100ccee8c20089bf618300600f0979f1ff18eeb8bb81b100365b10f00107fdd8d8bbf89b8ebacc146e734b8b858011890735881f8061418908d78e887f2050818f009`,
        hex`78029f87041a002b176062740b40e8f513d96417965e962ff60c76e02f18f005650347f012018ec018e0be0b54f10428d82344777660efc8240f94632b10fe0606fc0f00f66b8bb8fbfb02de20f0c10c00cb4d8818008ffc6b185804ef18008e6808e1efc0c007b008040088eef015fbcd0c3828ffb3cdd8961816000130ebb11800e3f3dfb1d33d8bfe17103b8bee1830e800083020112db3cdc13120938b183050481e11fb92bc18e0e3fec11d11f33fc860008d20989989b8fde8d845d31100cf969bffbbbbffbb8898cecc37ccccfc443111d10911a800c9c11400a700ff09066381e302ef80fbff3f400869bf0e7af181ff56386b66b9bbaaa13d0ffa34ffffcb0821a250d2`,
        hex`90029f87041b002b1770aa640e1242f0043e17302fe00318805e962ff005250f5ef005035ef61207750ff6b01860750e1ea010479030b6bfe904f63da1302f0500bbbb9ff8fdef6cb1ff0f003399bbcf889bde8813423706fcbb4fff0bfc3f7e084004066d30df810f00cbc14f08cff1d99b6a081800eb006828e1ff77b0ccff8907ff9e8b9035fde8181033f3e1fff3ddedbfaf183fb81880e3f3e147de3dcc1800c9141830f86848af1dd1cffc18209349109853e8bc48453005b131209b1810d7cc8cff9025fe480500c3fdfb18109feceecccc987c6209f03512110080b81810ffcbeccef9ffbbb9f9f3fe0f4910ea22b0b9b9bb35ff0100b66305fbbe9a063a98b3beff2e007809be0980970eb6fc0498ff4709d8b030802035ef24800ff3f110e00b10b0`,
        hex`10021f87041a00282ef0038f671205421460bb81445006e934ce04bb9c67fdfbb1136bbbbbfffe0b64a8440c000f37058007fbde71467e2700f92f009f8b8814007c5940a503dff13b6fbb881478f7033b2027002ef3bfbb12156b988814403b19049fb83a10cf99e86c0e29385c00bbcb9bb189d203ccbca143d0248ffff188e9ceccb8fb0ffe29319f8bb88839cff17feb8cb8bbfb660f2521ff1dbcbbbc8889cf81bfcebb6bbbb9bb61208dffd3c8ecbb8c88cfc13fb8bf99b86b3bea201808ffe3c3b888cff13fb8f78b39f93b1033f3c11d57d132cbac00feba00997620f7e3f3c1f0048c8888cb3fbcb988b89bfb0425ec14bfbd8c8bb8cb9809013bfb988b084811ff9899f9ffe38b9939bbb98889cee42481d3d15301ba079899cfb888b8bb72268212803feb23bccd350fb2770f0081b61511dbb014703e001420bb7d082db7818f88b888d6c1efc0b8998b08e2e0e80e000a40`,
        hex`4c025f87041d002813b0f03a200214f024fe14700d7534c6862714f00128a02ebc34f0bb0f27e0f059050190ede04f10bb3b14a0020fefb9befa030b103b00801430befdbb3e383f0eb3bb138b3a4c30bb01409b88b9ef055121d9ed4b183518b8b84b0888003ff01c01f01f8147084818feb715ef81f0ff812fee7bf9de1470c8bc00b3d8046f839cbbb814108f8e3f082fbc0800e3340531230801109fceccccccbbe2003828b377ccb9bf3b008c8bb87b00fd0f1435e1bfd8febbbbbf3bffbb9bb9891b06eeddfe14003e8bbe9e309989f78bb80f0c058113e1ffffbb8bfbbbffb89899f7b8bb8823153e11d200ff1decb8fbfb188f88bf8bb9bbbbb803b2461dbfecd1f21d9fb83b0088fc53083d41dfd13f00bc89df9bb99bb8bb4f6810fdef0d00c0fbf106bbb8ded5fec8510fdb14b81400ff03b9fc8d416f59818898db54f0009fa1`,
        hex`a80524a8f52701e0fc17a0ac74fb0ea07f3512c203b818f002b3039818b0be45b103a5f96270031830310598c803d31a19650f8846f08b600520081880f5030710bbd6058888db8cba2551ef18100fb08b60158bf788eb011850ffe0fb0fca18009b4835be74301810b0bb4f0f9008b05e00601009fa363d019728fbb81cbb4400a7157d094825df110d30bf7c0877fb1c9f5f25bbfb0b9b20df3fe103e0bbc718188ff62f30bb0f8827fff1136fee30003bf81ca715bc3b997d9b6838fed1d3f3bb1800fe48108ebcb8bb988b03ca1810e348053ddd085206bf8c7f889b9b8bbbb9037825d218008178106000bc2010b9fbdbf00c603511d130308efb7fb3bbb9b98bb9fb4820effef11e111810f818ff3d988d0099b969fb0826e008fdc130309f3bbb998b9bbdb91745ff11dd0058201cffbbb99b999bbbfbee7c94671820f91881bb889005a7fbde00b7a96a01889d09bbd3bb0318805f10000c02899867bb8b0018b0e515e18b25079418c086200d7ec8bb57909090fbd8c8880ea951f303330d3cf304d10d7d0030f0032d0001010118f00200e1533ee4d90598f30318f00531000ef40276000111cdf4031a006ff4035f4048e0a74048e0205fc02de578e0e7f4072ef51a1077d018e054a8e018f04d0018f01c0118f01d0018f018`,
        hex`a805bf87043c002a0001f002b06c160018f0180c0b30f005bf6b17f003f78eb6b956f0039f99f900ede017700ef3475088f900fdbf1870effeffff0300ff00f0b88988b8e3ffc61870f3bf19002e001800f8defdbb1760eebedff1bbff7e5e00888888b8decc1860fffbfbd3fdbb3f00b0f59b18200c1750e0bbfb1ebffffb0fb0b08918100bfe2f60f0bffb1ef1ff00dbf09b181088bb18901ff1a7bf00ff470018c0ff1800f0f4760001108e1530d00000ff7fff1fcf11ffed8f1890ff30d10d101118111f77d1ffc11820898c0f8b20fff3d1023018f1fb1fef11f9d1bf18108cbf0bfe2f20f3c1def0be9fb8df1b11fe118f2e00ccbbfb8b0e1921f3d11132dfdf8c9b1f11f81810ccf8fe1840bef3911e21f3cc7ffc1b11f1119fe81710fdb918203ef3d1d3113df7e3fe111800cb8cbbbbfb9b991830eef3111111f72d329f18108fbbbb89f798898b1840811d11f3fb8f8c1810ffbbbbb9b8f98b1800a820c1d301ff1dbfcb1111d11d9f300099779988031920ed1111f100fd1c18003fbc998898bbd7bbbb83f7811066000f00b78b888818008e0f188001ae371080988980016e188011f9001800010086bb88f8eefa18901018308088bffbedf5fb18b0010a20888800811018705f001800d2e21031001860a7900c614018e010011890c0a01880c0900018f00c47e018f0066100a960d780510118a00009e118e0303061e018f00e48e0d83091e000184050e15fb018e078e05ff0042f6078e001102f3097e12f407fe12f5067e118f003002f60b0e118f0032ff00763f50546f001`,
        hex`b80407870432a8053ec056f01985e06ee09201e00de4f00e8ff0bbd1a7f0068ff01d0dd477f00fc0f7121018f0063eeff0041e2d19bea2875098bbbf8b779986a0094def3347efff18709f19ff713897fbde8b1860b81810d826b3e9b9400718b0cb2e10bb8bb893d30d6a70001a0e2e1040a7005a5f40f0d21988fb18b00f77073a1027fb8fa03b0c002e00fa260a0d79bba906fb1027ec0958379d20bfbbff9f88fbee4027e9f840077b417017be88f81d8fd84047dd5370178b882827b9ccf7b388080f31dc02001bb7fdff881830ecfb4047f05ff381d3f18eca17f94017ddfb4057effb11701789b8bffb9b11c88cbf4087e1ff1ed1f3dc8cfb8b8daf118ff399e7098b7047c19e7017f8cbccf84007f51abb6e7097cfcc987800b9bb4a18761830fed1f10aefec99903059b8f900704781137007bc680183118f20013c0b180070571900992ffbffd1b89128032962582b1b23032607f9bb38095069592bfd2214118888bff9e3bb5c62c240378edff8c4f2058d2afa09`,
        hex`c0020787041da8151be033e07ae019f01dc8c3e078d649e00162f01e31f03ae022abf33ff815fff705fb3160fd3dbf8008bfbb006f6f189007f6ce51f1ff9a286f8b8898ef99b8deff49251f1100d7f0c1ed1820bbf025efccfe2a27183f88b8ff1dedb7bfbbffc035893b9828f3ff1811fdccb98f2dfea7fb18bb81089808bceb25f8ff1c1dd1e3ecdf3dbffbfb187805e9ccccf80ffe5c24ff1c2f113dc88cbdd13b069f88ce8c980806f61820f31e1305f2fedbbf77fb1c8b8f05bf89991830fdfe18003d839cffbbfbdb1c899838960f01281cdff7d1cfeca6101cff9f99fc9818f938301d2d01c0bcbdbf18109fb8b99898088b7a1875c1181018898898d705d7f8defe9976fb49001fbbbeed0098b9bb038c80a8ff9b3fb8c8269b089f021980df5700c09819200888e1d06000fb99bba1f101c0cccccc1c000a20`,
        hex`30041f8704260035836145f205013008a3c11ce01de0101c80f2e0526071f0080110fcf003a6304f63b7e1db0236618ee00049f1071d30245139e0540158f10337148a10e0cff103c3c379e2a8f1069c73333303f839d07013c718fffbff0bf0a88e4718781305feda08ef55f001f1f70ffebf5a050fff3f00730003b4273e70e0e3fe2905b425080f30c32700b00f55503ddde24f080be0fb4218e0ffdf89bb883bfe3a60ddedf5bf9209bf14093ee3bbbb6e67093bfd0f8d68fdbbaf197fbbfb80ffffbb8b6306e7f8ce0cc2761c109bbbfb6f11dc1b989616b80384777dfb1c10b8bbfbc18f6a065fb9e9cecc0bae78f91b00ff3bbb9bfbddeccc8fdf98ceec8eff6e60e3cffdf1381038b8f8c189e86fcbcc88f85b7ac0ee2d09fe8b00cc8ff811bfeb8c5fbffb9bb9fb38603e4b07fe1d008f8bf8d13f39ffdfbb939999f61c60eedffc8d06a80088f8d19ffb99df999bbbb8fb6c61bedff1113501f400540088b98b997998f1070150ed1ff1fd7a2afff811c88bb8b999bbf788ffcf55601f21edffd7bfbbfb5400df66088b99f89900a8111b813b88080018ddbe24189bb90bcfb8bbebb60600bc8f1c10dfbee2c1ecb5085f10fedc161f0d59f203ebf5f81c000f76f2058cb6998b1d08aff206ecccdc0920`,
        hex`08061f870430003b6ff00860f0121ee00868c044e13ff02c119ec03ae315b1f0e101013f50f8f1142fe23ff00b3eb3e6e2ce92aaedf20e303ff00d3f9ef00cf094f30cf0a90f84f3057e41f33ff00411fc41f071ef3ff004f10210c8ee000c3f40565f80fe3fa040b07d070f3f80eebd31f3ff03a040bb000fb1b02080fc01c4293f3061400bcff60fbb0f5f50e050f3efb50ea8183e9e15b9bb203010dc20400513ffebfe5d0af00bbc4a000906b90fc00f208010be5e07bbfb3f003f6210bc7f9b8898980bb00b5f708a2000ff5e090e05009f103a173b6bfe0f7f90f0731a3ebb1708cc00082020bd082060fc02b3bb6c01109720f08b20208d0c2090bdbf2040fb00b0bf10286bdd01c08001f0bb0140bf00d3fcbc18881f40013f409bbbafb9cfccbe2020b82191d1fbbfeb202089b38b8feccb8f886110e989487f21f0fffdeb422088bb899bcc98f63f208c08e181ffffb3f17dbb541bb383f88f9b39287dfb0282d1ffff13fdbd10df9bbf8bbb8edf10c8f3e9bb427221101cc52b8bb9fbe9cf690b110bbb5797cc1dfffb818f9b0bbf8bf389bfbe2000cebc8bbb896582b1f7fffe11e2089ff8f989ff8bdff1b9cc88bb8bd3f9cb20001a79fe65002192fdfc7b00cf81ecf9ffb9f9992002a99afb911e1132b7899fbb2000f1fbca10b97c20705c221112d19fd1ba00ec2000a10899b9f3bae0ffe8dfeefffb88b82020bbbf3fbb88b393bb0b21b01b027fff9fb9b8bbdff18d0cdaeb00be6bd3bbbb2400ffbb53dfb19109a108be8be33c0840dbf8892110ee8b30f406809bee9f01f9dd8b51f407fc9bb9324709ec20a0ada0ccccdd41`,
        hex`b80447870432a8f502db3216f003c0a837f601e0b6e334f6036bbbde8ba017f001c007300501e0c0171b2ef0018b8c301517e0608bba1497531f75b97d8818d0ceec000800e804fa78158cd785bbbbbff8ccd64835c80b2761f04017fbcef63025cb9e0f54d100febf1c8018001598e88c08083125cd0175f17e18f91810c88cbfb834bf30ff81d3f0dc3050eeef8cf3b8883045c1ddf2fbdbf81830ce8ebfbb9bf59b1820e318053dcfecbffe1810c8bebf88b889b87e18459113d1fecff81800cfcf3fbf99b31848551d11c52d91303bad0608001830fe11624900b3610045155e00999b4835bec8081183cc8bbb10198bebbb9b98080eab36d1d301f78011be41109b988888b38b88c000ec71f8b618003f9b88980a11d3bbf19778003f7f1081f89b89b8ebe091fa3b01ff19018d888bb8d37499819c2601b322d11efc3bb811d297424845cd780137570dd3dff20d0026e318f0163fe379f01591f01fa9f036c1f01fd9f0b7`,
        hex`84015f8704130028d2f504880930ffe2ffffef00eefeffbfe6eebfbbd39b8054bb6fbfff8bb86e17b8ee2715fcac068317bfbb8b99b888fe83078c00f01c08f0dff9817f178e34b9ef11f0ff5f81dfb8f9cb14003b1210ff9998c8fc003ffb117f11b38cbbb8bbbbe306bb9e8b77070900e36c0431f9cb13000100cec8ec8ebbbbfb0f70378ecc993d008ff62f20b60f4c34e1bfd8f8e415187c00b95305721411febb7b8efb3c00b38899b96705fe4404811331fffb8bfbffbfffb89899b88b88fe5b14ee111d001dccbbfffbfb188f888bb9bbf7bbb80311471deed1f27f1d9fb8998b8b8b8b07fe7145efd1ff00b8bb9bbfb9bbb9bbebbf6d57fddf0d00c0bb8b0701b9defdf8209781bc8bb8b9ff5503974730a758912b04f050400047a7`,
        hex`600527870439a8b5657400ebf5051c96a6ab94efbfa7f502a8078b0e60d1fbff0f17409b6bb85e8cde1860ddbffb0f4620bb86847805e974ed08081730b0030077f077e1be6b7705b0bb996025bc6010ec44bfbbfb0f30058bfc90351890bb0bf0bf8b88d6f813ee0d18503f1810fbceee48258b880877603c1df1921800cd48057885e130001820d0498f45001800fbeb353005efb304c739f8fc7c084a253035c1117fc2cff1bfbb99f97805f69010eb083035e11e8111b3f1bd30009035e99cfa20b8dff3c123f01f30009bf9fc600590753efec1ddfe18767700f9fb1810e8ecb3183575e390053d0308fbefec18007fb88cfbb88bb30f48157e5008d113fdbb8f8b90057fc88cf3b89bb9b37845ffde111dfebb8bfbfcff11c888bfb9b89989f1031820a2051800bfbefbfb6f11bf9bb981169b0b7a11bffeb11d11138c2001f89711ff899025bb9120901518ff1df8bbbbff11bfb9abbb99d805bb643111ed02f8528021b04109f808b8ac3101a71227bebbfbcc0550310b0c37184046b5106fb69811a5421820f31022bf600098998889ef92f03df018109000888ea60018e0bf8000b8008f0030f002080418e076210818000d94f50218f0062e21a248008018f0045d3818e00018f007001018f02cf7f303f80318f0f30018f078`,
        hex`500607870443a8c5ad6445b07d7417f005a9ff25a00a70fb18f001063803fb8cb08018508b9060053d0018c0f0b589b0130f08681f003d306066e824eb8b1870242508806025fbebbf18800e000f000bec10041800d3b83055df00bbdf0f000fb0983035ef0cfe18501ff0bb0b900bb0ec1730a940f3111800f8bbbbaf900bbb8918308b2621ffff1d000018ffbb3b9be91e4705a72509b320cf8103fff01cffbb8bb81c9ff65f259bb9602538cfe103dbff181800bb188f25bcbb7bbb063025fff1d3ff481077f81c8f17209b9b0b6858eb1f1c1205f84810bcbc3bfb9889ff24e3f3111dd2fb1cbf18001e9f888c88dfbf9b889bb36065ccbfbfbb8bfb189fbc06189be7bb9308c8381800fcbbbbfff91e8eb893b9b898f7bb988b1820fef11d1dfbcef11810ffb8899bbbefb9b9bbb85f25fb91dfef1dccfdbbb206bf9b99bfbb989bbbee8bea3711731dcd18003000bfb99bc608f3fbee7e7818201cb8bb8bef99b9bbf918c03f3300a398b988098a0118a0035d0599af98998b690f82c118000eee85109f99c8d79281f1b98a3f3086c5c3fc1820dde34a066ba0f5f303e50718f003454018e00d18f01d000018f0490ee418f0ff18f0ff1fe618f048`,
        hex`0806c7870440a8f502db3216f003c000cd9b18f003b6ee3496f3649bbb7bdeebbff502bbb8ded82e60a22175bb18352ee0b0030917e060c18bba1497531f75ef0718c0308e338808ec050110b98c545149156f9b8bb8cc3035ec0f18507f01f0ffbb3b8bf8183033cbb81840c103f0bf4d080025df98cb8cbf066d301c11f700fcbb184089cbbebf1cb80468288113b07d08b0081800dfccbcbbbb981845111dfd3d9528ff11bfcc888fd78b989b1820e3180521bffe2f10ec11c9f8bb99b9bb89b8304081d311de18cb3ffc11ff8f8899b9044875fdfb6010f811bf9999b9878bb8bb48207205c908700589ae18009899b921000e0121fb77811e316010b8f81138067a39110eba37d1d2f1bb1820a4f70880260e676630103f0f078191b8821698081870fb16014915888f9bb9e3bb7851bf102d41d14f88b8d3fe18808d91bc188062349280188034a21870fb03188036a8803b0018f003660818d09c31598fc2923e79dd0218f0032018004030f014fd50c6f30618f03b18f0ff18f0ff0018f018`,
        hex`4c025f87041d00262f85bbe1b5a63227bb3bef359fb7031ac6bfefbbefee0e13a030bfbb2ffbdeed035820ffbb549b06bb2bfe7a26bbbbcb1440bbefb8bbfb863715bb8b98eb8f88d8209bb507fbccfff7ff6fbbc5036b8b00006fcc83b1ccb603f8cc4100feb014b9bb00f0c1dde2e7cf8bb81400f244bbf800a5ff1104fd29001460066a001d7fe811d1cf8e88fb1440feaa17fe1ee111d1f38cffbbf9dcbfb8b8bb88e7b9b90b14004e0431ffefefb8fbdd9fb707b8b99bfd06c8041fb111fdcccc7f88f8cd3fbfbb3b7e08fd069404efe11dcfbc8b7f88f8dc8f3b8bb86204b5037e053e2a11b88b140088dfb3bb9b98f93f616f893ffbdd8fb8b886e400c195e38b8bc40050007c812b828bee9e00399b394381de6ebc32f6008b5d086b810b802a164108b601a088b83401ee0815b0c1cff8bbe8be1490ce24eeddabb90836f200bb14f001fc14f001fe025bf201c80400`
    ]
    const PORT = [
        hex`0806bf87043000400001e0f099ff01c020f035eeee194020f0493f6b33f320f00e3f20f0043ff320f00cbf3333eeeef33301103f3f33e3eeee3e3f0a0020d07e1e30efe2dedddded2400032ef320c03f203e10202050008090422080de20b0bc30710040a03e8500a5f320603e20104090364110bede2050e33eff334080edde17edee3e2000fe2070a0604201d6e200dedd20a03320a0efee0663006eee81000321de2040a0a210216e1100b301205040c0dd601020e08bee3e0800efc00001202010fb0820502e202030e22060a31020404f209240b0ed202040d0f320f0068040ff81ef1e102240ae0020903f1020a0ffd363f640a0de30de20603f66b02060e030a0124270ed662040e3d3e3ee551220e0ff2050ee3304d01120d0bdc001205040f00320906021c4205220e0e320100e015e61ddd24a60a0ee20303f3e8020f010ed20d0207e4040e01d201e2020402d7e007e221620e022d22020dd20d0a02347216420f002bd213fd3122051ed2e20c0f4fe0336003d2010e2eed2dd39edc90420d0ee2e222020841081eded3440f0037e00205000542e24e3a280303f2e8500644b23f671200f1495b520803320f00df31c5001e0cf740022e0`,
        hex`0806bf87043000400001f005227f22323333b3ebee01007020f0081e0020f0093f20bbbbbb1ef001ef303333235f30ffffffd820f003010020e0f0ff0150bfe3b9be0c4020f004efb3fb20f000ff2e3f7033b3ff20f01ef01f9020a0903ec020e01e3020f0153f52112ea0eeac7da01e00deed2710fe4800ffe5bf5f01de5fa09221bbffbfc1ee017020a0133020c06e90febb27bbebee87000160dd20c0a44005dd0130ed40c098202080603080c06c350060f0063bd357303e3320f003c7dbfedf583040a05a71defef3cfdd7a7020e02bddfe2f5d1220f00c3f22d220a0dd2090d52e4010d120b0ed2070bfd29fddf8bfdcdd1b5120f002fe389d0220e01862d2ddf907002050fde3a0c1bf32d2ddeeffe3dbde1d20401020e022dddd4bffdb80603ee03020c0de20f00c649e002060e320207f623b222000e9de20900611dd60622ed222281d10608020c02220f001de20e0c16175332010dd20c0fededd02008e1f100e00ee8f2020132060ee07fb13d2a330f80221102030a0506a80013ba121be9824eeed2040f2e04033bf022111edde33bbe9be4050a0633bf204f33fee9dded5003e33be20601eb40fc00f10bd042000212020e0e044bebb9c205040943b3c0c40e080942b7b22020c00203233e357050a20a0005f8020610420e0ad4420b0002b11`,
        hex`0806bf870430004000010060af6666660001b0880100997768869901008900660110fe20f00199393999983999cf66669969210020d098997f969939e39889881c00f220100620901f1066969993378e98e92010968946005fa09e41109699998e08007e1089eb886920e0882010e888e8cd004110e8ee41001fb08868de61008999ee006120e8683482009e80895a1089982030c300c7e9ee684160dd1041106986df8e9869e900412088eef99e410020b0f8669399669be6004130898e8200207089688110e3002010602020ee6e4100a48080db406620202a00e8416089b966980020e089e86e0d006696013086882050e9c211201088a6042166f6204021509920608924c3001a106952212040997400c2202aeb01ee820036b60066f1200221c766ee962050a200c300e68889988250e22089800022318f01e8859e40008820702c000001215089f788968e1820eeeebe6f164150eede207098410020302200db668f4120eedd20706989ff88ee69f6ffeeeede07ddddede3402020634175012411ffeebeebddddddee66f22020e82010436198e88e694ff6eeeebf20100331e88000f221406920006511ebee66efe62100be8620b0442198e96e2f66b6ee6f2010ed20900532d5964110664100ee6000edf6d0210095012050e350692000deedc9ee8411e120006150c3209889bc1a00c501f6ee88684422f6f496522040992010ffebe38e402030b612a280c601c11141018e8251790061b01310b63eee632442fc400361b089998e66369e138969207061a069050140528131190081d03602b69e2010404061a07b8698660166e68d8820703e41e08966e60d802050f80306a2b069692010e603205041d029025be60e20f00a99988a139020604862a02320aa238920f002ce2469ca33119840f0022220ca438020f0050f65a0518441e0204069e031c39020b040e0000820502f40dbe56020403060`,
        hex`0806bf87043000400001f02d60db666f20f00cf66620f00bf0ff7dff1ef009ffffffbbbb20f00b09bf20807ce0ff20c09ce01f0020f010aaa6200fbcf004bb2040f6c6f002f6941f002020f020000f2f001d90663366662040c6006fff07010a713e5220969966bfff20300120aff0fbf6000b300f2050bb9ca0004060bfbdff920020306fff6ffff6669969ffbbba2000fb2050c1ddfd1e10dbffddfb6f66bfedff9fcf9999f6bb60606a11eefefdf62010ccbcfff6bfbcffff66999999bfbbfbb9bf20301a00fb6ff62820effdcd08206f969999b6bb91fbb90020206000fb16100d30eeefeef6ff9641106b66f6fe9640bfddfeff6f66ff9bff330610deed2b00200066fb89982042303333333f6ff3ff3f330120fbee2e00ee82108998992050222222f9331f200600ff3fdded6f8bff99211088335121001c00ceefcc3e33f64900eedeeecdff1e10999953612120ee11ffed33ffef3ef3bfee9fedff6f89882010416023fe2110de11323213d133aec300fe6f662100986f823f7e2000e31d2d2233eea3001fdefe6ff696210020904210ffd3d12232d33c33ffbfdede6f6ff68620a033fe63203e2222e33333f38fdeddfbff6210f5811f1022bb3233202063ebee311199e18816826000221040306f666611ff4602e0702000331f20403075119a6502993d60033f8030604066f80120c0737a312233deed22ff32ee3e336f0f0096d969421020b02333000132de6f33336f0020006669b682ad305d20e3ec2710ff41239610bf016011e361b700ffe81135403f11e9883ef40ae101887ef40b969989067ff40c6f997ff40da0d422e020f00d96030001f0ac`,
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
