// three.js scene for the /shop hero.
// One physical membership card (crimson metal, clear-coated, real reflections)
// inside a slowly turning ring of service passes, like a carousel of every
// subscription it opens. The hero text rotates through three stages:
//   0  card front, ring turning
//   1  card turns over to its back (how you pay)
//   2  card faces front again, ring opens wider and spins up (what you get)
// Scroll progress p (0..1 while leaving the hero) only adds a little parallax.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ShopProduct } from "./products";

export type ShopScene = {
  setStage: (n: number) => void;
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  setActive: (on: boolean) => void;
  dispose: () => void;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp01(v); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ID-1 card proportions (85.6 x 54 mm)
const CW = 3.4, CH = 2.145, R = 0.16, DEPTH = 0.035;

function cardShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

type Painter = (g: CanvasRenderingContext2D, W: number, H: number) => void;

function printTexture(paint: Painter, aniso: number) {
  const W = 1360, H = 858;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  paint(g, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

const SANS = "'Inter Tight', Inter, system-ui, sans-serif";
const SERIF = "'Instrument Serif', Georgia, serif";

const paintFront: Painter = (g, W) => {
  // EMV chip
  const cx = 120, cy = 330, cw = 150, ch = 116;
  const chip = g.createLinearGradient(cx, cy, cx + cw, cy + ch);
  chip.addColorStop(0, "#e9d9b4"); chip.addColorStop(0.5, "#c9ad78"); chip.addColorStop(1, "#f3e6c6");
  g.fillStyle = chip;
  g.beginPath(); g.roundRect(cx, cy, cw, ch, 20); g.fill();
  g.strokeStyle = "rgba(90,70,30,.45)"; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, cy + ch / 3); g.lineTo(cx + cw, cy + ch / 3);
  g.moveTo(cx, cy + (2 * ch) / 3); g.lineTo(cx + cw, cy + (2 * ch) / 3);
  g.moveTo(cx + cw / 2, cy); g.lineTo(cx + cw / 2, cy + ch / 3);
  g.moveTo(cx + cw / 2, cy + (2 * ch) / 3); g.lineTo(cx + cw / 2, cy + ch);
  g.stroke();
  // contactless mark
  g.strokeStyle = "rgba(255,240,240,.55)"; g.lineWidth = 6; g.lineCap = "round";
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx + cw + 40, cy + ch / 2, 22 + i * 18, -0.75, 0.75); g.stroke(); }
  // wordmark
  g.fillStyle = "rgba(255,244,240,.92)";
  g.font = `italic 400 96px ${SERIF}`;
  g.fillText("The", 120, 190);
  g.font = `600 96px ${SANS}`;
  g.fillText("Subspot", 270, 190);
  // tier + number
  g.font = `500 34px ${SANS}`; g.fillStyle = "rgba(255,230,230,.7)";
  g.fillText("MEMBER  ·  ALL ACCESS", 120, 640);
  g.font = `500 52px ${SANS}`; g.fillStyle = "rgba(255,244,240,.85)";
  g.fillText("•••• •••• •••• 2026", 120, 730);
  g.textAlign = "right";
  g.font = `600 40px ${SANS}`;
  g.fillText("BDT", W - 110, 730);
  g.textAlign = "left";
};

const paintBack: Painter = (g, W) => {
  g.fillStyle = "rgba(10,4,6,.92)"; g.fillRect(0, 90, W, 150); // magnetic stripe
  g.fillStyle = "rgba(255,244,240,.9)";
  g.font = `500 38px ${SANS}`;
  g.fillText("Pay the way Bangladesh pays", 110, 350);
  const rows: [string, string][] = [["bKash", "auto-verified"], ["Nagad", "auto-verified"], ["Order tracking", "live"], ["Support", "WhatsApp"]];
  rows.forEach(([r, note], i) => {
    const y = 450 + i * 82;
    g.fillStyle = "rgba(255,230,230,.3)"; g.fillRect(110, y + 22, W - 220, 2);
    g.font = `500 44px ${SANS}`; g.fillStyle = "rgba(255,244,240,.92)"; g.fillText(r, 110, y);
    g.textAlign = "right"; g.fillStyle = "rgba(255,230,230,.65)"; g.font = `500 34px ${SANS}`;
    g.fillText(note, W - 110, y);
    g.textAlign = "left";
  });
};

const paintPass = (p: ShopProduct): Painter => (g, W, H) => {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#24212a"); bg.addColorStop(1, "#0b0a0d");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = p.accent; g.fillRect(110, 120, 14, 110);
  g.fillStyle = "rgba(245,242,236,.95)";
  g.font = `600 92px ${SANS}`;
  g.fillText(p.name, 160, 210, W - 270);
  g.font = `500 36px ${SANS}`; g.fillStyle = "rgba(245,242,236,.55)";
  g.fillText(p.category.toUpperCase(), 160, 290);
  const price = `৳${p.plans[0].price}`;
  g.font = `italic 400 96px ${SERIF}`; g.fillStyle = "rgba(245,242,236,.92)";
  g.fillText(price, 110, H - 120);
  const pw = g.measureText(price).width;
  g.font = `500 36px 'Hind Siliguri', ${SANS}`; g.fillStyle = "rgba(245,242,236,.55)";
  g.fillText("/ মাস", 110 + pw + 18, H - 120);
  g.textAlign = "right"; g.font = `600 32px ${SANS}`; g.fillStyle = "rgba(245,242,236,.45)";
  g.fillText("THE SUBSPOT", W - 110, H - 120);
  g.textAlign = "left";
};

export function createShopScene(canvas: HTMLCanvasElement, passes: ShopProduct[], opts: { reducedMotion: boolean }): ShopScene {
  const mobile = window.matchMedia("(max-width: 767px)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 11);

  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-3, 5, 6); scene.add(key);
  const warm = new THREE.DirectionalLight(0xff6b7d, 1.1); warm.position.set(5, -2, 3); scene.add(warm);

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const geo = new THREE.ExtrudeGeometry(cardShape(CW, CH, R), { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 4, curveSegments: 10 });
  geo.translate(0, 0, -DEPTH / 2);
  const printGeo = new THREE.ShapeGeometry(cardShape(CW - 0.002, CH - 0.002, R), 10);
  { // ShapeGeometry UVs are in shape units; map them to 0..1
    const uv = printGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / CW + 0.5, uv.getY(i) / CH + 0.5);
    uv.needsUpdate = true;
  }
  const zPrint = DEPTH / 2 + 0.0135;

  const printMat = (paint: Painter, gloss = 1) => gloss < 1
    // passes: satin print, low reflections so they read as dark cards
    ? new THREE.MeshStandardMaterial({ map: printTexture(paint, aniso), roughness: 0.75, metalness: 0, envMapIntensity: 0.12, color: 0x9a9a9a })
    : new THREE.MeshPhysicalMaterial({ map: printTexture(paint, aniso), transparent: true, roughness: 0.35, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  const makeCard = (bodyMat: THREE.Material, front: Painter, back?: Painter, gloss = 1) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, bodyMat));
    const f = new THREE.Mesh(printGeo, printMat(front, gloss)); f.position.z = zPrint; group.add(f);
    if (back) { const b = new THREE.Mesh(printGeo, printMat(back)); b.position.z = -zPrint; b.rotation.y = Math.PI; group.add(b); }
    return group;
  };

  // crimson metal body, graphite passes
  const crimson = new THREE.MeshPhysicalMaterial({ color: 0xa0022c, metalness: 0.85, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: new THREE.Color(0xff5a72) });
  const graphite = new THREE.MeshPhysicalMaterial({ color: 0x0d0c0f, metalness: 0.35, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.5 });

  const rig = new THREE.Group();
  scene.add(rig);
  const main = makeCard(crimson, paintFront, paintBack);
  const passGroups = passes.map((p) => makeCard(graphite, paintPass(p), undefined, 0.35));
  passGroups.forEach((g) => rig.add(g));
  rig.add(main);

  // re-print once web fonts are ready
  document.fonts?.ready.then(() => {
    const swap = (grp: THREE.Group, idx: number, paint: Painter) => {
      const m = (grp.children[idx] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.map?.dispose(); m.map = printTexture(paint, aniso); m.needsUpdate = true;
    };
    swap(main, 1, paintFront); swap(main, 2, paintBack);
    passGroups.forEach((g, i) => swap(g, 1, paintPass(passes[i])));
  }).catch(() => {});

  let target = 0, cur = 0, aspect = 1, active = true;
  const pointer = { x: 0, y: 0 }, pc = { x: 0, y: 0 };

  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const N = passGroups.length;
  let stage = 0;
  const st = { flip: 0, open: 0 }; // eased toward the stage targets
  let spin = 0, last = performance.now();
  let raf = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!active || document.hidden) return;
    const t = opts.reducedMotion ? 0 : (now - t0) / 1000;
    const k = opts.reducedMotion ? 1 : 0.045;
    cur = opts.reducedMotion ? target : lerp(cur, target, 0.1);
    st.flip = lerp(st.flip, stage === 1 ? 1 : 0, k);
    st.open = lerp(st.open, stage === 2 ? 1 : 0, k);
    pc.x = lerp(pc.x, pointer.x, 0.06); pc.y = lerp(pc.y, pointer.y, 0.06);
    if (!opts.reducedMotion) spin += dt * (0.16 + st.open * 0.22);

    const wide = aspect > 1.05;
    const flip = ease(st.flip), open = ease(st.open);

    // right of the copy on desktop, above it on phones; drifts up as you leave
    rig.position.x = wide ? 2.75 : 0;
    rig.position.y = (wide ? 0.05 : 1.25) + cur * 1.2;
    rig.scale.setScalar((wide ? 0.86 : 0.48) * (1 - cur * 0.12));
    rig.rotation.x = 0.06 + pc.y * 0.08 - cur * 0.25;
    rig.rotation.y = pc.x * 0.18;

    const bob = Math.sin(t * 0.9) * 0.05;
    main.position.set(0, bob, 0.15 + open * 0.35);
    main.rotation.set(
      -0.12 + Math.sin(t * 0.7) * 0.03,
      -0.32 + Math.sin(t * 0.5) * 0.08 + flip * Math.PI,
      0.05,
    );

    // passes ride a tilted ring around the card, facing outward
    const radius = 2.55 + open * 0.75;
    const tiltX = 0.42 - open * 0.16, tiltZ = -0.16;
    const cx = Math.cos(tiltZ), sz = Math.sin(tiltZ), ctx = Math.cos(tiltX), stx = Math.sin(tiltX);
    passGroups.forEach((g, i) => {
      const a = spin + (i / N) * Math.PI * 2;
      // ring point in its own plane, then tilt about x and z
      let x = Math.sin(a) * radius, y = 0, z = Math.cos(a) * radius * 0.9;
      const y1 = y * ctx - z * stx, z1 = y * stx + z * ctx; y = y1; z = z1;
      const x2 = x * cx - y * sz, y2 = x * sz + y * cx; x = x2; y = y2;
      g.scale.setScalar(0.5);
      g.position.set(x, y + Math.sin(t * 0.8 + i) * 0.04, z);
      g.rotation.set(-0.1, a, tiltZ * 0.6);
      g.visible = true;
    });

    camera.position.x = pc.x * 0.25;
    camera.position.y = pc.y * 0.15;
    camera.lookAt(rig.position.x * 0.15, rig.position.y * 0.15, 0);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    setStage: (n) => { stage = n; },
    setProgress: (p) => { target = clamp01(p); },
    setPointer: (x, y) => { pointer.x = x; pointer.y = y; },
    setActive: (on) => { active = on; },
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.MeshPhysicalMaterial;
        mat.map?.dispose(); mat.dispose();
      });
      geo.dispose(); printGeo.dispose(); envTex.dispose(); pmrem.dispose();
      renderer.dispose();
    },
  };
}
