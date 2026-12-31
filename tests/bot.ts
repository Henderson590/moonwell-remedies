// A simple auto-player: checks every item is purchasable and reports timing.
import assert from 'node:assert';
import { CONFIG as C, CROPS, FIELDS, MAP, pickupPoint, type Crop } from '../src/config';
import { REGIONS } from '../src/regions';
import { makeState, step, activePads, carried, carryLimit, openCrops, serialize, deserialize, collide, solids, travel, buyRegion, incomeRate, collectOffline, upgradeCost, type State, type Plant } from '../src/sim';

type P = { x: number; z: number };
// Grid path-finding so the auto-player walks round fences like a person would.
const G = 0.5, W = Math.ceil((MAP.bounds.x1 - MAP.bounds.x0) / G) + 1, H = Math.ceil((MAP.bounds.z1 - MAP.bounds.z0) / G) + 1;
const cell = (p: P) => Math.round((p.x - MAP.bounds.x0) / G) + Math.round((p.z - MAP.bounds.z0) / G) * W;
const pos = (i: number): P => ({ x: MAP.bounds.x0 + (i % W) * G, z: MAP.bounds.z0 + Math.floor(i / W) * G });
let grid = new Uint8Array(0), gridFor = -1, path: number[] = [], pathGoal = -1;
function route(s: State, from: P, to: P): P {
  const open = openCrops(s).length;
  if (open !== gridFor) {
    const rects = solids(s); gridFor = open; pathGoal = -1;
    grid = new Uint8Array(W * H).map((_, i) => { const p = pos(i); return +rects.some(q => p.x > q.x0 - 0.42 && p.x < q.x1 + 0.42 && p.z > q.z0 - 0.42 && p.z < q.z1 + 0.42); });
  }
  const goal = cell(to);
  if (goal !== pathGoal || !path.length) {
    pathGoal = goal;
    const start = cell(from), prev = new Int32Array(W * H).fill(-1), queue = [start]; prev[start] = start;
    for (let h = 0; h < queue.length && prev[goal] < 0; h++) {
      const c = queue[h], x = c % W, y = Math.floor(c / W);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, ny = y + ay, n = nx + ny * W;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[n] >= 0 || (grid[n] && n !== goal)) continue;
        prev[n] = c; queue.push(n);
      }
    }
    path = [];
    if (prev[goal] >= 0) for (let n = goal; n !== start; n = prev[n]) path.unshift(n);
  }
  while (path.length && Math.hypot(pos(path[0]).x - from.x, pos(path[0]).z - from.z) < 0.3) path.shift();
  return path.length ? pos(path[0]) : to;
}

// A reasonably diligent player: save for the cheapest thing, keep the counter stocked.
let mode: 'work' | 'deliver' = 'work', target: Plant | null = null, lastPick: Crop = 'green';
function decide(s: State): P {
  const p = s.player, pads = activePads(s).sort((a, b) => (a.cost - a.paid) - (b.cost - b.paid));
  const pad = pads[0];
  if (pad && s.coins >= pad.cost - pad.paid) return pad;
  if (s.tray > 0 && pad && (s.tray >= (pad.cost - pad.paid) / 4 || s.coins + s.tray >= pad.cost - pad.paid)) return MAP.tray;
  const load = carried(s), open = openCrops(s);
  if (load >= carryLimit(s) * 0.8) mode = 'deliver';
  if (load === 0 || open.every(c => !s.carry[c] || s.crates[c] >= 40)) mode = 'work';
  if (mode === 'deliver') return MAP.deposit;
  // Fetch the most valuable tonic that the counter is short of.
  const short = open.filter(c => s.crates[c] < 25).sort((a, b) => FIELDS[b].price - FIELDS[a].price);
  for (const c of short) if (s.out[c] >= 8) { lastPick = c; return pickupPoint(c); }
  const work = short.find(c => !s.harvesters[c] && s.rack[c] < 100) ?? short[0];
  if (work && s.rack[work] < 100) {
    if (!target || target.regrow > 0 || target.crop !== work) {
      let bd = 1e9; target = null;
      for (const pl of s.plants[work]) if (pl.regrow <= 0) { const d = Math.hypot(pl.x - p.x, pl.z - p.z); if (d < bd) { bd = d; target = pl; } }
    }
    if (target) return target;
  }
  if (load > 0) return MAP.deposit;
  return s.tray > 0 ? MAP.tray : pickupPoint(work ?? lastPick);
}

let rs = 42; Math.random = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
let s = makeState();
const times: Record<string, number> = {};
const dt = 1 / 30, LIMIT = 3600 * 30;
while (s.time < LIMIT && activePads(s).length) {
  const goal = decide(s), w = route(s, s.player, goal);
  const dx = w.x - s.player.x, dz = w.z - s.player.z, d = Math.hypot(dx, dz);
  step(s, d < (w === goal ? 0.45 : 0.05) ? { x: 0, y: 0 } : { x: dx / d, y: dz / d }, dt);
  for (const e of s.events) if (e.type === 'unlock') times[e.id] ??= s.time;
  s.events.length = 0;
  assert(s.coins >= 0 && s.tray >= 0 && CROPS.every(c => s.rack[c] >= 0 && s.carry[c] >= 0 && s.out[c] >= 0 && s.crates[c] >= 0));
}
const fmt = (v: number) => `${Math.floor(v / 3600)}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
for (const [k, v] of Object.entries(times)) console.log(fmt(v), k);
console.log('stopped at', fmt(s.time), 'served', s.served, 'coins', s.coins, 'left', activePads(s).map(p => p.key).join(' '), JSON.stringify(s.levels));
assert(activePads(s).length === 0, 'not everything is purchasable in time');
assert(times['hand:green'] < 240, 'first unlock too slow');

// save/load round trip
const t = deserialize(serialize(s));
assert.deepStrictEqual(t.unlocked, s.unlocked); assert.strictEqual(t.coins, s.coins);
assert(CROPS.every(c => t.hands[c] && t.harvesters[c] && t.porters[c]));
assert.strictEqual(deserialize('{broken').coins, 0);
// a save from the first version keeps its progress
const old = deserialize(JSON.stringify({ v: 1, coins: 55, unlocked: ['hand', 'harvester', 'pepper'], paid: { garlic: 20 }, levels: { speed: 1, cut: 0, carry: 0, brew: 0 }, crates: { green: 3, red: 0, gold: 0 } }));
assert.deepStrictEqual(old.unlocked, ['hand:green', 'harv:green', 'field:red']);
assert(old.hands.green && old.harvesters.green && old.paid['field:gold'] === 20 && old.levels.profit === 0 && old.levels.buyers === 0 && old.levels.grow === 0 && old.levels.pspeed === 0 && old.levels.pload === 0 && old.crates.star === 0 && old.coins === 55);

// shared porters from the last version become field porters
const mid = deserialize(JSON.stringify({ v: 2, coins: 10, unlocked: ['field:red', 'porter', 'porter2'], paid: { porter3: 500 } }));
assert.deepStrictEqual(mid.unlocked, ['field:red', 'porter:green', 'porter:red']);
assert(mid.porters.green && mid.porters.red && !mid.porters.gold && mid.coins === 510 && !mid.paid['porter:gold']);

// each porter restocks only its own crate
const solo = deserialize(JSON.stringify({ v: 2, unlocked: ['field:red', 'porter:red'], out: { green: 20, red: 20 } }));
for (let i = 0; i < 30 * 20; i++) step(solo, { x: 0, y: 0 }, 1 / 30);
assert(solo.out.green + solo.crates.green + solo.carry.green === 20 && solo.crates.green === 0 && solo.out.red === 0, 'porter handled the wrong tonic');

// porters must never end up inside a fence or cauldron
const p3 = deserialize(serialize(s)); const rects = solids(p3);
for (let i = 0; i < 30 * 600; i++) {
  if (i % 300 === 0) for (const c of CROPS) { p3.out[c] = 30; p3.crates[c] = 0; }
  step(p3, { x: 0, y: 0 }, dt); p3.events.length = 0;
  for (const r of Object.values(p3.porters)) assert(!rects.some(q => r.x > q.x0 && r.x < q.x1 && r.z > q.z0 && r.z < q.z1), 'porter walked through something at ' + r.x.toFixed(1) + ',' + r.z.toFixed(1));
}

// fences hold: push into the side of the main field from outside
const f = MAP.fields.green, q = { x: f.x0 - 1, z: -10 };
for (let i = 0; i < 200; i++) { q.x += 0.1; collide(q, C.player.radius, solids(s)); }
assert(q.x < f.x0, 'walked through fence');
// --- regions
const home = deserialize(serialize(s));
home.coins = 0;
assert(!buyRegion(home, 'desert'), 'bought a region without the coins');
home.coins = 1e12;
assert(!buyRegion(home, 'ocean'), 'skipped a region');
assert(buyRegion(home, 'desert') && home.coins === 1e12 - REGIONS[1].fee);
let d = travel(home, 'desert');
assert(d.region === 'desert' && d.unlocked.join() === 'cashier' && d.levels.speed === home.levels.speed && activePads(d).some(p => p.key === 'hand:green'));
const meadowRate = incomeRate(d, 'meadow'), before = d.coins;
assert(meadowRate > 0);
for (let i = 0; i < 300; i++) step(d, { x: 0, y: 0 }, 0.1);
assert(Math.abs(d.coins - before - meadowRate * 30) <= meadowRate * 0.2 + 2, 'away income wrong');
d.unlocked.push('hand:green');
const again = deserialize(serialize(d));
assert(again.region === 'desert' && again.unlocked.includes('hand:green') && again.away.meadow.unlocked!.length === home.unlocked.length);
const back = travel(again, 'meadow');
assert.deepStrictEqual([...back.unlocked].sort(), [...home.unlocked].sort());
assert(back.porters.star && back.away.desert.unlocked!.includes('hand:green'));
assert(travel(back, 'moon') === back, 'travelled somewhere not owned');
for (let l = 1; l < 20; l++) assert(upgradeCost(l) > upgradeCost(l - 1));
console.log('meadow earns', Math.round(meadowRate * 60), 'coins/min while away; last upgrade level costs', upgradeCost(19));
// --- idle money
const idle = deserialize(serialize(s));
const rate = idle.owned.reduce((n, id) => n + incomeRate(idle, id), 0);
idle.coins = 0;
assert(collectOffline(idle, 30).coins === 0 && collectOffline(idle, NaN).coins === 0 && collectOffline(idle, -500).coins === 0);
assert(collectOffline(idle, 3600).coins === Math.floor(rate * 3600 * 0.5));
assert(collectOffline(idle, 3600 * 100).coins === Math.floor(rate * 8 * 3600 * 0.5), 'cap ignored');
assert(collectOffline(makeState(), 3600).coins === 0, 'earned with no helpers');
// what a finished meadow with level 8 upgrades earns overnight
for (const k in idle.levels) (idle.levels as any)[k] = 8;
idle.coins = 0; console.log('8h away, finished meadow at level 8:', collectOffline(idle, 8 * 3600).coins);
console.log('all checks passed');
