/* 抖音小游戏入口：平台垫片层（在游戏代码运行前，把浏览器 API 映射到 tt API） */
/* eslint-disable */
const __sys = tt.getSystemInfoSync();

/* 上屏画布：首次 tt.createCanvas() 即为屏幕画布 */
GameGlobal.__canvas = tt.createCanvas();

function __applySys(s) {
  GameGlobal.innerWidth = s.windowWidth;
  GameGlobal.innerHeight = s.windowHeight;
  GameGlobal.devicePixelRatio = s.pixelRatio || 1;
}
__applySys(__sys);

/* 浏览器 API 垫片 */
GameGlobal.matchMedia = function () {
  return {
    matches: false,
    media: "",
    addListener: function () {},
    removeListener: function () {},
    addEventListener: function () {},
    removeEventListener: function () {},
    dispatchEvent: function () {
      return false;
    },
  };
};
GameGlobal.localStorage = {
  getItem: function (k) {
    try {
      return tt.getStorageSync(k) || null;
    } catch (e) {
      return null;
    }
  },
  setItem: function (k, v) {
    try {
      tt.setStorageSync(k, String(v));
    } catch (e) {}
  },
  removeItem: function (k) {
    try {
      tt.removeStorageSync(k);
    } catch (e) {}
  },
  clear: function () {
    try {
      tt.clearStorageSync();
    } catch (e) {}
  },
};
GameGlobal.document = {
  createElement: function (tag) {
    if (tag === "canvas") return tt.createCanvas();
    return {
      style: {},
      classList: {
        add: function () {},
        remove: function () {},
        toggle: function () {},
      },
    };
  },
  createElementNS: function (ns, tag) {
    return this.createElement(tag);
  },
  addEventListener: function () {},
  removeEventListener: function () {},
  body: {
    classList: {
      add: function () {},
      remove: function () {},
      toggle: function () {},
    },
  },
  hidden: false,
  title: "",
};
GameGlobal.navigator = GameGlobal.navigator || { userAgent: "douyin-minigame" };
GameGlobal.location = GameGlobal.location || { href: "" };
GameGlobal.Image = GameGlobal.Image || tt.createImage; /* 备用 */

/* 窗口尺寸变化 */
if (tt.onWindowResize) {
  tt.onWindowResize(function () {
    __applySys(tt.getSystemInfoSync());
    if (GameGlobal.__resizeHook) GameGlobal.__resizeHook();
  });
}

/* 退到后台自动暂停 */
if (tt.onHide) {
  tt.onHide(function () {
    if (GameGlobal.__autoPause) GameGlobal.__autoPause();
    if (GameGlobal.__bgmPause) GameGlobal.__bgmPause();
  });
}

/* 回到前台恢复 BGM */
if (tt.onShow) {
  tt.onShow(function () {
    if (GameGlobal.__bgmResume) GameGlobal.__bgmResume();
  });
}

/* 启动游戏主逻辑 */
require("./src/main.js");
