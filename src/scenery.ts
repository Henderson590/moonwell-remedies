// Static world: ground, paths, fields, fences, forest and village dressing.
import * as THREE from 'three';
import { CROPS, FIELDS, MAP } from './config';
import * as M from './models';

export function buildScenery(scene: THREE.Scene) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const still = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, to: THREE.Object3D = still) => { o.position.set(x, y, z); to.add(o); return o; };
  const b = MAP.bounds;

  const sheet = (w: number, d: number, map: THREE.Texture, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map, gradientMap: M.toonRamp }));
    p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p); return p;
  };
  sheet(100, 130, M.groundTexture('#86c75a', ['#9bd66a', '#6fb24c', '#b0e070', '#5e9e47'], 420, 9), 0, -0.02, -20);
  const dirt = M.groundTexture('#dcc290', ['#cdae7a', '#ead6a8', '#bf9d6c'], 240, 1);
  const path = (w: number, d: number, x: number, z: number, y = 0.004) => { const t = dirt.clone(); t.repeat.set(w / 4, d / 4); sheet(w, d, t, x, y, z); };
  path(39, 2.2, 0, 1.5);
  path(2.6, 9, 0, 11.2, 0.006);
  for (const x of [-MAP.corridor, MAP.corridor]) path(1.8, 37.5, x, -18.2, 0.008);
  for (const z of [-19.2, -36.2]) path(37, 1.6, 0, z + 1, 0.01);
  for (let i = 0; i < 130; i++) {
    const s = M.mesh(M.cyl(0.2, 0.22, 0.05, 8), [0xe6d6b4, 0xd2bd94, 0xc9b08a][i % 3], 0, 0, 0, false);
    s.scale.set(0.8 + rnd() * 0.7, 1, 0.7 + rnd() * 0.5);
    add(s, -19.4 + i * 0.3, 0.015, 0.8 + rnd() * 1.4);
  }

  // fields: tilled soil, raised stone edging, posts and rails
  const gates: Partial<Record<string, THREE.Object3D>> = {};
  for (const c of CROPS) {
    const f = MAP.fields[c], w = f.x1 - f.x0, d = f.z1 - f.z0, mid = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    const soil = M.groundTexture('#94603f', ['#7d4f33', '#a9734c', '#6f452e'], 300, 2);
    sheet(w, d, soil, mid, 0.012, cz);
    for (let x = f.x0 + 0.92; x < f.x1 - 0.3; x += 0.82) { const ridge = M.mesh(M.cyl(0.11, 0.11, d - 0.5, 6), 0x83533a, 0, 0, 0, false); ridge.rotation.x = Math.PI / 2; ridge.scale.z = 0.35; add(ridge, x, 0.015, cz); }
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.15));
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
        add(M.mesh(M.cyl(0.11, 0.13, 0.78, 8), 0xc08a52), x, 0.39, z); add(M.mesh(M.ball(0.13, 8), 0xe0b077), x, 0.8, z);
      }
      for (const y of [0.32, 0.6]) add(M.mesh(M.soft(x0 === x1 ? 0.09 : len, 0.11, z0 === z1 ? 0.09 : len, 0.04), 0xd9a86a), (x0 + x1) / 2, y, (z0 + z1) / 2);
    };
    run(f.x0, f.z0, f.x1, f.z0); run(f.x0, f.z0, f.x0, f.z1); run(f.x1, f.z0, f.x1, f.z1);
    run(f.x0, f.z1, mid - MAP.gateHalf, f.z1); run(mid + MAP.gateHalf, f.z1, f.x1, f.z1);
    // flag poles in the crop's colour mark each gate
    for (const s of [-1, 1]) {
      add(M.mesh(M.cyl(0.07, 0.09, 1.7, 8), 0x85573a), mid + s * (MAP.gateHalf + 0.12), 0.85, f.z1);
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

  // forest around the edge
  const pine = (x: number, z: number) => {
    const g = new THREE.Group(), col = [0x2f8a57, 0x3da064, 0x27764c][Math.floor(rnd() * 3)];
    g.add(M.mesh(M.cyl(0.16, 0.22, 0.6, 7), 0x7a5233, 0, 0.3, 0, false));
    for (let i = 0; i < 3; i++) g.add(M.mesh(M.cone(1.05 - i * 0.24, 1.05, 9), col, 0, 0.9 + i * 0.6, 0, false));
    g.scale.setScalar(0.85 + rnd() * 0.5); add(g, x, 0, z);
  };
  const oak = (x: number, z: number) => {
    const g = new THREE.Group(), col = rnd() < 0.16 ? (rnd() < 0.5 ? 0xf6a5c0 : 0xf4b64a) : [0x5fb84e, 0x74c653, 0x4ea64a][Math.floor(rnd() * 3)];
    g.add(M.mesh(M.cyl(0.17, 0.25, 1, 7), 0x86593a, 0, 0.5, 0, false));
    for (const [dx, dy, dz, r] of [[0, 1.6, 0, 0.85], [0.55, 1.3, 0.2, 0.55], [-0.55, 1.35, -0.1, 0.6], [0.1, 2.15, -0.1, 0.55]]) g.add(M.mesh(M.lump(r), col, dx, dy, dz, false));
    g.scale.setScalar(0.8 + rnd() * 0.45); add(g, x, 0, z);
  };
  const tree = (x: number, z: number) => (rnd() < 0.55 ? pine : oak)(x + rnd() - 0.5, z + rnd() - 0.5);
  for (let x = -24; x <= 24; x += 1.9) { tree(x, b.z0 - 0.8); tree(x + 0.9, b.z0 - 3); if (Math.abs(x) > 4) { tree(x, 17); tree(x + 1, 19.5); } }
  for (let z = b.z0 + 1; z <= 15; z += 1.9) for (const s of [-1, 1]) { tree(s * 21.6, z); tree(s * 23.8, z + 0.9); }

  // meadow details, kept off the fields and paths
  const onSoil = (x: number, z: number) => CROPS.some(c => { const f = MAP.fields[c]; return x > f.x0 - 0.3 && x < f.x1 + 0.3 && z > f.z0 - 0.3 && z < f.z1 + 0.3; })
    || (z > 0.2 && z < 2.8) || (Math.abs(Math.abs(x) - MAP.corridor) < 1) || (z > 2.8 && z < 14 && x > -15 && x < 8);
  for (let i = 0, placed = 0; i < 3000 && placed < 520; i++) {
    const x = -20 + rnd() * 40, z = b.z0 + rnd() * (17 - b.z0);
    if (onSoil(x, z)) continue;
    placed++;
    const kind = rnd();
    if (kind < 0.62) for (let k = 0; k < 3; k++) { const blade = M.mesh(M.cone(0.06, 0.3 + rnd() * 0.15, 4), 0x6cb548, 0, 0, 0, false); blade.rotation.z = (k - 1) * 0.4; add(blade, x + (k - 1) * 0.09, 0.14, z); }
    else if (kind < 0.9) {
      add(M.mesh(M.cyl(0.02, 0.02, 0.22, 4), 0x4f9440, 0, 0, 0, false), x, 0.11, z);
      add(M.mesh(M.ball(0.09, 7), [0xffffff, 0xffd23f, 0xff8fb8, 0xb98cff, 0xff7a5a][Math.floor(rnd() * 5)], 0, 0, 0, false), x, 0.26, z);
    } else { const r = M.mesh(M.lump(0.2 + rnd() * 0.2), 0xb3aca2, 0, 0, 0, false); r.scale.y = 0.6; add(r, x, 0.08, z); }
  }

  // village dressing around the shop
  const cottage = (x: number, z: number, wall: number, roof: number, turn: number) => {
    const g = new THREE.Group();
    g.add(M.mesh(M.soft(3.2, 2, 2.6, 0.15), wall, 0, 1, 0));
    const top = M.mesh(M.cone(2.55, 1.7, 4), roof, 0, 2.8, 0); top.rotation.y = Math.PI / 4; top.scale.z = 0.85; g.add(top);
    g.add(M.mesh(M.soft(0.45, 1, 0.45), 0xb3705a, 0.9, 3.0, -0.3));
    g.add(M.mesh(M.soft(0.7, 1.15, 0.1), 0x8a5a36, 0, 0.6, 1.32));
    for (const s of [-1, 1]) g.add(M.mesh(M.soft(0.6, 0.6, 0.1), 0xffe9a0, s * 1.05, 1.15, 1.32, false, 0.6), M.mesh(M.soft(0.78, 0.14, 0.2), 0x8a5a36, s * 1.05, 0.78, 1.34));
    g.rotation.y = turn; add(g, x, 0, z);
  };
  cottage(-11, 11.5, 0xfff0d2, 0xd9605a, 0.5);
  cottage(-16.5, 8.2, 0xe8f2ff, 0x5a86c9, 0.7);
  cottage(12.5, 11.8, 0xffe3da, 0x6aa05a, -0.5);
  cottage(17.5, 8, 0xfff0d2, 0xa46be8, -0.8);
  // pond with lily pads
  add(M.mesh(M.cyl(3, 3.1, 0.06, 28), 0x5cc8e8, 0, 0, 0, false, 0.15), 12.5, 0.02, 7.6).scale.z = 0.55;
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28; add(M.mesh(M.lump(0.26), 0xa9a298), 12.5 + Math.cos(a) * 3.05, 0.08, 7.6 + Math.sin(a) * 1.7).scale.y = 0.6; }
  for (const [dx, dz] of [[-1.2, 0.2], [0.6, -0.5], [1.4, 0.4]]) { add(M.mesh(M.cyl(0.32, 0.32, 0.03, 10), 0x4fae4a, 0, 0, 0, false), 12.5 + dx, 0.07, 7.6 + dz); add(M.mesh(M.ball(0.11, 8), 0xff9ec4, 0, 0, 0, false), 12.5 + dx, 0.14, 7.6 + dz); }
  // barrels, crates, hay and lanterns
  for (const [x, z] of [[-5.2, 6.2], [-5.9, 5.6], [8.3, 5.2], [-8.4, 9]]) {
    add(M.mesh(M.cyl(0.38, 0.38, 0.85, 14), 0xb37a48), x, 0.43, z);
    for (const y of [0.18, 0.68]) add(M.mesh(M.cyl(0.41, 0.41, 0.09, 14), 0x5d5a66), x, y, z);
  }
  for (const [x, z] of [[-4.9, 7.4], [8.8, 6.6]]) { add(M.mesh(M.soft(0.9, 0.55, 0.7, 0.14), 0xf0cd68), x, 0.28, z); add(M.mesh(M.box(0.12, 0.58, 0.72), 0xc9a24a), x, 0.28, z); }
  const lantern = (x: number, z: number) => {
    add(M.mesh(M.cyl(0.07, 0.11, 1.8, 8), 0x565570), x, 0.9, z);
    add(M.mesh(M.soft(0.36, 0.42, 0.36, 0.1), 0xffd86a, 0, 0, 0, false, 0.9), x, 1.98, z);
    add(M.mesh(M.cone(0.2, 0.16, 6), 0xb86a4a, 0, 0, 0, false), x, 2.27, z);
    add(M.mesh(M.ball(0.06, 6), 0xffd23f, 0, 0, 0, false), x, 2.38, z);
  };
  for (const [x, z] of [[-1.8, 9.2], [1.8, 9.2], [-1.8, 13.4], [1.8, 13.4], [-5.4, -0.2], [5.4, -0.2], [-19.4, 0], [19.4, 0]]) lantern(x, z);

  scene.add(M.bake(still));
  return { gates };
}
