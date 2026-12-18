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
    const F_LOW = 1
    const F_AIR = 2
    const F_KD = 4
    const F_OVER = 8
    const F_GRAB = 16
    const F_ARMOR = 32
    const F_INV = 64
    const F_ULT = 128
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
    const M_ORB = 22
    const M_BREATH = 23
    const M_WALL = 24
    const M_LOB = 25
    const M_PULL = 26
    const M_DIVE = 27
    const M_DRAIN = 28
    const M_IAI = 29
    const M_KUNAI = 30
    const MVB = hex`320050006e00060008001600e1ffe7ff0000c80032000000010064006400c8000a0008001b00e8fff1ff00002c01500000000100320050006e00050008001500f2fff9ff0100c800280000000100780078001801090006001a00faffffff0500dc003c0000000100320090010000090004001400eefffaff02002c013c00000001003c0090010000070004001300e8fff4ff02000401320000000100c80000002c01000000000000000000000000000000000000000014001801c2010c0002000e00d2fff6ff440058025a002300010000000000000000000000000000000000000000000000000000007800b40040010a0006001600e2ffeeff00007c016400d20001007800a4010401040004001600e6fff2ff0000040128006e000300dc008c0018010b0006001600deffecff080054015a00960001003c003c007c010e0006001400defffcff1000000000000000010000002c0178000000000000000000000040000000000056ff0000040100002c010000000000000000000000000000000000000000280028002c010c0006001200defffcff10000000000000000100f0000000400100000000000000000000000000000000000000001e00f401c8000000000000000000000000000000000000000000a0006e0004010b0008001c00e8fff2ff0000540164003c0001009600040118010c0004001400e0fff6ff2400a4016e00e600010000005e01640000000000000000000000400000000000000000000000a0002c010a0006001800e0fff0ff0400f4016400500001000401000054010000000000000000000000000000000000000000960068012c0105000a002c00e2fff4ff0000dc001e0000000300f000000068010000000000000000000000000000000000000000dc00000040010000000000000000000000000000000000000000c8006400680107000a004000e2fff2ff0000a4010000000001007800bc0200000e0004001600f0ff00000200540150000000010096008c002c010d0006002000e0fff2ff000090013c00000001008c009600b8010a00faff1200e2fff2ff00007c012800400101007800000018010000000000000000000000000000000000000000`
    const SRMIN = hex`0000000000003c000028001e000032002d0000283c003c00283c1e28001e32`
    const SRMAX = hex`000000000000c81e006e28501600a00046000064c800c82d5a8c465a205ab4`
    function mv(m: number, k: number): number { return OS.rd(MVB, m * 13 + k) }
    const CHAIN = [M_JAB, M_JAB, M_KICK, -1]
    const NF = 10
    const FIRST = 2
    const MAXHP = 100
    const SKILL_CD = 3
    const METER_RATE = 0.8
    const NAMES = ["REN", "GORO", "KAEDE", "ONI", "YUKI", "BRAN", "MORG", "VEX", "NOX", "JIN"]
    const S1 = [M_RUSH, M_CLAW, M_PROJ, M_ORB, M_SHOULDER, M_SPIN, M_BREATH, M_LOB, M_DIVE, M_IAI]
    const S2 = [M_RISE, M_SLAM, M_VANISH, M_COUNTER, M_PILLAR, M_CGRAB, M_WALL, M_PULL, M_DRAIN, M_KUNAI]
    const S1N = ["LANCE RUSH", "SKY SPLITTER", "WIND SLASH", "ONIBI", "FROST CHARGE",
        "WHIRLWIND", "FLAME BREATH", "VOID LOB", "SHADOW DIVE", "IAI SLASH"]
    const S2N = ["RISING ARC", "GROUND WAVE", "MIST STEP", "IRON WALL", "ICE SPIRE",
        "SHIELD SEIZE", "FIRE WALL", "VOID PULL", "DARK SIPHON", "KUNAI"]
    const S1A = [6, 6, 4, 5, 5, 5, 4, 5, 4, 6]
    const S2A = [5, 6, 2, 0, 4, 4, 4, 4, 4, 5]
    const UT = [1, 4, 5, 0, 3, 2, 6, 7, 8, 9]
    const UN = ["CRIMSON RUSH", "EARTHBREAKER", "PETAL DANCE", "DEMON FLAME", "BLIZZARD",
        "KINGS FALL", "INFERNO", "BLACK HOLE", "SOUL REAP", "THOUSAND CUTS"]
    class Fighter {
        def: number; side: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hits: number; hitCd: number; stun: number
        crouch: boolean; back: boolean; wins: number; flash: number; walkT: number; exposedT: number
        inDir: number; aiT: number; aiHold: number; meter: number; chain: number; combo: number; comboT: number
        armor: number; inv: boolean; held: boolean; scale: number; landed: boolean; grabT: number; invT: number
        tapDir: number; tapT: number; lastH: number; dashT: number; ck: number; cimg: Image; cidx: number; skipped: boolean; walk: boolean; pb: number
        ultUsed: boolean; parryT: number; parryCd: number; parried: number; cd1: number; cd2: number; inH: number
        cw: number; chh: number
        constructor(def: number, side: number) { this.reset(def, side) }
        reset(def: number, side: number) {
            this.def = def; this.side = side; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = MAXHP; this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hits = 0; this.hitCd = 0; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0
            this.chain = 0; this.combo = 0; this.comboT = 0; this.armor = 0; this.inv = false; this.held = false
            this.scale = 1; this.tapDir = 0; this.tapT = 0; this.lastH = 0; this.dashT = 0
            this.landed = false; this.grabT = 0; this.invT = 0; this.ck = -1; this.cimg = null; this.cidx = -1; this.skipped = false; this.walk = false; this.pb = 0; this.exposedT = 0
            this.ultUsed = false; this.parryT = 0; this.parryCd = 0; this.parried = 0; this.cd1 = 0; this.cd2 = 0; this.inH = 0; this.cw = 0; this.chh = 0
        }
    }
    class Shot {
        x: number; y: number; vx: number; vy: number; kind: number; owner: Fighter; alive: boolean
        dmg: number; hits: number; t: number; cd: number; dir: number; ult: boolean
        rx: number; ry: number; rxT: number; gvx: number; gvy: number
        constructor() {
            this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kind = 0; this.owner = null; this.alive = false; this.dmg = 0; this.hits = 0; this.t = 0; this.cd = 0
            this.dir = 1; this.rx = 0; this.ry = 0; this.rxT = 0; this.gvx = 0; this.gvy = 0
        }
    }
    const MAXS = 6
    const VS_SIDE = 0
    const side: number = VS_SIDE
    export let netSend: (b: Buffer) => void = null
    export let netRoom: (r: number) => void = null
    const LINK_MS = 2000
    const TX_MS = 33
    const PAUSE_MS = 400
    let mode = 0
    let link = false
    let host = true
    let room = 1
    let lastIn = -99999
    let oPick = 3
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
    let rL = -1
    let rR = -1
    let p2l = false
    let p2r = false
    let lN = 0
    let rN = 0
    let lastA1 = -99999
    let peerPauseT = -99999
    let oReadyArm = false
    let txNext = 0
    let txSlot = 0
    let pTxNext = 0
    let gTxNext = 0
    let gTxLast = 0
    let gEdgeDirty = false
    let wasPaused = false
    let evN = 0
    let evM = 0
    let rEv = -1
    let rEv2 = -1
    let matchId = 0
    let rMatch = -1
    let lostT = 0
    let mBurst = 0
    let sendN = 0
    let p1: Fighter = null
    let p2: Fighter = null
    let shots: Shot[] = []
    let clock: OS.Clock = null
    let round = 1
    let rstate = 8
    let pick = 2
    let cpuPick = 3
    let cpuLv = 1
    const NS = 5
    let stagePick = 0
    let stage = 0
    let menuSel = 0
    let modeSel = 0
    let rT = 0
    let timer = 60
    let shake = 0
    let sparkX = 0
    let sparkY = 0
    let sparkT = 0
    let bannerK = 0
    let bannerW = 0
    let perfect = false
    let ultT = 0
    let ultBy = 0
    let camX = 40
    let aEdge = false
    let bEdge = false
    let upEdge = false
    let lEdge = false
    let rEdge = false
    let streak = 0
    let bg: Image = null
    let bgFor = -1
    let prev: Image = null
    let prevFor = -1
    let portraits: Image[] = [null, null]
    let portFor = [-1, -1]
    let selN = 0
    let rSel = -1
    const QN = 12
    const qBuf: Buffer[] = []
    let qHead = 0
    let qCount = 0
//@STAGES
//@FIGHTERS
