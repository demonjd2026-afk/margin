// Margin's client. Every page has its own address, so any of them can be shared:
//   /    /drug/atorvastatin    /check    /check/NCT01234567    /method
import { animate, inView, stagger } from "/vendor/motion.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const view = document.querySelector("#view");
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => Number(v).toLocaleString("en-US");
const pct = (v) => `${Math.round(v)}%`;
const apart = (users, trials) => Math.round(users) - Math.round(trials);     // so what is shown always adds up
const big = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : num(Math.round(v / 1000) * 1000);
const to = { drug: (k) => `/drug/${encodeURIComponent(k)}`, trial: (id) => `/check/${encodeURIComponent(id)}` };

const LABEL = {
  age: "Upper age limit", kidney: "Kidney function", cognition: "Memory or cognition",
  heart: "Heart or stroke history", cancer: "Cancer history", medicines: "Other medicines",
  function: "Frailty or life expectancy", open_ended: "Open-ended illness clause",
};

const DRAW = {
  age: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z", kidney: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  cognition: "M9 21v-3H7a2 2 0 0 1-2-2v-3l-1.5-1L5 9a7 7 0 1 1 11 6v6", heart: "M12 20S4 15 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15 12 20 12 20z",
  cancer: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM10 10h.01M14.5 11h.01M11 15h.01", medicines: "m10.5 20.5 10-10a4.950 4.950 0 1 0-7-7l-10 10a4.950 4.950 0 1 0 7 7ZM8.5 8.5l7 7",
  function: "M3 12h4l3-8 4 16 3-8h4", open_ended: "M4 5h16v11H10l-5 4v-4H4z",
  pill: "m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7", map: "M4 4v16h16M9 15h.01M12 10h.01M16 13h.01M17 7h.01", gap: "M3 8h12M3 16h6M18 5v14M15 12h6",
  people: "M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8", shut: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM5.7 5.7l12.6 12.6",
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9", seat: "M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01", dial: "M4 17a8.5 8.5 0 1 1 16 0M12 16l4-6", list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  check: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 14.5l2 2 4-4.5", flask: "M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 14.5h9", target: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z", drop: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  link: "M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1-1", copy: "M9 9h11v11H9zM5 15H4V4h11v1", left: "m15 6-6 6 6 6",
  chat: "M4 5h16v11H10l-5 4v-4H4z", plus: "M12 5v14M5 12h14",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4", go: "m9 6 6 6-6 6", up: "M12 19V5M6 11l6-6 6 6", clip: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 18v-6M9.5 14.5 12 12l2.5 2.5",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4", save: "M12 4v11M7 11l5 5 5-5M5 20h14", all: "M4 6h16M4 12h16M4 18h16", flag: "M5 21V4M5 4h13l-3 4.5 3 4.5H5", warn: "M12 9v4M12 17h.01M10.3 4 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4a2 2 0 0 0-3.4 0z",
};
const icon = (k, c = "ico") => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${DRAW[k]}"/></svg>`;
const head = (k, title, more = "") => `<div class="head"><span class="tile">${icon(k)}</span><h2>${title}</h2>${more}</div>`;
const badge = (d) => d.verdict === "under" ? `<span class="badge">Clear shortfall</span>` : `<span class="badge maybe">Too close to call</span>`;

async function api(path, options) {
  let res;
  try { res = await fetch(`/api/${path}`, options); }
  catch { throw new Error("Can't reach the Margin service. Check your connection and try again."); }
  const body = await res.json().catch(() => null);
  if (!res.ok || body == null) {
    throw new Error(typeof body?.detail === "string" && res.status !== 500 ? body.detail
      : "Margin didn't answer. It may be waking up, so try again in a few seconds.");
  }
  return body;
}
const once = {};
const load = (path) => (once[path] ??= api(path).catch((e) => { delete once[path]; throw e; }));

// Swap a page in with the browser's own view transition, where it has one.
async function show(html) {
  const swap = () => { view.innerHTML = html; };
  pill?.destroy(); pill = null;
  if (!document.startViewTransition || document.hidden) return swap();
  // Named only while moving: a permanent name would stop the glass from blurring.
  const root = document.documentElement;
  root.classList.add("moving");
  const t = document.startViewTransition(swap);
  t.ready.catch(() => {}); t.finished.catch(() => {}).finally(() => root.classList.remove("moving"));
  await t.updateCallbackDone;
}
const tags = (list) => `<span class="tags">${list.slice(0, 4).map((b) => `<b>${icon(b)}${LABEL[b]}</b>`).join("")}${list.length > 4 ? `<b title="${list.slice(4).map((b) => LABEL[b]).join(", ")}">${list.length - 4} more</b>` : ""}</span>`;
const press = (group, on) => group.forEach((b) => b.setAttribute("aria-pressed", String(on(b))));

// Cards rise in as they arrive, meters fill, and headline numbers count up.
function enliven(root = view) {
  if (calm) return;
  $$("[data-count]", root).forEach((el) => { const end = +el.dataset.count, tail = el.dataset.tail || ""; el.textContent = num(end) + tail;
    inView(el, () => { animate(0, end, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => { el.textContent = num(Math.round(v)) + tail; } }); }); });
  $$(".card", root).forEach((c) => {
    if (c.getBoundingClientRect().top < innerHeight) return;
    c.style.opacity = 0;
    inView(c, () => { animate(c, { opacity: [0, 1], y: [22, 0] }, { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }).then(() => { c.style.transform = ""; c.style.opacity = ""; }); }, { amount: 0.08 });
  });
  $$(".beams", root).forEach((b) => inView(b, () => { animate($$(".beam i", b), { scaleX: [0, 1] }, { duration: 0.7, delay: stagger(0.05), ease: [0.2, 0.8, 0.2, 1] }); }));
  $$(".waffle", root).forEach((w) => inView(w, () => { animate($$("i", w), { scale: [0, 1] }, { duration: 0.3, delay: stagger(0.008) }); }));
}

/* ---------- the capsule ---------- */
let pill = null;
const inks = () => (document.documentElement.dataset.theme === "dark"
  ? { old: "#ffb01f", young: "#1f8492", trialGlass: "#7fe6ee", userGlass: "#ffd28a", band: "#d7f3f4" }
  : { old: "#f7a600", young: "#2b8f9b", trialGlass: "#6fc3cb", userGlass: "#ffc766", band: "#0a6673" });
const capsule = (label) => `<div class="pill"><canvas id="pill" role="img" aria-label="${esc(label)}"></canvas>
  <div class="halves"><div><strong class="fig" id="pt"></strong><span>65 or over<br>in its trials</span></div><b class="apart" id="pa"></b><div><strong class="fig o" id="pu"></strong><span>65 or over<br>among users</span></div></div></div>`;
// The same capsule drawn flat, for a browser without 3D: each half is 50 people.
function flat(canvas, trials, users) {
  canvas.parentNode.querySelector(".flat")?.remove();
  const half = (share) => `<div>${Array.from({ length: 50 }, (_, i) => `<i class="${i < Math.round(share / 2) ? "old" : ""}"></i>`).join("")}</div>`;
  canvas.insertAdjacentHTML("afterend", `<div class="flat" role="img" aria-label="${esc(canvas.getAttribute("aria-label"))}">${half(trials)}${half(users)}</div>`);
}
async function fillCapsule(trials, users) {
  const canvas = $("#pill"), gap = apart(users, trials);
  $("#pa").textContent = gap > 0 ? `${gap} point${gap === 1 ? "" : "s"} apart` : "No shortfall";
  for (const [id, v] of [["#pt", trials], ["#pu", users]]) {
    const el = $(id), from = parseInt(el.textContent, 10) || 0;
    if (calm) el.textContent = pct(v); else animate(from, v, { duration: 0.8, onUpdate: (n) => { el.textContent = pct(n); } });
  }
  if (canvas.hidden) return flat(canvas, trials, users);
  if (!pill || pill.canvas !== canvas) {
    pill?.destroy(); pill = null;
    try {
      const { mount } = await import("/vendor/capsule.js");
      if (!canvas.isConnected) return;
      pill = Object.assign(mount(canvas, { still: calm }), { canvas }); pill.paint(inks());
    } catch { canvas.hidden = true; flat(canvas, trials, users); return; }
  }
  pill.show(trials, users);
}

/* ---------- seats: 100 trial places, and who stands outside the margin ---------- */
function seats(users, enrolled) {
  const want = Math.round(users), got = Math.round(enrolled), short = Math.max(0, want - got);
  const out = Math.max(1, Math.ceil(short / 10)), unit = 100 / (10 + 1.3 + Math.max(out, 3));
  const at = (i) => [Math.floor(i / 10) * unit, (i % 10) * unit];
  const dot = (i, cls, extra = "") => {
    const [x, y] = at(i);
    return `<i class="${cls}" style="--x:${x};--y:${y};--wait:${extra ? ((i * 37) % 60) * 9 : 0}ms;${extra}"></i>`;
  };
  let html = "";
  for (let i = 0; i < 100; i++) {
    if (i < got) html += dot(i, "old");
    else if (i < want) {
      const n = i - got;
      html += dot(i, "in", " ") + `<i class="old out" style="--x:${at(i)[0]};--y:${at(i)[1]};--ox:${(11.3 + Math.floor(n / 10)) * unit};--wait:${n * 16}ms"></i>`;
    } else html += dot(i, "");
  }
  return `<div class="stage" role="img" aria-label="Of 100 trial places, ${got} went to people 65 or over. Matching the people who take the drug would need ${want}.">
      <div class="seats" style="--d:${unit * 0.76};--h:${unit * 9.8}">${html}<span class="edge" style="--ex:${10.5 * unit}"></span></div>
      <div class="under" style="--ex:${10.5 * unit}"><span>100 trial places</span><span>${short} missing</span></div></div>`;
}
function wireSeats(root, name, users, enrolled) {
  const want = Math.round(users), got = Math.round(enrolled), stage = $(".stage", root), buttons = $$("[data-seat]", root);
  const set = (actual) => {
    stage.classList.toggle("actual", actual);
    press(buttons, (b) => (b.dataset.seat === "actual") === actual);
    $(".fact", root).innerHTML = actual
      ? `In ${esc(name)}'s trials, <strong>${got} of every 100</strong> places went to someone 65 or over. Matching the people who take it would need <strong>${want - got} more</strong>.`
      : `If trials matched the people who take ${esc(name)}, <strong>${want} of every 100</strong> places would go to someone 65 or over.`;
  };
  buttons.forEach((b) => { b.onclick = () => { clearTimeout(timer); set(b.dataset.seat === "actual"); }; });
  set(false);
  const timer = setTimeout(() => stage.isConnected && set(true), 1300);
}
const seatSwitch = `<div class="seg" role="group" aria-label="Show"><button data-seat="match">If trials matched</button><button data-seat="actual">What happened</button></div>`;

/* ---------- overview ---------- */
async function overview(current) {
  const [s, all] = await Promise.all([load("summary"), load("drugs")]);
  if (!current()) return;
  const rows = all.filter((d) => d.gap != null).sort((a, b) => b.users - a.users);
  const picks = rows.filter((d) => d.verdict === "under").slice(0, 4), most = Math.max(...rows.map((d) => d.users));
  const top = Object.entries(s.barriers).sort((a, b) => b[1] - a[1]).slice(0, 5);
  await show(`
    <section class="hero">
      <div class="say"><h1>Older people take the medicines. Younger people test them.</h1>
        <p class="lead soft">Margin shows who was missing from each drug's trials, then finds the criteria that could have kept them out.</p>
        <button class="lookup" data-find aria-haspopup="dialog">${icon("search")}<span>Search a drug, brand or trial number</span><span class="btn">Search</span></button>
        <p class="small">Writing a trial? <a href="/check">Check a protocol</a></p></div>
      <div class="card">${head("pill", "Trials against users", `<div class="seg" role="group" aria-label="Fill the capsule with">${picks.map((p) => `<button data-pick="${esc(p.key)}">${esc(p.name)}</button>`).join("")}</div>`)}
        ${capsule("A capsule filled with people. One half shows the people in the drug's trials, the other the people who take it. Marigold marks those 65 or over.")}</div>
    </section>
    <section class="bento">
      <div class="card fill">${head("map", `${s.compared} drugs, and who was in their trials`, `<div class="seg" role="group" aria-label="Chart"><button data-view="map">${icon("map")}Map</button><button data-view="gap">${icon("gap")}Widest gap</button><button data-view="users">${icon("people")}Most used</button></div>`)}
        <div class="plot" id="plot"></div>
        <div class="key" id="key"></div></div>
      <div class="side-stack">
        <div class="card">${head("people", "Clear shortfall of older people")}<strong class="fig"><span data-count="${s.under}">${s.under}</span> <span class="of">of ${s.compared} drugs</span></strong>
          <div class="waffle" aria-hidden="true">${Array.from({ length: s.compared }, (_, i) => `<i class="${i < s.under ? "" : "no"}"></i>`).join("")}</div>
          <p class="small">The other ${s.compared - s.under} are too close to call: their 95% ranges touch. ${s.over ? `${s.over} show` : "None show"} a clear excess.</p></div>
        <div class="card fill">${head("shut", "What trials restrict most")}
          <div class="beams">${top.map(([k, v]) => `<div>${icon(k)}<span>${LABEL[k]}</span><span>${v}%</span><div class="beam"><i style="width:calc(${v}% - 6px)"></i></div></div>`).join("")}</div><p class="small" style="margin-top:14px">Share of ${num(s.trials_read)} trials, estimated by the model.</p></div>
      </div>
    </section>
    <section class="card band"><div class="stack"><h2>Find the line that shuts older people out</h2><p>Paste draft criteria or a trial number. Margin marks each line that could exclude older adults and asks what the study team should.</p><p style="margin-top:18px"><a class="btn" href="/check">${icon("check")}Check a protocol</a></p></div>
      <div class="sheet">${[["Adults aged 18 to 70 years", "Upper age limit of 70", "Could health status decide instead?"], ["eGFR below 60 mL/min/1.73 m²", "Kidney function", "Does the drug's clearance justify this cut-off?"], ["Known allergy to the study drug"], ["Any condition that, in the investigator's opinion, makes the patient unsuitable", "Open-ended illness clause", "Can it be specific?"]]
        .map(([t, b, q], i) => `<div><em>${i + 1}</em><span>${b ? `<mark>${t}</mark>` : t}</span><small>${b ? `<b>${b}</b>${q}` : ""}</small></div>`).join("")}</div></section>
    <section class="card grid">
      <div class="head"><span class="tile">${icon("table")}</span><h2>Compare drugs</h2>
        <div class="seg" role="group" aria-label="Show drugs">${[["", "All", rows.length], ["under", "Clear shortfall", s.under], ["unclear", "Too close to call", rows.length - s.under - s.over]].map(([k, t, n]) => `<button data-only="${k}">${t} <small>${n}</small></button>`).join("")}</div>
        <label class="search">${icon("search")}<span class="sr">Filter drugs by name</span><input id="filter" type="search" placeholder="Filter by name"></label>
        <button class="btn quiet" id="csv">${icon("save")}Download CSV</button></div>
      <div class="scroll" tabindex="0" role="region" aria-label="Drug comparison"><table><thead><tr>
        ${[["name", "Drug", ""], ["gap", "Gap, points", "r"], ["", "Trials against users, with 95% intervals", "wide"], ["enrolled65", "In trials", "r"], ["users65", "Taking it", "r"], ["trials", "Patient trials", "r wide"], ["", "Reading", "wide"], ["", `<span class="sr">Open</span>`, "wide"]]
          .map(([k, t, c]) => `<th class="${c}" ${k ? `data-sort="${k}"><button>${t}</button>` : `>${t}`}</th>`).join("")}
      </tr></thead><tbody id="rows"></tbody></table></div>
      <div class="pager"><span id="count" role="status"></span><div class="seg" role="group" aria-label="Rows per page">${[10, 25, 0].map((n) => `<button data-size="${n}">${n || "All"}</button>`).join("")}</div><button class="btn quiet" id="prev">${icon("left")}Previous</button><button class="btn quiet" id="next">Next${icon("go")}</button></div>
    </section>`);
  enliven();

  const pick = (d) => { press($$("[data-pick]"), (b) => b.dataset.pick === d.key); fillCapsule(d.enrolled65, d.users65); };
  $$("[data-pick]").forEach((b) => { b.onclick = () => pick(picks.find((p) => p.key === b.dataset.pick)); });
  pick(picks[0]);

  /* chart: a map of every drug, or the same drugs in a ranked row */
  const plot = $("#plot"), YMAX = 80;
  let line = [], lit = null, mode = "map";
  const on = { under: true, unclear: true }, kind = (d) => (d.verdict === "unclear" ? "unclear" : "under"), seen = () => rows.filter((d) => on[kind(d)]);
  // How the drugs spread along an axis: a smoothed count, drawn as a ridge.
  const ridge = (values, max) => {
    const at = Array.from({ length: 61 }, (_, i) => values.reduce((n, v) => n + Math.exp(-(((i / 60 * max - v) / 4) ** 2) / 2), 0)), peak = Math.max(...at);
    return at.map((n) => n / peak);
  };
  const node = (d) => $(`[data-key="${CSS.escape(d.key)}"]`, plot);
  const light = (d) => {
    if (lit && node(lit)) { node(lit).classList.remove("lit"); node(lit).tabIndex = -1; }
    lit = d; const a = node(d), W = plot.clientWidth, H = plot.clientHeight; a.classList.add("lit"); a.tabIndex = 0;
    const tip = $(".tip", plot), x = mode === "map" ? d.users65 / 100 * W : (line.indexOf(d) + 0.5) / line.length * W, y = mode === "map" ? d.enrolled65 / YMAX * H : d.users65 / 100 * H;
    tip.innerHTML = `<header><strong>${esc(d.name)}</strong>${badge(d)}</header><div><span>In its trials</span><i style="--c:var(--teal);--v:${d.enrolled65}%"></i><b>${pct(d.enrolled65)}</b></div><div><span>Taking it</span><i style="--c:var(--old);--v:${d.users65}%"></i><b>${pct(d.users65)}</b></div><footer>${big(d.users)} US adults a year</footer>`;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${x + w + 44 > W ? Math.max(6, x - w - 36) : x + 36}px`;
    tip.style.top = `${Math.max(8, Math.min(H - h - 8, mode === "map" ? H - y - h - 22 : 10))}px`;
    if (mode === "map") {
      const at = plot.getBoundingClientRect(), L = at.left + parseFloat(tip.style.left), T = at.top + parseFloat(tip.style.top), t = { left: L, right: L + w, top: T, bottom: T + h };
      $$(".lbl", plot).forEach((n) => { n.hidden = false; const b = n.getBoundingClientRect(); n.hidden = b.left < t.right + 4 && b.right > t.left - 4 && b.top < t.bottom + 4 && b.bottom > t.top - 4; });
      Object.assign($(".cross.v", plot).style, { left: `${d.users65}%`, height: `${d.enrolled65 / YMAX * 100}%` });
      Object.assign($(".cross.h", plot).style, { bottom: `${d.enrolled65 / YMAX * 100}%`, width: `${d.users65}%` });
      const [cx, cy] = $$(".chip", plot);
      cx.textContent = pct(d.users65); cy.textContent = pct(d.enrolled65);
      Object.assign(cx.style, { left: `${d.users65}%`, top: "calc(100% + 5px)", translate: "-50%" }); Object.assign(cy.style, { bottom: `${d.enrolled65 / YMAX * 100}%`, right: "calc(100% + 5px)", translate: "0 50%" });
    }
  };
  const name = (d) => `${esc(d.name)}: ${pct(d.users65)} of users and ${pct(d.enrolled65)} of trial participants are 65 or over`;
  const radius = (d) => (plot.clientWidth < 500 ? 6 + 24 * Math.sqrt(d.users / most) : 8 + 32 * Math.sqrt(d.users / most)) / 2;
  const label = () => {
    // Name the most-used drugs. Try each side of the circle, and skip a label
    // that would touch another label or cover a sizeable circle.
    $$(".lbl", plot).forEach((n) => n.remove());
    const W = plot.clientWidth, H = plot.clientHeight, em = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, taken = [[0, 0, 270 * em, 54 * em], [W - 200 * em, H - 34 * em, W, H]];
    const spot = (o) => ({ x: o.users65 / 100 * W, y: H - o.enrolled65 / YMAX * H, r: radius(o) });
    let named = 0;
    for (const d of seen()) {
      if (named >= (W < 500 ? 0 : 16)) break;
      const c = spot(d), w = d.name.length * 6.6 * em, h = 13 * em;
      const box = [[c.x + c.r + 6, c.y - h / 2], [c.x - c.r - 6 - w, c.y - h / 2], [c.x - w / 2, c.y - c.r - h - 5], [c.x - w / 2, c.y + c.r + 5]]
        .map(([x, y]) => [x, y, x + w, y + h]).find((b) => b[0] > 4 && b[1] > 4 && b[2] < W - 4 && b[3] < H - 4
          && !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])
          && !seen().some((o) => { const p = spot(o); return o !== d && p.r > 7 && p.x + p.r > b[0] && p.x - p.r < b[2] && p.y + p.r > b[1] + 2 && p.y - p.r < b[3] - 2; }));
      if (!box) continue;
      named++; taken.push(box); plot.insertAdjacentHTML("beforeend", `<span class="lbl" style="left:calc(${d.users65}% + ${(box[0] - c.x).toFixed(1)}px);top:calc(${100 - d.enrolled65 / YMAX * 100}% + ${(box[1] - c.y).toFixed(1)}px)">${esc(d.name)}</span>`);
    }
  };
  const map = () => {
    line = seen().sort((a, b) => a.users65 - b.users65); plot.classList.remove("ranks");
    const across = ridge(line.map((d) => d.users65), 100), up = ridge(line.map((d) => d.enrolled65), YMAX);
    plot.innerHTML = `<svg viewBox="0 0 100 ${YMAX}" preserveAspectRatio="none" aria-hidden="true"><polygon class="zone" points="0,${YMAX} ${YMAX},0 100,0 100,${YMAX}"/><line class="even" x1="0" y1="${YMAX}" x2="${YMAX}" y2="0"/></svg>
      <svg class="spread x" viewBox="0 0 60 1" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1${across.map((n, i) => `L${i} ${(1 - n).toFixed(3)}`).join("")}L60 1"/></svg>
      <svg class="spread y" viewBox="0 0 1 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60${up.map((n, i) => `L${n.toFixed(3)} ${60 - i}`).join("")}L0 0"/></svg>
      <span class="tag" style="left:12px;top:10px">More older people in trials</span><span class="tag low" style="right:12px;bottom:10px;color:var(--old-ink)">Fewer older people in trials</span>
      ${[0, 25, 50, 75, 100].map((v) => `<span class="ax x" style="left:${v}%">${v}%</span>`).join("")}${[0, 20, 40, 60, 80].map((v) => `<span class="ax y" style="bottom:${v / YMAX * 100}%">${v}%</span>`).join("")}
      <span class="axt" style="right:0;top:calc(100% + 26px)">65 or over, among people taking it</span><span class="axt" style="left:12px;top:calc(10px + 1.35rem);font-weight:400;color:var(--ink-3)">65 or over, among people in its trials</span>
      <span class="cross v"></span><span class="cross h"></span><span class="chip"></span><span class="chip"></span>
      ${line.map((d) => `<a class="bub ${d.verdict === "unclear" ? "maybe" : ""}" href="${to.drug(d.key)}" data-key="${esc(d.key)}" tabindex="-1" aria-label="${name(d)}" style="left:${d.users65}%;bottom:${d.enrolled65 / YMAX * 100}%;--s:${(2 * radius(d)).toFixed(1)}px"></a>`).join("")}
      <div class="tip"></div>`;
    label();
    if (!calm) animate($$(".bub", plot), { scale: [0, 1] }, { delay: stagger(0.006), type: "spring", bounce: 0.25, duration: 0.6 });
    $("#key").innerHTML = `${toggles}<span class="read">Bigger circles mean more people take it. On the dashed line, trials would match users.</span>`;
    light(lit && line.includes(lit) ? lit : seen()[0]);
  };
  const toggles = `<button data-on="under"><i></i>Clear shortfall</button><button data-on="unclear"><i class="n"></i>Too close to call</button>`;
  const ranked = (by) => {
    line = seen().sort((a, b) => b[by] - a[by]); plot.classList.add("ranks");
    if (!$(".cols", plot)) {
      plot.innerHTML = `${[0, 25, 50, 75, 100].map((v) => `<span class="ax y" style="bottom:${v}%">${v}%</span>`).join("")}<div class="cols">${line.map((d) => {
        const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
        return `<a href="${to.drug(d.key)}" data-key="${esc(d.key)}" class="${d.verdict === "unclear" ? "maybe" : ""}" tabindex="-1" aria-label="${name(d)}"><u style="bottom:${lo}%;height:${hi - lo}%"></u><i style="bottom:${d.users65}%"></i><b style="bottom:${d.enrolled65}%"></b></a>`;
      }).join("")}</div><span class="axt" style="left:0;top:calc(100% + 9px)" id="from"></span><span class="axt" style="right:0;top:calc(100% + 9px)" id="till"></span><div class="tip"></div>`;
    }
    $("#from").textContent = by === "gap" ? "Widest gap" : "Most used"; $("#till").textContent = by === "gap" ? "Narrowest" : "Least used";
    line.forEach((d, i) => Object.assign(node(d).style, { left: `${i / line.length * 100}%`, width: `${100 / line.length}%` }));
    $("#key").innerHTML = `${toggles}<span class="read">Each line is one drug: from its trials (ring) up to the people who take it (dot), 65 or over.</span>`;
    light(line[Math.min(3, line.length - 1)]);
  };
  const draw = (to) => { mode = to; press($$("[data-view]"), (b) => b.dataset.view === to); if (to === "map") map(); else ranked(to);
    $$("[data-on]").forEach((b) => { const k = b.dataset.on; b.setAttribute("aria-pressed", String(on[k])); b.onclick = () => {
      on[k] = !on[k]; if (!on.under && !on.unclear) on[k === "under" ? "unclear" : "under"] = true;
      plot.innerHTML = ""; lit = lit && on[kind(lit)] ? lit : null; draw(mode); $(`[data-on="${k}"]`).focus(); }; }); };
  $$("[data-view]").forEach((b) => { b.onclick = () => draw(b.dataset.view); });
  const seek = (e) => { const a = e.target.closest("[data-key]"); if (a && a.dataset.key !== lit?.key) light(rows.find((d) => d.key === a.dataset.key)); };
  plot.addEventListener("pointerover", seek); plot.addEventListener("focusin", seek);
  plot.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); node(line[(line.indexOf(lit) + step + line.length) % line.length]).focus(); }
  });
  draw("map");
  let width = plot.clientWidth;
  const fit = new ResizeObserver(() => { if (!plot.isConnected) fit.disconnect(); else if (Math.abs(plot.clientWidth - width) > 8) { width = plot.clientWidth; draw(mode); } else if (mode === "map") { label(); light(lit); } });
  fit.observe(plot);

  /* table */
  let sort = "gap", down = true, only = "", size = 10, page = 0, found = [];
  const widest = Math.max(...rows.map((d) => d.gap));
  const table = () => {
    const q = $("#filter").value.trim().toLowerCase();
    found = rows.filter((d) => d.name.toLowerCase().includes(q) && (!only || d.verdict === only)).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : (sort === "gap" ? apart(a.users65, a.enrolled65) - apart(b.users65, b.enrolled65) : 0) || a[sort] - b[sort]) * (down ? -1 : 1));
    const per = size || found.length || 1, pages = Math.max(1, Math.ceil(found.length / per)); page = Math.min(page, pages - 1);
    $("#rows").innerHTML = found.slice(page * per, (page + 1) * per).map((d) => {
      const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65), no = d.verdict === "unclear", band = ([a, b], c) => `<s style="left:${a}%;width:${Math.max(0.6, b - a)}%;--c:var(--${c})"></s>`;
      return `<tr data-go="${to.drug(d.key)}"><td><a href="${to.drug(d.key)}">${esc(d.name)}</a><small>${big(d.users)} US adults a year</small></td>
        <td><div class="gap ${no ? "no" : ""}"><b>${apart(d.users65, d.enrolled65)}</b><i style="--v:${Math.max(0, d.gap) / widest * 100}%"></i></div></td>
        <td class="wide"><div class="track">${band(d.enrolled_ci, "teal")}${band(d.users_ci, "old")}<u style="left:${lo}%;width:${hi - lo}%"></u><i style="left:${d.users65}%"></i><b style="left:${d.enrolled65}%"></b></div></td>
        <td class="r">${pct(d.enrolled65)}</td><td class="r">${pct(d.users65)}</td><td class="r wide">${num(d.trials)}</td><td class="wide">${badge(d)}</td><td class="wide">${icon("go", "go")}</td></tr>`;
    }).join("") || `<tr><td colspan="8">No drug here matches that.${q ? ` <a href="${to.drug(q)}">Look up “${esc(q)}” live</a>` : ""}</td></tr>`;
    $$("[data-sort]").forEach((h) => { h.dataset.sort === sort ? h.setAttribute("aria-sort", down ? "descending" : "ascending") : h.removeAttribute("aria-sort"); });
    press($$("[data-only]"), (b) => b.dataset.only === only); press($$("[data-size]"), (b) => +b.dataset.size === size);
    $("#count").textContent = found.length ? `${page * per + 1} to ${Math.min(found.length, (page + 1) * per)} of ${found.length} drugs` : "No drugs";
    $("#prev").disabled = page === 0; $("#next").disabled = page >= pages - 1; $(".grid .scroll").scrollTop = 0;
  };
  const again = () => { page = 0; table(); };
  $$("[data-sort] button").forEach((b) => { b.onclick = () => { const k = b.parentElement.dataset.sort; down = k === sort ? !down : k !== "name"; sort = k; again(); }; });
  $$("[data-only]").forEach((b) => { b.onclick = () => { only = b.dataset.only; again(); }; });
  $$("[data-size]").forEach((b) => { b.onclick = () => { size = +b.dataset.size; again(); }; });
  $("#filter").oninput = again; $("#prev").onclick = () => { page--; table(); }; $("#next").onclick = () => { page++; table(); };
  $("#rows").onclick = (e) => { const row = e.target.closest("[data-go]"); if (row && !e.target.closest("a") && !String(getSelection())) visitPage(row.dataset.go); };
  $("#csv").onclick = () => {
    const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [["Drug", "Gap in points", "Trials 65+ %", "Users 65+ %", "US adults a year", "Patient trials", "Reading"], ...found.map((d) => [d.name, d.gap, d.enrolled65, d.users65, d.users, d.trials, d.verdict === "under" ? "Clear shortfall" : "Too close to call"])];
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" })), download: "margin-drugs.csv" });
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };
  table();
}

/* ---------- one drug ---------- */
function says(d) {
  if (!d.enrolled) return "Too few of its trials posted participants' ages to compare, but the criteria can still be read.";
  if (!d.users) return "The national survey has too few people taking this drug to say who uses it.";
  if (d.verdict === "under") return `Older people are ${apart(d.users.share65, d.enrolled.share65)} points scarcer in its trials than among the people who take it.`;
  if (d.verdict === "over") return "Older people are better represented in its trials than among the people who take it.";
  return "The two estimates overlap, so this isn't clear evidence of a difference.";
}
function crowd(share, title, note) {
  const old = Math.round(share);
  return `<div class="card">${head("people", `${old} in 100 ${title}`)}<div class="dots" role="img" aria-label="${old} of 100 people are 65 or over">${
    Array.from({ length: 100 }, (_, i) => `<i class="${i < old ? "old" : ""}"></i>`).join("")}</div><p class="small">${note}</p></div>`;
}
// Two needles on one scale: each arc is a 95% interval.
function dial(t, u) {
  const point = (v, r) => { const a = Math.PI * (1 - v / 100); return [280 + Math.cos(a) * r, 262 - Math.sin(a) * r]; };
  const arc = (a, b, r) => `M${point(a, r)}A${r} ${r} 0 0 1 ${point(b, r)}`;
  const side = (x, c, r) => `<path d="${arc(x.lo, Math.max(x.hi, x.lo + 0.8), r)}" stroke="var(${c})" stroke-width="26" stroke-linecap="butt"/><path d="M${point(x.share65, r - 21)}L${point(x.share65, r + 21)}" stroke="var(--ink)" stroke-width="5"/>`;
  return `<svg class="dial" viewBox="0 0 560 300" role="img" aria-label="Trials: 95% interval ${Math.round(t.lo)} to ${Math.round(t.hi)}. Users: ${Math.round(u.lo)} to ${Math.round(u.hi)}.">
    <path d="${arc(0, 100, 200)}" stroke="var(--well)" stroke-width="34" stroke-linecap="butt"/><path d="${arc(t.share65, u.share65, 164)}" stroke="var(--rim)" stroke-width="3" stroke-dasharray="3 8"/>
    ${Array.from({ length: 51 }, (_, i) => { const big5 = i % 5 === 0; return `<path d="M${point(i * 2, 225)}L${point(i * 2, big5 ? 238 : 231)}" stroke="var(--${big5 ? "ink-3" : "rim"})" stroke-width="2"/>`; }).join("")}
    ${[0, 50, 100].map((v) => { const [x, y] = point(v, 200); return `<text x="${x}" y="${v === 50 ? 14 : y + 32}" text-anchor="middle">${v}%</text>`; }).join("")}
    ${side(t, "--teal", 200)}${side(u, "--old", 200)}
    <text x="280" y="212" text-anchor="middle" style="font:700 66px Figtree;fill:var(--ink);letter-spacing:-3px">${apart(u.share65, t.share65)}</text><text x="280" y="240" text-anchor="middle">points apart</text></svg>`;
}

async function drug(name, current) {
  const slow = setTimeout(() => current() && show(`<section class="card stack" style="margin-top:4vh">${head("search", `Reading ${esc(name)}'s trials now`)}<p class="soft">It isn't in the index yet, so its trials are being fetched from ClinicalTrials.gov and read by the model. This can take up to a minute.</p></section>`), 350);
  let d, s;
  try { [d, s] = await Promise.all([load(`drug/${encodeURIComponent(name)}`), load("summary")]); } finally { clearTimeout(slow); }
  if (!current()) return;
  document.title = `${d.name} | Margin`;
  const top = Object.entries(d.barriers).sort((a, b) => b[1] - a[1]), both = d.users && d.enrolled, under = d.verdict === "under";
  const useNote = d.users && `About ${big(d.users.users)} US adults a year, from ${num(d.users.people)} survey respondents, 2021 to 2023.`;
  const triNote = d.enrolled && `${num(d.enrolled.people)} participants in the ${num(d.enrolled.trials)} patient trials that posted ages.`;
  const intro = `<div class="say"><p class="crumb"><a href="/">Drugs</a><span aria-hidden="true">/</span><span>${esc(d.name)}</span></p>
      ${d.via ? `<p class="note">${esc(d.via)} is a brand name. This is its active ingredient.</p>` : ""}<div class="row"><h1>${esc(d.name)}</h1>${both ? badge(d) : ""}</div><p class="lead soft">${says(d)}</p>
      <dl class="facts">${d.users ? `<div><dt>${icon("people")}US adults a year</dt><dd>${big(d.users.users)}</dd></div>` : ""}<div><dt>${icon("flask")}Patient trials</dt><dd>${num(d.trials)}${d.capped ? "+" : ""}</dd></div>${d.enrolled ? `<div><dt>${icon("age")}Participants with ages</dt><dd>${num(d.enrolled.people)}</dd></div>` : ""}</dl>
      ${d.live ? `<p class="small">Read live from ClinicalTrials.gov just now${d.capped ? ", from its first 500 trials" : ""}.</p>` : ""}<p><button class="btn quiet" id="copy">${icon("link")}<span>Copy link</span></button></p></div>`;
  await show(`
    <section class="${both ? "hero" : "title"}">${intro}${both ? `<div class="card">${head("pill", "Trials against users")}${capsule(`${Math.round(d.enrolled.share65)}% of people in its trials and ${Math.round(d.users.share65)}% of people taking it are 65 or over`)}</div>` : ""}</section>
    ${under ? `<section class="two">
      <div class="card" id="demo">${head("seat", "Who got a place", seatSwitch)}${seats(d.users.share65, d.enrolled.share65)}<p class="fact" aria-live="polite"></p></div>
      <div class="card fill">${head("dial", "How sure the gap is", `<p class="key"><span><i class="f"></i>In trials</span><span><i></i>Taking it</span></p>`)}
        ${dial(d.enrolled, d.users)}
        <div class="stack" style="margin-top:auto;padding-top:14px"><p>The two ranges don't touch, so the gap is unlikely to be chance. About <strong>${big(d.users.users * d.users.share65 / 100)}</strong> people aged 65 or over take it in the US each year.</p>
        <p class="small">Arcs show 95% intervals: ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)} for trials, ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)} for users. ${triNote} ${useNote}</p></div></div>
    </section>` : d.users || d.enrolled ? `<section class="two">
      ${d.enrolled ? crowd(d.enrolled.share65, "people in its trials were 65 or over", `${triNote} 95% interval ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)}.`) : ""}
      ${d.users ? crowd(d.users.share65, "people taking it are 65 or over", `${useNote} 95% interval ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)}.`) : ""}</section>` : ""}
    <section class="two">
      <div class="card fill">${head("shut", "What its trials restrict", `<p class="key"><span><i class="f"></i>This drug</span><span><i></i>All drugs</span></p>`)}
        <div class="beams">${top.map(([k, v]) => `<div>${icon(k)}<span>${LABEL[k]}</span><span>${v}%</span><div class="beam" title="All drugs: ${s.barriers[k]}%"><i style="width:calc(${v}% - 6px)"></i><em style="left:${s.barriers[k]}%"></em></div></div>`).join("")}</div>
        <p class="small" style="margin-top:16px">Share of trials with each kind of barrier, in ${num(d.read)} of its ${num(d.trials)}${d.capped ? "+" : ""} patient trials. Model estimates.</p></div>
      <div class="card">${head("list", "Trials to look at")}
        <div class="list">${d.examples.slice(0, 4).map((t) => `<a href="${to.trial(t.id)}"><strong>${esc(t.title)}</strong><span class="small">${esc(t.id)}${t.n ? `, ${num(t.n)} people` : ""}</span>${icon("go", "go")}${tags(t.barriers)}</a>`).join("")}</div></div>
    </section>`);
  enliven();
  if (both) fillCapsule(d.enrolled.share65, d.users.share65);
  if (under) wireSeats($("#demo"), d.name.toLowerCase(), d.users.share65, d.enrolled.share65);
  $("#copy").onclick = (e) => copy(e.currentTarget, location.origin + to.drug(d.key));
}

async function copy(button, text) {
  const word = $("span", button), was = word.textContent;
  try { await navigator.clipboard.writeText(text); word.textContent = "Copied"; } catch { word.textContent = "Couldn't copy"; }
  setTimeout(() => { word.textContent = was; }, 1600);
}

/* ---------- check a protocol ---------- */
const SAMPLE = `Inclusion Criteria:
- Adults aged 18 to 70 years with type 2 diabetes
- HbA1c between 7.5% and 10.5%
- Able to walk 400 metres without assistance

Exclusion Criteria:
- eGFR below 60 mL/min/1.73 m2
- History of heart failure, stroke or myocardial infarction
- Any malignancy within the past 5 years
- Current use of anticoagulants, diuretics or systemic corticosteroids
- Any condition that, in the investigator's opinion, makes the patient unsuitable
- Known allergy to the study drug`;

// One window holds the whole exchange: messages on the left, the review they
// open on the right, and the box to type in underneath. It lasts for the visit.
let draft = "", talk = [], open = -1, busy = false;

function tally(r) {
  const n = {};
  r.lines.forEach((l) => l.flags.forEach((f) => { n[f.type] = (n[f.type] || 0) + 1; }));
  return Object.entries(n).sort((a, b) => b[1] - a[1]);
}
const lineCount = (n) => `${n} line${n === 1 ? "" : "s"}`;
function answer(r) {
  const most = tally(r), total = r.lines.length;
  const lead = r.flagged ? `${r.flagged} of ${lineCount(total)} could turn older adults away.`
    : total === 1 ? "That line wasn't flagged." : `None of the ${total} lines was flagged.`;
  const top = most.filter(([, n]) => n === most[0][1]).map(([k]) => LABEL[k].toLowerCase());
  const about = !r.flagged ? "The model misses about one barrier in four, so read them yourself too."
    : top.length === 1 ? `The most common reason is ${top[0]}.` : "";
  const age = r.registry_age_flag ? ` Its registered upper age limit is ${r.max_age}.` : "";
  const who = r.enrolled65 != null ? ` ${pct(r.enrolled65)} of the ${num(r.enrolled_known)} people with a posted age were 65 or over.` : "";
  return `<strong>${lead}</strong> ${about}${age}${who}`;
}
const strip = (r, tag, more = () => "") => `<span class="strip" aria-hidden="true">${r.lines.map((l, i) => `<${tag} class="${l.flags.length ? "hit" : ""}" ${more(l, i)}></${tag}>`).join("")}</span>`;
function bubble(m, i) {
  if (m.me) return `<div class="turn me"><div class="said">${m.me}</div></div>`;
  return `<div class="turn"><img src="/mark.svg" alt="Margin"><div class="reply"><p class="${m.wait ? "wait" : m.bad ? "error" : ""}">${m.it}</p>${
    m.r ? `<button class="slip" data-open="${i}" aria-pressed="${i === open}">${strip(m.r, "i")}<span>${i === open ? "Showing now" : "Open this review"}</span>${icon("go", "go")}</button>` : ""}</div></div>`;
}
function review(r) {
  let section = "", doc = "";
  r.lines.forEach((line, i) => {
    if (line.section !== section) { section = line.section; doc += `<h3>${section === "inclusion" ? "Inclusion criteria" : "Exclusion criteria"}</h3>`; }
    doc += `<div class="crit" id="line-${i}" data-types="${line.flags.map((f) => f.type).join(" ")}"><em>${i + 1}</em><p>${line.flags.length ? `<mark>${esc(line.text)}</mark>` : esc(line.text)}</p>${
      line.flags.length ? `<ul>${line.flags.map((f) => `<li>${icon(f.type)}<strong>${esc(f.detail || f.label)}</strong><span>${esc(f.ask)}</span></li>`).join("")}</ul>` : ""}</div>`;
  });
  const source = r.id ? `<a class="btn quiet" href="https://clinicaltrials.gov/study/${esc(r.id)}" target="_blank" rel="noopener noreferrer">${icon("link")}${esc(r.id)}</a>` : "";
  return `<div class="top">${head("file", esc(r.id ? r.title : r.name), source + (r.flagged ? `<button class="btn quiet" id="copy">${icon("copy")}<span>Copy questions</span></button>` : ""))}
      ${strip(r, "a", (l, i) => `data-line="${i}" title="${esc(l.text.slice(0, 90))}"`)}
      ${r.flagged ? `<div class="chips" role="group" aria-label="Show"><button data-type="" aria-pressed="true">All<span>${r.lines.length}</span></button><button data-type="*" aria-pressed="false">${icon("flag")}Flagged<span>${r.flagged}</span></button>${
        tally(r).map(([k, n]) => `<button data-type="${k}" aria-pressed="false">${icon(k)}${LABEL[k]}<span>${n}</span></button>`).join("")}</div>` : ""}</div>
    <div class="pages" tabindex="0" role="region" aria-label="Reviewed criteria">
      ${r.registry_age_flag ? `<p class="note">${icon("age")}<span><strong>The registered upper age limit is ${r.max_age}.</strong> ${esc(r.registry_age_flag.ask)}</span></p>` : ""}
      <div class="doc">${doc}</div>
      <p class="small">${r.n ? `${num(r.n)} people took part. ` : ""}A flag is a question, not a verdict: many criteria protect patients. The model misses about one barrier in four, so read the unmarked lines too.</p></div>`;
}
function only(t) {
  press($$("#review [data-type]"), (x) => x.dataset.type === t);
  $$("#review .crit").forEach((c) => { const has = c.dataset.types.split(" ").filter(Boolean); c.hidden = t === "*" ? !has.length : Boolean(t) && !has.includes(t); });
  $$("#review .doc h3").forEach((h) => { let n = h.nextElementSibling, any = false; while (n && n.matches(".crit")) { any ||= !n.hidden; n = n.nextElementSibling; } h.hidden = !any; });
  $("#review .pages").scrollTop = 0;
}
function wireReview(r) {
  $$("#review [data-type]").forEach((b) => { b.onclick = () => only(b.dataset.type); });
  $$("#review [data-line]").forEach((a) => { a.onclick = () => {
    only("");
    const line = $(`#line-${a.dataset.line}`), pages = $("#review .pages"), behavior = calm ? "auto" : "smooth";
    $$("#review .here").forEach((x) => x.classList.remove("here")); line.classList.add("here");
    if (pages.scrollHeight > pages.clientHeight + 4) pages.scrollTo({ top: line.offsetTop - (pages.clientHeight - line.offsetHeight) / 2, behavior });
    else line.scrollIntoView({ block: "center", behavior });
  }; });
  const button = $("#review #copy");
  if (button) button.onclick = () => copy(button, r.lines.filter((l) => l.flags.length)
    .map((l) => `${l.text}\n${l.flags.map((f) => `  - ${f.detail || f.label}: ${f.ask}`).join("\n")}`).join("\n\n"));
}
// Redraw the conversation from what has been said so far.
function converse() {
  const thread = $("#thread");
  if (!thread) return;
  $(".window").classList.toggle("reviewing", Boolean(talk[open]?.r)); $("#fresh").hidden = !talk.length;
  thread.innerHTML = talk.length ? talk.map(bubble).join("") : `<div class="hello"><img src="/mark.svg" alt="" width="46" height="46"><h2>What should Margin read?</h2>
    <p class="soft">Paste a trial's eligibility criteria, or give its number. Margin marks the lines that could turn older adults away.</p>
    <div class="starters"><button id="sample">${icon("file")}<span><b>Example draft</b>Type 2 diabetes</span></button><a href="/check/NCT00805311">${icon("heart")}<span><b>NCT00805311</b>Carotid artery stenosis</span></a><a href="/check/NCT00481364">${icon("pill")}<span><b>NCT00481364</b>Atorvastatin in dialysis</span></a></div></div>`;
  const sample = $("#sample");
  if (sample) sample.onclick = () => send(SAMPLE);
  $$("[data-open]", thread).forEach((b) => { b.onclick = () => openReview(+b.dataset.open); });
  thread.scrollTop = thread.scrollHeight;
}
// On a phone the window grows with the page, so bring the newest message to the top.
const follow = () => requestAnimationFrame(() => {
  const t = $("#thread"), last = t && $(".turn:last-child", t);
  if (last && getComputedStyle(t).overflowY === "visible") scrollTo({ top: last.getBoundingClientRect().top + scrollY - 150, behavior: "instant" });
});
function openReview(i, quiet) {
  open = i; converse();
  const r = talk[i].r;
  $("#review").innerHTML = review(r); wireReview(r);
  const here = r.id ? to.trial(r.id) : "/check";
  if (location.pathname !== here) history.pushState(null, "", here);
  if (!calm) animate($$("#review .crit").slice(0, 14), { opacity: [0, 1] }, { duration: 0.3, delay: stagger(0.025) });
  if (!quiet) follow();
}
const ready = () => { const b = $("#ask .send"); if (b) b.disabled = busy || !$("#text").value.trim(); };
const count = () => { const t = $("#text"), n = t.value.length; if (!CSS.supports("field-sizing", "content")) { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; } $("#size").textContent = n ? `${num(n)} of 30,000 characters` : "Read in memory, never saved"; ready(); };
const say = (me, it, bad) => { talk.push({ me }, { it, bad }); converse(); follow(); };

async function ask(me, job, name) {
  if (busy) return;
  busy = true;
  const wait = { it: "Reading each line…", wait: true };
  talk.push({ me }, wait); converse(); follow(); ready(); $("#ask")?.classList.add("busy");
  const patience = setTimeout(() => { wait.it = "Still reading. A long protocol can take up to a minute here."; if ($("#thread")) converse(); }, 6000);
  let next;
  try { const r = await job(); next = { it: answer(r), r: { ...r, name } }; }
  catch (e) { next = { it: esc(e.message), bad: true }; }
  clearTimeout(patience); busy = false;
  const at = talk.indexOf(wait);
  if (at < 0) return;
  talk[at] = next;
  if (!$("#ask")) { if (next.r) open = at; return; }      // they left the page; it will be here when they return
  $("#ask").classList.remove("busy"); ready();
  if (next.r) openReview(at); else { converse(); follow(); }
}
const trialIn = (text) => text.match(/^(?:https?:\/\/(?:www\.)?clinicaltrials\.gov\/\S*?)?\b(NCT\d{8})\b\S*$/i)?.[1].toUpperCase();
const ASKED = { age: /\bages?\b|\bold/i, kidney: /kidney|renal/i, cognition: /memory|cognit|dementia/i, heart: /heart|stroke|cardi/i, cancer: /cancer|tumou?r/i,
  medicines: /medicine|drug|medication/i, function: /frail|life expect/i, open_ended: /open.ended|illness|vague/i };
const short = (text) => !text.includes("\n") && (text.length < 20 || /\?\s*$/.test(text));

function send(text) {
  const what = text.trim(), id = trialIn(what);
  if (!what || busy) return;
  draft = $("#text").value = ""; count();
  if (id) return recall(id);
  if (short(what)) {                 // a word or a question: filter the open review, or say what Margin reads
    const r = talk[open]?.r, kind = Object.keys(ASKED).find((k) => ASKED[k].test(what));
    const n = r && kind ? r.lines.filter((l) => l.flags.some((f) => f.type === kind)).length : 0;
    say(esc(what), n ? `Showing the ${n === 1 ? "line" : `${n} lines`} flagged for ${LABEL[kind].toLowerCase()}.` : r && kind ? `Nothing in this review is flagged for ${LABEL[kind].toLowerCase()}.`
      : "Margin reads eligibility criteria and can't answer questions. Paste the criteria, one per line, or give a trial number such as NCT00805311.");
    if (n) only(kind);
    return;
  }
  const lines = what.split("\n").filter((l) => l.trim());
  const first = (lines.find((l) => !/^\W*(inclusion|exclusion)/i.test(l)) || "Draft criteria").replace(/^[\s\-*•\d.)]+/, "");
  const sample = what === SAMPLE;
  ask(sample ? "<b>Example draft</b><small>Type 2 diabetes</small>" : `<b>${esc(first.length > 90 ? `${first.slice(0, 88)}…` : first)}</b><small>${lineCount(lines.length)} pasted</small>`,
    () => api("protocol", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: what }) }), sample ? "Example draft: type 2 diabetes" : "Your draft criteria");
}
function recall(id) {
  const seen = talk.findIndex((m) => m.r?.id === id);
  if (seen >= 0) openReview(seen, true);
  else ask(`<b>${esc(id)}</b><small>From ClinicalTrials.gov</small>`, () => load(`trial/${encodeURIComponent(id)}`));
}
async function takeFile(f) {
  if (!f) return;
  const words = f.size > 120000 ? null : await f.text().catch(() => null);
  if (words == null || words.length > 30000 || words.includes("\u0000") || !words.trim()) return say(`<b>${esc(f.name.slice(0, 60))}</b>`, "That file can't be read. Use a plain text file of up to 30,000 characters.", true);
  draft = $("#text").value = words; count(); $("#text").focus();
}

async function check(id, current) {
  if (!$(".window")) {
    await show(`<section class="card window">
      <header class="head"><span class="tile">${icon("chat")}</span><h1>Check a protocol</h1><button class="btn quiet" id="fresh" hidden>${icon("plus")}New check</button></header>
      <div id="thread" class="talk" role="log" aria-label="Conversation" tabindex="0"></div>
      <form id="ask" class="composer"><label class="sr" for="text">Eligibility criteria, or a trial number</label>
        <textarea id="text" rows="2" maxlength="30000" spellcheck="false" placeholder="Paste eligibility criteria, or type a trial number"></textarea>
        <div class="deck"><button type="button" class="round" id="attach" aria-label="Add a text file" title="Add a text file">${icon("clip")}</button><input type="file" id="file" accept=".txt,.md,text/plain" hidden>
          <span class="small" id="size"></span><button class="send" aria-label="Send" disabled>${icon("up")}</button></div></form>
      <div id="review" class="review"></div></section>`);
    if (!current()) return;
    const text = $("#text"), win = $(".window");
    text.value = draft; count(); converse(); $("#ask").classList.toggle("busy", busy);
    $("#ask").onsubmit = (e) => { e.preventDefault(); send(text.value); };
    text.oninput = () => { draft = text.value; count(); };
    // Enter sends a trial number or a short message. Criteria run over several lines, so they need Ctrl or Cmd.
    text.onkeydown = (e) => {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      if (e.metaKey || e.ctrlKey || (text.value.trim() && (short(text.value) || trialIn(text.value.trim())))) { e.preventDefault(); send(text.value); }
    };
    $("#fresh").onclick = () => {
      if (busy) return;
      talk = []; open = -1; draft = text.value = ""; $("#review").innerHTML = ""; count(); converse();
      if (location.pathname !== "/check") history.pushState(null, "", "/check");
      text.focus();
    };
    $("#attach").onclick = () => $("#file").click();
    $("#file").onchange = (e) => { const f = e.target.files[0]; takeFile(f); e.target.value = ""; };
    win.ondragover = (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); win.classList.add("drop"); } };
    win.ondragleave = (e) => { if (!win.contains(e.relatedTarget)) win.classList.remove("drop"); };
    win.ondrop = (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); win.classList.remove("drop"); takeFile(e.dataTransfer.files[0]); } };
  }
  if (!id) {                         // the bare address: a pasted draft's review if there is one, else just the chat
    const own = talk.findLastIndex((m) => m.r && !m.r.id);
    if (own >= 0) openReview(own, true); else { open = -1; converse(); }
  }
  else if (/^NCT\d{8}$/i.test(id)) recall(id.toUpperCase());
  else say(`<b>${esc(id.slice(0, 40))}</b>`, "That isn't a trial number. They look like NCT00805311.", true);
}

/* ---------- method ---------- */
async function method(current) {
  const s = await load("summary");
  if (!current()) return;
  const e = s.evaluation, f = (v) => v.toFixed(2);
  const bar = (name, k, m) => `<div>${name}<div class="track" role="img" aria-label="Keywords ${f(k)}, Margin ${f(m)}" title="Keywords ${f(k)}, Margin ${f(m)}"><u style="left:${100 * Math.min(k, m)}%;width:${100 * Math.abs(m - k)}%"></u><i style="left:${100 * k}%"></i><b style="left:${100 * m}%"></b></div><span>${f(k)} to <b>${f(m)}</b></span></div>`;
  await show(`
    <section class="title"><h1>How Margin works, and where it can be wrong</h1></section>
    <section class="card">
      <ol class="flow">
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-7 -4a4 4 0 1 1 8 0a4 4 0 1 1 -8 0M-12 10a9 9 0 0 1 18 0M6 -8a4 4 0 0 1 0 8M10 10a9 9 0 0 0 -4 -8"/></svg><h2>Who takes it</h2><strong class="fig">2021 to 23</strong><p>A US government survey of households, MEPS, covering every age and every kind of insurance. Drugs with fewer than 60 respondents are left out.</p><p class="small">Nursing homes aren't sampled, so the oldest users are under-counted. The drugs compared are Medicare's most used single-ingredient prescriptions; any other can be looked up, but isn't counted here.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-9 -11H9V11H-9zM-4 -4H4M-4 1H4M-4 6H1"/></svg><h2>Who took part</h2><strong class="fig" data-count="${s.participants_with_ages}">${num(s.participants_with_ages)}</strong><p>participants with posted ages, in ${num(s.trials_with_ages)} trials. Healthy-volunteer and phase 1 studies are excluded, because they recruit younger people by design.</p><p class="small">Only ${pct(100 * s.trials_with_ages / s.patient_trials)} of ${num(s.patient_trials)} patient trials posted ages in the standard table, and they may differ from the rest.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-11 8H11M-8 8V0M0 8V-10M8 8V-4"/></svg><h2>Is the gap real</h2><strong class="fig">${s.under} of ${s.compared}</strong><p>drugs show a clear shortfall. Margin claims a difference only where the two 95% intervals don't touch.</p><p class="small">Trials run worldwide and the survey is of the US. A gap doesn't show that a drug is unsafe.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-9 -11H4L9 -6V11H-9zM-4 0L-1 3L5 -4"/></svg><h2>What trials ask</h2><strong class="fig" data-count="${s.trials_read}">${num(s.trials_read)}</strong><p>trials read line by line. A small open language model, BGE-small, turns each criterion into numbers, and trained classifiers name the barriers it raises.</p><p class="small">Upper age limits are read by rule, not by the model.</p></li>
      </ol></section>
    <section class="two">
      <div class="card">${head("target", "How well it reads criteria")}
        <p>On ${e.test_criteria} criteria from trials it had never seen, it scored <strong>${f(e.model.f1)}</strong> F1 against <strong>${f(e.keywords.f1)}</strong> for keyword matching. The gain is between ${f(e.f1_gain_95ci[0])} and ${f(e.f1_gain_95ci[1])}, at 95% confidence.</p>
        <div class="eval">${bar("All barriers", e.keywords.f1, e.model.f1)}${Object.entries(e.per_barrier).map(([k, v]) => bar(LABEL[k], v.keywords[2], v.model[2])).join("")}</div>
        <p class="key small"><span><i class="k"></i>Keyword matching</span><span><i class="f"></i>Margin</span><span>F1 score, 0 to 1</span></p>
        <details><summary>See the numbers</summary><div class="scroll" tabindex="0" role="region" aria-label="Scores by barrier"><table><thead><tr><th>Barrier</th><th class="r">Examples</th><th class="r">Precision</th><th class="r">Recall</th><th class="r">F1</th><th class="r">Keyword F1</th></tr></thead><tbody>
          ${Object.entries(e.per_barrier).map(([k, v]) => `<tr><td>${LABEL[k]}</td><td class="r">${v.n}</td><td class="r">${f(v.model[0])}</td><td class="r">${f(v.model[1])}</td><td class="r">${f(v.model[2])}</td><td class="r">${f(v.keywords[2])}</td></tr>`).join("")}
        </tbody></table></div></details></div>
      <div class="side-stack" style="grid-template-columns:minmax(0,1fr)"><div class="card stack">${head("warn", "What to keep in mind")}
        <p class="note">${icon("warn")}<span><strong>No clinician has reviewed the labels.</strong> One AI-assisted annotator labelled ${e.train_criteria} training and ${e.test_criteria} test criteria. Some barriers have only a few test examples.</span></p>
        <p>The model misses about one barrier in four. Use it to start a conversation, not to approve a protocol.</p></div>
      <div class="card stack">${head("drop", "What we tested and dropped")}
        <p><strong>Medicare claims.</strong> An earlier version used them. Medicare mostly covers people over 65, so it overstated how old each drug's users are, and we replaced it.</p>
        <p><strong>A link to harm.</strong> We asked whether that earlier gap predicted more harm in older patients. Across eight versions of the test it didn't: where a link appeared it was weak, ran the other way, and vanished among the drugs with the most reports.</p></div></div>
    </section>`);
  enliven();
}

/* ---------- command palette ---------- */
const palette = $("#palette"), pq = $("#pq"), plist = $("#plist");
let options = [], at = 0;
function suggest(all) {
  const q = pq.value.trim(), low = q.toLowerCase(), id = q.toUpperCase();
  options = [];
  if (/^NCT\d{8}$/.test(id)) options.push([`Check trial ${id}`, "ClinicalTrials.gov", to.trial(id)]);
  options.push(...all.filter((d) => d.name.toLowerCase().includes(low))
    .sort((a, b) => b.name.toLowerCase().startsWith(low) - a.name.toLowerCase().startsWith(low) || b.users - a.users).slice(0, q ? 7 : 5)
    .map((d) => [d.name, d.gap == null ? `${num(d.trials)} trials` : `${pct(d.enrolled65)} in trials, ${pct(d.users65)} taking it`, to.drug(d.key)]));
  if (q && !options.some((o) => o[0].toLowerCase() === low) && !/^NCT/.test(id)) options.push([`Look up “${q}”`, "brand names work too", to.drug(low)]);
  options.push(...[["Check a protocol", "page", "/check"], ["Method", "page", "/method"]].filter((o) => o[0].toLowerCase().includes(low)));
  at = 0;
  plist.innerHTML = options.map((o, i) => `<li role="option" id="opt-${i}" data-i="${i}">${icon(o[2].startsWith("/drug") ? "pill" : o[2] === "/method" ? "flask" : "check")}<strong>${esc(o[0])}</strong><span>${esc(o[1])}</span></li>`).join("");
  mark();
}
function mark() {
  $$("li", plist).forEach((li, i) => li.setAttribute("aria-selected", i === at));
  pq.setAttribute("aria-activedescendant", `opt-${at}`); $(`#opt-${at}`)?.scrollIntoView({ block: "nearest" });
}
const go = () => { if (options[at]) { palette.close(); visitPage(options[at][2]); } };
async function openPalette() {
  if (palette.open) return;
  palette.showModal(); pq.value = ""; suggest([]);
  const all = await load("drugs").catch(() => []);
  suggest(all); pq.oninput = () => suggest(all);
}
$("#pform").onsubmit = (e) => { e.preventDefault(); go(); };
$("#pclose").onclick = () => palette.close();
palette.onclick = (e) => { if (e.target === palette) palette.close(); };
plist.onclick = (e) => { const li = e.target.closest("li"); if (li) { at = +li.dataset.i; go(); } };
pq.onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && options.length) { e.preventDefault(); at = (at + step + options.length) % options.length; mark(); }
};
$("#open").onclick = openPalette;
view.addEventListener("click", (e) => { if (e.target.closest("[data-find]")) openPalette(); });
if (/Mac|iPhone|iPad/.test(navigator.platform)) $("#combo").textContent = "⌘ K";
addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); openPalette(); }
});

/* ---------- routing, theme, light ---------- */
let visit = 0;
async function route() {
  const mine = ++visit, current = () => mine === visit;
  const [, page = "", raw = ""] = location.pathname.split("/");
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* a malformed link: use it as typed */ }
  const nav = { "": "drugs", drug: "drugs", check: "check", method: "method" }[page];
  $$("[data-nav]").forEach((a) => (a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  document.title = `${{ "": "Who gets left out of drug trials", drug: arg, check: "Check a protocol", method: "Method" }[page] ?? "Page not found"} | Margin`;
  try {
    if (page === "drug" && arg) await drug(arg, current);
    else if (page === "check") await check(arg, current);
    else if (page === "method") await method(current);
    else if (!page) await overview(current);
    else await show(`<section class="card stack" style="margin-top:4vh"><h1>There's no page here</h1><p class="soft">The address may be mistyped, or the page has moved.</p><div class="row"><a class="btn" href="/">See all drugs</a><a href="/check">Check a protocol</a></div></section>`);
  } catch (e) {
    const broken = e.constructor !== Error;         // a fault of ours, not a message for the reader
    if (broken) console.error(e);
    if (current()) await show(`<section class="card stack" style="margin-top:4vh"><h1>${esc(page === "drug" && !broken ? `Nothing for “${arg}”` : "That didn't load")}</h1>
      <p class="error">${esc(broken ? "Something went wrong on this page. Reload it, or start from the list of drugs." : e.message)}</p><div class="row"><button class="btn" data-find>${icon("search")}Find a drug</button><a href="/">See all drugs</a></div></section>`);
  }
}
function visitPage(path) {
  if (path !== location.pathname) history.pushState(null, "", path);
  scrollTo({ top: 0, behavior: "instant" });
  // Screen readers follow focus, so move it to the page that opened.
  route().then(() => { if (!view.contains(document.activeElement) && !palette.open) view.focus({ preventScroll: true }); });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='/']");
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  e.preventDefault(); visitPage(a.getAttribute("href"));
});
addEventListener("popstate", route);
// Links shared before pages had clean addresses still work.
if (location.hash.startsWith("#/")) history.replaceState(null, "", location.hash.slice(1));

$("#theme").onclick = () => {
  const root = document.documentElement;
  const flip = () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; pill?.paint(inks()); };
  if (document.startViewTransition) document.startViewTransition(flip); else flip();
  setTimeout(() => { try { localStorage.setItem("margin-theme", root.dataset.theme); } catch { /* not saved */ } }, 100);
};
view.addEventListener("pointermove", (e) => {
  const c = e.target.closest(".card");
  if (c) { const b = c.getBoundingClientRect(); c.style.setProperty("--mx", `${e.clientX - b.left}px`); c.style.setProperty("--my", `${e.clientY - b.top}px`); }
}, { passive: true });

// The people on the footer's horizon: marigold for about one in six, the share
// of trial participants aged 65 or over for the typical drug.
$("#crowd").innerHTML = Array.from({ length: 64 }, (_, i) => {
  const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  return `<i class="${i % 6 === 3 ? "old" : ""}" style="--t:${26 + r * 30}%"></i>`;
}).join("");
route();
