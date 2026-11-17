// 生成《庖丁解牛：浏览器-服务器（B/S）架构》课程展示 PPT（20 页）
// 用法：npm install pptxgenjs react react-dom react-icons sharp
//       APPLY_THEME=<pptx 技能目录>/scripts/apply_theme.js node build_deck.js <输出.pptx>
// 截图素材在 assets/（由 demo 实际运行后截取）
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");
const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));

const ASSETS = path.join(__dirname, "assets");
const OUT = process.argv[2] || path.join(__dirname, "deck.pptx");
const APPLY_THEME = process.env.APPLY_THEME;

// ───────────── 主题：墨 + 朱（印章）+ 青 / 黛 / 赭 ─────────────
const THEME = {
  name: "Paoding Ink",
  headFontFace: "Microsoft YaHei",
  bodyFontFace: "Microsoft YaHei",
  colors: {
    dk1: "1F2328", lt1: "FFFFFF", dk2: "1B1F24", lt2: "F3F4F6",
    accent1: "C2412A", // 朱：强调、印章
    accent2: "1A7A70", // 青：浏览器 / 表示层 / B/S
    accent3: "3B4E7E", // 黛：服务器 / 业务层 / C/S
    accent4: "9C6210", // 赭：数据层
    accent5: "6B7280", // 灰：网络、说明文字
    accent6: "3F7A2A", // 绿：成功 / 正确
    hlink: "1A7A70", folHlink: "3B4E7E",
  },
};
const HEX = THEME.colors;
const CODE_FONT = "Consolas";
const MUTED_DARK = "AEB6C1";   // 深色背景上的次要文字
const VERMILION_LIGHT = "F07C62"; // 深色背景上的朱色
const LINE_GREY = "E5E7EB";
const CODE = { plain: "E6E8EB", kw: "FF9E80", str: "A5D6A7", key: "F2C46D", com: "8C96A3", teal: "7FD1C7", red: "FF8A73" };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "庖丁解牛：浏览器-服务器（B/S）架构";
pres.subject = "课程展示 · 选择一：课内主题深讲";
pres.author = "课程展示";
pres.company = "课程展示";
const C = pres.SchemeColor;
const SH = pres.ShapeType;
const COL = { browser: C.accent2, server: C.accent3, data: C.accent4, net: C.accent5, red: C.accent1, green: C.accent6 };
const COLHEX = { browser: HEX.accent2, server: HEX.accent3, data: HEX.accent4, net: HEX.accent5, red: HEX.accent1, green: HEX.accent6 };

const MX = 0.6, RX = 12.733, CW = RX - MX; // 内容区左右边界

// ───────────── 图标：react-icons(Lucide) → PNG ─────────────
const iconCache = {};
async function icon(name, hex) {
  const key = name + hex;
  if (!iconCache[key]) {
    if (!lu[name]) throw new Error("missing icon " + name);
    const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(lu[name], { color: "#" + hex, size: 256 }));
    const buf = await sharp(Buffer.from(svg)).resize(256, 256).png().toBuffer();
    iconCache[key] = "image/png;base64," + buf.toString("base64");
  }
  return iconCache[key];
}

// ───────────── 通用小工具 ─────────────
function runs(arr) {
  return arr.map((r) => (typeof r === "string" ? { text: r, options: { lang: "zh-CN" } } : { text: r.text, options: Object.assign({ lang: "zh-CN" }, r.options) }));
}
function T(slide, text, opts) {
  const o = Object.assign({ isTextBox: true, margin: 0, lang: "zh-CN", valign: "top", color: C.text1 }, opts);
  slide.addText(Array.isArray(text) ? runs(text) : text, o);
}
function PH(slide, name, text, extra) {
  slide.addText(Array.isArray(text) ? runs(text) : text, Object.assign({ placeholder: name, lang: "zh-CN", align: "left" }, extra));
}
const shadow = () => ({ type: "outer", color: "000000", opacity: 0.1, blur: 6, offset: 1.5, angle: 90 });
function card(slide, x, y, w, h, o = {}) {
  slide.addShape(SH.roundRect, {
    x, y, w, h, rectRadius: o.r ?? 0.12,
    fill: o.fill ?? { color: C.background1 },
    line: o.line ?? { color: LINE_GREY, width: 0.75 },
    shadow: o.shadow === false ? undefined : shadow(),
    objectName: o.name,
  });
}
function tint(color, t = 90) { return { color, transparency: t }; }
async function iconCircle(slide, name, x, y, d, bg, fgHex = "FFFFFF", scale = 0.54) {
  slide.addShape(SH.ellipse, { x, y, w: d, h: d, fill: { color: bg }, line: { type: "none" } });
  const s = d * scale;
  slide.addImage({ data: await icon(name, fgHex), x: x + (d - s) / 2, y: y + (d - s) / 2, w: s, h: s, altText: "装饰图标" });
}
async function iconOnly(slide, name, hex, x, y, s) {
  slide.addImage({ data: await icon(name, hex), x, y, w: s, h: s, altText: "装饰图标" });
}
function seal(slide, ch, x, y, s, fontSize) {
  slide.addText(ch, { x, y, w: s, h: s, shape: SH.roundRect, rectRadius: s * 0.14, fill: { color: C.accent1 }, line: { type: "none" },
    color: C.background1, bold: true, fontSize, align: "center", valign: "middle", margin: 0, lang: "zh-CN" });
}
function arrow(slide, x, y, w, h, o = {}) {
  const line = { color: o.color ?? C.accent5, width: o.width ?? 1.75 };
  if (o.dash) line.dashType = o.dash;
  if (o.back) line.beginArrowType = "triangle"; else if (o.none !== true) line.endArrowType = "triangle";
  if (o.both) { line.beginArrowType = "triangle"; line.endArrowType = "triangle"; }
  slide.addShape(SH.line, { x, y, w, h, line, flipV: !!o.flipV });
}
// 深色代码面板：lines = [[{t, c}], ...]
function codePanel(slide, x, y, w, h, lines, o = {}) {
  slide.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.1, fill: { color: o.fill ?? C.text2 }, line: { type: "none" }, objectName: o.name });
  let top = y + (o.padY ?? 0.16);
  if (o.title) {
    T(slide, o.title, { x: x + 0.25, y: top, w: w - 0.5, h: 0.3, fontSize: 12, color: MUTED_DARK });
    top += 0.38;
  }
  const arr = [];
  lines.forEach((line, i) => {
    const segs = line.length ? line : [{ t: " " }];
    segs.forEach((s, j) => arr.push({ text: s.t, options: { color: s.c || CODE.plain, bold: !!s.b, breakLine: j === segs.length - 1 && i < lines.length - 1 } }));
  });
  T(slide, arr, { x: x + 0.25, y: top, w: w - 0.5, h: y + h - top - 0.1, fontFace: CODE_FONT, fontSize: o.fontSize ?? 14, color: CODE.plain, lineSpacingMultiple: 1.05 });
}

// ───────────── 版式（Layouts） ─────────────
const FOOT_TEXT = "庖丁解牛 · 浏览器-服务器（B/S）架构";
function contentLayout(name, layoutTitle, ch) {
  pres.defineSlideMaster({
    title: name,
    background: { color: C.background1 },
    margin: [0.5, 0.6, 0.5, 0.6],
    objects: [
      { text: { text: ch, options: { x: MX, y: 0.47, w: 0.62, h: 0.62, shape: SH.roundRect, rectRadius: 0.09, fill: { color: C.accent1 },
        color: C.background1, fontSize: 22, bold: true, align: "center", valign: "middle", margin: 0, lang: "zh-CN" } } },
      { text: { text: FOOT_TEXT, options: { x: MX, y: 7.02, w: 6, h: 0.28, fontSize: 10, color: C.accent5, margin: 0, valign: "middle", lang: "zh-CN" } } },
      { placeholder: { options: { name: "title", type: "title", x: 1.42, y: 0.4, w: 11.31, h: 0.78, fontSize: 36, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "msg", type: "body", x: 1.42, y: 1.18, w: 11.31, h: 0.48, fontSize: 18, color: C.accent5, valign: "top", align: "left", margin: 0, bullet: false }, text: "" } },
    ],
    slideNumber: { x: 12.13, y: 7.02, w: 0.6, h: 0.28, fontSize: 10, color: C.accent5, align: "right" },
  });
}
contentLayout("INTRO", "开场", "引");
contentLayout("EXPLAIN", "解释", "释");
contentLayout("EXAMPLE", "例子", "例");
contentLayout("COMPARE", "对比", "比");
contentLayout("SUMMARY", "总结", "结");
pres.defineSlideMaster({
  title: "COVER",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.5, w: 7.0, h: 2.2, fontSize: 60, bold: true, color: C.background1, valign: "top", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "sub", type: "body", x: 0.8, y: 3.85, w: 7.0, h: 0.5, fontSize: 20, color: MUTED_DARK, valign: "top", align: "left", margin: 0, bullet: false }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CLOSING",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.2, w: 6.0, h: 1.05, fontSize: 54, bold: true, color: C.background1, valign: "top", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "sub", type: "body", x: 0.8, y: 2.35, w: 6.0, h: 0.5, fontSize: 22, color: MUTED_DARK, valign: "top", align: "left", margin: 0, bullet: false }, text: "" } },
  ],
});

let currentSection = null;
function newSlide(layout, section) {
  if (section !== currentSection) { pres.addSection({ title: section }); currentSection = section; }
  return pres.addSlide({ masterName: layout, sectionTitle: section });
}
function header(slide, title, msg) {
  PH(slide, "title", title);
  PH(slide, "msg", msg);
}

async function build() {
  // ════════════════ 1 封面 ════════════════
  {
    const s = newSlide("COVER", "开场");
    T(s, "课程展示 ｜ 选择一 · 课内主题“庖丁解牛”", { x: 0.8, y: 1.0, w: 7, h: 0.36, fontSize: 14, color: MUTED_DARK });
    PH(s, "title", [
      { text: "庖丁解牛", options: { fontSize: 60, breakLine: true } },
      { text: "浏览器-服务器（B/S）架构", options: { fontSize: 36 } },
    ]);
    PH(s, "sub", "从一次“查成绩”说起，把 B/S 架构讲透");
    const items = [["释", "解释"], ["例", "例子"], ["比", "对比"]];
    items.forEach(([ch, label], i) => {
      const x = 0.8 + i * 1.75;
      seal(s, ch, x, 4.75, 0.55, 20);
      T(s, label, { x: x + 0.7, y: 4.75, w: 0.9, h: 0.55, fontSize: 18, color: C.background1, valign: "middle" });
    });
    T(s, "汇报人：____________", { x: 0.8, y: 6.3, w: 5, h: 0.4, fontSize: 14, color: MUTED_DARK });

    // 右侧：顺着“关节”下刀的结构图
    const cx = [8.45, 10.3, 12.15], cy = 3.0, d = 1.0;
    const nodes = [["LuGlobe", COL.browser, "浏览器", "呈现"], ["LuServer", COL.server, "服务器", "决定"], ["LuDatabase", COL.data, "数据库", "存储"]];
    for (let i = 0; i < 3; i++) {
      s.addShape(SH.ellipse, { x: cx[i] - d / 2 - 0.06, y: cy - d / 2 - 0.06, w: d + 0.12, h: d + 0.12, fill: { color: C.background1, transparency: 88 }, line: { type: "none" } });
      await iconCircle(s, nodes[i][0], cx[i] - d / 2, cy - d / 2, d, nodes[i][1]);
      T(s, nodes[i][2], { x: cx[i] - 0.8, y: cy + 0.68, w: 1.6, h: 0.4, fontSize: 16, bold: true, color: C.background1, align: "center" });
      T(s, nodes[i][3], { x: cx[i] - 0.8, y: cy + 1.06, w: 1.6, h: 0.3, fontSize: 12, color: MUTED_DARK, align: "center" });
    }
    const joints = ["HTTP", "SQL"];
    for (let i = 0; i < 2; i++) {
      const x1 = cx[i] + d / 2 + 0.12, x2 = cx[i + 1] - d / 2 - 0.12, mid = (cx[i] + cx[i + 1]) / 2;
      arrow(s, x1, cy - 0.13, x2 - x1, 0, { color: MUTED_DARK, width: 1.5 });
      arrow(s, x1, cy + 0.13, x2 - x1, 0, { color: MUTED_DARK, width: 1.5, back: true });
      s.addShape(SH.line, { x: mid, y: 1.95, w: 0, h: 2.55, line: { color: VERMILION_LIGHT, width: 1.5, dashType: "dash" } });
      T(s, joints[i], { x: mid - 0.6, y: 1.5, w: 1.2, h: 0.4, fontSize: 16, bold: true, color: VERMILION_LIGHT, align: "center" });
    }
    T(s, "顺着“关节”下刀：一次请求 = 浏览器 → HTTP → 服务器 → SQL → 数据库", { x: 7.85, y: 4.85, w: 4.9, h: 0.6, fontSize: 12, color: MUTED_DARK });
    s.addNotes("大家好，我今天分享的主题是“浏览器-服务器架构”，也就是常说的 B/S 架构。我选的是“选择一”：从课内挑一个主题，用庖丁解牛的方法把它讲透。庖丁解牛的诀窍是顺着牛的关节下刀——对 B/S 架构来说，关节就是右图这两刀：HTTP 和 SQL。一次请求从浏览器出发，经 HTTP 到达服务器，再经 SQL 到达数据库。今天按“解释、例子、对比”三步来讲，中间还会现场演示我自己写的一个迷你教务系统。");
  }

  // ════════════════ 2 路线图 ════════════════
  {
    const s = newSlide("INTRO", "开场");
    header(s, "分享路线：三刀解开 B/S", "“依乎天理，批大郤，导大窾，因其固然。”——先看清结构，再顺着关节下刀");
    const cols = [
      ["释", "解释", "依乎天理 · 看清结构", ["B/S 是什么：一句话讲清", "三层架构：看 · 想 · 记", "分工：呈现 vs 决定", "HTTP：共同的语言", "Cookie + Session：记住你"], "第 4–8 页"],
      ["例", "例子", "批郤导窾 · 顺着关节走", ["一次“查成绩”的 8 站旅程", "DEMO：迷你教务系统", "代码解剖：请求穿过三层", "安全：SQL 注入的教训", "抢课为什么崩、怎么扛"], "第 9–14 页"],
      ["比", "对比", "游刃有余 · 选对架构", ["横向：B/S vs C/S 八个维度", "选型：什么场景选什么", "纵向：B/S 三十年演进", "融合：两种架构的边界"], "第 15–18 页"],
    ];
    const w = (CW - 0.7) / 3;
    cols.forEach(([ch, name, sub, items, pages], i) => {
      const x = MX + i * (w + 0.35), y = 1.95, h = 4.75;
      card(s, x, y, w, h, { name: "路线-" + name });
      seal(s, ch, x + 0.35, y + 0.35, 0.8, 28);
      T(s, name, { x: x + 1.35, y: y + 0.33, w: w - 1.6, h: 0.48, fontSize: 24, bold: true });
      T(s, sub, { x: x + 1.35, y: y + 0.82, w: w - 1.6, h: 0.32, fontSize: 14, color: C.accent5 });
      T(s, items.map((t, k) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: k < items.length - 1, paraSpaceAfter: 9 } })),
        { x: x + 0.35, y: y + 1.45, w: w - 0.5, h: 2.6, fontSize: 16 });
      T(s, pages, { x: x + 0.35, y: y + h - 0.6, w: w - 0.7, h: 0.3, fontSize: 12, color: C.accent1, bold: true });
    });
    s.addNotes("我的分享分三部分，对应作业要求的“解释、例子、对比”，也正好对应庖丁解牛的三个阶段。第一部分“依乎天理”：先看清 B/S 架构由哪几部分组成、靠什么协议沟通。第二部分“批郤导窾”：顺着一次真实的“查成绩”请求，一刀一刀解剖每个环节，包括我的 DEMO、安全问题和抢课高并发。第三部分“游刃有余”：把 B/S 和 C/S 横向比、把 B/S 自己三十年的发展纵向比，最后看两者的融合趋势。");
  }

  // ════════════════ 3 场景 ════════════════
  {
    const s = newSlide("INTRO", "开场");
    header(s, "从一个场景说起：选课日 8:00", "全校两万名同学同时打开教务系统——这一刻，藏着 B/S 架构的全部秘密");
    // 左侧深色面板
    s.addShape(SH.roundRect, { x: MX, y: 1.95, w: 3.85, h: 4.8, rectRadius: 0.14, fill: { color: C.text2 }, line: { type: "none" } });
    await iconOnly(s, "LuAlarmClock", VERMILION_LIGHT, MX + 0.35, 2.3, 0.55);
    T(s, "08:00", { x: MX + 0.35, y: 2.95, w: 3.3, h: 1.0, fontSize: 66, bold: true, color: C.background1 });
    T(s, "选课系统准时开放", { x: MX + 0.35, y: 3.95, w: 3.3, h: 0.4, fontSize: 18, color: MUTED_DARK });
    const steps = ["打开浏览器", "输入教务系统网址", "登录 → 查成绩 → 抢课"];
    T(s, steps.map((t, k) => ({ text: t, options: { bullet: { code: "2192", indent: 18 }, breakLine: k < steps.length - 1, paraSpaceAfter: 6 } })),
      { x: MX + 0.35, y: 4.65, w: 3.3, h: 1.4, fontSize: 16, color: C.background1 });
    // 右侧四个问题
    const qs = [
      ["释", "为什么不用装任何软件，打开网页就能用？", "→ 第 4 页：浏览器是“通用客户端”"],
      ["例", "点下“查询”的一瞬间，到底发生了什么？", "→ 第 9 页：跟着一个请求走完 8 站"],
      ["例", "为什么一到抢课，系统就卡、就崩？", "→ 第 13 页：压力全压在服务器上"],
      ["比", "那为什么有的软件，偏要你装客户端？", "→ 第 15 页：B/S 与 C/S 各有所长"],
    ];
    const gx = 4.8, gw = (RX - gx - 0.3) / 2, gh = (4.8 - 0.3) / 2;
    qs.forEach(([ch, q, hint], i) => {
      const x = gx + (i % 2) * (gw + 0.3), y = 1.95 + Math.floor(i / 2) * (gh + 0.3);
      card(s, x, y, gw, gh, { name: "问题" + (i + 1) });
      seal(s, ch, x + 0.3, y + 0.3, 0.46, 15);
      T(s, "问题 " + (i + 1), { x: x + 0.9, y: y + 0.3, w: 1.5, h: 0.46, fontSize: 14, color: C.accent5, valign: "middle" });
      T(s, q, { x: x + 0.3, y: y + 0.92, w: gw - 0.6, h: 0.75, fontSize: 18, bold: true });
      T(s, hint, { x: x + 0.3, y: y + gh - 0.5, w: gw - 0.6, h: 0.3, fontSize: 13, color: C.accent1 });
    });
    s.addNotes("先请大家回想一个场景：选课日早上八点，全校两万名同学同时打开教务系统。有几个问题值得想一想：第一，我们从没安装过“教务系统”这个软件，为什么打开浏览器就能用？第二，点下“查询成绩”的一瞬间，背后发生了什么？第三，为什么一到抢课，系统就卡、甚至崩溃？第四，既然网页这么方便，为什么游戏、剪辑软件还偏要我们装客户端？这四个问题，就是今天要回答的，右下角标出了答案在第几页。");
  }

  // ════════════════ 4 定义 ════════════════
  {
    const s = newSlide("EXPLAIN", "一、解释");
    header(s, "B/S 架构是什么", "一句话：用浏览器当“通用客户端”，把业务逻辑和数据集中到服务器上");
    card(s, MX, 1.95, 5.55, 1.45, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
    T(s, [
      { text: "B/S（Browser / Server，浏览器 / 服务器）架构：", options: { bold: true, color: C.accent1 } },
      { text: "用户通过浏览器访问系统；界面由服务器“下发”，主要的业务处理和数据存储都在服务器端完成。" },
    ], { x: MX + 0.3, y: 2.1, w: 4.95, h: 1.2, fontSize: 17, valign: "middle", lineSpacingMultiple: 1.1 });
    const rows = [
      ["LuGlobe", COL.browser, "浏览器 = 通用客户端", "Chrome、Edge、Safari 人人都有，不必为每个系统单独装软件"],
      ["LuServer", COL.server, "服务器 = 集中处理", "计算、存储、权限都在服务器：一处更新，处处生效"],
      ["LuArrowLeftRight", COL.red, "HTTP(S) = 共同语言", "浏览器“问”、服务器“答”，双方按同一套协议对话"],
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = 3.65 + i * 1.03;
      await iconCircle(s, rows[i][0], MX, y, 0.7, rows[i][1]);
      T(s, rows[i][2], { x: MX + 0.9, y: y - 0.02, w: 4.65, h: 0.38, fontSize: 18, bold: true });
      T(s, rows[i][3], { x: MX + 0.9, y: y + 0.38, w: 4.65, h: 0.55, fontSize: 14, color: C.accent5 });
    }
    // 右侧结构图
    const dev = [["LuLaptop", "电脑"], ["LuSmartphone", "手机"], ["LuTablet", "平板"]];
    const dy = [2.0, 2.92, 3.84], dw = 1.7, dh = 0.72, dx = 6.65;
    for (let i = 0; i < 3; i++) {
      card(s, dx, dy[i], dw, dh, { r: 0.1 });
      await iconOnly(s, dev[i][0], COLHEX.browser, dx + 0.17, dy[i] + 0.17, 0.38);
      T(s, dev[i][1], { x: dx + 0.68, y: dy[i] + 0.08, w: 0.95, h: 0.32, fontSize: 15, bold: true });
      T(s, "浏览器", { x: dx + 0.68, y: dy[i] + 0.4, w: 0.95, h: 0.25, fontSize: 11, color: C.accent5 });
    }
    const cyc = 3.28, nd = 0.9;
    const nodes = [["LuCloud", COL.net, "互联网", 8.85], ["LuServer", COL.server, "Web / 应用服务器", 10.3], ["LuDatabase", COL.data, "数据库", 11.75]];
    // 设备 → 互联网
    for (let i = 0; i < 3; i++) {
      const y0 = dy[i] + dh / 2, x0 = dx + dw + 0.05, x1 = 8.85 - 0.05;
      if (Math.abs(y0 - cyc) < 0.01) arrow(s, x0, y0, x1 - x0, 0);
      else if (y0 < cyc) arrow(s, x0, y0, x1 - x0, cyc - y0 - 0.12);
      else arrow(s, x0, cyc + 0.12, x1 - x0, y0 - cyc - 0.12, { flipV: true });
    }
    for (let i = 0; i < nodes.length; i++) {
      const [ic, col, label, x] = nodes[i];
      await iconCircle(s, ic, x, cyc - nd / 2, nd, col);
      T(s, label, { x: x - 0.3, y: cyc + nd / 2 + 0.08, w: nd + 0.6, h: 0.32, fontSize: 12, color: C.text1, align: "center", bold: true });
      if (i < nodes.length - 1) arrow(s, x + nd + 0.04, cyc, 10.3 - 8.85 - nd - 0.08, 0, { both: true });
    }
    // 关键认识
    s.addShape(SH.roundRect, { x: 6.65, y: 4.85, w: RX - 6.65, h: 1.85, rectRadius: 0.12, fill: tint(C.accent1, 90), line: { type: "none" } });
    await iconOnly(s, "LuLightbulb", HEX.accent1, 6.9, 5.08, 0.4);
    T(s, "关键认识", { x: 7.4, y: 5.06, w: 3, h: 0.42, fontSize: 17, bold: true, color: C.accent1, valign: "middle" });
    T(s, "B/S 其实是 C/S（客户端/服务器）的一种特殊形态：它把五花八门的专用客户端，统一成了人人都有的浏览器——所以也叫“瘦客户端”架构。",
      { x: 6.9, y: 5.55, w: RX - 6.9 - 0.25, h: 1.05, fontSize: 15, lineSpacingMultiple: 1.05 });
    s.addNotes("先给定义：B/S 架构，就是用户通过浏览器访问系统，界面由服务器下发，业务处理和数据存储都集中在服务器端。抓住三个关键词：浏览器是通用客户端，人人都有，所以不用为每个系统装软件；服务器集中处理，所以一处更新、所有人立刻生效；两者之间用 HTTP 协议对话。右边是结构图：电脑、手机、平板上的浏览器，通过互联网访问同一台服务器，服务器再读写数据库。有个容易忽略的点：B/S 并不和 C/S 完全对立，它本身就是 C/S 的一种特殊形态——只是客户端被统一成了浏览器。");
  }

  // ════════════════ 5 三层架构 ════════════════
  {
    const s = newSlide("EXPLAIN", "一、解释");
    header(s, "三层架构：各管一摊", "浏览器负责“看”，应用服务器负责“想”，数据库负责“记”——请求自上而下，响应自下而上");
    const colX = { layer: MX, duty: 3.55, tech: 6.75, ex: 9.4 };
    [["层次", colX.layer + 0.25], ["职责", colX.duty], ["常见技术", colX.tech], ["“查成绩”时它在做什么", colX.ex]].forEach(([t, x]) =>
      T(s, t, { x, y: 1.88, w: 3, h: 0.3, fontSize: 12, bold: true, color: C.accent5 }));
    const bands = [
      ["LuMonitorSmartphone", COL.browser, "表示层", "浏览器端", "好比：取餐窗口",
        "展示界面、接收点击和输入，把操作变成 HTTP 请求", "HTML · CSS · JS\nVue、React 框架",
        "显示登录框和成绩表；点“查询”时发出 GET /api/scores"],
      ["LuServer", COL.server, "业务逻辑层", "应用服务器", "好比：后厨",
        "处理请求：验证身份、执行业务规则、组织数据", "Java · Python · Node.js\nNginx、Tomcat",
        "凭 Cookie 认出你 → 只查你本人的成绩 → 计算绩点"],
      ["LuDatabase", COL.data, "数据层", "数据库服务器", "好比：仓库",
        "持久保存数据，提供高效的增、删、改、查", "MySQL · Oracle · SQLite\nRedis 缓存",
        "执行 SQL：从成绩表取出学号 2023001 的 7 条记录"],
    ];
    for (let i = 0; i < bands.length; i++) {
      const [ic, col, name, where, analog, duty, tech, ex] = bands[i];
      const y = 2.25 + i * 1.52, h = 1.37;
      s.addShape(SH.roundRect, { x: MX, y, w: CW, h, rectRadius: 0.12, fill: tint(col, 90), line: { type: "none" }, objectName: name });
      await iconCircle(s, ic, MX + 0.25, y + 0.28, 0.8, col);
      T(s, name, { x: MX + 1.25, y: y + 0.18, w: 1.7, h: 0.45, fontSize: 20, bold: true, color: col });
      T(s, [{ text: where, options: { breakLine: true } }, { text: analog, options: { fontSize: 12, color: C.accent5 } }],
        { x: MX + 1.25, y: y + 0.66, w: 1.7, h: 0.6, fontSize: 14 });
      T(s, duty, { x: colX.duty, y: y + 0.2, w: 2.95, h: 1.0, fontSize: 15, valign: "middle" });
      T(s, tech, { x: colX.tech, y: y + 0.2, w: 2.5, h: 1.0, fontSize: 14, color: col, bold: true, valign: "middle", lineSpacingMultiple: 1.1 });
      T(s, ex, { x: colX.ex, y: y + 0.2, w: RX - colX.ex - 0.2, h: 1.0, fontSize: 15, valign: "middle" });
    }
    s.addNotes("B/S 系统内部通常分成三层。最上面是表示层，在浏览器里运行，用 HTML、CSS、JavaScript 写成，负责“看”：显示页面、接收你的操作。中间是业务逻辑层，在服务器上运行，可以用 Java、Python 等语言写，负责“想”：判断你是谁、你能做什么、怎么计算。最下面是数据层，也就是数据库，负责“记”：把成绩、课程这些数据长期保存。用食堂打个比方：表示层是取餐窗口，业务层是后厨，数据层是仓库。查成绩时，请求从上往下一层层传，结果再从下往上一层层返回。");
  }

  // ════════════════ 6 分工 ════════════════
  {
    const s = newSlide("EXPLAIN", "一、解释");
    header(s, "分工：浏览器“呈现”，服务器“决定”", "红线：浏览器里的一切都可能被用户改动，关键检查必须放在服务器上");
    const w = 5.55, y = 1.95, h = 3.65;
    const sides = [
      [MX, "LuMonitor", COL.browser, "浏览器（客户端）", ["解析 HTML、CSS、JS，把页面“画”出来", "响应点击、输入，局部刷新页面", "做“友好提示”式检查（如学号格式）", "保存少量状态：Cookie、LocalStorage"], ["HTML 骨架", "CSS 外衣", "JS 动作"]],
      [RX - w, "LuServer", COL.server, "服务器（服务端）", ["接收请求，按“方法 + 路径”分发处理", "验证身份与权限：你是谁？能看什么？", "执行规则：算绩点、查冲突、扣名额", "读写数据库，生成响应（HTML / JSON）"], ["认人", "授权", "计算", "存取"]],
    ];
    for (const [x, ic, col, title, items, chips] of sides) {
      card(s, x, y, w, h, { name: title });
      await iconCircle(s, ic, x + 0.3, y + 0.3, 0.62, col);
      T(s, title, { x: x + 1.1, y: y + 0.3, w: w - 1.4, h: 0.62, fontSize: 20, bold: true, color: col, valign: "middle" });
      T(s, items.map((t, k) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: k < items.length - 1, paraSpaceAfter: 8 } })),
        { x: x + 0.3, y: y + 1.12, w: w - 0.55, h: 1.75, fontSize: 16 });
      chips.forEach((c, k) => {
        const cw = 1.15;
        s.addText(c, { x: x + 0.3 + k * (cw + 0.15), y: y + h - 0.6, w: cw, h: 0.36, shape: SH.roundRect, rectRadius: 0.08, fill: tint(col, 85),
          line: { type: "none" }, color: col, bold: true, fontSize: 14, align: "center", valign: "middle", margin: 0, lang: "zh-CN" });
      });
    }
    // 信任边界
    const mid = (MX + w + RX - w) / 2;
    s.addShape(SH.line, { x: mid, y: y + 0.05, w: 0, h: h - 0.1, line: { color: C.accent1, width: 2, dashType: "dash" } });
    s.addText("信任边界", { x: mid - 0.24, y: y + h / 2 - 0.78, w: 0.48, h: 1.56, shape: SH.roundRect, rectRadius: 0.08, fill: { color: C.accent1 },
      line: { type: "none" }, color: C.background1, bold: true, fontSize: 15, align: "center", valign: "middle", vert: "eaVert", margin: 0, lang: "zh-CN" });
    // 反例
    s.addShape(SH.roundRect, { x: MX, y: 5.85, w: CW, h: 0.9, rectRadius: 0.12, fill: tint(C.accent1, 90), line: { type: "none" } });
    await iconOnly(s, "LuTriangleAlert", HEX.accent1, MX + 0.3, 6.1, 0.42);
    T(s, [{ text: "反例：", options: { bold: true, color: C.accent1 } },
      { text: "前端用 JS 限制“最多选 5 门课”，但懂行的同学按 F12 改一行代码就能绕过——所以服务器必须再检查一遍。" }],
      { x: MX + 0.9, y: 5.85, w: CW - 1.1, h: 0.9, fontSize: 16, valign: "middle" });
    s.addNotes("知道了三层，再看浏览器和服务器怎么分工。浏览器负责“呈现”：把 HTML、CSS、JS 解析出来画成页面，处理你的点击和输入。服务器负责“决定”：你是谁、能不能看、该返回什么。中间这条红线叫信任边界：浏览器在用户手里，里面的代码和数据都能被改。比如前端限制最多选 5 门课，但按 F12 改一行 JS 就能绕过。所以前端检查只是为了体验好，真正算数的检查必须在服务器上再做一遍。");
  }

  // ════════════════ 7 HTTP 报文 ════════════════
  {
    const s = newSlide("EXPLAIN", "一、解释");
    header(s, "HTTP：浏览器与服务器的共同语言", "一问一答：请求 = 请求行 + 头部 + 正文；响应 = 状态行 + 头部 + 正文（来自 DEMO 真实抓包）");
    const pw = (CW - 0.3) / 2;
    const K = (k, v) => [{ t: k, c: CODE.key }, { t: ": " + v }];
    codePanel(s, MX, 1.95, pw, 3.15, [
      [{ t: "GET", c: CODE.kw, b: true }, { t: " /api/scores " }, { t: "HTTP/1.1", c: CODE.com }],
      K("Host", "localhost:8000"),
      K("Connection", "keep-alive"),
      K("Accept", "*/*"),
      K("User-Agent", "Mozilla/5.0 … Chrome/153.0"),
      K("Referer", "http://localhost:8000/"),
      [{ t: "Cookie", c: CODE.key }, { t: ": " }, { t: "SESSIONID=52fa40b9…", c: CODE.teal, b: true }],
      [{ t: "（空行：头部结束；GET 请求没有正文）", c: CODE.com }],
    ], { title: "请求 Request · 浏览器 → 服务器", name: "请求报文" });
    codePanel(s, MX + pw + 0.3, 1.95, pw, 3.15, [
      [{ t: "HTTP/1.1 ", c: CODE.com }, { t: "200 OK", c: CODE.kw, b: true }],
      K("Server", "SimpleHTTP/0.6 Python/3.13"),
      K("Content-Type", "application/json; charset=utf-8"),
      K("Content-Length", "590"),
      K("Cache-Control", "no-store"),
      [],
      [{ t: '{"id": "2023001", "courses": [', c: CODE.str }],
      [{ t: '  {"course": "高等数学（上）", "score": 92},', c: CODE.str }],
      [{ t: '  …], "credits": 23.0, "gpa": 3.84}', c: CODE.str }],
    ], { title: "响应 Response · 服务器 → 浏览器", name: "响应报文" });
    // 图例
    const legend = [[CODE.kw, "起始行（方法 / 状态码）"], [CODE.key, "头部字段"], [CODE.teal, "浏览器自动携带的 Cookie"], [CODE.str, "正文（JSON 数据）"]];
    const lws = [2.75, 1.45, 3.0, 2.3];
    let lx = MX;
    legend.forEach(([c, t], k) => {
      s.addShape(SH.roundRect, { x: lx, y: 5.24, w: 0.2, h: 0.2, rectRadius: 0.04, fill: { color: c }, line: { color: HEX.dk2, width: 0.5 } });
      T(s, t, { x: lx + 0.28, y: 5.19, w: lws[k] - 0.3, h: 0.3, fontSize: 12, color: C.accent5, valign: "middle" });
      lx += lws[k];
    });
    // 方法 & 状态码
    const bw = pw, by = 5.65, bh = 1.1;
    card(s, MX, by, bw, bh, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
    T(s, "常用方法", { x: MX + 0.25, y: by, w: 1.3, h: bh, fontSize: 16, bold: true, valign: "middle" });
    T(s, [
      { text: "GET ", options: { bold: true, color: C.accent2, fontFace: CODE_FONT } }, { text: "取数据　　" },
      { text: "POST ", options: { bold: true, color: C.accent3, fontFace: CODE_FONT } }, { text: "提交数据", options: { breakLine: true } },
      { text: "PUT ", options: { bold: true, color: C.accent4, fontFace: CODE_FONT } }, { text: "修改　　　" },
      { text: "DELETE ", options: { bold: true, color: C.accent1, fontFace: CODE_FONT } }, { text: "删除" },
    ], { x: MX + 1.65, y: by, w: bw - 1.8, h: bh, fontSize: 15, valign: "middle", lineSpacingMultiple: 1.15 });
    const sx = MX + pw + 0.3;
    card(s, sx, by, bw, bh, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
    T(s, "状态码速记", { x: sx + 0.25, y: by, w: 1.4, h: bh, fontSize: 16, bold: true, valign: "middle" });
    T(s, [
      { text: "2xx ", options: { bold: true, color: C.accent6 } }, { text: "成功　　　" },
      { text: "3xx ", options: { bold: true, color: C.accent4 } }, { text: "重定向", options: { breakLine: true } },
      { text: "4xx ", options: { bold: true, color: C.accent1 } }, { text: "客户端的锅　" },
      { text: "5xx ", options: { bold: true, color: C.accent1 } }, { text: "服务器的锅" },
    ], { x: sx + 1.75, y: by, w: bw - 1.9, h: bh, fontSize: 15, valign: "middle", lineSpacingMultiple: 1.15 });
    s.addNotes("浏览器和服务器之间说的语言叫 HTTP，它是一问一答的：浏览器发请求，服务器回响应。左边是我从 DEMO 里真实抓到的请求：第一行是请求行，写着方法 GET、路径 /api/scores 和协议版本；下面是请求头，注意最后这个 Cookie，它是浏览器自动带上的，下一页讲它的作用。右边是响应：第一行状态行 200 OK 表示成功；Content-Type 说明正文是 JSON；空行之后就是正文——成绩数据。下面两个速记：方法最常用 GET 和 POST；状态码记四类：2 开头成功，3 开头重定向，4 开头是客户端的锅，比如 404 找不到、401 没登录；5 开头是服务器的锅，比如抢课时常见的 502、503。");
  }

  // ════════════════ 8 Cookie + Session ════════════════
  {
    const s = newSlide("EXPLAIN", "一、解释");
    header(s, "无状态的 HTTP 怎么记住你", "答案是 Cookie + Session：服务器发一张“号码牌”，浏览器之后每次自动出示");
    const bx = 1.75, sx = 7.15, top = 1.95;
    for (const [x, ic, col, label] of [[bx, "LuMonitor", COL.browser, "浏览器"], [sx, "LuServer", COL.server, "服务器"]]) {
      s.addShape(SH.roundRect, { x: x - 1.0, y: top, w: 2.0, h: 0.6, rectRadius: 0.1, fill: { color: col }, line: { type: "none" } });
      await iconOnly(s, ic, "FFFFFF", x - 0.72, top + 0.14, 0.32);
      T(s, label, { x: x - 0.3, y: top, w: 1.2, h: 0.6, fontSize: 16, bold: true, color: C.background1, valign: "middle" });
      s.addShape(SH.line, { x, y: top + 0.6, w: 0, h: 4.15, line: { color: "C4C9D1", width: 1.25, dashType: "dash" } });
    }
    const msgs = [
      [3.1, false, [{ text: "① POST /api/login　", options: { bold: true } }, { text: "提交学号 + 密码" }], null],
      [4.0, true, [{ text: "② 200 OK　", options: { bold: true } }, { text: "Set-Cookie: SESSIONID=52fa…", options: { color: C.accent1, bold: true } }], "服务器在会话表记下：52fa… → 2023001"],
      [4.95, false, [{ text: "③ GET /api/scores　", options: { bold: true } }, { text: "Cookie: SESSIONID=52fa…", options: { color: C.accent2, bold: true } }], "浏览器自动附带，不用 JS 操心"],
      [5.85, true, [{ text: "④ 200 OK　", options: { bold: true } }, { text: "返回张三的成绩（JSON）" }], null],
    ];
    for (const [y, back, label, note] of msgs) {
      arrow(s, bx + 0.05, y, sx - bx - 0.1, 0, { color: back ? C.accent3 : C.accent2, width: 2, back });
      T(s, label, { x: bx + 0.2, y: y - 0.42, w: sx - bx - 0.4, h: 0.38, fontSize: 14, valign: "bottom" });
      if (note) T(s, note, { x: bx + 0.2, y: y + 0.06, w: sx - bx - 0.4, h: 0.3, fontSize: 12, color: C.accent5, align: back ? "right" : "left" });
    }
    // 右侧：会话表 + 类比 + 安全
    const rx = 8.75, rw = RX - rx;
    codePanel(s, rx, top, rw, 1.55, [
      [{ t: "SESSIONID      → 学号", c: CODE.com }],
      [{ t: "52fa40b9…", c: CODE.teal }, { t: "  →  " }, { t: "2023001", c: CODE.key }],
      [{ t: "9c1e77d0…", c: CODE.teal }, { t: "  →  " }, { t: "2023002", c: CODE.key }],
    ], { title: "服务器内存里的“会话表”（Session）", name: "会话表" });
    card(s, rx, 3.75, rw, 1.85, { fill: tint(C.accent4, 90), line: { type: "none" }, shadow: false });
    await iconOnly(s, "LuTicket", HEX.accent4, rx + 0.25, 3.95, 0.4);
    T(s, "打个比方", { x: rx + 0.75, y: 3.93, w: 2.5, h: 0.42, fontSize: 16, bold: true, color: C.accent4, valign: "middle" });
    T(s, "餐厅点完餐给你一个号码牌，后厨凭号码送餐。号码牌 = Cookie（在你手里），订单本 = Session（在后厨）。",
      { x: rx + 0.25, y: 4.42, w: rw - 0.45, h: 1.1, fontSize: 14, lineSpacingMultiple: 1.05 });
    await iconOnly(s, "LuShieldCheck", HEX.accent6, rx, 5.88, 0.36);
    T(s, [{ text: "DEMO 的 Cookie 带 HttpOnly：", options: { bold: true } }, { text: "JS 读不到，恶意脚本偷不走" }],
      { x: rx + 0.48, y: 5.82, w: rw - 0.48, h: 0.75, fontSize: 13, color: C.text1 });
    s.addNotes("HTTP 有个特点叫“无状态”：服务器处理完一个请求就忘了，下一个请求来时，它并不知道你刚登录过。那系统怎么记住你？靠 Cookie 加 Session。看这张时序图：第一步，浏览器提交学号密码；第二步，服务器验证通过，生成一个随机会话号，记在自己的会话表里，并通过 Set-Cookie 把会话号发给浏览器；第三步，之后浏览器每次请求都会自动带上这个 Cookie；第四步，服务器拿会话号一查表，就知道你是 2023001，返回你的成绩。打个比方：Cookie 是你手里的号码牌，Session 是后厨的订单本。");
  }

  // ════════════════ 9 8 站旅程 ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "一次请求的 8 站旅程", "从敲下网址到看到成绩，浏览器、网络、服务器接力完成——任何一站慢了，页面就慢");
    const A = { b: ["浏览器", COL.browser, COLHEX.browser], n: ["网络", COL.net, COLHEX.net], s: ["服务器", COL.server, COLHEX.server] };
    const steps = [
      ["b", "LuMousePointerClick", "输入网址", "拆解网址：协议 https、域名、路径"],
      ["n", "LuBookOpen", "DNS 解析", "把域名翻译成 IP 地址，像查通讯录"],
      ["n", "LuHandshake", "建立连接", "TCP 三次握手；HTTPS 再做 TLS 加密握手"],
      ["b", "LuSend", "发送请求", "GET /scores，自动带上 Cookie"],
      ["s", "LuServerCog", "服务器处理", "认人 → 查数据库 → 算绩点 → 拼装响应"],
      ["n", "LuInbox", "返回响应", "200 OK + HTML / JSON 沿原路返回"],
      ["b", "LuPaintbrush", "解析渲染", "HTML 建 DOM 树，套上 CSS，布局绘制"],
      ["b", "LuLayers", "加载子资源", "CSS、JS、图片接着请求，连接可复用"],
    ];
    const cw = (CW - 3 * 0.4) / 4, ch = 2.0, y1 = 1.95, y2 = 4.4;
    const pos = (i) => (i < 4 ? [MX + i * (cw + 0.4), y1] : [MX + (7 - i) * (cw + 0.4), y2]);
    for (let i = 0; i < steps.length; i++) {
      const [a, ic, title, desc] = steps[i];
      const [x, y] = pos(i);
      card(s, x, y, cw, ch, { name: "第" + (i + 1) + "站" });
      s.addText(String(i + 1), { x: x + 0.2, y: y + 0.2, w: 0.48, h: 0.48, shape: SH.ellipse, fill: { color: A[a][1] }, line: { type: "none" },
        color: C.background1, bold: true, fontSize: 16, align: "center", valign: "middle", margin: 0 });
      T(s, A[a][0], { x: x + 0.8, y: y + 0.2, w: 1.2, h: 0.48, fontSize: 12, bold: true, color: A[a][1], valign: "middle" });
      await iconOnly(s, ic, A[a][2], x + cw - 0.6, y + 0.24, 0.4);
      T(s, title, { x: x + 0.2, y: y + 0.82, w: cw - 0.4, h: 0.4, fontSize: 17, bold: true });
      T(s, desc, { x: x + 0.2, y: y + 1.24, w: cw - 0.35, h: 0.7, fontSize: 14, color: C.accent5 });
    }
    for (let i = 0; i < 3; i++) arrow(s, MX + (i + 1) * cw + i * 0.4 + 0.06, y1 + ch / 2, 0.28, 0, { color: C.accent1, width: 2 });
    for (let i = 0; i < 3; i++) arrow(s, MX + (i + 1) * cw + i * 0.4 + 0.06, y2 + ch / 2, 0.28, 0, { color: C.accent1, width: 2, back: true });
    const lastX = MX + 3 * (cw + 0.4) + cw / 2;
    arrow(s, lastX, y1 + ch + 0.06, 0, y2 - y1 - ch - 0.12, { color: C.accent1, width: 2 });
    // 图例 + 数据来源
    let lx = MX;
    for (const k of ["b", "n", "s"]) {
      s.addShape(SH.ellipse, { x: lx, y: 6.56, w: 0.18, h: 0.18, fill: { color: A[k][1] }, line: { type: "none" } });
      T(s, A[k][0], { x: lx + 0.25, y: 6.5, w: 0.8, h: 0.3, fontSize: 12, color: C.accent5, valign: "middle" });
      lx += 1.05;
    }
    T(s, "真实网页往往要发几十个请求（HTTP Archive《Web Almanac 2024》：桌面网页中位数约 71 个）",
      { x: 3.9, y: 6.5, w: RX - 3.9, h: 0.3, fontSize: 12, color: C.accent5, valign: "middle", align: "right" });
    s.addNotes("现在顺着一次“查成绩”请求，走一遍完整的旅程，一共 8 站。1，浏览器先把网址拆开，弄清协议、域名和路径；2，通过 DNS 把域名翻译成 IP 地址，就像查通讯录；3，和服务器建立 TCP 连接，HTTPS 还要做加密握手；4，发出 HTTP 请求，Cookie 自动带上；5，服务器处理：认人、查库、算绩点；6，响应沿原路返回；7，浏览器解析 HTML、套上 CSS、绘制出表格；8，继续加载 CSS、JS、图片等子资源。颜色代表谁在干活：青色是浏览器，灰色是网络，蓝色是服务器。真实网站一个页面平均要发七十个左右请求，所以任何一站慢了，页面都会慢。");
  }

  // ════════════════ 10 DEMO ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "DEMO：迷你教务系统", "只用 Python 标准库写成，可现场运行：电脑、手机打开同一个网址就能用");
    const iw = 7.45, ih = iw * 1238 / 2240;
    s.addShape(SH.rect, { x: MX - 0.03, y: 1.95 - 0.03, w: iw + 0.06, h: ih + 0.06, fill: { color: C.background1 }, line: { color: "D1D5DB", width: 0.75 }, shadow: shadow() });
    s.addImage({ path: path.join(ASSETS, "demo-scores.png"), x: MX, y: 1.95, w: iw, h: ih, altText: "DEMO 电脑端截图：成绩表与本页发出的 HTTP 请求列表" });
    T(s, "电脑浏览器：左为成绩表；右为“教学面板”，实时列出本页发出的 6 个 HTTP 请求",
      { x: MX, y: 1.95 + ih + 0.15, w: iw, h: 0.5, fontSize: 12, color: C.accent5 });
    // 手机
    const fx = 8.35, fy = 1.95, fw = 2.05, imw = 1.89, imh = imw * 1836 / 1170;
    s.addShape(SH.roundRect, { x: fx, y: fy, w: fw, h: imh + 0.42, rectRadius: 0.22, fill: { color: C.text2 }, line: { type: "none" }, shadow: shadow() });
    s.addImage({ path: path.join(ASSETS, "demo-mobile-crop.png"), x: fx + (fw - imw) / 2, y: fy + 0.2, w: imw, h: imh, altText: "DEMO 手机端截图：同一网址的成绩页面" });
    T(s, "手机：同一网址，免安装", { x: fx - 0.2, y: fy + imh + 0.5, w: fw + 0.4, h: 0.3, fontSize: 12, color: C.accent5, align: "center" });
    // 指标
    const stats = [["0", "第三方依赖"], ["1", "条命令启动"], ["3", "层结构一一对应"]];
    stats.forEach(([n, l], i) => {
      const y = 1.95 + i * 1.22;
      T(s, n, { x: 10.85, y, w: 1.88, h: 0.72, fontSize: 44, bold: true, color: C.accent1 });
      T(s, l, { x: 10.85, y: y + 0.72, w: 1.88, h: 0.32, fontSize: 13, color: C.text1 });
    });
    codePanel(s, fx, 5.95, RX - fx, 0.8, [
      [{ t: "$ ", c: CODE.com }, { t: "python server.py", c: CODE.plain, b: true }, { t: "   # 启动服务器", c: CODE.com }],
      [{ t: "→ 浏览器打开 ", c: CODE.com }, { t: "http://localhost:8000", c: CODE.teal }],
    ], { fontSize: 13, padY: 0.12, name: "运行命令" });
    s.addNotes("光说不练假把式。我用 Python 标准库写了一个迷你教务系统，不需要安装任何第三方包。它的文件正好对应三层架构：web 文件夹里的 HTML、CSS、JS 是表示层；server.py 是业务逻辑层；scores.db 是数据层。现场演示：运行 python server.py，浏览器打开 localhost:8000，登录、点查询成绩，右边的教学面板会实时列出页面发出的每一个 HTTP 请求——相当于把 F12 的 Network 面板搬到了页面上。手机连上同一个 Wi-Fi，输入电脑的局域网地址也能直接用——这就是 B/S 最大的优点：零安装、跨平台。");
  }

  // ════════════════ 11 代码解剖 ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "代码解剖：请求穿过三层", "前端 3 行发请求，后端几行做判断，数据库 1 句 SQL 取数据——结果再原路返回");
    const rows = [
      [1.95, 1.3, "LuMonitorSmartphone", COL.browser, "表示层", "web/app.js", [
        [{ t: "// 用户点击“查询成绩”按钮后：", c: CODE.com }],
        [{ t: "const res = await " }, { t: "fetch", c: CODE.kw }, { t: "(" }, { t: "'/api/scores'", c: CODE.str }, { t: ");" }, { t: "  // 发请求", c: CODE.com }],
        [{ t: "const data = await res.json();" }, { t: "          // 读 JSON", c: CODE.com }],
        [{ t: "renderScores(data);" }, { t: "                     // 画表格", c: CODE.com }],
      ], "在浏览器里运行。fetch 发出 GET /api/scores，Cookie 由浏览器自动附带。"],
      [3.45, 1.95, "LuServer", COL.server, "业务逻辑层", "server.py", [
        [{ t: "def ", c: CODE.kw }, { t: "api_scores(self):" }, { t: "        # （节选）", c: CODE.com }],
        [{ t: "    sid = self.current_user()" }, { t: "   # 凭 Cookie 认人", c: CODE.com }],
        [{ t: "    if not ", c: CODE.kw }, { t: "sid:" }, { t: "                 # 没登录？", c: CODE.com }],
        [{ t: "        return ", c: CODE.kw }, { t: "self.send_json(" }, { t: "401", c: CODE.key }, { t: ", …)" }],
        [{ t: "    rows = query(SQL, (sid,))" }, { t: "   # 只查自己的", c: CODE.com }],
        [{ t: "    gpa = sum(...) / credits" }, { t: "    # 算加权绩点", c: CODE.com }],
        [{ t: "    self.send_json(" }, { t: "200", c: CODE.key }, { t: ", {…})" }, { t: "    # 打包 JSON", c: CODE.com }],
      ], "在服务器上运行。先认人、再授权：只能查自己的成绩；然后计算加权绩点，打包成 JSON 返回。"],
      [5.6, 1.15, "LuDatabase", COL.data, "数据层", "scores.db", [
        [{ t: "SELECT ", c: CODE.kw }, { t: "course, credit, score " }, { t: "FROM ", c: CODE.kw }, { t: "scores" }],
        [{ t: "WHERE ", c: CODE.kw }, { t: "student_id = " }, { t: "?", c: CODE.teal, b: true }, { t: ";" }, { t: "   -- ? 处安全地填入 2023001", c: CODE.com }],
        [{ t: "-- 结果：7 行记录 → 高等数学（上） 5 学分 92 分 …", c: CODE.com }],
      ], "在数据库里执行。? 是占位符：用户输入只当“数据”、不当“代码”——这正是防 SQL 注入的关键。"],
    ];
    const lw = 2.05, codeX = MX + lw + 0.2, codeW = 6.5, noteX = codeX + codeW + 0.25;
    for (let i = 0; i < rows.length; i++) {
      const [y, h, ic, col, name, file, code, note] = rows[i];
      s.addShape(SH.roundRect, { x: MX, y, w: lw, h, rectRadius: 0.12, fill: tint(col, 88), line: { type: "none" } });
      await iconCircle(s, ic, MX + 0.15, y + 0.15, 0.5, col);
      T(s, name, { x: MX + 0.75, y: y + 0.15, w: lw - 0.8, h: 0.5, fontSize: 15, bold: true, color: col, valign: "middle" });
      T(s, file, { x: MX + 0.15, y: y + 0.75, w: lw - 0.3, h: 0.3, fontSize: 12, color: C.accent5, fontFace: CODE_FONT });
      codePanel(s, codeX, y, codeW, h, code, { fontSize: 13, padY: 0.12, name: name + "代码" });
      T(s, note, { x: noteX, y, w: RX - noteX, h, fontSize: 14, valign: "middle" });
      if (i < rows.length - 1) arrow(s, MX + lw / 2, y + h + 0.02, 0, rows[i + 1][0] - y - h - 0.04, { color: C.accent1, width: 2 });
    }
    s.addNotes("再把 DEMO 的代码拆开，看一个查成绩请求怎么穿过三层。第一层在浏览器：用 fetch 发出 GET /api/scores 请求，拿到 JSON 后画成表格，只要三行。第二层在服务器：先凭 Cookie 认出你是谁，没登录直接返回 401；登录了就只查你自己的成绩，再算出绩点，打包成 JSON 返回。第三层是数据库：一句 SQL，问号的位置会安全地填入你的学号。结果再沿原路返回：数据库给服务器，服务器给浏览器。");
  }

  // ════════════════ 12 安全 ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "安全：一行代码之差", "B/S 系统直接暴露在网络上——永远不要相信浏览器传来的数据");
    const w = (CW - 0.3) / 2, y = 1.95, h = 3.45;
    const sides = [
      [MX, "LuCircleX", HEX.accent1, C.accent1, "危险写法：把输入拼进 SQL", [
        [{ t: "# 用户输入的学号 sid 直接拼接进 SQL", c: CODE.com }],
        [{ t: "sql = (" }, { t: "\"SELECT * FROM scores \"", c: CODE.str }],
        [{ t: "       " }, { t: "f\"WHERE student_id = '{sid}'\"", c: CODE.str }, { t: ")" }],
      ], [
        [{ t: "SELECT * FROM scores", c: CODE.plain }],
        [{ t: "WHERE student_id = '" }, { t: "' OR '1'='1", c: CODE.red, b: true }, { t: "'" }],
      ], "条件恒为真：全班成绩一览无余"],
      [MX + w + 0.3, "LuCircleCheck", HEX.accent6, C.accent6, "正确写法：参数化查询", [
        [{ t: "# ? 是占位符：输入只当“数据”，不当“代码”", c: CODE.com }],
        [{ t: "query(" }, { t: "\"SELECT * FROM scores \"", c: CODE.str }],
        [{ t: "      " }, { t: "\"WHERE student_id = ?\"", c: CODE.str }, { t: ", (sid,))" }],
      ], [
        [{ t: "-- 整串输入被当成一个“学号”去匹配", c: CODE.com }],
        [{ t: "student_id = " }, { t: "\"' OR '1'='1\"", c: CODE.str, b: true }],
      ], "查无此人：返回 0 条记录（DEMO 全部采用此写法）"],
    ];
    for (const [x, ic, hex, col, title, code1, code2, result] of sides) {
      card(s, x, y, w, h, { name: title });
      await iconOnly(s, ic, hex, x + 0.25, y + 0.22, 0.42);
      T(s, title, { x: x + 0.8, y: y + 0.2, w: w - 1.0, h: 0.46, fontSize: 18, bold: true, color: col, valign: "middle" });
      codePanel(s, x + 0.25, y + 0.8, w - 0.5, 0.95, code1, { fontSize: 13, padY: 0.1 });
      T(s, [{ text: "攻击者在学号框输入：" }, { text: "' OR '1'='1", options: { fontFace: CODE_FONT, bold: true, color: C.accent1 } }],
        { x: x + 0.25, y: y + 1.85, w: w - 0.5, h: 0.35, fontSize: 14, valign: "middle" });
      codePanel(s, x + 0.25, y + 2.25, w - 0.5, 0.7, code2, { fontSize: 13, padY: 0.08 });
      T(s, result, { x: x + 0.25, y: y + 3.0, w: w - 0.5, h: 0.38, fontSize: 15, bold: true, color: col, valign: "middle" });
    }
    const ps = [
      ["LuShieldCheck", "服务器端校验", "前端检查为体验，后端检查才算数"],
      ["LuLock", "全站 HTTPS", "成绩、密码在路上不被偷看和篡改"],
      ["LuCookie", "Cookie 加 HttpOnly", "恶意脚本（XSS）偷不走你的会话"],
    ];
    const pw = (CW - 0.6) / 3;
    for (let i = 0; i < ps.length; i++) {
      const x = MX + i * (pw + 0.3), py = 5.65, ph = 1.1;
      card(s, x, py, pw, ph, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
      await iconCircle(s, ps[i][0], x + 0.22, py + 0.25, 0.6, C.accent3);
      T(s, ps[i][1], { x: x + 1.0, y: py + 0.14, w: pw - 1.15, h: 0.38, fontSize: 16, bold: true });
      T(s, ps[i][2], { x: x + 1.0, y: py + 0.52, w: pw - 1.15, h: 0.5, fontSize: 14, color: C.accent5 });
    }
    s.addNotes("B/S 系统的服务器直接暴露在网络上，任何人都能给它发请求，所以安全特别重要。看一个经典例子：SQL 注入。左边的写法把用户输入直接拼进 SQL，如果有人在学号框输入“单引号 OR 1=1”，拼出来的 SQL 条件永远为真，全班成绩都被查出来了。右边是正确写法：参数化查询，用问号占位，数据库把整串输入当成一个普通学号去匹配，结果查无此人。我的 DEMO 里所有 SQL 都是这样写的。总结三条原则：服务器端一定要校验；全站使用 HTTPS；Cookie 加上 HttpOnly，防止被恶意脚本偷走。");
  }

  // ════════════════ 13 抢课 ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "抢课为什么会崩", "B/S 的“阿喀琉斯之踵”：客户端轻了，所有人的请求都压到服务器上");
    const blocks = [
      ["20,000 人", C.text1, "8:00 同时涌入选课系统"],
      ["≈ 20,000 次/秒", C.accent1, "高峰请求：每人每秒刷新约 1 次"],
      ["4,000 次/秒", C.accent3, "处理能力：2 台服务器 × 2,000（假设）"],
    ];
    blocks.forEach(([n, col, l], i) => {
      const y = 1.95 + i * 1.1;
      T(s, n, { x: MX, y, w: 4.3, h: 0.62, fontSize: 32, bold: true, color: col, valign: "middle" });
      T(s, l, { x: MX, y: y + 0.62, w: 4.3, h: 0.32, fontSize: 14, color: C.accent5 });
    });
    s.addShape(SH.roundRect, { x: MX, y: 5.35, w: 4.2, h: 1.4, rectRadius: 0.12, fill: { color: C.accent1 }, line: { type: "none" } });
    T(s, "5 倍超载", { x: MX + 0.3, y: 5.47, w: 3.6, h: 0.6, fontSize: 30, bold: true, color: C.background1, valign: "middle" });
    T(s, "→ 排队、超时、报 502 / 503", { x: MX + 0.3, y: 6.1, w: 3.75, h: 0.5, fontSize: 15, color: C.background1, valign: "middle" });
    const times = ["7:56", "7:57", "7:58", "7:59", "8:00", "8:01", "8:02", "8:03", "8:04", "8:05", "8:06", "8:07", "8:08"];
    const reqs = [300, 600, 1500, 6000, 20000, 17000, 12000, 8000, 5500, 3800, 2600, 1800, 1200];
    s.addChart([
      { type: pres.ChartType.area, data: [{ name: "每秒请求数（模拟）", labels: times, values: reqs }], options: { chartColors: [HEX.accent1], chartColorsOpacity: 60 } },
      { type: pres.ChartType.line, data: [{ name: "处理能力上限 4,000 次/秒", labels: times, values: times.map(() => 4000) }], options: { chartColors: [HEX.dk1], lineSize: 2.5, lineDataSymbol: "none" } },
    ], {
      x: 5.15, y: 1.95, w: RX - 5.15, h: 4.8,
      showTitle: true, title: "选课日早高峰 · 每秒请求数（模拟数据）", titleFontSize: 14, titleColor: HEX.dk1, titleFontFace: "+mn-lt",
      showLegend: true, legendPos: "b", legendFontSize: 12, legendFontFace: "+mn-lt", legendColor: HEX.dk1,
      catAxisLabelColor: HEX.accent5, valAxisLabelColor: HEX.accent5, catAxisLabelFontSize: 12, valAxisLabelFontSize: 12,
      catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", valAxisLabelFormatCode: "#,##0",
      valGridLine: { color: LINE_GREY, size: 0.75 }, catGridLine: { style: "none" },
      valAxisMinVal: 0, valAxisMaxVal: 22000, valAxisMajorUnit: 4000,
    });
    s.addNotes("回到开头的问题：为什么一抢课就崩？做个估算。假设全校两万人八点同时涌入，每人每秒刷新一次，高峰就是每秒两万个请求；而学校可能只有两台服务器，每台每秒处理两千个，总共四千。需求是能力的五倍！右边是模拟的流量曲线：平时很低，八点整瞬间冲到峰值，超出黑线的部分只能排队或被拒绝，于是页面转圈、报 502、503。根源在于 B/S 的特点：客户端很轻，计算都集中在服务器。注意这些数字是为了说明问题做的假设，不是某个学校的真实数据。");
  }

  // ════════════════ 14 扛住洪峰 ════════════════
  {
    const s = newSlide("EXAMPLE", "二、例子");
    header(s, "扛住洪峰的四件装备", "思路就像食堂应对饭点：分流、备餐、就近、排队");
    const nodes = [
      ["LuUsers", COL.browser, "浏览器", "2 万名同学"],
      ["LuGlobe", COL.browser, "CDN", "静态资源就近取"],
      ["LuSplit", COL.server, "负载均衡", "把请求分给多台"],
      ["LuServer", COL.server, "应用服务器 ×N", "可随时加机器"],
      ["LuZap", COL.data, "缓存 Redis", "热点数据放内存"],
      ["LuDatabase", COL.data, "数据库", "主库写、从库读"],
    ];
    const nw = 1.7, gap = (CW - 6 * nw) / 5, d = 0.8, cy = 2.42;
    for (let i = 0; i < nodes.length; i++) {
      const x = MX + i * (nw + gap), c = x + nw / 2;
      await iconCircle(s, nodes[i][0], c - d / 2, cy - d / 2, d, nodes[i][1]);
      T(s, nodes[i][2], { x, y: cy + 0.5, w: nw, h: 0.35, fontSize: 15, bold: true, align: "center" });
      T(s, nodes[i][3], { x, y: cy + 0.85, w: nw, h: 0.3, fontSize: 12, color: C.accent5, align: "center" });
      if (i < nodes.length - 1) {
        const x1 = c + d / 2 + 0.08, x2 = c + nw + gap - d / 2 - 0.08;
        arrow(s, x1, cy, x2 - x1, 0, { color: C.accent5, width: 1.75 });
      }
    }
    const cards = [
      ["LuSplit", "负载均衡", "多开窗口，引导员分流", "Nginx 把请求均匀分给多台服务器，一台挂了还有别的"],
      ["LuZap", "缓存", "热门套餐提前备好", "课程余量等热点数据放进内存，少查数据库"],
      ["LuGlobe", "CDN", "在各个宿舍区开分店", "图片、CSS、JS 就近获取，主站只管核心请求"],
      ["LuTicket", "排队限流", "取号排队，按号叫餐", "选课请求先进队列、按顺序处理，超出能力的请稍候"],
    ];
    const cw = (CW - 0.9) / 4, cy2 = 4.0, chh = 2.75;
    for (let i = 0; i < cards.length; i++) {
      const x = MX + i * (cw + 0.3);
      card(s, x, cy2, cw, chh, { name: cards[i][1] });
      await iconCircle(s, cards[i][0], x + 0.25, cy2 + 0.25, 0.55, C.accent1);
      T(s, cards[i][1], { x: x + 0.95, y: cy2 + 0.25, w: cw - 1.1, h: 0.55, fontSize: 18, bold: true, valign: "middle" });
      T(s, "食堂版", { x: x + 0.25, y: cy2 + 0.98, w: cw - 0.45, h: 0.26, fontSize: 12, bold: true, color: C.accent1 });
      T(s, cards[i][2], { x: x + 0.25, y: cy2 + 1.24, w: cw - 0.4, h: 0.32, fontSize: 14 });
      T(s, "技术版", { x: x + 0.25, y: cy2 + 1.68, w: cw - 0.45, h: 0.26, fontSize: 12, bold: true, color: C.accent3 });
      T(s, cards[i][3], { x: x + 0.25, y: cy2 + 1.94, w: cw - 0.4, h: 0.78, fontSize: 14 });
    }
    s.addNotes("那怎么扛住洪峰？大型 B/S 系统有四件标准装备，可以用食堂应对饭点来理解。第一，负载均衡：多开几个窗口，引导员把人分过去，对应 Nginx 把请求分给多台服务器。第二，缓存：热门套餐提前打好，对应把课程余量这类热点数据放进内存。第三，CDN：在各个宿舍区开分店，图片、脚本这些静态资源就近获取。第四，排队限流：取号排队，选课请求先进队列按顺序处理。12306、电商大促这样的超大系统，用的也是这套骨架，只是规模大得多。");
  }

  // ════════════════ 15 B/S vs C/S ════════════════
  {
    const s = newSlide("COMPARE", "三、对比");
    header(s, "横向对比：B/S vs C/S", "C/S 是“每个系统一个专用客户端”，B/S 是“一个浏览器走天下”");
    const TB = "E3F1EF", TC = "E8EBF3";
    const data = [
      ["客户端", "通用浏览器，打开网址即用", "专用软件，需下载安装", "B"],
      ["升级维护", "只改服务器，用户刷新即是新版", "每台电脑都要更新，版本难统一", "B"],
      ["跨平台", "电脑、手机、平板都能用", "需为不同系统分别开发", "B"],
      ["性能体验", "受网络和浏览器限制", "充分利用本机算力，交互流畅", "C"],
      ["离线能力", "一般离不开网络", "可离线工作，数据存在本地", "C"],
      ["硬件调用", "受浏览器“沙箱”限制", "可深度调用显卡、外设", "C"],
      ["服务器压力", "计算集中在服务器，压力大", "客户端分担计算，压力小", "C"],
      ["安全重点", "服务器在公网，重点防攻击", "客户端可能被破解、篡改", "-"],
    ];
    const border = (c) => [{ type: "none" }, { type: "none" }, { pt: 1, color: c }, { type: "none" }];
    const rows = [[
      { text: "对比维度", options: { bold: true, fill: { color: HEX.lt2 }, color: HEX.dk1 } },
      { text: "B/S　浏览器 / 服务器", options: { bold: true, fill: { color: HEX.accent2 }, color: "FFFFFF" } },
      { text: "C/S　客户端 / 服务器", options: { bold: true, fill: { color: HEX.accent3 }, color: "FFFFFF" } },
    ]];
    for (const [dim, b, c, win] of data) {
      rows.push([
        { text: dim, options: { bold: true, color: HEX.dk1, border: border(LINE_GREY) } },
        { text: b, options: { fill: { color: win === "B" ? TB : "FFFFFF" }, color: HEX.dk1, bold: win === "B", border: border(LINE_GREY) } },
        { text: c, options: { fill: { color: win === "C" ? TC : "FFFFFF" }, color: HEX.dk1, bold: win === "C", border: border(LINE_GREY) } },
      ]);
    }
    s.addTable(rows, { x: MX, y: 1.95, w: CW, colW: [2.133, 5.0, 5.0], rowH: [0.55, ...data.map(() => 0.5)], fontSize: 15, valign: "middle",
      margin: [0.04, 0.15, 0.04, 0.15] });
    s.addShape(SH.rect, { x: MX, y: 6.6, w: 0.22, h: 0.18, fill: { color: TB }, line: { type: "none" } });
    s.addShape(SH.rect, { x: MX + 0.27, y: 6.6, w: 0.22, h: 0.18, fill: { color: TC }, line: { type: "none" } });
    T(s, "底色 + 加粗 = 该维度上更占优的一方", { x: MX + 0.6, y: 6.54, w: 6, h: 0.3, fontSize: 12, color: C.accent5, valign: "middle" });
    s.addNotes("第三部分，对比。先横向比较 B/S 和 C/S。C/S 是客户端/服务器架构，每个系统都要装一个专用客户端，比如 QQ、大型网游。从表里看，B/S 赢在前三项：不用安装、升级只改服务器、天然跨平台；C/S 赢在中间四项：性能好、能离线、能深度调用硬件、服务器压力小。安全方面各有侧重：B/S 要重点保护公网上的服务器，C/S 要防止客户端被破解。所以两者没有绝对的好坏，只有适不适合。");
  }

  // ════════════════ 16 选型 ════════════════
  {
    const s = newSlide("COMPARE", "三、对比");
    header(s, "怎么选：没有最好，只有最合适", "看三件事：用户在哪、更新多勤、对性能和离线的要求多高");
    const w = (CW - 0.3) / 2, y = 1.95, h = 3.7;
    const sides = [
      [MX, COL.browser, COLHEX.browser, "选 B/S，当……", [
        ["LuUsers", "用户多而分散，设备五花八门"], ["LuRefreshCw", "需求变化快，需要频繁更新"],
        ["LuSearch", "以信息查询、表单填报为主"], ["LuMonitorSmartphone", "希望“打开即用”，零安装"]],
        "例：教务系统 · OA 办公 · 电商网站 · 在线文档"],
      [MX + w + 0.3, COL.server, COLHEX.server, "选 C/S，当……", [
        ["LuGamepad2", "需要高性能图形、实时交互"], ["LuWifiOff", "需要离线工作或处理大量本地数据"],
        ["LuCpu", "要深度调用显卡、外设等硬件"], ["LuGauge", "对响应速度和体验要求极致"]],
        "例：大型网游 · 视频剪辑 · CAD / BIM 建模 · 交易终端"],
    ];
    for (const [x, col, hex, title, items, ex] of sides) {
      s.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.14, fill: tint(col, 91), line: { type: "none" }, objectName: title });
      T(s, title, { x: x + 0.35, y: y + 0.25, w: w - 0.7, h: 0.5, fontSize: 22, bold: true, color: col, valign: "middle" });
      for (let k = 0; k < items.length; k++) {
        const iy = y + 0.95 + k * 0.6;
        await iconCircle(s, items[k][0], x + 0.35, iy, 0.44, col, "FFFFFF", 0.56);
        T(s, items[k][1], { x: x + 0.95, y: iy, w: w - 1.2, h: 0.44, fontSize: 16, valign: "middle" });
      }
      T(s, ex, { x: x + 0.35, y: y + h - 0.45, w: w - 0.6, h: 0.32, fontSize: 14, bold: true, color: col });
    }
    card(s, MX, 5.95, CW, 0.8, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
    await iconOnly(s, "LuArrowLeftRight", HEX.accent1, MX + 0.3, 6.15, 0.4);
    T(s, [{ text: "同一产品，两种形态：", options: { bold: true, color: C.accent1 } },
      { text: "网盘、音乐、视频会议……很多产品同时提供网页版和客户端——网页版即开即用，客户端功能更全、性能更好。" }],
      { x: MX + 0.9, y: 5.95, w: CW - 1.1, h: 0.8, fontSize: 15, valign: "middle" });
    s.addNotes("那具体怎么选？看三件事。如果用户多而分散、设备五花八门，需求变化快、需要频繁更新，主要是查询和填表，希望打开就用，就选 B/S，比如教务系统、办公 OA、电商、在线文档。如果需要高性能图形和实时交互、需要离线或处理大量本地数据、要深度调用硬件，或者对体验要求极致，就选 C/S，比如大型网游、视频剪辑、CAD 和 BIM 建模、证券交易终端。现实中很多产品两种形态都有：网盘、音乐、视频会议都有网页版和客户端，用户按需选择。");
  }

  // ════════════════ 17 时间轴 ════════════════
  {
    const s = newSlide("COMPARE", "三、对比");
    header(s, "纵向对比：B/S 三十年", "网页从只能“看”，到能“算”、能“画”——浏览器的能力边界一直在外扩");
    const ev = [
      ["1991", "万维网诞生", "第一个网站上线\n网页只能“看”"],
      ["1993", "Mosaic + CGI", "图文并茂的浏览器\n服务器动态生成网页"],
      ["1995", "JavaScript · PHP", "网页能“动”\n后端能“算”"],
      ["2005", "AJAX", "不刷新也能更新\nGmail、谷歌地图"],
      ["2008", "Chrome V8", "JS 大幅提速\n复杂网页应用成为可能"],
      ["2014", "HTML5 定稿", "原生音视频、画布\n告别 Flash 插件"],
      ["2015", "HTTP/2", "一条连接并发多个请求\n加载更快"],
      ["2017", "WebAssembly", "浏览器里跑接近\n原生速度的程序"],
      ["2022", "HTTP/3", "基于 QUIC\n弱网、移动网络更稳"],
    ];
    const axisY = 4.15, x0 = 1.9, x1 = RX - 1.3, step = (x1 - x0) / (ev.length - 1), lw = 2.25;
    s.addShape(SH.line, { x: MX + 0.1, y: axisY, w: CW - 0.2, h: 0, line: { color: "C4C9D1", width: 2.5 } });
    ev.forEach(([yr, title, desc], i) => {
      const cx = x0 + i * step, above = i % 2 === 0;
      s.addShape(SH.ellipse, { x: cx - 0.15, y: axisY - 0.15, w: 0.3, h: 0.3, fill: { color: C.accent1 }, line: { color: C.background1, width: 2 } });
      if (above) {
        s.addShape(SH.line, { x: cx, y: 3.45, w: 0, h: axisY - 0.18 - 3.45, line: { color: "C4C9D1", width: 1 } });
        T(s, yr, { x: cx - lw / 2, y: 1.95, w: lw, h: 0.45, fontSize: 22, bold: true, color: C.accent1, align: "center" });
        T(s, title, { x: cx - lw / 2, y: 2.4, w: lw, h: 0.36, fontSize: 16, bold: true, align: "center" });
        T(s, desc, { x: cx - lw / 2, y: 2.8, w: lw, h: 0.62, fontSize: 13, color: C.accent5, align: "center" });
      } else {
        s.addShape(SH.line, { x: cx, y: axisY + 0.18, w: 0, h: 4.82 - axisY - 0.18, line: { color: "C4C9D1", width: 1 } });
        T(s, yr, { x: cx - lw / 2, y: 4.86, w: lw, h: 0.45, fontSize: 22, bold: true, color: C.accent1, align: "center" });
        T(s, title, { x: cx - lw / 2, y: 5.31, w: lw, h: 0.36, fontSize: 16, bold: true, align: "center" });
        T(s, desc, { x: cx - lw / 2, y: 5.71, w: lw, h: 0.62, fontSize: 13, color: C.accent5, align: "center" });
      }
    });
    T(s, [{ text: "规律：", options: { bold: true, color: C.accent1 } }, { text: "每一次升级，都在缩小 B/S 与 C/S 在“性能、体验”上的差距", options: { bold: true, color: C.accent2 } }],
      { x: MX, y: 6.42, w: CW, h: 0.36, fontSize: 15, valign: "middle" });
    s.addNotes("再纵向看 B/S 自己的三十年。1991 年万维网向公众开放，网页只能看；1993 年有了图形浏览器 Mosaic 和 CGI，服务器能动态生成网页；1995 年 JavaScript 和 PHP 诞生，网页能动、后端能算；2005 年 AJAX 让网页不刷新也能更新；2008 年 Chrome 的 V8 引擎让 JS 大幅提速；2014 年 HTML5 定稿，告别 Flash；2015 年 HTTP/2、2022 年 HTTP/3 让传输更快更稳；2017 年 WebAssembly 让浏览器能跑接近原生速度的程序。规律是：每一次升级，都在缩小 B/S 和 C/S 在性能和体验上的差距。");
  }

  // ════════════════ 18 融合 ════════════════
  {
    const s = newSlide("COMPARE", "三、对比");
    header(s, "融合：B/S 与 C/S 不再二选一", "网页在变成“应用”，应用也在用网页技术——两者的界线越来越模糊");
    const cw = (CW - 0.9) / 4;
    T(s, "网页变得更像应用 →", { x: MX, y: 1.9, w: 2 * cw + 0.3, h: 0.34, fontSize: 14, bold: true, color: C.accent2 });
    T(s, "← 应用借用网页技术", { x: MX + 2 * (cw + 0.3), y: 1.9, w: 2 * cw + 0.3, h: 0.34, fontSize: 14, bold: true, color: C.accent3, align: "right" });
    const cards = [
      ["LuDownload", COL.browser, "PWA", "2015 年提出", "网页可“安装”到桌面，离线可用、能推送通知", "例：在 Edge、Chrome 里把网站“安装”成应用"],
      ["LuCpu", COL.browser, "WebAssembly", "2017 年进入主流浏览器", "浏览器里以接近原生的速度运行 C/C++、Rust", "例：Figma、网页版 Photoshop"],
      ["LuAppWindow", COL.server, "Electron 等“套壳”", "2013 年起", "用网页技术写界面，再装进桌面客户端", "例：VS Code、QQ 桌面版"],
      ["LuQrCode", COL.server, "小程序", "2017 年微信上线", "跑在超级 App 里，免安装、用完即走", "例：乘车码、点餐、校园服务"],
    ];
    for (let i = 0; i < cards.length; i++) {
      const [ic, col, title, year, desc, ex] = cards[i];
      const x = MX + i * (cw + 0.3), y = 2.3, h = 2.8;
      card(s, x, y, cw, h, { name: title });
      await iconCircle(s, ic, x + 0.25, y + 0.25, 0.6, col);
      T(s, title, { x: x + 0.25, y: y + 0.95, w: cw - 0.4, h: 0.4, fontSize: 18, bold: true });
      T(s, year, { x: x + 0.25, y: y + 1.35, w: cw - 0.4, h: 0.28, fontSize: 12, color: C.accent5 });
      T(s, desc, { x: x + 0.25, y: y + 1.65, w: cw - 0.4, h: 0.55, fontSize: 14 });
      T(s, ex, { x: x + 0.25, y: y + 2.22, w: cw - 0.4, h: 0.5, fontSize: 13, bold: true, color: col });
    }
    // 一套服务端，多种客户端
    card(s, MX, 5.3, CW, 1.45, { fill: { color: C.background2 }, line: { type: "none" }, shadow: false });
    await iconCircle(s, "LuServer", MX + 0.3, 5.62, 0.75, C.accent3);
    T(s, "一套服务端 API", { x: MX + 1.25, y: 5.5, w: 2.7, h: 0.45, fontSize: 18, bold: true, valign: "middle" });
    T(s, "数据 + 业务逻辑只写一次", { x: MX + 1.25, y: 5.95, w: 2.7, h: 0.32, fontSize: 12, color: C.accent5 });
    arrow(s, 4.35, 5.86, 0.75, 0, { color: C.accent1, width: 2.25 });
    const chips = ["网页", "手机 App", "小程序", "桌面客户端"];
    chips.forEach((c, k) => {
      s.addText(c, { x: 5.3 + k * 1.82, y: 5.6, w: 1.65, h: 0.5, shape: SH.roundRect, rectRadius: 0.1, fill: { color: C.background1 },
        line: { color: "D1D5DB", width: 0.75 }, color: C.text1, bold: true, fontSize: 15, align: "center", valign: "middle", margin: 0, lang: "zh-CN" });
    });
    T(s, "DEMO 的 /api/scores 返回 JSON：网页在用，将来做 App、小程序也能直接复用", { x: 5.3, y: 6.2, w: RX - 5.3 - 0.2, h: 0.32, fontSize: 12, color: C.accent5 });
    s.addNotes("最后看趋势：B/S 和 C/S 的边界正在模糊。一方面网页越来越像应用：PWA 让网页可以安装、离线使用；WebAssembly 让浏览器能以接近原生的速度跑 C++ 程序，比如 Figma、网页版 Photoshop。另一方面应用也在借用网页技术：VS Code、新版 QQ 桌面端都是用 Electron 把网页装进客户端外壳；小程序跑在微信里，免安装、用完即走。所以现在更常见的做法是：一套服务端 API，配多种客户端。我的 DEMO 后端返回的就是 JSON，网页能用，将来做 App、小程序也能直接复用。");
  }

  // ════════════════ 19 总结 ════════════════
  {
    const s = newSlide("SUMMARY", "总结");
    header(s, "一页带走：四个关键词", "“以无厚入有间，恢恢乎其于游刃必有余地矣。”——看懂结构，就能游刃有余");
    const ks = [
      ["01", "瘦客户端", "LuAppWindow", "B/S 是 C/S 的特例：客户端统一为浏览器，业务逻辑与数据集中在服务器（表示层 · 业务层 · 数据层）"],
      ["02", "请求-响应", "LuArrowLeftRight", "浏览器与服务器用 HTTP 一问一答；HTTP 无状态，靠 Cookie + Session 记住你"],
      ["03", "集中的利与弊", "LuServer", "零安装、易维护、跨平台；代价是服务器压力大、依赖网络——抢课会崩，要靠负载均衡、缓存来扛"],
      ["04", "融合与选型", "LuPuzzle", "按用户规模、更新频率、性能与离线需求选型；趋势是一套服务端、多种客户端"],
    ];
    const w = (CW - 0.3) / 2, h = 2.25;
    for (let i = 0; i < ks.length; i++) {
      const [n, k, ic, d] = ks[i];
      const x = MX + (i % 2) * (w + 0.3), y = 1.95 + Math.floor(i / 2) * (h + 0.3);
      card(s, x, y, w, h, { name: k });
      T(s, n, { x: x + 0.3, y: y + 0.25, w: 0.9, h: 0.6, fontSize: 30, bold: true, color: C.accent1, valign: "middle" });
      T(s, k, { x: x + 1.2, y: y + 0.25, w: w - 2.1, h: 0.6, fontSize: 24, bold: true, valign: "middle" });
      await iconCircle(s, ic, x + w - 0.85, y + 0.25, 0.6, C.accent3);
      T(s, d, { x: x + 0.3, y: y + 1.0, w: w - 0.6, h: 1.1, fontSize: 16, lineSpacingMultiple: 1.1 });
    }
    s.addNotes("最后用四个关键词总结。第一，瘦客户端：B/S 是 C/S 的特例，客户端统一成浏览器，逻辑和数据集中在服务器。第二，请求-响应：浏览器和服务器用 HTTP 一问一答，HTTP 无状态，靠 Cookie 和 Session 记住你。第三，集中的利与弊：零安装、易维护、跨平台，代价是服务器压力大，所以抢课会崩，要靠负载均衡、缓存这些手段来扛。第四，融合与选型：按场景选，趋势是一套服务端配多种客户端。庄子说“以无厚入有间，游刃必有余地”——看懂了结构，再复杂的系统也能游刃有余。");
  }

  // ════════════════ 20 结尾 ════════════════
  {
    const s = newSlide("CLOSING", "总结");
    PH(s, "title", "谢谢聆听");
    PH(s, "sub", "欢迎提问与交流");
    s.addShape(SH.roundRect, { x: 0.8, y: 3.3, w: 5.6, h: 1.75, rectRadius: 0.14, fill: { color: C.background1, transparency: 92 }, line: { type: "none" } });
    await iconOnly(s, "LuMessageCircleQuestion", VERMILION_LIGHT, 1.1, 3.55, 0.45);
    T(s, "留个思考题", { x: 1.7, y: 3.55, w: 4, h: 0.45, fontSize: 17, bold: true, color: C.background1, valign: "middle" });
    T(s, "你手机里的哪些“App”，其实是套着外壳的网页？怎样验证？", { x: 1.1, y: 4.15, w: 5.1, h: 0.8, fontSize: 16, color: C.background1 });
    T(s, "汇报人：____________", { x: 0.8, y: 6.3, w: 5, h: 0.4, fontSize: 14, color: MUTED_DARK });
    T(s, "DEMO 运行方式", { x: 7.0, y: 1.25, w: 5.5, h: 0.4, fontSize: 16, bold: true, color: C.background1 });
    codePanel(s, 7.0, 1.75, 5.73, 1.25, [
      [{ t: "$ ", c: CODE.com }, { t: "cd demo" }],
      [{ t: "$ ", c: CODE.com }, { t: "python server.py", b: true }],
      [{ t: "→ 浏览器打开 ", c: CODE.com }, { t: "http://localhost:8000", c: CODE.teal }],
    ], { fill: "2A3038", padY: 0.18, name: "运行方式" });
    T(s, "参考资料", { x: 7.0, y: 3.3, w: 5.5, h: 0.4, fontSize: 16, bold: true, color: C.background1 });
    const refs = [
      "MDN Web Docs：HTTP 概述（developer.mozilla.org）",
      "IETF RFC 9110：HTTP Semantics，2022",
      "上野宣：《图解 HTTP》，人民邮电出版社，2014",
      "HTTP Archive：Web Almanac 2024 · Page Weight",
      "Python 官方文档：http.server、sqlite3 模块",
    ];
    T(s, refs.map((r, k) => ({ text: `[${k + 1}] ${r}`, options: { breakLine: k < refs.length - 1, paraSpaceAfter: 6 } })),
      { x: 7.0, y: 3.78, w: 5.73, h: 2.2, fontSize: 12, color: MUTED_DARK });
    s.addNotes("我的分享就到这里，谢谢大家。留一个思考题：你手机里的哪些 App，其实是套着外壳的网页？可以试试断网打开，或者长按页面看能不能像网页一样选中文字。DEMO 的代码就在提交的文件夹里，一条命令就能运行。欢迎大家提问。");
  }

  await pres.writeFile({ fileName: OUT });
  // 东亚字体：让标题/正文的中文也使用微软雅黑（pptxgenjs 只写拉丁字体）
  const zip = await JSZip.loadAsync(fs.readFileSync(OUT));
  const part = "ppt/theme/theme1.xml";
  let xml = await zip.file(part).async("string");
  xml = xml.replace(/<a:ea typeface="[^"]*"\/>/g, `<a:ea typeface="${THEME.bodyFontFace}"/>`)
    .replace(/<a:font script="Hans" typeface="[^"]*"\/>/g, `<a:font script="Hans" typeface="${THEME.bodyFontFace}"/>`);
  zip.file(part, xml);
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
  fs.writeFileSync(OUT, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  // 写入主题配色（并清理 pptxgenjs 的已知问题）
  if (APPLY_THEME && fs.existsSync(APPLY_THEME)) {
    const { applyTheme } = require(APPLY_THEME);
    await applyTheme(OUT, THEME);
  } else {
    console.warn("APPLY_THEME 未设置：主题配色未写入 theme1.xml");
  }
  console.log("written", OUT);
}

build().catch((e) => { console.error(e); process.exit(1); });
