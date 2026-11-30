/*
 * Three.js scene for the interactive 3-burner cooking range viewer.
 * Pure browser code — loaded on demand by <Stove3D/> via dynamic import,
 * so three.js never ships in the main bundle.
 *
 * Units are inches (the range is 72 × 24 × 30), origin on the floor at the centre.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type StoveScene = {
  toggleBurner(i: number): void;
  setAllBurners(on: boolean): void;
  setTrays(out: boolean): void;
  setAutoRotate(on: boolean): void;
  zoom(factor: number): void;
  resetView(): void;
  setActive(on: boolean): void;
  dispose(): void;
};

export type StoveSceneOptions = {
  reducedMotion?: boolean;
  onBurnersChange?: (lit: boolean[]) => void;
  onTraysChange?: (out: boolean) => void;
};

const W = 72;
const H = 30;
const BURNER_X = [-24, 0, 24];
const BURNER_Z = 0.5;
const TRAY_TRAVEL = 12;
const TARGET = new THREE.Vector3(0, 17, 0);
const HOME = new THREE.Vector3(62, 52, 104);
const MIN_DIST = 55;
const MAX_DIST = 230;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Fine horizontal streaks used as a roughness map → brushed stainless look. */
function brushedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7a7a7a';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 70 + Math.random() * 90;
    g.fillStyle = `rgba(${v},${v},${v},${0.2 + Math.random() * 0.35})`;
    g.fillRect(Math.random() * 612 - 100, Math.random() * 512, 60 + Math.random() * 380, 0.5 + Math.random());
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function createStoveScene(host: HTMLElement, opts: StoveSceneOptions = {}): StoveScene {
  const reduced = !!opts.reducedMotion;

  /* ---------- renderer / scene / camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(32, 1, 1, 1000);
  camera.position.copy(HOME);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = MIN_DIST;
  controls.maxDistance = MAX_DIST;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.rotateSpeed = 0.7;
  controls.autoRotate = !reduced;
  controls.autoRotateSpeed = 0.9;
  // Let vertical swipes scroll the page on phones; horizontal drags rotate.
  canvas.style.touchAction = 'pan-y';

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(45, 95, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 260 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xfff4e0, 0.8);
  rim.position.set(-80, 40, -60);
  scene.add(rim);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  /* ---------- materials ---------- */
  const brushed = brushedTexture();
  const steel = new THREE.MeshStandardMaterial({ color: 0xe4e7ea, metalness: 1, roughness: 0.3, roughnessMap: brushed, envMapIntensity: 1.5 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0xb9bec3, metalness: 1, roughness: 0.25, envMapIntensity: 1.3 });
  const castIron = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, metalness: 0.55, roughness: 0.72 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xd4d6d8, metalness: 0.85, roughness: 0.5 });
  const aluDark = new THREE.MeshStandardMaterial({ color: 0x8e9195, metalness: 0.8, roughness: 0.55 });
  const portMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.3, roughness: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xcfa24a, metalness: 1, roughness: 0.32 });
  const redKnob = new THREE.MeshPhysicalMaterial({ color: 0xc9141c, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const blackKnob = new THREE.MeshPhysicalMaterial({ color: 0x121212, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const whitePlastic = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.6 });
  const flameOuter = new THREE.MeshBasicMaterial({ color: 0x2f6bff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameInner = new THREE.MeshBasicMaterial({ color: 0xa9d4ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });

  /* ---------- helpers ---------- */
  const shade = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); return shade(m); };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, r = 0) =>
    at(new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat), x, y, z);
  const cyl = (rt: number, rb: number, h: number, seg: number, mat: THREE.Material) =>
    shade(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat));

  const stove = new THREE.Group();
  scene.add(stove);

  /* ---------- frame: legs, rails, bottom rack ---------- */
  const frame = new THREE.Group();
  stove.add(frame);
  for (const x of [-35, 35]) for (const z of [-11, 11]) {
    frame.add(box(1.6, 28, 1.6, steel, x, 15, z, 0.18));
    frame.add(box(1.9, 1, 1.9, whitePlastic, x, 0.5, z, 0.25));
  }
  for (const y of [6, 18]) {
    for (const z of [-11, 11]) frame.add(box(68.4, 1.2, 1.2, steel, 0, y, z, 0.12));
    for (const x of [-35, 35]) frame.add(box(1.2, 1.2, 20.4, steel, x, y, 0, 0.12));
  }
  const slatGeo = new RoundedBoxGeometry(0.9, 0.45, 21.4, 2, 0.15);
  for (let x = -33; x <= 33.01; x += 3) frame.add(at(new THREE.Mesh(slatGeo, steel), x, 6.83, 0));

  /* ---------- top: slab, apron, backsplash, gas inlet ---------- */
  const top = new THREE.Group();
  stove.add(top);
  top.add(box(W + 0.8, 1, 24.8, steel, 0, H - 0.5, 0, 0.3));
  top.add(box(71.6, 3.6, 0.8, steel, 0, 27.2, 11.3, 0.12));
  top.add(box(71.6, 3.6, 0.8, steel, 0, 27.2, -11.3, 0.12));
  for (const x of [-35.4, 35.4]) top.add(box(0.8, 3.6, 22, steel, x, 27.2, 0, 0.12));

  const splash = new THREE.Group();
  stove.add(splash);
  splash.add(box(W + 0.8, 6.5, 0.5, steel, 0, H + 3.25, -12.15, 0.2));
  const roll = cyl(0.35, 0.35, W + 0.8, 16, steel);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, H + 6.5, -12.05);
  splash.add(roll);

  const inlet = cyl(0.42, 0.42, 1.8, 16, brass);
  inlet.rotation.z = Math.PI / 2;
  inlet.position.set(-36.6, 27.2, -5);
  const nut = cyl(0.65, 0.65, 0.6, 6, brass);
  nut.rotation.z = Math.PI / 2;
  nut.position.set(-36.1, 27.2, -5);
  top.add(inlet, nut);

  /* ---------- cast-iron grates + burners ---------- */
  const plateShape = (() => {
    const s = 10.5, r = 0.9;
    const sh = new THREE.Shape();
    sh.moveTo(-s + r, -s);
    sh.lineTo(s - r, -s); sh.quadraticCurveTo(s, -s, s, -s + r);
    sh.lineTo(s, s - r); sh.quadraticCurveTo(s, s, s - r, s);
    sh.lineTo(-s + r, s); sh.quadraticCurveTo(-s, s, -s, s - r);
    sh.lineTo(-s, -s + r); sh.quadraticCurveTo(-s, -s, -s + r, -s);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 4.7, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    return sh;
  })();
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 40 });
  plateGeo.rotateX(-Math.PI / 2);

  const ribGeo = (len: number) => {
    const p = new THREE.Shape();
    p.moveTo(0, 0); p.lineTo(len, 0); p.lineTo(len, 0.7); p.lineTo(2.2, 1.55); p.lineTo(0.25, 1.55); p.lineTo(0, 1.3); p.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(p, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
    g.translate(0, 0, -0.275);
    return g;
  };
  const ribEdge = ribGeo(5.0);
  const ribDiag = ribGeo(8.8);

  const grates: THREE.Group[] = [];
  const flames: { group: THREE.Group; cones: THREE.Mesh[]; light: THREE.PointLight; level: number; target: number }[] = [];

  BURNER_X.forEach((bx) => {
    const g = new THREE.Group();
    g.position.set(bx, H, BURNER_Z);
    stove.add(g);
    grates.push(g);

    const well = cyl(4.7, 4.7, 0.12, 40, castIron);
    well.position.y = 0.06;
    g.add(well);
    g.add(shade(new THREE.Mesh(plateGeo, castIron)));
    for (const [w, d, x, z] of [[21, 0.6, 0, 10.2], [21, 0.6, 0, -10.2], [0.6, 21, 10.2, 0], [0.6, 21, -10.2, 0]] as const) {
      g.add(box(w, 0.5, d, castIron, x, 0.8, z, 0.12));
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 4;
      const rib = shade(new THREE.Mesh(k % 2 === 0 ? ribDiag : ribEdge, castIron));
      rib.position.set(Math.cos(a) * 5.4, 0.5, Math.sin(a) * 5.4);
      rib.rotation.y = -a;
      g.add(rib);
    }

    // ring burner
    const body = cyl(3.3, 3.55, 1.1, 48, alu);
    body.position.y = 0.65;
    const crown = cyl(3.05, 3.2, 0.4, 48, aluDark);
    crown.position.y = 1.4;
    const cap = cyl(1.4, 1.55, 0.55, 32, alu);
    cap.position.y = 1.5;
    g.add(body, crown, cap);
    const ports = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.3, 0.22), portMat, 30);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      m4.makeRotationY(-a).setPosition(Math.cos(a) * 3.12, 1.42, Math.sin(a) * 3.12);
      ports.setMatrixAt(k, m4);
    }
    g.add(ports);

    // brass pilot tube toward the back-right, as on the real range
    const tubeDir = -0.7;
    const tube = cyl(0.26, 0.26, 4.2, 14, brass);
    tube.rotation.set(0, -tubeDir, Math.PI / 2);
    tube.position.set(Math.cos(tubeDir) * 4.4, 1.05, Math.sin(tubeDir) * 4.4);
    const tip = cyl(0.36, 0.36, 0.5, 14, brass);
    tip.rotation.copy(tube.rotation);
    tip.position.set(Math.cos(tubeDir) * 2.4, 1.05, Math.sin(tubeDir) * 2.4);
    g.add(tube, tip);

    // flames (hidden until lit)
    const fg = new THREE.Group();
    fg.position.y = 1.55;
    fg.visible = false;
    g.add(fg);
    const outerGeo = new THREE.ConeGeometry(0.36, 2.8, 8, 1, true).translate(0, 1.4, 0);
    const innerGeo = new THREE.ConeGeometry(0.2, 1.3, 8, 1, true).translate(0, 0.65, 0);
    const cones: THREE.Mesh[] = [];
    const n = 22;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2);
      pivot.rotation.y = -a;
      const o = new THREE.Mesh(outerGeo, flameOuter);
      o.rotation.z = -0.42;
      o.userData.phase = Math.random() * Math.PI * 2;
      const i = new THREE.Mesh(innerGeo, flameInner);
      i.rotation.z = -0.42;
      i.userData.phase = o.userData.phase;
      pivot.add(o, i);
      fg.add(pivot);
      cones.push(o, i);
    }
    const light = new THREE.PointLight(0x3d6dff, 0, 26, 2);
    light.position.y = 2.5;
    g.add(light);
    flames.push({ group: fg, cones, light, level: 0, target: 0 });
  });

  /* ---------- knobs (black pilot + red main per burner) ---------- */
  const knobs: { pivot: THREE.Group; burner: number; angle: number }[] = [];
  const knobBody = new THREE.CylinderGeometry(1.0, 1.12, 1.05, 8);
  const knobCap = new THREE.CylinderGeometry(0.72, 0.98, 0.35, 8);
  const bezelGeo = new THREE.CylinderGeometry(1.3, 1.3, 0.16, 32);
  const dotGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16);
  const pointerGeo = new THREE.BoxGeometry(0.16, 0.05, 0.75);
  const pointerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  BURNER_X.forEach((bx, burner) => {
    for (const [dx, mat] of [[-2.3, blackKnob], [2.3, redKnob]] as const) {
      const mount = new THREE.Group();
      mount.position.set(bx + dx, 27.2, 11.7);
      mount.rotation.x = Math.PI / 2; // knob axis (local Y) points out of the fascia (+Z)
      const bezel = shade(new THREE.Mesh(bezelGeo, steelDark));
      bezel.position.y = 0.08;
      const pivot = new THREE.Group();
      const b = shade(new THREE.Mesh(knobBody, mat));
      b.position.y = 0.68;
      const c = shade(new THREE.Mesh(knobCap, mat));
      c.position.y = 1.38;
      const dot = new THREE.Mesh(dotGeo, brass);
      dot.position.y = 1.58;
      const ptr = new THREE.Mesh(pointerGeo, pointerMat);
      ptr.position.set(0, 1.57, -0.55);
      pivot.add(b, c, dot, ptr);
      mount.add(bezel, pivot);
      mount.userData = { kind: 'knob', burner };
      top.add(mount);
      knobs.push({ pivot, burner, angle: 0 });
    }
  });

  /* ---------- slide-out drip trays ---------- */
  const trays: { group: THREE.Group; offset: number }[] = [];
  BURNER_X.forEach((bx) => {
    const t = new THREE.Group();
    t.position.set(bx, 18.6, 1.4);
    t.userData = { kind: 'tray' };
    t.add(box(19.4, 0.12, 22, steel, 0, 0.06, 0));
    for (const x of [-9.65, 9.65]) t.add(box(0.12, 1.5, 22, steel, x, 0.75, 0));
    t.add(box(19.4, 1.5, 0.12, steel, 0, 0.75, -11));
    t.add(box(19.4, 2.4, 0.14, steel, 0, 1.2, 11));
    const lip = box(19.4, 0.14, 1.5, steel, 0, 2.35, 11.6, 0.05);
    lip.rotation.x = 0.35;
    t.add(lip);
    stove.add(t);
    trays.push({ group: t, offset: 0 });
  });

  /* ---------- state ---------- */
  const lit = [false, false, false];
  let traysOut = false;
  let autoRotate = !reduced;
  let resumeTimer = 0;
  let zoomDist: number | null = null;
  let camTween: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number } | null = null;

  const emitBurners = () => opts.onBurnersChange?.([...lit]);
  const setBurner = (i: number, on: boolean) => {
    lit[i] = on;
    flames[i].target = on ? 1 : 0;
    for (const k of knobs) if (k.burner === i) k.angle = on ? -Math.PI / 2 : 0;
  };

  /* ---------- intro: parts drop into place ---------- */
  type IntroItem = { obj: THREE.Object3D; base: THREE.Vector3; off: THREE.Vector3; delay: number; dur: number; scale?: boolean };
  const intro: IntroItem[] = [];
  const addIntro = (obj: THREE.Object3D, off: [number, number, number], delay: number, dur = 900, scale = false) =>
    intro.push({ obj, base: obj.position.clone(), off: new THREE.Vector3(...off), delay, dur, scale });
  if (!reduced) {
    addIntro(frame, [0, -6, 0], 0, 900);
    addIntro(top, [0, 28, 0], 250, 1000);
    addIntro(splash, [0, 0, -30], 450, 900);
    grates.forEach((g, i) => addIntro(g, [0, 30, 0], 650 + i * 160, 900));
    trays.forEach((t, i) => addIntro(t.group, [0, 0, 40], 900 + i * 140, 900));
    camera.position.copy(HOME).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.9).multiplyScalar(1.35);
    camTween = { from: camera.position.clone(), to: HOME.clone(), t0: performance.now(), dur: 2200 };
  }
  const introStart = performance.now();

  /* ---------- picking ---------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickTargets = () => [...knobs.map((k) => k.pivot.parent!), ...trays.map((t) => t.group)];
  const pick = (e: PointerEvent): { kind: string; burner?: number } | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickTargets(), true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.kind) o = o.parent;
    return o ? (o.userData as { kind: string; burner?: number }) : null;
  };

  let downAt: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => { downAt = { x: e.clientX, y: e.clientY }; pauseAuto(); };
  const onUp = (e: PointerEvent) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) { downAt = null; return; }
    downAt = null;
    const hit = pick(e);
    if (hit?.kind === 'knob' && hit.burner !== undefined) { setBurner(hit.burner, !lit[hit.burner]); emitBurners(); }
    else if (hit?.kind === 'tray') { api.setTrays(!traysOut); opts.onTraysChange?.(traysOut); }
  };
  let hoverQueued = false;
  const onMove = (e: PointerEvent) => {
    if (e.buttons || hoverQueued || e.pointerType !== 'mouse') return;
    hoverQueued = true;
    requestAnimationFrame(() => { hoverQueued = false; canvas.style.cursor = pick(e) ? 'pointer' : 'grab'; });
  };
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onMove);

  // Plain wheel scrolls the page; Ctrl/⌘ + wheel (or fullscreen) zooms the model.
  const onWheelCapture = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey || document.fullscreenElement)) e.stopPropagation();
    else pauseAuto();
  };
  host.addEventListener('wheel', onWheelCapture, { capture: true });

  function pauseAuto() {
    controls.autoRotate = false;
    zoomDist = null;
    camTween = null;
    window.clearTimeout(resumeTimer);
    if (autoRotate) resumeTimer = window.setTimeout(() => { controls.autoRotate = autoRotate; }, 5000);
  }

  /* ---------- sizing ---------- */
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    camera.aspect = w / h;
    // keep the whole 72" range in frame on narrow screens
    camera.fov = w / h < 1 ? 44 : 32;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  const tick = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const now = performance.now();
    const t = now / 1000;

    for (const it of intro) {
      const p = easeOut(clamp01((now - introStart - it.delay) / it.dur));
      it.obj.position.copy(it.base).addScaledVector(it.off, 1 - p);
    }

    if (camTween) {
      const p = easeOut(clamp01((now - camTween.t0) / camTween.dur));
      camera.position.lerpVectors(camTween.from, camTween.to, p);
      if (p >= 1) camTween = null;
    } else if (zoomDist !== null) {
      tmp.copy(camera.position).sub(controls.target);
      const d = THREE.MathUtils.lerp(tmp.length(), zoomDist, 1 - Math.exp(-dt * 10));
      camera.position.copy(controls.target).add(tmp.setLength(d));
      if (Math.abs(d - zoomDist) < 0.2) zoomDist = null;
    }

    for (const k of knobs) k.pivot.rotation.y += (k.angle - k.pivot.rotation.y) * (1 - Math.exp(-dt * 12));

    for (const tr of trays) {
      const target = traysOut ? TRAY_TRAVEL : 0;
      tr.offset += (target - tr.offset) * (1 - Math.exp(-dt * (reduced ? 30 : 6)));
      if (!intro.some((i) => i.obj === tr.group && now - introStart < i.delay + i.dur)) {
        tr.group.position.z = 1.4 + tr.offset;
      }
    }

    flames.forEach((f, i) => {
      f.level += (f.target - f.level) * (1 - Math.exp(-dt * (f.target ? 5 : 9)));
      f.group.visible = f.level > 0.02;
      f.light.intensity = f.level * 45 * (0.92 + 0.08 * Math.sin(t * 23 + i));
      if (f.group.visible) {
        for (const c of f.cones) {
          const ph = c.userData.phase as number;
          const s = f.level * (0.82 + 0.14 * Math.sin(t * 19 + ph) + 0.08 * Math.sin(t * 41 + ph * 2.3));
          c.scale.set(0.9 + 0.1 * f.level, Math.max(0.01, s), 0.9 + 0.1 * f.level);
        }
      }
    });

    controls.update(dt);
    renderer.render(scene, camera);
  };

  let active = false;
  const api: StoveScene = {
    toggleBurner(i) { setBurner(i, !lit[i]); emitBurners(); },
    setAllBurners(on) { lit.forEach((_, i) => setBurner(i, on)); emitBurners(); },
    setTrays(out) { traysOut = out; },
    setAutoRotate(on) {
      autoRotate = on && !reduced;
      window.clearTimeout(resumeTimer);
      controls.autoRotate = autoRotate;
    },
    zoom(factor) {
      camTween = null;
      const cur = zoomDist ?? camera.position.distanceTo(controls.target);
      zoomDist = THREE.MathUtils.clamp(cur * factor, MIN_DIST, MAX_DIST);
    },
    resetView() {
      zoomDist = null;
      camTween = { from: camera.position.clone(), to: HOME.clone(), t0: performance.now(), dur: reduced ? 1 : 900 };
    },
    setActive(on) {
      if (on === active) return;
      active = on;
      if (on) clock.getDelta();
      renderer.setAnimationLoop(on ? tick : null);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      window.clearTimeout(resumeTimer);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointermove', onMove);
      host.removeEventListener('wheel', onWheelCapture, { capture: true });
      controls.dispose();
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
        }
      });
      mats.forEach((m) => m.dispose());
      brushed.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };

  api.setActive(true);
  return api;
}
