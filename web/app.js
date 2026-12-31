// Margin's client. Hash routes, so every drug and trial has a link to share:
//   #/            overview       #/drug/atorvastatin
//   #/check       paste criteria #/check/NCT01234567      #/method

const view = document.querySelector("#view");
const $ = (s, root = document) => root.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => Number(v).toLocaleString("en-US");
const pct = (v) => `${Math.round(v)}%`;
const big = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : num(Math.round(v / 1000) * 1000);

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

const tags = (list) => `<span class="tags">${list.map((b) => `<b>${LABEL[b]}</b>`).join("")}</span>`;

/* ---------- overview ---------- */
let order = "gap";

async function overview(current) {
  const [s, all] = await Promise.all([load("summary"), load("drugs")]);
  if (!current()) return;
  const rows = all.filter((d) => d.gap != null);
  view.innerHTML = `
    <section class="pad split">
      <h1>Older people take the medicines. Younger people test them.</h1>
      <div class="stack">
        <p>For the typical drug here, <strong>${pct(s.median_users65)}</strong> of the adults who take it are 65 or over.
          Among people in its trials, it's <strong>${pct(s.median_enrolled65)}</strong>.</p>
        <p class="soft">Margin shows that difference for each drug, then reads the trial criteria to find what kept older people out.</p>
        <p><a class="btn" style="display:inline-block;text-decoration:none" href="#/check">Check a protocol</a></p>
      </div>
    </section>
    <section class="pad tint">
      <div class="key">
        <h2 style="margin-right:auto">Share of people aged 65 or over, ${s.compared} drugs</h2>
        <span><i></i>People taking it</span><span><i class="trial"></i>People in its trials</span>
        <div class="seg" role="group" aria-label="Order drugs by">
          <button data-order="gap">Widest gap</button><button data-order="users">Most used</button></div>
      </div>
      <p class="readout" id="readout" aria-live="polite"></p>
      <div class="chart"><div id="grid"></div><div class="cols" id="cols"></div></div>
      <p class="small">Each column is a drug: point at one to read it, or select it to open. Faded columns are drugs where the
        two estimates overlap, so no difference is claimed. A clear shortfall shows in ${s.under} of ${s.compared} drugs, and a clear excess in ${s.over || "none"}.</p>
    </section>
    <section class="pad stack">
      <h2>All ${s.compared} drugs</h2>
      <div class="scroll"><table>
        <thead><tr><th>Drug</th><th class="r">Users 65+</th><th class="r">Trial participants 65+</th>
          <th class="r">Gap, points</th><th>Difference</th><th class="r">US adults taking it, per year</th><th class="r">Patient trials</th></tr></thead>
        <tbody id="rows"></tbody></table></div>
    </section>`;
  $("#grid").innerHTML = [0, 25, 50, 75, 100].map((v) =>
    `<div class="y" style="bottom:${v}%"><span>${v}%</span></div>`).join("");

  const draw = () => {
    rows.sort((a, b) => (order === "gap" ? b.gap - a.gap : b.users - a.users));
    document.querySelectorAll("[data-order]").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.order === order));
    $("#cols").innerHTML = rows.map((d, i) => {
      const lo = Math.min(d.users65, d.enrolled65), hi = Math.max(d.users65, d.enrolled65);
      return `<a href="#/drug/${encodeURIComponent(d.key)}" data-i="${i}" class="${d.verdict === "unclear" ? "maybe" : ""}"
        aria-label="${esc(d.name)}: ${pct(d.users65)} of users and ${pct(d.enrolled65)} of trial participants are 65 or over">
        <u style="bottom:${lo}%;height:${hi - lo}%"></u><i style="bottom:${d.users65}%"></i><b style="bottom:${d.enrolled65}%"></b></a>`;
    }).join("");
    $("#rows").innerHTML = rows.map((d) => `<tr>
      <td><a href="#/drug/${encodeURIComponent(d.key)}">${esc(d.name)}</a></td>
      <td class="r">${pct(d.users65)}</td><td class="r">${pct(d.enrolled65)}</td><td class="r"><strong>${Math.round(d.gap)}</strong></td>
      <td>${{ under: "Fewer older people in trials", over: "More older people in trials", unclear: "Too close to call" }[d.verdict]}</td>
      <td class="r">${big(d.users)}</td><td class="r">${num(d.trials)}</td></tr>`).join("");
    read(0);
  };
  const read = (i) => {
    const d = rows[i];
    $("#readout").textContent = `${d.name}: ${pct(d.users65)} of people taking it are 65 or over, ${pct(d.enrolled65)} of people in its trials`;
  };
  for (const type of ["pointerover", "focusin"]) {
    $("#cols").addEventListener(type, (e) => {
      const col = e.target.closest("[data-i]");
      if (col) read(+col.dataset.i);
    });
  }
  $(".seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-order]");
    if (b) { order = b.dataset.order; draw(); }
  });
  draw();
}

/* ---------- one drug ---------- */
function crowd(share, title, note) {
  const old = Math.round(share);
  const dots = Array.from({ length: 100 }, (_, i) => `<i class="${i < old ? "old" : ""}"></i>`).join("");
  return `<div class="crowd"><h2><em>${old} in 100</em>${title}</h2>
    <div class="dots" role="img" aria-label="${old} of 100 people are 65 or over">${dots}</div><p class="small">${note}</p></div>`;
}

function says(d) {
  if (!d.enrolled) return "Too few of its trials posted participants' ages to compare, but the criteria can still be read.";
  if (!d.users) return "The national survey has too few people taking this drug to say who uses it.";
  if (d.verdict === "under") return `Older people are ${Math.round(d.gap)} points scarcer in its trials than among the people who take it.`;
  if (d.verdict === "over") return "Older people are better represented in its trials than among the people who take it.";
  return "The two estimates overlap, so this isn't clear evidence of a difference.";
}

async function drug(name, current) {
  wait(`Looking up ${name}. A drug that isn't indexed takes a few seconds, because its trials are read now.`);
  const d = await load(`drug/${encodeURIComponent(name)}`);
  if (!current()) return;
  const top = Object.entries(d.barriers).sort((a, b) => b[1] - a[1]);
  const range = (x) => `95% interval ${Math.round(x.lo)} to ${Math.round(x.hi)}`;
  view.innerHTML = `
    <section class="pad stack">
      ${d.via ? `<p class="note">${esc(d.via)} is a brand name. This is its active ingredient.</p>` : ""}
      <h1>${esc(d.name)}</h1>
      <p style="font-size:clamp(19px,1.5vw,24px)">${says(d)}</p>
      ${d.live ? `<p class="small">Read live from ClinicalTrials.gov just now${d.capped ? ", from its first 500 trials" : ""}.</p>` : ""}
      ${d.users || d.enrolled ? `<div class="crowds" style="margin-top:34px">
        ${d.users ? crowd(d.users.share65, "people taking it are 65 or over",
          `About ${big(d.users.users)} US adults a year. ${range(d.users)}, from ${num(d.users.people)} survey respondents, 2021 to 2023.`) : ""}
        ${d.enrolled ? crowd(d.enrolled.share65, "people in its trials were 65 or over",
          `${num(d.enrolled.people)} participants in the ${num(d.enrolled.trials)} patient trials that posted ages. ${range(d.enrolled)}.`) : ""}
      </div>` : ""}
    </section>
    <section class="pad tint two">
      <div><h2>What its trials ask for</h2>
        <p class="soft" style="margin-top:8px">Share of trials with at least one criterion of each kind, in ${num(d.read)} of its ${num(d.trials)}${d.capped ? "+" : ""} patient trials. Read by Margin's language model, so treat these as estimates.</p>
        <div class="bars">${top.map(([k, v]) => `<div>${LABEL[k]}<span><i style="width:${v}%"></i></span><strong class="r">${v}%</strong></div>`).join("")}</div>
      </div>
      <div><h2>Trials to look at</h2>
        <p class="soft" style="margin-top:8px">Those with the most kinds of barrier. Open one to see the exact lines.</p>
        <div class="scroll"><table><thead><tr><th>Trial</th><th>Barriers found</th></tr></thead><tbody>
        ${d.examples.slice(0, 5).map((t) => `<tr><td><a href="#/check/${esc(t.id)}">${esc(t.title)}</a><br><span class="small">${esc(t.id)}${t.n ? `, ${num(t.n)} people` : ""}</span></td><td>${tags(t.barriers)}</td></tr>`).join("")}
        </tbody></table></div></div>
    </section>`;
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

function sheet(r) {
  let section = "", html = "";
  for (const line of r.lines) {
    if (line.section !== section) {
      section = line.section;
      html += `<h3>${section === "inclusion" ? "Inclusion criteria" : "Exclusion criteria"}</h3>`;
    }
    html += `<div class="crit"><p>${line.flags.length ? `<mark>${esc(line.text)}</mark>` : esc(line.text)}</p>${
      line.flags.length ? `<ul>${line.flags.map((f) => `<li><strong>${esc(f.detail || f.label)}</strong><span>${f.ask}</span></li>`).join("")}</ul>` : ""}</div>`;
  }
  const n = r.flagged;
  return `<section class="pad stack">
    ${r.id ? `<h2>${esc(r.title)}</h2><p class="soft"><a href="https://clinicaltrials.gov/study/${esc(r.id)}" target="_blank" rel="noopener noreferrer">${esc(r.id)}</a>${
      r.n ? `, ${num(r.n)} participants` : ""}${r.enrolled65 != null ? `. ${pct(r.enrolled65)} of the ${num(r.enrolled_known)} with a posted age were 65 or over` : ""}.</p>` : ""}
    <h2>${n ? `${n} of ${r.lines.length} lines could turn older adults away` : `None of the ${r.lines.length} lines were flagged`}</h2>
    ${r.registry_age_flag ? `<p class="note"><strong>The registered upper age limit is ${r.max_age}.</strong> ${r.registry_age_flag.ask}</p>` : ""}
    <p class="soft">A flag is a question, not a verdict: many of these criteria protect patients. The model misses about one barrier in four, so read the unmarked lines too.</p>
    <div class="doc">${html}</div></section>`;
}

async function check(id) {
  view.innerHTML = `
    <section class="pad tint">
      <h1>Check a protocol</h1>
      <p class="soft" style="margin-top:12px">Find the criteria that would turn older adults away, before the trial starts.</p>
      <div class="entry">
        <form id="paste"><label for="text">Paste eligibility criteria</label>
          <textarea id="text" maxlength="30000" placeholder="One criterion per line, with the headings Inclusion Criteria and Exclusion Criteria"></textarea>
          <div class="go"><button class="btn">Check criteria</button><button type="button" class="btn quiet" id="sample">Use an example</button>
            <span class="small">Your text is read in memory and never saved.</span></div></form>
        <form id="byid"><label for="nct">Or check a registered trial</label>
          <input class="field" id="nct" placeholder="NCT01234567" maxlength="11" autocomplete="off" value="${esc(id || "")}">
          <div class="go"><button class="btn">Check trial</button></div>
          <p class="small" style="margin-top:12px">The number is on any ClinicalTrials.gov page.</p></form>
      </div>
      <p id="msg" role="status" style="margin-top:14px"></p>
    </section><div id="out"></div>`;
  $("#text").value = draft;
  const run = async (button, job) => {
    button.disabled = true;
    $("#msg").className = ""; $("#msg").textContent = "Reading each line…";
    try {
      const r = await job();
      if (!button.isConnected) return;
      $("#out").innerHTML = sheet(r); $("#msg").textContent = "";
      $("#out").scrollIntoView({ block: "start" });
    } catch (e) { if (button.isConnected) { $("#msg").className = "error"; $("#msg").textContent = e.message; } }
    button.disabled = false;
  };
  $("#sample").onclick = () => { $("#text").value = draft = SAMPLE; $("#paste").requestSubmit(); };
  $("#text").oninput = (e) => { draft = e.target.value; };
  $("#paste").onsubmit = (e) => {
    e.preventDefault();
    run($("#paste .btn"), () => api("protocol", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: $("#text").value }) }));
  };
  $("#byid").onsubmit = (e) => {
    e.preventDefault();
    const to = `#/check/${encodeURIComponent($("#nct").value.trim().toUpperCase())}`;
    if (location.hash === to) route(); else location.hash = to;
  };
  if (id) await run($("#byid .btn"), () => load(`trial/${encodeURIComponent(id)}`));
}

/* ---------- method ---------- */
async function method(current) {
  const s = await load("summary");
  if (!current()) return;
  const e = s.evaluation, f = (v) => v.toFixed(2);
  view.innerHTML = `
    <section class="pad"><h1>How Margin works, and where it can be wrong</h1></section>
    <section class="pad tint method">
      <section><h2>Who takes the drug</h2>
        <p>The Medical Expenditure Panel Survey, 2021 to 2023: a US government survey of households, covering every age and every kind of insurance. Drugs with fewer than 60 respondents are left out.</p>
        <p class="soft">It doesn't sample nursing homes, so the oldest users are under-counted.</p></section>
      <section><h2>Who was in the trials</h2>
        <p>Participant ages from results posted on ClinicalTrials.gov: ${num(s.participants_with_ages)} people in ${num(s.trials_with_ages)} trials. Healthy-volunteer and phase 1 studies are excluded, because they recruit younger people by design.</p>
        <p class="soft">Only ${pct(100 * s.trials_with_ages / s.patient_trials)} of the ${num(s.patient_trials)} patient trials posted ages in the standard table. Those trials may differ from the rest, and they run worldwide while the survey is of the US.</p></section>
      <section><h2>What counts as a gap</h2>
        <p>Users 65 or over minus participants 65 or over, in percentage points. Each side has a 95% interval, and Margin claims a difference only where the two don't touch.</p>
        <p class="soft">A gap shows who was missing. It doesn't show that a drug is unsafe for them, or why each trial was designed that way.</p></section>
      <section><h2>What we tested and dropped</h2>
        <p>An earlier version used Medicare claims. Medicare mostly covers people over 65, so it overstated how old each drug's users are, and we replaced it.</p>
        <p>We also asked whether that gap predicted more harm in older patients. Across eight versions of the test it didn't: where a link appeared it was weak, ran the other way, and vanished among the drugs with the most reports.</p></section>
    </section>
    <section class="pad two">
      <div class="stack"><h2>How well it reads criteria</h2>
        <p>A small open language model, BGE-small, turns each criterion into numbers. Classifiers trained on ${e.train_criteria} labelled criteria then decide which barriers it raises. Upper age limits are read by rule.</p>
        <p>On ${e.test_criteria} criteria from trials it had never seen, it scored <strong>${f(e.model.f1)}</strong> F1 against <strong>${f(e.keywords.f1)}</strong> for keyword matching. The gain is between ${f(e.f1_gain_95ci[0])} and ${f(e.f1_gain_95ci[1])}, at 95% confidence.</p>
        <p class="soft">One AI-assisted annotator labelled both sets, and no clinician has reviewed them. Some barriers have only a few test examples.</p></div>
      <div class="scroll"><table><thead><tr><th>Barrier</th><th class="r">Test examples</th><th class="r">Precision</th><th class="r">Recall</th><th class="r">F1</th><th class="r">Keyword F1</th></tr></thead><tbody>
        ${Object.entries(e.per_barrier).map(([k, v]) => `<tr><td>${LABEL[k]}</td><td class="r">${v.n}</td><td class="r">${f(v.model[0])}</td><td class="r">${f(v.model[1])}</td><td class="r"><strong>${f(v.model[2])}</strong></td><td class="r">${f(v.keywords[2])}</td></tr>`).join("")}
        <tr><td><strong>All</strong></td><td class="r">${e.test_positives}</td><td class="r">${f(e.model.precision)}</td><td class="r">${f(e.model.recall)}</td><td class="r"><strong>${f(e.model.f1)}</strong></td><td class="r">${f(e.keywords.f1)}</td></tr>
      </tbody></table></div>
    </section>`;
}

/* ---------- routing ---------- */
const wait = (text) => { view.innerHTML = `<div class="state"><p class="soft" role="status">${esc(text)}</p></div>`; };

let visit = 0;
async function route() {
  const mine = ++visit;
  const [, page = "", raw = ""] = location.hash.split("/");
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* a malformed link: use it as typed */ }
  const nav = { "": "drugs", drug: "drugs", check: "check", method: "method" }[page];
  document.querySelectorAll("[data-nav]").forEach((a) =>
    a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.title = `${{ drug: arg, check: "Check a protocol", method: "Method" }[page] || "Who gets left out of drug trials"} | Margin`;
  scrollTo(0, 0);
  try {
    const current = () => mine === visit;
    if (page === "drug" && arg) await drug(arg, current);
    else if (page === "check") await check(arg);
    else if (page === "method") await method(current);
    else await overview(current);
  } catch (e) {
    if (mine === visit) {
      view.innerHTML = `<div class="state stack"><h1>${esc(page === "drug" ? `Nothing for “${arg}”` : "That didn't load")}</h1>
        <p class="error">${esc(e.message)}</p><p><a href="#/">See all drugs</a></p></div>`;
    }
  }
}

$("#find").onsubmit = (e) => {
  e.preventDefault();
  const name = $("#q").value.trim();
  if (name) { location.hash = `#/drug/${encodeURIComponent(name.toLowerCase())}`; $("#q").blur(); }
};
$("#theme").onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("margin-theme", root.dataset.theme); } catch { /* not saved */ }
};
addEventListener("hashchange", route);
load("drugs").then((all) => {
  $("#names").innerHTML = all.map((d) => `<option value="${esc(d.name)}">`).join("");
}).catch(() => {});
route();
