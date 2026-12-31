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
const big = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : num(Math.round(v / 1000) * 1000);
const to = { drug: (k) => `/drug/${encodeURIComponent(k)}`, trial: (id) => `/check/${encodeURIComponent(id)}` };

const LABEL = {
  age: "Upper age limit", kidney: "Kidney function", cognition: "Memory or cognition",
  heart: "Heart or stroke history", cancer: "Cancer history", medicines: "Other medicines",
  function: "Frailty or life expectancy", open_ended: "Open-ended illness clause",
};

async function api(path, options) {
  let res;
  try { res = await fetch(`/api/${path}`, options); }
  catch { throw new Error("Can't reach the Margin service. Check your connection and try again."); }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(typeof body?.detail === "string" ? body.detail
      : "Paste at least 20 characters, and no more than 30,000.");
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
const tags = (list) => `<span class="tags">${list.map((b) => `<b>${LABEL[b]}</b>`).join("")}</span>`;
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
  <div class="halves"><div><strong class="big" id="pt"></strong><span>of people in its trials<br>were 65 or over</span></div><div><strong class="big o" id="pu"></strong><span>of people taking it<br>are 65 or over</span></div></div></div>`;
async function fillCapsule(trials, users) {
  const canvas = $("#pill");
  for (const [id, v] of [["#pt", trials], ["#pu", users]]) {
    const el = $(id), from = parseInt(el.textContent, 10) || 0;
    if (calm) el.textContent = pct(v); else animate(from, v, { duration: 0.8, onUpdate: (n) => { el.textContent = pct(n); } });
  }
  if (!pill || pill.canvas !== canvas) {
    pill?.destroy(); pill = null;
    try {
      const { mount } = await import("/vendor/capsule.js");
      if (!canvas.isConnected) return;
      pill = Object.assign(mount(canvas, { still: calm }), { canvas }); pill.paint(inks());
    } catch { canvas.hidden = true; return; }      // no WebGL: the figures below still tell the story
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
        <div class="row"><a class="btn" href="/check">Check a protocol</a><button class="btn quiet" data-find>Find a drug</button></div></div>
      <div><div class="choose"><div class="seg" role="group" aria-label="Fill the capsule with">${picks.map((p) => `<button data-pick="${esc(p.key)}">${esc(p.name)}</button>`).join("")}</div></div>
        ${capsule("A capsule filled with people. One half shows the people in the drug's trials, the other the people who take it. Marigold marks those 65 or over.")}</div>
    </section>
    <section class="bento">
      <div class="card fill"><div class="head"><h2>${s.compared} drugs, and who was in their trials</h2><div class="seg" role="group" aria-label="Chart"><button data-view="map">Map</button><button data-view="gap">Widest gap</button><button data-view="users">Most used</button></div></div>
        <div class="plot" id="plot"></div>
        <p class="key" id="key"></p></div>
      <div class="side-stack">
        <div class="card"><h2>Clear shortfall of older people</h2><strong class="big" style="margin-top:18px"><span data-count="${s.under}">${s.under}</span> <span class="of">of ${s.compared} drugs</span></strong>
          <div class="waffle" aria-hidden="true">${Array.from({ length: s.compared }, (_, i) => `<i class="${i < s.under ? "" : "no"}"></i>`).join("")}</div>
          <p class="small">The other ${s.compared - s.under} are too close to call. ${s.over ? `${s.over} show` : "None show"} a clear excess.</p></div>
        <div class="card fill"><h2>What trials restrict most</h2><p class="small" style="margin:6px 0 20px">Share of ${num(s.trials_read)} trials, estimated by the model</p>
          <div class="beams">${top.map(([k, v]) => `<div><span>${LABEL[k]}</span><span>${v}%</span><div class="beam"><i style="width:calc(${v}% - 6px)"></i></div></div>`).join("")}</div></div>
      </div>
    </section>
    <section class="card band"><div class="stack"><h2 style="font-size:clamp(28px,2.700vw,46px)">Find the line that shuts older people out</h2><p class="lead">Paste draft criteria or a trial number. Margin marks each line that could exclude older adults and asks what the study team should.</p><p><a class="btn" href="/check">Check a protocol</a></p></div>
      <div class="sheet"><div><span><mark>Adults aged 18 to 70 years</mark></span><small><b>Upper age limit of 70</b>Could health status decide instead?</small></div>
        <div><span><mark>eGFR below 60 mL/min/1.73 m²</mark></span><small><b>Kidney function</b>Does the drug's clearance justify this cut-off?</small></div>
        <div><span>Known allergy to the study drug</span><small></small></div>
        <div><span><mark>Any condition that, in the investigator's opinion, makes the patient unsuitable</mark></span><small><b>Open-ended illness clause</b>Can it be specific?</small></div></div></section>
    <section class="card">
      <div class="head"><h2>Compare drugs</h2><input class="filter" id="filter" type="search" placeholder="Filter by name" aria-label="Filter drugs by name"></div>
      <div class="scroll"><table><thead><tr>
        ${[["name", "Drug", ""], ["gap", "Gap, points", "r"], ["", "Trials and users, 65 or over", "wide"], ["enrolled65", "In trials", "r"], ["users65", "Taking it", "r"], ["users", "US adults a year", "r wide"], ["trials", "Patient trials", "r wide"]]
          .map(([k, t, c]) => `<th class="${c}" ${k ? `data-sort="${k}"><button>${t}</button>` : `>${t}`}</th>`).join("")}
      </tr></thead><tbody id="rows"></tbody></table></div>
      <p style="margin-top:18px"><button class="btn quiet" id="more"></button></p>
    </section>`);
  enliven();

  const pick = (d) => { press($$("[data-pick]"), (b) => b.dataset.pick === d.key); fillCapsule(d.enrolled65, d.users65); };
  $$("[data-pick]").forEach((b) => { b.onclick = () => pick(picks.find((p) => p.key === b.dataset.pick)); });
  pick(picks[0]);

  /* chart: a map of every drug, or the same drugs in a ranked row */
  const plot = $("#plot"), YMAX = 80;
  let line = [], lit = null, mode = "map";
  const node = (d) => $(`[data-key="${CSS.escape(d.key)}"]`, plot);
  const light = (d) => {
    if (lit && node(lit)) { node(lit).classList.remove("lit"); node(lit).tabIndex = -1; }
    lit = d; const a = node(d), W = plot.clientWidth, H = plot.clientHeight; a.classList.add("lit"); a.tabIndex = 0;
    const tip = $(".tip", plot), x = mode === "map" ? d.users65 / 100 * W : (line.indexOf(d) + 0.5) / line.length * W, y = mode === "map" ? d.enrolled65 / YMAX * H : d.users65 / 100 * H;
    tip.innerHTML = `<strong>${esc(d.name)}</strong><div><span>In its trials</span><b>${pct(d.enrolled65)}</b></div><div><span>Taking it</span><b>${pct(d.users65)}</b></div><div><span>US adults a year</span><b>${big(d.users)}</b></div>`;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${x + w + 44 > W ? Math.max(6, x - w - 36) : x + 36}px`;
    tip.style.top = `${Math.max(8, Math.min(H - h - 8, mode === "map" ? H - y - h - 22 : 10))}px`;
    if (mode === "map") {
      const t = tip.getBoundingClientRect();
      $$(".lbl", plot).forEach((n) => { const b = n.getBoundingClientRect(); n.hidden = b.left < t.right + 4 && b.right > t.left - 4 && b.top < t.bottom + 4 && b.bottom > t.top - 4; });
      Object.assign($(".cross.v", plot).style, { left: `${d.users65}%`, height: `${d.enrolled65 / YMAX * 100}%` });
      Object.assign($(".cross.h", plot).style, { bottom: `${d.enrolled65 / YMAX * 100}%`, width: `${d.users65}%` });
      const [cx, cy] = $$(".chip", plot);
      cx.textContent = pct(d.users65); cy.textContent = pct(d.enrolled65);
      Object.assign(cx.style, { left: `${d.users65}%`, top: "calc(100% + 5px)", translate: "-50%" }); Object.assign(cy.style, { bottom: `${d.enrolled65 / YMAX * 100}%`, right: "calc(100% + 5px)", translate: "0 50%" });
    }
  };
  const name = (d) => `${esc(d.name)}: ${pct(d.users65)} of users and ${pct(d.enrolled65)} of trial participants are 65 or over`;
  const radius = (d) => (plot.clientWidth < 500 ? 6 + 24 * Math.sqrt(d.users / most) : 9 + 40 * Math.sqrt(d.users / most)) / 2;
  const label = () => {
    // Name the most-used drugs. Try each side of the circle, and skip a label
    // that would touch another label or cover a sizeable circle.
    $$(".lbl", plot).forEach((n) => n.remove());
    const W = plot.clientWidth, H = plot.clientHeight, taken = [[0, 0, 300, 64], [W - 220, H - 40, W, H]];
    const spot = (o) => ({ x: o.users65 / 100 * W, y: H - o.enrolled65 / YMAX * H, r: radius(o) });
    let named = 0;
    for (const d of rows) {
      if (named >= (W < 500 ? 0 : 16)) break;
      const c = spot(d), w = d.name.length * 8, h = 16;
      const box = [[c.x + c.r + 6, c.y - h / 2], [c.x - c.r - 6 - w, c.y - h / 2], [c.x - w / 2, c.y - c.r - h - 5], [c.x - w / 2, c.y + c.r + 5]]
        .map(([x, y]) => [x, y, x + w, y + h]).find((b) => b[0] > 4 && b[1] > 4 && b[2] < W - 4 && b[3] < H - 4
          && !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])
          && !rows.some((o) => { const p = spot(o); return o !== d && p.r > 7 && p.x + p.r > b[0] && p.x - p.r < b[2] && p.y + p.r > b[1] + 2 && p.y - p.r < b[3] - 2; }));
      if (!box) continue;
      named++; taken.push(box); plot.insertAdjacentHTML("beforeend", `<span class="lbl" style="left:calc(${d.users65}% + ${(box[0] - c.x).toFixed(1)}px);top:calc(${100 - d.enrolled65 / YMAX * 100}% + ${(box[1] - c.y).toFixed(1)}px)">${esc(d.name)}</span>`);
    }
  };
  const map = () => {
    line = [...rows].sort((a, b) => a.users65 - b.users65);
    plot.innerHTML = `<svg viewBox="0 0 100 ${YMAX}" preserveAspectRatio="none" aria-hidden="true"><polygon class="zone" points="0,${YMAX} ${YMAX},0 100,0 100,${YMAX}"/><line class="even" x1="0" y1="${YMAX}" x2="${YMAX}" y2="0"/></svg>
      <span class="tag" style="left:14px;top:14px">More older people in trials</span><span class="tag low" style="right:14px;bottom:14px;color:var(--old-ink)">Fewer older people in trials</span>
      ${[0, 25, 50, 75, 100].map((v) => `<span class="ax x" style="left:${v}%">${v}%</span>`).join("")}${[0, 20, 40, 60, 80].map((v) => `<span class="ax y" style="bottom:${v / YMAX * 100}%">${v}%</span>`).join("")}
      <span class="axt" style="right:0;top:calc(100% + 29px)">65 or over, among people taking it</span><span class="axt" style="left:14px;top:40px;font-size:14px;color:var(--ink-3)">65 or over, among people in its trials</span>
      <span class="cross v"></span><span class="cross h"></span><span class="chip"></span><span class="chip"></span>
      ${rows.map((d) => `<a class="bub ${d.verdict === "unclear" ? "maybe" : ""}" href="${to.drug(d.key)}" data-key="${esc(d.key)}" tabindex="-1" aria-label="${name(d)}" style="left:${d.users65}%;bottom:${d.enrolled65 / YMAX * 100}%;--s:${(2 * radius(d)).toFixed(1)}px"></a>`).join("")}
      <div class="tip"></div>`;
    label();
    if (!calm) animate($$(".bub", plot), { scale: [0, 1] }, { delay: stagger(0.006), type: "spring", bounce: 0.25, duration: 0.6 });
    $("#key").innerHTML = `<span><i></i>Clear shortfall</span><span><i class="n"></i>Too close to call</span><span>Bigger circles mean more people take it. On the dashed line, trials would match users.</span>`;
    light(rows[0]);
  };
  const ranked = (by) => {
    line = [...rows].sort((a, b) => b[by] - a[by]);
    if (!$(".cols", plot)) {
      plot.innerHTML = `${[0, 25, 50, 75, 100].map((v) => `<span class="ax y" style="bottom:${v}%">${v}%</span>`).join("")}<div class="cols">${rows.map((d) => {
        const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
        return `<a href="${to.drug(d.key)}" data-key="${esc(d.key)}" class="${d.verdict === "unclear" ? "maybe" : ""}" tabindex="-1" aria-label="${name(d)}"><u style="bottom:${lo}%;height:${hi - lo}%"></u><i style="bottom:${d.users65}%"></i><b style="bottom:${d.enrolled65}%"></b></a>`;
      }).join("")}</div><div class="tip"></div>`;
    }
    line.forEach((d, i) => Object.assign(node(d).style, { left: `${i / line.length * 100}%`, width: `${100 / line.length}%` }));
    $("#key").innerHTML = `<span><i></i>65 or over among people taking it</span><span><i class="t"></i>65 or over in its trials</span><span>Faded drugs are too close to call.</span>`;
    light(line[Math.min(3, line.length - 1)]);
  };
  const draw = (to) => { mode = to; press($$("[data-view]"), (b) => b.dataset.view === to); if (to === "map") map(); else ranked(to); };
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
  let sort = "gap", down = true, every = false;
  const table = () => {
    const q = $("#filter").value.trim().toLowerCase();
    const found = rows.filter((d) => d.name.toLowerCase().includes(q)).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a[sort] - b[sort]) * (down ? -1 : 1));
    $("#rows").innerHTML = (every || q ? found : found.slice(0, 10)).map((d) => {
      const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
      return `<tr><td><a href="${to.drug(d.key)}">${esc(d.name)}</a></td><td class="r">${d.verdict === "unclear" ? `<span class="small">too close</span>` : `<span class="gapn">${Math.round(d.gap)}</span>`}</td>
        <td class="wide"><div class="track"><u style="left:${lo}%;width:${hi - lo}%"></u><i style="left:${d.users65}%"></i><b style="left:${d.enrolled65}%"></b></div></td>
        <td class="r">${pct(d.enrolled65)}</td><td class="r">${pct(d.users65)}</td><td class="r wide">${big(d.users)}</td><td class="r wide">${num(d.trials)}</td></tr>`;
    }).join("") || `<tr><td colspan="7">No drug here matches that. <a href="${to.drug(q)}">Look up “${esc(q)}” live</a></td></tr>`;
    $$("[data-sort]").forEach((h) => { h.dataset.sort === sort ? h.setAttribute("aria-sort", down ? "descending" : "ascending") : h.removeAttribute("aria-sort"); });
    $("#more").hidden = Boolean(q); $("#more").textContent = every ? "Show fewer" : `Show all ${rows.length} drugs`;
  };
  $$("[data-sort] button").forEach((b) => { b.onclick = () => { const k = b.parentElement.dataset.sort; down = k === sort ? !down : k !== "name"; sort = k; table(); }; });
  $("#filter").oninput = table; $("#more").onclick = () => { every = !every; table(); }; table();
}

/* ---------- one drug ---------- */
function says(d) {
  if (!d.enrolled) return "Too few of its trials posted participants' ages to compare, but the criteria can still be read.";
  if (!d.users) return "The national survey has too few people taking this drug to say who uses it.";
  if (d.verdict === "under") return `Older people are ${Math.round(d.gap)} points scarcer in its trials than among the people who take it.`;
  if (d.verdict === "over") return "Older people are better represented in its trials than among the people who take it.";
  return "The two estimates overlap, so this isn't clear evidence of a difference.";
}
function crowd(share, title, note) {
  const old = Math.round(share);
  return `<div class="card"><div class="head"><h2>${old} in 100 ${title}</h2></div><div class="dots" role="img" aria-label="${old} of 100 people are 65 or over">${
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
    <text x="280" y="212" text-anchor="middle" style="font:700 66px Figtree;fill:var(--ink);letter-spacing:-3px">${Math.round(u.share65 - t.share65)}</text><text x="280" y="240" text-anchor="middle">points apart</text></svg>`;
}

async function drug(name, current) {
  const slow = setTimeout(() => current() && show(`<section class="card stack" style="margin-top:4vh"><h2 role="status">Reading ${esc(name)}'s trials now</h2>
    <p class="soft">It isn't in the index yet, so its trials are being fetched from ClinicalTrials.gov and read by the model.</p></section>`), 350);
  let d, s;
  try { [d, s] = await Promise.all([load(`drug/${encodeURIComponent(name)}`), load("summary")]); } finally { clearTimeout(slow); }
  if (!current()) return;
  const top = Object.entries(d.barriers).sort((a, b) => b[1] - a[1]), both = d.users && d.enrolled, under = d.verdict === "under";
  const useNote = d.users && `About ${big(d.users.users)} US adults a year, from ${num(d.users.people)} survey respondents, 2021 to 2023.`;
  const triNote = d.enrolled && `${num(d.enrolled.people)} participants in the ${num(d.enrolled.trials)} patient trials that posted ages.`;
  const head = `<div class="say">${d.via ? `<p class="note">${esc(d.via)} is a brand name. This is its active ingredient.</p>` : ""}<h1>${esc(d.name)}</h1><p class="lead soft">${says(d)}</p>
      ${d.live ? `<p class="small">Read live from ClinicalTrials.gov just now${d.capped ? ", from its first 500 trials" : ""}.</p>` : ""}<p><button class="btn quiet" id="copy">Copy link</button></p></div>`;
  await show(`
    <section class="title ${both ? "dhero" : ""}">${head}${both ? capsule(`${Math.round(d.enrolled.share65)}% of people in its trials and ${Math.round(d.users.share65)}% of people taking it are 65 or over`) : ""}</section>
    ${under ? `<section class="two">
      <div class="card" id="demo"><div class="head"><h2>Who got a place</h2>${seatSwitch}</div>${seats(d.users.share65, d.enrolled.share65)}<p class="lead fact" aria-live="polite"></p></div>
      <div class="card fill"><div class="head"><h2>How sure the gap is</h2><p class="key"><span><i class="f"></i>In trials</span><span><i></i>Taking it</span></p></div>
        ${dial(d.enrolled, d.users)}
        <div class="stack" style="margin-top:auto;padding-top:22px"><p class="lead">The two ranges don't touch, so the gap is unlikely to be chance. About <strong>${big(d.users.users * d.users.share65 / 100)}</strong> people aged 65 or over take it in the US each year.</p>
        <p class="small">Arcs show 95% intervals: ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)} for trials, ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)} for users. ${triNote} ${useNote}</p></div></div>
    </section>` : d.users || d.enrolled ? `<section class="two">
      ${d.enrolled ? crowd(d.enrolled.share65, "people in its trials were 65 or over", `${triNote} 95% interval ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)}.`) : ""}
      ${d.users ? crowd(d.users.share65, "people taking it are 65 or over", `${useNote} 95% interval ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)}.`) : ""}</section>` : ""}
    <section class="two">
      <div class="card fill"><div class="head"><h2>What its trials restrict</h2><p class="key"><span><i class="f"></i>This drug</span><span><i></i>All drugs</span></p></div>
        <div class="beams">${top.map(([k, v]) => `<div><span>${LABEL[k]}</span><span>${v}%</span><div class="beam" title="All drugs: ${s.barriers[k]}%"><i style="width:calc(${v}% - 6px)"></i><em style="left:${s.barriers[k]}%"></em></div></div>`).join("")}</div>
        <p class="small" style="margin-top:22px">Share of trials with each kind of barrier, in ${num(d.read)} of its ${num(d.trials)}${d.capped ? "+" : ""} patient trials. Model estimates.</p></div>
      <div class="card"><div class="head"><h2>Trials to look at</h2><p class="small">Most kinds of barrier first</p></div>
        <div class="list">${d.examples.slice(0, 4).map((t) => `<a href="${to.trial(t.id)}"><strong>${esc(t.title)}</strong><span class="small">${esc(t.id)}${t.n ? `, ${num(t.n)} people` : ""}</span>${tags(t.barriers)}</a>`).join("")}</div></div>
    </section>`);
  enliven();
  if (both) fillCapsule(d.enrolled.share65, d.users.share65);
  if (under) wireSeats($("#demo"), d.name.toLowerCase(), d.users.share65, d.enrolled.share65);
  $("#copy").onclick = (e) => copy(e.target, location.origin + to.drug(d.key));
}

async function copy(button, text) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Couldn't copy"; }
  setTimeout(() => { button.textContent = was; }, 1600);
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
let draft = "";

function report(r) {
  let section = "", doc = "";
  r.lines.forEach((line, i) => {
    if (line.section !== section) { section = line.section; doc += `<h3>${section === "inclusion" ? "Inclusion criteria" : "Exclusion criteria"}</h3>`; }
    doc += `<div class="crit" id="line-${i}" data-types="${line.flags.map((f) => f.type).join(" ")}"><p>${line.flags.length ? `<mark>${esc(line.text)}</mark>` : esc(line.text)}</p>${
      line.flags.length ? `<ul>${line.flags.map((f) => `<li><strong>${esc(f.detail || f.label)}</strong><span>${f.ask}</span></li>`).join("")}</ul>` : ""}</div>`;
  });
  const count = {};
  r.lines.forEach((l) => l.flags.forEach((f) => { count[f.type] = (count[f.type] || 0) + 1; }));
  return `<section class="report">
    <aside class="card side stack">
      <div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tick" cx="60" cy="60" r="57" pathLength="100"/><circle cx="60" cy="60" r="47" pathLength="100"/><circle class="val" cx="60" cy="60" r="47" pathLength="100" style="--p:${100 * r.flagged / r.lines.length}"/></svg>
        <div><strong class="big">${r.flagged}</strong>of ${r.lines.length} lines<br>could exclude</div></div>
      <div class="strip" aria-hidden="true">${r.lines.map((l, i) => `<a data-line="${i}" class="${l.flags.length ? "hit" : ""}" title="${esc(l.text.slice(0, 90))}"></a>`).join("")}</div>
      ${r.flagged ? `<h3>Show only</h3><div class="chips"><button data-type="" aria-pressed="true">All lines</button><button data-type="*">Flagged</button>${
        Object.entries(count).map(([k, n]) => `<button data-type="${k}">${LABEL[k]} ${n}</button>`).join("")}</div>
      <button class="btn" id="copy">Copy the questions</button>` : ""}
      <p class="small">A flag is a question, not a verdict: many criteria protect patients. The model misses about one barrier in four, so read the unmarked lines too.</p>
    </aside>
    <div class="card stack">
      ${r.id ? `<h2>${esc(r.title)}</h2><p class="soft"><a href="https://clinicaltrials.gov/study/${esc(r.id)}" target="_blank" rel="noopener noreferrer">${esc(r.id)}</a>${r.n ? `, ${num(r.n)} participants` : ""}.${
        r.enrolled65 != null ? ` ${pct(r.enrolled65)} of the ${num(r.enrolled_known)} with a posted age were 65 or over.` : ""}</p>` : ""}
      ${r.registry_age_flag ? `<p class="note"><strong>The registered upper age limit is ${r.max_age}.</strong> ${r.registry_age_flag.ask}</p>` : ""}
      <div class="doc">${doc}</div></div></section>`;
}
function wireReport(r) {
  $$("[data-type]").forEach((b) => { b.onclick = () => {
    const t = b.dataset.type; press($$("[data-type]"), (x) => x === b);
    $$(".crit").forEach((c) => { const has = c.dataset.types.split(" ").filter(Boolean); c.hidden = t === "*" ? !has.length : Boolean(t) && !has.includes(t); });
  }; });
  $$("[data-line]").forEach((a) => { a.onclick = () => {
    const all = $("[data-type='']"); if (all) all.click();
    const c = $(`#line-${a.dataset.line}`); $$(".here").forEach((x) => x.classList.remove("here")); c.classList.add("here"); c.scrollIntoView({ block: "center", behavior: "smooth" });
  }; });
  const button = $("#out #copy");
  if (button) button.onclick = () => copy(button, r.lines.filter((l) => l.flags.length)
    .map((l) => `${l.text}\n${l.flags.map((f) => `  - ${f.detail || f.label}: ${f.ask}`).join("\n")}`).join("\n\n"));
}

async function check(id, current) {
  await show(`
    <section class="title stack"><h1>Check a protocol</h1><p class="lead">Find the criteria that would turn older adults away, before the trial starts.</p></section>
    <section class="entry">
      <form id="paste" class="card"><label for="text">Paste eligibility criteria</label>
        <div class="editor"><textarea id="text" maxlength="30000" spellcheck="false" placeholder="One criterion per line, with the headings Inclusion Criteria and Exclusion Criteria"></textarea></div>
        <div class="row" style="margin-top:14px"><button class="btn">Check criteria</button><button type="button" class="btn quiet" id="sample">Use an example</button><span class="small">Read in memory, never saved.</span></div></form>
      <form id="byid" class="card"><label for="nct">Or check a registered trial</label>
        <input class="field" id="nct" placeholder="NCT01234567" maxlength="11" autocomplete="off" value="${esc(id || "")}">
        <p style="margin-top:14px"><button class="btn">Check trial</button></p>
        <p class="small" style="margin-top:16px">The number is on any ClinicalTrials.gov page. Try one of these:</p>
        <p class="stack" style="margin-top:8px"><a href="/check/NCT00805311">Carotid artery stenosis</a><br><a href="/check/NCT00481364">Atorvastatin in dialysis patients</a></p></form>
    </section><p id="msg" role="status"></p><div id="out"></div>`);
  if (!current()) return;
  $("#text").value = draft;
  const run = async (form, job) => {
    const button = $(".btn", form), msg = $("#msg");
    button.disabled = true; form.classList.add("busy"); msg.className = ""; msg.textContent = "Reading each line…";
    try {
      const r = await job();
      if (!button.isConnected) return;
      $("#out").innerHTML = report(r); wireReport(r); if (!calm) animate($$("#out .crit"), { opacity: [0, 1], x: [-10, 0] }, { duration: 0.35, delay: stagger(0.03) }); msg.textContent = "";
      $("#out").scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (e) { if (button.isConnected) { msg.className = "error"; msg.textContent = e.message; } }
    button.disabled = false; form.classList.remove("busy");
  };
  $("#sample").onclick = () => { $("#text").value = draft = SAMPLE; $("#paste").requestSubmit(); };
  $("#text").oninput = (e) => { draft = e.target.value; };
  $("#paste").onsubmit = (e) => { e.preventDefault(); run(e.currentTarget, () => api("protocol", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: $("#text").value }) })); };
  $("#byid").onsubmit = (e) => { e.preventDefault(); const link = to.trial($("#nct").value.trim().toUpperCase()); visitPage(link); };
  if (id) await run($("#byid"), () => load(`trial/${encodeURIComponent(id)}`));
}

/* ---------- method ---------- */
async function method(current) {
  const s = await load("summary");
  if (!current()) return;
  const e = s.evaluation, f = (v) => v.toFixed(2);
  const bar = (name, k, m) => `<div><strong>${name}</strong><div class="track" role="img" aria-label="Keywords ${f(k)}, Margin ${f(m)}" title="Keywords ${f(k)}, Margin ${f(m)}"><u style="left:${100 * Math.min(k, m)}%;width:${100 * Math.abs(m - k)}%"></u><i style="left:${100 * k}%"></i><b style="left:${100 * m}%"></b></div></div>`;
  await show(`
    <section class="title"><h1>How Margin works, and where it can be wrong</h1></section>
    <section class="card">
      <ol class="flow">
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-7 -4a4 4 0 1 1 8 0a4 4 0 1 1 -8 0M-12 10a9 9 0 0 1 18 0M6 -8a4 4 0 0 1 0 8M10 10a9 9 0 0 0 -4 -8"/></svg><h2>Who takes it</h2><strong class="big">2021 to 23</strong><p>A US government survey of households, MEPS, covering every age and every kind of insurance. Drugs with fewer than 60 respondents are left out.</p><p class="small">Nursing homes aren't sampled, so the oldest users are under-counted.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-9 -11H9V11H-9zM-4 -4H4M-4 1H4M-4 6H1"/></svg><h2>Who took part</h2><strong class="big" data-count="${s.participants_with_ages}">${num(s.participants_with_ages)}</strong><p>participants with posted ages, in ${num(s.trials_with_ages)} trials. Healthy-volunteer and phase 1 studies are excluded, because they recruit younger people by design.</p><p class="small">Only ${pct(100 * s.trials_with_ages / s.patient_trials)} of ${num(s.patient_trials)} patient trials posted ages in the standard table, and they may differ from the rest.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-11 8H11M-8 8V0M0 8V-10M8 8V-4"/></svg><h2>Is the gap real</h2><strong class="big">${s.under} of ${s.compared}</strong><p>drugs show a clear shortfall. Margin claims a difference only where the two 95% intervals don't touch.</p><p class="small">Trials run worldwide and the survey is of the US. A gap doesn't show that a drug is unsafe.</p></li>
        <li><svg class="node" viewBox="-32 -32 64 64" aria-hidden="true"><circle class="halo" r="30"/><circle r="24"/><path d="M-9 -11H4L9 -6V11H-9zM-4 0L-1 3L5 -4"/></svg><h2>What trials ask</h2><strong class="big" data-count="${s.trials_read}">${num(s.trials_read)}</strong><p>trials read line by line. A small open language model, BGE-small, turns each criterion into numbers, and trained classifiers name the barriers it raises.</p><p class="small">Upper age limits are read by rule, not by the model.</p></li>
      </ol></section>
    <section class="two">
      <div class="card"><h2>How well it reads criteria</h2>
        <p style="margin-top:10px">On ${e.test_criteria} criteria from trials it had never seen, it scored <strong>${f(e.model.f1)}</strong> F1 against <strong>${f(e.keywords.f1)}</strong> for keyword matching. The gain is between ${f(e.f1_gain_95ci[0])} and ${f(e.f1_gain_95ci[1])}, at 95% confidence.</p>
        <div class="eval">${bar("All barriers", e.keywords.f1, e.model.f1)}${Object.entries(e.per_barrier).map(([k, v]) => bar(LABEL[k], v.keywords[2], v.model[2])).join("")}</div>
        <p class="key small"><span><i class="k"></i>Keyword matching</span><span><i class="f"></i>Margin</span><span>F1 score, 0 to 1</span></p>
        <details><summary>See the numbers</summary><div class="scroll"><table><thead><tr><th>Barrier</th><th class="r">Examples</th><th class="r">Precision</th><th class="r">Recall</th><th class="r">F1</th><th class="r">Keyword F1</th></tr></thead><tbody>
          ${Object.entries(e.per_barrier).map(([k, v]) => `<tr><td>${LABEL[k]}</td><td class="r">${v.n}</td><td class="r">${f(v.model[0])}</td><td class="r">${f(v.model[1])}</td><td class="r">${f(v.model[2])}</td><td class="r">${f(v.keywords[2])}</td></tr>`).join("")}
        </tbody></table></div></details></div>
      <div class="side-stack" style="grid-template-columns:minmax(0,1fr)"><div class="card stack"><h2>What to keep in mind</h2>
        <p class="note"><strong>No clinician has reviewed the labels.</strong> One AI-assisted annotator labelled ${e.train_criteria} training and ${e.test_criteria} test criteria. Some barriers have only a few test examples.</p>
        <p>The model misses about one barrier in four. Use it to start a conversation, not to approve a protocol.</p></div>
      <div class="card stack"><h2>What we tested and dropped</h2>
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
    .map((d) => [d.name, d.gap == null ? "criteria only" : `${pct(d.enrolled65)} in trials, ${pct(d.users65)} taking it`, to.drug(d.key)]));
  if (q && !options.some((o) => o[0].toLowerCase() === low) && !/^NCT/.test(id)) options.push([`Look up “${q}”`, "brand names work too", to.drug(low)]);
  options.push(...[["Check a protocol", "page", "/check"], ["Method", "page", "/method"]].filter((o) => o[0].toLowerCase().includes(low)));
  at = 0;
  plist.innerHTML = options.map((o, i) => `<li role="option" id="opt-${i}" data-i="${i}"><strong>${esc(o[0])}</strong><span>${esc(o[1])}</span></li>`).join("");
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
  document.title = `${{ drug: arg, check: "Check a protocol", method: "Method" }[page] || "Who gets left out of drug trials"} | Margin`;
  try {
    if (page === "drug" && arg) await drug(arg, current);
    else if (page === "check") await check(arg, current);
    else if (page === "method") await method(current);
    else await overview(current);
  } catch (e) {
    if (current()) await show(`<section class="card stack" style="margin-top:4vh"><h1>${esc(page === "drug" ? `Nothing for “${arg}”` : "That didn't load")}</h1>
      <p class="error">${esc(e.message)}</p><div class="row"><button class="btn" data-find>Find a drug</button><a href="/">See all drugs</a></div></section>`);
  }
}
function visitPage(path) {
  if (path !== location.pathname) history.pushState(null, "", path);
  scrollTo({ top: 0, behavior: "instant" }); route();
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
