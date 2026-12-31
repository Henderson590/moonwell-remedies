// Pure game rules: no DOM, no rendering, so it can be tested headless.
import { CONFIG as C, CROPS, FIELDS, MAP, perCrop, pickupPoint, type Crop, type Rect, type UpgradeId } from './config';
import { REGIONS, fieldsOf, regionById } from './regions';

export type Plant = { x: number; z: number; crop: Crop; regrow: number };
export type Customer = { id: number; x: number; z: number; crop: Crop; want: number; got: number; served: boolean; wait: number; hue: number };
export type Actor = { x: number; z: number; dx: number; dz: number; moving: boolean };
type P = { x: number; z: number };
export type Hand = Actor & { t: number; target: Plant | null };
export type Harvester = Actor & { dir: number };
export type Porter = Actor & { load: Record<Crop, number>; job: 'fetch' | 'bring'; crop: Crop; t: number; path: P[] };
export type Ev =
  | { type: 'cut'; plant: Plant }
  | { type: 'swing'; x: number; z: number; r: number; n: number; crop: Crop; player: boolean }
  | { type: 'fly'; item: Crop | 'coin'; from: P; to: P; fromY: number; toY: number }
  | { type: 'sound'; name: 'cut' | 'pick' | 'drop' | 'coin' | 'pay' | 'unlock' | 'serve' }
  | { type: 'unlock'; id: string; x: number; z: number };

const zero = () => perCrop(() => 0);
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);

// Everything that belongs to one region. Coins and upgrades are shared by all of them.
const REGION_KEYS = ['tray', 'carry', 'rack', 'out', 'crates', 'unlocked', 'paid', 'served', 'delivered'] as const;
export type RegionSave = Partial<{ tray: number; carry: Record<Crop, number>; rack: Record<Crop, number>; out: Record<Crop, number>; crates: Record<Crop, number>; unlocked: string[]; paid: Record<string, number>; served: number; delivered: boolean }>;

export function makeState(region = 'meadow') {
  const plants = perCrop<Plant[]>(crop => {
    const f = MAP.fields[crop], s = C.plants.spacing, list: Plant[] = [];
    for (let x = f.x0 + s / 2 + 0.1; x < f.x1 - 0.2; x += s)
      for (let z = f.z0 + s / 2 + 0.1; z < f.z1 - 0.2; z += s) list.push({ x, z, crop, regrow: 0 });
    return list;
  });
  return {
    region, owned: ['meadow'] as string[], away: {} as Record<string, RegionSave>, awayBank: 0,
    time: 0, coins: 0, tray: 0,
    player: { x: 0, z: 0.4, dx: 0, dz: -1, moving: false } as Actor,
    carry: zero(), rack: zero(), out: zero(), crates: zero(), brewT: zero(),
    unlocked: [] as string[], paid: {} as Record<string, number>,
    levels: { pspeed: 0, pload: 0, buyers: 0, grow: 0, speed: 0, cut: 0, carry: 0, brew: 0, profit: 0 } as Record<UpgradeId, number>,
    served: 0, delivered: false,
    plants,
    customers: [] as Customer[], nextId: 1,
    hands: {} as Partial<Record<Crop, Hand>>,
    harvesters: {} as Partial<Record<Crop, Harvester>>,
    porters: {} as Partial<Record<Crop, Porter>>,
    timers: { swing: 0, xfer: 0, spawn: 0, pad: 0, tray: 0, take: 0, dwell: 0 },
    events: [] as Ev[],
  };
}
export type State = ReturnType<typeof makeState>;

export const has = (s: State, id: string) => s.unlocked.includes(id);
export const cropOpen = (s: State, c: Crop) => c === 'green' || has(s, 'field:' + c);
export const openCrops = (s: State) => CROPS.filter(c => cropOpen(s, c));
export const carried = (s: State) => CROPS.reduce((n, c) => n + s.carry[c], 0);
const step_ = (id: UpgradeId) => C.upgrades.list.find(u => u.id === id)!.step;
export const carryLimit = (s: State) => C.player.carryLimit + s.levels.carry * step_('carry');
export const cutRadius = (s: State) => C.player.cutRadius + s.levels.cut * step_('cut');
export const moveSpeed = (s: State) => C.player.speed * (1 + s.levels.speed * step_('speed'));
export const brewTime = (s: State) => C.brew.time / (1 + s.levels.brew * step_('brew'));
export const info = (s: State, c: Crop) => fieldsOf(s.region)[c];
export const price = (s: State, c: Crop) => Math.round(info(s, c).price * (1 + s.levels.profit * step_('profit')));
// How fast customers arrive, step up and load their baskets.
export const buyerPace = (s: State) => 1 + s.levels.buyers * step_('buyers');
export const growRate = (s: State) => 1 + s.levels.grow * step_('grow');
export const upgradeCost = (level: number) => {
  const u = C.upgrades;
  return Math.round(u.base * u.growth ** Math.min(level, u.softAfter) * u.softGrowth ** Math.max(0, level - u.softAfter));
};
// The player's Speed and Carry upgrades help porters too; the porter upgrades stack on top.
export const porterLoad = (s: State) => C.porter.load + s.levels.carry * C.porter.loadPerCarry + s.levels.pload * step_('pload');
export const porterSpeed = (s: State) => C.porter.speed * (1 + s.levels.speed * step_('speed') + s.levels.pspeed * step_('pspeed'));
// Crates deepen with porter carry, so a big delivery has somewhere to go.
export const crateCap = (s: State) => C.queue.crateCap + s.levels.pload * step_('pload');

export type Pad = { key: string; x: number; z: number; cost: number; paid: number; icon: string; name: string; level?: number };
export function activePads(s: State): Pad[] {
  const pads: Pad[] = [];
  const add = (key: string, at: P, cost: number, icon: string, name: string, level?: number) =>
    pads.push({ key, x: at.x, z: at.z, cost, paid: s.paid[key] ?? 0, icon, name, level });
  const nextField = CROPS.find(c => !cropOpen(s, c));
  for (const c of CROPS) {
    const f = info(s, c), at = MAP.fieldPad[c];
    if (c === nextField) add('field:' + c, at, f.gate, f.icon, f.name + ' field');
    if (!cropOpen(s, c)) continue;
    if (!has(s, 'hand:' + c)) add('hand:' + c, at, f.hand, '🧑‍🌾', f.name + ' hand');
    else if (!has(s, 'harv:' + c)) add('harv:' + c, at, f.harvester, '🚜', 'Harvester');
    else if (!has(s, 'porter:' + c)) add('porter:' + c, at, f.porter, '🧺', f.name + ' porter');
  }
  // Shop staff appear one at a time once the first field hand is hired.
  if (has(s, 'hand:green')) {
    const b = C.business.find(u => !has(s, u.id));
    if (b) add(b.id, b, b.cost, b.icon, b.name);
  }
  const hasPorter = CROPS.some(c => has(s, 'porter:' + c));
  for (const u of C.upgrades.list) {
    const id = u.id as UpgradeId, level = s.levels[id];
    // Porter upgrades need a porter; the rest open with the first harvester.
    const ready = id === 'pspeed' || id === 'pload' ? hasPorter : has(s, 'harv:green');
    if (ready && level < C.upgrades.maxLevel) add('up:' + id, u, upgradeCost(level), u.icon, u.name, level);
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

function cutWhere(s: State, crop: Crop, hit: (p: Plant) => boolean, cx: number, cz: number, r: number, player: boolean) {
  let n = 0;
  for (const p of s.plants[crop]) {
    if (p.regrow > 0 || !hit(p)) continue;
    p.regrow = C.plants.regrow; n++;
    s.events.push({ type: 'cut', plant: p });
  }
  if (n) {
    s.rack[crop] = Math.min(C.brew.rackCap, s.rack[crop] + n * C.plants.yield);
    s.events.push({ type: 'swing', x: cx, z: cz, r, n: n * C.plants.yield, crop, player });
    if (player) s.events.push({ type: 'sound', name: 'cut' });
  }
  return n;
}

const near = (p: P, f: Rect, r: number) => p.x > f.x0 - r && p.x < f.x1 + r && p.z > f.z0 - r && p.z < f.z1 + r;

export function step(s: State, input: { x: number; y: number }, dt: number) {
  s.time += dt;
  const T = s.timers, p = s.player;
  for (const k of ['swing', 'xfer', 'spawn', 'take', 'pad', 'tray'] as const) T[k] -= dt;
  const grown = dt * growRate(s);
  for (const c of CROPS) for (const pl of s.plants[c]) if (pl.regrow > 0) pl.regrow = Math.max(0, pl.regrow - grown);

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
    for (const c of CROPS) {
      if (!cropOpen(s, c) || !near(p, MAP.fields[c], r)) continue;
      if (cutWhere(s, c, pl => dist(pl, p) < r, p.x, p.z, r, true)) T.swing = C.player.swingEvery;
    }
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
  const D = MAP.deposit;
  if (T.xfer <= 0 && Math.abs(p.x - D.x) < D.halfW && Math.abs(p.z - D.z) < D.halfD) for (const c of CROPS) {
    if (s.carry[c] > 0 && s.crates[c] < crateCap(s)) {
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
  stepAway(s, dt);
}

const stocked = (s: State) => CROPS.filter(c => s.crates[c] > 0);
const pickOne = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function stepCustomers(s: State, dt: number) {
  const q = C.queue, pace = buyerPace(s), waiting = s.customers.filter(c => !c.served);
  if (waiting.length < q.max && s.timers.spawn <= 0) {
    const open = openCrops(s), have = stocked(s);
    // Mostly ask for what is on the counter, sometimes for something that needs fetching.
    const crop = have.length && Math.random() < 0.7 ? pickOne(have) : pickOne(open);
    // Every field opened makes the village hungrier.
    const min = q.minOrder + (open.length - 1) * q.minPerField, max = q.maxOrder + (open.length - 1) * q.maxPerField;
    const want = min + Math.floor(Math.random() * (max - min + 1));
    s.customers.push({ id: s.nextId++, x: MAP.queueStart.x, z: MAP.bounds.z1, crop, want, got: 0, served: false, wait: 0, hue: Math.random() });
    s.timers.spawn = q.spawnEvery / pace;
  }
  let i = 0;
  for (const c of s.customers) {
    if (c.served) {
      // Step below the queue line, then walk off to the right.
      if (c.z < MAP.queueStart.z + 0.9 && c.x < 1) c.z += 3.5 * pace * dt; else c.x += 3.5 * pace * dt;
      continue;
    }
    const tz = MAP.queueStart.z + i * 1.2;
    c.z = Math.max(tz, c.z - 4.5 * pace * dt);
    if (i === 0 && c.z - tz < 0.05) {
      if (s.crates[c.crop] > 0) {
        if (s.timers.take <= 0) {
          const n = Math.min(Math.round(pace), s.crates[c.crop], c.want - c.got);
          s.crates[c.crop] -= n; c.got += n; s.timers.take = q.takeEvery;
          s.events.push({ type: 'fly', item: c.crop, from: { x: crateX(c.crop), z: MAP.counter.z }, to: c, fromY: 1.3, toY: 1.2 });
        }
      } else {
        c.wait += dt;
        const other = stocked(s).sort((a, b) => s.crates[b] - s.crates[a])[0];
        // Never let one order block the line forever.
        if (c.wait > q.changeMindAfter && other) { c.want = Math.max(1, c.want - c.got); c.got = 0; c.crop = other; c.wait = 0; }
      }
      if (c.got >= c.want) {
        c.served = true; s.served++;
        const value = c.want * price(s, c.crop);
        if (has(s, 'cashier')) s.coins += value; else s.tray += value;
        s.events.push({ type: 'fly', item: 'coin', from: c, to: has(s, 'cashier') ? s.player : MAP.tray, fromY: 1.2, toY: 0.5 }, { type: 'sound', name: 'serve' });
      }
    }
    i++;
  }
  s.customers = s.customers.filter(c => c.x < MAP.bounds.x1);
}
export const crateX = (c: Crop) => MAP.counter.x + (CROPS.indexOf(c) - 4) * 0.86;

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
    s.timers.dwell = -1; // brief pause before the next pad starts draining
    s.events.push({ type: 'unlock', id: pad.key, x: pad.x, z: pad.z }, { type: 'sound', name: 'unlock' });
    spawnHelpers(s);
  }
}

export function spawnHelpers(s: State) {
  for (const c of CROPS) {
    const f = MAP.fields[c];
    if (has(s, 'hand:' + c)) s.hands[c] ??= { x: f.x0 + 1, z: f.z1 - 1, dx: 1, dz: 0, moving: false, t: 0, target: null };
    if (has(s, 'harv:' + c)) s.harvesters[c] ??= { x: f.x0 + 1, z: f.z0 + C.harvester.halfWidth, dx: 1, dz: 0, moving: true, dir: 1 };
  }
  for (const c of openCrops(s)) if (has(s, 'porter:' + c))
    s.porters[c] ??= { x: crateX(c), z: MAP.deposit.z - 0.4, dx: 0, dz: -1, moving: false, load: zero(), job: 'fetch', crop: c, t: 0, path: porterRoute(c, false) };
}

// Walking route between a cauldron and the counter that stays clear of fences.
function porterRoute(c: Crop, toShop: boolean): P[] {
  const at = pickupPoint(c), shop = { x: crateX(c), z: MAP.deposit.z - 0.4 };
  const lane = FIELDS[c].col < 0 ? -MAP.corridor : MAP.corridor;
  const path = FIELDS[c].row === 0 ? [at, shop] : [at, { x: lane, z: at.z }, { x: lane, z: 0.8 }, shop];
  return toShop ? path.slice(1) : path.slice(0, -1).reverse();
}

function follow(a: Porter, speed: number, dt: number) {
  if (!a.path.length) { a.moving = false; return true; }
  if (moveTo(a, a.path[0], speed, dt)) a.path.shift();
  return a.path.length === 0;
}

function stepHelpers(s: State, dt: number) {
  for (const c of CROPS) {
    const f = MAP.fields[c], full = s.rack[c] >= C.brew.rackCap, h = s.hands[c];
    if (h) {
      h.t -= dt * growRate(s); // helpers quicken along with the crops
      if (!h.target || h.target.regrow > 0) {
        let bd = 1e9; h.target = null;
        for (const pl of s.plants[c]) if (pl.regrow <= 0) { const d = dist(pl, h); if (d < bd) { bd = d; h.target = pl; } }
      }
      if (!h.target || full) h.moving = false;
      else {
        const d = dist(h.target, h);
        if (d > 0.4) moveTo(h, h.target, C.hand.speed * growRate(s), dt);
        if (d < C.hand.cutRadius && h.t <= 0) { cutWhere(s, c, pl => dist(pl, h) < C.hand.cutRadius, h.x, h.z, C.hand.cutRadius, false); h.t = C.hand.swingEvery; }
      }
    }
    const m = s.harvesters[c];
    if (m) {
      const w = C.harvester.halfWidth;
      m.moving = !full;
      if (!full) {
        m.x += m.dir * C.harvester.speed * growRate(s) * dt; m.dx = m.dir;
        if (m.x > f.x1 - 1 || m.x < f.x0 + 1) {
          m.x = Math.max(f.x0 + 1, Math.min(f.x1 - 1, m.x)); m.dir *= -1; m.z += w * 2;
          if (m.z > f.z1 - 0.4) m.z = f.z0 + w;
        }
        cutWhere(s, c, pl => Math.abs(pl.z - m.z) < w && Math.abs(pl.x - m.x) < 0.8, m.x, m.z, w, false);
      }
    }
  }
  for (const c of CROPS) { const r = s.porters[c]; if (r) stepPorter(s, r, dt); }
}

// Each porter only ever handles one tonic: wait at its cauldron, fill up, restock its crate.
function stepPorter(s: State, r: Porter, dt: number) {
  r.t -= dt;
  const c = r.crop, speed = porterSpeed(s);
  if (!follow(r, speed, dt)) return;
  if (r.job === 'fetch') {
    if (s.out[c] > 0 && r.load[c] < porterLoad(s)) {
      if (r.t <= 0) { s.out[c]--; r.load[c]++; r.t = C.transfer.tonicEvery; }
    } else if (r.load[c] > 0 && s.crates[c] < crateCap(s)) { r.job = 'bring'; r.path = porterRoute(c, true); }
  } else if (r.load[c] > 0) {
    if (s.crates[c] < crateCap(s) && r.t <= 0) {
      r.load[c]--; s.crates[c]++; s.delivered = true; r.t = C.transfer.tonicEvery;
      s.events.push({ type: 'fly', item: c, from: r, to: { x: crateX(c), z: MAP.counter.z }, fromY: 1.4, toY: 1.2 });
    }
  } else { r.job = 'fetch'; r.path = porterRoute(c, false); }
}

// --- other regions keep earning
/** Estimated coins per second a region makes on its own: needs helpers to harvest and porters to deliver. */
export function incomeRate(s: State, id: string) {
  const unlocked = id === s.region ? s.unlocked : s.away[id]?.unlocked ?? [], a = C.away;
  const profit = 1 + s.levels.profit * step_('profit');
  let tonics = 0, coins = 0;
  for (const c of CROPS) {
    if ((c !== 'green' && !unlocked.includes('field:' + c)) || !unlocked.includes('porter:' + c)) continue;
    const helpers = (unlocked.includes('hand:' + c) ? a.handRate : 0) + (unlocked.includes('harv:' + c) ? a.harvesterRate : 0);
    const rate = Math.min(helpers * growRate(s), 1 / brewTime(s));
    tonics += rate; coins += rate * fieldsOf(id)[c].price * profit;
  }
  const limit = a.buyerRate * buyerPace(s); // customers can only buy so fast
  return coins * a.efficiency * (tonics > limit ? limit / tonics : 1);
}
export const awayIncome = (s: State) => s.owned.reduce((n, id) => n + (id === s.region ? 0 : incomeRate(s, id)), 0);

function stepAway(s: State, dt: number) {
  s.awayBank += awayIncome(s) * dt;
  const whole = Math.floor(s.awayBank);
  s.coins += whole; s.awayBank -= whole;
}

// --- idle money
/** Pays out for time the game was closed. Every region counts, including the one you are in. */
export function collectOffline(s: State, seconds: number) {
  const o = C.offline;
  if (!(seconds >= o.minSeconds)) return { coins: 0, seconds: 0 };
  const paid = Math.min(seconds, o.maxHours * 3600);
  const coins = Math.floor(s.owned.reduce((n, id) => n + incomeRate(s, id), 0) * paid * o.share);
  s.coins += coins;
  return { coins, seconds: paid };
}

// --- travelling
const pick = (s: State): RegionSave => {
  const out = JSON.parse(JSON.stringify(Object.fromEntries(REGION_KEYS.map(k => [k, s[k]])))) as RegionSave;
  // Whatever porters were holding goes back onto the counter.
  for (const r of Object.values(s.porters)) for (const c of CROPS) out.crates![c] += r.load[c];
  return out;
};
function put(s: State, d: RegionSave) {
  for (const k of REGION_KEYS) {
    if (d[k] === undefined) continue;
    // Merge objects so crops added since the save start at zero.
    if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) Object.assign((s as any)[k], d[k]);
    else (s as any)[k] = d[k];
  }
}
export function canBuyRegion(s: State, id: string) {
  const i = REGIONS.findIndex(r => r.id === id);
  return i > 0 && !s.owned.includes(id) && s.owned.includes(REGIONS[i - 1].id) && s.coins >= REGIONS[i].fee;
}
export function buyRegion(s: State, id: string) {
  if (!canBuyRegion(s, id)) return false;
  s.coins -= regionById(id).fee; s.owned.push(id);
  return true;
}
/** Returns the state for the region you arrive in. */
export function travel(s: State, id: string): State {
  if (id === s.region || !s.owned.includes(id)) return s;
  const n = makeState(id);
  n.time = s.time; n.coins = s.coins + s.tray; n.awayBank = s.awayBank;
  n.levels = { ...s.levels }; n.owned = [...s.owned];
  n.away = { ...s.away, [s.region]: { ...pick(s), tray: 0 } };
  if (n.away[id]) { put(n, n.away[id]); delete n.away[id]; }
  // The cashier travels with you.
  if (has(s, 'cashier') && !has(n, 'cashier')) n.unlocked.push('cashier');
  spawnHelpers(n);
  return n;
}

// --- save / load
const OLD_IDS: Record<string, string> = { hand: 'hand:green', harvester: 'harv:green', pepper: 'field:red', garlic: 'field:gold', porter: 'porter:green', porter2: 'porter:red', porter3: 'porter:gold' };
export const serialize = (s: State) => JSON.stringify({ v: 3, time: s.time, coins: s.coins, levels: s.levels, region: s.region, owned: s.owned, away: s.away, here: pick(s), px: s.player.x, pz: s.player.z });
export function deserialize(text: string | null): State {
  if (!text) return makeState();
  try {
    const d = JSON.parse(text);
    if (![1, 2, 3].includes(d.v)) return makeState();
    const s = makeState(d.v === 3 ? d.region : 'meadow');
    s.time = d.time ?? 0; s.coins = d.coins ?? 0;
    Object.assign(s.levels, d.levels);
    if (d.v === 3) { s.owned = d.owned ?? ['meadow']; s.away = d.away ?? {}; put(s, d.here ?? {}); }
    else { // saves from before there were regions
      put(s, d);
      s.unlocked = s.unlocked.map(id => OLD_IDS[id] ?? id);
      // Half-paid shared porters are refunded, since porter prices changed.
      for (const k of ['porter', 'porter2', 'porter3']) if (s.paid[k]) { s.coins += s.paid[k]; delete s.paid[k]; }
      s.paid = Object.fromEntries(Object.entries(s.paid).map(([k, v]) => [OLD_IDS[k] ?? k, v]));
      for (const load of d.porterLoads ?? (d.porterLoad ? [d.porterLoad] : [])) for (const c of CROPS) s.crates[c] += load[c] ?? 0;
    }
    if (Number.isFinite(d.px) && Number.isFinite(d.pz)) { s.player.x = d.px; s.player.z = d.pz; collide(s.player, C.player.radius, solids(s)); }
    spawnHelpers(s);
    return s;
  } catch { return makeState(); }
}
