"use strict";
// One set of beads tells the whole story: they fill the capsule, stand as a
// hundred people, become the drugs on the map, then the model's results.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, body = document.body, stage = $("#stage"), slides = $$("main section");
const query = new URLSearchParams(location.search), printing = query.has("print");
const calm = printing || matchMedia("(prefers-reduced-motion: reduce)").matches;
const N = 200, W = 1600, H = 900, DRUGS = window.DRUGS;

/* ---------- the beads ---------- */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const old = (i, share) => (i * 37) % 100 < share;          // spread the gold beads evenly
const GOLD = "g", TEAL = "t", RING = "o";
const sprites = {};
function sprite(kind) {
  const c = document.createElement("canvas"), s = c.width = c.height = 160, x = c.getContext("2d"), light = root.classList.contains("light");
  const tones = kind === GOLD ? ["#ffe3ab", "#f7b03a", "#d07f0a"] : light ? ["#c4e6ea", "#58a9b4", "#1f6e7a"] : ["#d3f1f4", "#5fb3bd", "#226f7b"];
  if (kind === RING) { x.beginPath(); x.arc(80, 80, 70, 0, 7); x.fillStyle = light ? "rgba(255,255,255,.75)" : "rgba(6,50,58,.75)"; x.fill(); x.lineWidth = 13; x.strokeStyle = light ? "#4a97a2" : "#7cc4cd"; x.stroke(); return c; }
  const g = x.createRadialGradient(58, 50, 6, 80, 80, 80);
  g.addColorStop(0, tones[0]); g.addColorStop(.42, tones[1]); g.addColorStop(1, tones[2]);
  x.fillStyle = g; x.beginPath(); x.arc(80, 80, 78, 0, 7); x.fill();
  const r = x.createRadialGradient(80, 80, 50, 80, 80, 78);
  r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(1, "rgba(255,255,255,.22)"); x.fillStyle = r; x.fill();
  return c;
}
const paint = () => {
  [GOLD, TEAL, RING].forEach((k) => { sprites[k] = sprite(k); });
  const c = sprites.shade = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 160;
  x.beginPath(); x.arc(80, 80, 78, 0, 7); x.fillStyle = root.classList.contains("light") ? "#d3e4e6" : "#05303a"; x.fill();
};

// Pack the capsule once: random starts, then push overlapping beads apart.
const CAP = { x: 1160, y: 440, half: 200, R: 156, r: 26, tilt: -.17 };
const packed = (() => {
  const p = [], { half, R, r } = CAP, room = R - r - 5;
  for (let i = 0; i < N; i++) { const side = i < 100 ? -1 : 1; p.push({ side, x: side * (r + rnd() * (half + room - r) * .9), y: (rnd() - .5) * room, z: (rnd() - .5) * room }); }
  for (let step = 0; step < 260; step++) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = p[i], b = p[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || .01;
      if (d < r * 2) { const k = (r * 2 - d) / d / 2.1; a.x -= dx * k; a.y -= dy * k; a.z -= dz * k; b.x += dx * k; b.y += dy * k; b.z += dz * k; }
    }
    for (const a of p) {
      a.x = a.side * Math.max(r * .75, a.side * a.x);
      const ex = Math.max(0, Math.abs(a.x) - half) * a.side, d = Math.hypot(ex, a.y, a.z);
      if (d > room) { const k = room / d; if (ex) a.x = a.side * half + ex * k; a.y *= k; a.z *= k; }
    }
  }
  return p;
})();
let spin = 0, pull = 0;                                     // drag the pointer over the capsule to roll it
const inCapsule = (left, right) => (i, t) => {
  const p = packed[i], turn = t * .00022 + spin, c = Math.cos(turn), s = Math.sin(turn), y = p.y * c - p.z * s, z = p.y * s + p.z * c;
  const ct = Math.cos(CAP.tilt), st = Math.sin(CAP.tilt), k = 1 + z / 1500;
  return { x: CAP.x + (p.x * ct - y * st) * k, y: CAP.y + (p.x * st + y * ct) * k, r: CAP.r * k, z, dim: .42 * (1 - (z + 130) / 260), kind: old(i % 100, i < 100 ? left : right) ? GOLD : TEAL, a: 1 };
};
const away = (i) => ({ x: 80 + (i * 97) % 1440, y: 960 + (i % 7) * 18, r: 9, z: 0, kind: TEAL, a: 0 });
// A ten by ten block of people. Gold ones stand together so they can be counted.
const block = (n, x, y, gap, r, gold) => ({ x: x + (n % 10) * gap, y: y + Math.floor(n / 10) * gap, r, z: n, kind: n < gold ? GOLD : TEAL, a: 1 });

const PLOT = { x: 142, y: 214, w: 850, h: 536 }, px = (v) => PLOT.x + v / 100 * PLOT.w, py = (v) => PLOT.y + PLOT.h - v / 80 * PLOT.h;
const size = (m) => 6 + Math.sqrt(m) * 3.1;
let drug = DRUGS.findIndex((d) => d[0] === "Atorvastatin"), rule = 3, line = 0;
const RULES = [["Other medicines", 65, "limit the other medicines people may take"], ["Kidney function", 50, "set a kidney function limit"], ["Heart or stroke history", 50, "exclude some heart or stroke history"], ["Upper age limit", 48, "set an upper age limit"], ["Cancer history", 31, "exclude some cancer history"], ["Open-ended illness", 26, "let each site decide who is too ill"], ["Physical function", 19, "exclude frailty or a short life expectancy"], ["Memory or cognition", 14, "exclude memory or thinking problems"]];
const DRAFT = [[0, "Adults aged 18 to 70 years with type 2 diabetes", "Upper age limit of 70", "Is there a safety reason for this exact age, or could health status decide instead?"], [0, "HbA1c between 7.5% and 10.5%"], [0, "Able to walk 400 metres without assistance"], [1, "eGFR below 60 mL/min/1.73 m²", "Kidney function", "Kidney function falls with normal ageing. Does the drug’s clearance justify this cut‑off?"], [1, "History of heart failure, stroke or myocardial infarction", "Heart or stroke history", "Would stable, treated disease be acceptable rather than any history?"], [1, "Any malignancy within the past 5 years", "Cancer history", "Could cancers that are treated, or unlikely to affect the outcome, be allowed?"], [1, "Current use of anticoagulants, diuretics or systemic corticosteroids", "Other medicines", "Most older patients take several medicines. Can this name only real interactions?"], [1, "Any condition that, in the investigator’s opinion, makes the patient unsuitable", "Open-ended illness clause", "Open wording lets each site exclude older people differently. Can it be specific?"], [1, "Known allergy to the study drug"]];
let rows = [];                                              // where the draft's lines sit

// Which part feeds which: trials feed both engines, the rest feed the gap engine.
const PATHS = [[512, 338, 608, 262], [512, 474, 608, 330], [512, 608, 608, 398], [512, 728, 608, 470], [512, 744, 608, 670], [1052, 361, 1148, 320], [1052, 670, 1148, 560]];
const SCENES = {
  capsule: { under: shadow, at: inCapsule(17, 46), art: [760, 200, 820, 480], live: true, over: glass },
  fair: { under: shadow, at: inCapsule(46, 46), art: [760, 200, 820, 480], live: true, over: glass },
  crowds: { at: (i) => i < 100 ? block(i, 98, 246, 36, 16, 46) : block(i - 100, 858, 246, 36, 16, 17), art: [70, 216, 1140, 384] },
  map: {
    at: (i) => { const d = DRUGS[i]; return d ? { x: px(d[1]), y: py(d[2]), r: size(d[3]), z: -d[3], kind: d[4] ? GOLD : RING, a: 1 } : away(i); },
    art: [60, 196, 960, 620], under: axes, over: marker,
  },
  hundred: { at: (i) => i < 100 ? block(i, 1063, 236, 36, 16, RULES[rule][1]) : away(i), art: [1030, 210, 390, 390] },
  lines: { at: (i) => rows[i] ? { x: 108, y: rows[i], r: 11, z: i, kind: DRAFT[i][2] ? GOLD : TEAL, a: 1 } : away(i) },
  none: { at: away },
  flow: {
    under: pipes,
    live: true,
    at: (i, t) => { if (i >= 21) return away(i); const lane = i % 7, p = PATHS[lane], u = (t / 4200 + Math.floor(i / 7) / 3 + lane * .11) % 1, e = u * u * (3 - 2 * u); return { x: p[0] + (p[2] - p[0]) * u, y: p[1] + (p[3] - p[1]) * e, r: 6.5, z: i, kind: lane > 4 ? GOLD : TEAL, a: Math.min(1, u * 7, (1 - u) * 7) }; },
  },
  score: { at: (i) => i < 100 ? block(i, 118, 246, 36, 16, 79) : block(i - 100, 568, 246, 36, 16, 74), art: [90, 216, 840, 390] },
  nine: { at: (i) => i < 100 ? block(i, 118, 246, 36, 16, 9) : away(i), art: [90, 216, 390, 390] },
  // Eight identical servers: the one running now, and room for more.
  servers: { at: (i) => { if (i > 191) return away(i); const s = Math.floor(i / 24), n = i % 24; return { x: 90 + s * 184 + (n % 6) * 22.5, y: 214 + Math.floor(n / 6) * 26, r: 10, z: i, kind: s ? TEAL : GOLD, a: s ? .42 : 1 }; }, art: [70, 194, 1450, 120] },
  road: { at: (i) => { if (i > 70) return away(i); const big = i % 25 === 0 && i < 51; return { x: 100 + i * 20.2, y: 318, r: big ? 22 : 5.5, z: big ? 1000 : i, kind: big ? GOLD : TEAL, a: big ? 1 : .75 }; } },
};

const css = (v) => getComputedStyle(body).getPropertyValue(v).trim();
let ink = {};
const inks = () => { ink = Object.fromEntries(["ink", "soft", "faint", "line", "gold", "box"].map((k) => [k, css("--" + k)])); ink.light = root.classList.contains("light"); };
function pill(x, half, R) { x.beginPath(); x.arc(-half, 0, R, Math.PI / 2, Math.PI * 1.5); x.arc(half, 0, R, -Math.PI / 2, Math.PI / 2); x.closePath(); }
function pipes(x) {
  x.lineWidth = 2; x.strokeStyle = ink.line;
  for (const p of PATHS) { x.beginPath(); for (let s = 0; s <= 24; s++) { const u = s / 24, X = p[0] + (p[2] - p[0]) * u, Y = p[1] + (p[3] - p[1]) * u * u * (3 - 2 * u); s ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
}
function shadow(x) {
  x.save(); x.translate(CAP.x + 8, 672); x.scale(1, .07); const g = x.createRadialGradient(0, 0, 10, 0, 0, 350);
  g.addColorStop(0, ink.light ? "rgba(8,60,70,.32)" : "rgba(0,10,13,.62)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 350, 0, 7); x.fill(); x.restore();
}
function glass(x) {
  const { half, R } = CAP, L = ink.light;
  x.save(); x.translate(CAP.x, CAP.y); x.rotate(CAP.tilt);
  pill(x, half, R + 6);
  let g = x.createLinearGradient(0, -R, 0, R);
  g.addColorStop(0, L ? "rgba(255,255,255,.5)" : "rgba(210,245,250,.22)"); g.addColorStop(.35, "rgba(255,255,255,.02)"); g.addColorStop(1, L ? "rgba(10,102,115,.16)" : "rgba(2,22,26,.42)");
  x.fillStyle = g; x.fill(); x.lineWidth = 2.5; x.strokeStyle = L ? "rgba(10,102,115,.38)" : "rgba(200,240,245,.42)"; x.stroke();
  x.save(); x.clip(); x.beginPath(); x.ellipse(0, 0, 26, R + 6, 0, -Math.PI / 2, Math.PI / 2); x.lineWidth = 9; x.strokeStyle = L ? "#0a6673" : "#0f7685"; x.stroke();
  x.lineWidth = 2; x.strokeStyle = "rgba(255,255,255,.45)"; x.stroke(); x.restore();
  g = x.createLinearGradient(-half, 0, half, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.3, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.beginPath(); x.roundRect(-half - 40, -R + 20, half * 2 + 60, 13, 7); x.fillStyle = g; x.fill(); x.restore();
}
function axes(x) {
  const { w, h } = PLOT, X = PLOT.x, Y = PLOT.y;
  x.font = '400 17px "Atkinson Next",sans-serif'; x.lineWidth = 1.5;
  x.fillStyle = ink.light ? "rgba(243,162,27,.10)" : "rgba(243,162,27,.07)";
  x.beginPath(); x.moveTo(px(0), py(0)); x.lineTo(px(80), py(80)); x.lineTo(X + w, Y); x.lineTo(X + w, Y + h); x.fill();
  x.strokeStyle = ink.line; x.fillStyle = ink.soft;
  for (const v of [0, 20, 40, 60, 80]) { x.beginPath(); x.moveTo(X, py(v)); x.lineTo(X + w, py(v)); x.stroke(); x.textAlign = "right"; x.fillText(v + "%", X - 12, py(v) + 6); }
  for (const v of [0, 25, 50, 75, 100]) { x.textAlign = "center"; x.fillText(v + "%", px(v), Y + h + 26); }
  x.setLineDash([7, 7]); x.strokeStyle = ink.faint; x.beginPath(); x.moveTo(px(0), py(0)); x.lineTo(px(80), py(80)); x.stroke(); x.setLineDash([]);
  x.save(); x.translate(px(60), py(60) - 14); x.rotate(-Math.atan2(PLOT.h / 80, PLOT.w / 100)); x.textAlign = "center"; x.fillText("Trials match users", 0, 0); x.restore();
  x.textAlign = "right"; x.fillText("Share of users 65 or over", X + w, Y + h + 52);
  x.textAlign = "left"; x.fillText("Share of trial participants 65 or over", X, Y - 14);
  x.textAlign = "right"; x.fillStyle = ink.gold; x.font = '600 18px "Atkinson Next",sans-serif'; x.fillText("Older people missing from trials", X + w - 14, Y + h - 16);
}
function marker(x) {
  const d = DRUGS[drug], X = px(d[1]), Y = py(d[2]), r = size(d[3]) + 7;
  x.strokeStyle = ink.ink; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, r, 0, 7); x.stroke();
  x.font = '650 20px "Atkinson Next",sans-serif'; const w = x.measureText(d[0]).width + 24, left = X + r + w + 10 > PLOT.x + PLOT.w ? X - r - w - 8 : X + r + 8;
  x.fillStyle = ink.ink; x.beginPath(); x.roundRect(left, Y - 18, w, 36, 9); x.fill(); x.fillStyle = css("--bg"); x.textAlign = "left"; x.fillText(d[0], left + 12, Y + 7);
}

const canvas = $("#beads"), ctx = canvas.getContext("2d");
let now = 0, scene = null, from = null, began = 0, frame = 0, last = [];
const ease = (u) => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const LONG = 1050;
function positions(t) {
  const out = [], sc = scene;
  let moving = false;
  for (let i = 0; i < N; i++) {
    const b = sc.at(i, t);
    b.i = i;
    if (from && t - began < LONG + 450) {
      const u = Math.min(1, Math.max(0, (t - began - (i * 53 % 200) * 1.9) / LONG)), e = ease(u), a = from[i];
      if (u < 1) {
        moving = true;
        const arc = Math.sin(e * Math.PI) * Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) * .12);
        b.x = a.x + (b.x - a.x) * e; b.y = a.y + (b.y - a.y) * e - arc; b.r = a.r + (b.r - a.r) * e; b.a = a.a + (b.a - a.a) * e; b.z = a.z + (b.z - a.z) * e;
        if (a.kind !== b.kind) { b.was = a.kind; b.mix = e; }
      }
    }
    out.push(b);
  }
  return [out, moving];
}
function draw(x, sc, beads, settled) {
  if (sc.under) { x.globalAlpha = settled; sc.under(x); }
  for (const b of [...beads].sort((p, q) => p.z - q.z)) {
    if (b.a < .01) continue;
    const put = (kind, a) => { x.globalAlpha = a; x.drawImage(sprites[kind], b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); };
    if (b.was) { put(b.was, b.a); put(b.kind, b.a * b.mix); } else put(b.kind, b.a);
    if (b.dim > 0) put("shade", Math.min(.5, b.dim) * b.a * (sc.live ? settled : 0));
  }
  if (sc.over) { x.globalAlpha = settled; sc.over(x); }
  x.globalAlpha = 1;
}
function tick(t) {
  frame = 0; now = t;
  if (body.classList.contains("flow") || !scene) return;
  if (Math.abs(pull) > .0002) { spin += pull; pull *= .94; }
  const [beads, moving] = positions(calm ? 0 : t), k = canvas.width / W;
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, W, H);
  draw(ctx, scene, beads, from ? Math.min(1, Math.max(0, (t - began - 550) / 500)) : 1);
  last = beads;
  if (!calm && (moving || scene.live || (from && t - began < 1100))) wake();
}
const wake = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(tick); };
document.addEventListener("visibilitychange", wake);
// Move the beads to where the scene now wants them.
function shift(next) {
  const change = next && next !== scene;
  if (!calm && last.length) { from = last.map((b) => ({ ...b, was: undefined })); began = performance.now(); }
  if (change) scene = next;
  wake();
}

/* ---------- moving between slides ---------- */
let at = -1;
const here = () => Math.min(slides.length, Math.max(1, parseInt(location.hash.slice(1), 10) || 1)) - 1;
function show(n, push = true) {
  n = Math.min(slides.length - 1, Math.max(0, n));
  if (n === at) return;
  at = n;
  slides.forEach((s, i) => { s.classList.toggle("on", i === n); s.inert = i !== n; });
  section(n);
  const s = slides[n];
  $("#note").textContent = s.dataset.note; $("#count").textContent = `${n + 1} of ${slides.length}`;
  $("#prev").disabled = !n; $("#next").disabled = n === slides.length - 1;
  document.title = n ? `${s.dataset.title} | Margin` : "Margin: who gets left out of drug trials";
  if (push) history.replaceState(null, "", "#" + (n + 1));
  if (s.dataset.scene === "lines") measure();
  shift(SCENES[s.dataset.scene]);
}
function measure() {
  const top = stage.getBoundingClientRect(), k = top.height / H;
  rows = $$("#draft button").map((b) => { const r = b.getBoundingClientRect(); return (r.top + r.height / 2 - top.top) / k; });
}
function fit() {
  const phone = !printing && innerWidth < 760 && innerHeight > innerWidth;
  if (phone !== body.classList.contains("flow")) {
    body.classList.toggle("flow", phone);
    if (phone) flow(); else { $$(".art,.src").forEach((e) => e.remove()); const n = Math.max(0, at); at = -1; scene = null; last = []; show(n); }
  }
  if (phone) return;
  const k = printing ? 1 : Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `scale(${k}) translate(-50%,-50%)`;
  const dense = Math.min(2.5, k * (devicePixelRatio || 1)) * (printing ? 1.5 : 1);
  canvas.width = Math.round(W * dense); canvas.height = Math.round(H * dense);
  if (at >= 0 && slides[at].dataset.scene === "lines") measure();
  wake();
}
// On a phone each slide becomes part of one page, with its own still picture.
function flow() {
  cancelAnimationFrame(frame); frame = 0;
  lit(slides[0].dataset.tab);
  slides.forEach((s) => {
    s.inert = false;
    if (!$(".src", s)) { const p = document.createElement("p"); p.className = "src"; p.textContent = s.dataset.note; s.append(p); }
    still(s);
  });
}
function still(s) {
  const sc = SCENES[s.dataset.scene];
  if (!sc.art) return;
  let c = $(".art", s);
  if (!c) { c = document.createElement("canvas"); c.className = "art"; const h = $(":scope>h2", s); h ? h.after(c) : s.append(c); if (!h) $(".c1", s).after(c); }
  const [x, y, w, h] = sc.art, k = 1000 / w, g = c.getContext("2d");
  c.width = 1000; c.height = Math.round(h * k); g.setTransform(k, 0, 0, k, -x * k, -y * k);
  draw(g, sc, Array.from({ length: N }, (_, i) => sc.at(i, 0)), 1);
}
const redraw = (name) => { if (body.classList.contains("flow")) still($(`[data-scene=${name}]`)); else shift(); };

/* ---------- the parts you can press ---------- */
const NS = "http://www.w3.org/2000/svg", icon = (id) => { const s = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + id); s.append(u); return s; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const bar = (pct) => { const i = el("i"), u = el("u"); u.style.width = pct + "%"; i.append(u); return i; };
function pick(n) {
  drug = n;
  const d = DRUGS[n], card = $("#card"), gap = Math.round(d[1] - d[2]);
  const row = (cls, name, v) => { const r = el("div", "pair " + cls); r.append(el("span", "", name), bar(v), el("b", "", Math.round(v) + "%")); return r; };
  card.replaceChildren(el("h3", "", d[0]), el("p", d[4] ? "v" : "v o", d[4] ? "Clear shortfall" : "Too close to call"), row("", "Taking it", d[1]), row("t", "In its trials", d[2]),
    el("p", "s", `${d[3]} million US adults a year. ${d[6].toLocaleString("en-US")} participants in ${d[5]} ${d[5] === 1 ? "trial" : "trials"} with posted ages.`));
  $$("#picks button").forEach((b) => { const on = b.textContent === d[0]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  if (body.classList.contains("flow")) still($("[data-scene=map]")); else wake();
}
["Atorvastatin", "Lisinopril", "Memantine", "Apixaban", "Amlodipine", "Ibuprofen"].forEach((name) => { const b = el("button", "", name); b.type = "button"; b.onclick = () => pick(DRUGS.findIndex((d) => d[0] === name)); $("#picks").append(b); });
stage.addEventListener("pointermove", (e) => {
  if (scene && scene.over === glass && !calm) { const r = stage.getBoundingClientRect(); if ((e.clientX - r.left) / r.width > .5) pull = Math.max(-.03, Math.min(.03, pull - e.movementY * .0007)); return; }
  if (!scene || scene !== SCENES.map || body.classList.contains("flow")) return;
  const r = stage.getBoundingClientRect(), k = r.height / H, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
  let best = -1, near = 1e9;
  DRUGS.forEach((d, i) => { const gap = Math.hypot(px(d[1]) - x, py(d[2]) - y) - size(d[3]); if (gap < 5 && gap < near) { near = gap; best = i; } });
  if (best >= 0 && best !== drug) pick(best);
});
RULES.forEach(([name, v], i) => {
  const b = el("button"); b.type = "button"; b.append(icon(["pill", "drop", "heart", "clock", "cell", "note", "walk", "mind"][i]), el("span", "", name), bar(v), el("b", "", v + "%"));
  b.onclick = () => { setRule(i); redraw("hundred"); }; $("#rules").append(b);
});
function setRule(i) {
  rule = i;
  $$("#rules button").forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-pressed", j === i); });
  $("#ruleSay").replaceChildren(el("b", "", `${RULES[i][1]} in 100 trials`), ` ${RULES[i][2]}`);
}
DRAFT.forEach(([out, text, flag], i) => {
  if (!i || DRAFT[i - 1][0] !== out) $("#draft").append(el("h3", "", out ? "Who can’t join" : "Who can join"));
  const b = el("button", flag ? "f" : "", text); b.type = "button"; b.onclick = () => setLine(i); $("#draft").append(b);
});
function setLine(i) {
  line = i;
  $$("#draft button").forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-pressed", j === i); });
  const [, , flag, ask] = DRAFT[i], n = el("p", "n"); n.append(el("b", "", "6 of 9 lines"), " could turn older people away.");
  $("#ask").replaceChildren(n, el("h3", "", flag || "Nothing to question"), el("blockquote", "", ask || "Margin did not flag this line."));
}
// One real drug, followed from the records to the answer.
// name, brand, patient trials, people surveyed, users [share, low, high], trials [share, low, high], trials with ages, commonest rules
const TRACE = [
  ["Atorvastatin", "Lipitor", 616, 5446, [58, 56.1, 59.9], [21, 17.4, 25.3], 39, [["pill", "Other medicines", 58], ["heart", "Heart or stroke", 55], ["drop", "Kidney function", 50]]],
  ["Apixaban", "Eliquis", 170, 909, [76.1, 72.7, 79.4], [49.9, 34.1, 61], 14, [["drop", "Kidney function", 75], ["pill", "Other medicines", 67], ["heart", "Heart or stroke", 58]]],
  ["Ibuprofen", "Advil", 358, 1652, [15.3, 12.8, 17.8], [15.5, 9.6, 20.3], 33, [["pill", "Other medicines", 63], ["clock", "Upper age limit", 57], ["drop", "Kidney function", 52]]],
];
const box = $("#ranges"), across = (v) => v + "%";
const place = (cls, text, set) => { const e = el("span", cls, text); Object.assign(e.style, set); box.append(e); return e; };
for (const v of [0, 25, 50, 75, 100]) { place("g", null, { left: across(v) }); place("t", v + "%", { left: across(v), transform: v === 0 ? "none" : v === 100 ? "translateX(-100%)" : "" }); }
const empty = place("void", null, {});
const marks = [["r", 32], ["r t2", 90]].map(([cls, top]) => ({ bar: place(cls, null, { top: top + "px" }), name: place("n", "", { top: top - 28 + "px" }) }));
function follow(n) {
  const [name, brand, trials, people, users, inside, aged, rules] = TRACE[n], gap = Math.round(users[0]) - Math.round(inside[0]), clear = inside[2] < users[1];
  $$("#follow button").forEach((b, i) => { b.classList.toggle("on", i === n); b.setAttribute("aria-pressed", i === n); });
  const val = (id, big, small) => $(id).replaceChildren(el("b", "", big), small);
  val("#vTrials", trials.toLocaleString("en-US"), "patient trials"); val("#vPeople", people.toLocaleString("en-US"), "surveyed"); val("#vBrand", brand, "is " + name.toLowerCase());
  [[users, "Taking it"], [inside, "In its trials"]].forEach(([v, label], i) => {
    marks[i].bar.style.left = across(v[1]); marks[i].bar.style.width = across(v[2] - v[1]);
    marks[i].name.style.left = across(Math.min(v[1], 62)); marks[i].name.replaceChildren(label + " ", el("b", "", Math.round(v[0]) + "%"));
  });
  empty.style.left = across(inside[2]); empty.style.width = across(Math.max(0, users[1] - inside[2])); empty.style.opacity = clear ? 1 : 0;
  $("#gapSay").replaceChildren(el("b", "", clear ? "The 95% ranges don’t touch" : "The 95% ranges overlap"), clear ? ", so Margin calls it a clear shortfall." : ", so Margin makes no claim.");
  $("#oGap").textContent = clear ? `${gap} points` : "No clear gap"; $("#oGap").classList.toggle("o", !clear);
  $("#oSay").textContent = clear ? `fewer people 65 or over in ${name.toLowerCase()} trials than among its users` : `between ${name.toLowerCase()} trials and the people prescribed it`;
  $("#oRules").replaceChildren(...rules.map(([mark, label, v]) => { const r = el("div", "rule3"); r.append(icon(mark), el("span", "", label), el("b", "", v + "%")); return r; }));
}
TRACE.forEach(([name], i) => { const b = el("button", "", name); b.type = "button"; b.onclick = () => follow(i); $("#follow").append(b); });
follow(0);
const TABS = [["Overview", "globe"], ["Problem", "pulse"], ["Product", "screen"], ["Technology", "chip"], ["Future", "flag"]];
const inTab = (name) => slides.map((s, i) => i).filter((i) => slides[i].dataset.tab === name);
TABS.forEach(([name, mark]) => {
  const b = el("button"); b.type = "button"; b.append(icon(mark), name);
  b.onclick = () => { const first = inTab(name)[0]; if (body.classList.contains("flow")) { slides[first].scrollIntoView({ behavior: calm ? "auto" : "smooth" }); lit(name); } else show(first); };
  $("#tabs").append(b);
});
function lit(name) {
  $$("#tabs button").forEach((b) => { const on = b.textContent === name; b.classList.toggle("on", on); on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
}
// Light the section's tab, and name the slides inside it.
function section(n) {
  const name = slides[n].dataset.tab, all = inTab(name), held = $("#subs").contains(document.activeElement);
  lit(name);
  $("#subs").replaceChildren(...(all.length > 1 ? all : []).map((i) => { const b = el("button", i === n ? "on" : "", slides[i].dataset.title); b.type = "button"; if (i === n) b.setAttribute("aria-current", "true"); b.onclick = () => show(i); return b; }));
  if (held) $("#subs .on")?.focus();
}
addEventListener("scroll", () => {
  if (!body.classList.contains("flow")) return;
  const s = slides.findLast((x) => x.getBoundingClientRect().top < innerHeight * .4); if (s) lit(s.dataset.tab);
}, { passive: true });

const theme = (light) => { root.classList.toggle("light", light); $("meta[name=theme-color]").content = light ? "#eef5f5" : "#06323a"; paint(); inks(); if (body.classList.contains("flow")) flow(); wake(); };
let light = query.get("theme") === "light";
try { if (!query.has("theme") && !printing) light = localStorage.getItem("margin-deck") === "light"; } catch { /* storage is off */ }
$("#theme").onclick = () => { light = !light; theme(light); try { localStorage.setItem("margin-deck", light ? "light" : "dark"); } catch { /* storage is off */ } };
const full = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {});
if (root.requestFullscreen) $("#full").onclick = full; else $("#full").remove();
$("#prev").onclick = () => show(at - 1); $("#next").onclick = () => show(at + 1);
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || body.classList.contains("flow")) return;
  const k = e.key;
  if (k === " " && e.target.closest("button,a")) return;
  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(k)) show(at + (k === " " && e.shiftKey ? -1 : 1));
  else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(k)) show(at - 1);
  else if (/^[1-5]$/.test(k)) show(inTab(TABS[k - 1][0])[0]); else if (k === "Home") show(0); else if (k === "End") show(slides.length - 1);
  else if (k === "f") full(); else if (k === "t") $("#theme").click(); else return;
  e.preventDefault();
});
let touch = null;
addEventListener("touchstart", (e) => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
addEventListener("touchend", (e) => {
  if (!touch || body.classList.contains("flow")) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(at + (dx < 0 ? 1 : -1));
}, { passive: true });
addEventListener("hashchange", () => { if (!body.classList.contains("flow")) show(here(), false); });
addEventListener("resize", fit);

if (printing) body.classList.add("print");
if (calm) body.classList.add("still");
theme(light); pick(drug); setRule(rule); setLine(3); fit();
if (!body.classList.contains("flow")) show(here(), false);
document.fonts.ready.then(() => { if (body.classList.contains("flow")) flow(); else { if (scene === SCENES.lines) measure(); wake(); } });
