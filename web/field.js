// The backdrop: a crowd seen from far away. Each dot is a person, and about one
// in six is marigold, the share of trial participants who are 65 or over.
// It drifts slowly, leans away from the pointer, and stops when nobody is
// watching or when reduced motion is asked for.

const canvas = document.querySelector("#field");
const ctx = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const GAP = 38;
const PAD = 12;                 // clear space kept around open text
let w = 0, h = 0, dots = [], colour = {}, pointer = { x: -999, y: -999 }, last = 0, frame = 0;

function paint() {
  const css = getComputedStyle(document.documentElement);
  colour = { young: css.getPropertyValue("--field-young"), old: css.getPropertyValue("--field-old") };
}

function size() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  w = innerWidth; h = innerHeight;
  canvas.width = w * ratio; canvas.height = h * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  dots = [];
  for (let y = -GAP; y < h + GAP; y += GAP) {
    for (let x = -GAP; x < w + GAP; x += GAP) {
      const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      dots.push({ x: x + r * 16, y: y + ((r * 7) % 1) * 16, r, old: r < 0.17 });
    }
  }
}

function draw(time) {
  ctx.clearRect(0, 0, w, h);
  const t = time / 5200;
  const text = [...document.querySelectorAll(".say h1,.say p,.title h1,.title p")]
    .map((e) => e.getBoundingClientRect()).filter((r) => r.bottom > 0 && r.top < h);
  for (const old of [false, true]) {
    ctx.fillStyle = old ? colour.old : colour.young;
    ctx.beginPath();
    for (const d of dots) {
      if (d.old !== old) continue;
      const wave = Math.sin(d.x / 260 + t) + Math.cos(d.y / 210 - t * 0.8);
      let x = d.x + wave * 9, y = d.y + Math.sin(d.x / 190 - t) * 11;
      const dx = x - pointer.x, dy = y - pointer.y, near = Math.hypot(dx, dy);
      if (near < 150 && near > 0) { const push = (1 - near / 150) * 20; x += dx / near * push; y += dy / near * push; }
      if (text.some((r) => x > r.left - PAD && x < r.right + PAD && y > r.top - PAD && y < r.bottom + PAD)) continue;
      const radius = 1 + (wave + 2) * 0.42 + (old ? 0.7 : 0);
      ctx.moveTo(x + radius, y); ctx.arc(x, y, radius, 0, 7);
    }
    ctx.fill();
  }
}

function loop(time) {
  frame = requestAnimationFrame(loop);
  if (time - last < 32) return;             // about 30 frames a second is plenty
  last = time; draw(time);
}
function start() {
  cancelAnimationFrame(frame);
  if (still.matches || document.hidden) draw(0); else frame = requestAnimationFrame(loop);
}

paint(); size(); start();
addEventListener("resize", () => { size(); start(); });
addEventListener("pointermove", (e) => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
document.addEventListener("visibilitychange", start);
still.addEventListener("change", start);
new MutationObserver(() => { paint(); start(); })
  .observe(document.documentElement, { attributeFilter: ["data-theme"] });
