// The backdrop: cells drifting out of focus under a microscope. Pale on a light
// page, luminous on a dark one, and always quiet enough to read over. It stops
// when the page is hidden or reduced motion is asked for.

const canvas = document.querySelector("#field");
const ctx = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let w = 0, h = 0, cells = [], sprites = [], frame = 0, last = 0;

// One soft cell with a membrane and a nucleus, drawn once per colour.
function sprite(rgb, strength) {
  const c = document.createElement("canvas"); c.width = c.height = 400;
  const g = c.getContext("2d"), ink = (a) => `rgb(${rgb} / ${a * strength})`;
  const body = g.createRadialGradient(200, 200, 20, 200, 200, 190);
  body.addColorStop(0, ink(0.16)); body.addColorStop(0.72, ink(0.26)); body.addColorStop(0.88, ink(0.62)); body.addColorStop(0.94, ink(0.3)); body.addColorStop(1, ink(0));
  g.fillStyle = body; g.beginPath(); g.arc(200, 200, 190, 0, 7); g.fill();
  const core = g.createRadialGradient(170, 182, 4, 170, 182, 62);
  core.addColorStop(0, ink(0.55)); core.addColorStop(1, ink(0));
  g.fillStyle = core; g.beginPath(); g.arc(170, 182, 62, 0, 7); g.fill();
  return c;
}
function paint() {
  const css = getComputedStyle(document.documentElement);
  const get = (n) => css.getPropertyValue(n).trim(), s = +get("--cell-strength");
  sprites = [sprite(get("--cell-a"), s), sprite(get("--cell-b"), s)];
}
function size() {
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  w = innerWidth; h = innerHeight; canvas.width = w * ratio; canvas.height = h * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const n = Math.round(Math.min(26, 9 + w / 110));
  cells = Array.from({ length: n }, (_, i) => {
    const r = (k) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
    return { x: r(1) * w, y: r(2) * h, size: 50 + r(3) ** 2 * 250, vx: (r(4) - 0.5) * 7, vy: (r(5) - 0.5) * 6, phase: r(6) * 6, warm: i % 6 === 2 };
  });
}
function draw(time) {
  const t = time / 1000;
  ctx.clearRect(0, 0, w, h);
  for (const c of cells) {
    const span = c.size + 60, wrap = (v, max) => ((v + span) % (max + span * 2) + max + span * 2) % (max + span * 2) - span;
    const x = wrap(c.x + c.vx * t, w), y = wrap(c.y + c.vy * t + Math.sin(t / 4 + c.phase) * 12 - scrollY * 0.05, h);
    const s = c.size * (1 + Math.sin(t / 3 + c.phase) * 0.025);
    ctx.drawImage(sprites[+c.warm], x - s / 2, y - s / 2, s, s * (1 + Math.sin(t / 5 + c.phase) * 0.03));
  }
}
function loop(time) { frame = requestAnimationFrame(loop); if (time - last >= 33) { last = time; draw(time); } }
function start() { cancelAnimationFrame(frame); draw(last); if (!still.matches && !document.hidden) frame = requestAnimationFrame(loop); }

paint(); size(); start();
addEventListener("resize", () => { size(); start(); });
document.addEventListener("visibilitychange", start);
still.addEventListener("change", start);
new MutationObserver(() => { paint(); start(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });
