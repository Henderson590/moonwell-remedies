// A simple auto-player: checks every item is purchasable and reports timing.
import assert from 'node:assert';
import { CONFIG as C, CROPS, MAP, pickupPoint, type Crop } from '../src/config';
import { makeState, step, activePads, carried, carryLimit, cropOpen, serialize, deserialize, collide, solids, has, type State } from '../src/sim';

type P = { x: number; z: number };
// Grid path-finding so the auto-player walks round fences like a person would.
const G = 0.4, W = Math.ceil((MAP.bounds.x1 - MAP.bounds.x0) / G) + 1, H = Math.ceil((MAP.bounds.z1 - MAP.bounds.z0) / G) + 1;
const cell = (p: P) => Math.round((p.x - MAP.bounds.x0) / G) + Math.round((p.z - MAP.bounds.z0) / G) * W;
const pos = (i: number): P => ({ x: MAP.bounds.x0 + (i % W) * G, z: MAP.bounds.z0 + Math.floor(i / W) * G });
function route(s: State, from: P, to: P): P {
  const rects = solids(s), blocked = (p: P) => rects.some(q => p.x > q.x0 - 0.42 && p.x < q.x1 + 0.42 && p.z > q.z0 - 0.42 && p.z < q.z1 + 0.42);
  const start = cell(from), goal = cell(to), prev = new Map<number, number>([[goal, goal]]), queue = [goal];
  for (let h = 0; h < queue.length && !prev.has(start); h++) {
    const c = queue[h], x = c % W, y = Math.floor(c / W);
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ax, ny = y + ay, n = nx + ny * W;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev.has(n) || (blocked(pos(n)) && n !== start)) continue;
      prev.set(n, c); queue.push(n);
    }
  }
  let n = start;
  for (let i = 0; i < 3 && prev.has(n); i++) n = prev.get(n)!;
  return n === goal || !prev.has(start) ? to : pos(n);
}

let mode: 'work' | 'deliver' = 'work';
function decide(s: State): P {
  const p = s.player, pad = activePads(s).sort((a, b) => (a.cost - a.paid) - (b.cost - b.paid))[0];
  if (pad && s.coins >= pad.cost - pad.paid) return pad;
  if (s.tray >= 40 || (pad && s.tray > 0 && s.coins + s.tray >= pad.cost - pad.paid)) return MAP.tray;
  const load = carried(s);
  if (load >= Math.min(20, carryLimit(s))) mode = 'deliver';
  const f0 = s.customers.find(c => !c.served);
  if (load === 0 || CROPS.every(c => s.carry[c] === 0 || s.crates[c] >= 40) || (f0 && s.crates[f0.crop] === 0 && s.carry[f0.crop] === 0)) mode = 'work';
  if (mode === 'deliver') return MAP.deposit;
  const front = s.customers.find(c => !c.served);
  const want: Crop = front && s.crates[front.crop] === 0 ? front.crop : 'green';
  if (s.carry[want] > 0 && s.crates[want] === 0) return MAP.deposit;
  if (carried(s) >= carryLimit(s)) return MAP.deposit;
  const ready = CROPS.filter(c => cropOpen(s, c) && s.out[c] > 0).sort((a, b) => s.out[b] - s.out[a]);
  if (s.out[want] >= 4) return pickupPoint(want);
  if (ready[0] && s.out[ready[0]] >= 15) return pickupPoint(ready[0]);
  if (s.rack[want] < 100) {
    let best: P | null = null, bd = 1e9;
    for (const pl of s.plants) if (pl.crop === want && pl.regrow <= 0) { const d = Math.hypot(pl.x - p.x, pl.z - p.z); if (d < bd) { bd = d; best = pl; } }
    if (best) return best;
  }
  if (s.tray > 0) return MAP.tray;
  return pickupPoint(want);
}

let rs = 42; Math.random = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
let s = makeState();
const seen = new Set<string>(), times: Record<string, number> = {};
const dt = 1 / 30;
while (s.time < 60 * 90 && activePads(s).length) {
  const goal = decide(s), w = route(s, s.player, goal);
  const dx = w.x - s.player.x, dz = w.z - s.player.z, d = Math.hypot(dx, dz);
  step(s, d < 0.12 ? { x: 0, y: 0 } : { x: dx / d, y: dz / d }, dt);
  for (const e of s.events) if (e.type === 'unlock' && !seen.has(e.id + s.levels.speed + s.levels.cut + s.levels.carry + s.levels.brew)) { times[e.id] ??= s.time; }
  s.events.length = 0;
  assert(s.coins >= 0 && s.tray >= 0 && CROPS.every(c => s.rack[c] >= 0 && s.carry[c] >= 0 && s.out[c] >= 0));
}
for (const [k, v] of Object.entries(times)) console.log(k.padEnd(10), `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`);
console.log('everything bought at', (s.time / 60).toFixed(1), 'min; customers served', s.served, 'coins', s.coins, 'tray', s.tray);
for (const u of C.unlocks) assert(has(s, u.id), 'not purchased: ' + u.id);
assert(activePads(s).length === 0, 'upgrades not maxed: ' + JSON.stringify(s.levels));
assert(times.hand < 60, 'first unlock too slow');

// save/load round trip
const t = deserialize(serialize(s));
assert.deepStrictEqual(t.unlocked, s.unlocked); assert.strictEqual(t.coins, s.coins); assert(t.porter && t.harvester && t.hand);
assert.strictEqual(deserialize('{broken').coins, 0);

// fences hold: push into every side of the main field from outside
const f = MAP.fields.green, q = { x: f.x0 - 1, z: -10 };
for (let i = 0; i < 200; i++) { q.x += 0.1; collide(q, C.player.radius, solids(s)); }
assert(q.x < f.x0, 'walked through fence');
console.log('all checks passed');
