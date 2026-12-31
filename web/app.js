// Margin's client. Hash routes, so every drug and trial has a link to share:
//   #/            overview       #/drug/atorvastatin
//   #/check       paste criteria #/check/NCT01234567      #/method

const view = document.querySelector("#view");
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => Number(v).toLocaleString("en-US");
const pct = (v) => `${Math.round(v)}%`;
const big = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : num(Math.round(v / 1000) * 1000);
const to = { drug: (k) => `#/drug/${encodeURIComponent(k)}`, trial: (id) => `#/check/${encodeURIComponent(id)}` };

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
  const rows = all.filter((d) => d.gap != null).sort((a, b) => a.key.localeCompare(b.key));
  const picks = rows.filter((d) => d.verdict === "under").sort((a, b) => b.users - a.users).slice(0, 4);
  await show(`
    <section class="hero">
      <div class="say">
        <h1>Older people take the medicines. Younger people test them.</h1>
        <div class="stack">
          <p class="lead">For the typical drug here, <strong>${pct(s.median_users65)}</strong> of the adults who take it are 65 or over. Among people in its trials, it's <strong>${pct(s.median_enrolled65)}</strong>.</p>
          <p class="soft">Margin shows who was left out of each drug's trials, then finds the criteria that could have kept them out.</p>
          <div class="row"><a class="btn" href="#/check">Check a protocol</a><button class="btn quiet" data-find>Find a drug</button></div>
        </div>
      </div>
      <div class="glass panel" id="demo"></div>
    </section>
    <section class="glass panel">
      <div class="row"><h2 class="push">Every drug, both ages</h2>
        <span><i class="dot"></i>65 or over among people taking it</span><span><i class="dot t"></i>65 or over in its trials</span>
        <div class="seg" role="group" aria-label="Order drugs by"><button data-order="gap">Widest gap</button><button data-order="users">Most used</button><button data-order="users65">Oldest users</button></div></div>
      <div class="chartbox"><div class="chart">${[0, 25, 50, 75, 100].map((v) => `<div class="y" style="bottom:${v}%"><span>${v}%</span></div>`).join("")}
        <div class="cols">${rows.map((d) => {
          const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
          return `<a href="${to.drug(d.key)}" data-key="${esc(d.key)}" class="${d.verdict === "unclear" ? "maybe" : ""}" tabindex="-1"
            aria-label="${esc(d.name)}: ${pct(d.users65)} of users and ${pct(d.enrolled65)} of trial participants are 65 or over">
            <u style="bottom:${lo}%;height:${hi - lo}%"></u><i style="bottom:${d.users65}%"></i><b style="bottom:${d.enrolled65}%"></b></a>`;
        }).join("")}</div><div class="tip" id="tip"></div></div></div>
      <p class="small">Point at a column to read it, use the arrow keys to move along, and select one to open it. Faded drugs are too close to call.
        A clear shortfall of older people shows in ${s.under} of ${s.compared} drugs, and a clear excess in ${s.over || "none"}.</p>
    </section>
    <section class="glass panel">
      <div class="row"><h2 class="push">Compare drugs</h2><input class="filter" id="filter" type="search" placeholder="Filter by name" aria-label="Filter drugs by name"></div>
      <div class="scroll" style="margin-top:14px"><table><thead><tr>
        ${[["name", "Drug", ""], ["gap", "Gap, points", "r"], ["", "Trials and users, 65 or over", "wide"], ["enrolled65", "In trials", "r"], ["users65", "Taking it", "r"], ["users", "US adults a year", "r wide"], ["trials", "Patient trials", "r wide"]]
          .map(([k, t, c]) => `<th class="${c}" ${k ? `data-sort="${k}"><button>${t}</button>` : `>${t}`}</th>`).join("")}
      </tr></thead><tbody id="rows"></tbody></table></div>
      <p style="margin-top:18px"><button class="btn quiet" id="more"></button></p>
    </section>`);

  const demo = $("#demo");
  const pick = (d) => {
    demo.innerHTML = `<div class="row"><div class="seg push" role="group" aria-label="Drug">${picks.map((p) => `<button data-pick="${esc(p.key)}">${esc(p.name)}</button>`).join("")}</div>${seatSwitch}</div>
      ${seats(d.users65, d.enrolled65)}<p class="lead fact" aria-live="polite"></p><p style="margin-top:8px"><a href="${to.drug(d.key)}">See what ${esc(d.name)}'s trials ask for</a></p>`;
    press($$("[data-pick]", demo), (b) => b.dataset.pick === d.key);
    $$("[data-pick]", demo).forEach((b) => { b.onclick = () => { pick(picks.find((p) => p.key === b.dataset.pick)); $(`[data-pick="${CSS.escape(b.dataset.pick)}"]`, demo).focus(); }; });
    wireSeats(demo, d.name.toLowerCase(), d.users65, d.enrolled65);
  };
  pick(picks[0]);

  const cols = Object.fromEntries($$(".cols a").map((a) => [a.dataset.key, a])), tip = $("#tip"), chart = $(".chart");
  let line = [], lit = null;
  const light = (d) => {
    if (lit) { cols[lit.key].classList.remove("lit"); cols[lit.key].tabIndex = -1; }
    lit = d; const a = cols[d.key]; a.classList.add("lit"); a.tabIndex = 0;
    tip.innerHTML = `<strong>${esc(d.name)}</strong><div><span>People taking it</span><b>${pct(d.users65)}</b></div><div><span>People in its trials</span><b>${pct(d.enrolled65)}</b></div>`;
    const x = (line.indexOf(d) + 0.5) / line.length * chart.clientWidth;
    tip.style.translate = `${x > chart.clientWidth - 300 ? x - 280 : x + 20}px 0`;
  };
  const arrange = (by) => {
    line = [...rows].sort((a, b) => b[by] - a[by]);
    line.forEach((d, i) => { Object.assign(cols[d.key].style, { left: `${i / line.length * 100}%`, width: `${100 / line.length}%` }); });
    press($$("[data-order]"), (b) => b.dataset.order === by); light(line[0]);
  };
  $$("[data-order]").forEach((b) => { b.onclick = () => arrange(b.dataset.order); });
  const find = (e) => { const a = e.target.closest("[data-key]"); if (a) light(rows.find((d) => d.key === a.dataset.key)); };
  $(".cols").addEventListener("pointerover", find); $(".cols").addEventListener("focusin", find);
  $(".cols").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); cols[line[(line.indexOf(lit) + step + line.length) % line.length].key].focus(); }
  });
  arrange("gap");

  let sort = "gap", down = true, every = false;
  const table = () => {
    const q = $("#filter").value.trim().toLowerCase();
    const found = rows.filter((d) => d.name.toLowerCase().includes(q))
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a[sort] - b[sort]) * (down ? -1 : 1));
    $("#rows").innerHTML = (every || q ? found : found.slice(0, 10)).map((d) => {
      const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
      return `<tr><td><a href="${to.drug(d.key)}">${esc(d.name)}</a></td><td class="r">${d.verdict === "unclear" ? `<span class="small">too close to call</span>` : `<strong>${Math.round(d.gap)}</strong>`}</td>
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
  return `<div class="glass panel"><h2>${old} in 100 ${title}</h2><div class="dots" role="img" aria-label="${old} of 100 people are 65 or over">${
    Array.from({ length: 100 }, (_, i) => `<i class="${i < old ? "old" : ""}"></i>`).join("")}</div><p class="small">${note}</p></div>`;
}

async function drug(name, current) {
  const slow = setTimeout(() => current() && show(`<section class="glass panel stack" style="margin-top:4vh"><h2 role="status">Reading ${esc(name)}'s trials now</h2>
    <p class="soft">It isn't in the index yet, so its trials are being fetched from ClinicalTrials.gov and read by the model.</p></section>`), 350);
  let d, s;
  try { [d, s] = await Promise.all([load(`drug/${encodeURIComponent(name)}`), load("summary")]); } finally { clearTimeout(slow); }
  if (!current()) return;
  const top = Object.entries(d.barriers).sort((a, b) => b[1] - a[1]);
  const useNote = d.users && `About ${big(d.users.users)} US adults a year, from ${num(d.users.people)} survey respondents, 2021 to 2023.`;
  const triNote = d.enrolled && `${num(d.enrolled.people)} participants in the ${num(d.enrolled.trials)} patient trials that posted ages.`;
  const under = d.verdict === "under";
  const band = (x, cls, text) => `<span class="band ${cls}" style="left:${x.lo}%;width:${Math.max(x.hi - x.lo, 1)}%"></span><em style="left:${x.share65}%"></em><span class="n" style="left:clamp(48px,${x.share65}%,calc(100% - 48px))">${text}</span>`;
  await show(`
    <section class="title stack">
      ${d.via ? `<p class="note">${esc(d.via)} is a brand name. This is its active ingredient.</p>` : ""}
      <div class="row"><h1 class="push">${esc(d.name)}</h1><button class="btn quiet" id="copy">Copy link</button></div>
      <p class="lead">${says(d)}</p>
      ${d.live ? `<p class="small">Read live from ClinicalTrials.gov just now${d.capped ? ", from its first 500 trials" : ""}.</p>` : ""}
    </section>
    ${under ? `<section class="two">
      <div class="glass panel" id="demo"><div class="row"><h2 class="push">Who got a place</h2>${seatSwitch}</div>${seats(d.users.share65, d.enrolled.share65)}<p class="lead fact" aria-live="polite"></p></div>
      <div class="glass panel fill spread"><h2>Aged 65 or over</h2>
        <div class="pair"><div><strong class="b">${pct(d.enrolled.share65)}</strong>of people in its trials<p class="small">${triNote}</p></div>
          <div><strong class="o">${pct(d.users.share65)}</strong>of people taking it<p class="small">${useNote}</p></div></div>
        <div class="gauge" role="img" aria-label="Trials: 95% interval ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)}. Users: ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)}.">
          <span class="axis" style="translate:none"></span>${band(d.enrolled, "t", "Trials")}${band(d.users, "", "Users")}<span class="s" style="left:6px">0</span><span class="s" style="left:50%">50%</span><span class="s" style="left:calc(100% - 18px)">100%</span></div>
        <p class="lead">About <strong>${big(d.users.users * d.users.share65 / 100)}</strong> people aged 65 or over take it in the US each year.</p>
        <p class="small">Bars show 95% intervals: ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)} for trials, ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)} for users. They don't touch, so the gap is unlikely to be chance.</p></div>
    </section>` : d.users || d.enrolled ? `<section class="two">
      ${d.enrolled ? crowd(d.enrolled.share65, "people in its trials were 65 or over", `${triNote} 95% interval ${Math.round(d.enrolled.lo)} to ${Math.round(d.enrolled.hi)}.`) : ""}
      ${d.users ? crowd(d.users.share65, "people taking it are 65 or over", `${useNote} 95% interval ${Math.round(d.users.lo)} to ${Math.round(d.users.hi)}.`) : ""}</section>` : ""}
    <section class="two">
      <div class="glass panel fill"><h2>What its trials ask for</h2>
        <p class="soft" style="margin-top:8px">Share of trials with each kind of barrier, in ${num(d.read)} of its ${num(d.trials)}${d.capped ? "+" : ""} patient trials. The upright mark is the share across all drugs. These are model estimates.</p>
        <div class="beams">${top.map(([k, v]) => `<div><span>${LABEL[k]}</span><span>${v}%</span><div class="beam" title="All drugs: ${s.barriers[k]}%"><i style="width:${v}%"></i><em style="left:${s.barriers[k]}%"></em></div></div>`).join("")}</div></div>
      <div class="glass panel"><h2>Trials to look at</h2><p class="soft" style="margin-top:8px">Those with the most kinds of barrier. Open one to see the exact lines.</p>
        <div class="cards">${d.examples.slice(0, 4).map((t) => `<a href="${to.trial(t.id)}"><strong>${esc(t.title)}</strong><span class="small">${esc(t.id)}${t.n ? `, ${num(t.n)} people` : ""}</span>${tags(t.barriers)}</a>`).join("")}</div></div>
    </section>`);
  if (under) wireSeats($("#demo"), d.name.toLowerCase(), d.users.share65, d.enrolled.share65);
  $("#copy").onclick = (e) => copy(e.target, `${location.origin}${location.pathname}${to.drug(d.key)}`);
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
    <aside class="glass panel side stack">
      <div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" pathLength="100"/><circle cx="60" cy="60" r="50" pathLength="100" style="--p:${100 * r.flagged / r.lines.length}"/></svg>
        <div><strong>${r.flagged}</strong>of ${r.lines.length} lines<br>could exclude</div></div>
      <div class="strip" aria-hidden="true">${r.lines.map((l, i) => `<a data-line="${i}" class="${l.flags.length ? "hit" : ""}" title="${esc(l.text.slice(0, 90))}"></a>`).join("")}</div>
      ${r.flagged ? `<h3>Show only</h3><div class="chips"><button data-type="" aria-pressed="true">All lines</button><button data-type="*">Flagged</button>${
        Object.entries(count).map(([k, n]) => `<button data-type="${k}">${LABEL[k]} ${n}</button>`).join("")}</div>
      <button class="btn" id="copy">Copy the questions</button>` : ""}
      <p class="small">A flag is a question, not a verdict: many criteria protect patients. The model misses about one barrier in four, so read the unmarked lines too.</p>
    </aside>
    <div class="glass panel stack">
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
      <form id="paste" class="glass panel"><label for="text">Paste eligibility criteria</label>
        <div class="editor"><textarea id="text" maxlength="30000" spellcheck="false" placeholder="One criterion per line, with the headings Inclusion Criteria and Exclusion Criteria"></textarea></div>
        <div class="row" style="margin-top:14px"><button class="btn">Check criteria</button><button type="button" class="btn quiet" id="sample">Use an example</button><span class="small">Read in memory, never saved.</span></div></form>
      <form id="byid" class="glass panel"><label for="nct">Or check a registered trial</label>
        <input class="field" id="nct" placeholder="NCT01234567" maxlength="11" autocomplete="off" value="${esc(id || "")}">
        <p style="margin-top:14px"><button class="btn">Check trial</button></p>
        <p class="small" style="margin-top:16px">The number is on any ClinicalTrials.gov page. Try one of these:</p>
        <p class="stack" style="margin-top:8px"><a href="#/check/NCT00805311">Carotid artery stenosis</a><br><a href="#/check/NCT00481364">Atorvastatin in dialysis patients</a></p></form>
    </section><p id="msg" role="status"></p><div id="out"></div>`);
  if (!current()) return;
  $("#text").value = draft;
  const run = async (form, job) => {
    const button = $(".btn", form), msg = $("#msg");
    button.disabled = true; form.classList.add("busy"); msg.className = ""; msg.textContent = "Reading each line…";
    try {
      const r = await job();
      if (!button.isConnected) return;
      $("#out").innerHTML = report(r); wireReport(r); msg.textContent = "";
      $("#out").scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (e) { if (button.isConnected) { msg.className = "error"; msg.textContent = e.message; } }
    button.disabled = false; form.classList.remove("busy");
  };
  $("#sample").onclick = () => { $("#text").value = draft = SAMPLE; $("#paste").requestSubmit(); };
  $("#text").oninput = (e) => { draft = e.target.value; };
  $("#paste").onsubmit = (e) => { e.preventDefault(); run(e.currentTarget, () => api("protocol", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: $("#text").value }) })); };
  $("#byid").onsubmit = (e) => { e.preventDefault(); const link = to.trial($("#nct").value.trim().toUpperCase()); if (location.hash === link) route(); else location.hash = link; };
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
    <ol class="flow">
      <li class="glass"><h2>Who takes it</h2><b>2021–23</b><p>A US government survey of households, MEPS, covering every age and every kind of insurance. Drugs with fewer than 60 respondents are left out.</p><p class="small">Nursing homes aren't sampled, so the oldest users are under-counted.</p></li>
      <li class="glass"><h2>Who took part</h2><b>${num(s.participants_with_ages)}</b><p>participants with posted ages, in ${num(s.trials_with_ages)} trials. Healthy-volunteer and phase 1 studies are excluded, because they recruit younger people by design.</p><p class="small">Only ${pct(100 * s.trials_with_ages / s.patient_trials)} of ${num(s.patient_trials)} patient trials posted ages in the standard table, and they may differ from the rest.</p></li>
      <li class="glass"><h2>Is the gap real</h2><b>${s.under} of ${s.compared}</b><p>drugs show a clear shortfall. Margin claims a difference only where the two 95% intervals don't touch.</p><p class="small">Trials run worldwide and the survey is of the US. A gap doesn't show that a drug is unsafe.</p></li>
      <li class="glass"><h2>What trials ask</h2><b>${num(s.trials_read)}</b><p>trials read line by line. A small open language model, BGE-small, turns each criterion into numbers, and trained classifiers name the barriers it raises.</p><p class="small">Upper age limits are read by rule, not by the model.</p></li>
    </ol>
    <section class="two">
      <div class="glass panel"><h2>How well it reads criteria</h2>
        <p style="margin-top:10px">On ${e.test_criteria} criteria from trials it had never seen, it scored <strong>${f(e.model.f1)}</strong> F1 against <strong>${f(e.keywords.f1)}</strong> for keyword matching. The gain is between ${f(e.f1_gain_95ci[0])} and ${f(e.f1_gain_95ci[1])}, at 95% confidence.</p>
        <div class="eval">${bar("All barriers", e.keywords.f1, e.model.f1)}${Object.entries(e.per_barrier).map(([k, v]) => bar(LABEL[k], v.keywords[2], v.model[2])).join("")}</div>
        <p class="key small"><span><i class="k"></i>Keyword matching</span><span><i></i>Margin</span><span>F1 score, 0 to 1</span></p>
        <details><summary>See the numbers</summary><div class="scroll"><table><thead><tr><th>Barrier</th><th class="r">Examples</th><th class="r">Precision</th><th class="r">Recall</th><th class="r">F1</th><th class="r">Keyword F1</th></tr></thead><tbody>
          ${Object.entries(e.per_barrier).map(([k, v]) => `<tr><td>${LABEL[k]}</td><td class="r">${v.n}</td><td class="r">${f(v.model[0])}</td><td class="r">${f(v.model[1])}</td><td class="r">${f(v.model[2])}</td><td class="r">${f(v.keywords[2])}</td></tr>`).join("")}
        </tbody></table></div></details></div>
      <div class="halves"><div class="glass panel stack"><h2>What to keep in mind</h2>
        <p class="note"><strong>No clinician has reviewed the labels.</strong> One AI-assisted annotator labelled ${e.train_criteria} training and ${e.test_criteria} test criteria. Some barriers have only a few test examples.</p>
        <p>The model misses about one barrier in four. Use it to start a conversation, not to approve a protocol.</p></div>
      <div class="glass panel stack"><h2>What we tested and dropped</h2>
        <p><strong>Medicare claims.</strong> An earlier version used them. Medicare mostly covers people over 65, so it overstated how old each drug's users are, and we replaced it.</p>
        <p><strong>A link to harm.</strong> We asked whether that earlier gap predicted more harm in older patients. Across eight versions of the test it didn't: where a link appeared it was weak, ran the other way, and vanished among the drugs with the most reports.</p></div></div>
    </section>`);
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
  options.push(...[["Check a protocol", "page", "#/check"], ["Method", "page", "#/method"]].filter((o) => o[0].toLowerCase().includes(low)));
  at = 0;
  plist.innerHTML = options.map((o, i) => `<li role="option" id="opt-${i}" data-i="${i}"><strong>${esc(o[0])}</strong><span>${esc(o[1])}</span></li>`).join("");
  mark();
}
function mark() {
  $$("li", plist).forEach((li, i) => li.setAttribute("aria-selected", i === at));
  pq.setAttribute("aria-activedescendant", `opt-${at}`); $(`#opt-${at}`)?.scrollIntoView({ block: "nearest" });
}
const go = () => { if (options[at]) { palette.close(); location.hash = options[at][2]; } };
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
  const [, page = "", raw = ""] = location.hash.split("/");
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* a malformed link: use it as typed */ }
  const nav = { "": "drugs", drug: "drugs", check: "check", method: "method" }[page];
  $$("[data-nav]").forEach((a) => (a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  document.title = `${{ drug: arg, check: "Check a protocol", method: "Method" }[page] || "Who gets left out of drug trials"} | Margin`;
  scrollTo({ top: 0, behavior: "instant" });
  try {
    if (page === "drug" && arg) await drug(arg, current);
    else if (page === "check") await check(arg, current);
    else if (page === "method") await method(current);
    else await overview(current);
  } catch (e) {
    if (current()) await show(`<section class="glass panel stack" style="margin-top:4vh"><h1>${esc(page === "drug" ? `Nothing for “${arg}”` : "That didn't load")}</h1>
      <p class="error">${esc(e.message)}</p><div class="row"><button class="btn" data-find>Find a drug</button><a href="#/">See all drugs</a></div></section>`);
  }
}
$("#theme").onclick = () => {
  const root = document.documentElement;
  const flip = () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; };
  if (document.startViewTransition) document.startViewTransition(flip); else flip();
  setTimeout(() => { try { localStorage.setItem("margin-theme", root.dataset.theme); } catch { /* not saved */ } }, 100);
};
view.addEventListener("pointermove", (e) => {
  const g = e.target.closest(".glass");
  if (g) { const b = g.getBoundingClientRect(); g.style.setProperty("--mx", `${e.clientX - b.left}px`); g.style.setProperty("--my", `${e.clientY - b.top}px`); }
}, { passive: true });
addEventListener("hashchange", route);
route();
