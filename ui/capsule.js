// A medicine capsule filled with people. One half holds the people in a drug's
// trials, the other the people who take it; marigold marks those 65 or over.
// The share of marigold in each half is the real figure for that drug.
import {
  CapsuleGeometry, Color, DirectionalLight, DoubleSide, FrontSide, Group, InstancedMesh, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Plane, PMREMGenerator, Scene, SphereGeometry,
  NeutralToneMapping, TorusGeometry, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const HALF = 170, RADIUS = 1.12, LENGTH = 2.9, BALL = 0.152;

// Seeded, so the crowd is arranged the same way on every visit.
function random(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

// Spheres pushed apart until they rest inside one half of the capsule.
function pack(side, seed) {
  const r = random(seed), inner = RADIUS - BALL - 0.07, points = [];
  for (let i = 0; i < HALF; i++) points.push(new Vector3(r() * (LENGTH / 2 + inner * 0.6), (r() - 0.5) * 1.5, (r() - 0.5) * 1.5));
  const gap = new Vector3();
  for (let step = 0; step < 90; step++) {
    for (let i = 0; i < HALF; i++) {
      for (let j = i + 1; j < HALF; j++) {
        gap.subVectors(points[i], points[j]);
        const d = gap.length() || 1e-4, over = BALL * 2.04 - d;
        if (over > 0) { gap.multiplyScalar(over / d / 2); points[i].add(gap); points[j].sub(gap); }
      }
    }
    for (const p of points) {
      p.x = Math.max(p.x, BALL + 0.05);
      const axis = Math.min(p.x, LENGTH / 2), away = Math.hypot(p.x - axis, p.y, p.z);
      if (away > inner) { const k = inner / away; p.x = axis + (p.x - axis) * k; p.y *= k; p.z *= k; }
    }
  }
  return points.map((p) => new Vector3(p.x * side, p.y, p.z));
}

export function mount(canvas, { still = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.localClippingEnabled = true;
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.1, 50);
  const room = new PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  room.dispose();
  scene.environmentIntensity = 0.5;
  const key = new DirectionalLight(0xffffff, 2.1);
  key.position.set(-3, 5, 6);
  scene.add(key);

  const pill = new Group(), tilt = new Group();
  tilt.add(pill); scene.add(tilt);

  const places = [...pack(-1, 11), ...pack(1, 29)];
  const people = new InstancedMesh(new SphereGeometry(BALL, 20, 14), new MeshStandardMaterial({ roughness: 0.34, metalness: 0 }), HALF * 2);
  const at = new Object3D();
  places.forEach((p, i) => { at.position.copy(p); at.updateMatrix(); people.setMatrixAt(i, at.matrix); });
  pill.add(people);

  // Order each half from its rounded end, so the colour has a readable edge.
  const rank = [0, 1].map((h) => [...Array(HALF).keys()].map((i) => i + h * HALF)
    .sort((a, b) => Math.abs(places[b].x) - Math.abs(places[a].x)));

  const shape = new CapsuleGeometry(RADIUS, LENGTH, 32, 72).rotateZ(Math.PI / 2);
  const planes = [new Plane(new Vector3(-1, 0, 0), 0), new Plane(new Vector3(1, 0, 0), 0)];
  const glass = planes.flatMap((plane) => [DoubleSide, FrontSide].map((side, layer) => {
    const m = new MeshPhysicalMaterial({ transparent: true, opacity: layer ? 0.1 : 0.07, roughness: 0.05, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.6, side, depthWrite: false, clippingPlanes: [plane] });
    const mesh = new Mesh(shape, m); mesh.renderOrder = layer + 1; pill.add(mesh);
    return m;
  }));
  const band = new Mesh(new TorusGeometry(RADIUS + 0.012, 0.03, 16, 96).rotateY(Math.PI / 2), new MeshStandardMaterial({ roughness: 0.22, metalness: 0.55 }));
  pill.add(band);

  const now = [...Array(HALF * 2)].map(() => new Color()), goal = now.map(() => new Color());
  let shares = [0, 0], inks = null, dirty = true, frame = 0, seen = true, drag = null, spin = 0, push = 0, lean = 0, t0 = 0;

  const colour = () => {
    if (!inks) return;
    rank.forEach((order, h) => order.forEach((i, n) => goal[i].set(n < Math.round(shares[h] / 100 * HALF) ? inks.old : inks.young)));
    dirty = true;
    if (still) { goal.forEach((g, i) => now[i].copy(g)); render(0); }
  };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = Math.max(6.4, 11.2 / camera.aspect);
    camera.updateProjectionMatrix(); render(performance.now());
  };
  function render(time) {
    const t = time / 1000, step = Math.min(0.05, t - t0); t0 = t;
    if (!still) { spin += step * 0.22 + push; push *= 0.94; lean *= drag ? 1 : 0.95; }
    pill.rotation.x = spin;
    tilt.rotation.set(0.1 + Math.sin(t * 0.5) * (still ? 0 : 0.05), Math.sin(t * 0.38) * (still ? 0 : 0.12) + lean, still ? 0.12 : 0.12 + Math.sin(t * 0.3) * 0.035);
    // The two glass tints meet at the seam, so the cut has to turn with the pill.
    pill.updateWorldMatrix(true, false);
    planes[0].set(new Vector3(-1, 0, 0), 0).applyMatrix4(pill.matrixWorld);
    planes[1].set(new Vector3(1, 0, 0), 0).applyMatrix4(pill.matrixWorld);
    if (dirty) {
      let left = 0;
      now.forEach((c, i) => { c.lerp(goal[i], still ? 1 : 0.075); left += Math.abs(c.r - goal[i].r) + Math.abs(c.b - goal[i].b); people.setColorAt(i, c); });
      people.instanceColor.needsUpdate = true; dirty = left > 0.02;
    }
    renderer.render(scene, camera);
  }
  const loop = (time) => { frame = requestAnimationFrame(loop); render(time); };
  const wake = () => { cancelAnimationFrame(frame); if (seen && !document.hidden && !still) { t0 = performance.now() / 1000; frame = requestAnimationFrame(loop); } };

  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }); watch.observe(canvas);
  const fit = new ResizeObserver(size); fit.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  canvas.addEventListener("pointerdown", (e) => { drag = e; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || still) return;
    push = (e.clientY - drag.clientY) * 0.0026; lean = Math.max(-0.7, Math.min(0.7, lean + (e.clientX - drag.clientX) * 0.005)); drag = e;
  });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, () => { drag = null; });
  size(); wake();

  return {
    show(trials, users) { shares = [trials, users]; colour(); },
    paint(next) {
      inks = next;
      glass.forEach((m, i) => m.color.set(i < 2 ? next.trialGlass : next.userGlass));
      band.material.color.set(next.band); colour();
      if (still) render(0);
    },
    destroy() { cancelAnimationFrame(frame); watch.disconnect(); fit.disconnect(); document.removeEventListener("visibilitychange", wake); renderer.dispose(); },
  };
}
