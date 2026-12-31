import * as THREE from 'three';
import { CONFIG as C, CROPS, MAP, perCrop, pickupPoint, type Crop } from './config';
import { fieldsOf, regionById } from './regions';
import { activePads, carried, carryLimit, cropOpen, crateX, has, type State, type Actor, type Ev } from './sim';
import { buildScenery } from './scenery';
import * as M from './models';

type V = { x: number; z: number };
export const short = (n: number) => {
  n = Math.floor(n);
  if (n < 10000) return String(n);
  for (const [size, unit, places] of [[1e12, 'T', 2], [1e9, 'B', 2], [1e6, 'M', 2], [1e3, 'K', 1]] as const) if (n >= size) return +(n / size).toFixed(places) + unit;
  return String(n);
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export const PORTAL = { x: -7.6, z: 7 };

export function makeRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

/** Builds the 3D world for the region in `state`. Call dispose() before building another. */
export function makeView(renderer: THREE.WebGLRenderer, ui: HTMLElement, state: State) {
  const region = regionById(state.region), theme = region.theme, FIELDS = fieldsOf(state.region);
  const tonic = (c: Crop) => M.tonic(FIELDS[c].color);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.sky, 30, 55);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 90);
  scene.add(new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 1.7));
  const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 16, bottom: -16, near: 1, far: 50 });
  scene.add(sun, sun.target);
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); scene.add(o); return o; };
  const flat = (w: number, d: number, color: number, x: number, z: number, y: number) => {
    const p = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.mat(color)), x, y, z);
    p.rotation.x = -Math.PI / 2; p.receiveShadow = true; return p;
  };
  const { gates } = buildScenery(scene, region);

  // the portal to other regions
  flat(3.2, 1.9, 0xd8cfee, PORTAL.x, PORTAL.z + 0.35, 0.03);
  const gateway = add(new THREE.Group(), PORTAL.x, 0, PORTAL.z);
  // a standing arch of separate stones, so it reads as a doorway
  for (const s of [-1, 1]) {
    gateway.add(M.mesh(M.soft(0.46, 1.5, 0.46, 0.1), 0x5a4a8a, s * 1.05, 0.75, 0), M.mesh(M.soft(0.62, 0.2, 0.62, 0.06), 0xffd86a, s * 1.05, 0.12, 0));
    gateway.add(M.mesh(M.lump(0.2), 0x9fe8ff, s * 1.05, 2.0, 0.28, false, 0.9));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI, stone = M.mesh(M.soft(0.46, 0.46, 0.46, 0.1), i % 2 ? 0x7a68b0 : 0x5a4a8a, Math.cos(a) * 1.05, 1.55 + Math.sin(a) * 1.05, 0);
    stone.rotation.z = a; gateway.add(stone);
  }
  gateway.add(M.mesh(M.soft(1.7, 1.55, 0.06, 0.02), 0x7a4fe8, 0, 0.8, -0.05, false, 0.75), M.mesh(M.cyl(0.85, 0.85, 0.06, 28).clone().rotateX(Math.PI / 2), 0x7a4fe8, 0, 1.55, -0.05, false, 0.75));
  const swirl = new THREE.Group(); swirl.position.y = 1.45; gateway.add(swirl);
  for (let i = 0; i < 9; i++) swirl.add(M.mesh(M.ball(0.09 + i * 0.008, 8), i % 2 ? 0x9fe8ff : 0xffffff, Math.cos(i * 1.4) * (0.1 + i * 0.075), Math.sin(i * 1.4) * (0.1 + i * 0.075), 0.06, false, 1));

  // --- crops, swaying in the breeze
  const wind = { value: 0 };
  const plantMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: M.toonRamp, side: THREE.DoubleSide });
  plantMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = wind;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      transformed.x += sin(uTime * 1.8 + root.x * 0.7 + root.z * 0.9) * transformed.y * transformed.y * 0.16;`);
  };
  const dummy = new THREE.Object3D();
  const plantSets = CROPS.map(crop => {
    const list = state.plants[crop];
    const im = new THREE.InstancedMesh(M.plantGeometry(FIELDS[crop].shape, FIELDS[crop].color, FIELDS[crop].accent), plantMat, list.length);
    im.receiveShadow = true; scene.add(im);
    list.forEach((p, i) => { dummy.position.set(p.x, 0, p.z); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.computeBoundingSphere();
    return { crop, im, list, scale: new Float32Array(list.length).fill(-1) };
  });
  function updatePlants() {
    for (const set of plantSets) {
      set.im.visible = cropOpen(state, set.crop);
      let dirty = false;
      set.list.forEach((p, i) => {
        // bare stub, then grows during the last quarter of the timer
        const k = p.regrow <= 0 ? 1 : Math.max(0.12, 1 - p.regrow / (C.plants.regrow * 0.25));
        if (Math.abs(k - set.scale[i]) < 0.02 && !(k === 1 && set.scale[i] !== 1)) return;
        set.scale[i] = k; dirty = true;
        const size = 0.95 + ((i * 7) % 5) * 0.05;
        dummy.position.set(p.x + ((i * 13) % 7 - 3) * 0.02, 0, p.z + ((i * 11) % 7 - 3) * 0.02); dummy.rotation.y = (i * 2.4) % 6.28;
        dummy.scale.set(Math.max(0.35, k) * size, k * size, Math.max(0.35, k) * size); dummy.updateMatrix(); set.im.setMatrixAt(i, dummy.matrix);
      });
      if (dirty) set.im.instanceMatrix.needsUpdate = true;
    }
  }

  // --- stations
  const cauldrons = CROPS.map(c => {
    const k = MAP.cauldron[c], g = add(M.cauldron(FIELDS[c].color), k.x, 0, k.z), extras = new THREE.Group();
    scene.add(extras);
    const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); extras.add(o); return o; };
    const pick = pickupPoint(c);
    const ring = put(M.mesh(M.torus(0.72, 0.06).clone().rotateX(Math.PI / 2), 0xfff1b8, 0, 0, 0, false, 0.4), pick.x, 0.05, pick.z);
    const mark = put(tonic(c), pick.x, 0.3, pick.z);
    const stack = Array.from({ length: 18 }, (_, i) => put(tonic(c), k.x + 1.12 + (i % 3) * 0.33, 0.5 + Math.floor(i / 6) * 0.31, k.z - 0.2 + (Math.floor(i / 3) % 2) * 0.36));
    const herbs = Array.from({ length: 12 }, (_, i) => put(M.mesh(M.lump(0.16), FIELDS[c].color, 0, 0, 0, false), k.x - 1.83 + (i % 4) * 0.25, 0.7 + Math.floor(i / 8) * 0.2, k.z - 0.2 + (Math.floor(i / 4) % 2) * 0.36));
    return { g, extras, ring, mark, stack, herbs };
  });
  const k = MAP.counter, counterBody = new THREE.Group();
  const part = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); counterBody.add(o); };
  part(M.mesh(M.soft(k.halfW * 2, 0.82, k.halfD * 2, 0.12), 0xb87a48), k.x, 0.41, k.z);
  part(M.mesh(M.soft(k.halfW * 2 + 0.3, 0.16, k.halfD * 2 + 0.2, 0.07), 0xf0cf94), k.x, 0.91, k.z);
  for (let i = 0; i < 16; i++) part(M.mesh(M.soft(0.5, 0.45, 0.06, 0.03), i % 2 ? 0xfff3da : 0xe8605c), k.x - 3.75 + i * 0.5, 0.6, k.z + k.halfD + 0.02);
  scene.add(M.bake(counterBody));
  const crateStacks = CROPS.map(c => {
    const x = crateX(c), g = new THREE.Group(); scene.add(g);
    const put = <T extends THREE.Object3D>(o: T, px: number, y: number, z: number) => { o.position.set(px, y, z); g.add(o); return o; };
    put(M.mesh(M.soft(0.74, 0.18, 0.9, 0.05), 0x8a5a36), x, 1.07, k.z);
    put(M.mesh(M.soft(0.6, 0.1, 0.06, 0.02), FIELDS[c].color), x, 1.08, k.z + 0.47);
    const bottles = Array.from({ length: 16 }, (_, i) => put(tonic(c), x - 0.16 + (i % 2) * 0.32, 1.27 + Math.floor(i / 4) * 0.27, k.z - 0.19 + (Math.floor(i / 2) % 2) * 0.38));
    return { g, bottles };
  });
  const D = MAP.deposit;
  flat(D.halfW * 2, D.halfD * 1.6, 0xf7e6b0, D.x, D.z - 0.1, 0.02);
  add(M.mesh(M.soft(1.75, 0.16, 1.45), 0x8a5a36), MAP.tray.x, 0.08, MAP.tray.z);
  add(M.mesh(M.soft(1.55, 0.1, 1.25), 0xc9504a), MAP.tray.x, 0.14, MAP.tray.z);
  const trayCoins = Array.from({ length: 80 }, (_, i) => add(M.coin(), MAP.tray.x - 0.54 + (i % 4) * 0.36, 0.22 + Math.floor(i / 16) * 0.075, MAP.tray.z - 0.42 + (Math.floor(i / 4) % 4) * 0.28));

  // --- characters
  const hero = add(M.person(0x6a55c8, { hat: 0x40317f, hero: true, apron: 0xfff1cf }));
  const hands = perCrop(c => add(M.person(FIELDS[c].color, { hat: 0xe8c56a })));
  const porters = perCrop(c => ({ g: add(M.person(FIELDS[c].color, { hair: 0x5a3a22, apron: 0xfff1cf })), stack: add(new THREE.Group()) }));
  const cashier = add(M.person(0xd864a0, { hair: 0x2f2a28, apron: 0xffd23f }), MAP.tray.x + 0.2, 0, MAP.tray.z + 1.25);
  cashier.rotation.y = Math.PI;
  const machines = perCrop(c => add(M.harvester(FIELDS[c].color)));
  const villagers = new Map<number, THREE.Group>();
  const swingRing = add(new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })), 0, 0.12, 0);
  swingRing.rotation.x = -Math.PI / 2;
  const arrow = new THREE.Group();
  const head = M.mesh(M.cone(0.45, 0.6, 4), 0xffd23f, 0, 0, 0, false, 0.5); head.rotation.x = Math.PI;
  arrow.add(head, M.mesh(M.soft(0.26, 0.5, 0.26), 0xffd23f, 0, 0.5, 0, false, 0.5)); add(arrow);

  // small things drifting by: butterflies, snow, bubbles, embers and so on
  const air = theme.ambient, fluttery = air === 'butterflies';
  const wing = new THREE.CircleGeometry(0.13, 8).translate(0.13, 0, 0).rotateX(-Math.PI / 2);
  const speck = { butterflies: wing, sand: M.box(0.16, 0.03, 0.03), snow: M.ball(0.055, 6), bubbles: M.ball(0.11, 8), embers: M.box(0.07, 0.07, 0.07), sparkles: M.lump(0.07), motes: M.lump(0.065), stars: M.lump(0.05) }[air];
  const tints = { butterflies: [0xffffff, 0xffd23f, 0xff9ec4, 0x9fe8ff, 0xffa25a], sand: [0xfff0c0, 0xe8c880], snow: [0xffffff], bubbles: [0xcff6ff], embers: [0xff8a2a, 0xffd23f, 0xff4a2a], sparkles: [0xfff2a0, 0xffffff], motes: [0x7fffe0, 0xff8ae8, 0xc8a8ff], stars: [0xffffff, 0x9fd8ff, 0xffe9a0] }[air];
  const rise = { butterflies: 0, sand: 0, snow: -0.7, bubbles: 0.8, embers: 0.9, sparkles: 0.25, motes: 0.15, stars: 0.05 }[air];
  const flyMats = tints.map(color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: air === 'bubbles', opacity: air === 'bubbles' ? 0.45 : 1 }));
  const flies = Array.from({ length: fluttery ? 6 : 46 }, (_, i) => {
    const g = add(new THREE.Group()), m = flyMats[i % flyMats.length];
    const l = new THREE.Mesh(speck, m), r = fluttery ? new THREE.Mesh(speck, m) : null;
    g.add(l); if (r) { r.scale.x = -1; g.add(r); }
    return { g, l, r, x: (Math.random() - 0.5) * 16, y: Math.random() * 4, z: (Math.random() - 0.5) * 22, p: Math.random() * 9 };
  });
  const puffs = Array.from({ length: 27 }, () => add(new THREE.Mesh(M.ball(0.16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }))));

  // --- carried stacks
  const backTonics = add(new THREE.Group()), backCoins = add(new THREE.Group());
  function fillStack(group: THREE.Group, counts: Record<Crop, number>) {
    const key = CROPS.map(c => counts[c]).join();
    if (group.userData.key === key) return;
    group.userData.key = key; group.clear();
    for (const c of CROPS) for (let i = 0; i < counts[c] && group.children.length < 60; i++) group.add(tonic(c));
  }
  function layStack(group: THREE.Group, a: Actor, t: number, cols: number, back: number, rise: number) {
    group.children.forEach((o, i) => {
      const level = Math.floor(i / cols), col = i % cols;
      const sway = a.moving ? Math.sin(t * 9 - level * 0.45) * 0.01 * level : 0;
      const lag = a.moving ? level * level * 0.0018 : 0;
      const side = (col - (cols - 1) / 2) * 0.3;
      o.position.set(a.x - a.dx * (back + lag) - a.dz * (side + sway), 0.65 + level * rise, a.z - a.dz * (back + lag) + a.dx * (side + sway));
    });
  }

  // --- pads drawn on the ground
  const pads = new Map<string, ReturnType<typeof M.textPlane> & { drawn: string }>();
  function updatePads(t: number) {
    const list = activePads(state), keys = new Set(list.map(p => p.key));
    for (const [key, v] of pads) if (!keys.has(key)) { scene.remove(v.plane); v.texture.dispose(); v.plane.geometry.dispose(); (v.plane.material as THREE.Material).dispose(); pads.delete(key); }
    for (const p of list) {
      let v = pads.get(p.key);
      if (!v) { v = { ...M.textPlane(1.95, 1.95, 112), drawn: '' }; pads.set(p.key, v); add(v.plane, p.x, 0.045, p.z); }
      const on = Math.hypot(state.player.x - p.x, state.player.z - p.z) < 1.05;
      const can = state.coins >= p.cost - p.paid;
      v.plane.scale.setScalar(on ? 1.1 + Math.sin(t * 8) * 0.03 : can ? 1 + Math.sin(t * 4) * 0.04 : 1);
      const stamp = `${p.cost}|${p.paid}|${on}|${can}`;
      if (stamp === v.drawn) continue;
      v.drawn = stamp;
      const g = v.ctx, s = v.canvas.width;
      g.clearRect(0, 0, s, s);
      g.beginPath(); g.roundRect(8, 8, s - 16, s - 16, 44);
      g.fillStyle = on ? '#fffbe0' : '#fff6e0ee'; g.fill();
      g.save(); g.clip(); g.fillStyle = '#9be36e'; const h = ((s - 16) * p.paid) / p.cost; g.fillRect(0, s - 8 - h, s, h); g.restore();
      g.lineWidth = 11; g.strokeStyle = on ? '#ffb81f' : can ? '#4cbf5a' : '#a9845a'; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3a2f2a';
      g.font = '74px system-ui'; g.fillText(p.icon, s / 2, s * 0.31);
      g.font = '800 27px system-ui'; g.fillText(p.level === undefined ? p.name : `${p.name} ${p.level + 1}`, s / 2, s * 0.59, s - 30);
      g.font = '900 46px system-ui'; g.fillText(`🪙${short(p.cost - p.paid)}`, s / 2, s * 0.8, s - 30);
      v.texture.needsUpdate = true;
    }
  }

  // --- HTML overlays pinned to world positions
  const tags = new Map<string, HTMLDivElement>(), used = new Set<string>(), proj = new THREE.Vector3();
  let W = 1, H = 1;
  function screen(x: number, y: number, z: number) {
    proj.set(x, y, z).project(camera);
    return { x: ((proj.x + 1) / 2) * W, y: ((1 - proj.y) / 2) * H };
  }
  function tag(id: string, cls: string, html: string, x: number, y: number, z: number) {
    const s = screen(x, y, z);
    if (s.x < -60 || s.x > W + 60 || s.y < -40 || s.y > H + 60) return;
    let el = tags.get(id);
    if (!el) { el = document.createElement('div'); el.className = 'tag ' + cls; ui.appendChild(el); tags.set(id, el); }
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
    used.add(id);
  }

  // --- effects: arcs, leaves, "+N"
  type Fly = { o: THREE.Object3D; from: V; to: V; fromY: number; toY: number; t: number };
  const flying: Fly[] = [];
  const floats: { x: number; z: number; t: number; text: string; id: string }[] = [];
  const leafGeo = M.soft(0.15, 0.04, 0.1, 0.02);
  const leaves: { o: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  let ringT = 0, ringR = 1, floatId = 0;
  const burst = (color: number, x: number, y: number, z: number, spread: number, up: number, life: number) => {
    const o = add(M.mesh(leafGeo, color, 0, 0, 0, false), x, y, z);
    leaves.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * spread, up * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * spread), t: life });
  };
  function handle(ev: Ev) {
    const visible = (p: V) => Math.abs(p.x - state.player.x) < 12 && Math.abs(p.z - state.player.z) < 17;
    if (ev.type === 'fly') {
      if (flying.length > 50 || (!visible(ev.from) && !visible(ev.to))) return;
      const o = ev.item === 'coin' ? M.coin() : tonic(ev.item); scene.add(o);
      // live objects are kept by reference so items home in on a moving carrier
      flying.push({ o, from: { x: ev.from.x, z: ev.from.z }, to: ev.to, fromY: ev.fromY, toY: ev.toY, t: 0 });
    } else if (ev.type === 'swing') {
      if (ev.player) {
        ringT = 0.25; ringR = ev.r; swingRing.position.set(ev.x, 0.15, ev.z);
        floats.push({ x: ev.x, z: ev.z, t: 0, text: '+' + ev.n, id: 'f' + floatId++ });
      }
      if (visible(ev)) for (let i = 0; i < Math.min(8, ev.n) && leaves.length < 80; i++)
        burst(FIELDS[ev.crop].color, ev.x + Math.random() - 0.5, 0.5, ev.z + Math.random() - 0.5, 4, 3, 0.6);
    } else if (ev.type === 'unlock') {
      for (let i = 0; i < 50; i++) burst([0xffd23f, 0x57d98a, 0xee4b55, 0xffffff, 0xa46be8][i % 5], ev.x, 1, ev.z, 7, 6, 1.3);
    }
  }

  function place(o: THREE.Group, a: Actor, t: number) {
    o.position.set(a.x, a.moving ? Math.abs(Math.sin(t * 11)) * 0.09 : Math.sin(t * 2.5 + a.x) * 0.012, a.z);
    const want = Math.atan2(a.dx, a.dz);
    o.rotation.y += Math.atan2(Math.sin(want - o.rotation.y), Math.cos(want - o.rotation.y)) * 0.3;
    (o.userData.legs as THREE.Object3D[]).forEach((l, i) => (l.position.z = a.moving ? Math.sin(t * 11 + i * Math.PI) * 0.15 : 0.02));
    (o.userData.arms as THREE.Object3D[]).forEach((l, i) => (l.rotation.x = a.moving ? Math.sin(t * 11 + i * Math.PI) * 0.8 : 0));
    const cape = o.userData.cape as THREE.Object3D | undefined;
    if (cape) cape.rotation.x = a.moving ? 0.55 + Math.sin(t * 14) * 0.08 : 0.18;
  }

  const look = new THREE.Vector3(state.player.x, 0, state.player.z);
  let dist = 18;
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    // keep roughly 10.5 world units visible across a narrow phone
    const half = Math.tan((camera.fov * Math.PI) / 360);
    dist = Math.max(16, 10.5 / (2 * half * camera.aspect));
    (scene.fog as THREE.Fog).near = dist + 9; (scene.fog as THREE.Fog).far = dist + 34;
  }
  addEventListener('resize', resize); resize();

  function guide(): V | null {
    // first-time pointer, gone after the first unlock
    if (state.unlocked.length) return null;
    const pad = activePads(state)[0];
    if (state.coins >= pad.cost - pad.paid) return pad;
    if (state.tray >= 60 || (state.tray > 0 && state.coins + state.tray >= pad.cost - pad.paid)) return MAP.tray;
    if (carried(state) >= 8 || (carried(state) > 0 && state.out.green === 0)) return MAP.deposit;
    if (state.out.green >= 8 || carried(state) > 0) return pickupPoint('green');
    const f = MAP.fields.green;
    return { x: (f.x0 + f.x1) / 2, z: f.z1 - 2 };
  }

  let clock = 0, slow = 0, frames = 0, spent = 0;
  function render(dt: number) {
    // Drop the resolution once if this phone can't hold a smooth frame rate.
    if (slow < 1 && clock > 3) {
      frames++; spent += dt;
      if (spent > 4) { if (frames / spent < 40) { slow = 1; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.35)); resize(); } frames = spent = 0; }
    }
    const t = state.time, p = state.player;
    clock += dt; wind.value = clock;
    look.lerp(proj.set(p.x, 0, p.z - 0.8), Math.min(1, dt * 8));
    camera.position.set(look.x, dist * 0.8, look.z + dist * 0.6); camera.lookAt(look);
    camera.updateMatrixWorld();
    sun.position.set(look.x + 9, 19, look.z + 6); sun.target.position.copy(look);
    used.clear();

    updatePlants();
    place(hero, p, t);
    for (const c of CROPS) {
      const h = state.hands[c], m = state.harvesters[c];
      hands[c].visible = !!h; if (h) place(hands[c], h, t);
      machines[c].visible = !!m;
      if (m) {
        machines[c].position.set(m.x, m.moving ? Math.sin(t * 30) * 0.012 : 0, m.z); machines[c].rotation.y = m.dir > 0 ? 0 : Math.PI;
        if (m.moving) (machines[c].userData.reel as THREE.Group).rotation.z -= dt * 9;
      }
      const g = gates[c]; if (g) g.visible = !cropOpen(state, c);
    }
    for (const c of CROPS) {
      const v = porters[c], r = state.porters[c];
      v.g.visible = v.stack.visible = !!r;
      if (r) { place(v.g, r, t); fillStack(v.stack, r.load); layStack(v.stack, r, t, 2, 0.48, 0.27); }
    }
    cashier.visible = has(state, 'cashier');

    let puff = 0;
    CROPS.forEach((c, i) => {
      const v = cauldrons[i], open = cropOpen(state, c), at = MAP.cauldron[c];
      v.g.visible = v.extras.visible = crateStacks[i].g.visible = open;
      if (!open) return;
      const busy = state.rack[c] >= C.brew.herbsPer && state.out[c] < C.brew.outputCap;
      v.stack.forEach((o, n) => (o.visible = n < state.out[c]));
      v.herbs.forEach((o, n) => (o.visible = n < Math.ceil(state.rack[c] / 25)));
      v.mark.position.y = 0.3 + Math.sin(t * 3) * 0.07; v.mark.rotation.y = t * 2; v.mark.visible = state.out[c] === 0;
      (v.g.userData.bubbles as THREE.Mesh[]).forEach((b, n) => {
        const ph = (t * (busy ? 1.6 : 0.4) + n / 5) % 1;
        b.position.set(Math.cos(n * 2.3) * 0.42, 1.1 + ph * (busy ? 0.5 : 0.1), Math.sin(n * 2.3) * 0.42); b.scale.setScalar(1 - ph);
      });
      (v.g.userData.flames as THREE.Mesh[]).forEach((f, n) => { f.visible = busy; f.scale.y = 0.8 + Math.sin(t * 17 + n * 2) * 0.35; });
      for (let n = 0; n < 3; n++) {
        const o = puffs[puff++], ph = (t * 0.55 + n / 3) % 1;
        o.position.set(at.x + Math.sin(ph * 5 + n) * 0.25, 1.3 + ph * 1.5, at.z);
        o.scale.setScalar(0.5 + ph);
        (o.material as THREE.MeshBasicMaterial).opacity = busy ? (1 - ph) * 0.4 : 0;
      }
      const lit = Math.min(10, Math.ceil(state.rack[c] / (C.brew.rackCap / 10)));
      tag('bar' + c, 'bar', `<div><em>${FIELDS[c].icon}</em>${Array.from({ length: 10 }, (_, n) => `<s style="${n < lit ? 'background:' + hex(FIELDS[c].color) : ''}"></s>`).join('')}</div>`, at.x, 2.0, at.z - 0.3);
      crateStacks[i].bottles.forEach((o, n) => (o.visible = n < state.crates[c]));
    });
    while (puff < puffs.length) (puffs[puff++].material as THREE.MeshBasicMaterial).opacity = 0;
    trayCoins.forEach((o, i) => (o.visible = i < Math.min(80, Math.ceil(state.tray / Math.max(4, FIELDS.green.price)))));
    if (state.tray > 0) tag('tray', 'label', `🪙 ${short(state.tray)}`, MAP.tray.x, 1.1, MAP.tray.z);

    // carried tonics and coins
    fillStack(backTonics, state.carry);
    layStack(backTonics, p, t, 2, 0.48, 0.27);
    const nCoins = state.coins ? Math.min(20, Math.ceil(Math.log2(1 + state.coins / 10) * 2)) : 0;
    while (backCoins.children.length < nCoins) backCoins.add(M.coin());
    while (backCoins.children.length > nCoins) backCoins.remove(backCoins.children[backCoins.children.length - 1]);
    layStack(backCoins, p, t + 0.3, 1, carried(state) ? 0.9 : 0.48, 0.07);
    if (carried(state) >= carryLimit(state)) tag('max', 'label', 'FULL', p.x, 2.4, p.z);

    // villagers
    const alive = new Set<number>();
    let first = true;
    for (const c of state.customers) {
      alive.add(c.id);
      let g = villagers.get(c.id);
      if (!g) {
        g = add(M.customer(theme.customers, c.id, c.hue), c.x, 0, c.z);
        g.rotation.y = Math.PI; villagers.set(c.id, g);
      }
      const walking = c.served || Math.abs(g.position.z - c.z) > 0.01;
      place(g, { x: c.x, z: c.z, dx: c.served && c.x > g.position.x ? 1 : 0, dz: c.served && c.x > g.position.x ? 0 : -1, moving: walking }, t + c.id);
      tag('face' + c.id, 'face', c.served ? '😊' : c.wait > 3 ? '😟' : '🙂', c.x, 2.05, c.z);
      if (!c.served) {
        if (first && c.z < MAP.queueStart.z + 0.3) tag('order', 'bubble', `${FIELDS[c.crop].icon} ${c.want - c.got}`, c.x - 1.4, 1.4, c.z);
        first = false;
      }
    }
    for (const [id, g] of villagers) if (!alive.has(id)) { scene.remove(g); villagers.delete(id); }

    updatePads(t);
    const goal = guide();
    arrow.visible = !!goal; if (goal) { arrow.position.set(goal.x, 2.5 + Math.sin(t * 5) * 0.25, goal.z); arrow.rotation.y = t * 2; }

    for (const f of flies) {
      // wrap around the player so there are always a few nearby
      f.x = ((f.x - look.x + 9) % 18 + 18) % 18 - 9 + look.x; f.z = ((f.z - look.z + 12) % 24 + 24) % 24 - 12 + look.z;
      if (f.r) {
        const dir = Math.sin(clock * 0.5 + f.p) * 3;
        f.x += Math.cos(dir) * dt * 0.8; f.z += Math.sin(dir) * dt * 0.8;
        f.g.position.set(f.x, 1.5 + Math.sin(clock * 2 + f.p) * 0.3, f.z); f.g.rotation.y = -dir + Math.PI / 2;
        f.l.rotation.z = Math.sin(clock * 16 + f.p) * 0.9; f.r.rotation.z = -f.l.rotation.z;
      } else {
        f.y = (((f.y + rise * dt) % 4) + 4) % 4;
        if (air === 'sand') f.x += dt * 3.5;
        f.g.position.set(f.x + Math.sin(clock + f.p) * 0.3, 0.3 + f.y, f.z);
        f.g.scale.setScalar(air === 'sparkles' || air === 'stars' || air === 'motes' ? 0.5 + Math.abs(Math.sin(clock * 2 + f.p)) : 1);
      }
    }
    swirl.rotation.z = -clock * 1.6;
    tag('portal', 'label', '🗺️ Portal', PORTAL.x, 3.1, PORTAL.z - 1);
    ringT = Math.max(0, ringT - dt);
    (swingRing.material as THREE.MeshBasicMaterial).opacity = ringT * 3;
    swingRing.scale.setScalar(ringR * (1.05 - ringT));
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt / 0.28;
      const u = Math.min(1, f.t);
      f.o.position.set(f.from.x + (f.to.x - f.from.x) * u, f.fromY + (f.toY - f.fromY) * u + Math.sin(u * Math.PI) * 1.4, f.from.z + (f.to.z - f.from.z) * u);
      f.o.rotation.x = u * 6;
      if (u >= 1) { scene.remove(f.o); flying.splice(i, 1); }
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i]; l.t -= dt; l.v.y -= 12 * dt; l.o.position.addScaledVector(l.v, dt); l.o.rotation.x += dt * 9; l.o.rotation.y += dt * 7;
      if (l.t <= 0 || l.o.position.y < 0) { scene.remove(l.o); leaves.splice(i, 1); }
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 0.7) floats.splice(i, 1);
      else tag(f.id, 'float', f.text, f.x, 1.9 + f.t * 1.6, f.z);
    }
    for (const [id, el] of tags) if (!used.has(id)) { el.remove(); tags.delete(id); }
    renderer.render(scene, camera);
  }
  function dispose() {
    removeEventListener('resize', resize);
    ui.replaceChildren(); tags.clear();
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      // Geometry is re-uploaded on demand if another region reuses it.
      m.geometry?.dispose();
      const mat = m.material as (THREE.Material & { map?: THREE.Texture }) | undefined;
      if (mat?.map) { mat.map.dispose(); mat.dispose(); }
    });
    flyMats.forEach(m => m.dispose()); plantMat.dispose(); sun.dispose();
  }
  return { render, handle, dispose, info: () => renderer.info.render };
}
