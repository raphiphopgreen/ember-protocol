/* 余烬：撤离协议 · 抖音小游戏适配版 —— 游戏核心（源自原 HTML5 版，逻辑保持一致） */

/* —— 移动端 UI / 触控状态（在平台垫片之上，供核心逻辑与 UI 层共享） —— */
let uiFeed = [],
  uiNotice = null,
  uiResult = null,
  uiHelp = false,
  uiHelpScroll = 0,
  uiScroll = 0,
  hurtFx = 0,
  uiButtons = [],
  uiPressed = null,
  uiPendingTap = null,
  scrollTouch = null,
  uiMuteLong = 0,
  uiBoard = false;
let joy = { id: null, bx: 0, by: 0, vecX: 0, vecY: 0, mag: 0 },
  aim = { id: null, x: 0, y: 0 };

const canvas = GameGlobal.__canvas,
  ctx = canvas.getContext("2d");
/* 真机 canvas 可能没有 roundRect（较新 API），手动补齐 */
if (ctx.roundRect === undefined) {
  ctx.roundRect = function (x, y, w, h, r) {
    r = typeof r === "number" ? r : 0;
    const rad = Math.min(r, Math.min(Math.abs(w), Math.abs(h)) / 2);
    this.moveTo(x + rad, y);
    this.lineTo(x + w - rad, y);
    this.arcTo(x + w, y, x + w, y + rad, rad);
    this.lineTo(x + w, y + h - rad);
    this.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    this.lineTo(x + rad, y + h);
    this.arcTo(x, y + h, x, y + h - rad, rad);
    this.lineTo(x, y + rad);
    this.arcTo(x, y, x + rad, y, rad);
    this.closePath();
    return this;
  };
}

let W = GameGlobal.innerWidth,
  H = GameGlobal.innerHeight,
  DPR = 1,
  last = 0,
  mode = "menu",
  selectedWeapon = "rifle",
  muted = false,
  hitStop = 0,
  interactTapT = 0;

const IX = 0.72,
  IY = 0.36,
  WORLD = { w: 2400, h: 1800 },
  TAU = Math.PI * 2,
  reduced = GameGlobal.matchMedia("(prefers-reduced-motion: reduce)").matches;

const view = { x: 0, y: 0 },
  mouse = {
    x: W / 2,
    y: H / 2,
    down: false,
    interact: false,
    worldX: 0,
    worldY: 0,
  },
  keys = {},
  pressed = {};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  rnd = (a, b) => a + Math.random() * (b - a);

const SAVE_KEY = "ember_protocol_shenzhen_v1";

let save = {
  bank: 0,
  runs: 0,
  best: 0,
  map: "sz",
  cat: "lihua",
  difficulty: "veteran",
  volume: 70,
  upgrades: { damage: 0, health: 0, mag: 0, armor: 0, speed: 0, carry: 0 },
};

try {
  const s = JSON.parse(GameGlobal.localStorage.getItem(SAVE_KEY));
  if (s && s.upgrades)
    save = { ...save, ...s, upgrades: { ...save.upgrades, ...s.upgrades } };
} catch (e) {}

const MAPS = {
  sz: {
    num: "01",
    id: "SZ-01",
    chapter: "第一幕",
    full: "深圳 · 湾岸黎明",
    short: "湾岸黎明",
    location: "SZ-01 / 深圳湾封锁区",
    desc: "天亮之前，深圳湾封锁区还属于我们。重启两处电网中继，在尸潮合围前搜刮、交火、撤离——记住，只有带出去的物资才算你的。",
    meta: "潮湿 / 城市废墟 / 动态尸潮<br>建议行动时间 05:00",
    relay: "电网中继器",
    exit: "地铁撤离",
    exitName: "地铁撤离点",
    exitDir: "东南侧地铁口",
    result: "电网恢复，地铁信道安全。",
    autoExtract: true,
  },
  sh: {
    num: "02",
    id: "SH-02",
    chapter: "第二幕",
    full: "上海 · 糖云明珠",
    short: "糖云明珠",
    location: "SH-02 / 上海糖云封锁区",
    desc: "糖衣裹着的滨江封锁区，甜得发慌。重启云能中继，在东方明珠塔下杀出一条路，赶上最后一班渡轮。别被配色骗了，这里一样吃人。",
    meta: "多巴胺软胶 / 棉花糖光影 / 滨江尸潮<br>建议行动时间 05:00",
    relay: "云能中继器",
    exit: "渡轮撤离",
    exitName: "渡轮撤离点",
    exitDir: "东侧滨江渡口",
    result: "云能恢复，滨江渡轮已经靠岸。",
  },
};

let selectedMap = save.map === "sh" ? "sh" : "sz";
const activeMap = () => MAPS[selectedMap];

const DIFFICULTIES = {
  rookie: {
    name: "拾荒者",
    tag: "轻松",
    time: 390,
    hp: 0.72,
    dmg: 0.68,
    spawn: 0.7,
    wave: 0.7,
    loot: 1.4,
    reward: 0.8,
    desc: "敌人更少更弱，撤离时间更宽裕，物资更丰富。适合熟悉地图与手感。",
  },
  veteran: {
    name: "老兵",
    tag: "标准",
    time: 300,
    hp: 1,
    dmg: 1,
    spawn: 1,
    wave: 1,
    loot: 1,
    reward: 1,
    desc: "标准的封锁区强度，风险与收益平衡，推荐的撤离体验。",
  },
  nightmare: {
    name: "余烬行者",
    tag: "硬核",
    time: 240,
    hp: 1.5,
    dmg: 1.5,
    spawn: 1.45,
    wave: 1.55,
    loot: 0.78,
    reward: 1.7,
    desc: "敌人更多更凶、时间紧迫、物资稀缺，但撤离奖励接近翻倍。",
  },
};

const DF = () => DIFFICULTIES[save.difficulty] || DIFFICULTIES.veteran;
let difficulty = DF();

const WEAPONS = {
  rifle: {
    name: "AR–17 湾岸步枪",
    mag: 24,
    reserve: 120,
    damage: 82,
    rate: 0.098,
    speed: 1520,
    pellets: 1,
    spread: 0.014,
    reload: 0.9,
    noise: 3.2,
  },
  shotgun: {
    name: "S–8 破门霰弹枪",
    mag: 8,
    reserve: 48,
    damage: 22,
    rate: 0.42,
    speed: 1250,
    pellets: 8,
    spread: 0.16,
    reload: 1.1,
    noise: 12,
  },
  smg: {
    name: "VX–9 风暴冲锋枪",
    mag: 36,
    reserve: 180,
    damage: 52,
    rate: 0.057,
    speed: 1460,
    pellets: 1,
    spread: 0.04,
    reload: 0.85,
    noise: 2.5,
  },
};

const CATS = {
    lihua: { name: "麻豆", breed: "狸花猫", gender: "母" },
    silver: { name: "咪姐", breed: "银渐层虎斑英短", gender: "母" },
    maine: { name: "辛巴", breed: "棕色缅因", gender: "公" },
    black: { name: "乌梅", breed: "全黑玄猫", gender: "公" },
  },
  CAT_ORDER = Object.keys(CATS);

const CAT_WEAPONS = {
  lihua: "rifle",
  silver: "smg",
  maine: "shotgun",
  black: "rifle",
};

const catSprites = {};
const CAT_IMG_SRC = {
  lihua: "assets/cat_lihua.png",
  silver: "assets/cat_silver.png",
  maine: "assets/cat_maine.png",
  black: "assets/cat_black.png",
};
Object.keys(CAT_IMG_SRC).forEach((id) => {
  const img = tt.createImage();
  img.onload = () => {
    try {
      img.naturalWidth = img.width || img.naturalWidth || 1;
      img.naturalHeight = img.height || img.naturalHeight || 1;
    } catch (e) {}
  };
  img.onerror = () => {};
  img.src = CAT_IMG_SRC[id];
  catSprites[id] = img;
});

let player,
  bullets = [],
  enemies = [],
  companions = [],
  particles = [],
  rings = [],
  drops = [],
  grenades = [],
  acid = [],
  texts = [],
  buildings = [],
  crates = [],
  relays = [],
  props = [],
  decor = [],
  extraction;

let time = 0,
  timeLeft = DF().time,
  noise = 0,
  relayCount = 0,
  spawnClock = 0,
  shake = 0,
  flash = 0,
  hitMarker = 0,
  hudClock = 0,
  interactTarget = null,
  interactProgress = 0,
  runWon = false,
  grenRegenT = 18,
  interactFxT = 0,
  surviveT = 0,
  respawnPt = null;

let audio = null;

/* === BGM v1.0.3：末世生存背景音乐（tt InnerAudioContext 原生播放，loop 循环，静音/后台挂起联动） === */
let bgmCtx = null;
function initBGM() {
  if (bgmCtx) return;
  try {
    if (!tt.createInnerAudioContext) return;
    bgmCtx = tt.createInnerAudioContext();
    bgmCtx.src = "assets/bgm.mp3";
    bgmCtx.loop = true;
    bgmCtx.volume = 0.5;
    GameGlobal.__bgmPause = function () {
      try {
        if (bgmCtx && !bgmCtx.paused) bgmCtx.pause();
      } catch (e) {}
    };
    GameGlobal.__bgmResume = function () {
      try {
        if (bgmCtx && !muted && bgmCtx.paused) bgmCtx.play();
      } catch (e) {}
    };
    if (!muted) bgmCtx.play();
  } catch (e) {
    bgmCtx = null;
  }
}
function setBGM(on) {
  if (!bgmCtx) return;
  try {
    if (on) {
      if (bgmCtx.paused) bgmCtx.play();
    } else {
      if (!bgmCtx.paused) bgmCtx.pause();
    }
  } catch (e) {}
}

function initAudio() {
  if (audio || muted) return;
  try {
    audio = tt.getAudioContext ? tt.getAudioContext() : null;
    if (audio) {
      if (!audio.createOscillator || !audio.createGain) audio = null;
      else {
        let ok = true;
        try {
          const o = audio.createOscillator();
          if (
            !o ||
            !o.frequency ||
            typeof o.frequency.setValueAtTime !== "function" ||
            typeof o.frequency.exponentialRampToValueAtTime !== "function"
          )
            ok = false;
          o.disconnect && o.disconnect();
        } catch (e) {
          ok = false;
        }
        if (!ok) audio = null;
      }
      if (audio && audio.state === "suspended" && audio.resume) {
        try {
          audio.resume();
        } catch (e) {}
      }
    }
  } catch (e) {
    audio = null;
  }
}

function sound(type, vol = 0.18) {
  if (muted || save.volume <= 0) return;
  initAudio();
  if (!audio) return;
  try {
    const t = audio.currentTime,
      o = audio.createOscillator(),
      g = audio.createGain();
    o.connect(g);
    g.connect(audio.destination);
    let f = 180,
      d = 0.08,
      w = "square";
    if (type === "shot") {
      f = 110;
      d = 0.055;
      w = "sawtooth";
    }
    if (type === "shotgun") {
      f = 72;
      d = 0.14;
      w = "sawtooth";
    }
    if (type === "boom") {
      f = 55;
      d = 0.35;
      w = "sawtooth";
    }
    if (type === "pickup") {
      f = 620;
      d = 0.12;
      w = "sine";
    }
    if (type === "hurt") {
      f = 90;
      d = 0.15;
    }
    if (type === "reload") {
      f = 330;
      d = 0.06;
    }
    if (type === "over") {
      f = 180;
      d = 0.55;
      w = "sawtooth";
    }
    if (type === "melee") {
      f = 150;
      d = 0.09;
      w = "triangle";
    }
    if (type === "hit") {
      f = 260;
      d = 0.045;
      w = "triangle";
    }
    if (type === "kill") {
      f = 520;
      d = 0.09;
      w = "sine";
    }
    o.type = w;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(
      Math.max(30, type === "pickup" ? f * 1.8 : f * 0.35),
      t + d,
    );
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, vol * (save.volume / 70) * (type === "boom" ? 0.7 : 1)),
      t + 0.008,
    );
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t);
    o.stop(t + d + 0.02);
    if (type === "shot" || type === "shotgun" || type === "boom") {
      if (!audio._nb) {
        const len = (audio.sampleRate * 0.25) | 0,
          buf = audio.createBuffer(1, len, audio.sampleRate),
          dd = buf.getChannelData(0);
        for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1;
        audio._nb = buf;
      }
      const src = audio.createBufferSource();
      src.buffer = audio._nb;
      const bp = audio.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value =
        type === "shot" ? 1700 : type === "shotgun" ? 850 : 300;
      bp.Q.value = 0.7;
      const ng = audio.createGain();
      ng.gain.setValueAtTime(0.001, t);
      ng.gain.exponentialRampToValueAtTime(
        (type === "boom" ? 0.6 : type === "shotgun" ? 0.5 : 0.3) *
          (save.volume / 70),
        t + 0.005,
      );
      ng.gain.exponentialRampToValueAtTime(
        0.0001,
        t + (type === "boom" ? 0.4 : type === "shotgun" ? 0.18 : 0.09),
      );
      src.connect(bp);
      bp.connect(ng);
      ng.connect(audio.destination);
      src.start(t);
      src.stop(t + 0.45);
    }
  } catch (e) {
    audio = null;
  }
}

function persist() {
  try {
    GameGlobal.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (e) {}
}

const upgradeDefs = {
  damage: { name: "武器校准", desc: "每级提高 8% 武器伤害", base: 150 },
  health: { name: "生命维持", desc: "每级增加 15 点最大生命", base: 150 },
  mag: { name: "扩容弹匣", desc: "每级增加 4 发弹匣容量", base: 120 },
  armor: { name: "复合护甲", desc: "每级增加 12 点初始护甲", base: 170 },
  carry: {
    name: "扩容背囊",
    desc: "每级提高 18 点负重上限，减少超载减速",
    base: 140,
  },
  insurance: {
    name: "撤离保险",
    desc: "每级在阵亡时保留 20% 本局物资",
    base: 220,
  },
};

/* 原安全屋商店 DOM 渲染已移除：改造购买逻辑由 canvas 简报页直接实现 */

/* 猫咪选择器 DOM 逻辑已移除：由 canvas 简报页直接读取 save.cat */

/* 地图 UI DOM 逻辑已移除：由 canvas 简报页直接读取 selectedMap */

function selectMap(id) {
  if (!MAPS[id]) return;
  selectedMap = id;
  save.map = id;
  persist();
  resetRun(false);
  sound("pickup", 0.06);
}

function resize() {
  W = GameGlobal.innerWidth;
  H = GameGlobal.innerHeight;
  if (canvas.width > canvas.height !== W > H) {
    const t = W;
    W = H;
    H = t;
    GameGlobal.innerWidth = W;
    GameGlobal.innerHeight = H;
  }
  DPR = Math.min(GameGlobal.devicePixelRatio || 2, 3);
  const tw = Math.round(W * DPR),
    th = Math.round(H * DPR);
  if (canvas.width !== tw || canvas.height !== th) {
    canvas.width = tw;
    canvas.height = th;
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
}

GameGlobal.__resizeHook = resize;
resize();

function P(x, y, z = 0) {
  return {
    x: (x - y) * IX - view.x + W / 2,
    y: (x + y) * IY - z - view.y + H / 2,
  };
}

function unproject(sx, sy) {
  const x = sx - W / 2 + view.x,
    y = sy - H / 2 + view.y;
  return { x: y / (2 * IY) + x / (2 * IX), y: y / (2 * IY) - x / (2 * IX) };
}

function poly(points, fill, stroke, lw = 1) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function worldPoly(points, fill, stroke, z = 0) {
  poly(
    points.map((p) => P(p.x, p.y, z)),
    fill,
    stroke,
  );
}

function lineWorld(a, b, color, width = 1, z = 0) {
  const p = P(a.x, a.y, z),
    q = P(b.x, b.y, z);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function groundRing(x, y, r, color, width = 2) {
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * TAU,
      p = P(x + Math.cos(a) * r, y + Math.sin(a) * r, 1);
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circleHit(x, y, r, o, or) {
  return Math.hypot(x - o.x, y - o.y) < r + or;
}

function collide(x, y, r = 16, structuresOnly = false) {
  if (x < r || y < r || x > WORLD.w - r || y > WORLD.h - r) return true;

  if (
    buildings.some(
      (b) =>
        x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h,
    )
  )
    return true;

  if (decor.some((o) => o.solid && circleHit(x, y, r, o, o.r || 24)))
    return true;

  if (structuresOnly) return false;

  if (crates.some((c) => !c.open && circleHit(x, y, r, c, 18))) return true;

  if (relays.some((o) => circleHit(x, y, r, o, 20))) return true;

  return props.some((p) => !p.dead && circleHit(x, y, r, p, p.r || 17));
}

function sweptCollide(x0, y0, x1, y1, r = 2, structuresOnly = true) {
  const d = Math.hypot(x1 - x0, y1 - y0),
    steps = Math.max(1, Math.ceil(d / 12));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (collide(lerp(x0, x1, t), lerp(y0, y1, t), r, structuresOnly))
      return true;
  }
  return false;
}

function segmentHitsCircle(x0, y0, x1, y1, o, r) {
  const dx = x1 - x0,
    dy = y1 - y0,
    l2 = dx * dx + dy * dy,
    t = clamp(((o.x - x0) * dx + (o.y - y0) * dy) / (l2 || 1), 0, 1),
    x = x0 + dx * t,
    y = y0 + dy * t;
  return Math.hypot(o.x - x, o.y - y) < r;
}

function findSafeNear(x, y, r = 14) {
  if (!collide(x, y, r)) return { x, y };
  for (let ring = 24; ring <= 192; ring += 24) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU,
        nx = x + Math.cos(a) * ring,
        ny = y + Math.sin(a) * ring;
      if (!collide(nx, ny, r)) return { x: nx, y: ny };
    }
  }
  return { x: player ? player.x : x, y: player ? player.y : y };
}

function moveBody(o, dx, dy) {
  const sx = o.x,
    sy = o.y,
    steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12)),
    stepX = dx / steps,
    stepY = dy / steps;

  for (let i = 0; i < steps; i++) {
    if (!collide(o.x + stepX, o.y, o.r || 14)) o.x += stepX;
    if (!collide(o.x, o.y + stepY, o.r || 14)) o.y += stepY;
  }

  const mx = o.x - sx,
    my = o.y - sy,
    moved = Math.hypot(mx, my);
  o.moving = moved > 0.0001;

  if (moved > 0) {
    o.moveX = mx / moved;
    o.moveY = my / moved;
    const previous = o.walkPhase || 0;
    o.walkPhase = previous + moved * 0.12;

    if (
      o.cat &&
      !reduced &&
      Math.floor(o.walkPhase / Math.PI) !== Math.floor(previous / Math.PI)
    )
      particle(
        o.x,
        o.y,
        2,
        "#66756e",
        2,
        0.24,
        rnd(-14, 14),
        rnd(-14, 14),
        rnd(6, 24),
      );
  }

  return moved;
}

function inputAxis() {
  if (joy.mag > 0.12)
    return { x: clamp(joy.vecX, -1, 1), y: clamp(joy.vecY, -1, 1) };
  return {
    x:
      (keys.KeyD || keys.ArrowRight ? 1 : 0) -
      (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    y:
      (keys.KeyS || keys.ArrowDown ? 1 : 0) -
      (keys.KeyW || keys.ArrowUp ? 1 : 0),
  };
}

function building(x, y, w, h, z, color, label = "") {
  buildings.push({
    x,
    y,
    w,
    h,
    z,
    color,
    label,
    depth: x + y + w + h,
    fade: 1,
    style: label ? 0 : buildings.length % 4,
  });
}

function buildShenzhenWorld() {
  buildings = [];
  crates = [];
  relays = [];
  props = [];
  decor = [];

  building(400, 180, 330, 250, 105, "#334144");
  building(920, 140, 300, 300, 245, "#2d3d42");
  building(1900, 160, 270, 260, 150, "#303e40");
  building(190, 590, 240, 220, 58, "#35413e");
  building(730, 690, 220, 190, 44, "#2c3b3e");
  building(1240, 650, 250, 190, 52, "#374348");
  building(1760, 690, 210, 170, 58, "#2c3a3c");
  building(280, 1120, 260, 180, 52, "#303e41");
  building(830, 1230, 210, 180, 42, "#3b4442");
  building(1370, 1170, 230, 170, 48, "#2e3b40");
  building(1850, 1200, 230, 190, 72, "#36413f");
  building(450, 1530, 300, 130, 48, "#34413f");
  building(1080, 1530, 260, 140, 52, "#303d3b");

  [
    [700, 570],
    [1100, 570],
    [1640, 580],
    [640, 1040],
    [1140, 1040],
    [1710, 1050],
    [730, 1460],
    [1500, 1480],
    [2140, 1420],
    [100, 400],
    [2160, 520],
  ].forEach((p, i) =>
    crates.push({
      x: p[0],
      y: p[1],
      open: false,
      id: i,
      tier: [8, 1, 5].includes(i) ? 2 : [3, 6, 9].includes(i) ? 1 : 0,
      hot: [8, 1, 5].includes(i),
    }),
  );

  relays = [
    { x: 620, y: 520, active: false, name: "北区电网中继器" },
    { x: 1570, y: 1030, active: false, name: "南区电网中继器" },
  ];
  extraction = { x: 2200, y: 980, r: 85, active: false };

  const ps = [
    [560, 1040, "barrel"],
    [1040, 590, "barrel"],
    [1660, 1040, "barrel"],
    [2110, 570, "barrel"],
    [680, 1450, "barrel"],
    [1540, 560, "car"],
    [1190, 1120, "car"],
    [2110, 1080, "car"],
    [640, 590, "car"],
    [1650, 1470, "car"],
  ];
  ps.forEach((p) =>
    props.push({
      x: p[0],
      y: p[1],
      type: p[2],
      r: p[2] === "car" ? 34 : 17,
      hp: p[2] === "car" ? 100 : 35,
      dead: false,
      fuse: 0,
    }),
  );

  decor.push(
    { x: 1580, y: 250, type: "pingAn", solid: true, r: 40, v: 0.2 },
    { x: 1160, y: 780, type: "springBamboo", solid: true, r: 32, v: 0.4 },
    { x: 2200, y: 500, type: "bayBridge", solid: false, r: 0, v: 0.6 },
  );

  let seed = 19;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 65; i++) {
    const x = rand() * 2200 + 60,
      y = rand() * 1600 + 60;
    if (!collide(x, y, 12))
      decor.push({ x, y, type: rand() > 0.55 ? "palm" : "debris", v: rand() });
  }
}

function buildWorld() {
  if (selectedMap === "sh") buildShanghaiWorld();
  else buildShenzhenWorld();
}

function buildShanghaiWorld() {
  buildings = [];
  crates = [];
  relays = [];
  props = [];
  decor = [];

  building(330, 150, 300, 235, 105, "#ffc94f");
  building(820, 120, 280, 260, 145, "#55d9bb");
  building(1900, 175, 260, 235, 120, "#54c8ef");
  building(165, 610, 220, 180, 55, "#ff8fbc");
  building(715, 680, 205, 175, 48, "#ffd363");
  building(1215, 640, 230, 180, 58, "#6bcdf0");
  building(1760, 690, 210, 160, 52, "#6fe0b6");
  building(285, 1150, 220, 170, 46, "#b497ef");
  building(790, 1240, 220, 160, 44, "#ffbd62");
  building(1350, 1190, 240, 170, 55, "#ff8db5");
  building(1830, 1220, 220, 180, 65, "#66c9e9");
  building(480, 1510, 280, 130, 44, "#72d9bd");
  building(1100, 1510, 250, 140, 50, "#b39aec");

  const kinds = [
      "cake",
      "gumdrop",
      "capsule",
      "waffle",
      "gumdrop",
      "cake",
      "capsule",
      "waffle",
      "cake",
      "gumdrop",
      "capsule",
      "cake",
      "waffle",
    ],
    shopNames = [
      "云朵蛋糕酒店",
      "薄荷软糖中心",
      "泡泡大厦",
      "乌梅·黑夜奶咖",
      "麻豆棉花糖铺",
      "咪姐汽水站",
      "辛巴鱼干便利店",
      "Q弹布丁旅馆",
      "四猫补给所",
      "蜜桃软胶工坊",
      "薄荷胶囊商店",
      "云端分层公寓",
      "华夫格研究所",
    ],
    tags = [
      "鱼干是硬通货",
      "猫咪优先通行",
      "保持可爱",
      "拒绝加班",
      "乌梅也在看你",
      "请勿踩猫尾",
    ];
  buildings.forEach((b, i) => {
    b.kind = kinds[i];
    b.label = shopNames[i];
    b.tag = tags[i % tags.length];
  });

  [
    [700, 560],
    [1100, 560],
    [1660, 580],
    [630, 1040],
    [1140, 1040],
    [1710, 1050],
    [730, 1450],
    [1500, 1470],
    [2140, 1420],
    [100, 400],
    [2160, 520],
  ].forEach((p, i) =>
    crates.push({
      x: p[0],
      y: p[1],
      open: false,
      id: i,
      tier: [8, 1, 5].includes(i) ? 2 : [3, 6, 9].includes(i) ? 1 : 0,
      hot: [8, 1, 5].includes(i),
    }),
  );

  relays = [
    { x: 650, y: 540, active: false, name: "棉花糖云能中继器" },
    { x: 1570, y: 1060, active: false, name: "汽水云能中继器" },
  ];
  extraction = { x: 2200, y: 980, r: 85, active: false };

  const ps = [
    [560, 1040, "barrel"],
    [1040, 590, "barrel"],
    [1660, 1040, "barrel"],
    [2110, 570, "barrel"],
    [680, 1450, "barrel"],
    [1540, 560, "car"],
    [1190, 1120, "car"],
    [2110, 1080, "car"],
    [850, 590, "car"],
    [1650, 1470, "car"],
  ];
  ps.forEach((p) =>
    props.push({
      x: p[0],
      y: p[1],
      type: p[2],
      r: p[2] === "car" ? 34 : 17,
      hp: p[2] === "car" ? 100 : 35,
      dead: false,
      fuse: 0,
    }),
  );

  decor.push({
    x: 1175,
    y: 880,
    type: "pearlLandmark",
    solid: true,
    r: 34,
    v: 1,
  });

  decor.push(
    { x: 1010, y: 900, type: "busStop", solid: true, r: 32, v: 0.1 },
    { x: 1810, y: 900, type: "donutSign", solid: true, r: 28, v: 0.2 },
    { x: 450, y: 900, type: "milkTea", solid: true, r: 30, v: 0.3 },
    { x: 1500, y: 900, type: "catSignal", solid: true, r: 24, v: 0.4 },
    { x: 2150, y: 900, type: "ferryTicket", solid: true, r: 28, v: 0.5 },
  );

  let seed = 73;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 58; i++) {
    const x = rand() * 2200 + 60,
      y = rand() * 1600 + 60;
    if (!collide(x, y, 12))
      decor.push({
        x,
        y,
        type: rand() > 0.48 ? "candyTree" : "confetti",
        v: rand(),
      });
  }
}

function companionSlot(i) {
  const formation = [
      [78, -72],
      [78, 72],
      [132, 0],
    ],
    fx = (Math.cos(player.angle) - Math.sin(player.angle)) * IX,
    fy = (Math.cos(player.angle) + Math.sin(player.angle)) * IY,
    fl = Math.hypot(fx, fy) || 1,
    fdx = fx / fl,
    fdy = fy / fl,
    f = formation[i],
    ox = -fdx * f[0] - fdy * f[1],
    oy = -fdy * f[0] + fdx * f[1];
  return {
    x: player.x + ox / (2 * IX) + oy / (2 * IY),
    y: player.y - ox / (2 * IX) + oy / (2 * IY),
  };
}

function spawnCompanions() {
  companions = CAT_ORDER.filter((id) => id !== player.cat).map((cat, i) => {
    const desired = companionSlot(i),
      p = findSafeNear(desired.x, desired.y, 13);
    return {
      x: p.x,
      y: p.y,
      r: 13,
      cat,
      name: CATS[cat].name,
      hp: 90,
      maxHp: 90,
      angle: player.angle,
      fireCd: 0.12 * i,
      invuln: 0,
      downed: false,
      downTimer: 0,
      moving: false,
      walkPhase: rnd(0, TAU),
      recoil: 0,
      weapon: CAT_WEAPONS[cat],
      slot: i,
    };
  });
}

function resetRun(spawn = true) {
  buildWorld();
  bullets = [];
  enemies = [];
  particles = [];
  rings = [];
  drops = [];
  grenades = [];
  acid = [];
  texts = [];
  time = 0;
  timeLeft = DF().time;
  noise = 0;
  relayCount = 0;
  spawnClock = 0;
  shake = 0;
  flash = 0;
  interactTarget = null;
  interactProgress = 0;
  runWon = false;
  grenRegenT = 18;
  interactFxT = 0;
  surviveT = 0;
  respawnPt = null;
  if (save.runKind === "endure") {
    relays = [];
    extraction = { x: -9999, y: -9999, r: 0, active: false };
  }

  const w = WEAPONS[selectedWeapon],
    mag = w.mag + save.upgrades.mag * 4,
    maxHp = 100 + save.upgrades.health * 15,
    maxArmor = 40 + save.upgrades.armor * 12;
  player = {
    x: selectedMap === "sh" ? 170 : 110,
    y: selectedMap === "sh" ? 900 : 930,
    r: 16,
    cat: save.cat || "lihua",
    hp: maxHp,
    maxHp,
    armor: maxArmor,
    maxArmor,
    speed: 320,
    carryMax: 110 + save.upgrades.carry * 18,
    insurance: save.upgrades.insurance * 0.2,
    vx: 0,
    vy: 0,
    angle: 0,
    ammo: mag,
    magSize: mag,
    reserve: w.reserve,
    reload: 0,
    fireCd: 0,
    dodgeCd: 0,
    dodgeTime: 0,
    dodgeX: 0,
    dodgeY: 0,
    invuln: 0,
    meleeCd: 0,
    overload: 0,
    overdrive: 0,
    grenades: 3,
    medkits: 2,
    scrap: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    walkPhase: 0,
    moving: false,
    recoil: 0,
  };
  spawnCompanions();
  view.x = (1250 - 800) * IX;
  view.y = (1250 + 800) * IY;
  if (spawn) {
    for (let i = 0; i < 14; i++)
      spawnEnemy(null, null, i % 7 === 0 ? "runner" : "walker");
  }
}

function spawnEnemy(x, y, type) {
  if (enemies.length >= 42) return;
  let tries = 0;
  if (x == null) {
    do {
      x = rnd(80, WORLD.w - 80);
      y = rnd(80, WORLD.h - 80);
      tries++;
    } while (
      (collide(x, y, 25) || Math.hypot(x - player.x, y - player.y) < 520) &&
      tries < 60
    );
  }
  if (collide(x, y, 18)) return;
  const d = Math.hypot(x - player.x, y - player.y);
  if (d < 250) return;
  const defs = {
    walker: { hp: 48, speed: 68, r: 16, damage: 9, color: "#8eaa78" },
    runner: { hp: 36, speed: 118, r: 14, damage: 7, color: "#c7a45c" },
    brute: { hp: 460, speed: 54, r: 29, damage: 22, color: "#b94b3f" },
    screamer: { hp: 85, speed: 66, r: 18, damage: 8, color: "#9a75a8" },
    spitter: { hp: 68, speed: 60, r: 17, damage: 8, color: "#7aab91" },
  };
  const q = defs[type] || defs.walker,
    hp = Math.round(q.hp * DF().hp),
    damage = Math.round(q.damage * DF().dmg);
  enemies.push({
    x,
    y,
    type,
    ...q,
    hp,
    maxHp: hp,
    damage,
    attackCd: rnd(0, 0.5),
    alerted: false,
    screamed: false,
    dead: false,
    knockX: 0,
    knockY: 0,
    phase: rnd(0, TAU),
    walkPhase: rnd(0, TAU),
    moving: false,
  });
  if (type === "brute") {
    feed("警告：重装感染者封锁了撤离区域", "hot");
    sound("over", 0.15);
    shake = Math.max(shake, 6);
  }
}
function pickRespawnPt() {
  for (let i = 0; i < 40; i++) {
    const x = rnd(200, WORLD.w - 200),
      y = rnd(200, WORLD.h - 200);
    const d = Math.hypot(x - player.x, y - player.y);
    if (!collide(x, y, 30) && d > 380 && d < 900)
      return { x: Math.round(x), y: Math.round(y) };
  }
  return {
    x: Math.round(clamp(player.x + rnd(-700, 700), 200, WORLD.w - 200)),
    y: Math.round(clamp(player.y + rnd(-700, 700), 200, WORLD.h - 200)),
  };
}

function spawnWave(n, center = player) {
  feed("尸潮正在逼近", "hot");
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU),
      r = rnd(520, 760),
      x = clamp(center.x + Math.cos(a) * r, 40, WORLD.w - 40),
      y = clamp(center.y + Math.sin(a) * r, 40, WORLD.h - 40);
    const endure = save.runKind === "endure";
    spawnEnemy(
      x,
      y,
      i % 9 === 0
        ? "screamer"
        : i % 4 === 0
          ? "runner"
          : i % 7 === 0
            ? "spitter"
            : endure && i % 6 === 0
              ? "brute"
              : "walker",
    );
  }
}

function feed(text, hot = false) {
  uiFeed.push({ text, hot, t: Date.now() });
  if (uiFeed.length > 4) uiFeed.shift();
}

function notice(title, sub = "") {
  uiNotice = { title, sub, t: Date.now() };
}

function startBriefing() {
  mode = "briefing";
  uiScroll = 0;
  sound("pickup", 0.08);
}

function startGame() {
  initAudio();
  difficulty = DIFFICULTIES[save.difficulty] || DIFFICULTIES.veteran;
  resetRun(true);
  mode = "playing";
  uiFeed = [];
  uiHelp = false;
  const m = activeMap();
  notice(m.short, `恢复两处${m.relay}，然后前往${m.exitName}`);
  feed(`行动开始：${m.exit}信道已接通`);
  mouse.down = false;
  mouse.interact = false;
  for (const k in keys) keys[k] = false;
  joy.id = null;
  joy.vecX = 0;
  joy.vecY = 0;
  joy.mag = 0;
  aim.id = null;
}

function returnMenu() {
  mode = "menu";
  uiHelp = false;
  resetRun(false);
}

function togglePause(force) {
  if (mode === "playing" && force !== false) {
    mode = "paused";
    mouse.down = false;
    joy.vecX = 0;
    joy.vecY = 0;
    joy.mag = 0;
    joy.id = null;
    aim.id = null;
  } else if (mode === "paused" && force !== true) {
    mode = "playing";
  }
}

function lbLoad(kind) {
  try {
    return JSON.parse(
      GameGlobal.localStorage.getItem("ember_lb_" + kind) || "[]",
    );
  } catch (e) {
    return [];
  }
}
function lbRecord(kind, entry, asc) {
  const list = lbLoad(kind);
  list.push(entry);
  list.sort((a, b) => (asc ? a.t - b.t : b.t - a.t));
  const rank = list.indexOf(entry) + 1;
  try {
    GameGlobal.localStorage.setItem(
      "ember_lb_" + kind,
      JSON.stringify(list.slice(0, 5)),
    );
  } catch (e) {}
  return { rank, list: list.slice(0, 5) };
}
function endRun(win, abandon = false) {
  if (mode !== "playing" && mode !== "paused") return;
  const endure = save.runKind === "endure";
  runWon = win;
  mode = "result";
  mouse.down = false;
  aim.id = null;
  const used = endure ? Math.floor(surviveT) : Math.floor(time);
  let earned = 0,
    insured = 0;
  if (endure) {
    insured = Math.floor(player.scrap * player.insurance);
    if (insured > 0) {
      save.bank += insured;
      persist();
    }
  } else if (win) {
    earned = Math.round(
      (player.scrap + 200 + Math.floor(timeLeft / 8) + player.hp * 2) *
        DF().reward,
    );
    save.bank += earned;
    save.runs++;
    save.best = Math.max(save.best, player.kills);
    persist();
    sound("over", 0.2);
  } else {
    insured = !abandon ? Math.floor(player.scrap * player.insurance) : 0;
    if (insured > 0) {
      save.bank += insured;
      persist();
    }
  }
  const gr = endure
    ? surviveT >= 180
      ? {
          g: "S",
          n: "尸潮收割机",
          note: "在无尽尸潮中坚守三分钟以上，传奇级耐力。",
        }
      : surviveT >= 120
        ? { g: "A", n: "钢铁防线", note: "两分钟以上的坚守，火力与走位俱佳。" }
        : surviveT >= 75
          ? { g: "B", n: "顽强求生", note: "撑过了一分多钟的冲击波。" }
          : { g: "C", n: "初试锋芒", note: "耐力试炼才刚热身，再来一局。" }
    : computeGrade(win, used);
  let lb = null;
  if (endure && !win) {
    const r = lbRecord(
      "endure",
      {
        t: used,
        name: CATS[player.cat].name + " · " + DF().name,
        k: player.kills,
        s: player.scrap,
      },
      false,
    );
    lb = { kind: "endure", rank: r.rank, list: r.list };
  } else if (win && !endure) {
    const r = lbRecord(
      "speed_" + selectedMap,
      {
        t: used,
        name: CATS[player.cat].name + " · " + DF().name,
        k: player.kills,
        s: player.scrap,
      },
      true,
    );
    lb = { kind: "speed", rank: r.rank, list: r.list };
  }
  uiResult = {
    win,
    abandon,
    endure,
    used,
    earned,
    kills: player.kills,
    scrap: endure ? insured : win ? earned : insured,
    grade: gr,
    diff: DF().name,
    lb,
    desc: endure
      ? `坚守 ${formatTime(used)}，击杀 ${player.kills}，撑到尸潮强度第${Math.floor(surviveT / 30) + 1}级。${insured > 0 ? "保险赔付 " + insured + " 已入库。" : ""}拾取医疗补给回血、护盾减伤，活得越久榜越高。`
      : win
        ? `${activeMap().result}搜得物资 ${player.scrap}，撤离奖励 200，时间奖励 ${Math.floor(timeLeft / 8)}，生命奖励 ${player.hp * 2}（×${DF().reward} 难度系数），共 ${earned} 已入库。`
        : insured > 0
          ? `本局物资大部分遗失，保险赔付 ${insured} 已打入安全屋。升级「撤离保险」可提高赔付比例。`
          : "本局搜索物资已遗失，但安全屋改造与此前入库物资仍会保留。升级「撤离保险」可在阵亡时保留部分物资。",
  };
  sound("pickup", 0.12);
}

function formatTime(s) {
  s = Math.max(0, Math.floor(s));
  return (
    String(Math.floor(s / 60)).padStart(2, "0") +
    ":" +
    String(s % 60).padStart(2, "0")
  );
}

function computeGrade(win, used) {
  const k = player.kills,
    sc = player.scrap;
  let score =
    k * 9 +
    sc * 0.55 +
    (win ? 150 : 0) +
    Math.max(0, Math.floor((DF().time - used) / 10));
  let g, n, note;
  if (score >= 420) {
    g = "S";
    n = "传说级撤离";
    note = "满载高价值物资、以压倒性火力完成回收。";
  } else if (score >= 280) {
    g = "A";
    n = "干净的撤离";
    note = "火力与搜刮都可圈可点，收益丰厚。";
  } else if (score >= 160) {
    g = "B";
    n = "合格的回收";
    note = "稳妥带走物资，仍有提升空间。";
  } else if (score >= 70) {
    g = "C";
    n = "险中求生";
    note = "收获有限，活着出来就是胜利。";
  } else {
    g = "D";
    n = "空手而归";
    note = "几乎没有带走什么，下一局再试。";
  }
  return { g, n, note };
}

function reload() {
  const w = WEAPONS[selectedWeapon];
  if (player.reload > 0 || player.ammo >= player.magSize || player.reserve <= 0)
    return;
  player.reload = w.reload * (player.overdrive > 0 ? 0.55 : 1);
  sound("reload");
}

function fire() {
  const w = WEAPONS[selectedWeapon];
  if (player.fireCd > 0 || player.reload > 0 || player.dodgeTime > 0) return;
  if (player.ammo <= 0) {
    reload();
    return;
  }
  player.ammo--;
  player.fireCd = w.rate * (player.overdrive > 0 ? 0.58 : 1);
  player.recoil = 1;
  hitStop = Math.max(hitStop, selectedWeapon === "shotgun" ? 0.04 : 0);
  const target = unproject(mouse.x, mouse.y);
  player.angle = Math.atan2(target.y - player.y, target.x - player.x);
  for (let i = 0; i < w.pellets; i++) {
    const a = player.angle + rnd(-w.spread, w.spread),
      sp = w.speed;
    bullets.push({
      x: player.x + Math.cos(a) * 28,
      y: player.y + Math.sin(a) * 28,
      px: player.x,
      py: player.y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.85,
      damage:
        w.damage *
        (1 + save.upgrades.damage * 0.08) *
        (1 + Math.min(player.combo, 8) * 0.035) *
        (player.overdrive > 0 ? 1.25 : 1),
      weapon: selectedWeapon,
      pierce: player.overdrive > 0 ? 1 : 0,
    });
  }
  noise = clamp(noise + w.noise, 0, 100);
  shake = Math.max(shake, selectedWeapon === "shotgun" ? 4.5 : 1.6);
  sound(
    selectedWeapon === "shotgun" ? "shotgun" : "shot",
    selectedWeapon === "shotgun" ? 0.24 : 0.1,
  );
  for (let i = 0; i < 6; i++)
    particle(
      player.x + Math.cos(player.angle) * 30,
      player.y + Math.sin(player.angle) * 30,
      18,
      "#ffd59a",
      rnd(1, 3),
      0.12,
    );
  const ca = player.angle + 2.1;
  for (let i = 0; i < 2; i++)
    particle(
      player.x + Math.cos(player.angle + 1.7) * 14,
      player.y + Math.sin(player.angle + 1.7) * 14,
      16,
      "#e8c96a",
      2.4,
      0.75,
      Math.cos(ca) * rnd(70, 130),
      Math.sin(ca) * rnd(70, 130),
      rnd(90, 170),
    );
}

function melee() {
  if (player.meleeCd > 0 || player.dodgeTime > 0) return;
  player.meleeCd = 0.52;
  sound("melee");
  const target = unproject(mouse.x, mouse.y),
    a = Math.atan2(target.y - player.y, target.x - player.x);
  player.angle = a;
  let hits = 0;
  enemies.forEach((e) => {
    const d = dist(e, player),
      da = Math.abs(
        Math.atan2(
          Math.sin(Math.atan2(e.y - player.y, e.x - player.x) - a),
          Math.cos(Math.atan2(e.y - player.y, e.x - player.x) - a),
        ),
      );
    if (d < 95 && da < 1.15) {
      damageEnemy(e, 62, a, 210);
      hits++;
    }
  });
  if (hits) {
    player.overload = clamp(player.overload + hits * 4, 0, 100);
    shake = 4;
  }
  rings.push({
    x: player.x,
    y: player.y,
    r: 85,
    life: 0.2,
    max: 0.2,
    color: "#d7f5e9",
    arc: a,
  });
}

function grenade() {
  if (player.grenades <= 0 || mode !== "playing") return;
  player.grenades--;
  const t = unproject(mouse.x, mouse.y),
    a = Math.atan2(t.y - player.y, t.x - player.x),
    d = Math.min(480, Math.hypot(t.x - player.x, t.y - player.y));
  grenades.push({
    sx: player.x,
    sy: player.y,
    x: player.x,
    y: player.y,
    tx: player.x + Math.cos(a) * d,
    ty: player.y + Math.sin(a) * d,
    t: 0,
    dur: 0.65,
  });
  sound("reload");
}

function overdrive() {
  if (player.overload < 100 || player.overdrive > 0) return;
  player.overload = 0;
  player.overdrive = 8;
  notice("超载已释放", "8 秒 / 射速强化 / 击杀冲击");
  sound("over", 0.25);
  shake = 9;
  flash = 0.25;
  rings.push({
    x: player.x,
    y: player.y,
    r: 200,
    life: 0.6,
    max: 0.6,
    color: "#ff7b3d",
  });
}

function heal() {
  if (player.medkits <= 0 || player.hp >= player.maxHp) return;
  player.medkits--;
  player.hp = Math.min(player.maxHp, player.hp + 45);
  feed("医疗品使用：生命恢复");
  sound("pickup");
}

function dodge() {
  if (player.dodgeCd > 0 || player.dodgeTime > 0) return;
  const axis = inputAxis();
  let dx = axis.y + axis.x,
    dy = axis.y - axis.x;
  if (!dx && !dy) {
    dx = Math.cos(player.angle);
    dy = Math.sin(player.angle);
  }
  const l = Math.hypot(dx, dy) || 1;
  player.dodgeX = dx / l;
  player.dodgeY = dy / l;
  player.dodgeTime = 0.2;
  player.dodgeCd = 0.9;
  player.invuln = 0.28;
  for (let i = 0; i < 8; i++)
    particle(player.x, player.y, 4, "#7ca49c", rnd(2, 5), 0.35);
}

function particle(x, y, z, color, size = 3, life = 0.5, vx, vy, vz) {
  if (particles.length > 450) return;
  particles.push({
    x,
    y,
    z,
    color,
    size,
    life,
    max: life,
    vx: (vx !== undefined && vx !== null ? vx : rnd() - 90, 90),
    vy: (vy !== undefined && vy !== null ? vy : rnd() - 90, 90),
    vz: (vz !== undefined && vz !== null ? vz : rnd(30), 150),
  });
}

function floatText(x, y, text, color = "#fff", size = 14) {
  texts.push({ x, y, z: 55, text, color, size, life: 0.8, max: 0.8 });
}

function explode(x, y, r = 160, damage = 145) {
  sound("boom", 0.3);
  shake = Math.max(shake, 13);
  flash = Math.max(flash, 0.15);
  rings.push({ x, y, r, life: 0.55, max: 0.55, color: "#ff793e" });
  for (let i = 0; i < (reduced ? 12 : 42); i++) {
    const a = rnd(0, TAU),
      s = rnd(40, 240);
    particle(
      x,
      y,
      10,
      i % 3 ? "#ff793e" : "#ffe0a3",
      rnd(2, 7),
      rnd(0.35, 0.85),
      Math.cos(a) * s,
      Math.sin(a) * s,
      rnd(40, 220),
    );
  }
  enemies.forEach((e) => {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < r)
      damageEnemy(
        e,
        damage * (1 - (d / r) * 0.65),
        Math.atan2(e.y - y, e.x - x),
        300,
      );
  });
  if (Math.hypot(player.x - x, player.y - y) < r * 0.55) hurtPlayer(18);
  props.forEach((p) => {
    if (!p.dead && !p.fuse && Math.hypot(p.x - x, p.y - y) < r + 35) {
      p.hp -= damage;
      if (p.hp <= 0) p.fuse = rnd(0.06, 0.16);
    }
  });
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  e.dyingT = 0.5;
  hitStop = Math.max(hitStop, e.type === "brute" ? 0.11 : 0.048);
  player.kills++;
  player.combo++;
  player.comboTimer = 3.2;
  player.overload = clamp(
    player.overload + (e.type === "brute" ? 35 : e.type === "runner" ? 10 : 7),
    0,
    100,
  );
  floatText(
    e.x,
    e.y,
    e.type === "brute" ? "重装清除" : "清除",
    "#ffcf82",
    e.type === "brute" ? 20 : 14,
  );
  rings.push({
    x: e.x,
    y: e.y,
    r: e.type === "brute" ? 85 : 38,
    life: 0.2,
    max: 0.2,
    color: e.type === "brute" ? "#ff6b35" : "#ffc477",
  });
  for (let i = 0; i < 12; i++)
    particle(e.x, e.y, 20, e.color, rnd(2, 5), rnd(0.28, 0.58));
  if (player.overdrive > 0) {
    rings.push({
      x: e.x,
      y: e.y,
      r: 58,
      life: 0.22,
      max: 0.22,
      color: "#ffb25f",
    });
    enemies.forEach((o) => {
      if (!o.dead && dist(o, e) < 58) damageEnemy(o, 28, 0, 80);
    });
  }
  if (Math.random() < 0.24 || e.type === "brute") {
    const roll = Math.random(),
      type =
        e.type === "brute"
          ? "scrap"
          : roll < 0.38
            ? "ammo"
            : roll < 0.56
              ? "armor"
              : roll < 0.68
                ? "med"
                : roll < 0.78
                  ? "shield"
                  : roll < 0.88
                    ? "grenade"
                    : "scrap";
    drops.push({ x: e.x, y: e.y, type, life: 20, bob: rnd(0, TAU) });
  }
}

function damageEnemy(e, dmg, a = 0, force = 0) {
  if (e.dead) return;
  e.hp -= dmg;
  e.alerted = true;
  e.knockX += Math.cos(a) * force;
  e.knockY += Math.sin(a) * force;
  if (e.hp > 0)
    floatText(
      e.x,
      e.y,
      Math.round(dmg),
      dmg > 80 ? "#ffb35c" : "#e5eee8",
      dmg > 80 ? 17 : 12,
    );
  if (e.hp <= 0) killEnemy(e);
}

function hurtPlayer(dmg) {
  if (player.invuln > 0 || mode !== "playing") return;
  if (player.shieldT > 0) dmg *= 0.2;
  player.invuln = 0.5;
  const absorb = Math.min(player.armor, dmg * 0.6);
  player.armor -= absorb;
  player.hp -= dmg - absorb;
  shake = Math.max(shake, 7);
  sound("hurt", 0.16);
  hurtFx = Date.now();
  floatText(player.x, player.y, "-" + Math.round(dmg), "#ff5d6c", 16);
  if (player.hp <= 0) {
    player.hp = 0;
    endRun(false);
  }
}

function hurtCompanion(c, dmg) {
  if (c.downed || c.waiting || c.invuln > 0) return;
  if (c.shieldT > 0) dmg *= 0.2;
  c.invuln = 0.45;
  c.hp -= dmg;
  if (c.hp <= 0) {
    c.hp = 0;
    c.downed = true;
    c.downTimer = 7;
    c.moving = false;
    feed(`${c.name}倒地，7 秒后将转移至重生信标`, "hot");
    rings.push({
      x: c.x,
      y: c.y,
      r: 55,
      life: 0.45,
      max: 0.45,
      color: "#ff8a50",
    });
  }
}

function updateCompanions(dt) {
  companions.forEach((c, i) => {
    c.fireCd = Math.max(0, c.fireCd - dt);
    c.invuln = Math.max(0, c.invuln - dt);
    if (c.shieldT > 0) c.shieldT -= dt;
    c.recoil = Math.max(0, (c.recoil || 0) - dt * 9);
    if (c.waiting) return;
    if (c.downed) {
      c.downTimer -= dt;
      if (c.downTimer <= 0) {
        if (!respawnPt) respawnPt = pickRespawnPt();
        c.waiting = true;
        c.downed = false;
        c.hp = 55;
        c.x = respawnPt.x;
        c.y = respawnPt.y;
        c.invuln = 1;
        feed(`${c.name}已转移至重生信标，去信标处接回`, "hot");
        sound("over", 0.1);
      }
      return;
    }
    const desired = companionSlot(i),
      slot = findSafeNear(desired.x, desired.y, c.r),
      tx = slot.x,
      ty = slot.y,
      d = Math.hypot(tx - c.x, ty - c.y);
    c.moving = false;
    if (d > 520) {
      c.x = tx;
      c.y = ty;
    } else if (d > 22) {
      const a = Math.atan2(ty - c.y, tx - c.x),
        speed = Math.min(360, 125 + d * 2.5);
      moveBody(c, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt);
    }
    let target = null,
      bd = 460;
    for (const e of enemies) {
      if (e.dead) continue;
      const ed = Math.hypot(e.x - c.x, e.y - c.y);
      if (ed < bd) {
        bd = ed;
        target = e;
      }
    }
    if (target) {
      const a = Math.atan2(target.y - c.y, target.x - c.x);
      c.angle = a;
      if (c.fireCd <= 0) {
        const type = c.weapon || CAT_WEAPONS[c.cat] || "rifle",
          pellets = type === "shotgun" ? 3 : 1,
          damage = type === "shotgun" ? 9 : type === "smg" ? 13 : 26,
          spread = type === "shotgun" ? 0.15 : type === "smg" ? 0.065 : 0.035,
          sp = type === "shotgun" ? 1100 : type === "smg" ? 1350 : 1250;
        c.fireCd =
          (type === "shotgun" ? 0.82 : type === "smg" ? 0.25 : 0.48) +
          i * 0.025;
        c.recoil = 1;
        for (let k = 0; k < pellets; k++) {
          const shot = a + rnd(-spread, spread);
          bullets.push({
            x: c.x + Math.cos(shot) * 24,
            y: c.y + Math.sin(shot) * 24,
            px: c.x,
            py: c.y,
            vx: Math.cos(shot) * sp,
            vy: Math.sin(shot) * sp,
            life: 0.78,
            damage,
            weapon: type,
            pierce: 0,
            companion: true,
          });
        }
        particle(
          c.x + Math.cos(a) * 25,
          c.y + Math.sin(a) * 25,
          17,
          type === "shotgun" ? "#ffd08a" : "#b8fff0",
          type === "shotgun" ? 4 : 2,
          0.1,
        );
        noise = clamp(
          noise + (type === "shotgun" ? 0.45 : type === "smg" ? 0.15 : 0.25),
          0,
          100,
        );
        sound(
          type === "shotgun" ? "shotgun" : "shot",
          type === "shotgun" ? 0.035 : 0.018,
        );
      }
    } else c.angle = player.angle;
  });
}

function collectDrop(d, who) {
  who = who || player;
  if (!d || d.life <= 0) return;
  d.life = 0;
  const tag = who === player ? "" : " · " + who.name;
  if (d.type === "ammo") {
    who.reserve = (who.reserve || 0) + 30;
    feed("拾取：弹药 +30" + tag);
  }
  if (d.type === "armor") {
    if (who === player) {
      player.armor = Math.min(player.maxArmor, player.armor + 20);
      feed("拾取：护甲 +20");
    } else {
      who.hp = Math.min(who.maxHp, who.hp + 20);
      floatText(d.x, d.y, "+20", "#7cffb2", 14);
      feed(who.name + " 拾取：护甲折算生命 +20");
    }
  }
  if (d.type === "med") {
    who.medkits = (who.medkits || 0) + 1;
    who.hp = Math.min(who.maxHp, who.hp + 35);
    floatText(d.x, d.y, "+35 HP", "#7cffb2", 16);
    feed("拾取：医疗补给 · 生命 +35，医疗品 +1" + tag);
  }
  if (d.type === "shield") {
    who.shieldT = 30;
    floatText(d.x, d.y, "护盾!", "#72e4ee", 18);
    feed("拾取：免伤护盾 · 30秒内受到伤害降低80%" + tag);
  }
  if (d.type === "grenade") {
    if (who === player) {
      player.grenades = Math.min(4, player.grenades + 2);
      floatText(d.x, d.y, "手雷 +2", "#e0a36a", 16);
    }
    feed("拾取：手雷 +2" + tag);
  }
  if (d.type === "scrap") {
    const n = Math.floor(rnd(12, 28));
    who.scrap = (who.scrap || 0) + n;
    feed(`拾取：回收物 +${n}` + tag);
  }
  sound("pickup", 0.08);
}

function interactPress() {
  if (mode !== "playing") return;
  mouse.interact = true;
  const target = nearestInteract();
  if (target === extraction) return;
  if (target && relays.includes(target)) {
    completeInteract(target);
    interactTarget = null;
    interactProgress = 0;
    return;
  }
  let drop = null,
    bd = 130;
  for (const d of drops) {
    if (d.life <= 0) continue;
    const dd = dist(d, player);
    if (dd < bd) {
      bd = dd;
      drop = d;
    }
  }
  if (drop) {
    collectDrop(drop);
    return;
  }
  if (target && crates.includes(target)) {
    completeInteract(target);
    interactTarget = null;
    interactProgress = 0;
  }
}

function nearestInteract() {
  if (relayCount === 2 && dist(extraction, player) < extraction.r + 30)
    return extraction;
  let priority = null,
    pd = 100;
  for (const r of relays) {
    if (r.active) continue;
    const d = dist(r, player);
    if (d < pd) {
      pd = d;
      priority = r;
    }
  }
  if (priority) return priority;
  let best = null,
    bd = 150;
  crates
    .filter((c) => !c.open)
    .forEach((o) => {
      const d = dist(o, player);
      if (d < 130 && d < bd) {
        bd = d;
        best = o;
      }
    });
  relays
    .filter((r) => !r.active)
    .forEach((o) => {
      const d = dist(o, player);
      if (d < 150 && d < bd) {
        bd = d;
        best = o;
      }
    });
  return best;
}

function completeInteract(o) {
  interactProgress = 0;
  if (crates.includes(o)) {
    o.open = true;
    const tier = o.tier || 0,
      range = tier === 2 ? [150, 260] : tier === 1 ? [75, 140] : [35, 85],
      value = Math.floor(rnd(range[0], range[1]) * DF().loot);
    player.scrap += value;
    player.reserve += Math.floor(rnd(12, 32));
    const bonus = Math.random();
    const tname = tier === 2 ? "机密" : tier === 1 ? "稀有" : "普通";
    if (bonus < 0.25) {
      player.medkits++;
      feed(`${tname}物资箱：回收物 +${value}，医疗品 +1`, tier === 2);
    } else if (bonus < 0.45) {
      player.grenades++;
      feed(`${tname}物资箱：回收物 +${value}，手雷 +1`, tier === 2);
    } else feed(`${tname}物资箱：回收物 +${value}，弹药已补充`, tier === 2);
    notice(
      tname + "物资箱已回收",
      "回收物 +" +
        value +
        (bonus < 0.25
          ? " · 医疗品 +1"
          : bonus < 0.45
            ? " · 手雷 +1"
            : " · 弹药已补充"),
    );
    player.overload = clamp(player.overload + 12, 0, 100);
    sound("pickup");
    floatText(
      o.x,
      o.y,
      "+" + value,
      tier === 2 ? "#ff5d6c" : tier === 1 ? "#ffb35c" : "#ffcb72",
      tier === 2 ? 22 : 18,
    );
    if (o.hot) {
      noise = clamp(noise + (tier === 2 ? 42 : 30), 0, 100);
      spawnWave(tier === 2 ? 5 : 3, o);
      feed(
        tier === 2
          ? "机密物资信号泄露，大批增援正在逼近！"
          : "高价值物资触发附近警戒，建议转移",
        "hot",
      );
    }
  } else if (relays.includes(o)) {
    o.active = true;
    relayCount++;
    noise = 100;
    flash = 0.35;
    shake = 10;
    rings.push({
      x: o.x,
      y: o.y,
      r: 300,
      life: 0.8,
      max: 0.8,
      color: "#6de2d2",
    });
    sound("over");
    if (relayCount === 1) {
      notice(
        "中继器破解 1 / 2 · 第一处电网已恢复",
        "下一处已在地图标记，尸潮随之而来",
      );
      spawnWave(7, o);
    } else {
      extraction.active = true;
      notice(
        "中继器破解 2 / 2 · " + activeMap().exitName + "已开放",
        "重装感染者正在接近，前往" + activeMap().exitDir + "撤离",
      );
      feed("前往" + activeMap().exitDir + "撤离", "hot");
      spawnWave(10, extraction);
      spawnEnemy(extraction.x - 70, extraction.y - 170, "brute");
    }
  } else if (o === extraction) {
    endRun(true);
  }
}

function update(dt) {
  time += dt;
  const endure = save.runKind === "endure";
  if (endure) {
    surviveT += dt;
    timeLeft = 9999;
  } else timeLeft -= dt;
  noise = Math.max(0, noise - dt * (relayCount ? 2.5 : 4));
  spawnClock -= dt;
  hudClock -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    if (Math.floor(time) % 8 === 0 && spawnClock <= 0) {
      spawnWave(3);
      spawnClock = 8;
    }
    if (Math.floor(time * 2) % 2 === 0) hurtPlayer(3);
  } else if (spawnClock <= 0) {
    if (endure) {
      spawnClock = clamp(9 - surviveT * 0.07, 2.6, 9) / DF().spawn;
      spawnWave(Math.max(2, Math.round(2 + Math.floor(surviveT / 30) * 1.5)));
    } else {
      spawnClock = clamp(12 - noise * 0.035, 7, 12) / DF().spawn;
      if (noise > 42 || relayCount)
        spawnWave(
          Math.max(
            1,
            Math.round(
              Math.min(5, 1 + Math.floor(noise / 40) + relayCount) * DF().wave,
            ),
          ),
        );
    }
  }

  player.fireCd = Math.max(0, player.fireCd - dt);
  player.dodgeCd = Math.max(0, player.dodgeCd - dt);
  player.meleeCd = Math.max(0, player.meleeCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.recoil = Math.max(0, player.recoil - dt * 9);
  player.comboTimer -= dt;
  if (player.comboTimer <= 0) player.combo = 0;
  if (player.overdrive > 0)
    player.overdrive = Math.max(0, player.overdrive - dt);

  const target = unproject(mouse.x, mouse.y);
  mouse.worldX = target.x;
  mouse.worldY = target.y;
  player.angle = Math.atan2(target.y - player.y, target.x - player.x);
  const axis = inputAxis();
  let dx = axis.y + axis.x,
    dy = axis.y - axis.x,
    l = Math.hypot(dx, dy) || 1;
  dx /= l;
  dy /= l;
  if (player.dodgeTime > 0) {
    player.dodgeTime -= dt;
    player.vx = player.dodgeX * 780;
    player.vy = player.dodgeY * 780;
    moveBody(player, player.vx * dt, player.vy * dt);
    particle(player.x, player.y, 6, "#648a83", 3, 0.22);
  } else {
    const carried =
        player.scrap +
        player.reserve * 0.12 +
        player.medkits * 9 +
        player.grenades * 11,
      over = carried - player.carryMax,
      spdPenalty =
        over > 0 ? clamp(1 - (over / player.carryMax) * 0.55, 0.5, 1) : 1;
    player.carried = carried;
    player.overloaded = over > 0;
    const speed = player.speed * (player.overdrive > 0 ? 1.25 : 1) * spdPenalty,
      hasInput = Math.abs(axis.x) + Math.abs(axis.y) > 0,
      response = 1 - Math.exp(-dt * (hasInput ? 22 : 27));
    player.vx = lerp(player.vx, dx * speed, response);
    player.vy = lerp(player.vy, dy * speed, response);
    if (!hasInput && Math.hypot(player.vx, player.vy) < 2) {
      player.vx = 0;
      player.vy = 0;
    }
    moveBody(player, player.vx * dt, player.vy * dt);
  }

  if (mouse.down && aim.id === null && player) {
    let best = null,
      bd = 1e9;
    for (const e of enemies) {
      if (e.dead) continue;
      const dd = Math.hypot(e.x - player.x, e.y - player.y);
      if (dd < bd && dd < 620) {
        bd = dd;
        best = e;
      }
    }
    if (best) {
      const sp = P(best.x, best.y, 14);
      mouse.x = sp.x;
      mouse.y = sp.y;
    }
  }
  if (mouse.down) fire();
  if (player.reload > 0) {
    player.reload -= dt;
    if (player.reload <= 0) {
      const n = Math.min(player.magSize - player.ammo, player.reserve);
      player.ammo += n;
      player.reserve -= n;
      sound("reload");
    }
  }
  if (player.ammo <= 0 && player.reload <= 0 && player.reserve > 0) reload();
  if (player.overload >= 100 && player.overdrive <= 0) overdrive();
  if (player.hp < player.maxHp * 0.45 && player.medkits > 0) heal();
  grenRegenT -= dt;
  if (grenRegenT <= 0) {
    grenRegenT = 18;
    if (player.grenades < 3) {
      player.grenades++;
      feed("手雷已补充 +1（自动补给）");
    }
  }
  if (player.shieldT > 0) player.shieldT -= dt;
  if (respawnPt) {
    const wd = companions.find((c) => c.waiting);
    if (!wd) respawnPt = null;
    else if (dist(player, respawnPt) < 70) {
      companions.forEach((c) => {
        if (c.waiting) {
          c.waiting = false;
          c.invuln = 1.8;
          rings.push({
            x: c.x,
            y: c.y,
            r: 60,
            life: 0.5,
            max: 0.5,
            color: "#7cffb2",
          });
        }
      });
      respawnPt = null;
      notice("队友已接回", "小队重新集结，继续行动");
      sound("over", 0.12);
    }
  }
  if (interactTarget && interactProgress > 0 && interactTarget !== extraction) {
    interactFxT -= dt;
    if (interactFxT <= 0) {
      interactFxT = 0.1;
      particles.push({
        x: interactTarget.x + rnd(-16, 16),
        y: interactTarget.y + rnd(-12, 12),
        z: rnd(8, 36),
        color: "#7cffb2",
        size: 2.6,
        life: 0.5,
        max: 0.5,
        vx: rnd(-20, 20),
        vy: rnd(-20, 20),
        vz: rnd(50, 110),
      });
    }
  }

  interactTarget = nearestInteract();
  const instantTarget =
      crates.includes(interactTarget) || relays.includes(interactTarget),
    autoEx = interactTarget === extraction && activeMap().autoExtract,
    canProgress = autoEx || keys.KeyE || mouse.interact;
  if (interactTarget && canProgress) {
    const need = crates.includes(interactTarget)
      ? 2
      : relays.includes(interactTarget)
        ? 2
        : autoEx
          ? 1.2
          : 2;
    interactProgress += dt;
    shake = Math.max(shake, 2);
    if (interactProgress >= need) completeInteract(interactTarget);
  } else interactProgress = Math.max(0, interactProgress - dt * 3);
  if (interactTapT > 0) interactTapT = Math.max(0, interactTapT - dt);

  updateCompanions(dt);

  bullets.forEach((b) => {
    b.px = b.x;
    b.py = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (sweptCollide(b.px, b.py, b.x, b.y, 2, true)) b.life = 0;
    if (
      crates.some(
        (c) => !c.open && segmentHitsCircle(b.px, b.py, b.x, b.y, c, 20),
      ) ||
      relays.some((r) => segmentHitsCircle(b.px, b.py, b.x, b.y, r, 22))
    )
      b.life = 0;
    if (b.life <= 0) return;
    for (const p of props) {
      if (!p.dead && segmentHitsCircle(b.px, b.py, b.x, b.y, p, p.r + 5)) {
        p.hp -= b.damage;
        b.life = 0;
        if (p.hp <= 0 && !p.fuse) p.fuse = 0.05;
        break;
      }
    }
    if (b.life <= 0) return;
    for (const e of enemies) {
      if (!e.dead && segmentHitsCircle(b.px, b.py, b.x, b.y, e, e.r + 5)) {
        damageEnemy(e, b.damage, Math.atan2(b.vy, b.vx), b.companion ? 45 : 95);
        if (!b.companion) {
          hitMarker = e.dead ? 0.22 : 0.1;
          if (!e.dead && e.type === "brute") hitStop = Math.max(hitStop, 0.03);
          sound(e.dead ? "kill" : "hit", e.dead ? 0.05 : 0.025);
        }
        for (let i = 0; i < 3; i++) particle(b.x, b.y, 24, e.color, 2, 0.25);
        if (b.pierce > 0) b.pierce--;
        else b.life = 0;
        break;
      }
    }
  });
  bullets = bullets.filter((b) => b.life > 0);

  enemies.forEach((e) => {
    if (e.dead) return;
    e.moving = false;
    e.attackCd -= dt;
    e.phase += dt;
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        e.windup = 0;
        const wd = e.windupTarget || target;
        if (
          wd &&
          !(wd !== player && wd.downed) &&
          dist(e, wd) <= e.r + wd.r + 18
        ) {
          wd === player ? hurtPlayer(e.damage) : hurtCompanion(wd, e.damage);
        }
      }
    }
    let target = player,
      d = dist(e, player);
    for (const c of companions) {
      if (c.downed) continue;
      const cd = dist(e, c);
      if (cd < d * 0.82) {
        target = c;
        d = cd;
      }
    }
    if (d < 560 || noise > 42) e.alerted = true;
    if (e.alerted) {
      let a = Math.atan2(target.y - e.y, target.x - e.x),
        speed = e.speed * (relayCount === 2 ? 1.12 : 1);
      if (e.type === "runner") a += Math.sin(e.phase * 5) * 0.25;
      if (e.type === "brute" && d < 280) speed *= 1.7;
      if (e.type === "spitter" && d < 440 && d > 170) {
        speed = 0;
        if (e.attackCd <= 0) {
          e.attackCd = 2.2;
          acid.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 310,
            vy: Math.sin(a) * 310,
            life: 2,
          });
        }
      }
      if (d > e.r + target.r + 8)
        moveBody(
          e,
          (Math.cos(a) * speed + e.knockX) * dt,
          (Math.sin(a) * speed + e.knockY) * dt,
        );
      else if (e.windup > 0) {
      } else if (e.attackCd <= 0) {
        e.windup = e.type === "brute" ? 0.42 : 0.3;
        e.windupTarget = target;
        e.attackCd = e.type === "brute" ? 1.2 : 0.8;
      }
      if (e.type === "screamer" && !e.screamed && d < 420) {
        e.screamed = true;
        noise = 100;
        feed("尖啸者正在呼叫尸群", "hot");
        spawnWave(4, e);
        rings.push({
          x: e.x,
          y: e.y,
          r: 240,
          life: 0.7,
          max: 0.7,
          color: "#ba8bd0",
        });
      }
    }
    e.knockX *= Math.pow(0.03, dt);
    e.knockY *= Math.pow(0.03, dt);
  });
  enemies.forEach((e) => {
    if (e.dead) e.dyingT -= dt;
  });
  enemies = enemies.filter((e) => !(e.dead && e.dyingT <= 0));

  acid.forEach((a) => {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.life -= dt;
    if (dist(a, player) < 22) {
      hurtPlayer(10);
      a.life = 0;
    }
    if (a.life > 0) {
      for (const c of companions) {
        if (!c.downed && dist(a, c) < 20) {
          hurtCompanion(c, 10);
          a.life = 0;
          break;
        }
      }
    }
    if (a.life === 0)
      rings.push({
        x: a.x,
        y: a.y,
        r: 60,
        life: 0.3,
        max: 0.3,
        color: "#7acb8c",
      });
  });
  acid = acid.filter((a) => a.life > 0);

  props.forEach((p) => {
    if (p.fuse) {
      p.fuse -= dt;
      if (p.fuse <= 0 && !p.dead) {
        p.dead = true;
        explode(
          p.x,
          p.y,
          p.type === "car" ? 210 : 155,
          p.type === "car" ? 190 : 140,
        );
      }
    }
  });

  grenades.forEach((g) => {
    g.t += dt;
    const t = clamp(g.t / g.dur, 0, 1);
    g.x = lerp(g.sx, g.tx, t);
    g.y = lerp(g.sy, g.ty, t);
    if (t >= 1) {
      g.done = true;
      explode(g.x, g.y, 180, 175);
    }
  });
  grenades = grenades.filter((g) => !g.done);

  drops.forEach((d) => {
    d.life -= dt;
    d.bob += dt * 3;
    if (dist(d, player) < 46) collectDrop(d);
    else {
      for (const c of companions) {
        if (c.downed || c.waiting) continue;
        if (dist(d, c) < 40) {
          collectDrop(d, c);
          break;
        }
      }
    }
  });
  drops = drops.filter((d) => d.life > 0);

  particles.forEach((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vz -= 280 * dt;
    if (p.z < 0) {
      p.z = 0;
      p.vz *= -0.25;
      p.vx *= 0.7;
      p.vy *= 0.7;
    }
  });
  particles = particles.filter((p) => p.life > 0);
  rings.forEach((r) => (r.life -= dt));
  rings = rings.filter((r) => r.life > 0);
  texts.forEach((t) => {
    t.life -= dt;
    t.z += dt * 35;
  });
  texts = texts.filter((t) => t.life > 0);
  shake = Math.max(0, shake - dt * 24);
  flash = Math.max(0, flash - dt);
  hitMarker = Math.max(0, hitMarker - dt);

  const aimP = unproject(mouse.x, mouse.y),
    tx =
      (player.x - player.y) * IX +
      (aimP.x - player.x - (aimP.y - player.y)) * 0.035,
    ty =
      (player.x + player.y) * IY +
      (aimP.x - player.x + (aimP.y - player.y)) * 0.02;
  view.x = lerp(view.x, tx, 1 - Math.pow(0.001, dt));
  view.y = lerp(view.y, ty, 1 - Math.pow(0.001, dt));
  if (hudClock <= 0) {
    hudClock = 0.08;
  }
}

/* 原 DOM 版 updateHUD 已移除：HUD 由 canvas 界面层每帧直接读取游戏状态绘制 */

function groundPatch(x, y, rx, ry, color) {
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * TAU,
      p = P(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 1);
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function drawGround() {
  if (selectedMap === "sh") {
    drawCandyGround();
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#172629");
  g.addColorStop(1, "#0c1416");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  worldPoly(
    [
      { x: 0, y: 0 },
      { x: WORLD.w, y: 0 },
      { x: WORLD.w, y: WORLD.h },
      { x: 0, y: WORLD.h },
    ],
    "#1b292a",
  );

  for (let x = 0; x <= WORLD.w; x += 120)
    lineWorld({ x, y: 0 }, { x, y: WORLD.h }, "#263536", 1);
  for (let y = 0; y <= WORLD.h; y += 120)
    lineWorld({ x: 0, y }, { x: WORLD.w, y }, "#263536", 1);

  const roads = [
    { x: 0, y: 470, w: 2400, h: 150 },
    { x: 0, y: 970, w: 2400, h: 150 },
    { x: 0, y: 1440, w: 2400, h: 100 },
    { x: 510, y: 0, w: 150, h: 1800 },
    { x: 1100, y: 0, w: 150, h: 1800 },
    { x: 1640, y: 0, w: 150, h: 1800 },
    { x: 2110, y: 0, w: 160, h: 1800 },
  ];
  roads.forEach((r) => {
    worldPoly(
      [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ],
      "#172224",
      "#314043",
    );
    lineWorld({ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, "#5a656055", 2);
    lineWorld(
      { x: r.x, y: r.y + r.h },
      { x: r.x + r.w, y: r.y + r.h },
      "#0b121388",
      3,
    );
  });

  for (const lp of [
    [560, 470],
    [1180, 470],
    [1740, 470],
    [560, 970],
    [1180, 970],
    [1740, 970],
  ]) {
    const q = P(lp[0], lp[1], 0),
      g = ctx.createRadialGradient(q.x, q.y - 30, 2, q.x, q.y - 30, 90);
    g.addColorStop(0, "#ffcf7a22");
    g.addColorStop(1, "#ffcf7a00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(q.x, q.y - 30, 90, 0, TAU);
    ctx.fill();
  }

  for (let x = 30; x < 2350; x += 100) {
    lineWorld({ x, y: 545 }, { x: x + 45, y: 545 }, "#687169", 2);
    lineWorld({ x, y: 1045 }, { x: x + 45, y: 1045 }, "#687169", 2);
  }
  for (let y = 20; y < 1780; y += 100) {
    lineWorld({ x: 585, y }, { x: 585, y: y + 45 }, "#59665f", 2);
    lineWorld({ x: 1175, y }, { x: 1175, y: y + 45 }, "#59665f", 2);
    lineWorld({ x: 1715, y }, { x: 1715, y: y + 45 }, "#59665f", 2);
    lineWorld({ x: 2190, y }, { x: 2190, y: y + 45 }, "#59665f", 2);
  }

  for (const cx of [585, 1175, 1715, 2190])
    for (const cy of [545, 1045, 1490]) {
      for (let i = 0; i < 5; i++) {
        const x = cx - 45 + i * 22;
        worldPoly(
          [
            { x, y: cy - 20 },
            { x: x + 10, y: cy - 20 },
            { x: x + 10, y: cy + 20 },
            { x, y: cy + 20 },
          ],
          "#a1a99b66",
        );
      }
    }

  for (const m of [
    [585, 800],
    [1175, 1230],
    [1715, 860],
    [2040, 1045],
  ]) {
    groundPatch(m[0], m[1], 18, 18, "#10191b");
    groundRing(m[0], m[1], 18, "#53615c", 1.5);
    lineWorld(
      { x: m[0] - 10, y: m[1] },
      { x: m[0] + 10, y: m[1] },
      "#35423e",
      1,
    );
  }

  for (const p of [
    [820, 900, 70, 24],
    [1370, 1030, 62, 18],
    [350, 520, 55, 16],
    [1960, 1490, 74, 20],
  ]) {
    groundPatch(p[0], p[1], p[2], p[3], "#25424755");
    groundRing(p[0], p[1], Math.min(p[2], p[3]), "#51706a33", 1);
  }

  const cracks = [
    [
      [350, 1010],
      [390, 1020],
      [420, 1005],
      [455, 1016],
    ],
    [
      [1300, 530],
      [1335, 548],
      [1360, 538],
      [1395, 550],
    ],
    [
      [720, 1390],
      [750, 1405],
      [790, 1396],
    ],
    [
      [1850, 920],
      [1880, 936],
      [1910, 925],
    ],
  ];
  cracks.forEach((line) => {
    for (let i = 1; i < line.length; i++)
      lineWorld(
        { x: line[i - 1][0], y: line[i - 1][1] },
        { x: line[i][0], y: line[i][1] },
        "#0b141688",
        1.4,
      );
  });

  worldPoly(
    [
      { x: 2290, y: 0 },
      { x: 2400, y: 0 },
      { x: 2400, y: 1800 },
      { x: 2290, y: 1800 },
    ],
    "#102b30",
  );
  for (let y = 0; y < 1800; y += 90)
    lineWorld(
      { x: 2300, y: y + Math.sin(time + y) * 10 },
      { x: 2390, y: y + 20 },
      "#2d5e62",
      2,
    );

  relays.forEach((r) => {
    groundRing(r.x, r.y, 58, r.active ? "#6de2d2" : "#e9b65f", 2);
    groundRing(r.x, r.y, 70, r.active ? "#6de2d244" : "#e9b65f33", 1);
  });
  if (relayCount === 2) {
    groundRing(extraction.x, extraction.y, extraction.r, "#6de2d2", 3);
    groundRing(extraction.x, extraction.y, extraction.r + 18, "#6de2d255", 2);
  }
}

function drawCandyGround() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#c7f3ef");
  g.addColorStop(0.55, "#ffe0ed");
  g.addColorStop(1, "#fff1c7");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  worldPoly(
    [
      { x: 0, y: 0 },
      { x: WORLD.w, y: 0 },
      { x: WORLD.w, y: WORLD.h },
      { x: 0, y: WORLD.h },
    ],
    "#f9e7c9",
  );

  for (let x = 0; x < WORLD.w; x += 120)
    for (let y = 0; y < WORLD.h; y += 120)
      if ((x / 120 + y / 120) % 2 === 0)
        worldPoly(
          [
            { x, y },
            { x: x + 120, y },
            { x: x + 120, y: y + 120 },
            { x, y: y + 120 },
          ],
          "#f7dfcf55",
        );

  const roads = [
    { x: 0, y: 470, w: 2400, h: 150 },
    { x: 0, y: 970, w: 2400, h: 150 },
    { x: 0, y: 1440, w: 2400, h: 100 },
    { x: 510, y: 0, w: 150, h: 1800 },
    { x: 1100, y: 0, w: 150, h: 1800 },
    { x: 1640, y: 0, w: 150, h: 1800 },
    { x: 2110, y: 0, w: 160, h: 1800 },
  ];
  roads.forEach((r, i) => {
    worldPoly(
      [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ],
      i % 2 ? "#b9dff0" : "#c8c2ed",
      "#ffffffaa",
    );
    lineWorld({ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, "#fff9", 3);
    lineWorld(
      { x: r.x, y: r.y + r.h },
      { x: r.x + r.w, y: r.y + r.h },
      "#9d8fc255",
      3,
    );
  });

  for (let x = 30; x < 2350; x += 100) {
    lineWorld({ x, y: 545 }, { x: x + 45, y: 545 }, "#fffde9", 3);
    lineWorld({ x, y: 1045 }, { x: x + 45, y: 1045 }, "#fffde9", 3);
  }
  for (let y = 20; y < 1780; y += 100) {
    lineWorld({ x: 585, y }, { x: 585, y: y + 45 }, "#fffde9", 3);
    lineWorld({ x: 1175, y }, { x: 1175, y: y + 45 }, "#fffde9", 3);
    lineWorld({ x: 1715, y }, { x: 1715, y: y + 45 }, "#fffde9", 3);
    lineWorld({ x: 2190, y }, { x: 2190, y: y + 45 }, "#fffde9", 3);
  }

  for (const cx of [585, 1175, 1715, 2190])
    for (const cy of [545, 1045, 1490])
      for (let i = 0; i < 5; i++) {
        const x = cx - 45 + i * 22;
        worldPoly(
          [
            { x, y: cy - 20 },
            { x: x + 10, y: cy - 20 },
            { x: x + 10, y: cy + 20 },
            { x, y: cy + 20 },
          ],
          "#ffffffcc",
        );
      }

  for (const m of [
    [585, 800],
    [1175, 1230],
    [1715, 860],
    [2040, 1045],
  ]) {
    groundPatch(m[0], m[1], 18, 18, "#b28fc2");
    groundRing(m[0], m[1], 18, "#fff7", 1.5);
    lineWorld({ x: m[0] - 10, y: m[1] }, { x: m[0] + 10, y: m[1] }, "#fff8", 1);
  }

  for (const p of [
    [820, 900, 70, 24],
    [1370, 1030, 62, 18],
    [350, 520, 55, 16],
    [1960, 1490, 74, 20],
  ]) {
    groundPatch(p[0], p[1], p[2], p[3], "#79dfdf55");
    groundRing(p[0], p[1], Math.min(p[2], p[3]), "#ffffff88", 1.5);
  }

  worldPoly(
    [
      { x: 2290, y: 0 },
      { x: 2400, y: 0 },
      { x: 2400, y: 1800 },
      { x: 2290, y: 1800 },
    ],
    "#68d8e6",
  );
  for (let y = 0; y < 1800; y += 75) {
    lineWorld(
      { x: 2300, y: y + Math.sin(time * 1.4 + y) * 8 },
      { x: 2390, y: y + 18 },
      "#d9ffffaa",
      3,
    );
    const q = P(2340, y + 30, 2);
    ctx.fillStyle = "#ffffff99";
    ctx.beginPath();
    ctx.arc(q.x, q.y, 2.2, 0, TAU);
    ctx.fill();
  }

  const pearl = decor.find((d) => d.type === "pearlLandmark");
  if (pearl) {
    groundPatch(pearl.x, pearl.y, 82, 82, "#fff4fa");
    groundRing(pearl.x, pearl.y, 78, "#ff9fc4", 3);
    groundRing(pearl.x, pearl.y, 58, "#ffffffaa", 2);
  }

  relays.forEach((r) => {
    groundRing(r.x, r.y, 58, r.active ? "#38c9ad" : "#ff8cae", 3);
    groundRing(r.x, r.y, 70, r.active ? "#68e5c766" : "#ff9ebb55", 2);
  });
  if (relayCount === 2) {
    groundRing(extraction.x, extraction.y, extraction.r, "#29bfb3", 4);
    groundRing(extraction.x, extraction.y, extraction.r + 18, "#ffffff88", 2);
  }
}

let playerOccluded = false;
const occludedCompanions = new Set();

function updateOcclusion() {
  playerOccluded = false;
  occludedCompanions.clear();
  if (!player) return;
  const active = mode === "playing" || mode === "paused" || mode === "result",
    actors = [player, ...companions];
  buildings.forEach((b) => {
    let target = 1;
    if (active) {
      const pts = [
          P(b.x, b.y),
          P(b.x + b.w, b.y),
          P(b.x + b.w, b.y + b.h),
          P(b.x, b.y + b.h),
          P(b.x, b.y, b.z),
          P(b.x + b.w, b.y, b.z),
          P(b.x + b.w, b.y + b.h, b.z),
          P(b.x, b.y + b.h, b.z),
        ],
        minX = Math.min(...pts.map((p) => p.x)) - 20,
        maxX = Math.max(...pts.map((p) => p.x)) + 20,
        minY = Math.min(...pts.map((p) => p.y)) - 12,
        maxY = Math.max(...pts.map((p) => p.y)) + 15,
        cover = (p) => p.x > minX && p.x < maxX && p.y > minY && p.y < maxY;
      for (const o of actors) {
        if (b.depth <= o.x + o.y + 35) continue;
        const head = P(o.x, o.y, 72),
          body = P(o.x, o.y, 25);
        if (cover(head) || cover(body)) {
          target = 0.14;
          if (o === player) playerOccluded = true;
          else occludedCompanions.add(o);
        }
      }
    }
    b.fade = lerp(b.fade !== undefined ? b.fade : 1, target, reduced ? 1 : 0.2);
  });
  decor.forEach((d) => {
    const heights = { pearlLandmark: 345, pingAn: 390, springBamboo: 245 },
      height = heights[d.type];
    if (!height) {
      d.fade = 1;
      return;
    }
    let target = 1;
    if (active) {
      const base = P(d.x, d.y),
        top = P(d.x, d.y, height),
        minX = base.x - 58,
        maxX = base.x + 58,
        minY = top.y - 55,
        maxY = base.y + 20,
        cover = (q) => q.x > minX && q.x < maxX && q.y > minY && q.y < maxY;
      for (const o of actors) {
        if (d.x + d.y <= o.x + o.y + 8) continue;
        const head = P(o.x, o.y, 72),
          body = P(o.x, o.y, 25);
        if (cover(head) || cover(body)) {
          target = 0.2;
          if (o === player) playerOccluded = true;
          else occludedCompanions.add(o);
        }
      }
    }
    d.fade = lerp(d.fade !== undefined ? d.fade : 1, target, reduced ? 1 : 0.2);
  });
}

function drawBuildingDetails(b) {
  if (b.w < 80 || b.h < 80 || b.z < 45) return;
  const s = b.style || 0,
    rows = Math.min(7, Math.max(2, Math.floor(b.z / 38))),
    fc = Math.min(7, Math.max(3, Math.floor(b.w / 48))),
    sc = Math.min(7, Math.max(3, Math.floor(b.h / 48))),
    dark = ["#16313a", "#202c29", "#2b2523", "#1d292c"][s],
    glass = ["#28505c", "#34413a", "#42352e", "#2c3b3d"][s];
  for (let r = 1; r <= rows; r++) {
    const z = (r / (rows + 1)) * b.z,
      wh = Math.min(10, (b.z / (rows + 1)) * 0.42);
    for (let c = 0; c < fc; c++) {
      const f0 = (c + 0.2) / fc,
        f1 = (c + 0.76) / fc,
        lit = (r * 5 + c + s * 3) % 13 === 0;
      poly(
        [
          P(b.x + b.w * f0, b.y + b.h, z),
          P(b.x + b.w * f1, b.y + b.h, z),
          P(b.x + b.w * f1, b.y + b.h, z + wh),
          P(b.x + b.w * f0, b.y + b.h, z + wh),
        ],
        lit ? "#9d7d4d" : (r + c) % 4 === 0 ? glass : dark,
        s === 0 ? "#52747b55" : null,
      );
    }
    for (let c = 0; c < sc; c++) {
      const f0 = (c + 0.2) / sc,
        f1 = (c + 0.76) / sc,
        lit = (r * 7 + c + s) % 14 === 0;
      poly(
        [
          P(b.x + b.w, b.y + b.h * f0, z),
          P(b.x + b.w, b.y + b.h * f1, z),
          P(b.x + b.w, b.y + b.h * f1, z + wh),
          P(b.x + b.w, b.y + b.h * f0, z + wh),
        ],
        lit ? "#a78654" : (r + c) % 3 === 0 ? glass : dark,
        s === 0 ? "#52747b55" : null,
      );
    }
  }
  ctx.strokeStyle = s === 2 ? "#130f0e55" : "#0a141655";
  ctx.lineWidth = s === 1 ? 3 : 1.5;
  for (let i = 1; i <= 3; i++) {
    const fx = (i * 0.27 + 0.06) % 1,
      fy = (i * 0.31 + 0.11) % 1;
    let a = P(b.x + b.w * fx, b.y + b.h, b.z * 0.82),
      q = P(b.x + b.w * fx, b.y + b.h, b.z * (0.3 + i * 0.06));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    a = P(b.x + b.w, b.y + b.h * fy, b.z * 0.76);
    q = P(b.x + b.w, b.y + b.h * fy, b.z * (0.26 + i * 0.05));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#15202277";
  ctx.lineWidth = 1;
  const c0 = P(b.x + b.w * 0.2, b.y + b.h * 0.32, b.z + 0.4),
    c1 = P(b.x + b.w * 0.38, b.y + b.h * 0.43, b.z + 0.4),
    c2 = P(b.x + b.w * 0.47, b.y + b.h * 0.38, b.z + 0.4);
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.stroke();
  const roofBox = (fx, fy, fw, fd, fh, color) => {
    const x = b.x + b.w * fx,
      y = b.y + b.h * fy,
      w = b.w * fw,
      h = b.h * fd,
      z = b.z;
    poly(
      [
        P(x + w, y, z),
        P(x + w, y + h, z),
        P(x + w, y + h, z + fh),
        P(x + w, y, z + fh),
      ],
      "#263235",
    );
    poly(
      [
        P(x, y + h, z),
        P(x + w, y + h, z),
        P(x + w, y + h, z + fh),
        P(x, y + h, z + fh),
      ],
      "#35413f",
    );
    poly(
      [
        P(x, y, z + fh),
        P(x + w, y, z + fh),
        P(x + w, y + h, z + fh),
        P(x, y + h, z + fh),
      ],
      color,
      "#71817b55",
    );
  };
  if (s === 0) {
    roofBox(0.15, 0.18, 0.22, 0.2, 8, "#5d6c69");
    roofBox(0.57, 0.58, 0.18, 0.2, 6, "#4c5c5b");
  } else if (s === 1) {
    roofBox(0.12, 0.56, 0.2, 0.18, 5, "#4a5350");
    const t = P(b.x + b.w * 0.68, b.y + b.h * 0.38, b.z + 12);
    ctx.fillStyle = "#293735";
    ctx.fillRect(t.x - 10, t.y - 21, 20, 21);
    ctx.fillStyle = "#55645e";
    ctx.beginPath();
    ctx.ellipse(t.x, t.y - 21, 10, 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#1a2423";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x - 7, t.y);
    ctx.lineTo(t.x - 8, t.y + 7);
    ctx.moveTo(t.x + 7, t.y);
    ctx.lineTo(t.x + 8, t.y + 7);
    ctx.stroke();
  } else if (s === 2) {
    roofBox(0.12, 0.14, 0.18, 0.18, 5, "#4d4a43");
    const q = P(b.x + b.w * 0.58, b.y + b.h * 0.52, b.z + 24);
    ctx.strokeStyle = "#1a201f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(q.x - 16, q.y);
    ctx.lineTo(q.x - 16, q.y + 20);
    ctx.moveTo(q.x + 16, q.y);
    ctx.lineTo(q.x + 16, q.y + 20);
    ctx.stroke();
    ctx.fillStyle = "#2a3331";
    ctx.fillRect(q.x - 28, q.y - 20, 56, 21);
    ctx.fillStyle = "#a4603e";
    ctx.fillRect(q.x - 25, q.y - 17, 4, 15);
    ctx.fillStyle = "#71857b";
    ctx.fillRect(q.x - 16, q.y - 13, 35, 3);
    ctx.fillRect(q.x - 16, q.y - 6, 25, 2);
  } else {
    roofBox(0.13, 0.15, 0.24, 0.2, 7, "#53605e");
    roofBox(0.55, 0.55, 0.22, 0.18, 9, "#465352");
    const a = P(b.x + b.w * 0.72, b.y + b.h * 0.25, b.z),
      q = P(b.x + b.w * 0.72, b.y + b.h * 0.25, b.z + 42);
    ctx.strokeStyle = "#83958e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.fillStyle = "#ff8a50";
    ctx.beginPath();
    ctx.arc(q.x, q.y, 2.5, 0, TAU);
    ctx.fill();
  }
}

function candyTint(color, amount) {
  let r, g, b;
  if (color[0] === "#") {
    const n = parseInt(color.slice(1), 16);
    r = n >> 16;
    g = (n >> 8) & 255;
    b = n & 255;
  } else {
    const m = color.match(/[\d.]+/g) || [255, 160, 200];
    [r, g, b] = m.map(Number);
  }
  const target = amount >= 0 ? 255 : 58,
    t = Math.abs(amount);
  return `rgb(${Math.round(r + (target - r) * t)},${Math.round(g + (target - g) * t)},${Math.round(b + (target - b) * t)})`;
}

function gummySphere(x, y, r, color, squash = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  const g = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.06, 0, 0, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.18, candyTint(color, 0.45));
  g.addColorStop(0.68, color);
  g.addColorStop(1, candyTint(color, -0.2));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffffffa0";
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.22, r * 0.11, -0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPearlTower(b) {
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2,
    base = P(cx, cy, b.z),
    top = P(cx, cy, b.z + 245);
  ctx.strokeStyle = "#fff7f4";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  ctx.strokeStyle = "#d86aa7";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#f7a8c9";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(base.x + side * 36, base.y + 8);
    ctx.lineTo(base.x + side * 12, base.y - 72);
    ctx.stroke();
  }
  let q = P(cx, cy, b.z + 70);
  gummySphere(q.x, q.y, 29, "#ff82b5", 0.94);
  q = P(cx, cy, b.z + 164);
  gummySphere(q.x, q.y, 21, "#ffa3c7", 0.96);
  q = P(cx, cy, b.z + 224);
  gummySphere(q.x, q.y, 10, "#c5a4f2");
  ctx.strokeStyle = "#875ca7";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x, top.y - 48);
  ctx.stroke();
  ctx.fillStyle = "#ffdf69";
  ctx.beginPath();
  ctx.arc(top.x, top.y - 48, 4, 0, TAU);
  ctx.fill();
}

function landmarkLabel(text, x, y, light = false) {
  ctx.font = '800 11px "Microsoft YaHei"';
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = light ? "#071419dd" : "#ffffffdd";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = light ? "#d6f2f0" : "#67416f";
  ctx.fillText(text, x, y);
}

function drawPearlLandmark(d) {
  const p = P(d.x, d.y);
  ctx.save();
  ctx.globalAlpha *= d.fade !== undefined ? d.fade : 1;
  ctx.fillStyle = "#81556f2c";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 5, 51, 18, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffd8e9";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 45, 16, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ff9dc4";
  ctx.fillRect(p.x - 33, p.y - 17, 66, 17);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 17, 33, 12, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#fff8fb";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(p.x + side * 25, p.y - 16);
    ctx.lineTo(p.x + side * 10, p.y - 89);
    ctx.stroke();
    ctx.strokeStyle = "#df6da7";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x + side * 25, p.y - 16);
    ctx.lineTo(p.x + side * 10, p.y - 89);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff7fa";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 17);
  ctx.lineTo(p.x, p.y - 286);
  ctx.stroke();
  ctx.strokeStyle = "#cf649d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 17);
  ctx.lineTo(p.x, p.y - 286);
  ctx.stroke();
  gummySphere(p.x, p.y - 91, 33, "#ff82b5", 0.94);
  gummySphere(p.x, p.y - 187, 23, "#ffa3c7", 0.96);
  gummySphere(p.x, p.y - 260, 12, "#c5a4f2");
  for (const [yy, rx] of [
    [91, 35],
    [187, 25],
    [260, 13],
  ]) {
    ctx.strokeStyle = "#fff9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - yy, rx, rx * 0.3, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = "#86569f";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 282);
  ctx.lineTo(p.x, p.y - 337);
  ctx.stroke();
  ctx.fillStyle = "#ffdf69";
  ctx.beginPath();
  ctx.arc(p.x, p.y - 339, 5, 0, TAU);
  ctx.fill();
  landmarkLabel("东方明珠 · 糖云塔", p.x, p.y + 36);
  ctx.restore();
}

function drawShenzhenLandmark(d) {
  const p = P(d.x, d.y);
  ctx.save();
  ctx.globalAlpha *= d.fade !== undefined ? d.fade : 1;
  if (d.type === "bayBridge") {
    ctx.strokeStyle = "#70b7c088";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - 125, p.y + 8 + i * 7);
      ctx.quadraticCurveTo(p.x, p.y + i * 7, p.x + 125, p.y + 5 + i * 7);
      ctx.stroke();
    }
    ctx.strokeStyle = "#718e96";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(p.x - 118, p.y - 30);
    ctx.lineTo(p.x + 118, p.y - 30);
    ctx.stroke();
    for (const side of [-1, 1]) {
      const x = p.x + side * 61;
      ctx.strokeStyle = "#b4c9c9";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, p.y - 25);
      ctx.lineTo(x, p.y - 119);
      ctx.stroke();
      ctx.strokeStyle = "#7e9da4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 15, p.y - 94);
      ctx.lineTo(x + 15, p.y - 94);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x, p.y - 108 + i * 7);
        ctx.lineTo(x + side * (25 + i * 13), p.y - 30);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "#a8c0c3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 61, p.y - 112);
    ctx.quadraticCurveTo(p.x, p.y - 45, p.x + 61, p.y - 112);
    ctx.stroke();
    landmarkLabel("深圳湾大桥", p.x, p.y + 48, true);
    ctx.restore();
    return;
  }
  ctx.fillStyle = "#07141977";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, d.type === "pingAn" ? 43 : 36, 13, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = d.type === "pingAn" ? "#2c454c" : "#345c65";
  ctx.fillRect(p.x - 30, p.y - 17, 60, 17);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 17, 30, 11, 0, 0, TAU);
  ctx.fill();
  if (d.type === "pingAn") {
    const top = p.y - 326;
    ctx.fillStyle = "#1b313a";
    ctx.beginPath();
    ctx.moveTo(p.x - 30, p.y - 17);
    ctx.lineTo(p.x - 16, top + 25);
    ctx.lineTo(p.x, top);
    ctx.lineTo(p.x, p.y - 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#355863";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 17);
    ctx.lineTo(p.x, top);
    ctx.lineTo(p.x + 16, top + 25);
    ctx.lineTo(p.x + 30, p.y - 17);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#82aeb8";
    ctx.lineWidth = 2;
    for (let i = 1; i < 15; i++) {
      const f = i / 15,
        y = p.y - 17 - 309 * f,
        w = 30 - 14 * f;
      ctx.beginPath();
      ctx.moveTo(p.x - w, y);
      ctx.lineTo(p.x + w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#9dc8ce";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, top);
    ctx.lineTo(p.x, top - 58);
    ctx.stroke();
    ctx.fillStyle = "#ff8a50";
    ctx.beginPath();
    ctx.arc(p.x, top - 58, 3, 0, TAU);
    ctx.fill();
    landmarkLabel("平安金融中心", p.x, p.y + 34, true);
  } else {
    const top = p.y - 225;
    ctx.fillStyle = "#21424d";
    ctx.beginPath();
    ctx.moveTo(p.x - 27, p.y - 17);
    ctx.bezierCurveTo(p.x - 38, p.y - 110, p.x - 24, top + 30, p.x, top);
    ctx.lineTo(p.x, p.y - 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#477783";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 17);
    ctx.lineTo(p.x, top);
    ctx.bezierCurveTo(
      p.x + 24,
      top + 30,
      p.x + 38,
      p.y - 110,
      p.x + 27,
      p.y - 17,
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#8fbac0";
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 11; i++) {
      const f = i / 11,
        y = p.y - 17 - 208 * f,
        w = 27 + Math.sin(f * Math.PI) * 7 - f * 18;
      ctx.beginPath();
      ctx.moveTo(p.x - w, y);
      ctx.quadraticCurveTo(p.x, y + 5, p.x + w, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#d5a85e";
    ctx.beginPath();
    ctx.ellipse(p.x, top + 4, 8, 4, 0, 0, TAU);
    ctx.fill();
    landmarkLabel("春笋大厦", p.x, p.y + 34, true);
  }
  ctx.restore();
}

function drawCandyPrism(b) {
  ctx.save();
  ctx.globalAlpha *= b.fade !== undefined ? b.fade : 1;
  const puff = b.pulse ? 1 + Math.sin(time * 3 + b.x * 0.02) * 0.018 : 1,
    baseZ = b.baseZ || 0,
    kind = b.kind || "plain",
    z = baseZ + b.z * puff,
    a = P(b.x, b.y, baseZ),
    p1 = P(b.x + b.w, b.y, baseZ),
    p2 = P(b.x + b.w, b.y + b.h, baseZ),
    p3 = P(b.x, b.y + b.h, baseZ),
    t0 = P(b.x, b.y, z),
    t1 = P(b.x + b.w, b.y, z),
    t2 = P(b.x + b.w, b.y + b.h, z),
    t3 = P(b.x, b.y + b.h, z),
    base = b.color || "#ffabc8";
  if (!baseZ)
    groundPatch(
      b.x + b.w * 0.53,
      b.y + b.h * 0.56,
      b.w * 0.57,
      b.h * 0.57,
      "#76547922",
    );
  const sideA = ctx.createLinearGradient(p1.x, p1.y, t1.x, t1.y);
  sideA.addColorStop(0, candyTint(base, -0.08));
  sideA.addColorStop(1, candyTint(base, -0.3));
  poly([p1, p2, t2, t1], sideA, "#ffffff66");
  const sideB = ctx.createLinearGradient(p3.x, p3.y, t3.x, t3.y);
  sideB.addColorStop(0, candyTint(base, 0.08));
  sideB.addColorStop(1, candyTint(base, -0.18));
  poly([p3, p2, t2, t3], sideB, "#ffffff88");
  const roof = ctx.createLinearGradient(t0.x, t0.y, t2.x, t2.y);
  roof.addColorStop(0, candyTint(base, 0.28));
  roof.addColorStop(0.45, candyTint(base, 0.06));
  roof.addColorStop(1, base);
  ctx.lineJoin = "round";
  poly([t0, t1, t2, t3], roof, "#ffffffdd", 2.2);
  ctx.strokeStyle = "#ffffff99";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(t0.x, t0.y);
  ctx.lineTo(t3.x, t3.y);
  ctx.stroke();

  const cx = (t0.x + t1.x + t2.x + t3.x) / 4,
    cy = (t0.y + t1.y + t2.y + t3.y) / 4,
    inset = [t0, t1, t2, t3].map((q) => ({
      x: q.x + (cx - q.x) * 0.09,
      y: q.y + (cy - q.y) * 0.09,
    }));
  poly(inset, "#ffffff16", "#ffffff66", 1);
  for (let i = 1; i <= 3; i++) {
    const f = i / 4,
      l = P(b.x + b.w * f, b.y + b.h, baseZ + b.z * 0.18),
      r = P(b.x + b.w * f, b.y + b.h, baseZ + b.z * 0.72);
    ctx.strokeStyle = "#ffffff66";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
  }
  for (let i = 1; i <= 2; i++) {
    const f = i / 3,
      l = P(b.x + b.w, b.y + b.h * f, baseZ + b.z * 0.2),
      r = P(b.x + b.w, b.y + b.h * f, baseZ + b.z * 0.68);
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
  }

  if (b.w > 150 && b.h > 130) {
    const q1 = P(b.x + b.w * 0.28, b.y + b.h * 0.34, z + 8),
      q2 = P(b.x + b.w * 0.7, b.y + b.h * 0.63, z + 7);
    gummySphere(
      q1.x,
      q1.y,
      Math.min(14, b.w * 0.055),
      candyTint(base, 0.25),
      0.78,
    );
    gummySphere(
      q2.x,
      q2.y,
      Math.min(11, b.w * 0.045),
      candyTint(base, 0.4),
      0.8,
    );
  }
  if (kind === "waffle") {
    ctx.strokeStyle = "#a66d7540";
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 6; i++)
      lineWorld(
        { x: b.x + (b.w * i) / 6, y: b.y + 8 },
        { x: b.x + (b.w * i) / 6, y: b.y + b.h - 8 },
        "#a66d7540",
        1.4,
        z + 1,
      );
    for (let i = 1; i < 5; i++)
      lineWorld(
        { x: b.x + 8, y: b.y + (b.h * i) / 5 },
        { x: b.x + b.w - 8, y: b.y + (b.h * i) / 5 },
        "#ffffff70",
        1.4,
        z + 1,
      );
  }

  if (kind === "gumdrop") {
    const q = P(b.x + b.w * 0.5, b.y + b.h * 0.52, z + 12),
      r = Math.min(42, b.w * 0.17, b.h * 0.17);
    gummySphere(q.x, q.y, r, base, 0.82);
    gummySphere(q.x - r * 0.85, q.y + 5, r * 0.58, candyTint(base, 0.12), 0.85);
    gummySphere(q.x + r * 0.85, q.y + 5, r * 0.58, candyTint(base, 0.2), 0.85);
  }

  if (kind === "cake")
    drawCandyPrism({
      x: b.x + b.w * 0.17,
      y: b.y + b.h * 0.17,
      w: b.w * 0.66,
      h: b.h * 0.66,
      z: b.z * 0.34,
      baseZ: b.z,
      color: candyTint(base, 0.08),
      kind: "plain",
      fade: 1,
    });

  if (kind === "capsule") {
    for (let i = 0; i < 5; i++) {
      const x0 = b.x + b.w * (0.08 + i * 0.18),
        x1 = b.x + b.w * (0.08 + i * 0.18 + 0.09);
      poly(
        [
          P(x0, b.y + b.h, z * 0.48),
          P(x1, b.y + b.h, z * 0.48),
          P(x1, b.y + b.h, z * 0.34),
          P(x0, b.y + b.h, z * 0.34),
        ],
        i % 2 ? "#fff5e8" : "#ff6f9b",
      );
    }
    const q = P(b.x + b.w * 0.72, b.y + b.h * 0.35, z + 40);
    ctx.strokeStyle = "#95628c";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y + 30);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    gummySphere(q.x, q.y - 4, 13, "#ffd052", 0.94);
  }

  if (b.tag && b.w > 170) {
    const q = P(b.x + b.w * 0.48, b.y + b.h, z * 0.22);
    ctx.font = '700 9px "Microsoft YaHei"';
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffffaa";
    ctx.strokeText(b.tag, q.x, q.y);
    ctx.fillStyle = "#79516f";
    ctx.fillText(b.tag, q.x, q.y);
  }

  if (b.label) {
    const lift =
        kind === "gumdrop" ? 52 : kind === "cake" ? b.z * 0.34 + 20 : 20,
      q = P(b.x + b.w / 2, b.y + b.h / 2, z + lift);
    ctx.font = '700 11px "Microsoft YaHei"';
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffffdd";
    ctx.strokeText(b.label, q.x, q.y);
    ctx.fillStyle = "#63436f";
    ctx.fillText(b.label, q.x, q.y);
    if (b.label.includes("东方明珠")) drawPearlTower(b);
  }
  ctx.restore();
  if ((b.fade !== undefined ? b.fade : 1) < 0.65)
    poly([t0, t1, t2, t3], null, "#ffffffdd", 2);
}

function drawPrism(b) {
  if (selectedMap === "sh") {
    drawCandyPrism(b);
    return;
  }
  ctx.save();
  ctx.globalAlpha *= b.fade !== undefined ? b.fade : 1;
  const a = P(b.x, b.y),
    p1 = P(b.x + b.w, b.y),
    p2 = P(b.x + b.w, b.y + b.h),
    p3 = P(b.x, b.y + b.h),
    t0 = P(b.x, b.y, b.z),
    t1 = P(b.x + b.w, b.y, b.z),
    t2 = P(b.x + b.w, b.y + b.h, b.z),
    t3 = P(b.x, b.y + b.h, b.z);
  const pal = [
    ["#182c33", "#213941"],
    ["#29312e", "#39413a"],
    ["#352a27", "#49362f"],
    ["#272f31", "#394244"],
  ][b.style || 0];
  poly([p1, p2, t2, t1], pal[0]);
  poly([p3, p2, t2, t3], pal[1]);
  poly([t0, t1, t2, t3], b.color, "#4d5c5d");
  const rows = Math.min(7, Math.floor(b.z / 38));
  for (let i = 1; i <= rows; i++) {
    const z = (i / (rows + 1)) * b.z;
    const l = P(b.x, b.y + b.h, z),
      r = P(b.x + b.w, b.y + b.h, z);
    ctx.strokeStyle = "#52615c55";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
    const l2 = P(b.x + b.w, b.y, z),
      r2 = P(b.x + b.w, b.y + b.h, z);
    ctx.beginPath();
    ctx.moveTo(l2.x, l2.y);
    ctx.lineTo(r2.x, r2.y);
    ctx.stroke();
  }
  for (let i = 1; i < 4; i++) {
    const f = i / 4,
      l = P(b.x + b.w * f, b.y + b.h, b.z),
      r = P(b.x + b.w * f, b.y + b.h, 0);
    ctx.strokeStyle = "#101a1c88";
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
  }
  if (b.label) {
    const p = P(b.x + b.w / 2, b.y + b.h / 2, b.z + 20);
    ctx.fillStyle = "#a4bbb6";
    ctx.font = '600 11px "Microsoft YaHei"';
    ctx.textAlign = "center";
    ctx.fillText(b.label, p.x, p.y);
    ctx.strokeStyle = "#ff6b35";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 5);
    ctx.lineTo(p.x, p.y + 22);
    ctx.stroke();
  }
  if (b.z > 300) {
    const p = P(b.x + b.w / 2, b.y + b.h / 2, b.z),
      q = P(b.x + b.w / 2, b.y + b.h / 2, b.z + 100);
    ctx.strokeStyle = "#8ea39e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.fillStyle = "#ff6b35";
    ctx.beginPath();
    ctx.arc(q.x, q.y, 3, 0, TAU);
    ctx.fill();
  }
  drawBuildingDetails(b);
  ctx.restore();
  if ((b.fade !== undefined ? b.fade : 1) < 0.65) {
    const t0 = P(b.x, b.y, b.z),
      t1 = P(b.x + b.w, b.y, b.z),
      t2 = P(b.x + b.w, b.y + b.h, b.z),
      t3 = P(b.x, b.y + b.h, b.z);
    poly([t0, t1, t2, t3], null, "#7dd8cbaa", 1.5);
  }
}

function facilityText(text, x, y, size = 10) {
  ctx.font = `800 ${size}px "Microsoft YaHei"`;
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffffffdd";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = "#65416f";
  ctx.fillText(text, x, y);
}

function drawCandyFacility(d) {
  const p = P(d.x, d.y);
  ctx.save();
  ctx.fillStyle = "#73506e28";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 3, 30, 11, 0, 0, TAU);
  ctx.fill();
  if (d.type === "donutSign") {
    ctx.strokeStyle = "#b37b88";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - 68);
    ctx.stroke();
    const g = ctx.createRadialGradient(p.x - 9, p.y - 88, 3, p.x, p.y - 80, 34);
    g.addColorStop(0, "#fff2b5");
    g.addColorStop(0.6, "#ffbd71");
    g.addColorStop(1, "#d98262");
    ctx.strokeStyle = g;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 82, 22, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#ff8eb7";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 84, 23, 0.15, Math.PI * 1.45);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      ctx.strokeStyle = i % 2 ? "#6bd8c1" : "#fff4df";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * 21 - 2, p.y - 82 + Math.sin(a) * 21);
      ctx.lineTo(p.x + Math.cos(a) * 21 + 3, p.y - 82 + Math.sin(a) * 21 + 2);
      ctx.stroke();
    }
    facilityText("甜甜圈救援站", p.x, p.y - 117);
  } else if (d.type === "milkTea") {
    ctx.fillStyle = "#f7a8c5";
    ctx.beginPath();
    ctx.moveTo(p.x - 24, p.y - 64);
    ctx.lineTo(p.x + 24, p.y - 64);
    ctx.lineTo(p.x + 18, p.y - 4);
    ctx.lineTo(p.x - 18, p.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffe5a9";
    ctx.fillRect(p.x - 21, p.y - 45, 42, 34);
    ctx.fillStyle = "#fff8";
    ctx.fillRect(p.x - 16, p.y - 59, 6, 43);
    ctx.strokeStyle = "#9d6b91";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p.x + 7, p.y - 61);
    ctx.lineTo(p.x + 18, p.y - 100);
    ctx.stroke();
    ctx.fillStyle = "#fff0f6";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 64, 26, 8, 0, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "#77516c";
      ctx.beginPath();
      ctx.arc(p.x - 12 + i * 6, p.y - 17 - (i % 2) * 5, 3.5, 0, TAU);
      ctx.fill();
    }
    facilityText("猫猫奶茶补给", p.x, p.y - 113);
  } else if (d.type === "busStop") {
    ctx.strokeStyle = "#8c6b9e";
    ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * 31, p.y);
      ctx.lineTo(p.x + side * 31, p.y - 58);
      ctx.stroke();
    }
    ctx.fillStyle = "#8fe2da";
    ctx.beginPath();
    ctx.roundRect(p.x - 43, p.y - 72, 86, 18, 9);
    ctx.fill();
    ctx.fillStyle = "#ffffff88";
    ctx.beginPath();
    ctx.roundRect(p.x - 35, p.y - 69, 48, 5, 3);
    ctx.fill();
    ctx.fillStyle = "#ffb0c9";
    ctx.fillRect(p.x - 27, p.y - 23, 54, 8);
    ctx.fillStyle = "#916183";
    ctx.fillRect(p.x - 23, p.y - 15, 4, 15);
    ctx.fillRect(p.x + 19, p.y - 15, 4, 15);
    facilityText("果冻公交 · 02", p.x, p.y - 82);
  } else if (d.type === "catSignal") {
    ctx.strokeStyle = "#8f6b96";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - 72);
    ctx.stroke();
    ctx.fillStyle = "#fff3c9";
    ctx.beginPath();
    ctx.roundRect(p.x - 23, p.y - 105, 46, 43, 14);
    ctx.fill();
    ctx.fillStyle = "#ff83ac";
    ctx.beginPath();
    ctx.arc(p.x, p.y - 78, 8, 0, TAU);
    ctx.fill();
    for (const a of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.arc(p.x + a * 9, p.y - 92 - Math.abs(a) * 2, 4, 0, TAU);
      ctx.fill();
    }
    facilityText("猫咪先行", p.x, p.y - 116);
  } else {
    ctx.fillStyle = "#7dd8d0";
    ctx.beginPath();
    ctx.roundRect(p.x - 28, p.y - 55, 56, 53, 12);
    ctx.fill();
    ctx.fillStyle = "#fff8";
    ctx.fillRect(p.x - 17, p.y - 44, 34, 20);
    gummySphere(p.x, p.y - 60, 24, "#ff9dbc", 0.48);
    facilityText("渡轮售票 · 02", p.x, p.y - 86);
  }
  ctx.restore();
}

function drawCandyDecor(d) {
  if (d.type === "pearlLandmark") {
    drawPearlLandmark(d);
    return;
  }
  if (d.solid) {
    drawCandyFacility(d);
    return;
  }
  const p = P(d.x, d.y);
  if (d.type === "candyTree") {
    const bob = reduced ? 0 : Math.sin(time * 1.8 + d.v * 8) * 1.5;
    ctx.fillStyle = "#79587925";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, 18, 7, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#c48aa7";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - 28 + bob);
    ctx.stroke();
    gummySphere(
      p.x - 8,
      p.y - 34 + bob,
      13,
      d.v > 0.5 ? "#79dfc3" : "#ff9fc2",
      0.9,
    );
    gummySphere(
      p.x + 8,
      p.y - 36 + bob,
      12,
      d.v > 0.5 ? "#ffd56e" : "#92dbf1",
      0.92,
    );
    gummySphere(p.x, p.y - 47 + bob, 11, "#c6a8ee", 0.94);
  } else {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(d.v * TAU);
    ctx.fillStyle = d.v > 0.66 ? "#ff83aa" : d.v > 0.33 ? "#65cdbb" : "#f2b93f";
    ctx.fillRect(-4, -2, 8, 4);
    ctx.fillStyle = "#ffffff77";
    ctx.fillRect(-3, -2, 4, 1);
    ctx.restore();
  }
}

function drawDecor(d) {
  if (selectedMap === "sh") {
    drawCandyDecor(d);
    return;
  }
  if (["pingAn", "springBamboo", "bayBridge"].includes(d.type)) {
    drawShenzhenLandmark(d);
    return;
  }
  const p = P(d.x, d.y);
  if (d.type === "palm") {
    ctx.strokeStyle = "#514b39";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 3, p.y - 32);
    ctx.stroke();
    ctx.strokeStyle = "#3e6651";
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.beginPath();
      ctx.moveTo(p.x + 3, p.y - 32);
      ctx.lineTo(p.x + 3 + Math.cos(a) * 15, p.y - 32 + Math.sin(a) * 7);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = d.v > 0.5 ? "#46514d" : "#333e3c";
    ctx.fillRect(p.x - 4, p.y - 3, 8, 4);
  }
}

function drawCrate(c) {
  const tier = c.tier || 0,
    col = c.open
      ? "#6b7b7d"
      : tier === 2
        ? "#ff5d6c"
        : tier === 1
          ? "#ffb35c"
          : "#ffd36e",
    b = {
      x: c.x - 18,
      y: c.y - 18,
      w: 36,
      h: 36,
      z: c.open ? 9 : 28,
      color: col,
      pulse: selectedMap === "sh" && tier > 0 && !c.open ? 1 : 0,
    };
  drawPrism(b);
  if (!c.open) {
    const p = P(c.x, c.y, 42),
      pulse = tier === 2 ? 0.5 + 0.5 * Math.sin(time * 4) : 0;
    groundRing(
      c.x,
      c.y,
      tier === 2 ? 40 : tier === 1 ? 32 : 26,
      tier === 2 ? "#ff5d6c88" : tier === 1 ? "#ffb35c66" : "#ffca6733",
      tier === 2 ? 2.4 : tier === 1 ? 1.8 : 1,
    );
    if (tier === 2) {
      ctx.globalAlpha = 0.1 + pulse * 0.14;
      groundRing(c.x, c.y, 52, "#ff5d6c", 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = col;
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    lineWorld(
      { x: c.x - 18, y: c.y },
      { x: c.x + 18, y: c.y },
      "#b59a5c",
      2,
      29,
    );
    lineWorld(
      { x: c.x, y: c.y - 18 },
      { x: c.x, y: c.y + 18 },
      "#b59a5c",
      2,
      29,
    );
    if (tier > 0) {
      ctx.font = "700 9px Bahnschrift";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = selectedMap === "sh" ? "#ffffff" : "#142022";
      const lbl = tier === 2 ? "TOP SECRET" : "HIGH VALUE";
      ctx.strokeText(lbl, p.x, p.y - 12);
      ctx.fillStyle = col;
      ctx.fillText(lbl, p.x, p.y - 12);
    }
  }
}

function drawRelay(r) {
  const b = {
    x: r.x - 18,
    y: r.y - 18,
    w: 36,
    h: 36,
    z: 52,
    color: r.active ? "#68dfc4" : "#ff9dbc",
    pulse: selectedMap === "sh" ? 1 : 0,
  };
  drawPrism(b);
  const p = P(r.x, r.y, 70);
  ctx.fillStyle = r.active ? "#83ffeb" : "#ffc66a";
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5 + Math.sin(time * 5) * 2, 0, TAU);
  ctx.fill();
  ctx.font = '11px "Microsoft YaHei"';
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = selectedMap === "sh" ? "#ffffff" : "#142022";
  const relayLabel = r.active
    ? selectedMap === "sh"
      ? "云能在线"
      : "电网在线"
    : activeMap().relay;
  ctx.strokeText(relayLabel, p.x, p.y - 16);
  ctx.fillStyle = selectedMap === "sh" ? "#593e69" : "#dce8e2";
  ctx.fillText(relayLabel, p.x, p.y - 16);
}

function drawExtraction() {
  if (relayCount < 2) return;
  const p = P(extraction.x, extraction.y, 3);
  ctx.strokeStyle = "#81f5e4";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x - 35, p.y);
  ctx.lineTo(p.x - 35, p.y - 62);
  ctx.lineTo(p.x + 35, p.y - 62);
  ctx.lineTo(p.x + 35, p.y);
  ctx.stroke();
  ctx.fillStyle = "#132b2b";
  ctx.fillRect(p.x - 31, p.y - 58, 62, 52);
  ctx.fillStyle = "#8dfff0";
  ctx.font = '700 11px "Microsoft YaHei"';
  ctx.textAlign = "center";
  ctx.fillText(activeMap().exit, p.x, p.y - 74);
  ctx.globalAlpha = 0.1 + 0.05 * Math.sin(time * 4);
  ctx.fillStyle = "#6de2d2";
  ctx.beginPath();
  ctx.moveTo(p.x - 30, p.y - 58);
  ctx.lineTo(p.x - 78, p.y - 250);
  ctx.lineTo(p.x + 78, p.y - 250);
  ctx.lineTo(p.x + 30, p.y - 58);
  ctx.fill();
  ctx.globalAlpha = 0.5 + 0.25 * Math.sin(time * 3);
  ctx.strokeStyle = "#b6fff2";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 60);
  ctx.lineTo(p.x, p.y - 245);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const yy = p.y - 70 - i * 46,
      ox = Math.sin(time * 2 + i) * 10;
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 3 + i);
    ctx.fillStyle = "#8dfff0";
    ctx.beginPath();
    ctx.arc(p.x + ox, yy, 3 - i * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawProp(p) {
  if (p.dead) return;
  const q = P(p.x, p.y);
  if (p.type === "barrel") {
    ctx.fillStyle = "#070c0d88";
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, 15, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.fuse ? "#fff2b0" : "#a53d2e";
    ctx.fillRect(q.x - 8, q.y - 25, 16, 24);
    ctx.fillStyle = "#d46842";
    ctx.fillRect(q.x - 8, q.y - 18, 16, 4);
    ctx.fillStyle = "#40221e";
    ctx.fillRect(q.x - 8, q.y - 6, 16, 3);
    ctx.fillStyle = "#40221e";
    ctx.beginPath();
    ctx.ellipse(q.x, q.y - 25, 8, 4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#d78b6266";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(q.x - 5, q.y - 23);
    ctx.lineTo(q.x - 5, q.y - 4);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#060b0c99";
    ctx.beginPath();
    ctx.ellipse(q.x, q.y + 3, 38, 15, 0, 0, TAU);
    ctx.fill();
    drawPrism({
      x: p.x - 35,
      y: p.y - 20,
      w: 70,
      h: 40,
      z: 23,
      color: p.fuse ? "#d49355" : "#49585a",
    });
    drawPrism({
      x: p.x - 20,
      y: p.y - 13,
      w: 40,
      h: 26,
      z: 43,
      color: p.fuse ? "#c18b55" : "#34494e",
    });
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const w = P(p.x + sx * 27, p.y + sy * 18, 6);
        ctx.fillStyle = "#0b1113";
        ctx.beginPath();
        ctx.ellipse(w.x, w.y, 6, 3, 0, 0, TAU);
        ctx.fill();
      }
    const glass = P(p.x, p.y - 13, 44);
    ctx.fillStyle = "#8eb0b055";
    ctx.beginPath();
    ctx.ellipse(glass.x, glass.y, 15, 5, 0, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1]) {
      const h = P(p.x + side * 24, p.y - 20, 14);
      ctx.fillStyle = "#e8d69a";
      ctx.fillRect(h.x - 2, h.y - 2, 4, 3);
    }
  }
}

function drawDrop(d) {
  const p = P(d.x, d.y, 16 + Math.sin(d.bob) * 5),
    colors = {
      ammo: "#f2c46d",
      armor: "#6de2d2",
      med: "#ecf0df",
      scrap: "#ff8a50",
      shield: "#72e4ee",
      grenade: "#e0a36a",
    };
  ctx.globalAlpha = clamp(d.life, 0, 1);
  ctx.fillStyle = colors[d.type];
  ctx.save();
  ctx.translate(p.x, p.y);
  if (d.type === "shield" || d.type === "med") {
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#0a1113";
    ctx.font = '700 9px "Microsoft YaHei"';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(d.type === "shield" ? "盾" : "医", 0, 0.5);
  } else {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-6, -6, 12, 12);
  }
  ctx.restore();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = colors[d.type];
  ctx.beginPath();
  ctx.arc(p.x, p.y, 20, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawCatWeapon(o, isPlayer, p, dx, dy, bob, scale, recoil) {
  const type = isPlayer
      ? selectedWeapon
      : o.weapon || CAT_WEAPONS[o.cat] || "rifle",
    back = recoil * (type === "shotgun" ? 7 : type === "smg" ? 3.5 : 5),
    ang = Math.atan2(dy, dx),
    accent = isPlayer
      ? "#ffb35c"
      : o.cat === "silver"
        ? "#72e4ee"
        : o.cat === "maine"
          ? "#ff9f70"
          : o.cat === "black"
            ? "#c6a2ff"
            : "#a8e37e";
  ctx.save();
  ctx.translate(p.x - dx * back, p.y - 27 * scale + bob - dy * back);
  ctx.rotate(ang);
  if (dx < 0) ctx.scale(1, -1);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const rect = (x, y, w, h, c, r = 1) => {
      ctx.fillStyle = c;
      ctx.strokeStyle = "#101820";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
      ctx.stroke();
    },
    shape = (pts, c) => {
      ctx.fillStyle = c;
      ctx.strokeStyle = "#101820";
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach((v, i) =>
        i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1]),
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    },
    line = (x0, y0, x1, y1, c, w = 1.4) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
  let muzzle = 47;

  if (type === "rifle") {
    shape(
      [
        [-14, -4],
        [-5, -6],
        [2, -2],
        [2, 4],
        [-7, 6],
        [-13, 3],
      ],
      "#40515d",
    );
    rect(-3, -6, 27, 12, "#647985", 2);
    rect(1, -9, 23, 3, "#273943");
    rect(23, -3, 19, 4, "#80949a");
    rect(39, -5, 8, 8, "#354650");
    shape(
      [
        [6, 5],
        [15, 5],
        [14, 17],
        [8, 15],
      ],
      "#344751",
    );
    rect(19, 4, 5, 9, "#3b515c");
    rect(6, -16, 13, 6, "#2b3d48", 2);
    rect(15, -15, 5, 4, accent, 1);
    line(0, -3, 20, -3, "#c4d2d3", 1.2);
    for (let i = 0; i < 4; i++)
      line(25 + i * 3, -2, 25 + i * 3, 0, "#2c3d43", 1);
    line(-10, 0, -4, 1, accent, 2);
    muzzle = 48;
  } else if (type === "shotgun") {
    shape(
      [
        [-15, -5],
        [-5, -6],
        [3, -2],
        [2, 6],
        [-8, 7],
        [-14, 3],
      ],
      "#714b43",
    );
    rect(-3, -7, 27, 14, "#6a5d5c", 2);
    rect(22, -4, 23, 5, "#849198");
    rect(22, 2, 20, 4, "#3f4d52");
    rect(21, 4, 12, 7, "#8c5c4b", 2);
    for (let i = 0; i < 4; i++)
      line(23 + i * 3, 5, 23 + i * 3, 10, "#c18a6e", 1);
    rect(42, -5, 6, 8, "#2f3c42");
    shape(
      [
        [5, 6],
        [13, 6],
        [12, 13],
        [7, 13],
      ],
      "#493d3c",
    );
    line(3, -3, 19, -3, "#d7c5b9", 1.3);
    line(1, -9, 7, -9, accent, 2);
    ctx.fillStyle = "#ffe0a0";
    ctx.beginPath();
    ctx.arc(43, -6, 1.8, 0, TAU);
    ctx.fill();
    muzzle = 49;
  } else {
    shape(
      [
        [-10, -4],
        [-2, -4],
        [3, 0],
        [1, 5],
        [-8, 4],
      ],
      "#344552",
    );
    rect(-2, -6, 23, 12, "#4f6672", 2);
    rect(20, -3, 10, 4, "#8aa2a8");
    rect(28, -5, 13, 8, "#293b45", 2);
    shape(
      [
        [5, 5],
        [13, 5],
        [15, 16],
        [8, 17],
      ],
      "#2e414d",
    );
    rect(17, 4, 5, 11, "#39515d");
    rect(5, -13, 11, 5, "#253b47", 2);
    rect(12, -12, 5, 3, accent, 1);
    line(1, -3, 17, -3, "#b8d3d5", 1.1);
    for (let i = 0; i < 3; i++)
      line(5 + i * 4, 0, 7 + i * 4, 2, "#1c3039", 1.2);
    line(-6, 0, -1, 1, accent, 2);
    muzzle = 43;
  }

  if (recoil > 0.42) {
    const size = (type === "shotgun" ? 13 : type === "smg" ? 7 : 10) * 1.15;
    ctx.fillStyle = type === "shotgun" ? "#ffd077" : "#ffe6a1";
    ctx.beginPath();
    ctx.moveTo(muzzle - 1, 0);
    ctx.lineTo(muzzle + size, -size * 0.45);
    ctx.lineTo(muzzle + size * 0.65, 0);
    ctx.lineTo(muzzle + size, size * 0.55);
    ctx.lineTo(muzzle + 2, size * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fffbd8";
    ctx.beginPath();
    ctx.arc(muzzle + 2, 0, type === "shotgun" ? 4 : 2.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

const catRenderCache = {};

function getCatSprite(id) {
  const source = catSprites[id];
  if (!source || !source.complete || !source.naturalWidth) return source;
  return source;
}

function drawCatActor(o, isPlayer = false, xray = false) {
  const p = P(o.x, o.y),
    img = getCatSprite(o.cat),
    angle = o.angle || 0,
    moving = !!o.moving && !o.downed,
    phase = o.walkPhase || 0,
    recoil = o.recoil || 0,
    size = isPlayer ? 92 : 78,
    scale = isPlayer ? 1.08 : 1;

  const sx = (Math.cos(angle) - Math.sin(angle)) * IX,
    sy = (Math.cos(angle) + Math.sin(angle)) * IY,
    l = Math.hypot(sx, sy) || 1,
    dx = sx / l,
    dy = sy / l;

  const mvx =
      o.moveX !== undefined && o.moveX !== null ? o.moveX : Math.cos(angle),
    mvy = o.moveY !== undefined && o.moveY !== null ? o.moveY : Math.sin(angle);
  let msx = (mvx - mvy) * IX,
    msy = (mvx + mvy) * IY;
  const ml = Math.hypot(msx, msy) || 1;
  msx /= ml;
  msy /= ml;
  const px = -msy,
    py = msx;

  const bob =
      o.downed || reduced ? 0 : moving ? -Math.abs(Math.sin(phase)) * 2.3 : 0,
    squash =
      o.downed || reduced
        ? 1
        : moving
          ? 1 + Math.cos(phase * 2) * 0.022
          : 1 + Math.sin(time * 2 + (o.slot || 0)) * 0.007,
    dodge = isPlayer && player.dodgeTime > 0 ? 1 - player.dodgeTime / 0.2 : 0;

  ctx.save();
  if (xray) {
    ctx.globalAlpha = 0.86;
    ctx.shadowColor = "#79ffe7";
    ctx.shadowBlur = 12;
  }

  ctx.fillStyle = xray ? "#6de2d233" : "#05090aa0";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, isPlayer ? 22 : 19, isPlayer ? 9 : 8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = xray
    ? "#baffea"
    : isPlayer
      ? player.overdrive > 0
        ? "#ff8a48"
        : "#6de2d2"
      : "#9bb5a988";
  ctx.lineWidth = isPlayer ? 1.8 : 1.2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, isPlayer ? 24 : 20, isPlayer ? 10 : 8, 0, 0, TAU);
  ctx.stroke();

  if (!o.downed) {
    for (const side of [-1, 1]) {
      const step = moving && !reduced ? Math.sin(phase) * 6 * side : 0,
        fx = p.x + px * side * 6 + msx * step,
        fy = p.y + py * side * 3 + msy * step;
      ctx.strokeStyle = xray ? "#82e8d5" : "#202b29";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x + px * side * 5, p.y - 10 + bob + py * side * 2);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.fillStyle = xray ? "#a9f8e7" : "#34413c";
      ctx.beginPath();
      ctx.ellipse(fx, fy, 5, 2.5, 0, 0, TAU);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (o.downed) {
    ctx.translate(0, -9);
    ctx.rotate(-Math.PI / 2);
    ctx.globalAlpha *= 0.55;
  } else {
    if (dodge) ctx.rotate(Math.sin(dodge * Math.PI) * 0.62 * (dx < 0 ? -1 : 1));
    else if (moving && !reduced) ctx.rotate(Math.sin(phase) * 0.028);
    ctx.scale((dx < 0 ? -1 : 1) * (2 - squash), squash);
  }
  if (o.invuln > 0 && Math.floor(time * 18) % 2) ctx.globalAlpha *= 0.45;

  if (img && (img.naturalWidth > 0 || img.width > 0))
    ctx.drawImage(img, -size / 2, -size + 5, size, size);
  else {
    ctx.fillStyle = "#b98955";
    ctx.beginPath();
    ctx.arc(0, -42, 18, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, -54);
    ctx.lineTo(-12, -70);
    ctx.lineTo(-3, -56);
    ctx.moveTo(16, -54);
    ctx.lineTo(12, -70);
    ctx.lineTo(3, -56);
    ctx.fill();
    ctx.fillStyle = "#263b38";
    ctx.fillRect(-14, -30, 28, 24);
  }
  ctx.restore();

  if (!o.downed) drawCatWeapon(o, isPlayer, p, dx, dy, bob, scale, recoil);

  ctx.shadowBlur = 0;
  ctx.textAlign = "center";
  ctx.font = `700 ${isPlayer ? 11 : 10}px "Microsoft YaHei"`;
  const catName = CATS[o.cat].name,
    label = o.downed ? `${catName} · ${Math.ceil(o.downTimer)}s` : catName;
  ctx.strokeStyle = "#071012";
  ctx.lineWidth = 3;
  ctx.strokeText(label, p.x, p.y - size + 2);
  ctx.fillStyle = xray ? "#baffea" : isPlayer ? "#8ffff0" : "#e4eee7";
  ctx.fillText(label, p.x, p.y - size + 2);
  if (!isPlayer && !o.downed && o.hp < o.maxHp) {
    ctx.fillStyle = "#101718";
    ctx.fillRect(p.x - 18, p.y - size + 7, 36, 3);
    ctx.fillStyle = o.hp < 30 ? "#ff6b35" : "#6de2d2";
    ctx.fillRect(p.x - 18, p.y - size + 7, 36 * clamp(o.hp / o.maxHp, 0, 1), 3);
  }
  ctx.restore();
}

function drawActor(o, isPlayer = false, xray = false) {
  if (o.cat) {
    drawCatActor(o, isPlayer, xray);
    return;
  }
  const p = P(o.x, o.y),
    r = isPlayer ? 17 : o.r,
    scale = isPlayer ? 1.18 : o.type === "brute" ? 1.5 : 1.06,
    ang = isPlayer ? player.angle : Math.atan2(player.y - o.y, player.x - o.x),
    sx = (Math.cos(ang) - Math.sin(ang)) * IX,
    sy = (Math.cos(ang) + Math.sin(ang)) * IY,
    l = Math.hypot(sx, sy) || 1,
    dx = sx / l,
    dy = sy / l,
    px = -dy,
    py = dx,
    walking = !!o.moving,
    phase = isPlayer ? time * 12 : (o.phase || 0) * 7,
    stride = walking ? Math.sin(phase) * 3.2 : 0;
  if (xray) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.shadowColor = "#6de2d2";
    ctx.shadowBlur = 10;
  }
  const line = (a, b, color, width) => {
      ctx.strokeStyle = "#0b1214";
      ctx.lineWidth = width + 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    },
    dot = (x, y, rad, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
    };
  ctx.fillStyle = xray ? "#6de2d233" : "#05090a99";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, r * 1.25, r * 0.5, 0, 0, TAU);
  ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = xray
      ? "#b6fff3"
      : player.overdrive > 0
        ? "#ff8a48"
        : "#6de2d288";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, 23, 10, 0, 0, TAU);
    ctx.stroke();
  }
  const hipY = p.y - 18 * scale,
    shoulderY = p.y - 39 * scale,
    skin = isPlayer ? "#dca27e" : o.type === "brute" ? "#987765" : "#91a77e",
    cloth = isPlayer ? "#bac9c2" : o.color,
    pants = isPlayer ? "#2a3c40" : "#34443e",
    lean = isPlayer ? 0 : 3 * scale,
    shoulder = { x: p.x + dx * lean, y: shoulderY + dy * lean };
  for (const side of [-1, 1]) {
    const hip = {
        x: p.x + px * side * 4 * scale,
        y: hipY + py * side * 4 * scale,
      },
      knee = {
        x: p.x + px * side * 5 * scale + dx * stride * side,
        y: p.y - 9 * scale + py * side * 5 * scale + dy * stride * side,
      },
      foot = {
        x: p.x + px * side * 5 * scale - dx * stride * side,
        y: p.y + py * side * 5 * scale - dy * stride * side,
      };
    line(hip, knee, pants, 5 * scale);
    line(knee, foot, pants, 4.5 * scale);
    line(
      foot,
      { x: foot.x + dx * 5 * scale, y: foot.y + dy * 5 * scale },
      "#172326",
      5 * scale,
    );
    if (isPlayer) dot(knee.x, knee.y, 2.2, "#52666a");
  }
  if (isPlayer) {
    const bx = p.x - dx * 7,
      by = shoulderY + 7 - dy * 4;
    ctx.fillStyle = "#1d3032";
    ctx.fillRect(bx - 8, by - 3, 16, 22);
    ctx.fillStyle = "#49605d";
    ctx.fillRect(bx - 6, by, 12, 3);
    ctx.fillStyle = "#d66a38";
    ctx.fillRect(bx - 7, by + 15, 14, 3);
  }
  poly(
    [
      { x: shoulder.x + px * 11 * scale, y: shoulder.y + py * 11 * scale },
      { x: shoulder.x - px * 11 * scale, y: shoulder.y - py * 11 * scale },
      { x: p.x - px * 7 * scale, y: hipY - py * 7 * scale },
      { x: p.x + px * 7 * scale, y: hipY + py * 7 * scale },
    ],
    "#10191b",
  );
  poly(
    [
      { x: shoulder.x + px * 9 * scale, y: shoulder.y + py * 9 * scale },
      { x: shoulder.x - px * 9 * scale, y: shoulder.y - py * 9 * scale },
      { x: p.x - px * 6 * scale, y: hipY - py * 6 * scale },
      { x: p.x + px * 6 * scale, y: hipY + py * 6 * scale },
    ],
    cloth,
  );
  if (isPlayer) {
    poly(
      [
        {
          x: shoulder.x + px * 6 * scale + dx * 2,
          y: shoulder.y + py * 6 * scale + dy * 2 + 3,
        },
        {
          x: shoulder.x - px * 6 * scale + dx * 2,
          y: shoulder.y - py * 6 * scale + dy * 2 + 3,
        },
        { x: p.x - px * 5 * scale + dx * 2, y: hipY - 2 - py * 5 * scale },
        { x: p.x + px * 5 * scale + dx * 2, y: hipY - 2 + py * 5 * scale },
      ],
      "#24373a",
    );
    line(
      { x: p.x + px * 7, y: hipY + py * 7 },
      { x: p.x - px * 7, y: hipY - py * 7 },
      "#172629",
      3,
    );
    line(
      { x: shoulder.x + px * 6, y: shoulder.y + py * 6 },
      { x: p.x + px * 4, y: hipY + py * 4 },
      "#ff7440",
      2.2,
    );
    dot(p.x - dx * 2, hipY - 8, 2, "#8da39d");
  } else {
    line(
      { x: p.x + px * 5, y: hipY - 4 + py * 5 },
      { x: p.x - px * 3, y: hipY + 2 - py * 3 },
      "#25332f",
      2,
    );
    if (o.type === "brute") {
      dot(shoulder.x + px * 10, shoulder.y + py * 10, 5, "#563b36");
      dot(shoulder.x - px * 10, shoulder.y - py * 10, 5, "#563b36");
    }
  }
  for (const side of [-1, 1]) {
    const sp = {
        x: shoulder.x + px * side * 10 * scale,
        y: shoulder.y + py * side * 10 * scale,
      },
      elbow = {
        x:
          shoulder.x +
          px * side * 10 * scale +
          dx * (isPlayer ? 8 : 11) * scale,
        y:
          shoulderY +
          9 * scale +
          py * side * 10 * scale +
          dy * (isPlayer ? 8 : 11) * scale,
      },
      hand = {
        x:
          p.x +
          px * side * (isPlayer ? 3 : 7) * scale +
          dx * (isPlayer ? 20 : 24) * scale,
        y:
          shoulderY +
          10 * scale +
          py * side * (isPlayer ? 3 : 7) * scale +
          dy * (isPlayer ? 20 : 24) * scale,
      };
    line(sp, elbow, cloth, 4.5 * scale);
    line(elbow, hand, isPlayer ? "#a7b8b0" : skin, 3.5 * scale);
    dot(hand.x, hand.y, 2.5 * scale, isPlayer ? "#243337" : skin);
    if (isPlayer) dot(sp.x, sp.y, 3.2, "#53696a");
  }
  if (isPlayer) {
    const gy = shoulderY + 10 * scale,
      g0 = { x: p.x + dx * 7, y: gy + dy * 7 },
      g1 = { x: p.x + dx * 40, y: gy + dy * 40 };
    line(g0, g1, "#607175", 4);
    line(
      { x: p.x + dx * 25, y: gy + dy * 25 },
      { x: p.x + dx * 25 - px * 5, y: gy + dy * 25 - py * 5 + 7 },
      "#253235",
      3,
    );
    line(
      { x: p.x - dx * 2, y: gy - dy * 2 },
      { x: p.x + dx * 13, y: gy + dy * 13 },
      "#303f41",
      6,
    );
    if (player.fireCd > WEAPONS[selectedWeapon].rate * 0.65) {
      dot(g1.x, g1.y, 5, "#ffd083");
      dot(g1.x, g1.y, 2.5, "#fff3c4");
    }
  }
  const hx = shoulder.x + dx * 1.5,
    hy = shoulderY - 13 * scale + dy * 1.5;
  line(
    { x: shoulder.x, y: shoulderY - 2 },
    { x: hx, y: hy + 5 * scale },
    skin,
    5 * scale,
  );
  dot(hx, hy, 9 * scale, "#0c1416");
  dot(hx, hy, 7 * scale, skin);
  ctx.fillStyle = isPlayer ? "#253639" : "#354137";
  ctx.beginPath();
  ctx.arc(hx, hy - 1, 7.2 * scale, Math.PI, TAU);
  ctx.fill();
  poly(
    [
      {
        x: hx + dx * 9 * scale + px * 2 * scale,
        y: hy + dy * 9 * scale + py * 2 * scale,
      },
      {
        x: hx + dx * 5 * scale - px * 2 * scale,
        y: hy + dy * 5 * scale - py * 2 * scale,
      },
      {
        x: hx + dx * 5 * scale + px * 3 * scale,
        y: hy + dy * 5 * scale + py * 3 * scale,
      },
    ],
    skin,
  );
  if (isPlayer) {
    dot(hx + dx * 4 + px * 2.3, hy + dy * 4 + py * 2.3, 1.1, "#172123");
    line(
      { x: hx - px * 7, y: hy - 1 - py * 7 },
      { x: hx + px * 7, y: hy - 1 + py * 7 },
      "#53676a",
      1.4,
    );
    dot(hx - px * 7, hy - 1 - py * 7, 2, "#ff7541");
  } else {
    dot(hx + dx * 4 + px * 2.5, hy + dy * 4 + py * 2.5, 1.3, "#ff5d45");
    dot(hx + dx * 4 - px * 2.5, hy + dy * 4 - py * 2.5, 1.3, "#ff5d45");
    if (o.hp < o.maxHp) {
      ctx.fillStyle = "#11191a";
      ctx.fillRect(p.x - 20, hy - 17, 40, 4);
      ctx.fillStyle = o.type === "brute" ? "#ff6b35" : "#b8d87c";
      ctx.fillRect(p.x - 20, hy - 17, 40 * clamp(o.hp / o.maxHp, 0, 1), 4);
    }
  }
  if (xray) ctx.restore();
}

function render() {
  updateOcclusion();
  ctx.save();
  if (shake && !reduced) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
  drawGround();
  decor
    .filter((d) => !d.solid)
    .forEach((d) => {
      if (d.type === "bayBridge") drawShenzhenLandmark(d);
      else drawDecor(d);
    });
  const list = [];
  decor
    .filter((d) => d.solid)
    .forEach((d) =>
      list.push({
        d: d.x + d.y + 20,
        fn: () =>
          selectedMap === "sh" ? drawCandyDecor(d) : drawShenzhenLandmark(d),
      }),
    );
  buildings.forEach((b) =>
    list.push({ d: b.x + b.y + b.w + b.h, fn: () => drawPrism(b) }),
  );
  crates.forEach((c) =>
    list.push({ d: c.x + c.y + 20, fn: () => drawCrate(c) }),
  );
  relays.forEach((r) =>
    list.push({ d: r.x + r.y + 20, fn: () => drawRelay(r) }),
  );
  props.forEach((p) => list.push({ d: p.x + p.y + 20, fn: () => drawProp(p) }));
  drops.forEach((d) => list.push({ d: d.x + d.y, fn: () => drawDrop(d) }));
  enemies.forEach((e) =>
    list.push({
      d: e.x + e.y + 20,
      fn: () => {
        if (e.dead) {
          const al = clamp((e.dyingT || 0) / 0.5, 0, 1),
            dp = P(e.x, e.y, 4);
          ctx.globalAlpha = al;
          ctx.fillStyle = "#3a1512aa";
          ctx.beginPath();
          ctx.ellipse(dp.x, dp.y, e.r * 1.7, e.r * 0.8, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = e.color;
          ctx.beginPath();
          ctx.ellipse(dp.x, dp.y, e.r * 1.25, e.r * 0.5, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
          return;
        }
        if (e.windup > 0) {
          const wp = P(e.x, e.y, 4);
          ctx.fillStyle =
            "rgba(255,90,60," +
            (0.28 + 0.18 * Math.sin(e.phase * 40)).toFixed(2) +
            ")";
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, e.r + 9, 0, TAU);
          ctx.fill();
        }
        drawActor(e);
      },
    }),
  );
  companions.forEach((c) =>
    list.push({ d: c.x + c.y + 18, fn: () => drawActor(c) }),
  );
  if (player)
    list.push({
      d: player.x + player.y + 20,
      fn: () => drawActor(player, true),
    });
  if (save.runKind !== "endure")
    list.push({ d: extraction.x + extraction.y + 10, fn: drawExtraction });
  list.sort((a, b) => a.d - b.d).forEach((o) => o.fn());
  if (playerOccluded && player) drawActor(player, true, true);
  companions.forEach((c) => {
    if (occludedCompanions.has(c)) drawCatActor(c, false, true);
  });

  bullets.forEach((b) => {
    const p = P(b.x, b.y, 25),
      q = P(b.px, b.py, 25);
    ctx.strokeStyle =
      b.weapon === "shotgun"
        ? "#ffc27c"
        : b.weapon === "smg"
          ? "#8fe8d7"
          : b.companion
            ? "#cde8ff"
            : player.overdrive > 0
              ? "#ffb266"
              : "#f5deb0";
    ctx.lineWidth = b.weapon === "shotgun" ? 2.6 : b.weapon === "smg" ? 1.7 : 2;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  acid.forEach((a) => {
    const p = P(a.x, a.y, 25);
    ctx.fillStyle = "#8ae39b";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, TAU);
    ctx.fill();
  });
  grenades.forEach((g) => {
    const t = clamp(g.t / g.dur, 0, 1),
      p = P(g.x, g.y, Math.sin(t * Math.PI) * 120 + 8);
    ctx.fillStyle = "#e8d6a3";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, TAU);
    ctx.fill();
  });

  rings.forEach((r) => {
    const t = 1 - r.life / r.max;
    ctx.globalAlpha = clamp(r.life / r.max, 0, 1);
    groundRing(r.x, r.y, r.r * (0.25 + 0.75 * t), r.color, 3 * (1 - t) + 1);
    ctx.globalAlpha = 1;
  });
  particles.forEach((p) => {
    const q = P(p.x, p.y, p.z);
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(q.x - p.size / 2, q.y - p.size / 2, p.size, p.size);
    ctx.globalAlpha = 1;
  });
  texts.forEach((t) => {
    const p = P(t.x, t.y, t.z);
    ctx.globalAlpha = clamp(t.life / t.max, 0, 1);
    ctx.fillStyle = t.color;
    ctx.font = `800 ${t.size}px Bahnschrift,"Microsoft YaHei"`;
    ctx.textAlign = "center";
    ctx.fillText(t.text, p.x, p.y);
    ctx.globalAlpha = 1;
  });
  ctx.restore();

  if (mode === "playing" || mode === "paused") drawObjectiveMarker();
  if (mode === "playing" || mode === "paused" || mode === "result") {
    drawMinimap();
    drawCrosshair();
    if (!reduced && selectedMap === "sz") {
      ctx.strokeStyle = "#94b5ad18";
      ctx.lineWidth = 1;
      for (let i = 0; i < 55; i++) {
        const x = (i * 173 + time * 115) % W,
          y = (i * 97 + time * 420) % H;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 18);
        ctx.stroke();
      }
    }
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,220,175,${flash * 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function currentObjective() {
  if (relayCount === 2) return extraction;
  let best = null,
    bd = Infinity;
  for (const r of relays) {
    if (r.active) continue;
    const d = dist(r, player);
    if (d < bd) {
      bd = d;
      best = r;
    }
  }
  return best;
}

function drawObjectiveMarker() {
  const target = currentObjective();
  if (!target) return;
  const raw = P(target.x, target.y, 88),
    onScreen = raw.x > 85 && raw.x < W - 85 && raw.y > 105 && raw.y < H - 155,
    x = clamp(raw.x, 72, W - 72),
    y = clamp(raw.y, 105, H - 145),
    color = relayCount === 2 ? "#6de2d2" : "#ffc469",
    distance = Math.round(dist(target, player) / 10),
    label = relayCount === 2 ? activeMap().exit : target.name;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  if (!onScreen) {
    const a = Math.atan2(raw.y - H / 2, raw.x - W / 2);
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-a);
    ctx.translate(-x, -y);
  } else {
    ctx.beginPath();
    ctx.moveTo(raw.x, raw.y + 15);
    ctx.lineTo(raw.x, raw.y + 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(raw.x, raw.y - 8);
    ctx.lineTo(raw.x + 8, raw.y);
    ctx.lineTo(raw.x, raw.y + 8);
    ctx.lineTo(raw.x - 8, raw.y);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.font = '600 11px Bahnschrift,"Microsoft YaHei"';
  ctx.textAlign = "center";
  const text = `${label} · ${distance}m`,
    tw = ctx.measureText(text).width;
  ctx.fillStyle = "#071012cc";
  ctx.fillRect(x - tw / 2 - 7, y + 18, tw + 14, 20);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 32);
  ctx.restore();
}

function drawMinimap() {
  if (!player) return;
  const mw = 150,
    mh = 112,
    x = W - 178,
    y = 125,
    s = mw / WORLD.w;
  ctx.fillStyle = "rgba(6,12,14,.8)";
  ctx.fillRect(x, y, mw, mh);
  ctx.strokeStyle = "#40504e";
  ctx.strokeRect(x, y, mw, mh);
  ctx.fillStyle = "#263638";
  buildings.forEach((b) =>
    ctx.fillRect(x + b.x * s, y + b.y * s, b.w * s, b.h * s),
  );
  relays.forEach((r) => {
    ctx.fillStyle = r.active ? "#6de2d2" : "#ffc469";
    ctx.fillRect(x + r.x * s - 2, y + r.y * s - 2, 4, 4);
  });
  if (relayCount === 2) {
    ctx.strokeStyle = "#6de2d2";
    ctx.beginPath();
    ctx.arc(x + extraction.x * s, y + extraction.y * s, 5, 0, TAU);
    ctx.stroke();
  }
  enemies.forEach((e) => {
    if (!e.dead && dist(e, player) < 700) {
      ctx.fillStyle = "#d86a50";
      ctx.beginPath();
      ctx.arc(x + e.x * s, y + e.y * s, 1.4, 0, TAU);
      ctx.fill();
    }
  });
  companions.forEach((c) => {
    ctx.fillStyle = c.downed ? "#ff6b35" : "#6de2d2";
    ctx.beginPath();
    ctx.arc(x + c.x * s, y + c.y * s, 2.3, 0, TAU);
    ctx.fill();
  });
  ctx.fillStyle = "#ff6b35";
  ctx.beginPath();
  ctx.arc(x + player.x * s, y + player.y * s, 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#91a19c";
  ctx.font = '9px Bahnschrift,"Microsoft YaHei"';
  ctx.textAlign = "left";
  ctx.fillText("战术地图 / " + activeMap().id, x, y - 7);
}

function drawCrosshair() {
  if (mode !== "playing") return;
  const x = mouse.x,
    y = mouse.y,
    gap = 5 + (player.recoil || 0) * 4;
  ctx.strokeStyle =
    hitMarker > 0 ? "#ffbf70" : player.overdrive > 0 ? "#ff9b58" : "#dbe9e2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - gap - 7, y);
  ctx.lineTo(x - gap, y);
  ctx.moveTo(x + gap, y);
  ctx.lineTo(x + gap + 7, y);
  ctx.moveTo(x, y - gap - 7);
  ctx.lineTo(x, y - gap);
  ctx.moveTo(x, y + gap);
  ctx.lineTo(x, y + gap + 7);
  ctx.stroke();
  if (hitMarker > 0) {
    const r = hitMarker > 0.12 ? 8 : 6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  ctx.fillStyle = hitMarker > 0 ? "#ffbf70" : "#ff6b35";
  ctx.fillRect(x - 1, y - 1, 2, 2);
}

function frame(ts) {
  let dt = Math.min(0.033, (ts - last) / 1000 || 0.016);
  last = ts;
  try {
    if (hitStop > 0 && mode === "playing") {
      hitStop = Math.max(0, hitStop - dt);
      dt *= 0.16;
    }
    if (mode === "playing") update(dt);
    else if (mode === "menu" || mode === "briefing") {
      time += dt;
      view.x = lerp(
        view.x,
        (1300 - 650) * IX + Math.sin(time * 0.12) * 180,
        0.015,
      );
      view.y = lerp(
        view.y,
        (1300 + 650) * IY + Math.cos(time * 0.1) * 100,
        0.015,
      );
    }
    render();
    drawUIScreen();
  } catch (e) {
    GameGlobal.__lastErr = e && e.message ? e.message : String(e);
    try {
      console.error("[ember]", (e && e.stack) || e);
    } catch (e2) {}
    try {
      ctx.save();
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.fillStyle = "rgba(10,15,17,.8)";
      ctx.fillRect(0, 0, W, 58);
      ctx.fillStyle = "#ff5353";
      ctx.font = "700 12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("ERR " + GameGlobal.__lastErr, 8, 18);
      ctx.fillStyle = "#ffd166";
      ctx.fillText(
        "m=" +
          mode +
          " touch=" +
          (GameGlobal.__lastTouch || "-") +
          " at " +
          String((e && e.stack) || "").split("\n")[1],
        8,
        38,
      );
      ctx.restore();
    } catch (e3) {}
  }
  for (const k in pressed) delete pressed[k];
  requestAnimationFrame(frame);
}

/* 原键盘/鼠标事件监听已移除：输入由触控层（tt.onTouch*）接管，见文件末尾 */

/* 原按钮 onclick 绑定已移除：由 canvas 界面层的命中测试接管 */

muted = save.muted === true;
difficulty = DIFFICULTIES[save.difficulty] || DIFFICULTIES.veteran;
try {
  resetRun(false);
  requestAnimationFrame(frame);
} catch (e) {
  GameGlobal.__lastErr = "BOOT " + (e && e.message ? e.message : String(e));
  try {
    console.error("[ember] boot", e);
  } catch (e2) {}
  (function bl() {
    try {
      ctx.fillStyle = "#0a1113";
      ctx.fillRect(0, 0, GameGlobal.innerWidth, GameGlobal.innerHeight);
      ctx.fillStyle = "#ff5353";
      ctx.font = "700 14px sans-serif";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("启动错误: " + GameGlobal.__lastErr, 20, 70);
    } catch (e2) {}
    requestAnimationFrame(bl);
  })();
}

/* ==================== 移动端触控与 Canvas UI 层（抖音小游戏版新增） ==================== */

let pressActive = null,
  bScrollEnd = 0;

/* 按钮统一动作表：uiBtn 未显式传 fn 时按 id 查此表 */
const UI_ACTIONS = {
  start: () => startBriefing(),
  help: () => {
    uiHelp = true;
    uiHelpScroll = 0;
  },
  helpClose: () => {
    uiHelp = false;
    uiHelpScroll = 0;
  },
  board: () => {
    uiBoard = true;
  },
  boardClose: () => {
    uiBoard = false;
  },
  sidebar: () => {
    try {
      if (tt.navigateToScene) {
        tt.navigateToScene({ scene: "sidebar" });
        notice("侧边栏", "可从抖音侧边栏快速回到余烬");
      } else notice("提示", "当前抖音版本暂不支持侧边栏");
    } catch (e) {}
  },
  nextMap: () => selectMap(selectedMap === "sz" ? "sh" : "sz"),
  back: () => returnMenu(),
  launch: () => startGame(),
  resume: () => togglePause(false),
  restartP: () => startGame(),
  quit: () => endRun(false, true),
  retry: () => startGame(),
  toMenu: () => returnMenu(),
};

/* —— 基础绘制工具 —— */
function uiFont(px, weight) {
  ctx.font = (weight || 700) + " " + px + 'px "Microsoft YaHei",sans-serif';
}
function uiRound(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function uiPanel(x, y, w, h, fill, stroke) {
  uiRound(x, y, w, h, 10);
  ctx.fillStyle = fill || "rgba(8,14,16,.88)";
  ctx.fill();
  if (stroke !== null) {
    ctx.strokeStyle = stroke || "#2d3b3d";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
function uiText(text, x, y, px, color, weight, align) {
  uiFont(px, weight);
  ctx.fillStyle = color || "#e9efea";
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(text), x, y);
  ctx.textAlign = "left";
}
function wrapLines(text, maxW, px, weight) {
  uiFont(px, weight || 400);
  const out = [];
  let line = "";
  for (const ch of String(text)) {
    const t = line + ch;
    if (ctx.measureText(t).width > maxW && line) {
      out.push(line);
      line = ch;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function uiReg(id, x, y, w, h, fn) {
  uiButtons.push({ id, x, y, w, h, fn });
}
function uiRegC(id, cx, cy, r, fn) {
  uiButtons.push({ id, cx, cy, r, fn });
}
function uiHit(x, y) {
  for (let i = uiButtons.length - 1; i >= 0; i--) {
    const b = uiButtons[i];
    if (b.r !== undefined) {
      if (Math.hypot(x - b.cx, y - b.cy) <= b.r + 6) return b;
    } else if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
      return b;
  }
  return null;
}
function uiBtn(id, x, y, w, h, label, opt) {
  opt = opt || {};
  const dis = opt.disabled,
    pd = pressActive && pressActive.btn === id;
  uiRound(x, y, w, h, opt.small ? 8 : 10);
  ctx.fillStyle = dis
    ? "#131b1d"
    : opt.primary
      ? pd
        ? "#ff8153"
        : "#ff6b35"
      : opt.danger
        ? pd
          ? "#a23b30"
          : "#b9422f"
        : pd
          ? "#243235"
          : "#172123";
  ctx.fill();
  ctx.strokeStyle = dis
    ? "#222c2e"
    : opt.primary
      ? "#ff6b35"
      : opt.danger
        ? "#a23b30"
        : "#3a4a4c";
  ctx.lineWidth = 1;
  ctx.stroke();
  uiText(
    label,
    x + w / 2,
    y + h / 2 + 1,
    opt.small ? 13 : 15,
    dis ? "#5a6a67" : opt.primary ? "#160b07" : "#e9efea",
    700,
    "center",
  );
  const fn = opt.fn || UI_ACTIONS[id];
  if (!dis) uiReg(id, x, y, w, h, fn);
}
function uiMuteBtn(id, x, y, size) {
  const pd = pressActive && pressActive.btn === id;
  uiPanel(x, y, size, size, pd ? "#243235" : "rgba(9,16,18,.82)", "#405052");
  const cx = x + size / 2,
    cy = y + size / 2,
    s = size * 0.3;
  ctx.strokeStyle = muted ? "#8d9c98" : "#e9efea";
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - 3);
  ctx.lineTo(cx - s * 0.4, cy - 3);
  ctx.lineTo(cx, cy - 7);
  ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx - s * 0.4, cy + 3);
  ctx.lineTo(cx - s, cy + 3);
  ctx.closePath();
  ctx.fill();
  if (muted) {
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 4);
    ctx.lineTo(cx + 8, cy + 4);
    ctx.moveTo(cx + 8, cy - 4);
    ctx.lineTo(cx + 3, cy + 4);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 4.5, -0.9, 0.9);
    ctx.stroke();
  }
  uiReg(id, x, y, size, size, () => toggleMute());
}
function toggleMute() {
  muted = !muted;
  save.muted = muted;
  if (!muted) {
    initAudio();
    sound("pickup", 0.05);
  }
  setBGM(!muted);
  persist();
}

/* —— 主菜单 —— */
function drawMenu() {
  const m = activeMap(),
    d = DIFFICULTIES[save.difficulty] || DIFFICULTIES.veteran;
  /* 顶部品牌 */
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(40, 20, 12, 16);
  ctx.fillRect(45, 26, 12, 8);
  uiText("EMBER / 余烬计划", 60, 28, 14, "#e9efea", 700);
  uiText("双地图可玩 · " + m.id, 60, 48, 11, "#6de2d2", 600);
  uiMuteBtn("mute", W - 58, 60, 42);
  /* 左侧文案 */
  const lx = 40,
    ts = Math.max(54, Math.min(88, H * 0.19));
  let ly = Math.max(66, H * 0.155);
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(lx, ly, 54, 3);
  uiText("封锁区回收行动 / " + m.chapter, lx + 64, ly + 1, 12, "#6de2d2", 600);
  ly += 22;
  uiText("余烬", lx, ly + ts * 0.5, ts, "#e9efea", 900);
  uiText("撤 离 协 议", lx + 4, ly + ts + ts * 0.34, ts * 0.5, "#ff6b35", 900);
  ly += ts * 1.9;
  const descLines = wrapLines(m.desc, Math.min(500, W * 0.5), 13, 400).slice(
    0,
    4,
  );
  descLines.forEach((ln, i) => uiText(ln, lx, ly + i * 21, 13, "#b7c2bd"));
  ly += descLines.length * 21 + 18;
  const rowH = Math.min(54, H * 0.13),
    bgap = 14,
    bw = Math.min(200, (W - 80 - 3 * bgap) / 4);
  uiBtn("start", lx, ly, bw, rowH, "开始行动", { primary: true });
  uiBtn("help", lx + bw + bgap, ly, bw, rowH, "作战说明", {});
  uiBtn("board", lx + (bw + bgap) * 2, ly, bw, rowH, "排行榜", {});
  uiBtn("sidebar", lx + (bw + bgap) * 3, ly, bw, rowH, "侧边栏", {});
  ly += rowH + 16;
  [
    [save.bank, "安全屋物资"],
    [save.runs, "成功撤离"],
    [save.best, "单局最高击杀"],
  ].forEach((s, i) => {
    uiText(String(s[0]), lx + i * 136, ly, 19, "#e9efea", 800);
    uiText(s[1], lx + i * 136, ly + 19, 10, "#8d9c98", 400);
  });
}

/* —— 行动简报（可上下拖动） —— */
function drawBriefing() {
  const m = activeMap(),
    cx0 = 22,
    cw = W - 44;
  let y = 14 - uiScroll;
  uiText("行动简报 / " + m.id, cx0, y + 8, 12, "#6de2d2", 600);
  uiText(m.full, cx0 + 128, y + 8, 15, "#e9efea", 800);
  uiText("安全屋物资 " + save.bank, W - 22, y + 8, 13, "#ffb35c", 800, "right");
  y += 30;
  /* 目标 */
  const obj1 = "01 恢复两处" + m.relay + " —— 中继一旦上线，尸潮随之而来";
  const obj2 = "02 搜索封锁区物资 —— 普通/稀有/机密三级物资箱价值递增";
  const obj3 =
    "03 " +
    (m.exit === "渡轮撤离" ? "抵达滨江渡口并完成撤离" : "突破地铁口并完成撤离");
  [obj1, obj2, obj3].forEach((o, i) =>
    uiText(o, cx0, y + 10 + i * 18, 11, "#c8d4cd", 400),
  );
  y += 64;
  /* 地图（并列三格：两张已探明 + 一张未知，后续新图按同一行扩展） */
  uiText("选择地图 · 支持后续扩充新图", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  const mw3 = (cw - 20) / 3;
  [
    ["sz", "01 深圳 · 湾岸黎明", "暗夜废墟 / 地铁撤离", "撤离：站入光圈自动"],
    [
      "sh",
      "02 上海 · 糖云明珠",
      "明亮软胶 / 渡轮撤离",
      "撤离：杀到渡口启动渡轮",
    ],
  ].forEach((o, i) => {
    const x = cx0 + i * (mw3 + 10),
      sel = selectedMap === o[0];
    uiPanel(
      x,
      y + 20,
      mw3,
      74,
      sel ? "rgba(109,226,210,.10)" : "rgba(16,25,27,.9)",
      sel ? "#6de2d2" : "#2d3b3d",
    );
    uiText(o[1], x + 12, y + 38, 12.5, sel ? "#6de2d2" : "#e9efea", 700);
    uiText(o[2], x + 12, y + 56, 10, "#8d9c98", 400);
    uiText(o[3], x + 12, y + 72, 9.5, sel ? "#6de2d2" : "#5d7a76", 600);
    uiReg("map_" + o[0], x, y + 20, mw3, 74, () => {
      selectMap(o[0]);
      sound("pickup", 0.06);
    });
  });
  {
    const i = 2,
      x = cx0 + i * (mw3 + 10);
    uiPanel(x, y + 20, mw3, 74, "rgba(10,16,18,.92)", "#1c2a2c");
    uiText("？？？", x + 12, y + 40, 14, "#3f5654", 900);
    uiText("未探明区域", x + 12, y + 58, 10, "#3f5654", 400);
    uiText("完成已知行动后解锁", x + 12, y + 74, 9.5, "#3f5654", 400);
    uiReg("map_hidden", x, y + 20, mw3, 74, () => {
      notice("未知区域", "这片封锁区的图纸还没画出来，敬请期待");
      sound("hurt", 0.05);
    });
  }
  y += 106;
  /* 难度 */
  uiText("选择难度", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  const dw = (cw - 20) / 3;
  Object.entries(DIFFICULTIES).forEach((en, i) => {
    const id = en[0],
      d = en[1],
      x = cx0 + i * (dw + 10),
      sel = save.difficulty === id;
    uiPanel(
      x,
      y + 20,
      dw,
      62,
      sel ? "rgba(255,179,92,.10)" : "rgba(16,25,27,.9)",
      sel ? "#ffb35c" : "#2d3b3d",
    );
    uiText(
      d.name + " · " + d.tag,
      x + 10,
      y + 38,
      12.5,
      sel ? "#ffb35c" : "#e9efea",
      700,
    );
    const dl = wrapLines(d.desc, dw - 20, 9.5, 400);
    uiText(dl[0], x + 10, y + 56, 9.5, "#8d9c98", 400);
    uiText(dl[1] || "", x + 10, y + 70, 9.5, "#8d9c98", 400);
    uiReg("diff_" + id, x, y + 20, dw, 62, () => {
      save.difficulty = id;
      difficulty = DIFFICULTIES[id];
      persist();
      resetRun(false);
      sound("pickup", 0.08);
    });
  });
  y += 94;
  /* 行动类型（撤离 / 耐力试炼） */
  uiText("行动类型", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  const kw2 = (cw - 10) / 2;
  [
    ["extract", "撤离行动", "破解两处中继器 → 撤离 · 速度榜"],
    ["endure", "耐力试炼", "无尽尸潮坚守到阵亡 · 耐力榜"],
  ].forEach((o, i) => {
    const x = cx0 + i * (kw2 + 10),
      sel = (save.runKind || "extract") === o[0];
    uiPanel(
      x,
      y + 20,
      kw2,
      58,
      sel ? "rgba(255,107,53,.10)" : "rgba(16,25,27,.9)",
      sel ? "#ff6b35" : "#2d3b3d",
    );
    uiText(o[1], x + 12, y + 38, 13, sel ? "#ff6b35" : "#e9efea", 700);
    uiText(o[2], x + 12, y + 58, 9.5, "#8d9c98", 400);
    uiReg("kind_" + o[0], x, y + 20, kw2, 58, () => {
      save.runKind = o[0];
      persist();
      resetRun(false);
      sound("pickup", 0.08);
    });
  });
  y += 78;
  /* 猫咪（四选一主控 + 档案介绍行） */
  uiText(
    "选择主控猫咪 · 点卡片查看档案，选中即为主控位",
    cx0,
    y,
    13,
    "#8d9c98",
    700,
  );
  y += 8;
  const CAT_TRAITS = {
    lihua: "主控位 · 冷静稳健 · 全能步枪手，团队火力核心",
    silver: "侦察位 · 精准冷静 · 远程压制与警戒观察",
    maine: "突击位 · 猛冲硬汉 · 近距离击退开路",
    black: "潜行位 · 暗夜猎手 · 高爆速射清群",
  };
  const kw = (cw - 30) / 4;
  CAT_ORDER.forEach((id, i) => {
    const x = cx0 + i * (kw + 10),
      sel = (save.cat || "lihua") === id;
    uiPanel(
      x,
      y + 20,
      kw,
      142,
      sel ? "rgba(255,107,53,.10)" : "rgba(16,25,27,.9)",
      sel ? "#ff6b35" : "#2d3b3d",
    );
    const img = catSprites[id],
      ix = x + kw / 2 - 30,
      iy = y + 30;
    if (
      img &&
      img.complete &&
      ((img.naturalWidth || 0) > 0 || (img.width || 0) > 0)
    ) {
      ctx.save();
      uiRound(ix, iy, 60, 60, 8);
      ctx.clip();
      ctx.drawImage(img, ix, iy, 60, 60);
      ctx.restore();
    } else {
      uiPanel(ix, iy, 60, 60, "#162326", "#2d3b3d");
      uiText("猫", ix + 30, iy + 30, 22, "#8d9c98", 700, "center");
    }
    uiText(
      CATS[id].name,
      x + kw / 2,
      y + 106,
      14,
      sel ? "#ff6b35" : "#e9efea",
      700,
      "center",
    );
    uiText(CATS[id].breed, x + kw / 2, y + 124, 9.5, "#8d9c98", 400, "center");
    uiText(CATS[id].gender, x + kw / 2, y + 140, 9.5, "#8d9c98", 400, "center");
    if (sel) {
      ctx.fillStyle = "#ff6b35";
      ctx.fillRect(x + 1, y + 21, kw - 2, 3);
    }
    uiReg("cat_" + id, x, y + 20, kw, 142, () => {
      save.cat = id;
      persist();
      sound("pickup", 0.06);
      notice(CATS[id].name + " · " + CATS[id].breed, CAT_TRAITS[id]);
    });
  });
  {
    const cid = save.cat || "lihua";
    uiPanel(cx0, y + 170, cw, 40, "rgba(255,107,53,.07)", "#3d2f22");
    uiText(
      "主控：" +
        CATS[cid].name +
        "（" +
        CATS[cid].gender +
        "）—— " +
        CAT_TRAITS[cid],
      cx0 + 14,
      y + 190,
      11,
      "#ffcb9e",
      600,
    );
  }
  y += 222;
  /* 武器 */
  uiText("选择主武器", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  Object.entries(WEAPONS).forEach((en) => {
    const id = en[0],
      w = en[1],
      sel = selectedWeapon === id;
    const code = id === "rifle" ? "AR–17" : id === "shotgun" ? "S–8" : "VX–9";
    uiPanel(
      cx0,
      y + 20,
      cw,
      52,
      sel ? "rgba(255,107,53,.10)" : "rgba(16,25,27,.9)",
      sel ? "#ff6b35" : "#2d3b3d",
    );
    uiText(code, cx0 + 14, y + 40, 15, sel ? "#ff6b35" : "#ffb35c", 800);
    uiText(
      w.name.replace("AR–17 ", "").replace("S–8 ", "").replace("VX–9 ", ""),
      cx0 + 78,
      y + 36,
      13,
      sel ? "#e9efea" : "#c8d4cd",
      700,
    );
    uiText(
      w.mag + "发弹匣 · " + w.damage + "伤害 · " + w.pellets + "弹丸",
      cx0 + 78,
      y + 56,
      10,
      "#8d9c98",
      400,
    );
    uiReg("wp_" + id, cx0, y + 20, cw, 52, () => {
      selectedWeapon = id;
      sound("pickup", 0.06);
    });
  });
  y += 3 * 62 + 6;
  /* 安全屋改造 */
  uiText("安全屋改造", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  Object.entries(upgradeDefs).forEach((en) => {
    const id = en[0],
      u = en[1],
      lv = save.upgrades[id],
      cost = u.base + lv * 100,
      full = lv >= 3,
      can = !full && save.bank >= cost;
    uiPanel(cx0, y + 20, cw, 50);
    uiText(u.name + "  " + lv + "/3", cx0 + 14, y + 38, 12.5, "#e9efea", 700);
    uiText(u.desc, cx0 + 14, y + 58, 10, "#8d9c98", 400);
    uiBtn(
      "up_" + id,
      cx0 + cw - 108,
      y + 30,
      94,
      30,
      full ? "已满级" : cost + " 物资",
      {
        small: true,
        disabled: !full && save.bank < cost,
        fn: () => {
          if (can) {
            save.bank -= cost;
            save.upgrades[id]++;
            persist();
            sound("pickup");
          }
        },
      },
    );
  });
  y += 6 * 58 + 6;
  /* 提示 */
  uiText("回收员提示", cx0, y, 13, "#8d9c98", 700);
  y += 8;
  const tips =
    "枪声会抬高警戒，机密物资更是直接暴露坐标。负重满时移速下降，及时撤离比多搜一个箱更重要。倒地的队友会自动归队，但主控阵亡则行动失败——撤离保险能在阵亡时保住部分物资。";
  const tl = wrapLines(tips, cw - 16, 11, 400);
  tl.forEach((ln, i) => uiText(ln, cx0, y + 12 + i * 17, 11, "#8d9c98", 400));
  y += tl.length * 17 + 18;
  bScrollEnd = y;
  uiScroll = clamp(uiScroll, 0, Math.max(0, bScrollEnd - (H - 76)));
  /* 固定底栏 */
  uiBtn("back", 22, H - 62, 146, 46, "返回安全屋", {});
  uiBtn("launch", W - 168, H - 62, 146, 46, "进入封锁区", { primary: true });
}

/* —— HUD —— */
function hudActionBtn(id, cx, cy, r, color, fg, label, glow, fn) {
  const pd = pressActive && pressActive.btn === id;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = pd ? "#e9efea" : color;
  ctx.fill();
  if (glow) {
    ctx.strokeStyle = "#ff9b58";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  uiText(label, cx, cy + 1, Math.max(10.5, r * 0.33), fg, 800, "center");
  uiRegC(id, cx, cy, r, fn || (() => {}));
}
function drawHUD(interactive) {
  const m = activeMap();
  /* 受击红晕 */
  const hd = Date.now() - hurtFx;
  if (hd >= 0 && hd < 200) {
    const a = 0.38 * (1 - hd / 200),
      g = ctx.createRadialGradient(
        W / 2,
        H / 2,
        Math.min(W, H) * 0.32,
        W / 2,
        H / 2,
        Math.max(W, H) * 0.72,
      );
    g.addColorStop(0, "rgba(255,60,50,0)");
    g.addColorStop(1, "rgba(255,60,50," + a.toFixed(3) + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  /* 左上：暂停/静音（避开抖音胶囊按钮） */
  if (interactive) {
    uiMuteBtn("mute2", 62, 14, 40);
    const pd = pressActive && pressActive.btn === "pause";
    uiPanel(16, 14, 40, 40, pd ? "#243235" : "rgba(9,16,18,.82)", "#405052");
    ctx.strokeStyle = "#e9efea";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(26, 25);
    ctx.lineTo(26, 43);
    ctx.moveTo(46, 25);
    ctx.lineTo(46, 43);
    ctx.stroke();
    uiReg("pause", 16, 14, 40, 40, () => togglePause(true));
  }
  /* 左上目标信息（从按钮右侧起排） */
  uiText(m.location, 112, 18, 11, "#8d9c98", 600);
  uiText(
    save.runKind === "endure"
      ? "耐力试炼 · 无尽尸潮"
      : relayCount < 2
        ? "恢复" + m.relay
        : "前往" + m.exitName,
    112,
    37,
    15,
    "#e9efea",
    800,
  );
  uiText(
    save.runKind === "endure"
      ? "已坚守 " +
          formatTime(Math.floor(surviveT)) +
          " · 尸潮强度第" +
          (Math.floor(surviveT / 30) + 1) +
          "级"
      : relayCount < 2
        ? "已完成 " + relayCount + " / 2 · 搜索物资或破解中继器"
        : m.exitDir +
          " · " +
          (m.autoExtract ? "站入光圈自动撤离" : "按住「拾取」完成撤离"),
    112,
    55,
    10,
    "#8d9c98",
    400,
  );
  if (player) {
    uiText(
      "回收 " + player.scrap + " · 击杀 " + player.kills,
      112,
      74,
      11,
      "#b6e36a",
      700,
    );
    const squad = CAT_ORDER.map((id) => {
      if (id === player.cat) return "你:" + CATS[id].name;
      const c = companions.find((c) => c.cat === id);
      return (
        CATS[id].name +
        (c && c.downed
          ? "(" + Math.ceil(c.downTimer) + "s)"
          : c && c.waiting
            ? "(信标待援)"
            : "")
      );
    }).join(" · ");
    uiText("四猫小队 / " + squad, 112, 92, 10, "#8d9c98", 400);
  }
  /* 顶部中央警戒 + 倒计时 */
  const tcx = W / 2;
  uiText(
    "区域警戒 " + (noise > 70 ? "失控" : noise > 35 ? "升高" : "低"),
    tcx - 90,
    16,
    10,
    "#8d9c98",
    600,
  );
  ctx.fillStyle = "#10191b";
  ctx.fillRect(tcx - 90, 24, 180, 7);
  ctx.fillStyle = noise > 70 ? "#ff4343" : noise > 35 ? "#ffb35c" : "#6de2d2";
  ctx.fillRect(tcx - 90, 24, (180 * clamp(noise, 0, 100)) / 100, 7);
  uiText(
    save.runKind === "endure"
      ? formatTime(Math.floor(surviveT))
      : formatTime(Math.max(0, timeLeft)),
    tcx,
    52,
    26,
    save.runKind !== "endure" && timeLeft < 60 ? "#ff5353" : "#e9efea",
    800,
    "center",
  );
  /* 右上按钮已移至左上角（避开抖音胶囊），此区留空 */
  /* 连击 */
  if (player && player.combo > 2) {
    uiText(player.combo + "×", 26, H * 0.4, 32, "#ffcf82", 900);
    uiText("连续清除", 26, H * 0.4 + 22, 11, "#8d9c98", 600);
  }
  /* 中央提示 */
  if (uiNotice) {
    const el = Date.now() - uiNotice.t;
    if (el < 2600) {
      const a = clamp(1 - Math.max(0, el - 1800) / 800, 0, 1);
      ctx.globalAlpha = a;
      uiText(uiNotice.title, W / 2, H * 0.3, 21, "#ffd59a", 800, "center");
      if (uiNotice.sub)
        uiText(uiNotice.sub, W / 2, H * 0.3 + 26, 12, "#e9efea", 400, "center");
      ctx.globalAlpha = 1;
    }
  }
  /* 播报（右侧小地图下方） */
  uiFeed.forEach((f, i) => {
    const el = Date.now() - f.t;
    if (el < 4200) {
      const a = clamp(1 - Math.max(0, el - 3200) / 1000, 0, 1);
      ctx.globalAlpha = a;
      uiText(
        f.text,
        W - 20,
        252 + i * 18,
        11,
        f.hot ? "#ff8a50" : "#c8d4cd",
        f.hot ? 700 : 400,
        "right",
      );
      ctx.globalAlpha = 1;
    }
  });
  /* 左下生命 / 护甲 / 负重 */
  if (player) {
    const bw = Math.min(210, W * 0.28),
      bx = 16,
      by = H - 116;
    uiText("生命", bx, by, 10, "#8d9c98", 600);
    ctx.fillStyle = "#10191b";
    ctx.fillRect(bx + 32, by - 5, bw, 11);
    ctx.fillStyle = player.hp < player.maxHp * 0.3 ? "#ff4343" : "#b6e36a";
    ctx.fillRect(
      bx + 32,
      by - 5,
      bw * clamp(player.hp / player.maxHp, 0, 1),
      11,
    );
    uiText(
      String(Math.ceil(player.hp)),
      bx + 32 + bw + 8,
      by,
      12,
      "#e9efea",
      700,
    );
    uiText("护甲", bx, by + 19, 10, "#8d9c98", 600);
    ctx.fillStyle = "#10191b";
    ctx.fillRect(bx + 32, by + 16, bw, 5);
    ctx.fillStyle = "#6de2d2";
    ctx.fillRect(
      bx + 32,
      by + 16,
      bw * clamp(player.armor / player.maxArmor, 0, 1),
      5,
    );
    uiText(
      "医疗 " +
        player.medkits +
        " · 手雷 " +
        player.grenades +
        " · 翻滚 " +
        (player.dodgeCd <= 0 ? "就绪" : player.dodgeCd.toFixed(1) + "s"),
      bx,
      by + 38,
      11,
      "#c8d4cd",
      600,
    );
    const carried = player.carried || 0,
      cmax = player.carryMax || 110;
    uiText(
      "背囊 " +
        Math.round(carried) +
        " / " +
        cmax +
        (player.overloaded ? " · 超载减速" : ""),
      bx,
      by + 56,
      10,
      player.overloaded ? "#ff8a50" : "#8d9c98",
      600,
    );
    ctx.fillStyle = "#10191b";
    ctx.fillRect(bx, by + 64, bw + 50, 5);
    ctx.fillStyle = player.overloaded ? "#ff6b35" : "#ffb35c";
    ctx.fillRect(bx, by + 64, (bw + 50) * clamp(carried / cmax, 0, 1), 5);
    /* 武器信息（左上，小队状态下方） */
    uiText(WEAPONS[selectedWeapon].name, 16, 120, 11, "#c8d4cd", 700);
    uiText(player.ammo + " / " + player.reserve, 16, 146, 22, "#e9efea", 900);
    uiText(
      player.reload > 0
        ? "换弹 " + player.reload.toFixed(1) + "s"
        : "换弹就绪 · 超载 " +
            (player.overdrive > 0
              ? player.overdrive.toFixed(1) + "s"
              : Math.floor(player.overload) + "%"),
      16,
      172,
      10,
      player.reload > 0 || player.overload >= 100 || player.overdrive > 0
        ? "#ffb35c"
        : "#8d9c98",
      400,
    );
  }
  /* 互动提示 */
  if (interactTarget && mode === "playing") {
    const isCrate = crates.includes(interactTarget),
      isRelay = relays.includes(interactTarget),
      need = isCrate ? 0.25 : isRelay ? 0.45 : 1;
    const label = isCrate
      ? interactTarget.hot
        ? "按住「拾取」2秒拿走高价值物资"
        : "按住「拾取」2秒拿走物资箱"
      : isRelay
        ? "按住「拾取」2秒破解" + interactTarget.name
        : activeMap().autoExtract
          ? "站入光圈自动撤离…"
          : "按住「拾取」2秒启动" + activeMap().exit;
    uiText(label, W / 2, H - 112, 13, "#ffd59a", 700, "center");
    ctx.fillStyle = "#10191b";
    ctx.fillRect(W / 2 - 70, H - 102, 140, 5);
    ctx.fillStyle = "#6de2d2";
    ctx.fillRect(
      W / 2 - 70,
      H - 102,
      140 * clamp(interactProgress / need, 0, 1),
      5,
    );
  }
  /* 摇杆（常显底座 + 动态摇杆） */
  if (joy.id !== null) {
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = "#e9efea";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.bx, joy.by, 52, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#e9efea";
    ctx.beginPath();
    ctx.arc(joy.bx + joy.vecX * 52, joy.by + joy.vecY * 52, 21, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (mode === "playing") {
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = "#e9efea";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(96, H - 96, 52, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = "#e9efea";
    ctx.beginPath();
    ctx.arc(96, H - 96, 20, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    uiText("移动", 96, H - 96, 11, "#c8d4cd", 600, "center");
  }
  /* 动作按钮（极简搜打撤：射击/手雷/拾取；换弹自动、超载自动、残血自动用医疗包） */
  if (interactive && player) {
    hudActionBtn(
      "fire",
      W - 78,
      H - 84,
      48,
      "#ff8a50",
      "#160b07",
      "射击",
      false,
      null,
    );
    hudActionBtn(
      "interact",
      W - 172,
      H - 64,
      38,
      "#6de2d2",
      "#071012",
      "拾取",
      !!interactTarget,
      null,
    );
    hudActionBtn(
      "grenade",
      W - 172,
      H - 148,
      38,
      "#e0a36a",
      "#161006",
      "手雷",
      player.grenades > 0,
      () => grenade(),
    );
    /* 拾取进度环（按钮外圈显示进度） */
    if (interactTarget && interactProgress > 0) {
      const need = crates.includes(interactTarget)
        ? 2
        : relays.includes(interactTarget)
          ? 2
          : interactTarget === extraction && activeMap().autoExtract
            ? 1.2
            : 2;
      ctx.strokeStyle = "#7cffb2";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        W - 172,
        H - 64,
        44,
        -Math.PI / 2,
        -Math.PI / 2 + TAU * clamp(interactProgress / need, 0, 1),
      );
      ctx.stroke();
    }
    /* 手雷补给倒计时弧（<3 颗时显示） */
    if (player.grenades < 3) {
      ctx.strokeStyle = "rgba(224,163,106,.6)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        W - 172,
        H - 148,
        44,
        -Math.PI / 2,
        -Math.PI / 2 + TAU * (1 - grenRegenT / 18),
      );
      ctx.stroke();
    }
  }
}

/* —— 暂停弹窗 —— */
function drawPauseModal() {
  ctx.fillStyle = "rgba(5,10,12,.72)";
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(400, W * 0.9),
    ph = Math.min(240, H - 20),
    px = W / 2 - pw / 2,
    py = H / 2 - ph / 2;
  uiPanel(px, py, pw, ph, "#10191b", "#3a4a4c");
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(px + 1, py + 1, pw - 2, 2);
  uiText("行动中止", px + 24, py + 30, 11, "#6de2d2", 600);
  uiText("暂停", px + 24, py + 58, 23, "#e9efea", 900);
  uiText(
    "封锁区的时间已经冻结。调整呼吸，然后继续。",
    px + 24,
    py + 88,
    11.5,
    "#8d9c98",
    400,
  );
  uiBtn("resume", px + 24, py + 110, pw - 48, 42, "继续行动", {
    primary: true,
  });
  uiBtn("restartP", px + 24, py + 162, (pw - 58) / 2, 40, "重新开始", {});
  uiBtn(
    "quit",
    px + pw - 22 - (pw - 58) / 2,
    py + 162,
    (pw - 58) / 2,
    40,
    "放弃行动",
    { danger: true },
  );
  uiMuteBtn("muteP", px + pw - 48, py + 14, 34);
}

/* —— 结算弹窗 —— */
function drawResultModal() {
  ctx.fillStyle = "rgba(5,10,12,.72)";
  ctx.fillRect(0, 0, W, H);
  if (!uiResult) return;
  const r = uiResult;
  const pw = Math.min(450, W * 0.94),
    ph = Math.min(328, H - 16),
    px = W / 2 - pw / 2,
    py = Math.max(8, H / 2 - ph / 2);
  uiPanel(px, py, pw, ph, "#10191b", "#3a4a4c");
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(px + 1, py + 1, pw - 2, 2);
  uiText(
    r.win ? "撤离完成" : r.abandon ? "行动放弃" : "回收员失联",
    px + 24,
    py + 30,
    11,
    "#6de2d2",
    600,
  );
  uiText(
    r.win
      ? "带着余烬归来"
      : r.abandon
        ? "物资留在封锁区"
        : "这座城市又吞没一人",
    px + 24,
    py + 58,
    20,
    "#e9efea",
    900,
  );
  wrapLines(r.desc, pw - 110, 11, 400)
    .slice(0, 4)
    .forEach((ln, i) =>
      uiText(ln, px + 24, py + 88 + i * 16, 11, "#8d9c98", 400),
    );
  ctx.beginPath();
  ctx.arc(px + pw - 54, py + 62, 30, 0, TAU);
  ctx.fillStyle = r.win ? "#ff6b35" : "#3a4a4c";
  ctx.fill();
  uiText(
    r.grade.g,
    px + pw - 54,
    py + 62,
    26,
    r.win ? "#160b07" : "#e9efea",
    900,
    "center",
  );
  uiText(r.grade.n, px + 24, py + 158, 14, "#ffd59a", 700);
  uiText(r.grade.note, px + 24, py + 178, 11, "#8d9c98", 400);
  if (r.lb) {
    const label =
      r.lb.kind === "speed"
        ? "速度榜 · " + activeMap().full
        : "耐力榜 · 无尽尸潮";
    uiText(
      label +
        " —— " +
        (r.lb.rank <= 5 && r.lb.rank > 0
          ? "第 " + r.lb.rank + " 名"
          : "未上榜") +
        (r.lb.rank === 1 ? " · 新纪录！" : ""),
      px + 24,
      py + 198,
      12,
      r.lb.rank === 1 ? "#ffcf82" : "#6de2d2",
      800,
    );
  }
  const st = [
    [r.kills, "击杀"],
    [r.scrap, "入库物资"],
    [formatTime(r.used), "行动用时"],
    [r.diff, "难度"],
  ];
  const sw4 = (pw - 48) / 4;
  st.forEach((s, i) => {
    uiText(
      String(s[0]),
      px + 24 + sw4 * i + sw4 / 2,
      py + 212,
      16,
      "#e9efea",
      800,
      "center",
    );
    uiText(
      s[1],
      px + 24 + sw4 * i + sw4 / 2,
      py + 231,
      10,
      "#8d9c98",
      400,
      "center",
    );
  });
  uiBtn("retry", px + 24, py + ph - 60, (pw - 58) / 2, 44, "再次行动", {
    primary: true,
  });
  uiBtn(
    "toMenu",
    px + pw - 22 - (pw - 58) / 2,
    py + ph - 60,
    (pw - 58) / 2,
    44,
    "返回安全屋",
    {},
  );
}

/* —— 作战说明（可拖动） —— */
function drawHelpModal() {
  ctx.fillStyle = "rgba(5,10,12,.82)";
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(560, W * 0.94),
    ph = H - 20,
    px = W / 2 - pw / 2,
    py = 10;
  uiPanel(px, py, pw, ph, "#10191b", "#3a4a4c");
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(px + 1, py + 1, pw - 2, 2);
  uiText("回收员作战手册（触屏版）", px + 24, py + 30, 19, "#e9efea", 900);
  const rows = [
    ["左侧摇杆", "屏幕左下常显摇杆底座：按住左半区拖动＝移动，松开即停"],
    [
      "「射击」按钮",
      "按住开火；右半屏拖动可手动瞄准，不拖时自动锁定最近感染者",
    ],
    [
      "「拾取」按钮",
      "对准目标长按 2 秒＝拾取物资 / 破解中继器；松手或离开即中断；深圳图站入光圈自动撤离",
    ],
    ["「手雷」按钮", "扔雷清尸群；弹尽自动换弹，超载满与残血自动触发"],
    ["战术地图", "右上小图显示中继器、撤离点、队友与附近感染者"],
    ["爆炸物", "射击红色油桶与废弃车辆可引发连锁爆炸，借它清尸群"],
    ["警戒机制", "枪声与机密物资会引来大批增援；负重越满移速越慢"],
    ["撤离原则", "完成两处中继器后前往撤离点——活着带出去的物资才算你的"],
  ];
  const maxScroll = Math.max(0, rows.length * 52 + 20 - (ph - 110));
  uiHelpScroll = clamp(uiHelpScroll, 0, maxScroll);
  let y = py + 56 - uiHelpScroll;
  rows.forEach((r0) => {
    if (y > py + 46 && y < py + ph - 60) {
      uiText(r0[0], px + 24, y + 12, 12.5, "#6de2d2", 700);
      wrapLines(r0[1], pw - 150, 11, 400).forEach((ln, j) =>
        uiText(ln, px + 128, y + 12 + j * 15, 11, "#c8d4cd", 400),
      );
    }
    y += 52;
  });
  uiReg("helpScroll", px, py + 50, pw, ph - 110, () => {});
  uiBtn("helpClose", W / 2 - 70, py + ph - 46, 140, 40, "明白", {
    primary: true,
  });
}

/* —— 每帧 UI 入口 —— */
function drawUIScreen() {
  uiButtons = [];
  pressActive && (uiPressed = pressActive.btn);
  /* 拾取目标进度环（画在目标本体上，含完成百分比数字） */
  if (mode === "playing" && interactTarget && interactProgress > 0) {
    const need = crates.includes(interactTarget)
      ? 2
      : relays.includes(interactTarget)
        ? 2
        : interactTarget === extraction && activeMap().autoExtract
          ? 1.2
          : 2;
    const pct = Math.round(clamp(interactProgress / need, 0, 1) * 100);
    const sp = P(interactTarget.x, interactTarget.y, 10);
    ctx.fillStyle = "rgba(124,255,178,.14)";
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 52, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(9,16,18,.6)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 50, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#7cffb2";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(
      sp.x,
      sp.y,
      50,
      -Math.PI / 2,
      -Math.PI / 2 + TAU * clamp(interactProgress / need, 0, 1),
    );
    ctx.stroke();
    uiText(pct + "%", sp.x, sp.y, 16, "#7cffb2", 900, "center");
    uiText(
      interactTarget === extraction
        ? "撤离中…"
        : relays.includes(interactTarget)
          ? "破解中…"
          : "拾取中…",
      sp.x,
      sp.y + 22,
      10.5,
      "#7cffb2",
      700,
      "center",
    );
  }
  /* 重生信标（等待接回的队友） */
  if (mode === "playing" && respawnPt && companions.some((c) => c.waiting)) {
    const names = companions
      .filter((c) => c.waiting)
      .map((c) => c.name)
      .join("、");
    const sp = P(respawnPt.x, respawnPt.y, 6),
      br = 34 + Math.sin(time * 4) * 4;
    ctx.fillStyle = "rgba(255,138,80,.16)";
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, br, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,138,80,.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, br, 0, TAU);
    ctx.stroke();
    uiText(
      "重生信标 · 接回 " + names,
      sp.x,
      sp.y - 52,
      11,
      "#ff8a50",
      800,
      "center",
    );
    uiText("走近即可接回归队", sp.x, sp.y + 52, 9.5, "#ffcb9e", 600, "center");
  }
  /* 免伤护盾泡（玩家身上，剩余秒数） */
  if (mode === "playing" && player && player.shieldT > 0) {
    const sp = P(player.x, player.y, 12);
    ctx.strokeStyle = "rgba(114,228,238,.25)";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 30, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(114,228,238,.8)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 30, 0, TAU);
    ctx.stroke();
    uiText(
      Math.ceil(player.shieldT) + "s",
      sp.x,
      sp.y - 42,
      11,
      "#72e4ee",
      700,
      "center",
    );
  }
  /* 任务方向箭头（当前目标在屏幕外时，屏幕边缘指向 + 距离） */
  if (mode === "playing" && player) {
    const obj =
      respawnPt && companions.some((c) => c.waiting)
        ? respawnPt
        : currentObjective();
    if (obj) {
      const sp = P(obj.x, obj.y, 0);
      if (sp.x < -20 || sp.x > W + 20 || sp.y < -20 || sp.y > H + 20) {
        const a = Math.atan2(sp.y - H / 2, sp.x - W / 2),
          ex = W / 2 + Math.cos(a) * (Math.min(W, H) * 0.37),
          ey = H / 2 + Math.sin(a) * (Math.min(W, H) * 0.37);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(a);
        ctx.fillStyle =
          respawnPt && companions.some((c) => c.waiting)
            ? "#ff8a50"
            : "#ffcb72";
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-9, -10);
        ctx.lineTo(-9, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        uiText(
          Math.round(dist(obj, player)) + "m",
          ex,
          ey + 20,
          11,
          "#ffcb72",
          700,
          "center",
        );
      }
    }
  }
  uiFeed = uiFeed.filter((f) => Date.now() - f.t < 4200);
  if (uiNotice && Date.now() - uiNotice.t > 2600) uiNotice = null;
  if (mode === "menu") drawMenu();
  else if (mode === "briefing") drawBriefing();
  else if (mode === "playing" || mode === "paused") drawHUD(mode === "playing");
  if (mode === "paused") drawPauseModal();
  if (mode === "result") drawResultModal();
  if (uiHelp) drawHelpModal();
  if (uiBoard) drawBoardModal();
}

/* —— 行动排行榜（本机纪录） —— */
function drawBoardModal() {
  ctx.fillStyle = "rgba(5,10,12,.82)";
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(560, W * 0.94),
    ph = H - 20,
    px = W / 2 - pw / 2,
    py = 10;
  uiPanel(px, py, pw, ph, "#10191b", "#3a4a4c");
  ctx.fillStyle = "#ff6b35";
  ctx.fillRect(px + 1, py + 1, pw - 2, 2);
  uiText("行动排行榜 · 本机纪录", px + 24, py + 30, 19, "#e9efea", 900);
  const m = activeMap();
  function rows(list, px, py) {
    if (!list.length) {
      uiText("暂无纪录，快去创造第一条", px, py, 11, "#5d7a76", 400);
      return;
    }
    list.forEach((r, i) => {
      const medal = ["#ffcf82", "#cfd8dc", "#c98b5c"][i] || "#8d9c98";
      uiText(i + 1 + ". " + r.name, px, py + i * 24, 11.5, medal, 700);
      uiText(
        "⏱" + formatTime(r.t) + "  击杀 " + (r.k || 0) + "  回收 " + (r.s || 0),
        px + pw - 24,
        py + i * 24,
        10.5,
        "#c8d4cd",
        400,
        "right",
      );
    });
  }
  uiText(
    "速度榜 · " + m.full + "（撤离用时最短）",
    px + 24,
    py + 62,
    13,
    "#6de2d2",
    800,
  );
  rows(lbLoad("speed_" + selectedMap), px + 24, py + 88);
  uiText(
    "耐力榜 · 无尽尸潮（坚守最久）",
    px + 24,
    py + 216,
    13,
    "#ffcb72",
    800,
  );
  rows(lbLoad("endure"), px + 24, py + 242);
  uiText(
    "速度榜按地图分开纪录；耐力榜全图通用。纪录保存于本机。",
    px + 24,
    py + ph - 66,
    9.5,
    "#5d7a76",
    400,
  );
  uiBtn("boardClose", px + pw / 2 - 70, py + ph - 54, 140, 40, "关闭", {});
}

/* —— 触控路由（多点触控：摇杆 / 瞄准 / 按钮 / 滚动） —— */
function onTouchStart(x, y, id) {
  GameGlobal.__lastTouch =
    Math.round(x) + "," + Math.round(y) + (id !== undefined ? "#" + id : "");
  const b = uiHit(x, y);
  if (b) {
    pressActive = { tid: id, btn: b.id };
    if (mode === "briefing" || uiHelp) {
      uiPendingTap = { tid: id, btn: b, x0: x, y0: y };
    } else {
      if (b.fn) b.fn();
      if (b.id === "fire") mouse.down = true;
      if (b.id === "interact") mouse.interact = true;
    }
    return;
  }
  if (mode === "briefing") {
    scrollTouch = { tid: id, y0: y, s0: uiScroll, moved: 0, help: false };
    return;
  }
  if (uiHelp) {
    scrollTouch = { tid: id, y0: y, s0: uiHelpScroll, moved: 0, help: true };
    return;
  }
  if (mode === "playing") {
    initAudio();
    initBGM();
    if (x < W * 0.44 && joy.id === null) {
      joy.id = id;
      joy.bx = x;
      joy.by = y;
      joy.vecX = 0;
      joy.vecY = 0;
      joy.mag = 0;
    } else if (aim.id === null) {
      aim.id = id;
      aim.x = x;
      aim.y = y;
      mouse.x = x;
      mouse.y = y;
      mouse.down = true;
    }
  }
}
function onTouchMove(x, y, id) {
  if (id === joy.id) {
    let dx = x - joy.bx,
      dy = y - joy.by;
    const d = Math.hypot(dx, dy),
      mx = 52;
    if (d > mx) {
      dx = (dx / d) * mx;
      dy = (dy / d) * mx;
    }
    joy.vecX = dx / mx;
    joy.vecY = dy / mx;
    joy.mag = Math.min(d / mx, 1);
    return;
  }
  if (id === aim.id) {
    aim.x = x;
    aim.y = y;
    mouse.x = x;
    mouse.y = y;
    return;
  }
  if (scrollTouch && id === scrollTouch.tid) {
    const dy = y - scrollTouch.y0;
    scrollTouch.moved = Math.max(scrollTouch.moved, Math.abs(dy));
    if (scrollTouch.help) uiHelpScroll = scrollTouch.s0 - dy;
    else uiScroll = scrollTouch.s0 - dy;
    if (scrollTouch.moved > 10 && uiPendingTap) uiPendingTap = null;
    return;
  }
  if (uiPendingTap && id === uiPendingTap.tid) {
    if (Math.hypot(x - uiPendingTap.x0, y - uiPendingTap.y0) > 10)
      uiPendingTap = null;
  }
}
function onTouchEnd(x, y, id) {
  if (id === joy.id) {
    joy.id = null;
    joy.vecX = 0;
    joy.vecY = 0;
    joy.mag = 0;
  }
  if (id === aim.id) {
    aim.id = null;
    mouse.down = false;
  }
  if (pressActive && pressActive.tid === id) {
    if (pressActive.btn === "fire") mouse.down = false;
    if (pressActive.btn === "interact") mouse.interact = false;
    if (uiPressed === pressActive.btn) uiPressed = null;
    pressActive = null;
  }
  if (uiPendingTap && uiPendingTap.tid === id) {
    if (uiPendingTap.btn.fn) uiPendingTap.btn.fn();
    uiPendingTap = null;
  }
  if (scrollTouch && scrollTouch.tid === id) scrollTouch = null;
}
tt.onTouchStart((e) => {
  (e.changedTouches || []).forEach((t) =>
    onTouchStart(t.clientX, t.clientY, t.identifier),
  );
});
tt.onTouchMove((e) => {
  (e.changedTouches || []).forEach((t) =>
    onTouchMove(t.clientX, t.clientY, t.identifier),
  );
});
tt.onTouchEnd((e) => {
  (e.changedTouches || []).forEach((t) =>
    onTouchEnd(t.clientX, t.clientY, t.identifier),
  );
});
tt.onTouchCancel((e) => {
  (e.changedTouches || []).forEach((t) =>
    onTouchEnd(t.clientX, t.clientY, t.identifier),
  );
});

/* 退到后台自动暂停 */
GameGlobal.__autoPause = () => {
  if (mode === "playing") {
    mouse.down = false;
    mouse.interact = false;
    for (const k in keys) keys[k] = false;
    joy.id = null;
    joy.vecX = 0;
    joy.vecY = 0;
    joy.mag = 0;
    aim.id = null;
    togglePause(true);
  }
};

/* 调试钩子：供 IDE 控制台与自动化测试使用 */
GameGlobal.__ui = {
  get mode() {
    return mode;
  },
  get save() {
    return save;
  },
  get player() {
    return player;
  },
  get enemies() {
    return enemies.length;
  },
  get relayCount() {
    return relayCount;
  },
  get relays() {
    return relays;
  },
  get crates() {
    return crates;
  },
  get interactInfo() {
    return {
      t: interactTarget ? interactTarget.name : null,
      p: Math.round(interactProgress * 100) / 100,
    };
  },
  buttons: () => uiButtons,
  touchStart: onTouchStart,
  touchMove: onTouchMove,
  touchEnd: onTouchEnd,
};
