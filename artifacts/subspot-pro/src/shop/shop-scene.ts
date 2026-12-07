// three.js scene behind the /shop front page.
// Ten glass subscription cards orbit a crimson core. Scroll drives them through
// four formations: orbit ring -> helix (choose) -> fanned deck (pay) -> burst (deliver).
import * as THREE from "three";
import type { ShopProduct } from "./products";

export type SceneProgress = { hero: number; flow: number; after: number };

export type ShopScene = {
  setProgress: (p: SceneProgress) => void;
  setPointer: (x: number, y: number) => void;
  dispose: () => void;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cardTexture(p: ShopProduct, maxAniso: number): THREE.CanvasTexture {
  const W = 1024, H = 640;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  // body
  roundRect(g, 8, 8, W - 16, H - 16, 64);
  const body = g.createLinearGradient(0, 0, W, H);
  body.addColorStop(0, "rgba(40,8,22,0.96)");
  body.addColorStop(0.55, "rgba(12,6,16,0.96)");
  body.addColorStop(1, "rgba(4,6,14,0.96)");
  g.fillStyle = body; g.fill();
  // crimson glow, top right
  g.save(); g.clip();
  const glow = g.createRadialGradient(W * 0.85, H * 0.05, 10, W * 0.85, H * 0.05, W * 0.6);
  glow.addColorStop(0, "rgba(224,16,63,0.55)");
  glow.addColorStop(1, "rgba(224,16,63,0)");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  // sheen stripe
  const sheen = g.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0.35, "rgba(255,255,255,0)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.07)");
  sheen.addColorStop(0.65, "rgba(255,255,255,0)");
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  g.restore();
  // border
  roundRect(g, 8, 8, W - 16, H - 16, 64);
  g.lineWidth = 4; g.strokeStyle = "rgba(255,77,109,0.55)"; g.stroke();
  // chip
  roundRect(g, 72, 76, 110, 80, 18);
  const chip = g.createLinearGradient(72, 76, 182, 156);
  chip.addColorStop(0, "#fda4af"); chip.addColorStop(1, "#c50337");
  g.fillStyle = chip; g.fill();
  // category
  g.fillStyle = p.accent;
  g.beginPath(); g.arc(W - 120, 116, 14, 0, Math.PI * 2); g.fill();
  g.font = "600 34px Inter, sans-serif"; g.fillStyle = "rgba(255,255,255,0.7)"; g.textAlign = "right";
  g.fillText(p.category.toUpperCase(), W - 150, 128);
  // name
  g.textAlign = "left"; g.fillStyle = "#ffffff";
  g.font = "800 88px Inter, sans-serif";
  g.fillText(p.name, 72, 360, W - 144);
  // price
  g.font = "600 40px 'Hind Siliguri', Inter, sans-serif"; g.fillStyle = "rgba(253,164,175,0.95)";
  g.fillText(`৳${p.plans[0].price} / মাস থেকে`, 72, 520);
  g.textAlign = "right"; g.fillStyle = "rgba(255,255,255,0.55)"; g.font = "600 34px Inter, sans-serif";
  g.fillText("SUBSPOT", W - 72, 520);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso);
  return t;
}

function dotTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createShopScene(canvas: HTMLCanvasElement, products: ShopProduct[], opts: { reducedMotion: boolean }): ShopScene {
  const mobile = window.matchMedia("(max-width: 767px)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x02060e, 0.035);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0.4, 11);

  // lights
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const coreLight = new THREE.PointLight(0xe0103f, 60, 18, 1.6);
  scene.add(coreLight);
  const rim = new THREE.DirectionalLight(0xff9aae, 1.6); rim.position.set(-5, 6, 4); scene.add(rim);
  const cool = new THREE.DirectionalLight(0x4f6bff, 0.7); cool.position.set(6, -3, -4); scene.add(cool);

  const world = new THREE.Group();
  scene.add(world);

  // core: faceted crimson gem + wire shell + orbit ring
  const core = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 1),
    new THREE.MeshStandardMaterial({ color: 0x3a0614, emissive: 0xc50337, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.22, flatShading: true }),
  );
  core.add(gem);
  const shell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.75, 1)),
    new THREE.LineBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  core.add(shell);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xe0103f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(7);
  core.add(halo);
  world.add(core);

  const ringTilt = new THREE.Group();
  ringTilt.rotation.x = -1.2;
  ringTilt.rotation.y = 0.25;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.012, 8, 220), ringMat);
  ringTilt.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.006, 8, 220), ringMat.clone());
  (ring2.material as THREE.MeshBasicMaterial).opacity = 0.22;
  ringTilt.add(ring2);
  world.add(ringTilt);

  // cards
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const cardGeo = new THREE.PlaneGeometry(2.05, 1.28);
  const cards = products.map((p) => {
    const mat = new THREE.MeshBasicMaterial({ map: cardTexture(p, maxAniso), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(cardGeo, mat);
    world.add(m);
    return m;
  });
  // redraw once web fonts are in (Hind Siliguri for ৳ and Bangla)
  document.fonts?.ready.then(() => {
    cards.forEach((m, i) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.map = cardTexture(products[i], maxAniso);
      mat.needsUpdate = true;
    });
  }).catch(() => {});

  // particles
  const COUNT = mobile ? 650 : 1500;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const cA = new THREE.Color(0xff2d55), cB = new THREE.Color(0xff9aae), cC = new THREE.Color(0x6b7cff);
  for (let i = 0; i < COUNT; i++) {
    const r = 6 + Math.random() * 22;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.6;
    pos[i * 3 + 2] = r * Math.cos(ph) - 4;
    const c = Math.random() < 0.08 ? cC : cA.clone().lerp(cB, Math.random());
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pMat = new THREE.PointsMaterial({ size: mobile ? 0.11 : 0.09, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(pGeo, pMat);
  scene.add(points);

  // state (target vs. smoothed)
  const target: SceneProgress = { hero: 0, flow: 0, after: 0 };
  const cur: SceneProgress = { hero: 0, flow: 0, after: 0 };
  const pointer = { x: 0, y: 0 }, pCur = { x: 0, y: 0 };
  let aspect = 1;

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  const N = cards.length;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const e = new THREE.Euler();
  const ringQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.2, 0.25, 0));

  // formations ---------------------------------------------------------------
  const ringPos = (i: number, t: number, out: THREE.Vector3) => {
    const a = (i / N) * Math.PI * 2 + t * 0.18;
    out.set(Math.cos(a) * 4.3, Math.sin(a) * 4.3, 0).applyQuaternion(ringQ);
    return out;
  };
  const helixPos = (i: number, t: number, out: THREE.Vector3) => {
    const a = i * 0.95 + t * 0.35;
    return out.set(Math.cos(a) * 2.7, (i - (N - 1) / 2) * 0.62, Math.sin(a) * 2.7);
  };
  const deckPos = (i: number, out: THREE.Vector3) => {
    const k = i - (N - 1) / 2;
    return out.set(k * 0.32, -Math.abs(k) * 0.06 - 0.2, 1.6 + i * 0.04);
  };
  // deliver: cards rush outward through a tunnel past the camera
  const burstPos = (i: number, out: THREE.Vector3) => {
    const a = (i / N) * Math.PI * 2 + 0.3;
    return out.set(Math.cos(a) * 5.2, Math.sin(a) * 3.1, 4.6 + (i % 3) * 0.5);
  };

  let raf = 0, t0 = performance.now(), running = true;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!running) return;
    const t = opts.reducedMotion ? 0 : (now - t0) / 1000;
    const k = opts.reducedMotion ? 1 : 0.085;
    cur.hero = lerp(cur.hero, target.hero, k);
    cur.flow = lerp(cur.flow, target.flow, k);
    cur.after = lerp(cur.after, target.after, k);
    pCur.x = lerp(pCur.x, pointer.x, 0.05);
    pCur.y = lerp(pCur.y, pointer.y, 0.05);

    const f = cur.flow;
    const s1 = smooth(f / 0.3);            // ring -> helix
    const s2 = smooth((f - 0.36) / 0.28);  // helix -> deck
    const s3 = smooth((f - 0.7) / 0.26);   // deck -> burst

    // composition: hero sits right on desktop, above text on phones; centred during the flow
    const wide = aspect > 1.05;
    const heroX = wide ? 4.1 : 0, heroY = wide ? 0.1 : 2.7;
    const center = smooth(cur.hero * 1.1);
    const flowX = wide ? 3.1 : 0, flowY = wide ? 0 : 2.9;
    world.position.x = lerp(lerp(heroX, flowX, center), wide ? 1.2 : 0, s3);
    world.position.y = lerp(lerp(heroY, flowY, center), wide ? 0 : 1.4, s3);
    const scaleBase = wide ? 0.86 : 0.5;
    world.scale.setScalar(scaleBase * lerp(1, wide ? 1.0 : 1.1, center));
    world.rotation.y = lerp(-0.25, 0, center) + pCur.x * 0.12;
    world.rotation.x = pCur.y * 0.06;

    // core
    const coreScale = lerp(1, 0.75, s2) * (1 - s3 * 0.75) * (1 + Math.sin(t * 2.2) * 0.025);
    const coreFade = 1 - smooth(cur.after * 1.6);
    core.scale.setScalar(coreScale * coreFade);
    core.visible = coreFade > 0.01;
    gem.rotation.set(t * 0.22, t * 0.31, 0);
    shell.rotation.set(-t * 0.12, t * 0.18, t * 0.05);
    (gem.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + s2 * 0.6 + Math.sin(t * 3) * 0.08;
    coreLight.intensity = 60 + s2 * 50;
    ringTilt.rotation.z = t * 0.05;
    ringMat.opacity = 0.5 * (1 - s1);
    (ring2.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 - s1);

    // cards
    cards.forEach((m, i) => {
      ringPos(i, t, tmp);
      helixPos(i, t, tmp2);
      tmp.lerp(tmp2, s1);
      deckPos(i, tmp2);
      tmp.lerp(tmp2, s2);
      burstPos(i, tmp2);
      tmp.lerp(tmp2, s3);
      tmp.y += Math.sin(t * 1.3 + i) * 0.06 * (1 - s2);
      m.position.copy(tmp);

      // orientation: face the camera, with a little life
      m.lookAt(camera.position.x - world.position.x, camera.position.y - world.position.y, camera.position.z);
      q1.copy(m.quaternion);
      e.set(Math.sin(t * 0.7 + i) * 0.12 * (1 - s2), Math.cos(t * 0.6 + i) * 0.18 * (1 - s2), 0);
      q2.setFromEuler(e);
      q1.multiply(q2);
      // deck fan
      const kk = i - (N - 1) / 2;
      e.set(0, 0, -kk * 0.09 * s2 * (1 - s3));
      q2.setFromEuler(e);
      q1.multiply(q2);
      m.quaternion.copy(q1);

      const sc = lerp(1, 0.92, s2) * lerp(1, 1.05, s3);
      m.scale.setScalar(sc);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - s3 * 0.45) * (1 - smooth(cur.after * 1.6));
      m.visible = mat.opacity > 0.01;
      m.renderOrder = Math.round(m.position.z * 10) + 100;
    });

    // particles: slow drift; stretch into a warp during "deliver"
    points.rotation.y = t * 0.02 + pCur.x * 0.05;
    points.rotation.x = pCur.y * 0.03;
    points.scale.set(1, 1, 1 + s3 * 2.2);
    pMat.opacity = 0.85 - cur.after * 0.35;

    // camera
    camera.position.x = pCur.x * 0.6;
    camera.position.y = 0.4 + pCur.y * 0.35 - s2 * 0.2;
    camera.position.z = lerp(11, 9.6, s1) - s3 * 1.2 + cur.after * 2;
    camera.lookAt(world.position.x * 0.35, world.position.y * 0.35, 0);

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  const onVis = () => { running = !document.hidden; };
  document.addEventListener("visibilitychange", onVis);

  return {
    setProgress: (p) => { target.hero = p.hero; target.flow = p.flow; target.after = p.after; },
    setPointer: (x, y) => { pointer.x = x; pointer.y = y; },
    dispose: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      scene.traverse((o) => {
        const any = o as THREE.Mesh;
        any.geometry?.dispose?.();
        const mats = Array.isArray(any.material) ? any.material : any.material ? [any.material] : [];
        mats.forEach((mm) => { (mm as THREE.MeshBasicMaterial).map?.dispose(); mm.dispose(); });
      });
      renderer.dispose();
    },
  };
}
