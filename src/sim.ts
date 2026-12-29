// Pure game rules: no DOM, no rendering, so it can be tested headless.
import { CONFIG as C, CROPS, MAP, pickupPoint, type Crop, type Rect, type UpgradeId } from './config';

export type Plant = { x: number; z: number; crop: Crop; regrow: number };
export type Customer = { id: number; x: number; z: number; crop: Crop; want: number; got: number; served: boolean; wait: number; hue: number };
export type Actor = { x: number; z: number; dx: number; dz: number; moving: boolean };
type P = { x: number; z: number };
export type Ev =
  | { type: 'cut'; plant: Plant }
  | { type: 'swing'; x: number; z: number; r: number; n: number; crop: Crop; player: boolean }
  | { type: 'fly'; item: Crop | 'coin'; from: P; to: P; fromY: number; toY: number }
  | { type: 'sound'; name: 'cut' | 'pick' | 'drop' | 'coin' | 'pay' | 'unlock' | 'serve' }
  | { type: 'unlock'; id: string; x: number; z: number };

const zero = () => ({ green: 0, red: 0, gold: 0 });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);

export function makeState() {
  const plants: Plant[] = [];
  for (const crop of CROPS) {
    const f = MAP.fields[crop], s = C.plants.spacing;
    for (let x = f.x0 + s / 2 + 0.15; x < f.x1 - 0.2; x += s)
      for (let z = f.z0 + s / 2 + 0.15; z < f.z1 - 0.2; z += s) plants.push({ x, z, crop, regrow: 0 });
  }
  return {
    time: 0, coins: 0, tray: 0,
    player: { x: 0, z: 0.4, dx: 0, dz: -1, moving: false } as Actor,
    carry: zero(), rack: zero(), out: zero(), crates: zero(), brewT: zero(),
    unlocked: [] as string[], paid: {} as Record<string, number>,
    levels: { speed: 0, cut: 0, carry: 0, brew: 0 } as Record<UpgradeId, number>,
    served: 0, delivered: false,
    plants,
    customers: [] as Customer[], nextId: 1,
    hand: null as null | (Actor & { t: number }),
    harvester: null as null | (Actor & { dir: number }),
    porter: null as null | (Actor & { load: Record<Crop, number>; job: 'fetch' | 'bring'; crop: Crop; t: number }),
    timers: { swing: 0, xfer: 0, spawn: 0, take: 0, pad: 0, tray: 0, dwell: 0 },
    events: [] as Ev[],
  };
}
export type State = ReturnType<typeof makeState>;

export const has = (s: State, id: string) => s.unlocked.includes(id);
export const cropOpen = (s: State, c: Crop) => c === 'green' || has(s, c === 'red' ? 'pepper' : 'garlic');
export const carried = (s: State) => s.carry.green + s.carry.red + s.carry.gold;
export const carryLimit = (s: State) => C.player.carryLimit + s.levels.carry * C.upgrades.list[2].step;
export const cutRadius = (s: State) => C.player.cutRadius + s.levels.cut * C.upgrades.list[1].step;
export const moveSpeed = (s: State) => C.player.speed * (1 + s.levels.speed * C.upgrades.list[0].step);
export const brewTime = (s: State) => C.brew.time / (1 + s.levels.brew * C.upgrades.list[3].step);
export const upgradeCost = (level: number) => Math.round(C.upgrades.base * C.upgrades.growth ** level);

export type Pad = { key: string; x: number; z: number; cost: number; paid: number; icon: string; name: string; level?: number };
export function activePads(s: State): Pad[] {
  const next = C.unlocks.find(u => !has(s, u.id));
  const pads: Pad[] = [];
  if (next) pads.push({ key: next.id, ...MAP.unlockPad, cost: next.cost, paid: s.paid[next.id] ?? 0, icon: next.icon, name: next.name });
  else for (const u of C.upgrades.list) {
    const id = u.id as UpgradeId, level = s.levels[id];
    if (level >= C.upgrades.maxLevel) continue;
    pads.push({ key: 'up:' + id, ...MAP.upgradePads[id], cost: upgradeCost(level), paid: s.paid['up:' + id] ?? 0, icon: u.icon, name: u.name, level });
  }
  return pads;
}

// Solid rectangles: fences (with a gate gap on the lower side), counter, cauldrons.
export function solids(s: State): Rect[] {
  const out: Rect[] = [];
  const t = 0.15;
  for (const c of CROPS) {
    const f = MAP.fields[c], mid = (f.x0 + f.x1) / 2, g = MAP.gateHalf;
    out.push({ x0: f.x0 - t, x1: f.x1 + t, z0: f.z0 - t, z1: f.z0 + t });
    out.push({ x0: f.x0 - t, x1: f.x0 + t, z0: f.z0, z1: f.z1 });
    out.push({ x0: f.x1 - t, x1: f.x1 + t, z0: f.z0, z1: f.z1 });
    out.push({ x0: f.x0 - t, x1: mid - g, z0: f.z1 - t, z1: f.z1 + t });
    out.push({ x0: mid + g, x1: f.x1 + t, z0: f.z1 - t, z1: f.z1 + t });
    if (!cropOpen(s, c)) out.push({ x0: mid - g, x1: mid + g, z0: f.z1 - t, z1: f.z1 + t });
    if (cropOpen(s, c)) { const k = MAP.cauldron[c]; out.push({ x0: k.x - 0.8, x1: k.x + 0.8, z0: k.z - 0.7, z1: k.z + 0.7 }); }
  }
  const k = MAP.counter;
  out.push({ x0: k.x - k.halfW, x1: k.x + k.halfW, z0: k.z - k.halfD, z1: k.z + k.halfD });
  return out;
}

export function collide(p: P, r: number, rects: Rect[]) {
  for (const q of rects) {
    const cx = Math.max(q.x0, Math.min(p.x, q.x1)), cz = Math.max(q.z0, Math.min(p.z, q.z1));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-6) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
    else { // centre is inside: leave by the nearest side
      const m = [p.x - q.x0, q.x1 - p.x, p.z - q.z0, q.z1 - p.z], i = m.indexOf(Math.min(...m));
      if (i === 0) p.x = q.x0 - r; else if (i === 1) p.x = q.x1 + r; else if (i === 2) p.z = q.z0 - r; else p.z = q.z1 + r;
    }
  }
  const b = MAP.bounds;
  p.x = Math.max(b.x0, Math.min(b.x1, p.x)); p.z = Math.max(b.z0, Math.min(b.z1, p.z));
}

function moveTo(a: Actor, to: P, speed: number, dt: number) {
  const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.08) { a.moving = false; return true; }
  const step = Math.min(d, speed * dt);
  a.x += (dx / d) * step; a.z += (dz / d) * step; a.dx = dx / d; a.dz = dz / d; a.moving = true;
  return false;
}

function cutWhere(s: State, hit: (p: Plant) => boolean, cx: number, cz: number, r: number, player: boolean) {
  let n = 0, crop: Crop = 'green';
  for (const p of s.plants) {
    if (p.regrow > 0 || !cropOpen(s, p.crop) || !hit(p)) continue;
    p.regrow = C.plants.regrow; n++; crop = p.crop;
    s.rack[p.crop] = Math.min(C.brew.rackCap, s.rack[p.crop] + C.plants.yield);
    s.events.push({ type: 'cut', plant: p });
  }
  if (n) {
    s.events.push({ type: 'swing', x: cx, z: cz, r, n: n * C.plants.yield, crop, player });
    if (player) s.events.push({ type: 'sound', name: 'cut' });
  }
  return n;
}

export function step(s: State, input: { x: number; y: number }, dt: number) {
  s.time += dt;
  const T = s.timers, p = s.player;
  for (const k of ['swing', 'xfer', 'spawn', 'take', 'pad', 'tray'] as const) T[k] -= dt;
  for (const pl of s.plants) if (pl.regrow > 0) pl.regrow = Math.max(0, pl.regrow - dt);

  // --- player movement
  let mag = Math.hypot(input.x, input.y);
  p.moving = mag > 0.08;
  if (p.moving) {
    const ix = input.x / mag, iz = input.y / mag; mag = Math.min(1, mag);
    const v = moveSpeed(s) * mag * dt, rects = solids(s);
    for (let i = 0; i < 3; i++) { p.x += (ix * v) / 3; p.z += (iz * v) / 3; collide(p, C.player.radius, rects); }
    p.dx = ix; p.dz = iz;
  }
  T.dwell = mag < 0.25 ? T.dwell + dt : 0;

  // --- harvest
  if (T.swing <= 0) {
    const r = cutRadius(s);
    if (cutWhere(s, pl => dist(pl, p) < r, p.x, p.z, r, true)) T.swing = C.player.swingEvery;
  }

  // --- brew
  for (const c of CROPS) {
    if (s.rack[c] >= C.brew.herbsPer && s.out[c] < C.brew.outputCap) {
      s.brewT[c] += dt;
      if (s.brewT[c] >= brewTime(s)) { s.brewT[c] = 0; s.rack[c] -= C.brew.herbsPer; s.out[c]++; }
    } else s.brewT[c] = 0;
  }

  // --- pick up tonics
  if (T.xfer <= 0) for (const c of CROPS) {
    if (cropOpen(s, c) && s.out[c] > 0 && carried(s) < carryLimit(s) && dist(p, pickupPoint(c)) < 1.2) {
      s.out[c]--; s.carry[c]++; T.xfer = C.transfer.tonicEvery;
      s.events.push({ type: 'fly', item: c, from: MAP.cauldron[c], to: p, fromY: 1.2, toY: 1.5 }, { type: 'sound', name: 'pick' });
      break;
    }
  }
  // --- deliver to counter crates
  if (T.xfer <= 0 && dist(p, MAP.deposit) < 1.6) for (const c of CROPS) {
    if (s.carry[c] > 0 && s.crates[c] < C.queue.crateCap) {
      s.carry[c]--; s.crates[c]++; s.delivered = true; T.xfer = C.transfer.tonicEvery;
      s.events.push({ type: 'fly', item: c, from: p, to: MAP.counter, fromY: 1.8, toY: 1.1 }, { type: 'sound', name: 'drop' });
      break;
    }
  }

  stepCustomers(s, dt);

  // --- collect coins
  if (s.tray > 0 && T.tray <= 0 && dist(p, MAP.tray) < 1.5) {
    const n = Math.min(s.tray, Math.max(2, Math.ceil(s.tray / 10)));
    s.tray -= n; s.coins += n; T.tray = 0.05;
    s.events.push({ type: 'fly', item: 'coin', from: MAP.tray, to: p, fromY: 0.4, toY: 1.6 }, { type: 'sound', name: 'coin' });
  }

  stepPads(s);
  stepHelpers(s, dt);
}

function stepCustomers(s: State, dt: number) {
  const q = C.queue, waiting = s.customers.filter(c => !c.served);
  if (waiting.length < q.max && s.timers.spawn <= 0) {
    const open = CROPS.filter(c => cropOpen(s, c));
    // Green stays the most common order.
    const crop = Math.random() < 0.5 ? 'green' : open[Math.floor(Math.random() * open.length)];
    const want = q.minOrder + Math.floor(Math.random() * (q.maxOrder - q.minOrder + 1));
    s.customers.push({ id: s.nextId++, x: MAP.queueStart.x, z: MAP.bounds.z1, crop, want, got: 0, served: false, wait: 0, hue: Math.random() });
    s.timers.spawn = q.spawnEvery;
  }
  let i = 0;
  for (const c of s.customers) {
    if (c.served) {
      // Step below the queue line, then walk off to the right.
      if (c.z < MAP.queueStart.z + 0.9 && c.x < 1) c.z += 3 * dt; else c.x += 3 * dt;
      continue;
    }
    const tz = MAP.queueStart.z + i * 1.25;
    c.z = Math.max(tz, c.z - 4 * dt);
    if (i === 0 && c.z - tz < 0.05) {
      if (s.crates[c.crop] > 0) {
        if (s.timers.take <= 0) {
          s.crates[c.crop]--; c.got++; s.timers.take = q.takeEvery;
          s.events.push({ type: 'fly', item: c.crop, from: MAP.counter, to: c, fromY: 1.1, toY: 1.2 });
        }
      } else {
        c.wait += dt;
        const other = CROPS.find(k => s.crates[k] > 0);
        // Never let one order block the line forever.
        if (c.wait > q.changeMindAfter && other && c.got === 0) { c.crop = other; c.wait = 0; }
      }
      if (c.got >= c.want) {
        c.served = true; s.served++;
        const value = c.want * C.price[c.crop];
        if (has(s, 'cashier')) s.coins += value; else s.tray += value;
        s.events.push({ type: 'fly', item: 'coin', from: c, to: has(s, 'cashier') ? s.player : MAP.tray, fromY: 1.2, toY: 0.5 }, { type: 'sound', name: 'serve' });
      }
    }
    i++;
  }
  s.customers = s.customers.filter(c => c.x < MAP.bounds.x1);
}

function stepPads(s: State) {
  const p = s.player;
  if (s.timers.dwell < C.transfer.dwell || s.coins <= 0 || s.timers.pad > 0) return;
  const pad = activePads(s).find(d => dist(p, d) < 1.05);
  if (!pad) return;
  const tick = 0.05, rate = Math.max(C.transfer.padRate, pad.cost / C.transfer.padSeconds);
  const n = Math.min(s.coins, pad.cost - pad.paid, Math.max(1, Math.round(rate * tick)));
  s.coins -= n; s.paid[pad.key] = pad.paid + n; s.timers.pad = tick;
  s.events.push({ type: 'fly', item: 'coin', from: p, to: pad, fromY: 1.6, toY: 0.1 }, { type: 'sound', name: 'pay' });
  if (s.paid[pad.key] >= pad.cost) {
    delete s.paid[pad.key];
    if (pad.key.startsWith('up:')) s.levels[pad.key.slice(3) as UpgradeId]++;
    else s.unlocked.push(pad.key);
    s.timers.dwell = -0.8; // brief pause before the next pad starts draining
    s.events.push({ type: 'unlock', id: pad.key, x: pad.x, z: pad.z }, { type: 'sound', name: 'unlock' });
    spawnHelpers(s);
  }
}

export function spawnHelpers(s: State) {
  const f = MAP.fields.green;
  if (has(s, 'hand') && !s.hand) s.hand = { x: f.x0 + 1, z: f.z1 - 1, dx: 1, dz: 0, moving: false, t: 0 };
  if (has(s, 'harvester') && !s.harvester) s.harvester = { x: f.x0 + 1, z: f.z0 + C.harvester.halfWidth, dx: 1, dz: 0, moving: true, dir: 1 };
  if (has(s, 'porter') && !s.porter) s.porter = { x: -2, z: 0, dx: 0, dz: 1, moving: false, load: zero(), job: 'fetch', crop: 'green', t: 0 };
}

function stepHelpers(s: State, dt: number) {
  const f = MAP.fields.green, full = s.rack.green >= C.brew.rackCap;
  const h = s.hand;
  if (h) {
    h.t -= dt;
    let best: Plant | null = null, bd = 1e9;
    for (const pl of s.plants) if (pl.crop === 'green' && pl.regrow <= 0) { const d = dist(pl, h); if (d < bd) { bd = d; best = pl; } }
    if (!best || full) h.moving = false;
    else {
      if (bd > 0.4) moveTo(h, best, C.hand.speed, dt);
      if (bd < C.hand.cutRadius && h.t <= 0) { cutWhere(s, pl => pl.crop === 'green' && dist(pl, h) < C.hand.cutRadius, h.x, h.z, C.hand.cutRadius, false); h.t = C.hand.swingEvery; }
    }
  }
  const m = s.harvester;
  if (m) {
    const w = C.harvester.halfWidth;
    m.moving = !full;
    if (!full) {
      m.x += m.dir * C.harvester.speed * dt; m.dx = m.dir;
      if (m.x > f.x1 - 1 || m.x < f.x0 + 1) {
        m.x = Math.max(f.x0 + 1, Math.min(f.x1 - 1, m.x)); m.dir *= -1; m.z += w * 2;
        if (m.z > f.z1 - 0.4) m.z = f.z0 + w;
      }
      cutWhere(s, pl => pl.crop === 'green' && Math.abs(pl.z - m.z) < w && Math.abs(pl.x - m.x) < 0.8, m.x, m.z, w, false);
    }
  }
  const r = s.porter;
  if (r) {
    r.t -= dt;
    const load = r.load.green + r.load.red + r.load.gold;
    if (r.job === 'fetch') {
      // Serve the crop the front customer is waiting on first.
      const front = s.customers.find(c => !c.served);
      const open = CROPS.filter(c => cropOpen(s, c) && s.out[c] > 0 && s.crates[c] < C.queue.crateCap);
      if (load === 0) r.crop = front && open.includes(front.crop) && s.crates[front.crop] === 0 ? front.crop
        : open.sort((a, b) => s.crates[a] - s.crates[b])[0] ?? 'green';
      if (moveTo(r, pickupPoint(r.crop), C.porter.speed, dt)) {
        if (s.out[r.crop] > 0 && load < C.porter.load) { if (r.t <= 0) { s.out[r.crop]--; r.load[r.crop]++; r.t = C.transfer.tonicEvery; } }
        else if (load > 0) r.job = 'bring';
      }
    } else if (moveTo(r, { x: MAP.deposit.x - 1.4, z: MAP.deposit.z }, C.porter.speed, dt) && r.t <= 0) {
      const c = CROPS.find(k => r.load[k] > 0 && s.crates[k] < C.queue.crateCap);
      if (c) { r.load[c]--; s.crates[c]++; s.delivered = true; r.t = C.transfer.tonicEvery; s.events.push({ type: 'fly', item: c, from: r, to: MAP.counter, fromY: 1.4, toY: 1.1 }); }
      else if (load === 0) r.job = 'fetch';
    }
  }
}

// --- save / load
const KEYS = ['time', 'coins', 'tray', 'carry', 'rack', 'out', 'crates', 'unlocked', 'paid', 'levels', 'served', 'delivered'] as const;
export const serialize = (s: State) => JSON.stringify({ v: 1, ...Object.fromEntries(KEYS.map(k => [k, s[k]])), porterLoad: s.porter?.load, px: s.player.x, pz: s.player.z });
export function deserialize(text: string | null): State {
  const s = makeState();
  if (!text) return s;
  try {
    const d = JSON.parse(text);
    if (d.v !== 1) return s;
    for (const k of KEYS) if (d[k] !== undefined) (s as any)[k] = d[k];
    // Whatever the porter was holding goes back onto the counter.
    if (d.porterLoad) for (const c of CROPS) s.crates[c] += d.porterLoad[c] ?? 0;
    if (Number.isFinite(d.px) && Number.isFinite(d.pz)) { s.player.x = d.px; s.player.z = d.pz; }
    spawnHelpers(s);
  } catch { return makeState(); }
  return s;
}
