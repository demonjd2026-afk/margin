/* ==============================================================
   MARGIN — client
   Talks to the Margin API; falls back to the bundled snapshot so the
   workspace is never empty if the service is cold.
   ============================================================== */
(() => {
  "use strict";

  const API = window.MARGIN_API || location.origin;
  const $ = (s) => document.querySelector(s);

  const fmt = (n, d = 0) =>
    n === null || n === undefined || Number.isNaN(n) ? "—" : Number(n).toFixed(d);
  const commas = (n) =>
    n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US");
  const pct = (n, d = 1) => (n === null || n === undefined ? "—" : `${fmt(n, d)}%`);

  let ALL = [];
  let view = [];
  let current = null;
  let filter = "gap";

  /* ---------------- rail ---------------- */
  function applyFilter() {
    const rows = [...ALL];
    if (filter === "volume") rows.sort((a, b) => (b.c || 0) - (a.c || 0));
    else if (filter === "covered") rows.sort((a, b) => (a.g ?? 99) - (b.g ?? 99));
    else rows.sort((a, b) => (b.g ?? -99) - (a.g ?? -99));
    view = rows.slice(0, 120);
    renderRail();
  }

  function renderRail() {
    const el = $("#rail");
    el.innerHTML = view
      .map((r) => {
        const neg = r.g < 0 ? "neg" : "";
        const w = Math.max(2, Math.min(100, Math.abs(r.g ?? 0) * 1.5));
        return `<div class="ritem ${current === r.k ? "on" : ""}" data-key="${r.k}"
                     role="button" tabindex="0">
          <div class="rn">${r.n}</div>
          <div class="rg ${neg}">${r.g > 0 ? "+" : ""}${fmt(r.g)}</div>
          <div class="rbar"><i class="${neg}" data-w="${w}"></i></div>
        </div>`;
      })
      .join("");

    $("#railCount").textContent = `${view.length} of ${ALL.length}`;

    el.querySelectorAll(".ritem").forEach((node) => {
      const pick = () => select(node.dataset.key);
      node.addEventListener("click", pick);
      node.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); }
      });
    });

    requestAnimationFrame(() => {
      el.querySelectorAll(".rbar i").forEach((b) => (b.style.width = `${b.dataset.w}%`));
    });
  }

  /* ---------------- detail ---------------- */
  function renderDrug(d) {
    current = d.k;
    renderRail();

    const hasTreated = d.tr !== null && d.tr !== undefined;
    const gap = d.g;
    const uncovered = hasTreated ? Math.max(0, 100 - d.te) : null;

    const gaps = ALL.map((r) => r.g).filter((g) => g !== null && g !== undefined)
                   .sort((x, y) => x - y);
    const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
    const rank = hasTreated ? ALL.filter((r) => (r.g ?? -999) > gap).length + 1 : null;
    const pctile = rank ? Math.round((1 - rank / gaps.length) * 100) : null;

    const BINS = 14;
    const lo = gaps.length ? Math.floor(Math.min(...gaps) / 5) * 5 : 0;
    const hi = gaps.length ? Math.ceil(Math.max(...gaps) / 5) * 5 : 0;
    const wBin = (hi - lo) / BINS || 1;
    const counts = new Array(BINS).fill(0);
    gaps.forEach((g) => { counts[Math.min(BINS - 1, Math.floor((g - lo) / wBin))]++; });
    const mine = hasTreated ? Math.min(BINS - 1, Math.floor((gap - lo) / wBin)) : -1;
    const tallest = Math.max(...counts, 1);

    let verdict;
    if (!hasTreated) {
      verdict = `Not yet in the Part D record, so there is no prescribing denominator to
        compare against. Of its <i>${d.t}</i> adult trials, <i>${pct(d.te, 0)}</i> would
        enrol a 75-year-old.`;
    } else if (gap >= 30) {
      verdict = `<b>${pct(d.tr, 0)}</b> of prescriptions are written for people over 65,
        while only <i>${pct(d.te, 0)}</i> of its ${d.t} adult trials would enrol a
        75-year-old — a shortfall of <b>${fmt(gap)} percentage points</b>, among the
        widest in the cohort.`;
    } else if (gap >= 10) {
      verdict = `<b>${pct(d.tr, 0)}</b> of prescriptions are written for people over 65,
        against <i>${pct(d.te, 0)}</i> of its ${d.t} adult trials that would enrol a
        75-year-old — a shortfall of <b>${fmt(gap)} percentage points</b>.`;
    } else if (gap >= 0) {
      verdict = `Coverage is close to use: <b>${pct(d.tr, 0)}</b> of prescriptions go to
        over-65s and <i>${pct(d.te, 0)}</i> of its ${d.t} adult trials would enrol a
        75-year-old.`;
    } else {
      verdict = `The evidence reaches further than the prescribing: <i>${pct(d.te, 0)}</i>
        of ${d.t} adult trials would enrol a 75-year-old, against <b>${pct(d.tr, 0)}</b>
        of prescriptions going to over-65s.`;
    }

    $("#work").innerHTML = `
      <div class="dhead">
        <div>
          ${d.via ? `<div class="dvia">${d.via} is a brand name — showing its active ingredient</div>` : ""}
          <h1 class="dname">${d.n}</h1>
          <div class="dsub">Single active ingredient · evidence assessed against an age of 75</div>
        </div>
        <div class="tags">
          <span class="tag ${d.live ? "live" : "idx"}">${d.live ? "Fetched live" : "Indexed"}</span>
          ${d.cap ? `<span class="tag">Median age limit ${d.cap}</span>` : ""}
        </div>
      </div>

      <div class="tiles">
        <div class="tile w">
          <div class="tl">Evidence gap</div>
          <div class="tv ${hasTreated && gap >= 10 ? "warn" : ""}">${hasTreated ? (gap > 0 ? "+" : "") + fmt(gap) : "—"}</div>
          <div class="tn">percentage points</div>
        </div>
        <div class="tile w">
          <div class="tl">Treated over 65</div>
          <div class="tv">${pct(d.tr, 0)}</div>
          <div class="tn">of Part D prescriptions</div>
        </div>
        <div class="tile a">
          <div class="tl">Trials admitting 75</div>
          <div class="tv acc">${pct(d.te, 0)}</div>
          <div class="tn">of ${d.t} adult trials</div>
        </div>
        <div class="tile">
          <div class="tl">Reports from over-65s</div>
          <div class="tv">${pct(d.h65, 0)}</div>
          <div class="tn">of ${commas(d.f)} adverse events</div>
        </div>
      </div>

      <div class="cols">
       <div class="colstack">
       <section class="panel">
        <div class="ptitle">
          <h3>Tested against treated</h3>
          <em>share of population, 0–100%</em>
        </div>
        <div class="pbody">
          <div class="plot">
            <div class="grid"><span style="left:0"></span><span style="left:25%"></span>
              <span style="left:50%"></span><span style="left:75%"></span>
              <span style="left:100%"></span></div>

            <div class="row">
              <div class="rlab">Treated<small>aged over 65</small></div>
              <div class="rtrack">
                <div class="rfill treated" id="fTreated"></div>
                <div class="rval" id="vTreated" style="left:0">${pct(d.tr, 1)}</div>
              </div>
            </div>

            <div class="row">
              <div class="rlab">Tested<small>admits a 75-year-old</small></div>
              <div class="rtrack">
                <div class="rfill tested" id="fTested"></div>
                <div class="rval" id="vTested" style="left:0">${pct(d.te, 1)}</div>
              </div>
            </div>

            <div class="axis"><span>0</span><span>25</span><span>50</span><span>75</span><span>100%</span></div>
          </div>

          <p class="gapnote">${verdict}</p>
        </div>
      </section>

       <section class="panel">
        <div class="ptitle"><h3>How to read this</h3></div>
        <div class="note caution">
          <b>This is a floor, not the true gap.</b> Coverage is measured from each trial's
          <b>declared</b> eligibility, not from who actually enrolled. A study with no upper
          age limit may still have recruited nobody over 75, so the real shortfall is very
          likely wider than the figure shown.
        </div>
        <div class="note">
          <b>No causal claim is made.</b> The obvious hypothesis — that a wider gap shows up
          as more harm in older patients — was tested across eight specifications. It did not
          hold: the association collapsed when restricted to the drugs with the most reports,
          precisely where the data is strongest. Margin reports that null result rather than
          burying it. The gap itself is arithmetic over public records and stands on its own.
        </div>
        <div class="note">
          <b>Not medical advice.</b> This tool describes the evidence base behind a medicine.
          It does not evaluate whether any drug is appropriate for any person, and nothing
          here should change a prescription.
        </div>
      </section>
       </div>
       <div class="colstack">
       <section class="panel">
        <div class="ptitle"><h3>Provenance</h3><em>every figure traces to one of these</em></div>
        <div class="prov">
          <div class="pcell">
            <div class="ps"><i style="background:var(--warn)"></i>Medicare Part D</div>
            <div class="pv">${commas(d.c)}</div>
            <div class="pd">prescriptions, release year 2023, with the share written for
              beneficiaries aged 65 and over</div>
          </div>
          <div class="pcell">
            <div class="ps"><i style="background:var(--accent)"></i>ClinicalTrials.gov</div>
            <div class="pv">${d.t} adult trials</div>
            <div class="pd">interventional studies of this ingredient, scored on whether
              their declared age window admits a 75-year-old</div>
          </div>
          <div class="pcell">
            <div class="ps"><i style="background:var(--text-3)"></i>openFDA · FAERS</div>
            <div class="pv">${commas(d.f)} reports</div>
            <div class="pd">adverse events on record, ${pct(d.h65, 1)} of them concerning
              people aged 65 and over</div>
          </div>
        </div>
      </section>

       <section class="panel">
        <div class="ptitle"><h3>Cohort position</h3><em>${ALL.length} drugs</em></div>
        <div class="pbody">
          <div class="rankline">
            <div><b>${rank ? "#" + rank : "—"}</b><span>by gap width</span></div>
            <div><b>${pctile !== null ? pctile + "th" : "—"}</b><span>percentile</span></div>
            <div><b>${median !== null ? (median > 0 ? "+" : "") + fmt(median) : "—"}</b><span>cohort median</span></div>
          </div>
          <div class="hist" role="img" aria-label="Distribution of evidence gaps across the cohort">
            ${counts.map((n, i) => `<i class="${i === mine ? "on" : ""}" style="height:${Math.max(3, (n / tallest) * 100)}%" title="${n} drugs"></i>`).join("")}
          </div>
          <div class="histax"><span>${lo > 0 ? "+" : ""}${lo}</span>
            <span>distribution of evidence gaps</span><span>+${hi}</span></div>
        </div>
       </section>
       </div>
      </div>`;

    requestAnimationFrame(() => {
      const tr = hasTreated ? d.tr : 0;
      $("#fTreated").style.width = `${tr}%`;
      $("#fTested").style.width = `${d.te}%`;
      $("#vTreated").style.left = `${tr}%`;
      $("#vTested").style.left = `${d.te}%`;
    });

    if (uncovered !== null) void uncovered;   // reserved for the coverage readout
  }

  /* ---------------- lookup ---------------- */
  function select(key) {
    const row = ALL.find((r) => r.k === key);
    if (row) { renderDrug(row); $(".main").scrollTop = 0; }
  }

  async function lookup(name) {
    const term = (name || "").trim();
    if (!term) return;

    const local = ALL.find(
      (r) => r.k === term.toLowerCase() || r.n.toLowerCase() === term.toLowerCase()
    );
    if (local) return renderDrug(local);

    $("#work").innerHTML = `<div class="panel"><div class="pbody">
      <div class="skel" style="width:40%;height:22px"></div>
      <div class="skel" style="width:72%;margin-top:14px"></div>
      <div class="skel" style="width:58%;margin-top:9px"></div>
      <p style="font-size:12px;color:var(--text-3);margin-top:16px">
        Not in the index — querying Part D, ClinicalTrials.gov and openFDA…</p>
    </div></div>`;

    try {
      const res = await fetch(`${API}/api/drug/${encodeURIComponent(term)}`);
      if (!res.ok) {
        $("#work").innerHTML = `<div class="panel"><div class="empty">
          <b>No adult trials found for “${term}”</b>
          Try an active ingredient, or pick a drug from the cohort.</div></div>`;
        return;
      }
      renderDrug(await res.json());
    } catch (err) {
      $("#work").innerHTML = `<div class="panel"><div class="empty">
        <b>The service did not respond</b>
        The indexed cohort on the left is still available.</div></div>`;
    }
  }

  /* ---------------- theme ---------------- */
  function theme() {
    const root = document.documentElement;
    try {
      const saved = localStorage.getItem("margin-theme");
      if (saved) root.setAttribute("data-theme", saved);
    } catch (e) { /* storage may be unavailable; the default stands */ }

    $("#theme").addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("margin-theme", next); } catch (e) { /* ignore */ }
    });
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    theme();

    try {
      ALL = await (await fetch(`${API}/api/drugs?limit=400`)).json();
    } catch (e) {
      try { ALL = await (await fetch("data/margin.json")).json(); }
      catch (e2) { ALL = []; }
    }

    $("#nDrugs").textContent = ALL.length;
    applyFilter();
    if (ALL.length) renderDrug(view[0]);

    document.querySelectorAll(".fbtn").forEach((b) =>
      b.addEventListener("click", () => {
        document.querySelectorAll(".fbtn").forEach((x) => x.classList.remove("on"));
        b.classList.add("on");
        filter = b.dataset.filter;
        applyFilter();
      })
    );

    $("#q").addEventListener("keydown", (e) => {
      if (e.key === "Enter") lookup($("#q").value);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== $("#q")) {
        e.preventDefault(); $("#q").focus();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
