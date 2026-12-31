// Static world: ground, paths, fields, fences, forest and village dressing.
import * as THREE from 'three';
import { CROPS, MAP } from './config';
import { fieldsOf, type Region } from './regions';
import * as M from './models';

export function buildScenery(scene: THREE.Scene, region: Region) {
  const T = region.theme, FIELDS = fieldsOf(region.id);
  const of = <V>(list: V[]) => list[Math.floor(rnd() * list.length)];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const still = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, to: THREE.Object3D = still) => { o.position.set(x, y, z); to.add(o); return o; };
  const b = MAP.bounds;

  const sheet = (w: number, d: number, map: THREE.Texture, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map, gradientMap: M.toonRamp }));
    p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p); return p;
  };
  sheet(100, 130, M.groundTexture(T.ground[0], T.ground[1], 420, 9), 0, -0.02, -20);
  const dirt = M.groundTexture(T.path[0], T.path[1], 240, 1);
  const path = (w: number, d: number, x: number, z: number, y = 0.004) => { const t = dirt.clone(); t.repeat.set(w / 4, d / 4); sheet(w, d, t, x, y, z); };
  path(39, 2.2, 0, 1.5);
  path(2.6, 9, 0, 11.2, 0.006);
  for (const x of [-MAP.corridor, MAP.corridor]) path(1.8, 37.5, x, -18.2, 0.008);
  for (const z of [-19.2, -36.2]) path(37, 1.6, 0, z + 1, 0.01);
  for (let i = 0; i < 130; i++) {
    const s = M.mesh(M.cyl(0.2, 0.22, 0.05, 8), T.pebbles[i % 3], 0, 0, 0, false);
    s.scale.set(0.8 + rnd() * 0.7, 1, 0.7 + rnd() * 0.5);
    add(s, -19.4 + i * 0.3, 0.015, 0.8 + rnd() * 1.4);
  }

  // fields: tilled soil, raised stone edging, posts and rails
  const gates: Partial<Record<string, THREE.Object3D>> = {};
  for (const c of CROPS) {
    const f = MAP.fields[c], w = f.x1 - f.x0, d = f.z1 - f.z0, mid = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    const soil = M.groundTexture(T.soil[0], T.soil[1], 300, 2);
    sheet(w, d, soil, mid, 0.012, cz);
    for (let x = f.x0 + 0.92; x < f.x1 - 0.3; x += 0.82) { const ridge = M.mesh(M.cyl(0.11, 0.11, d - 0.5, 6), T.ridge, 0, 0, 0, false); ridge.rotation.x = Math.PI / 2; ridge.scale.z = 0.35; add(ridge, x, 0.015, cz); }
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.15));
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
        add(M.mesh(M.cyl(0.11, 0.13, 0.78, 8), T.fence), x, 0.39, z); add(M.mesh(M.ball(0.13, 8), T.rail), x, 0.8, z);
      }
      for (const y of [0.32, 0.6]) add(M.mesh(M.soft(x0 === x1 ? 0.09 : len, 0.11, z0 === z1 ? 0.09 : len, 0.04), T.rail), (x0 + x1) / 2, y, (z0 + z1) / 2);
    };
    run(f.x0, f.z0, f.x1, f.z0); run(f.x0, f.z0, f.x0, f.z1); run(f.x1, f.z0, f.x1, f.z1);
    run(f.x0, f.z1, mid - MAP.gateHalf, f.z1); run(mid + MAP.gateHalf, f.z1, f.x1, f.z1);
    // flag poles in the crop's colour mark each gate
    for (const s of [-1, 1]) {
      add(M.mesh(M.cyl(0.07, 0.09, 1.7, 8), T.fence), mid + s * (MAP.gateHalf + 0.12), 0.85, f.z1);
      add(M.mesh(M.soft(0.55, 0.38, 0.05, 0.03), FIELDS[c].color), mid + s * (MAP.gateHalf + 0.42), 1.45, f.z1);
      add(M.mesh(M.ball(0.11, 10), 0xffd23f), mid + s * (MAP.gateHalf + 0.12), 1.74, f.z1);
    }
    if (c !== 'green') {
      const g = new THREE.Group();
      for (const y of [0.3, 0.64]) g.add(M.mesh(M.soft(MAP.gateHalf * 2, 0.15, 0.12, 0.05), 0x9a6436, 0, y, 0));
      for (let i = -3; i <= 3; i++) g.add(M.mesh(M.soft(0.15, 0.86, 0.14, 0.06), 0xa9713f, i * 0.45, 0.43, 0));
      g.add(M.mesh(M.soft(0.36, 0.36, 0.14), 0xffd23f, 0, 0.5, 0.08));
      g.position.set(mid, 0, f.z1); const baked = M.bake(g); scene.add(baked); gates[c] = baked;
    }
  }

  // the border that rings each region
  const grp = () => new THREE.Group();
  const part = (g: THREE.Group, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, glow = 0) => { const m = M.mesh(geo, color, x, y, z, false, glow); g.add(m); return m; };
  const set = (g: THREE.Group, x: number, z: number, s = 0.85 + rnd() * 0.45) => { g.scale.setScalar(s); add(g, x, 0, z); };
  const borders: Record<typeof T.trees, (x: number, z: number) => void> = {
    forest: (x, z) => {
      const g = grp();
      if (rnd() < 0.55) {
        part(g, M.cyl(0.16, 0.22, 0.6, 7), 0x7a5233, 0, 0.3, 0); const col = of(T.leaves);
        for (let i = 0; i < 3; i++) part(g, M.cone(1.05 - i * 0.24, 1.05, 9), col, 0, 0.9 + i * 0.6, 0);
      } else {
        const col = rnd() < 0.16 ? of([0xf6a5c0, 0xf4b64a]) : of(T.leaves);
        part(g, M.cyl(0.17, 0.25, 1, 7), 0x86593a, 0, 0.5, 0);
        for (const [dx, dy, dz, r] of [[0, 1.6, 0, 0.85], [0.55, 1.3, 0.2, 0.55], [-0.55, 1.35, -0.1, 0.6], [0.1, 2.15, -0.1, 0.55]]) part(g, M.lump(r), col, dx, dy, dz);
      }
      set(g, x, z);
    },
    desert: (x, z) => {
      const g = grp(), col = of(T.leaves);
      if (rnd() < 0.6) {
        part(g, M.capsule(0.28, 1.6), col, 0, 1.05, 0);
        for (const s of [-1, 1]) { const h = 0.8 + rnd() * 0.6; part(g, M.box(0.5, 0.26, 0.26), col, s * 0.36, h, 0); part(g, M.capsule(0.15, 0.55), col, s * 0.62, h + 0.35, 0); }
        part(g, M.ball(0.12, 8), 0xff6f91, 0, 2.15, 0);
      } else { // layered mesa
        for (let i = 0; i < 3; i++) part(g, M.cyl(0.9 - i * 0.2, 1.15 - i * 0.2, 0.55, 7), [0xc9783f, 0xe09a5a, 0xb4663a][i], 0, 0.27 + i * 0.55, 0);
      }
      set(g, x, z);
    },
    palms: (x, z) => {
      const g = grp();
      if (rnd() < 0.75) {
        const lean = (rnd() - 0.5) * 0.25;
        for (let i = 0; i < 5; i++) part(g, M.cyl(0.13, 0.17, 0.5, 7), 0xa9845a, i * i * lean * 0.14, 0.25 + i * 0.45, 0);
        const top = grp(); top.position.set(16 * lean * 0.14, 2.35, 0); g.add(top);
        const col = of(T.leaves);
        for (let i = 0; i < 6; i++) { const frond = part(top, M.soft(1.3, 0.08, 0.36, 0.04), i % 2 ? col : 0xf4fbff, 0, 0, 0); frond.position.set(Math.cos(i * 1.05) * 0.6, -0.1, -Math.sin(i * 1.05) * 0.6); frond.rotation.set(0, i * 1.05, -0.32); }
        part(top, M.ball(0.17, 8), 0x8a5a36, 0.15, -0.15, 0.15); part(top, M.ball(0.17, 8), 0x8a5a36, -0.15, -0.18, 0.1);
      } else { part(g, M.ball(0.75, 14), 0xffffff, 0, 0.35, 0); part(g, M.cone(0.6, 1.2, 7), 0xcfefff, 0.5, 0.6, 0.2); }
      set(g, x, z);
    },
    coral: (x, z) => {
      const g = grp(), col = of(T.leaves);
      if (rnd() < 0.55) {
        part(g, M.capsule(0.19, 1.2), col, 0, 0.8, 0);
        for (let i = 0; i < 4; i++) { const b = part(g, M.capsule(0.12, 0.6), col, Math.cos(i * 1.7) * 0.42, 0.9 + i * 0.28, Math.sin(i * 1.7) * 0.3); b.rotation.z = -Math.cos(i * 1.7) * 0.8; part(g, M.ball(0.14, 8), 0xfff0d0, Math.cos(i * 1.7) * 0.68, 1.22 + i * 0.28, Math.sin(i * 1.7) * 0.3); }
      } else for (let s = 0; s < 3; s++) for (let i = 0; i < 6; i++) { const b = part(g, M.ball(0.2, 8), 0x2f9a78, s * 0.45 - 0.45 + Math.sin(i * 1.3 + s) * 0.16, 0.2 + i * 0.42, s * 0.12); b.scale.set(0.7, 1.4, 0.35); }
      set(g, x, z);
    },
    dead: (x, z) => {
      const g = grp();
      if (rnd() < 0.5) {
        const col = of(T.leaves); part(g, M.cyl(0.13, 0.3, 1.8, 6), col, 0, 0.9, 0);
        for (let i = 0; i < 5; i++) { const b = part(g, M.cone(0.09, 1, 5), col, Math.cos(i * 2.2) * 0.38, 1.2 + i * 0.25, Math.sin(i * 2.2) * 0.25); b.rotation.z = -Math.cos(i * 2.2) * 1.05; b.rotation.x = Math.sin(i * 2.2) * 0.8; }
      } else {
        for (const [dx, dz, h] of [[0, 0, 2.4], [0.6, 0.3, 1.4], [-0.55, 0.1, 1.7]]) part(g, M.cone(0.45, h, 6), 0x46323c, dx, h / 2, dz);
        part(g, M.cyl(1, 1.1, 0.08, 14), 0xff5a1f, 0, 0.05, 0, 0.8);
      }
      set(g, x, z);
    },
    clouds: (x, z) => {
      const g = grp(), col = of(T.leaves);
      for (const [dx, dy, dz, r] of [[0, 0.6, 0, 1], [0.85, 0.45, 0.2, 0.7], [-0.85, 0.4, -0.1, 0.75], [0.2, 1.3, -0.1, 0.65]]) part(g, M.ball(r, 12), col, dx, dy, dz, 0.12);
      if (rnd() < 0.18) { part(g, M.cyl(0.22, 0.26, 2.6, 10), 0xfff4d8, 0, 2, 0.5); part(g, M.soft(0.75, 0.2, 0.75), 0xffd86a, 0, 3.38, 0.5); }
      set(g, x, z);
    },
    crystals: (x, z) => {
      const g = grp();
      if (rnd() < 0.5) {
        const col = of(T.leaves);
        for (const [dx, dz, h, lean] of [[0, 0, 2.2, 0.05], [0.55, 0.2, 1.3, -0.45], [-0.5, 0.1, 1.5, 0.4]]) {
          const shard = grp(); shard.position.set(dx, 0, dz); shard.rotation.z = lean; g.add(shard);
          part(shard, M.cyl(0.3, 0.3, h, 6), col, 0, h / 2, 0, 0.35); part(shard, M.cone(0.3, 0.55, 6), col, 0, h + 0.27, 0, 0.55);
        }
      } else for (const [dx, dz, h] of [[0, 0, 2.6], [0.7, 0.2, 1.6], [-0.65, 0, 1.9]]) part(g, M.cone(0.6, h, 7), of([0x4a4470, 0x5a5284, 0x3a3458]), dx, h / 2, dz);
      set(g, x, z);
    },
    domes: (x, z) => {
      const g = grp(), k = rnd();
      if (k < 0.45) { // crater
        const lip = part(g, M.torus(0.85, 0.22), 0x74768e, 0, 0.08, 0); lip.rotation.x = Math.PI / 2; part(g, M.cyl(0.8, 0.8, 0.04, 16), 0x55576c, 0, 0.03, 0);
      } else if (k < 0.75) { // antenna
        part(g, M.cyl(0.06, 0.12, 2, 8), 0xc0c8d8, 0, 1, 0); const dish = part(g, M.cone(0.6, 0.28, 16), 0xe0e6f4, 0, 2.1, 0); dish.rotation.x = 2.4; part(g, M.ball(0.12, 8), of(T.leaves), 0, 2.45, 0.2, 1);
      } else { for (const [dx, h] of [[0, 1.8], [0.5, 1.1]]) { part(g, M.cyl(0.28, 0.28, h, 12), 0xc8d0e4, dx, h / 2, 0); part(g, M.ball(0.28, 12), of(T.leaves), dx, h, 0, 0.5); } }
      set(g, x, z);
    },
  };
  const tree = (x: number, z: number) => borders[T.trees](x + rnd() - 0.5, z + rnd() - 0.5);
  for (let x = -24; x <= 24; x += 1.9) { tree(x, b.z0 - 0.8); tree(x + 0.9, b.z0 - 3); if (Math.abs(x) > 4) { tree(x, 17); tree(x + 1, 19.5); } }
  for (let z = b.z0 + 1; z <= 15; z += 1.9) for (const s of [-1, 1]) { tree(s * 21.6, z); tree(s * 23.8, z + 0.9); }
  // things floating in the sky
  if (T.ambient === 'stars') for (const [x, z, r, col] of [[-23, -30, 2.6, 0x4f8fe8], [24, -8, 1.6, 0xf0a060], [-22, 6, 1, 0xc08aff]]) {
    add(M.mesh(M.ball(r, 18), col, 0, 0, 0, false, 0.35), x, 3, z);
    const hoop = M.mesh(M.torus(r * 1.5, r * 0.08), 0xfff0c0, 0, 0, 0, false, 0.5); hoop.rotation.x = 1.3; add(hoop, x, 3, z);
  }
  if (T.ambient === 'sparkles') for (let i = 0; i < 7; i++) add(M.mesh(M.torus(2.4 - i * 0.22, 0.12), [0xff6f6f, 0xffa24f, 0xffe04f, 0x6fdc7a, 0x5fb8ff, 0x7a7af0, 0xc07af0][i], 0, 0, 0, false, 0.45), -13, 0.2, -53);

  // ground details, kept off the fields and paths
  const onSoil = (x: number, z: number) => CROPS.some(c => { const f = MAP.fields[c]; return x > f.x0 - 0.3 && x < f.x1 + 0.3 && z > f.z0 - 0.3 && z < f.z1 + 0.3; })
    || (z > 0.2 && z < 2.8) || (Math.abs(Math.abs(x) - MAP.corridor) < 1) || (z > 2.8 && z < 14 && x > -15 && x < 8);
  for (let i = 0, placed = 0; i < 3000 && placed < 520; i++) {
    const x = -20 + rnd() * 40, z = b.z0 + rnd() * (17 - b.z0);
    if (onSoil(x, z)) continue;
    placed++;
    const kind = rnd();
    if (kind < 0.62) for (let k = 0; k < 3; k++) { const blade = M.mesh(M.cone(0.06, 0.3 + rnd() * 0.15, 4), T.tufts, 0, 0, 0, false); blade.rotation.z = (k - 1) * 0.4; add(blade, x + (k - 1) * 0.09, 0.14, z); }
    else if (kind < 0.9) {
      add(M.mesh(M.cyl(0.02, 0.02, 0.22, 4), T.tufts, 0, 0, 0, false), x, 0.11, z);
      add(M.mesh(M.ball(0.09, 7), of(T.blooms), 0, 0, 0, false, T.sunPower < 2 ? 0.45 : 0), x, 0.26, z);
    } else { const r = M.mesh(M.lump(0.2 + rnd() * 0.2), T.rocks, 0, 0, 0, false); r.scale.y = 0.6; add(r, x, 0.08, z); }
  }

  // village dressing around the shop
  const house = (x: number, z: number, wall: number, roof: number, turn: number) => {
    const g = grp();
    const door = (dz: number) => { part(g, M.soft(0.7, 1.15, 0.12), 0x6a4a3a, 0, 0.58, dz); part(g, M.ball(0.07, 8), 0xffd23f, 0.2, 0.6, dz + 0.09, 0.5); };
    const panes = (dz: number, dx = 1.05) => { for (const s of [-1, 1]) part(g, M.soft(0.55, 0.55, 0.1), 0xffe9a0, s * dx, 1.15, dz, 0.7); };
    switch (T.house) {
      case 'cottage': { part(g, M.soft(3.2, 2, 2.6, 0.15), wall, 0, 1, 0); const top = part(g, M.cone(2.55, 1.7, 4), roof, 0, 2.8, 0); top.rotation.y = Math.PI / 4; top.scale.z = 0.85; part(g, M.soft(0.45, 1, 0.45), 0xb3705a, 0.9, 3, -0.3); door(1.32); panes(1.32); break; }
      case 'tent': { const top = part(g, M.cone(2.2, 2.6, 8), roof, 0, 1.3, 0); top.castShadow = false; for (let i = 0; i < 4; i++) { const stripe = part(g, M.cone(2.22, 2.62, 8), wall, 0, 1.3, 0); stripe.scale.set(i % 2 ? 0.1 : 1, 1, i % 2 ? 1 : 0.1); } const flap = part(g, M.cone(0.75, 1.5, 4), 0x4a2f2a, 0, 0.7, 1.55); flap.scale.z = 0.25; part(g, M.ball(0.16, 8), 0xffd23f, 0, 2.7, 0); break; }
      case 'igloo': { part(g, M.ball(1.8, 18), wall, 0, 0.1, 0); const hall = part(g, M.cyl(0.75, 0.75, 1.1, 14), wall, 0, 0.3, 1.6); hall.rotation.x = Math.PI / 2; part(g, M.ball(0.52, 12), 0x34506a, 0, 0.35, 2.12).scale.z = 0.25; for (const y of [0.7, 1.3]) { const band = part(g, M.torus(Math.sqrt(3.3 - y * y), 0.035), 0xbcdcf0, 0, y, 0); band.rotation.x = Math.PI / 2; } part(g, M.cone(0.3, 0.55, 6), roof, 0, 2.15, 0); break; }
      case 'shell': { part(g, M.ball(1.7, 18), wall, 0, 0.5, 0).scale.set(1, 0.85, 0.9); for (let i = 0; i < 5; i++) { const rib = part(g, M.torus(1.66, 0.13), roof, 0, 0.5, 0); rib.rotation.y = i * 0.63 - 1.26; rib.scale.y = 0.85; } door(1.6); part(g, M.ball(0.32, 12), 0xfff6f0, 0, 2.15, 0, 0.4); break; }
      case 'skull': { part(g, M.ball(1.6, 18), wall, 0, 1.3, 0); part(g, M.soft(1.7, 0.8, 1.4, 0.2), wall, 0, 0.4, 0.45); for (const s of [-1, 1]) { part(g, M.ball(0.42, 12), 0x1c121a, s * 0.62, 1.5, 1.32); part(g, M.ball(0.15, 8), 0xff8a2a, s * 0.62, 1.5, 1.66, 1); const horn = part(g, M.cone(0.3, 1.5, 8), roof, s * 1.35, 2.7, 0); horn.rotation.z = -s * 0.6; } for (let i = -2; i <= 2; i++) part(g, M.box(0.2, 0.34, 0.1), 0x1c121a, i * 0.3, 0.3, 1.18); break; }
      case 'temple': { part(g, M.soft(3.2, 0.35, 2.4, 0.1), wall, 0, 0.18, 0); for (const sx of [-1.25, -0.42, 0.42, 1.25]) part(g, M.cyl(0.17, 0.2, 1.8, 12), wall, sx, 1.25, 0.85); part(g, M.soft(2.9, 1.8, 1.3, 0.1), wall, 0, 1.25, -0.25); part(g, M.soft(3.3, 0.28, 2.4, 0.08), roof, 0, 2.28, 0); const top = part(g, M.cone(2.1, 1, 4), roof, 0, 2.9, 0); top.rotation.y = Math.PI / 4; top.scale.z = 0.75; part(g, M.ball(0.22, 10), 0xfff2a0, 0, 3.5, 0, 0.8); break; }
      case 'geode': { part(g, M.lump(1.75), wall, 0, 0.9, 0).scale.y = 0.85; door(1.55); panes(1.35, 0.95); for (const [dx, h, lean] of [[-0.6, 1.3, 0.35], [0.2, 1.8, -0.05], [0.9, 1, -0.5]]) { const gem = part(g, M.cone(0.3, h, 6), roof, dx, 2 + h * 0.25, -0.2, 0.55); gem.rotation.z = lean; } break; }
      default: { part(g, M.cyl(1.7, 1.85, 0.7, 20), wall, 0, 0.35, 0); part(g, M.ball(1.55, 18), 0xbfe8ff, 0, 0.7, 0, 0.3); const band = part(g, M.torus(1.6, 0.09), roof, 0, 0.75, 0, 0.6); band.rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) { const rib = part(g, M.torus(1.56, 0.04), wall, 0, 0.7, 0); rib.rotation.y = i * 1.05; } door(1.8); part(g, M.cyl(0.04, 0.04, 0.8, 6), wall, 0, 2.5, 0); part(g, M.ball(0.13, 8), 0xff5a5a, 0, 2.95, 0, 1); }
    }
    g.rotation.y = turn; add(g, x, 0, z);
  };
  house(-11, 11.5, T.walls[0], T.roofs[0], 0.5);
  house(-16.5, 8.2, T.walls[1], T.roofs[1], 0.7);
  house(12.5, 11.8, T.walls[2], T.roofs[2], -0.5);
  house(17.5, 8, T.walls[0], T.roofs[T.roofs.length - 1], -0.8);
  // a pool to suit the place: water, lava, a sea trench, a crater
  add(M.mesh(M.cyl(3, 3.1, 0.06, 28), T.pool, 0, 0, 0, false, T.ambient === 'embers' ? 0.85 : 0.15), 12.5, 0.02, 7.6).scale.z = 0.55;
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28; add(M.mesh(M.lump(0.26), T.rocks), 12.5 + Math.cos(a) * 3.05, 0.08, 7.6 + Math.sin(a) * 1.7).scale.y = 0.6; }
  for (const [dx, dz] of [[-1.2, 0.2], [0.6, -0.5], [1.4, 0.4]]) { add(M.mesh(M.cyl(0.32, 0.32, 0.03, 10), T.leaves[0], 0, 0, 0, false), 12.5 + dx, 0.07, 7.6 + dz); add(M.mesh(M.ball(0.11, 8), T.blooms[0], 0, 0, 0, false, 0.3), 12.5 + dx, 0.14, 7.6 + dz); }
  // barrels, crates, hay and lanterns
  for (const [x, z] of [[-3.6, 11.6], [-4.4, 12.2], [8.3, 5.2], [-10.8, 6.2]]) {
    add(M.mesh(M.cyl(0.38, 0.38, 0.85, 14), 0xb37a48), x, 0.43, z);
    for (const y of [0.18, 0.68]) add(M.mesh(M.cyl(0.41, 0.41, 0.09, 14), 0x5d5a66), x, y, z);
  }
  for (const [x, z] of [[-4.6, 10.2], [8.8, 6.6]]) { add(M.mesh(M.soft(0.9, 0.55, 0.7, 0.14), 0xf0cd68), x, 0.28, z); add(M.mesh(M.box(0.12, 0.58, 0.72), 0xc9a24a), x, 0.28, z); }
  const lantern = (x: number, z: number) => {
    add(M.mesh(M.cyl(0.07, 0.11, 1.8, 8), 0x565570), x, 0.9, z);
    add(M.mesh(M.soft(0.36, 0.42, 0.36, 0.1), T.lamp, 0, 0, 0, false, 0.9), x, 1.98, z);
    add(M.mesh(M.cone(0.2, 0.16, 6), 0xb86a4a, 0, 0, 0, false), x, 2.27, z);
    add(M.mesh(M.ball(0.06, 6), 0xffd23f, 0, 0, 0, false), x, 2.38, z);
  };
  for (const [x, z] of [[-1.8, 9.2], [1.8, 9.2], [-1.8, 13.4], [1.8, 13.4], [-5.4, -0.2], [5.4, -0.2], [-19.4, 0], [19.4, 0]]) lantern(x, z);

  scene.add(M.bake(still));
  return { gates };
}
