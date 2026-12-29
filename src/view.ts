import * as THREE from 'three';
import { CONFIG as C, CROPS, MAP, pickupPoint, type Crop } from './config';
import { activePads, carried, carryLimit, cropOpen, cutRadius, has, type State, type Actor, type Ev } from './sim';
import * as M from './models';

type V = { x: number; z: number };
export function makeView(canvas: HTMLCanvasElement, ui: HTMLElement, state: State) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6f9e57);
  scene.fog = new THREE.Fog(0x6f9e57, 30, 48);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 80);
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0x4a6b4a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.5);
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 });
  scene.add(sun, sun.target);
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); scene.add(o); return o; };
  const flat = (w: number, d: number, color: number, x: number, z: number, y = 0.001) => {
    const p = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.mat(color)), x, y, z);
    p.rotation.x = -Math.PI / 2; p.receiveShadow = true; return p;
  };

  // --- ground, path, forest
  flat(90, 80, 0x84b866, 0, -2, -0.01);
  flat(36, 1.9, 0xc9bfa6, 0, 1.7);
  flat(2.4, 12, 0xc9bfa6, 0, 10, 0.002);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) flat(0.5 + rnd() * 0.5, 0.4 + rnd() * 0.3, 0xb3a98f, -17.5 + i * 0.5 + rnd() * 0.3, 1.2 + rnd() * 1.1, 0.004);
  const trunk = M.cyl(0.18, 0.24, 0.8, 6), crown = M.cone(1.05, 2.3, 8);
  const tree = (x: number, z: number) => {
    const s = 0.8 + rnd() * 0.6, g = new THREE.Group();
    g.add(M.mesh(trunk, 0x6b4a30, 0, 0.4, 0, false), M.mesh(crown, rnd() < 0.5 ? 0x2f6b45 : 0x3d7f4c, 0, 1.8, 0, false));
    g.scale.setScalar(s); add(g, x + rnd() - 0.5, 0, z + rnd() - 0.5);
  };
  for (let x = -22; x <= 22; x += 1.7) { tree(x, -19.8); tree(x + 0.8, -21.8); if (Math.abs(x) > 3) tree(x, 16.5); }
  for (let z = -18; z <= 15; z += 1.8) { tree(-20.6, z); tree(20.6, z); }

  // --- fields and fences
  const gates: Partial<Record<Crop, THREE.Group>> = {};
  for (const c of CROPS) {
    const f = MAP.fields[c], w = f.x1 - f.x0, d = f.z1 - f.z0, mid = (f.x0 + f.x1) / 2;
    flat(w, d, 0x8a6040, mid, (f.z0 + f.z1) / 2, 0.006);
    for (let x = f.x0 + 0.8; x < f.x1; x += 0.8) flat(0.12, d - 0.3, 0x744e33, x, (f.z0 + f.z1) / 2, 0.008);
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.1));
      for (let i = 0; i <= n; i++) add(M.mesh(M.box(0.18, 0.75, 0.18), 0xb98a55), x0 + ((x1 - x0) * i) / n, 0.37, z0 + ((z1 - z0) * i) / n);
      for (const y of [0.3, 0.58]) add(M.mesh(M.box(x0 === x1 ? 0.08 : len, 0.1, z0 === z1 ? 0.08 : len), 0xd1a46c), (x0 + x1) / 2, y, (z0 + z1) / 2);
    };
    run(f.x0, f.z0, f.x1, f.z0); run(f.x0, f.z0, f.x0, f.z1); run(f.x1, f.z0, f.x1, f.z1);
    run(f.x0, f.z1, mid - MAP.gateHalf, f.z1); run(mid + MAP.gateHalf, f.z1, f.x1, f.z1);
    if (c !== 'green') {
      const g = new THREE.Group();
      for (const y of [0.3, 0.6]) g.add(M.mesh(M.box(MAP.gateHalf * 2, 0.14, 0.12), 0x8a5a36, 0, y, 0));
      for (let i = -3; i <= 3; i++) g.add(M.mesh(M.box(0.14, 0.8, 0.14), 0x8a5a36, i * 0.45, 0.4, 0));
      gates[c] = add(g, mid, 0, f.z1);
    }
  }
  // arrow signs toward the side fields
  for (const [x, dir, c] of [[-4.6, -1, 'red'], [6.2, 1, 'gold']] as const) {
    add(M.mesh(M.box(0.14, 0.9, 0.14), 0x7a5233), x, 0.45, 0.7);
    add(M.mesh(M.box(0.9, 0.42, 0.1), 0xe3c08a), x, 1.0, 0.7);
    const tip = add(M.mesh(M.cone(0.33, 0.45, 3), 0xe3c08a), x + dir * 0.66, 1.0, 0.7); tip.rotation.z = -dir * Math.PI / 2;
    add(M.mesh(M.ball(0.14, 8), M.TONIC_COLOR[c]), x, 1.0, 0.82);
  }

  // --- plants (instanced per crop)
  const plantMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const plantSets = CROPS.map(crop => {
    const list = state.plants.filter(p => p.crop === crop);
    const im = new THREE.InstancedMesh(M.plantGeometry(crop), plantMat, list.length);
    im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    return { im, list, scale: new Float32Array(list.length).fill(-1) };
  });
  const dummy = new THREE.Object3D();
  function updatePlants() {
    for (const set of plantSets) {
      let dirty = false;
      set.list.forEach((p, i) => {
        // bare stub, then grows during the last quarter of the timer
        const k = p.regrow <= 0 ? 1 : Math.max(0.12, 1 - p.regrow / (C.plants.regrow * 0.25));
        if (Math.abs(k - set.scale[i]) < 0.02 && !(k === 1 && set.scale[i] !== 1)) return;
        set.scale[i] = k; dirty = true;
        dummy.position.set(p.x, 0, p.z); dummy.rotation.y = (i * 2.4) % 6.28;
        dummy.scale.set(Math.max(0.35, k), k, Math.max(0.35, k)); dummy.updateMatrix(); set.im.setMatrixAt(i, dummy.matrix);
      });
      if (dirty) set.im.instanceMatrix.needsUpdate = true;
    }
  }

  // --- stations
  const cauldrons = CROPS.map(c => {
    const k = MAP.cauldron[c], g = add(M.cauldron(c), k.x, 0, k.z);
    const pick = pickupPoint(c);
    const ring = flat(1.5, 1.5, 0xf4e7c0, pick.x, pick.z, 0.012);
    const mark = add(M.tonic(c), pick.x, 0.05, pick.z);
    const stack = Array.from({ length: 24 }, (_, i) => add(M.tonic(c), k.x + 1.1 + (i % 3) * 0.33, 0.5 + Math.floor(i / 6) * 0.3, k.z - 0.2 + (Math.floor(i / 3) % 2) * 0.35));
    const herbs = Array.from({ length: 16 }, (_, i) => add(M.mesh(M.ball(0.17, 6), c === 'green' ? 0x6cc85a : c === 'red' ? 0xe0393f : 0xf4eedc), k.x - 1.85 + (i % 4) * 0.24, 0.68 + Math.floor(i / 8) * 0.22, k.z - 0.2 + (Math.floor(i / 4) % 2) * 0.35));
    return { g, ring, mark, stack, herbs };
  });
  const k = MAP.counter;
  add(M.mesh(M.box(k.halfW * 2, 0.85, k.halfD * 2), 0xa8744a), k.x, 0.42, k.z).receiveShadow = true;
  add(M.mesh(M.box(k.halfW * 2 + 0.2, 0.14, k.halfD * 2 + 0.15), 0xe3c08a), k.x, 0.92, k.z);
  const crateStacks = CROPS.map((c, ci) => {
    const x = k.x - 1.4 + ci * 1.4;
    add(M.mesh(M.box(1.1, 0.16, 0.9), 0x7a5233), x, 1.06, k.z);
    return Array.from({ length: 24 }, (_, i) => add(M.tonic(c), x - 0.33 + (i % 3) * 0.33, 1.24 + Math.floor(i / 6) * 0.27, k.z - 0.18 + (Math.floor(i / 3) % 2) * 0.36));
  });
  flat(1.7, 1.3, 0xf4e7c0, MAP.deposit.x, MAP.deposit.z, 0.012);
  add(M.mesh(M.box(1.7, 0.14, 1.4), 0x8a5a36), MAP.tray.x, 0.07, MAP.tray.z);
  const trayCoins = Array.from({ length: 80 }, (_, i) => add(M.coin(), MAP.tray.x - 0.57 + (i % 4) * 0.38, 0.18 + Math.floor(i / 16) * 0.08, MAP.tray.z - 0.45 + (Math.floor(i / 4) % 4) * 0.3));

  // --- characters
  const hero = add(M.person(0x5b4a9e, { hat: 0x3a2f6b, hero: true, apron: 0xf4e7c0 }));
  const hand = add(M.person(0x4f8fbf, { hat: 0xd9b25f }));
  const porter = add(M.person(0xbf6a4f, { hair: 0x5a3a22, apron: 0x6a8f4f }));
  const cashier = add(M.person(0xc46a9a, { hair: 0x2f2a28, apron: 0xf0cf52 }), MAP.tray.x - 1.1, 0, MAP.tray.z + 1.1);
  cashier.rotation.y = Math.PI;
  const machine = add(M.harvester());
  const villagers = new Map<number, THREE.Group>();
  const swingRing = add(new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })), 0, 0.12, 0);
  swingRing.rotation.x = -Math.PI / 2;
  const arrow = new THREE.Group();
  const head = M.mesh(M.cone(0.45, 0.6, 4), 0xffd23f, 0, 0, 0, false); head.rotation.x = Math.PI;
  arrow.add(head, M.mesh(M.box(0.25, 0.5, 0.25), 0xffd23f, 0, 0.5, 0, false)); add(arrow);

  // --- carried stacks
  const backTonics = new THREE.Group(), backCoins = new THREE.Group(), porterStack = new THREE.Group();
  scene.add(backTonics, backCoins, porterStack);
  const pools: Record<Crop, THREE.Group[]> = { green: [], red: [], gold: [] };
  function fillStack(group: THREE.Group, counts: Record<Crop, number>) {
    const key = CROPS.map(c => counts[c]).join();
    if (group.userData.key === key) return;
    group.userData.key = key; group.clear();
    for (const c of CROPS) for (let i = 0; i < counts[c]; i++) group.add(M.tonic(c));
  }
  function layStack(group: THREE.Group, a: Actor, t: number, cols: number, back: number, rise: number) {
    group.children.forEach((o, i) => {
      const level = Math.floor(i / cols), col = i % cols;
      const sway = a.moving ? Math.sin(t * 9 - level * 0.45) * 0.012 * level : 0;
      const lag = a.moving ? level * level * 0.0022 : 0;
      const side = (col - (cols - 1) / 2) * 0.3;
      o.position.set(a.x - a.dx * (back + lag) - a.dz * (side + sway), 0.6 + level * rise, a.z - a.dz * (back + lag) + a.dx * (side + sway));
    });
  }

  // --- pads drawn on the ground
  const pads = new Map<string, ReturnType<typeof M.textPlane> & { drawn: string }>();
  function updatePads(t: number) {
    const list = activePads(state), keys = new Set(list.map(p => p.key));
    for (const [key, v] of pads) if (!keys.has(key)) { scene.remove(v.plane); v.texture.dispose(); v.plane.geometry.dispose(); pads.delete(key); }
    for (const p of list) {
      let v = pads.get(p.key);
      if (!v) { v = { ...M.textPlane(1.9, 1.9), drawn: '' }; pads.set(p.key, v); add(v.plane, p.x, 0.03, p.z); }
      const on = Math.hypot(state.player.x - p.x, state.player.z - p.z) < 1.05;
      v.plane.scale.setScalar(on ? 1.08 + Math.sin(t * 8) * 0.03 : 1);
      const stamp = `${p.cost}|${p.paid}|${on}|${p.level}`;
      if (stamp === v.drawn) continue;
      v.drawn = stamp;
      const g = v.ctx, s = v.canvas.width;
      g.clearRect(0, 0, s, s);
      g.beginPath(); g.roundRect(6, 6, s - 12, s - 12, 30);
      g.fillStyle = on ? '#fff8d0' : '#f4ead0cc'; g.fill();
      g.save(); g.clip(); g.fillStyle = '#8fd46a'; const h = ((s - 12) * p.paid) / p.cost; g.fillRect(0, s - 6 - h, s, h); g.restore();
      g.lineWidth = 8; g.strokeStyle = on ? '#ffd23f' : '#6b5a3a'; g.setLineDash([18, 10]); g.stroke(); g.setLineDash([]);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2c3b33';
      g.font = '64px system-ui'; g.fillText(p.icon, s / 2, s * 0.32);
      g.font = '800 24px system-ui'; g.fillText(p.level === undefined ? p.name : `${p.name} ${p.level + 1}`, s / 2, s * 0.6);
      g.font = '900 40px system-ui'; g.fillText(`🪙${p.cost - p.paid}`, s / 2, s * 0.8);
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
    let el = tags.get(id);
    if (!el) { el = document.createElement('div'); el.className = 'tag ' + cls; ui.appendChild(el); tags.set(id, el); }
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    const s = screen(x, y, z);
    el.style.transform = `translate(-50%,-100%) translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`;
    used.add(id);
  }

  // --- effects: arcs, leaves, "+N"
  type Fly = { o: THREE.Object3D; from: V; to: V; fromY: number; toY: number; t: number };
  const flying: Fly[] = [];
  const floats: { x: number; z: number; t: number; text: string; id: string }[] = [];
  const leafGeo = M.box(0.14, 0.03, 0.09);
  const leaves: { o: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  let ringT = 0, ringR = 1, floatId = 0;
  function handle(ev: Ev) {
    if (ev.type === 'fly') {
      if (flying.length > 50) return;
      const o = ev.item === 'coin' ? M.coin() : M.tonic(ev.item); scene.add(o);
      // live objects are kept by reference so items home in on a moving carrier
      flying.push({ o, from: { x: ev.from.x, z: ev.from.z }, to: ev.to, fromY: ev.fromY, toY: ev.toY, t: 0 });
    } else if (ev.type === 'swing') {
      if (ev.player) {
        ringT = 0.25; ringR = ev.r; swingRing.position.set(ev.x, 0.15, ev.z);
        floats.push({ x: ev.x, z: ev.z, t: 0, text: '+' + ev.n, id: 'f' + floatId++ });
      }
      const color = ev.crop === 'green' ? 0x7ad45a : ev.crop === 'red' ? 0xe8545a : 0xf4eedc;
      for (let i = 0; i < Math.min(8, ev.n) && leaves.length < 70; i++) {
        const o = add(M.mesh(leafGeo, color, 0, 0, 0, false), ev.x + Math.random() - 0.5, 0.5, ev.z + Math.random() - 0.5);
        leaves.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4), t: 0.6 });
      }
    } else if (ev.type === 'unlock') {
      for (let i = 0; i < 30; i++) {
        const o = add(M.mesh(leafGeo, [0xffd23f, 0x57d98a, 0xe8545a, 0xffffff][i % 4], 0, 0, 0, false), ev.x, 1, ev.z);
        leaves.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6), t: 1.2 });
      }
    }
  }

  function place(o: THREE.Group, a: Actor, t: number) {
    o.position.set(a.x, a.moving ? Math.abs(Math.sin(t * 11)) * 0.07 : 0, a.z);
    const want = Math.atan2(a.dx, a.dz);
    o.rotation.y += Math.atan2(Math.sin(want - o.rotation.y), Math.cos(want - o.rotation.y)) * 0.3;
    (o.userData.legs as THREE.Mesh[] | undefined)?.forEach((l, i) => (l.position.z = a.moving ? Math.sin(t * 11 + i * Math.PI) * 0.13 : 0));
  }

  const look = new THREE.Vector3(state.player.x, 0, state.player.z);
  let dist = 18;
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    // keep roughly 10 world units visible across a narrow phone
    const half = Math.tan((camera.fov * Math.PI) / 360);
    dist = Math.max(16, 10 / (2 * half * camera.aspect));
    (scene.fog as THREE.Fog).near = dist + 10; (scene.fog as THREE.Fog).far = dist + 30;
  }
  addEventListener('resize', resize); resize();

  function guide(): V | null {
    // first-time pointer, gone after the first unlock
    if (state.unlocked.length) return null;
    const next = C.unlocks[0];
    if (state.coins >= next.cost - (state.paid[next.id] ?? 0)) return MAP.unlockPad;
    if (state.tray >= 16 || (state.tray > 0 && state.coins + state.tray >= next.cost)) return MAP.tray;
    if (carried(state) >= 8 || (carried(state) > 0 && state.out.green === 0)) return MAP.deposit;
    if (state.out.green >= 8 || carried(state) > 0) return pickupPoint('green');
    const f = MAP.fields.green;
    return { x: (f.x0 + f.x1) / 2, z: f.z1 - 2 };
  }

  function render(dt: number) {
    const t = state.time, p = state.player;
    look.lerp(proj.set(p.x, 0, p.z - 0.8), Math.min(1, dt * 8));
    camera.position.set(look.x, dist * 0.82, look.z + dist * 0.58); camera.lookAt(look);
    camera.updateMatrixWorld();
    sun.position.set(look.x + 8, 18, look.z + 7); sun.target.position.copy(look);
    used.clear();

    updatePlants();
    place(hero, p, t);
    hand.visible = !!state.hand; if (state.hand) place(hand, state.hand, t);
    porter.visible = porterStack.visible = !!state.porter;
    if (state.porter) { place(porter, state.porter, t); fillStack(porterStack, state.porter.load); layStack(porterStack, state.porter, t, 1, 0.45, 0.27); }
    cashier.visible = has(state, 'cashier');
    machine.visible = !!state.harvester;
    if (state.harvester) {
      const h = state.harvester; machine.position.set(h.x, 0, h.z); machine.rotation.y = h.dir > 0 ? 0 : Math.PI;
      if (h.moving) (machine.userData.reel as THREE.Group).rotation.z -= dt * 9;
    }
    for (const c of CROPS) { const g = gates[c]; if (g) g.visible = !cropOpen(state, c); }

    CROPS.forEach((c, i) => {
      const v = cauldrons[i], open = cropOpen(state, c), at = MAP.cauldron[c];
      v.g.visible = v.ring.visible = v.mark.visible = open;
      v.stack.forEach((o, n) => (o.visible = open && n < state.out[c]));
      v.herbs.forEach((o, n) => (o.visible = open && n < Math.ceil(state.rack[c] / 25)));
      v.mark.position.y = 0.25 + Math.sin(t * 3) * 0.06; v.mark.visible = open && state.out[c] === 0;
      const busy = state.rack[c] >= C.brew.herbsPer;
      (v.g.userData.bubbles as THREE.Mesh[]).forEach((b, n) => {
        const ph = (t * (busy ? 1.6 : 0.4) + n / 4) % 1;
        b.position.set(Math.cos(n * 2.3) * 0.4, 1.06 + ph * (busy ? 0.55 : 0.12), Math.sin(n * 2.3) * 0.4); b.scale.setScalar(1 - ph);
      });
      if (open) {
        const lit = Math.min(10, Math.ceil(state.rack[c] / (C.brew.rackCap / 10)));
        const color = '#' + M.TONIC_COLOR[c].toString(16).padStart(6, '0');
        tag('bar' + c, 'bar', `<span>${state.rack[c]}</span><div>${Array.from({ length: 10 }, (_, n) => `<s style="${n < lit ? 'background:' + color : ''}"></s>`).join('')}</div>`, at.x, 1.9, at.z - 0.3);
      }
      crateStacks[i].forEach((o, n) => (o.visible = n < state.crates[c]));
    });
    trayCoins.forEach((o, i) => (o.visible = i < Math.ceil(state.tray / 4)));
    if (state.tray > 0) tag('tray', 'label', `🪙 ${state.tray}`, MAP.tray.x, 1.1, MAP.tray.z);

    // carried tonics and coins
    fillStack(backTonics, state.carry);
    layStack(backTonics, p, t, 1, 0.43, 0.27);
    const nCoins = Math.min(24, Math.ceil(state.coins / 25));
    while (backCoins.children.length < nCoins) backCoins.add(M.coin());
    while (backCoins.children.length > nCoins) backCoins.remove(backCoins.children[backCoins.children.length - 1]);
    layStack(backCoins, p, t + 0.3, 1, carried(state) ? 0.82 : 0.43, 0.07);
    if (carried(state) >= carryLimit(state)) tag('max', 'label', 'FULL', p.x, 2.3, p.z);

    // villagers
    const alive = new Set<number>();
    let first = true;
    for (const c of state.customers) {
      alive.add(c.id);
      let g = villagers.get(c.id);
      if (!g) {
        const col = new THREE.Color().setHSL(c.hue, 0.45, 0.55).getHex();
        g = add(M.person(col, c.id % 2 ? { hair: 0x6b4226 } : { hat: 0xc9a066 }), c.x, 0, c.z); g.rotation.y = Math.PI; villagers.set(c.id, g);
      }
      const walking = c.served || Math.abs(g.position.z - c.z) > 0.01;
      place(g, { x: c.x, z: c.z, dx: c.served && c.x > g.position.x ? 1 : 0, dz: c.served && c.x > g.position.x ? 0 : -1, moving: walking }, t);
      tag('face' + c.id, 'face', c.served ? '😊' : '😟', c.x, 1.9, c.z);
      if (!c.served) {
        if (first && c.z < MAP.queueStart.z + 0.3) tag('order', 'bubble', `<i style="background:#${M.TONIC_COLOR[c.crop].toString(16).padStart(6, '0')}"></i>${c.want - c.got}`, c.x - 1.15, 1.3, c.z);
        first = false;
      }
    }
    for (const [id, g] of villagers) if (!alive.has(id)) { scene.remove(g); villagers.delete(id); }

    updatePads(t);
    const goal = guide();
    arrow.visible = !!goal; if (goal) arrow.position.set(goal.x, 2.4 + Math.sin(t * 5) * 0.25, goal.z);

    ringT = Math.max(0, ringT - dt);
    (swingRing.material as THREE.MeshBasicMaterial).opacity = ringT * 2.4;
    swingRing.scale.setScalar(ringR * (1.05 - ringT));
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt / 0.28;
      const u = Math.min(1, f.t);
      f.o.position.set(f.from.x + (f.to.x - f.from.x) * u, f.fromY + (f.toY - f.fromY) * u + Math.sin(u * Math.PI) * 1.4, f.from.z + (f.to.z - f.from.z) * u);
      if (u >= 1) { scene.remove(f.o); flying.splice(i, 1); }
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i]; l.t -= dt; l.v.y -= 12 * dt; l.o.position.addScaledVector(l.v, dt); l.o.rotation.x += dt * 9; l.o.rotation.y += dt * 7;
      if (l.t <= 0 || l.o.position.y < 0) { scene.remove(l.o); leaves.splice(i, 1); }
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 0.7) floats.splice(i, 1);
      else tag(f.id, 'float', f.text, f.x, 1.8 + f.t * 1.6, f.z);
    }
    for (const [id, el] of tags) if (!used.has(id)) { el.remove(); tags.delete(id); }
    renderer.render(scene, camera);
  }
  return { render, handle };
}
