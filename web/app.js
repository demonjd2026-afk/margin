/* =============================================================
   MARGIN — client
   Talks to the Margin API. Falls back to the bundled snapshot so the
   page is never blank if the service is cold.
   ============================================================= */
(() => {
  "use strict";

  const API = location.origin.includes("localhost") || location.origin.includes("127.0.0.1")
    ? location.origin
    : (window.MARGIN_API || location.origin);

  const $ = (sel) => document.querySelector(sel);
  const fmt = (n, d = 1) =>
    n === null || n === undefined || Number.isNaN(n) ? "—" : Number(n).toFixed(d);
  const commas = (n) =>
    n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US");

  let SNAPSHOT = [];

  /* ---------- reveal on scroll ---------- */
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          observer.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  const watch = (el) => el && observer.observe(el);

  /* ---------- parallax on the background wash ---------- */
  function parallax() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ticking = false;
    addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          const y = scrollY;
          document.querySelectorAll(".bg .wash").forEach((el, i) => {
            const rate = [0.06, -0.045, 0.03][i] || 0.04;
            el.style.transform = `translate3d(0, ${y * rate}px, 0)`;
          });
          ticking = false;
        });
      },
      { passive: true }
    );
  }

  /* ---------- count a number up ---------- */
  function countTo(el, target, decimals = 1, suffix = "") {
    if (target === null || target === undefined || Number.isNaN(target)) {
      el.textContent = "—";
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = fmt(target, decimals) + suffix;
      return;
    }
    const dur = 850;
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(target * eased, decimals) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- render one drug ---------- */
  function renderDrug(d) {
    const box = $("#result");
    const hasTreated = d.tr !== null && d.tr !== undefined;
    const gap = d.g;

    let verdict;
    if (!hasTreated) {
      verdict = `Not yet in the Medicare Part D record, so there is no prescribing
        denominator to compare against. Of its <em>${d.t}</em> adult trials,
        <em>${fmt(d.te, 0)}%</em> would enrol a 75-year-old.`;
    } else if (gap >= 30) {
      verdict = `<b>${fmt(d.tr, 0)}%</b> of prescriptions go to people over 65, but only
        <em>${fmt(d.te, 0)}%</em> of its ${d.t} adult trials would enrol a 75-year-old.
        A gap of <b>${fmt(gap, 0)} points</b> — among the widest in the cohort.`;
    } else if (gap >= 10) {
      verdict = `<b>${fmt(d.tr, 0)}%</b> of prescriptions go to people over 65, against
        <em>${fmt(d.te, 0)}%</em> of its ${d.t} adult trials that would enrol a 75-year-old.
        A gap of <b>${fmt(gap, 0)} points</b>.`;
    } else if (gap >= 0) {
      verdict = `The tested and treated populations are close: <b>${fmt(d.tr, 0)}%</b> of
        prescriptions go to over-65s, and <em>${fmt(d.te, 0)}%</em> of its ${d.t} adult
        trials would enrol a 75-year-old.`;
    } else {
      verdict = `Unusually, the evidence reaches <em>further</em> than the prescribing:
        <em>${fmt(d.te, 0)}%</em> of ${d.t} adult trials would enrol a 75-year-old, against
        <b>${fmt(d.tr, 0)}%</b> of prescriptions going to over-65s.`;
    }

    box.innerHTML = `
      <article class="card">
        <div class="card-top">
          <div>
            ${d.via ? `<div class="dvia">${d.via} is a brand name — showing its active ingredient</div>` : ""}
            <div class="dname">${d.n}</div>
            <div class="dmeta">${commas(d.c)} Part D prescriptions · ${commas(d.f)} adverse-event reports${
              d.cap ? ` · median trial age limit ${d.cap}` : ""
            }</div>
          </div>
          <span class="badge ${d.live ? "live" : "cached"}">${
            d.live ? "fetched live" : "from the index"
          }</span>
        </div>

        <div class="gapviz">
          <div class="track" role="img" aria-label="Treated population versus tested population">
            <div class="fill treated" id="fTreated"></div>
            <div class="fill tested"  id="fTested"></div>
            <div class="marker" id="mk"></div>
          </div>
          <div class="legend">
            <span><i class="sw" style="background:var(--clay)"></i> Treated — share of prescriptions to over-65s</span>
            <span><i class="sw" style="background:var(--teal)"></i> Tested — adult trials admitting a 75-year-old</span>
          </div>
          <p class="verdict">${verdict}</p>
        </div>

        <div class="stats">
          <div class="stat"><div class="v num" id="sGap">—</div><div class="l">Evidence gap</div></div>
          <div class="stat"><div class="v num" id="sTr">—</div><div class="l">Treated 65+</div></div>
          <div class="stat"><div class="v num" id="sTe">—</div><div class="l">Trials admitting 75</div></div>
          <div class="stat"><div class="v num">${d.t}</div><div class="l">Adult trials</div></div>
        </div>
      </article>`;

    requestAnimationFrame(() => {
      const tr = hasTreated ? d.tr : 0;
      $("#fTreated").style.width = `${tr}%`;
      $("#fTested").style.width = `${d.te}%`;
      const mk = $("#mk");
      mk.style.left = `${d.te}%`;
      mk.classList.add("on");
      countTo($("#sGap"), hasTreated ? gap : null, 0, hasTreated ? " pts" : "");
      countTo($("#sTr"), hasTreated ? d.tr : null, 0, hasTreated ? "%" : "");
      countTo($("#sTe"), d.te, 0, "%");
    });
  }

  /* ---------- lookup ---------- */
  async function lookup(name) {
    const btn = $("#go");
    const box = $("#result");
    if (!name || !name.trim()) return;

    btn.disabled = true;
    btn.textContent = "Looking…";
    box.innerHTML = `<div class="empty">Checking the index, and the three sources if it isn't there…</div>`;

    try {
      const res = await fetch(`${API}/api/drug/${encodeURIComponent(name.trim())}`);
      if (!res.ok) {
        const local = SNAPSHOT.find(
          (r) => r.k === name.trim().toLowerCase() || r.n.toLowerCase().includes(name.trim().toLowerCase())
        );
        if (local) return renderDrug(local);
        box.innerHTML = `<div class="empty">No adult trials found that study <b>${name}</b>.
          Try a generic ingredient name rather than a brand.</div>`;
        return;
      }
      renderDrug(await res.json());
    } catch (err) {
      const local = SNAPSHOT.find(
        (r) => r.k === name.trim().toLowerCase() || r.n.toLowerCase().includes(name.trim().toLowerCase())
      );
      if (local) return renderDrug(local);
      box.innerHTML = `<div class="empty">The service didn't answer. The index is still
        searchable — try one of the suggestions.</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Check";
    }
  }

  /* ---------- ranked table ---------- */
  function renderTable(rows) {
    const body = $("#tbody");
    body.innerHTML = rows
      .map(
        (r) => `
      <tr data-key="${r.k}">
        <td>${r.n}</td>
        <td class="num">${fmt(r.tr, 0)}%</td>
        <td class="num">${fmt(r.te, 0)}%</td>
        <td class="num ${r.g < 0 ? "neg" : ""}"><span class="gapnum">${r.g > 0 ? "+" : ""}${fmt(r.g, 0)}</span>
          <span class="minibar"><i data-w="${Math.max(0, Math.min(100, r.g * 1.4))}"></i></span></td>
        <td class="num">${r.t}</td>
        <td class="num">${commas(r.c)}</td>
      </tr>`
      )
      .join("");

    body.querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const row = SNAPSHOT.find((r) => r.k === tr.dataset.key);
        if (!row) return;
        $("#q").value = row.n;
        renderDrug(row);
        $("#top").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    const bars = body.querySelectorAll(".minibar i");
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.style.width = `${e.target.dataset.w}%`;
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.3 });
    bars.forEach((b) => io.observe(b));
  }

  /* ---------- theme ---------- */
  function theme() {
    const root = document.documentElement;
    try {
      const saved = localStorage.getItem("margin-theme");
      if (saved) root.setAttribute("data-theme", saved);
    } catch (e) { /* storage can be unavailable; the default theme stands */ }

    $("#theme").addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("margin-theme", next); } catch (e) { /* ignore */ }
    });
  }

  /* ---------- boot ---------- */
  async function boot() {
    theme();
    parallax();

    try {
      const res = await fetch(`${API}/api/drugs?limit=400`);
      SNAPSHOT = await res.json();
    } catch (e) {
      try {
        SNAPSHOT = await (await fetch("data/margin.json")).json();
      } catch (e2) {
        SNAPSHOT = [];
      }
    }

    if (SNAPSHOT.length) {
      const wide = SNAPSHOT.filter((r) => r.g >= 30).length;
      const median = [...SNAPSHOT].sort((a, b) => a.g - b.g)[Math.floor(SNAPSHOT.length / 2)];
      $("#hsDrugs").textContent = SNAPSHOT.length;
      $("#hsGap").textContent = `${fmt(median.g, 0)} pts`;
      $("#hsWide").textContent = wide;
      renderTable(SNAPSHOT.slice(0, 40));
      renderDrug(SNAPSHOT[0]);
      $("#q").value = SNAPSHOT[0].n;
    }

    document.querySelectorAll(".reveal").forEach(watch);

    $("#go").addEventListener("click", () => lookup($("#q").value));
    $("#q").addEventListener("keydown", (e) => {
      if (e.key === "Enter") lookup($("#q").value);
    });
    document.querySelectorAll(".chip").forEach((c) =>
      c.addEventListener("click", () => {
        $("#q").value = c.dataset.drug;
        lookup(c.dataset.drug);
      })
    );

    setTimeout(() => $("#loader").classList.add("gone"), 380);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
