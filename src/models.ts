// All art is built from simple shapes in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Crop } from './config';

export const TONIC_COLOR: Record<Crop, number> = { green: 0x57d98a, red: 0xe8545a, gold: 0xf0cf52 };
const mats = new Map<number, THREE.MeshLambertMaterial>();
export const mat = (color: number) => mats.get(color) ?? mats.set(color, new THREE.MeshLambertMaterial({ color })).get(color)!;
export function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = shadow; return m;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const ball = (r: number, d = 10) => new THREE.SphereGeometry(r, d, Math.max(6, d - 2));
export const cyl = (a: number, b: number, h: number, s = 10) => new THREE.CylinderGeometry(a, b, h, s);
export const cone = (r: number, h: number, s = 10) => new THREE.ConeGeometry(r, h, s);

function paint(g: THREE.BufferGeometry, color: number) {
  const geo = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
export function plantGeometry(crop: Crop) {
  const parts: THREE.BufferGeometry[] = [];
  const leaf = (color: number, ang: number, tilt: number, len: number, y: number) =>
    parts.push(paint(cone(0.11, len, 5).translate(0, len / 2, 0).rotateZ(tilt).rotateY(ang).translate(0, y, 0), color));
  if (crop === 'green') {
    for (let i = 0; i < 5; i++) leaf(i % 2 ? 0x4fae4a : 0x6cc85a, i * 1.26, 0.55, 0.55, 0);
    leaf(0x8ada6a, 0, 0, 0.6, 0);
  } else if (crop === 'red') {
    parts.push(paint(ball(0.24, 7).translate(0, 0.26, 0), 0x3f8f45));
    for (let i = 0; i < 4; i++) parts.push(paint(cone(0.07, 0.26, 6).rotateX(Math.PI).translate(Math.cos(i * 1.6) * 0.23, 0.26, Math.sin(i * 1.6) * 0.23), 0xe0393f));
  } else {
    parts.push(paint(ball(0.19, 8).translate(0, 0.16, 0), 0xf4eedc));
    for (let i = 0; i < 3; i++) leaf(0x9bbf5e, i * 2.1, 0.25, 0.5, 0.25);
  }
  return mergeGeometries(parts.map(p => { p.deleteAttribute('uv'); return p; }))!;
}

export function person(body: number, opts: { hat?: number; hair?: number; apron?: number; hero?: boolean } = {}) {
  const g = new THREE.Group(), legs: THREE.Mesh[] = [];
  for (const s of [-1, 1]) { const l = mesh(box(0.17, 0.32, 0.19), 0x4a3a33, s * 0.13, 0.16, 0); legs.push(l); g.add(l); }
  g.add(mesh(cyl(0.24, 0.36, 0.62), body, 0, 0.62, 0));
  g.add(mesh(ball(0.29, 12), 0xf3c9a0, 0, 1.17, 0));
  for (const s of [-1, 1]) g.add(mesh(ball(0.035, 6), 0x2b2b2b, s * 0.1, 1.19, 0.27, false));
  if (opts.apron) g.add(mesh(box(0.3, 0.34, 0.06), opts.apron, 0, 0.55, 0.3));
  if (opts.hair !== undefined) g.add(mesh(ball(0.3, 10), opts.hair, 0, 1.26, -0.07));
  if (opts.hat !== undefined) {
    g.add(mesh(cyl(0.48, 0.48, 0.05, 16), opts.hat, 0, 1.38, 0));
    g.add(mesh(cyl(0.2, 0.27, 0.22, 14), opts.hat, 0, 1.5, 0));
    if (opts.hero) { g.add(mesh(cyl(0.275, 0.275, 0.07, 14), 0xf0cf52, 0, 1.44, 0)); const f = mesh(cone(0.07, 0.4, 6), 0xbfe8ff, 0.24, 1.68, -0.05); f.rotation.z = -0.5; g.add(f); }
  }
  g.userData.legs = legs;
  return g;
}

const bottleBody = cyl(0.15, 0.17, 0.2, 8), bottleNeck = cyl(0.06, 0.06, 0.08, 6), coinGeo = cyl(0.19, 0.19, 0.07, 12);
export function tonic(crop: Crop) {
  const g = new THREE.Group();
  g.add(mesh(bottleBody, TONIC_COLOR[crop], 0, 0, 0, false), mesh(bottleNeck, 0x8a5a36, 0, 0.14, 0, false));
  return g;
}
export const coin = () => mesh(coinGeo, 0xffc933, 0, 0, 0, false);

export function cauldron(crop: Crop) {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.95, 1.05, 0.18, 14), 0x7d746a, 0, 0.09, 0));
  g.add(mesh(cyl(0.8, 0.55, 0.85, 14), 0x34343f, 0, 0.65, 0));
  const rim = mesh(new THREE.TorusGeometry(0.78, 0.09, 8, 20), 0x4a4a58, 0, 1.08, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
  g.add(mesh(cyl(0.72, 0.72, 0.04, 16), TONIC_COLOR[crop], 0, 1.06, 0, false));
  const bubbles = [0, 1, 2, 3].map(() => mesh(ball(0.1, 6), TONIC_COLOR[crop], 0, 1.1, 0, false));
  g.add(...bubbles); g.userData.bubbles = bubbles;
  g.add(mesh(box(1.1, 0.12, 0.8), 0x9a6b43, -1.5, 0.5, 0), mesh(box(0.1, 0.5, 0.7), 0x7a5233, -1.95, 0.25, 0), mesh(box(0.1, 0.5, 0.7), 0x7a5233, -1.05, 0.25, 0));
  g.add(mesh(box(1.1, 0.1, 0.9), 0x9a6b43, 1.45, 0.3, 0));
  return g;
}

export function harvester() {
  const g = new THREE.Group();
  g.add(mesh(box(0.9, 0.5, 1.0), 0xd9713c, -0.2, 0.55, 0), mesh(box(0.5, 0.4, 0.7), 0xf4d9a0, -0.4, 1.0, 0));
  const reel = new THREE.Group(); reel.position.set(0.6, 0.45, 0);
  for (let i = 0; i < 4; i++) { const b = mesh(box(0.08, 0.08, 2.5), 0xc9ced6, Math.cos(i * 1.57) * 0.28, Math.sin(i * 1.57) * 0.28, 0); reel.add(b); }
  const axle = mesh(cyl(0.09, 0.09, 2.6), 0x666b73); axle.rotation.x = Math.PI / 2; reel.add(axle);
  g.add(reel); g.userData.reel = reel;
  for (const s of [-1, 1]) { const w = mesh(cyl(0.32, 0.32, 0.2, 12), 0x333333, -0.35, 0.32, s * 0.62); w.rotation.x = Math.PI / 2; g.add(w); }
  return g;
}

export function textPlane(w: number, h: number, pxPerUnit = 96) {
  const canvas = document.createElement('canvas');
  canvas.width = w * pxPerUnit; canvas.height = h * pxPerUnit;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  plane.rotation.x = -Math.PI / 2;
  return { plane, texture, ctx: canvas.getContext('2d')!, canvas };
}
