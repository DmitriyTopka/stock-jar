"use client";
// The jar you can turn with a finger. Plain three.js, no physics and no
// helper libraries, so it stays light enough for a wallet browser on a phone.
// What is inside comes only from the contract (see lib/jarItems.ts): one coin
// per contribution. Nothing here invents coins for looks.
//
// Glass is deliberately cheap (transparent, reflections, a highlight) rather
// than real refraction, which renders the scene twice and stutters on phones.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { JarCoin } from "@/lib/jarItems";

type State = "collecting" | "opened" | "refunding";

export type Jar3DProps = {
  coins: JarCoin[];
  state: State;
  ticker: string;            // shown on each coin as text, never a company logo
  tag: { to: string; date: string };
  onPick?: (coin: JarCoin | null) => void;
  height?: number;
};

// Jar size in scene units.
const R = 1.0;          // outer radius of the body
const WALL = 0.05;
const BOTTOM = -1.15;
const SHOULDER = 0.95;
const NECK_R = 0.78;
const TOP = 1.32;

export function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

// Where coin number i of n sits: flat layers, one in the middle and a ring
// around it, each coin slightly tilted so the pile looks dropped, not placed.
function coinLayout(n: number) {
  const r = n > 24 ? 0.2 : n > 10 ? 0.26 : 0.32;
  const t = r * 0.2;
  const ringR = R - WALL - r - 0.06;
  const ring = Math.max(5, Math.floor((2 * Math.PI * ringR) / (2 * r * 1.04)));
  const perLayer = ring + 1;
  const out: { x: number; y: number; z: number; rx: number; rz: number; ry: number }[] = [];
  for (let i = 0; i < n; i++) {
    const layer = Math.floor(i / perLayer);
    const k = i % perLayer;
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    const rnd = (m: number) => ((Math.sin(seed * m) + 1) / 2);
    const a = (k / ring) * Math.PI * 2 + layer * 0.45;
    const x = k === 0 ? (rnd(1) - 0.5) * 0.12 : Math.cos(a) * ringR;
    const z = k === 0 ? (rnd(2) - 0.5) * 0.12 : Math.sin(a) * ringR;
    out.push({
      x, z,
      y: BOTTOM + WALL + t / 2 + layer * t * 1.9 + (k === 0 ? 0 : t * 0.5),
      rx: (rnd(3) - 0.5) * 0.35, rz: (rnd(4) - 0.5) * 0.35, ry: rnd(5) * Math.PI * 2,
    });
  }
  return { r, t, out };
}

function coinFace(ticker: string, rim: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(100, 90, 10, 128, 128, 130);
  grad.addColorStop(0, "#fbe7a6");
  grad.addColorStop(0.55, "#e2b456");
  grad.addColorStop(1, "#a97a2c");
  g.fillStyle = grad;
  g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.lineWidth = 16; g.strokeStyle = rim;
  g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.strokeStyle = "rgba(90,62,20,0.55)";
  g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#6b4a17";
  g.font = "700 62px Georgia, serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(ticker, 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function tagTexture(to: string, date: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 320; c.height = 200;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f3e8d2"; g.fillRect(0, 0, 320, 200);
  g.fillStyle = "rgba(120,90,50,0.08)";
  for (let i = 0; i < 400; i++) g.fillRect(Math.random() * 320, Math.random() * 200, 2, 2);
  g.fillStyle = "#2a241b";
  g.textAlign = "center";
  g.font = "italic 600 40px Georgia, serif";
  const name = to.length > 14 ? to.slice(0, 13) + "…" : to;
  g.fillText(`For ${name}`, 170, 92);
  g.fillStyle = "#7a6a52";
  g.font = "500 26px ui-monospace, Menlo, monospace";
  g.fillText(date, 170, 140);
  g.fillStyle = "#c9b48e";
  g.beginPath(); g.arc(34, 100, 10, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function scrollTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f6edda"; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#c8a45a"; g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 108);
  g.strokeStyle = "rgba(160,120,50,0.35)"; g.lineWidth = 2;
  for (let x = 30; x < 500; x += 14) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 7, 106); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export default function Jar3D({ coins, state, ticker, tag, onPick, height = 340 }: Jar3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setCoins: (c: JarCoin[], s: State) => void } | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const latest = useRef({ coins, state });
  latest.current = { coins, state };

  // Build the scene once.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "pan-y";

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0.55, 6.4);

    scene.add(new THREE.HemisphereLight(0xfff4dc, 0xd8c3a0, 0.9));
    const key = new THREE.DirectionalLight(0xfff0d0, 1.6);
    key.position.set(-3, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd98a, 1.1);
    rim.position.set(3, 1, -3);
    scene.add(rim);

    const jar = new THREE.Group();
    jar.position.y = -0.05;
    scene.add(jar);

    // Glass body: one profile turned around the axis.
    const prof: THREE.Vector2[] = [];
    prof.push(new THREE.Vector2(0, BOTTOM));
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      prof.push(new THREE.Vector2(R - 0.18 + Math.sin(a) * 0.18, BOTTOM + 0.18 - Math.cos(a) * 0.18));
    }
    prof.push(new THREE.Vector2(R, SHOULDER - 0.1));
    for (let i = 1; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      prof.push(new THREE.Vector2(NECK_R + (R - NECK_R) * Math.cos(a), SHOULDER - 0.1 + Math.sin(a) * 0.22));
    }
    prof.push(new THREE.Vector2(NECK_R, TOP - 0.16));
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.16,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false,
      specularIntensity: 1, ior: 1.45,
    });
    const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), glassMat);
    glass.renderOrder = 2;
    jar.add(glass);

    // A soft vertical highlight so the glass reads as glass even on a light page.
    const shine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12, 1.6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    shine.position.set(-0.62, 0.0, 0.74);
    shine.rotation.y = -0.6;
    shine.renderOrder = 3;
    jar.add(shine);

    // Gold lid with a coin slot.
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a845, metalness: 1, roughness: 0.28, envMapIntensity: 1.3 });
    const lid = new THREE.Group();
    const lidBody = new THREE.Mesh(new THREE.CylinderGeometry(NECK_R + 0.06, NECK_R + 0.06, 0.26, 64), gold);
    lid.add(lidBody);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(NECK_R + 0.065, 0.012, 8, 64), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.08 + i * 0.08;
      lid.add(ring);
    }
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.07), new THREE.MeshBasicMaterial({ color: 0x2a1d08 }));
    slot.position.y = 0.131;
    lid.add(slot);
    const slotGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.05), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0 }));
    slotGlow.rotation.x = -Math.PI / 2;
    slotGlow.position.y = 0.142;
    lid.add(slotGlow);
    const lidHome = new THREE.Vector3(0, TOP - 0.03, 0);
    lid.position.copy(lidHome);
    jar.add(lid);

    // Paper tag on a string at the neck, with the real name and date.
    const tagGroup = new THREE.Group();
    const tagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.5),
      new THREE.MeshStandardMaterial({ map: tagTexture(tag.to, tag.date), roughness: 0.9, side: THREE.DoubleSide }),
    );
    tagGroup.add(tagMesh);
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0xb8975a, roughness: 0.8 }),
    );
    string.position.set(-0.42, 0.24, -0.02);
    string.rotation.z = 0.95;
    tagGroup.add(string);
    tagGroup.position.set(1.08, 0.72, 0.38);
    tagGroup.rotation.set(0.05, 0.42, -0.18);
    jar.add(tagGroup);

    // Coins.
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xc9953c, metalness: 1, roughness: 0.32, envMapIntensity: 1.2 });
    const faceCache = new Map<string, THREE.MeshStandardMaterial>();
    const faceMat = (color: string) => {
      let m = faceCache.get(color);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ map: coinFace(ticker, color), metalness: 0.85, roughness: 0.3, envMapIntensity: 1.1 });
        faceCache.set(color, m);
      }
      return m;
    };
    const coinGroup = new THREE.Group();
    jar.add(coinGroup);
    type Live = { mesh: THREE.Mesh; coin: JarCoin; target: THREE.Vector3; born: number };
    let live: Live[] = [];
    let shown = -1;

    // The certificate the coins turn into once the jar is opened.
    const scroll = new THREE.Group();
    const paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 1.3, 32, 1, false),
      new THREE.MeshStandardMaterial({ map: scrollTexture(), roughness: 0.85 }),
    );
    paper.rotation.z = Math.PI / 2;
    scroll.add(paper);
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.03, 10, 40), new THREE.MeshStandardMaterial({ color: 0x6f93d6, roughness: 0.5 }));
    ribbon.rotation.y = Math.PI / 2;
    scroll.add(ribbon);
    scroll.visible = false;
    scene.add(scroll);

    let jarState: State = "collecting";
    let stateAt = 0;

    function setCoins(next: JarCoin[], s: State) {
      const firstPaint = shown < 0;
      const { r, t, out } = coinLayout(next.length);
      const geo = new THREE.CylinderGeometry(r, r, t, 40);
      const keep = new Map(live.map((l) => [l.coin.index, l]));
      const nextLive: Live[] = [];
      next.forEach((coin, i) => {
        const p = out[i];
        let l = keep.get(coin.index);
        if (l) {
          keep.delete(coin.index);
          l.mesh.geometry.dispose();
          l.mesh.geometry = geo;
        } else {
          const mesh = new THREE.Mesh(geo, [sideMat, faceMat(coin.color), faceMat(coin.color)]);
          mesh.userData.coin = coin;
          coinGroup.add(mesh);
          l = { mesh, coin, target: new THREE.Vector3(), born: firstPaint || reduce ? -1 : performance.now() + nextLive.filter((x) => x.born > 0).length * 260 };
          if (l.born > 0) mesh.position.set(0, TOP + 0.7, 0); else mesh.position.set(p.x, p.y, p.z);
        }
        l.target.set(p.x, p.y, p.z);
        l.mesh.rotation.set(p.rx, p.ry, p.rz);
        nextLive.push(l);
      });
      // Coins that left (refunded) rise out through the slot and vanish.
      keep.forEach((l) => { l.born = -2; l.target.set(l.mesh.position.x * 0.2, TOP + 1.6, 0); nextLive.push(l); });
      live = nextLive;
      shown = next.length;
      if (s !== jarState) { jarState = s; stateAt = performance.now(); }
    }
    api.current = { setCoins };
    setCoins(latest.current.coins, latest.current.state);

    // Size to the box.
    const resize = () => {
      const w = el.clientWidth || 300;
      const h = el.clientHeight || height;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = w + "px";
      renderer.domElement.style.height = h + "px";
      camera.aspect = w / h;
      camera.position.z = w / h < 0.9 ? 7.6 : 6.4;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.autoRotate = !reduce;
    controls.autoRotateSpeed = 1.1;
    controls.target.set(0, 0, 0);

    // Tap a coin to see whose it is.
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(coinGroup.children, false)[0];
      pickRef.current?.(hit ? (hit.object.userData.coin as JarCoin) : null);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    // Only draw while on screen, to spare the phone battery.
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 });
    io.observe(el);

    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      const now = performance.now();
      const dt = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;

      // Gentle float, the jar hangs in the light.
      if (!reduce) jar.position.y = -0.05 + Math.sin(time * 0.9) * 0.05;

      for (const l of live) {
        if (l.born === -2) {
          l.mesh.position.lerp(l.target, 1 - Math.pow(0.02, dt));
          if (l.mesh.position.y > TOP + 1.4) coinGroup.remove(l.mesh);
          continue;
        }
        if (l.born > 0) {
          if (now < l.born) continue;
          // fall in through the slot
          l.mesh.position.lerp(l.target, 1 - Math.pow(0.004, dt));
          if (l.mesh.position.distanceTo(l.target) < 0.01) l.born = -1;
        }
      }
      live = live.filter((l) => l.mesh.parent);
      const falling = live.some((l) => l.born > 0);
      (slotGlow.material as THREE.MeshBasicMaterial).opacity = falling ? 0.9 : (jarState === "collecting" && live.length === 0 ? 0.35 + Math.sin(time * 2) * 0.25 : 0);

      // Opened: lid lifts, coins rise and fold into one certificate.
      const since = (now - stateAt) / 1000;
      if (jarState === "opened") {
        const k = reduce ? 1 : Math.min(1, since / 1.6);
        lid.position.set(lidHome.x - 0.5 * k, lidHome.y + 0.9 * k, lidHome.z);
        lid.rotation.z = 0.5 * k;
        coinGroup.children.forEach((c, i) => {
          c.position.y += (TOP + 0.6 - c.position.y) * Math.min(1, dt * 2.2);
          c.scale.setScalar(Math.max(0.001, 1 - k));
          c.rotation.y += dt * (2 + i * 0.1);
        });
        scroll.visible = k > 0.6;
        scroll.position.set(0, TOP + 0.75 + Math.sin(time * 1.2) * 0.05, 0.3);
        scroll.rotation.y = Math.sin(time * 0.6) * 0.35;
        scroll.scale.setScalar(Math.min(1, Math.max(0.001, (k - 0.6) / 0.4)));
      } else {
        lid.position.copy(lidHome);
        lid.rotation.z = 0;
        scroll.visible = false;
        coinGroup.children.forEach((c) => c.scale.setScalar(1));
      }

      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mm) => { (mm as THREE.MeshStandardMaterial).map?.dispose(); mm.dispose(); });
      });
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
      shown = -1;
    };
    // The scene is built once; tag text changes rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker, tag.to, tag.date, height]);

  // Feed the contract's coins in whenever they change.
  useEffect(() => { api.current?.setCoins(coins, state); }, [coins, state]);

  return <div ref={host} style={{ width: "100%", height, cursor: "grab" }} aria-label={`A jar with ${coins.length} ${coins.length === 1 ? "contribution" : "contributions"} in it. Drag to turn it.`} role="img" />;
}
