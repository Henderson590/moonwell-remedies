// All art is built from shapes in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Shape, CustomerKind } from './regions';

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
export function plantGeometry(shape: Shape, color: number, accent: number) {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, col: number) => parts.push(paint(g, col));
  const tint = (col: number, k: number) => new THREE.Color(col).lerp(new THREE.Color(k > 0 ? 0xffffff : 0x000000), Math.abs(k)).getHex();
  const dark = tint(color, -0.28), light = tint(color, 0.35);
  const leaf = (col: number, ang: number, tilt: number, len: number, y = 0, w = 0.1) =>
    put(new THREE.SphereGeometry(1, 7, 5).scale(w, len / 2, w * 0.45).translate(0, len / 2, 0).rotateZ(tilt).rotateY(ang).translate(0, y, 0), col);
  const orb = (col: number, r: number, x: number, y: number, z: number, sy = 1) => put(new THREE.SphereGeometry(r, 8, 6).scale(1, sy, 1).translate(x, y, z), col);
  const stem = (col: number, h: number, x = 0, z = 0, r = 0.028) => put(new THREE.CylinderGeometry(r * 0.8, r, h, 5).translate(x, h / 2, z), col);
  const ring = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2, i); };
  const shard = (col: number, r: number, h: number, x: number, z: number, lean: number, ang: number) =>
    put(new THREE.CylinderGeometry(r, r, h, 6).translate(0, h / 2, 0).rotateZ(lean).rotateY(ang).translate(x, 0, z), col),
    tip = (col: number, r: number, h: number, x: number, z: number, lean: number, ang: number) =>
    put(new THREE.ConeGeometry(r, r * 1.8, 6).translate(0, h + r * 0.9, 0).rotateZ(lean).rotateY(ang).translate(x, 0, z), col);
  switch (shape) {
    case 'grass': ring(6, (a, i) => leaf(i % 2 ? dark : color, a, 0.7, 0.58)); ring(3, a => leaf(light, a + 0.5, 0.25, 0.62, 0.02, 0.08)); break;
    case 'pepper': orb(tint(accent, -0.2), 0.22, 0, 0.3, 0); orb(accent, 0.15, 0.08, 0.46, 0.04);
      ring(4, a => put(new THREE.ConeGeometry(0.09, 0.3, 7).rotateX(Math.PI).translate(Math.cos(a) * 0.23, 0.26, Math.sin(a) * 0.23), color)); break;
    case 'bulb': orb(color, 0.2, 0, 0.17, 0, 0.9); put(new THREE.ConeGeometry(0.08, 0.14, 7).translate(0, 0.37, 0), light); ring(3, a => leaf(accent, a, 0.35, 0.55, 0.22, 0.05)); break;
    case 'berry': orb(accent, 0.24, 0, 0.24, 0, 0.85); ring(7, (a, i) => orb(i % 2 ? color : light, 0.09, Math.cos(a) * 0.2, 0.28 + (i % 3) * 0.08, Math.sin(a) * 0.2)); break;
    case 'spike': ring(5, a => { const x = Math.cos(a) * 0.14, z = Math.sin(a) * 0.14; stem(accent, 0.4, x, z, 0.022); for (let k = 0; k < 3; k++) orb(k % 2 ? color : light, 0.075 - k * 0.012, x, 0.42 + k * 0.09, z); }); break;
    case 'pumpkin': ring(6, a => orb(color, 0.14, Math.cos(a) * 0.11, 0.17, Math.sin(a) * 0.11, 1.15)); put(new THREE.CylinderGeometry(0.035, 0.055, 0.14, 6).translate(0, 0.37, 0), accent); leaf(accent, 1, 1.2, 0.34, 0.1); break;
    case 'shroom': for (const [x, z, h, r] of [[0, 0, 0.36, 0.22], [0.2, 0.12, 0.22, 0.13], [-0.18, 0.1, 0.18, 0.11]]) {
        put(new THREE.CylinderGeometry(r * 0.3, r * 0.4, h, 7).translate(x, h / 2, z), 0xfbeedd);
        put(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, h - 0.02, z), color); orb(accent, r * 0.18, x + r * 0.45, h + r * 0.72, z);
      } break;
    case 'bell': ring(4, a => leaf(accent, a, 0.8, 0.42)); stem(tint(accent, -0.2), 0.45);
      ring(3, a => put(new THREE.ConeGeometry(0.11, 0.2, 7, 1, true).translate(Math.cos(a) * 0.14, 0.45, Math.sin(a) * 0.14), color)); orb(light, 0.08, 0, 0.55, 0); break;
    case 'star': ring(5, a => leaf(0x4e9f52, a, 0.9, 0.44)); stem(0x6d8f3f, 0.3, 0, 0, 0.04); orb(accent, 0.14, 0, 0.42, 0);
      ring(5, a => put(new THREE.ConeGeometry(0.08, 0.24, 6).translate(0, 0.19, 0).rotateZ(-Math.PI / 2).rotateY(a).translate(0, 0.42, 0), color)); break;
    case 'cactus': put(new THREE.CapsuleGeometry(0.11, 0.34, 3, 8).translate(0, 0.27, 0), color);
      for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(0.065, 0.14, 3, 6).translate(s * 0.19, 0.34 + s * 0.05, 0), dark); put(new THREE.BoxGeometry(0.14, 0.08, 0.08).translate(s * 0.11, 0.25 + s * 0.05, 0), dark); }
      orb(accent, 0.075, 0, 0.56, 0); orb(accent, 0.05, 0.19, 0.5, 0); break;
    case 'crystal': for (const [x, z, h, r, lean, a, col] of [[0, 0, 0.4, 0.1, 0.05, 0, color], [0.14, 0.08, 0.22, 0.07, -0.45, 0.5, light], [-0.14, 0.05, 0.26, 0.075, 0.4, -0.3, dark], [0.02, -0.14, 0.18, 0.06, 0.5, 1.6, light]]) {
        shard(col, r, h, x, z, lean, a); tip(col, r, h, x, z, lean, a); } break;
    case 'coral': ring(4, (a, i) => { const h = 0.3 + (i % 2) * 0.14; shard(color, 0.045, h, 0, 0, 0.45, a); orb(accent, 0.075, Math.cos(a) * -h * 0.43, h * 0.92, Math.sin(a) * h * 0.43); });
      shard(dark, 0.055, 0.46, 0, 0, 0, 0); orb(accent, 0.085, 0, 0.5, 0); break;
    case 'kelp': ring(4, (a, i) => { const x = Math.cos(a) * 0.14, z = Math.sin(a) * 0.14; for (let k = 0; k < 3 + (i % 2); k++) leaf(k % 2 ? color : accent, a + k * 1.7, k % 2 ? 0.45 : -0.45, 0.28, k * 0.16, 0.07); stem(dark, 0.3, x * 0.4, z * 0.4); }); break;
    case 'shell': put(new THREE.SphereGeometry(0.27, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.17, 0), dark);
      put(new THREE.SphereGeometry(0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).rotateX(-0.85).translate(0, 0.3, -0.12), color);
      orb(accent, 0.13, 0, 0.23, 0.03); break;
    case 'flame': ring(5, a => leaf(accent, a, 0.95, 0.36));
      for (const [x, z, h, col] of [[0, 0, 0.55, color], [0.12, 0.07, 0.36, light], [-0.11, 0.05, 0.3, color], [0, -0.12, 0.34, light]] as number[][]) {
        put(new THREE.ConeGeometry(0.1, h, 6).translate(x, h / 2 + 0.1, z), col); orb(col, 0.1, x, 0.12, z, 0.8); } break;
    case 'palm': for (let k = 0; k < 3; k++) put(new THREE.CylinderGeometry(0.05, 0.065, 0.16, 6).translate(k * 0.018, 0.08 + k * 0.15, 0), 0xa9713f);
      ring(6, a => leaf(accent, a, 1.25, 0.4, 0.46, 0.08)); ring(3, a => orb(color, 0.085, 0.05 + Math.cos(a) * 0.1, 0.4, Math.sin(a) * 0.1)); break;
    case 'eye': stem(accent, 0.3, 0, 0, 0.04); ring(3, a => leaf(accent, a, 1, 0.34));
      orb(color, 0.17, 0, 0.42, 0); orb(accent, 0.085, 0, 0.45, 0.12); orb(0x141018, 0.045, 0, 0.46, 0.19);
      orb(color, 0.09, 0.18, 0.24, 0.08); orb(0x141018, 0.035, 0.19, 0.26, 0.16); break;
    case 'puff': stem(accent, 0.24); ring(3, a => leaf(accent, a, 1, 0.36));
      for (const [x, y, z, r] of [[0, 0.4, 0, 0.17], [0.16, 0.34, 0.02, 0.11], [-0.16, 0.34, 0.03, 0.12], [0.03, 0.32, 0.15, 0.1], [0.02, 0.52, -0.04, 0.11]]) orb(y > 0.45 ? light : color, r, x, y, z); break;
    case 'flower': ring(4, a => leaf(0x4e9f52, a + 0.4, 1.05, 0.36)); stem(0x5f8f4a, 0.34);
      ring(7, a => put(new THREE.SphereGeometry(1, 7, 5).scale(0.14, 0.035, 0.075).translate(0.13, 0, 0).rotateZ(0.4).rotateY(a).translate(0, 0.36, 0), color));
      orb(accent, 0.09, 0, 0.41, 0, 0.8); break;
  }
  return mergeGeometries(parts)!;
}

// ---------- characters ----------
export function person(body: number, opts: { hat?: number; hair?: number; apron?: number; hero?: boolean; skin?: number; eyes?: number } = {}) {
  const g = new THREE.Group(), legs: THREE.Object3D[] = [], arms: THREE.Object3D[] = [];
  const skin = opts.skin ?? 0xffd0a8;
  for (const s of [-1, 1]) { const l = mesh(soft(0.19, 0.3, 0.26, 0.08), 0x5a4038, s * 0.13, 0.15, 0.02); legs.push(l); g.add(l); }
  g.add(mesh(cyl(0.22, 0.37, 0.56, 14), body, 0, 0.56, 0), mesh(ball(0.23, 14), body, 0, 0.8, 0));
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.28, 0.82, 0); arm.rotation.z = s * 0.28;
    arm.add(mesh(capsule(0.07, 0.22), body, 0, -0.16, 0), mesh(ball(0.075, 8), skin, 0, -0.34, 0));
    arms.push(arm); g.add(arm);
  }
  g.add(mesh(ball(0.33, 18), skin, 0, 1.2, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(ball(0.047, 8), opts.eyes ?? 0x2b2320, s * 0.12, 1.22, 0.302, false), mesh(ball(0.016, 6), 0xffffff, s * 0.105, 1.24, 0.345, false));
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

// ---------- customers, to suit each region ----------
export function customer(kind: CustomerKind, id: number, hue: number) {
  const tone = (s: number, l: number) => new THREE.Color().setHSL(hue, s, l).getHex();
  const pickOf = <T>(list: T[]) => list[id % list.length];
  const variant = id % 3;
  const extra = (g: THREE.Group, ...o: THREE.Object3D[]) => { g.add(...o); return g; };
  const tilted = <T extends THREE.Object3D>(o: T, z: number, x = 0) => { o.rotation.z = z; o.rotation.x = x; return o; };
  const scaled = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.scale.set(x, y, z); return o; };
  switch (kind) {
    case 'villager':
      return person(tone(0.6, 0.62), variant === 0 ? { hat: 0xd9a860 } : { hair: pickOf([0x6b4226, 0xe8b85a, 0x2f2a28, 0xc9603a]), apron: variant === 1 ? 0xfff1cf : undefined });
    case 'nomad': {
      const g = person(tone(0.55, 0.6), { skin: pickOf([0xc98a5a, 0xa96a42, 0xe0a878]), apron: tone(0.3, 0.85) });
      const wrap = pickOf([0xfff4dc, 0xd94f4f, 0x2f9fa8, 0x8a5ac9]);
      extra(g, mesh(ball(0.36, 14), wrap, 0, 1.38, -0.06), mesh(torus(0.3, 0.085).clone().rotateX(Math.PI / 2 - 0.25), wrap, 0, 1.4, 0), mesh(ball(0.06, 8), 0xffd23f, 0, 1.45, 0.34, false, 0.4));
      if (variant === 0) extra(g, mesh(soft(0.6, 0.62, 0.08), wrap, 0, 0.9, -0.3));
      return g;
    }
    case 'snowfolk': {
      if (variant === 0) { // penguin on holiday
        const g = person(0x2c3550, { skin: 0x2c3550, eyes: 0x101014 });
        extra(g, scaled(mesh(ball(0.27, 14), 0xffffff, 0, 0.68, 0.14), 1, 1.35, 0.7), scaled(mesh(ball(0.24, 14), 0xffffff, 0, 1.18, 0.13), 1.05, 1, 0.85),
          mesh(cone(0.09, 0.2, 8).clone().rotateX(Math.PI / 2), 0xffa62a, 0, 1.1, 0.4), mesh(torus(0.25, 0.07).clone().rotateX(Math.PI / 2), tone(0.8, 0.6), 0, 0.93, 0));
        for (const s of [-1, 1]) extra(g, mesh(ball(0.047, 8), 0x101014, s * 0.11, 1.23, 0.34, false));
        return g;
      }
      if (variant === 1) { // snowman
        const g = person(0xf4fbff, { skin: 0xf4fbff, eyes: 0x1c1c22 });
        extra(g, mesh(ball(0.38, 14), 0xf4fbff, 0, 0.44, 0), mesh(cone(0.06, 0.26, 8).clone().rotateX(Math.PI / 2), 0xff8a2a, 0, 1.15, 0.43),
          mesh(cyl(0.24, 0.24, 0.3, 14), 0x33303c, 0, 1.6, 0), mesh(cyl(0.36, 0.36, 0.05, 14), 0x33303c, 0, 1.47, 0), mesh(torus(0.27, 0.08).clone().rotateX(Math.PI / 2), tone(0.75, 0.55), 0, 0.93, 0));
        return g;
      }
      const g = person(tone(0.7, 0.55), { apron: 0xfff1cf }); // parka with a flower garland
      extra(g, mesh(torus(0.34, 0.1), 0xffffff, 0, 1.22, 0.04), mesh(ball(0.37, 14), tone(0.7, 0.55), 0, 1.3, -0.14));
      for (let i = 0; i < 9; i++) extra(g, mesh(ball(0.065, 8), [0xff6fae, 0xffd23f, 0x7fe0a0][i % 3], Math.cos(i * 0.7) * 0.29, 0.9 - Math.max(0, Math.sin(i * 0.7)) * 0.08, Math.sin(i * 0.7) * 0.29, false));
      return g;
    }
    case 'seafolk': {
      const skin = pickOf([0x7fd8c0, 0xffa89a, 0xb8a0f0, 0x8fd0ff]);
      const g = person(tone(0.55, 0.55), { skin });
      if (variant === 0) { // fish folk
        extra(g, tilted(mesh(cone(0.16, 0.34, 6), 0xff9f43, 0, 1.6, -0.05), 0, -0.35));
        for (const s of [-1, 1]) extra(g, tilted(mesh(cone(0.11, 0.28, 5), 0xff9f43, s * 0.38, 1.2, -0.04), -s * 1.3));
      } else if (variant === 1) { // octopus
        extra(g, scaled(mesh(ball(0.4, 16), skin, 0, 1.38, -0.08), 1, 1.1, 1));
        for (let i = 0; i < 6; i++) extra(g, tilted(mesh(capsule(0.07, 0.26), skin, Math.cos(i * 1.05) * 0.34, 0.22, Math.sin(i * 1.05) * 0.3), Math.cos(i * 1.05) * 0.8, -Math.sin(i * 1.05) * 0.8));
      } else { // crab hat
        extra(g, scaled(mesh(ball(0.25, 14), 0xee5a4a, 0, 1.56, 0), 1.2, 0.6, 1));
        for (const s of [-1, 1]) extra(g, mesh(ball(0.11, 10), 0xee5a4a, s * 0.4, 1.66, 0.06), mesh(ball(0.05, 8), 0xffffff, s * 0.1, 1.75, 0.14), mesh(ball(0.025, 6), 0x101014, s * 0.1, 1.76, 0.185, false));
      }
      return g;
    }
    case 'underworld': {
      if (variant === 0) { // imp
        const g = person(0x3a2a40, { skin: pickOf([0xe0485a, 0xc0508a, 0xf06a3a]), eyes: 0xffe95a });
        for (const s of [-1, 1]) extra(g, tilted(mesh(cone(0.08, 0.3, 7), 0xf0e6cc, s * 0.2, 1.55, 0), -s * 0.45), tilted(mesh(cone(0.2, 0.42, 3), 0x5a2a4a, s * 0.38, 0.85, -0.25), s * 1.9));
        extra(g, tilted(mesh(capsule(0.035, 0.45), 0xc0405a, 0, 0.4, -0.42), 0, 1.0));
        return g;
      }
      if (variant === 1) { // skeleton
        const g = person(0x55506a, { skin: 0xf2ead4, eyes: 0x141018 });
        for (const s of [-1, 1]) extra(g, mesh(ball(0.085, 10), 0x141018, s * 0.12, 1.23, 0.26, false), mesh(ball(0.028, 6), 0x6fffb0, s * 0.12, 1.23, 0.34, false, 0.9));
        for (let i = 0; i < 3; i++) extra(g, mesh(soft(0.34 - i * 0.04, 0.05, 0.06, 0.02), 0xf2ead4, 0, 0.78 - i * 0.12, 0.27 + i * 0.03));
        return g;
      }
      const g = person(0xd8e8ff, { skin: 0xe8f4ff, eyes: 0x2a2a4a }); // ghost
      (g.userData.legs as THREE.Object3D[]).forEach(l => (l.visible = false));
      extra(g, mesh(cyl(0.3, 0.44, 0.45, 14), 0xd8e8ff, 0, 0.35, 0), mesh(torus(0.22, 0.035).clone().rotateX(Math.PI / 2), 0x8fd8ff, 0, 1.68, 0, false, 0.7));
      return g;
    }
    case 'skyfolk': {
      const g = person(pickOf([0xffffff, 0xffe0f0, 0xe0e8ff]), { skin: pickOf([0xffd0a8, 0xd9a070, 0xffe0c0]), hair: pickOf([0xffe08a, 0xf4f4ff, 0xff9ec4]) });
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) extra(g, tilted(scaled(mesh(ball(0.2, 10), 0xffffff, s * (0.38 + k * 0.1), 0.95 - k * 0.14, -0.3), 1.5, 0.45, 0.35), s * (0.5 - k * 0.25)));
      if (variant !== 2) extra(g, mesh(torus(0.23, 0.035).clone().rotateX(Math.PI / 2), 0xffd23f, 0, 1.76, -0.05, false, 0.8));
      else for (let i = 0; i < 4; i++) extra(g, mesh(ball(0.15, 10), 0xffffff, Math.cos(i * 1.6) * 0.2, 1.58, Math.sin(i * 1.6) * 0.16 - 0.08));
      return g;
    }
    case 'miner': {
      const g = person(tone(0.35, 0.45), { skin: pickOf([0xe8b08a, 0xc98a64, 0xffc8a0]) });
      const beard = pickOf([0xd8743a, 0xf0ece4, 0x5a3a28]);
      extra(g, scaled(mesh(ball(0.23, 14), beard, 0, 0.98, 0.21), 1.15, 1.2, 0.6), mesh(capsule(0.06, 0.2).clone().rotateZ(Math.PI / 2), beard, 0, 1.1, 0.33),
        mesh(ball(0.355, 16), 0xf4b62a, 0, 1.36, -0.06), mesh(cyl(0.42, 0.42, 0.06, 18), 0xf4b62a, 0, 1.38, -0.02), mesh(ball(0.09, 10), 0xfff6c0, 0, 1.53, 0.32, false, 1));
      if (variant === 0) extra(g, tilted(mesh(soft(0.07, 0.7, 0.07, 0.02), 0x8a5a36, 0.42, 0.75, -0.1), -0.4), tilted(mesh(soft(0.44, 0.09, 0.09, 0.03), 0xb8c0d0, 0.56, 1.08, -0.1), -0.4));
      g.scale.set(1.12, 0.92, 1.12);
      return g;
    }
    default: { // aliens and astronauts
      if (variant === 2) {
        const g = person(0xe8ecf6, { skin: 0xffd0a8 });
        extra(g, mesh(torus(0.34, 0.07).clone().rotateX(Math.PI / 2), tone(0.7, 0.55), 0, 0.93, 0), mesh(soft(0.42, 0.52, 0.22), 0xb8c0d4, 0, 0.7, -0.34));
        const helm = new THREE.Mesh(ball(0.46, 18), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.28, depthWrite: false }));
        helm.position.set(0, 1.23, 0.02); helm.userData.own = true;
        return extra(g, helm);
      }
      const skin = pickOf([0x8fe86a, 0x6fd8e8, 0xc89aff, 0xffa0d0]);
      const g = person(tone(0.5, 0.4), { skin, eyes: skin });
      for (const s of [-1, 1]) extra(g, tilted(scaled(mesh(ball(0.1, 10), 0x141028, s * 0.14, 1.23, 0.28, false), 0.85, 1.3, 0.6), s * 0.5),
        tilted(mesh(cyl(0.015, 0.015, 0.3, 5), skin, s * 0.15, 1.63, 0), -s * 0.4), mesh(ball(0.06, 8), 0xfff07a, s * 0.22, 1.78, 0, false, 0.9));
      if (variant === 1) extra(g, mesh(ball(0.045, 8), 0x141028, 0, 1.38, 0.31, false));
      return g;
    }
  }
}

// ---------- items ----------
const flask = geo('flask', () => new THREE.LatheGeometry([[0, -0.13], [0.13, -0.12], [0.17, -0.02], [0.12, 0.08], [0.055, 0.11], [0.055, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 12));
export function tonic(color: number) {
  const g = new THREE.Group();
  g.add(mesh(flask, color, 0, 0, 0, false, 0.18), mesh(cyl(0.06, 0.06, 0.07, 8), 0x9a6436, 0, 0.19, 0, false));
  return g;
}
export function coin() {
  const g = mesh(cyl(0.2, 0.2, 0.065, 16), 0xffc62e, 0, 0, 0, false, 0.2);
  g.add(mesh(cyl(0.12, 0.12, 0.07, 14), 0xffe37a, 0, 0.002, 0, false, 0.2));
  return g;
}

// ---------- stations ----------
export function cauldron(color: number) {
  const g = new THREE.Group(), still = new THREE.Group();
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
