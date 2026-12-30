// Every tunable number lives here. Units: world units and seconds.
export type Crop = 'green' | 'red' | 'gold' | 'blue' | 'violet' | 'orange' | 'pink' | 'frost' | 'star';
export const CROPS: Crop[] = ['green', 'red', 'gold', 'blue', 'violet', 'orange', 'pink', 'frost', 'star'];
export const perCrop = <T>(f: (c: Crop, i: number) => T) => Object.fromEntries(CROPS.map((c, i) => [c, f(c, i)])) as Record<Crop, T>;

// Fields in the order they open. col: -1 left, 0 centre, 1 right. row: 0 nearest the shop.
export const FIELDS: Record<Crop, { name: string; icon: string; color: number; price: number; gate: number; hand: number; harvester: number; col: number; row: number }> = {
  green: { name: 'Herb', icon: '🌿', color: 0x4fd886, price: 6, gate: 0, hand: 400, harvester: 1200, col: 0, row: 0 },
  red: { name: 'Pepper', icon: '🌶️', color: 0xee4b55, price: 14, gate: 2500, hand: 1500, harvester: 4000, col: -1, row: 0 },
  gold: { name: 'Garlic', icon: '🧄', color: 0xf4c93f, price: 28, gate: 8000, hand: 4000, harvester: 10000, col: 1, row: 0 },
  blue: { name: 'Blueberry', icon: '🫐', color: 0x4a7df0, price: 55, gate: 38000, hand: 16000, harvester: 40000, col: 0, row: 1 },
  violet: { name: 'Lavender', icon: '💜', color: 0xa46be8, price: 100, gate: 96000, hand: 38000, harvester: 96000, col: -1, row: 1 },
  orange: { name: 'Pumpkin', icon: '🎃', color: 0xff8a2a, price: 180, gate: 240000, hand: 88000, harvester: 220000, col: 1, row: 1 },
  pink: { name: 'Mushroom', icon: '🍄', color: 0xff79b0, price: 320, gate: 560000, hand: 190000, harvester: 480000, col: 0, row: 2 },
  frost: { name: 'Frostbell', icon: '❄️', color: 0x7ee3f0, price: 560, gate: 1300000, hand: 420000, harvester: 1000000, col: -1, row: 2 },
  star: { name: 'Starfruit', icon: '⭐', color: 0xfff07a, price: 950, gate: 2900000, hand: 880000, harvester: 2200000, col: 1, row: 2 },
};

export const CONFIG = {
  player: { speed: 5.4, radius: 0.45, cutRadius: 1.15, swingEvery: 0.32, carryLimit: 20 },
  plants: { spacing: 0.82, regrow: 16, yield: 2 },
  brew: { time: 0.8, herbsPer: 10, rackCap: 300, outputCap: 48 },
  queue: { max: 7, spawnEvery: 1.3, takeEvery: 0.09, minOrder: 1, maxOrder: 4, minPerField: 1, maxPerField: 2, changeMindAfter: 8, crateCap: 48 },
  transfer: { tonicEvery: 0.05, padRate: 80, padSeconds: 2.2, dwell: 0.25 },
  hand: { speed: 2.8, cutRadius: 0.85, swingEvery: 0.65 },
  harvester: { speed: 1.9, halfWidth: 1.2 },
  porter: { speed: 4.6, load: 14, loadPerCarry: 3 },
  business: [
    { id: 'porter', name: 'Porter', cost: 3000, icon: '🧺', x: -6.6, z: 3.5 },
    { id: 'cashier', name: 'Cashier', cost: 12000, icon: '💰', x: -9, z: 3.5 },
    { id: 'porter2', name: 'Porter 2', cost: 30000, icon: '🧺', x: -11.4, z: 3.5 },
    { id: 'porter3', name: 'Porter 3', cost: 250000, icon: '🧺', x: -13.8, z: 3.5 },
  ],
  upgrades: {
    base: 500, growth: 2, maxLevel: 8,
    list: [
      { id: 'buyers', name: 'Buyers', icon: '🏃', step: 0.2, x: 8.1, z: 3.3 }, // +20% customer pace per level
      { id: 'speed', name: 'Speed', icon: '👟', step: 0.06, x: 10.2, z: 3.3 },
      { id: 'cut', name: 'Reach', icon: '✂️', step: 0.14, x: 12.3, z: 3.3 },
      { id: 'carry', name: 'Carry', icon: '🎒', step: 8, x: 14.4, z: 3.3 },
      { id: 'brew', name: 'Brew', icon: '🔥', step: 0.16, x: 16.5, z: 3.3 },
      { id: 'profit', name: 'Profit', icon: '💎', step: 0.15, x: 18.6, z: 3.3 },
    ],
  },
};
export type UpgradeId = 'buyers' | 'speed' | 'cut' | 'carry' | 'brew' | 'profit';

// Map layout. -z is "up" the screen. Corridors at x = ±6.75 run between the field columns.
export type Rect = { x0: number; x1: number; z0: number; z1: number };
const COL = 13.5, ROW = 17;
const centre = (c: Crop) => FIELDS[c].col * COL;
const front = (c: Crop) => -6 - FIELDS[c].row * ROW; // z of the gate side
export const MAP = {
  bounds: { x0: -20, x1: 20, z0: -52.5, z1: 15 } as Rect,
  corridor: 6.75,
  fields: perCrop<Rect>(c => ({ x0: centre(c) - 5, x1: centre(c) + 5, z0: front(c) - 10.5, z1: front(c) })),
  gateHalf: 1.6,
  cauldron: perCrop(c => ({ x: centre(c) - 2.8, z: front(c) + 2.8 })),
  fieldPad: perCrop(c => ({ x: centre(c) + 3.1, z: front(c) + 3 })),
  counter: { x: 0, z: 5.6, halfW: 4, halfD: 0.6 },
  deposit: { x: 0, z: 4.1, halfW: 3.8, halfD: 1.1 },
  tray: { x: 5.9, z: 5.5 },
  queueStart: { x: 0, z: 7.1 },
};
export const pickupPoint = (c: Crop) => ({ x: MAP.cauldron[c].x, z: MAP.cauldron[c].z + 1.85 });
