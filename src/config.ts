// Every tunable number lives here. Units: world units and seconds.
export type Crop = 'green' | 'red' | 'gold';
export const CROPS: Crop[] = ['green', 'red', 'gold'];

export const CONFIG = {
  player: { speed: 5.2, radius: 0.45, cutRadius: 1.25, swingEvery: 0.28, carryLimit: 30 },
  plants: { spacing: 0.8, regrow: 12, yield: 2 },
  brew: { time: 0.5, herbsPer: 10, rackCap: 400, outputCap: 60 },
  price: { green: 8, red: 15, gold: 25 } as Record<Crop, number>,
  queue: { max: 6, spawnEvery: 1.4, takeEvery: 0.14, minOrder: 1, maxOrder: 4, changeMindAfter: 8, crateCap: 60 },
  transfer: { tonicEvery: 0.06, padRate: 60, padSeconds: 1.6, dwell: 0.25 },
  hand: { speed: 3.0, cutRadius: 0.9, swingEvery: 0.5 },
  harvester: { speed: 2.4, halfWidth: 1.3 },
  porter: { speed: 4.2, load: 15 },
  unlocks: [
    { id: 'hand', name: 'Field hand', cost: 100, icon: '🧑‍🌾' },
    { id: 'harvester', name: 'Harvester', cost: 200, icon: '🚜' },
    { id: 'pepper', name: 'Pepper field', cost: 300, icon: '🌶️' },
    { id: 'garlic', name: 'Garlic field', cost: 500, icon: '🧄' },
    { id: 'porter', name: 'Porter', cost: 750, icon: '🧺' },
    { id: 'cashier', name: 'Cashier', cost: 1000, icon: '💰' },
  ],
  upgrades: {
    base: 150, growth: 1.6, maxLevel: 5,
    list: [
      { id: 'speed', name: 'Speed', icon: '👟', step: 0.08 },  // +8% move speed per level
      { id: 'cut', name: 'Reach', icon: '✂️', step: 0.18 },    // +radius per level
      { id: 'carry', name: 'Carry', icon: '🎒', step: 10 },    // +tonics per level
      { id: 'brew', name: 'Brew', icon: '🔥', step: 0.2 },     // +20% brew rate per level
    ],
  },
};
export type UnlockId = string;
export type UpgradeId = 'speed' | 'cut' | 'carry' | 'brew';

// Map layout. -z is "up" the screen.
export type Rect = { x0: number; x1: number; z0: number; z1: number };
export const MAP = {
  bounds: { x0: -19, x1: 19, z0: -19, z1: 15 } as Rect,
  fields: {
    green: { x0: -5.6, x1: 5.6, z0: -17, z1: -6 },
    red: { x0: -17, x1: -8, z0: -15, z1: -6 },
    gold: { x0: 8, x1: 17, z0: -15, z1: -6 },
  } as Record<Crop, Rect>,
  gateHalf: 1.6,
  cauldron: { green: { x: -3.2, z: -3 }, red: { x: -9.2, z: -3 }, gold: { x: 9.2, z: -3 } } as Record<Crop, { x: number; z: number }>,
  counter: { x: 0, z: 5.4, halfW: 2.2, halfD: 0.6 },
  deposit: { x: -0.4, z: 3.9 },
  tray: { x: 3.9, z: 5.2 },
  unlockPad: { x: 3.4, z: -2.2 },
  upgradePads: { speed: { x: -7.4, z: 3.6 }, cut: { x: -5.2, z: 3.6 }, carry: { x: 6.6, z: 2.4 }, brew: { x: 8.8, z: 2.4 } },
  queueStart: { x: -0.2, z: 6.9 },
};
export const pickupPoint = (c: Crop) => ({ x: MAP.cauldron[c].x, z: MAP.cauldron[c].z + 1.9 });
