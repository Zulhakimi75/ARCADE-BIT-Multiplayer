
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
    const VS_SIDE = 0                    // tools/build_volumes.py sets 1 (PLAYER 1) or 2 (PLAYER 2)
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
//@STAGES
//@FIGHTERS
