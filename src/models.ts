// All art is built from shapes in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FIELDS, type Crop } from './config';

// Three-step cartoon shading.
const ramp = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
ramp.needsUpdate = true;
const mats = new Map<string, THREE.MeshToonMaterial>();
export function mat(color: number, glow = 0) {
  const key = color + ':' + glow;
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: ramp }); if (glow) { m.emissive.set(color); m.emissiveIntensity = glow; } mats.set(key, m); }
  return m;
}
export const toonRamp = ramp;
export function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, shadow = true, glow = 0) {
  const m = new THREE.Mesh(geo, mat(color, glow)); m.position.set(x, y, z); m.castShadow = shadow; return m;
}
const cache = new Map<string, THREE.BufferGeometry>();
const geo = <T extends THREE.BufferGeometry>(k: string, make: () => T) => (cache.get(k) as T) ?? (cache.set(k, make()), cache.get(k) as T);
export const box = (w: number, h: number, d: number) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const soft = (w: number, h: number, d: number, r = 0.08) => geo(`r${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const ball = (r: number, s = 10) => geo(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, s - 2)));
export const cyl = (a: number, b: number, h: number, s = 10) => geo(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const cone = (r: number, h: number, s = 10) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const lump = (r: number) => geo(`i${r}`, () => new THREE.IcosahedronGeometry(r, 1));
export const capsule = (r: number, l: number) => geo(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10));
export const torus = (r: number, t: number) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 24));

/** Merge a pile of static meshes into one draw call per material and map strip. */
export function bake(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const bins = new Map<string, { mat: THREE.Material; cast: boolean; list: THREE.BufferGeometry[] }>();
  const at = new THREE.Vector3();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    at.setFromMatrixPosition(m.matrixWorld);
    const material = m.material as THREE.Material, key = `${material.uuid}|${+m.castShadow}|${Math.floor(at.z / 14)}`;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(m.matrixWorld);
    (bins.get(key) ?? bins.set(key, { mat: material, cast: m.castShadow, list: [] }).get(key)!).list.push(g);
  });
  const out = new THREE.Group();
  for (const b of bins.values()) {
    const merged = new THREE.Mesh(mergeGeometries(b.list)!, b.mat);
    merged.castShadow = b.cast; merged.receiveShadow = true; merged.matrixAutoUpdate = false;
    out.add(merged);
    b.list.forEach(g => g.dispose());
  }
  return out;
}

export function groundTexture(base: string, specks: string[], count: number, repeat: number) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    g.fillStyle = specks[i % specks.length]; g.globalAlpha = 0.25 + rnd() * 0.3;
    const x = rnd() * 256, y = rnd() * 256, r = 2 + rnd() * (i < 40 ? 24 : 4);
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.7, 0, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- crops ----------
function paint(g: THREE.BufferGeometry, color: number) {
  const out = g.index ? g.toNonIndexed() : g.clone(), c = new THREE.Color(color), n = out.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3));
  out.deleteAttribute('uv');
  return out;
}
export function plantGeometry(crop: Crop) {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, color: number) => parts.push(paint(g, color));
  const leaf = (color: number, ang: number, tilt: number, len: number, y = 0, w = 0.1) =>
    put(new THREE.SphereGeometry(1, 7, 5).scale(w, len / 2, w * 0.45).translate(0, len / 2, 0).rotateZ(tilt).rotateY(ang).translate(0, y, 0), color);
  const orb = (color: number, r: number, x: number, y: number, z: number, sy = 1) => put(new THREE.SphereGeometry(r, 8, 6).scale(1, sy, 1).translate(x, y, z), color);
  const ring = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2, i); };
  if (crop === 'green') {
    ring(6, (a, i) => leaf(i % 2 ? 0x3faa4c : 0x63c957, a, 0.7, 0.58));
    ring(3, a => leaf(0x97e372, a + 0.5, 0.25, 0.62, 0.02, 0.08));
  } else if (crop === 'red') {
    orb(0x2f8a45, 0.22, 0, 0.3, 0); orb(0x3fa352, 0.15, 0.08, 0.46, 0.04);
    ring(4, a => put(new THREE.ConeGeometry(0.08, 0.3, 7).rotateX(Math.PI).translate(Math.cos(a) * 0.23, 0.26, Math.sin(a) * 0.23), 0xee3f45));
  } else if (crop === 'gold') {
    orb(0xfbf3dc, 0.19, 0, 0.16, 0, 0.9); put(new THREE.ConeGeometry(0.08, 0.14, 7).translate(0, 0.36, 0), 0xf1dfae);
    ring(3, a => leaf(0x93c25a, a, 0.35, 0.55, 0.22, 0.05));
  } else if (crop === 'blue') {
    orb(0x3f7d4c, 0.24, 0, 0.24, 0, 0.85);
    ring(7, (a, i) => orb(i % 2 ? 0x4565e8 : 0x6f92ff, 0.09, Math.cos(a) * 0.2, 0.28 + (i % 3) * 0.08, Math.sin(a) * 0.2));
  } else if (crop === 'violet') {
    ring(5, a => {
      const x = Math.cos(a) * 0.14, z = Math.sin(a) * 0.14;
      put(new THREE.CylinderGeometry(0.018, 0.022, 0.4, 5).translate(x, 0.2, z), 0x6f9e55);
      for (let k = 0; k < 3; k++) orb(k % 2 ? 0x9b5fe0 : 0xbd8cf5, 0.075 - k * 0.012, x, 0.42 + k * 0.09, z);
    });
  } else if (crop === 'orange') {
    ring(6, a => orb(0xff8a2a, 0.14, Math.cos(a) * 0.11, 0.17, Math.sin(a) * 0.11, 1.15));
    put(new THREE.CylinderGeometry(0.035, 0.055, 0.14, 6).translate(0, 0.37, 0), 0x6d8f3f); leaf(0x5cad4f, 1, 1.2, 0.34, 0.1);
  } else if (crop === 'pink') {
    for (const [x, z, h, r] of [[0, 0, 0.36, 0.22], [0.2, 0.12, 0.22, 0.13], [-0.18, 0.1, 0.18, 0.11]]) {
      put(new THREE.CylinderGeometry(r * 0.3, r * 0.4, h, 7).translate(x, h / 2, z), 0xfbeedd);
      put(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, h - 0.02, z), 0xff6fa8);
      orb(0xffffff, r * 0.18, x + r * 0.45, h + r * 0.72, z);
    }
  } else if (crop === 'frost') {
    ring(4, a => leaf(0x6fbfa8, a, 0.8, 0.42));
    put(new THREE.CylinderGeometry(0.02, 0.025, 0.45, 5).translate(0, 0.22, 0), 0x5da58f);
    ring(3, a => put(new THREE.ConeGeometry(0.11, 0.2, 7, 1, true).translate(Math.cos(a) * 0.14, 0.45, Math.sin(a) * 0.14), 0xa6f1ff));
    orb(0xffffff, 0.08, 0, 0.55, 0);
  } else {
    ring(5, a => leaf(0x4e9f52, a, 0.9, 0.44));
    put(new THREE.CylinderGeometry(0.03, 0.04, 0.3, 6).translate(0, 0.15, 0), 0x6d8f3f);
    orb(0xffd93f, 0.14, 0, 0.42, 0);
    ring(5, a => put(new THREE.ConeGeometry(0.08, 0.24, 6).translate(0, 0.19, 0).rotateZ(-Math.PI / 2).rotateY(a).translate(0, 0.42, 0), 0xfff07a));
  }
  return mergeGeometries(parts)!;
}

// ---------- characters ----------
export function person(body: number, opts: { hat?: number; hair?: number; apron?: number; hero?: boolean } = {}) {
  const g = new THREE.Group(), legs: THREE.Object3D[] = [], arms: THREE.Object3D[] = [];
  const skin = 0xffd0a8;
  for (const s of [-1, 1]) { const l = mesh(soft(0.19, 0.3, 0.26, 0.08), 0x5a4038, s * 0.13, 0.15, 0.02); legs.push(l); g.add(l); }
  g.add(mesh(cyl(0.22, 0.37, 0.56, 14), body, 0, 0.56, 0), mesh(ball(0.23, 14), body, 0, 0.8, 0));
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.28, 0.82, 0); arm.rotation.z = s * 0.28;
    arm.add(mesh(capsule(0.07, 0.22), body, 0, -0.16, 0), mesh(ball(0.075, 8), skin, 0, -0.34, 0));
    arms.push(arm); g.add(arm);
  }
  g.add(mesh(ball(0.33, 18), skin, 0, 1.2, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(ball(0.047, 8), 0x2b2320, s * 0.12, 1.22, 0.302, false), mesh(ball(0.016, 6), 0xffffff, s * 0.105, 1.24, 0.345, false));
    const cheek = mesh(ball(0.06, 8), 0xff9d94, s * 0.2, 1.12, 0.255, false); cheek.scale.set(1, 0.7, 0.45); g.add(cheek);
  }
  if (opts.apron) g.add(mesh(soft(0.3, 0.36, 0.08), opts.apron, 0, 0.52, 0.29), mesh(torus(0.29, 0.03).clone().rotateX(Math.PI / 2), 0x6b4a30, 0, 0.62, 0));
  if (opts.hair !== undefined) {
    const hair = mesh(ball(0.355, 16), opts.hair, 0, 1.27, -0.07); hair.scale.set(1, 0.95, 0.92);
    g.add(hair, mesh(ball(0.14, 10), opts.hair, 0, 1.55, -0.12));
  }
  if (opts.hat !== undefined) {
    const hat = new THREE.Group(); hat.position.set(0, 1.42, -0.02); hat.rotation.x = -0.1;
    hat.add(mesh(cyl(0.52, 0.56, 0.06, 22), opts.hat), mesh(cyl(0.22, 0.31, 0.24, 18), opts.hat, 0, 0.13, 0), mesh(ball(0.22, 14), opts.hat, 0, 0.24, 0));
    hat.add(mesh(cyl(0.31, 0.318, 0.08, 18), opts.hero ? 0xffd23f : 0x8a5a36, 0, 0.07, 0));
    if (opts.hero) {
      const moon = mesh(torus(0.09, 0.03), 0xfff1a8, 0, 0.14, 0.3, false, 0.5);
      const plume = mesh(capsule(0.06, 0.3), 0x9fe8ff, 0.27, 0.36, -0.06, true, 0.25); plume.rotation.z = -0.6;
      hat.add(moon, plume);
    }
    g.add(hat);
  }
  if (opts.hero) {
    const cape = mesh(soft(0.52, 0.66, 0.07), 0x35b7a5, 0, 0.62, -0.31); cape.rotation.x = 0.2; g.add(cape); g.userData.cape = cape;
  }
  g.userData.legs = legs; g.userData.arms = arms;
  g.scale.setScalar(1.06);
  return g;
}

// ---------- items ----------
const flask = geo('flask', () => new THREE.LatheGeometry([[0, -0.13], [0.13, -0.12], [0.17, -0.02], [0.12, 0.08], [0.055, 0.11], [0.055, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 12));
export function tonic(crop: Crop) {
  const g = new THREE.Group();
  g.add(mesh(flask, FIELDS[crop].color, 0, 0, 0, false, 0.18), mesh(cyl(0.06, 0.06, 0.07, 8), 0x9a6436, 0, 0.19, 0, false));
  return g;
}
export function coin() {
  const g = mesh(cyl(0.2, 0.2, 0.065, 16), 0xffc62e, 0, 0, 0, false, 0.2);
  g.add(mesh(cyl(0.12, 0.12, 0.07, 14), 0xffe37a, 0, 0.002, 0, false, 0.2));
  return g;
}

// ---------- stations ----------
export function cauldron(crop: Crop) {
  const color = FIELDS[crop].color, g = new THREE.Group(), still = new THREE.Group();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; const st = mesh(lump(0.2), i % 2 ? 0x9a938c : 0x847c78, Math.cos(a) * 0.86, 0.1, Math.sin(a) * 0.86); st.scale.y = 0.7; still.add(st); }
  const pot = new THREE.LatheGeometry([[0.01, 0], [0.45, 0.04], [0.74, 0.22], [0.86, 0.5], [0.78, 0.76], [0.7, 0.86], [0.78, 0.94]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  still.add(mesh(pot, 0x3b3a4e, 0, 0.2, 0), mesh(torus(0.77, 0.09).clone().rotateX(Math.PI / 2), 0x565570, 0, 1.14, 0));
  for (const s of [-1, 1]) still.add(mesh(torus(0.16, 0.045), 0x565570, s * 0.86, 0.82, 0));
  // herb table and tonic shelf
  still.add(mesh(soft(1.15, 0.13, 0.85), 0xb98050, -1.45, 0.52, 0), mesh(soft(1.1, 0.13, 0.95), 0xb98050, 1.45, 0.3, 0));
  for (const x of [-1.93, -0.97]) for (const z of [-0.3, 0.3]) still.add(mesh(cyl(0.06, 0.07, 0.5, 8), 0x85573a, x, 0.25, z));
  still.add(mesh(cyl(0.04, 0.04, 1.5, 8), 0x85573a, -2.1, 0.75, -0.45), mesh(soft(0.6, 0.45, 0.06, 0.04), color, -1.82, 1.27, -0.45));
  g.add(bake(still));
  g.add(mesh(cyl(0.72, 0.72, 0.05, 24), color, 0, 1.1, 0, false, 0.45));
  const bubbles = Array.from({ length: 5 }, () => mesh(ball(0.11, 8), color, 0, 1.1, 0, false, 0.45));
  const flames = [0, 1, 2].map(i => mesh(cone(0.14, 0.42, 7), i === 1 ? 0xffd23f : 0xff7a2a, -0.32 + i * 0.32, 0.22, 0.78, false, 0.9));
  g.add(...bubbles, ...flames);
  g.userData.bubbles = bubbles; g.userData.flames = flames;
  return g;
}

export function harvester(color: number) {
  const g = new THREE.Group();
  g.add(mesh(soft(1.0, 0.5, 1.05, 0.18), 0xf26b4a, -0.2, 0.58, 0), mesh(soft(0.56, 0.46, 0.8, 0.18), 0xfff0cf, -0.42, 1.02, 0), mesh(soft(0.6, 0.1, 0.9), color, -0.42, 1.3, 0));
  g.add(mesh(cyl(0.07, 0.07, 0.4, 8), 0x4a4f58, 0.14, 0.98, -0.3), mesh(ball(0.1, 8), 0xfff6a0, 0.32, 0.66, 0.34, false, 0.8));
  const reel = new THREE.Group(); reel.position.set(0.62, 0.46, 0);
  for (let i = 0; i < 6; i++) reel.add(mesh(soft(0.07, 0.07, 2.3, 0.03), 0xdfe5ee, Math.cos(i * 1.047) * 0.3, Math.sin(i * 1.047) * 0.3, 0));
  for (const z of [-1.15, 1.15]) reel.add(mesh(cyl(0.34, 0.34, 0.07, 12).clone().rotateX(Math.PI / 2), color, 0, 0, z));
  g.add(reel); g.userData.reel = reel;
  const tyre = cyl(0.34, 0.34, 0.22, 16).clone().rotateX(Math.PI / 2), hub = cyl(0.14, 0.14, 0.26, 10).clone().rotateX(Math.PI / 2);
  for (const s of [-1, 1]) g.add(mesh(tyre, 0x35333d, -0.38, 0.34, s * 0.64), mesh(hub, 0xffd23f, -0.38, 0.34, s * 0.64));
  return g;
}

export function textPlane(w: number, h: number, pxPerUnit = 96) {
  const canvas = document.createElement('canvas');
  canvas.width = w * pxPerUnit; canvas.height = h * pxPerUnit;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  plane.rotation.x = -Math.PI / 2; plane.renderOrder = 2;
  return { plane, texture, ctx: canvas.getContext('2d')!, canvas };
}
