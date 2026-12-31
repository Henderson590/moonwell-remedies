// The eight regions: what grows there, what it sells for, how it looks and who shops there.
import { CROPS, FIELDS, perCrop, type Crop } from './config';

export type Shape = 'grass' | 'pepper' | 'bulb' | 'berry' | 'spike' | 'pumpkin' | 'shroom' | 'bell' | 'star'
  | 'cactus' | 'crystal' | 'coral' | 'kelp' | 'shell' | 'flame' | 'palm' | 'eye' | 'puff' | 'flower';
export type CropLook = { name: string; icon: string; color: number; shape: Shape; accent: number };
export type CustomerKind = 'villager' | 'nomad' | 'snowfolk' | 'seafolk' | 'underworld' | 'skyfolk' | 'miner' | 'alien';
export type Theme = {
  sky: number; sunColor: number; sunPower: number; hemiSky: number; hemiGround: number;
  ground: [string, string[]]; path: [string, string[]]; soil: [string, string[]]; pebbles: number[];
  fence: number; rail: number; ridge: number;
  trees: 'forest' | 'desert' | 'palms' | 'coral' | 'dead' | 'clouds' | 'crystals' | 'domes';
  leaves: number[]; tufts: number; blooms: number[]; rocks: number;
  house: 'cottage' | 'tent' | 'igloo' | 'shell' | 'skull' | 'temple' | 'geode' | 'dome';
  walls: number[]; roofs: number[]; pool: number; lamp: number;
  ambient: 'butterflies' | 'sand' | 'snow' | 'bubbles' | 'embers' | 'sparkles' | 'motes' | 'stars';
  customers: CustomerKind;
};
export type Region = { id: string; name: string; icon: string; blurb: string; price: number; cost: number; fee: number; card: string; theme: Theme; crops: CropLook[] };

const c = (name: string, icon: string, color: number, shape: Shape, accent = 0x4fae4a): CropLook => ({ name, icon, color, shape, accent });
const meadow = CROPS.map(id => FIELDS[id]);

export const REGIONS: Region[] = [
  {
    id: 'meadow', name: 'Moonwell Meadow', icon: '🌿', blurb: 'Home sweet herb shop.', price: 1, cost: 1, fee: 0, card: 'linear-gradient(#bfe9a0,#4f9a57)',
    theme: {
      sky: 0xa8dc86, sunColor: 0xffe6b8, sunPower: 2.1, hemiSky: 0xdcefff, hemiGround: 0x7a9a58,
      ground: ['#86c75a', ['#9bd66a', '#6fb24c', '#b0e070', '#5e9e47']], path: ['#dcc290', ['#cdae7a', '#ead6a8', '#bf9d6c']], soil: ['#94603f', ['#7d4f33', '#a9734c', '#6f452e']],
      pebbles: [0xe6d6b4, 0xd2bd94, 0xc9b08a], fence: 0xc08a52, rail: 0xd9a86a, ridge: 0x83533a,
      trees: 'forest', leaves: [0x5fb84e, 0x74c653, 0x3da064, 0x2f8a57], tufts: 0x6cb548, blooms: [0xffffff, 0xffd23f, 0xff8fb8, 0xb98cff], rocks: 0xb3aca2,
      house: 'cottage', walls: [0xfff0d2, 0xe8f2ff, 0xffe3da], roofs: [0xd9605a, 0x5a86c9, 0x6aa05a, 0xa46be8], pool: 0x5cc8e8, lamp: 0xffd86a, ambient: 'butterflies', customers: 'villager',
    },
    crops: meadow.map((f, i) => c(f.name, f.icon, f.color, (['grass', 'pepper', 'bulb', 'berry', 'spike', 'pumpkin', 'shroom', 'bell', 'star'] as Shape[])[i])),
  },
  {
    id: 'desert', name: 'Sunscorch Dunes', icon: '🏜️', blurb: 'Hot sand, rare spices.', price: 6, cost: 30, fee: 25e6, card: 'linear-gradient(#ffe2a0,#d9822f)',
    theme: {
      sky: 0xffd9a0, sunColor: 0xfff0c0, sunPower: 2.4, hemiSky: 0xfff2d8, hemiGround: 0xc9995a,
      ground: ['#eac47c', ['#f4d690', '#d9ae66', '#ffe2a8', '#cfa05c']], path: ['#c98f56', ['#b97f48', '#d9a368', '#a96f3e']], soil: ['#b4713f', ['#9c5d32', '#c9854e', '#8a4f2b']],
      pebbles: [0xd9a368, 0xc08a52, 0xe8bd80], fence: 0xa9713f, rail: 0xc98d55, ridge: 0x9c5d32,
      trees: 'desert', leaves: [0x4f9a5a, 0x64ad62, 0x3f8450], tufts: 0xc9a24a, blooms: [0xff6f91, 0xffd23f, 0xff9f43], rocks: 0xc9865a,
      house: 'tent', walls: [0xfff0d2, 0xf2b880, 0xe8d3a8], roofs: [0xd94f4f, 0x2f9fa8, 0x8a5ac9, 0xe8a12f], pool: 0x3fc4c0, lamp: 0xffb347, ambient: 'sand', customers: 'nomad',
    },
    crops: [c('Prickly Pear', '🌵', 0x6fcf6a, 'cactus', 0xff5f8f), c('Date', '🌴', 0xc9833a, 'palm', 0x4f9a4a), c('Aloe', '🪴', 0x52c7a0, 'grass', 0x8fe8c4),
      c('Saffron', '🌸', 0xff7a2f, 'flower', 0x8a5ac9), c('Sand Melon', '🍈', 0xd8e06a, 'pumpkin', 0x6d8f3f), c('Scarab Moss', '🪲', 0x2fb0a0, 'berry', 0x3f6f4c),
      c('Desert Rose', '🌹', 0xff5a7a, 'flower', 0xffd1dc), c('Fire Sage', '🔥', 0xff5a2a, 'flame', 0x9a8f4a), c('Mirage Lily', '✨', 0x9fd8ff, 'bell', 0xffffff)],
  },
  {
    id: 'tropics', name: 'Frostpalm Isles', icon: '🏝️', blurb: 'Snowy beaches, frozen fruit.', price: 30, cost: 200, fee: 170e6, card: 'linear-gradient(#d8f6ff,#4fb8d0)',
    theme: {
      sky: 0xbfe8fa, sunColor: 0xfff4e0, sunPower: 1.8, hemiSky: 0xe4f6ff, hemiGround: 0x9ab8d0,
      ground: ['#e9f4fb', ['#ffffff', '#cfe6f4', '#dcf0fa', '#bcd9ec']], path: ['#e8d6ac', ['#d9c494', '#f4e6c4', '#cbb484']], soil: ['#7a6a70', ['#685a62', '#8d7d82', '#e9f4fb']],
      pebbles: [0xffffff, 0xcfe6f4, 0xbfd8e8], fence: 0x9a7452, rail: 0xc9a478, ridge: 0x665760,
      trees: 'palms', leaves: [0x2fa878, 0x3fc090, 0x2a9468], tufts: 0xbfe0f0, blooms: [0xff6fae, 0xffd23f, 0x7fe0ff], rocks: 0xbfd8ea,
      house: 'igloo', walls: [0xf4fbff, 0xdff0fb, 0xeaf6ff], roofs: [0x4fb8d0, 0xff7a8a, 0xffc24f], pool: 0x2fd0d8, lamp: 0x9fe8ff, ambient: 'snow', customers: 'snowfolk',
    },
    crops: [c('Snow Coconut', '🥥', 0xf4f0e6, 'palm', 0x2fa878), c('Ice Pineapple', '🍍', 0xffd45a, 'pepper', 0x2fa878), c('Frost Mango', '🥭', 0xff9a4a, 'pumpkin', 0x3fa878),
      c('Glacier Banana', '🍌', 0xffe95a, 'palm', 0x3fc0a0), c('Chill Lime', '🍋', 0xb8ee4f, 'berry', 0x2f9468), c('Snowberry', '🍓', 0xff5f7f, 'berry', 0xbfe8da),
      c('Polar Kiwi', '🥝', 0x9fd14f, 'bulb', 0x5da58f), c('Aurora Orchid', '🌺', 0xe06bff, 'flower', 0x7ff0d0), c('Crystal Guava', '💎', 0x6fe8f0, 'crystal', 0xffffff)],
  },
  {
    id: 'ocean', name: 'Coral Deep', icon: '🐚', blurb: 'Shop at the bottom of the sea.', price: 150, cost: 1300, fee: 1.1e9, card: 'linear-gradient(#5fd0e8,#12457a)',
    theme: {
      sky: 0x2f8fb8, sunColor: 0xbfefff, sunPower: 1.7, hemiSky: 0x9fe8ff, hemiGround: 0x2f5f88,
      ground: ['#4fa8a8', ['#62bdb8', '#3f9098', '#74c9bc', '#357f8c']], path: ['#e6d3a0', ['#d6c08a', '#f2e2b8', '#c4ac78']], soil: ['#6f6a8a', ['#5d5878', '#837e9e', '#4f4a6a']],
      pebbles: [0xffe0d0, 0xf4b8b0, 0xd8ccf0], fence: 0xf08a7a, rail: 0xffb4a0, ridge: 0x58537a,
      trees: 'coral', leaves: [0xff7a9a, 0xff9f5a, 0xb27ae8, 0x3fc48a], tufts: 0x3fc48a, blooms: [0xff7a9a, 0xffd23f, 0xb27ae8, 0x7fe0ff], rocks: 0x6f8fb0,
      house: 'shell', walls: [0xffd8d0, 0xd8ccf0, 0xc8f0e8], roofs: [0xff7a8a, 0x8a6ae0, 0xffa25a], pool: 0x14386a, lamp: 0x7fffe0, ambient: 'bubbles', customers: 'seafolk',
    },
    crops: [c('Sea Kelp', '🌿', 0x3fc46a, 'kelp', 0x9fe86a), c('Coral Bloom', '🪸', 0xff6f7a, 'coral', 0xffb4a0), c('Pearl Shell', '🐚', 0xffd9e8, 'shell', 0xffffff),
      c('Bubble Weed', '🫧', 0x8fe8ff, 'puff', 0x3fa8a0), c('Glow Anemone', '🌸', 0xff7ae0, 'coral', 0xfff07a), c('Sponge Cap', '🧽', 0xffd23f, 'shroom', 0xfff0a0),
      c('Star Coral', '⭐', 0xff9a3f, 'star', 0xff6f5a), c('Ink Frond', '🐙', 0x6a4ac9, 'kelp', 0x3f2f7a), c('Abyss Pearl', '🔮', 0x4fd8ff, 'shell', 0xe0c8ff)],
  },
  {
    id: 'ember', name: 'Emberhollow', icon: '🔥', blurb: 'The underworld is open late.', price: 700, cost: 6650, fee: 5.5e9, card: 'linear-gradient(#b0362f,#1c0d18)',
    theme: {
      sky: 0x35151f, sunColor: 0xffb080, sunPower: 1.9, hemiSky: 0xd88aa0, hemiGround: 0x5a2a30,
      ground: ['#4a3440', ['#5c3f4a', '#392833', '#6a4248', '#2e2029']], path: ['#8a5a50', ['#7a4a42', '#9c6a5c', '#683c38']], soil: ['#3a262c', ['#2c1c22', '#4a3036', '#8a3a28']],
      pebbles: [0x8a6a70, 0x6a4a54, 0xa8828a], fence: 0xd8ccb4, rail: 0x6a5a60, ridge: 0x281a20,
      trees: 'dead', leaves: [0x2c1f26, 0x3f2a30, 0x52323a], tufts: 0x7a3a40, blooms: [0xff7a2a, 0xc04fff, 0x6fff9f], rocks: 0x54404c,
      house: 'skull', walls: [0xe8dcc4, 0xd8ccb4, 0xc4b8a8], roofs: [0x8a2f3a, 0x4f2f6a, 0x2f2a36], pool: 0xff5a1f, lamp: 0xff8a3a, ambient: 'embers', customers: 'underworld',
    },
    crops: [c('Ember Pepper', '🌶️', 0xff6a2a, 'pepper', 0x8a3a30), c('Bone Root', '🦴', 0xf0e6cc, 'coral', 0xd8ccb4), c('Grave Lily', '🥀', 0xb06ae0, 'bell', 0x5a6a50),
      c('Soul Shroom', '🍄', 0x5fffb0, 'shroom', 0xc8ffe0), c('Brimstone', '🪨', 0xffd23f, 'crystal', 0x54404c), c('Imp Apple', '🍎', 0xe02f4a, 'pumpkin', 0x2c1f26),
      c('Eye Bulb', '👁️', 0xfff4e0, 'eye', 0x7a3a6a), c('Shadow Thorn', '🖤', 0x6a4a8a, 'cactus', 0xff5a7a), c('Phoenix Bloom', '🪶', 0xffa22a, 'flame', 0xff4a2a)],
  },
  {
    id: 'sky', name: 'Cloudspire', icon: '☁️', blurb: 'Gardens above the clouds.', price: 3200, cost: 35000, fee: 29e9, card: 'linear-gradient(#cfe0ff,#8a9cf0)',
    theme: {
      sky: 0xc4dcff, sunColor: 0xfff2c8, sunPower: 1.8, hemiSky: 0xf0f4ff, hemiGround: 0xa8a8e0,
      ground: ['#dfe6ff', ['#ffffff', '#c8d4fa', '#eef0ff', '#d8c8f8']], path: ['#f4dc9a', ['#e8c97c', '#fdeab8', '#dcb864']], soil: ['#9c8ac0', ['#8a78ae', '#b09ed0', '#7a689e']],
      pebbles: [0xfff0b8, 0xf4dc9a, 0xffffff], fence: 0xffd86a, rail: 0xfff0c0, ridge: 0x8272a8,
      trees: 'clouds', leaves: [0xffffff, 0xf0eaff, 0xffe8f4], tufts: 0x9fd8a8, blooms: [0xffd23f, 0xff9ec4, 0x9fd8ff], rocks: 0xd8d0f0,
      house: 'temple', walls: [0xffffff, 0xfff6e0, 0xf0f0ff], roofs: [0xffc83f, 0x8aa0f0, 0xff9ec4], pool: 0x8fd8ff, lamp: 0xfff2a0, ambient: 'sparkles', customers: 'skyfolk',
    },
    crops: [c('Cloud Puff', '☁️', 0xf4f8ff, 'puff', 0x9fc8a8), c('Sunbeam Daisy', '🌼', 0xffd83f, 'flower', 0xff9a2a), c('Wind Wheat', '🌾', 0xf0c860, 'spike', 0xc9a24a),
      c('Raindrop Bud', '💧', 0x5fb8ff, 'berry', 0x4f9a7a), c('Rainbow Tulip', '🌷', 0xff6fae, 'bell', 0x7fd86a), c('Thunder Berry', '⚡', 0x7a6af0, 'berry', 0xffe95a),
      c('Feather Fern', '🪶', 0x6fe0c8, 'grass', 0xd8fff4), c('Halo Bloom', '😇', 0xffecb0, 'star', 0xffd23f), c('Comet Seed', '☄️', 0xff8a5a, 'flame', 0x9fd8ff)],
  },
  {
    id: 'crystal', name: 'Crystal Hollows', icon: '💎', blurb: 'Deep caves that glitter.', price: 15000, cost: 195000, fee: 160e9, card: 'linear-gradient(#8a5ad8,#1f1a48)',
    theme: {
      sky: 0x231c48, sunColor: 0xd8c8ff, sunPower: 1.9, hemiSky: 0xb8a8ff, hemiGround: 0x3f3870,
      ground: ['#4c466e', ['#5a5482', '#3c365a', '#665c94', '#332e50']], path: ['#8a84a8', ['#7a7498', '#9c96ba', '#6a6488']], soil: ['#46365a', ['#382a4a', '#564470', '#6a5a90']],
      pebbles: [0xb8b0d8, 0x9088b0, 0xd0c8f0], fence: 0x8a6a50, rail: 0xb09070, ridge: 0x32264a,
      trees: 'crystals', leaves: [0x9f6aff, 0x4fd8ff, 0xff6fd8, 0x5fffc0], tufts: 0x6fc8a8, blooms: [0x7fffe0, 0xff8ae8, 0xfff07a], rocks: 0x6a6490,
      house: 'geode', walls: [0x8a84a8, 0x9c90b8, 0x7a7498], roofs: [0x9f6aff, 0x4fd8ff, 0xff6fd8], pool: 0x4fe8d8, lamp: 0xc8a8ff, ambient: 'motes', customers: 'miner',
    },
    crops: [c('Quartz', '🔹', 0xd8f0ff, 'crystal'), c('Amethyst', '💜', 0xb06aff, 'crystal'), c('Ruby Cap', '♦️', 0xff3f6a, 'shroom', 0xffc0d0),
      c('Emerald Sprig', '💚', 0x3fe08a, 'grass', 0x9fffc8), c('Glow Moss', '✨', 0xb8ff4f, 'puff', 0x3f6a50), c('Geode', '🪨', 0x9a86b8, 'shell', 0x7fe8ff),
      c('Topaz Bud', '🔶', 0xffb22a, 'bulb', 0x8a7a50), c('Sapphire', '💙', 0x3f7aff, 'crystal'), c('Prism Heart', '🌈', 0xff8ae8, 'star', 0x7fffe0)],
  },
  {
    id: 'moon', name: 'Starfall Base', icon: '🚀', blurb: 'Tonics for the whole galaxy.', price: 70000, cost: 1050000, fee: 870e9, card: 'linear-gradient(#3a4a9a,#05061a)',
    theme: {
      sky: 0x090a1e, sunColor: 0xfff8f0, sunPower: 2.2, hemiSky: 0xa8b8ff, hemiGround: 0x4a4a68,
      ground: ['#8c8ea6', ['#a2a4bc', '#74768e', '#b4b6cc', '#66687e']], path: ['#4a5270', ['#3e4662', '#58607e', '#6fd8ff']], soil: ['#5a5066', ['#4a4256', '#6c6278', '#3c3448']],
      pebbles: [0x8fd8ff, 0x6a7290, 0xc0c4d8], fence: 0xc0c8d8, rail: 0x6fd8ff, ridge: 0x403850,
      trees: 'domes', leaves: [0x6fd8ff, 0xff7ad8, 0x9fff7a], tufts: 0x7a7c94, blooms: [0x7fffe0, 0xff8ae8, 0xfff07a], rocks: 0x74768e,
      house: 'dome', walls: [0xe0e6f4, 0xc8d0e4, 0xf4f6ff], roofs: [0x6fd8ff, 0xff7a5a, 0xc08aff], pool: 0x2f2a50, lamp: 0x7fe8ff, ambient: 'stars', customers: 'alien',
    },
    crops: [c('Moon Cheese', '🧀', 0xffe06a, 'pumpkin', 0xc9a82f), c('Nebula Berry', '🌌', 0x9a5aff, 'berry', 0x3f4a8a), c('Meteor Melon', '☄️', 0xff6a4a, 'pumpkin', 0x6a7290),
      c('Alien Tendril', '👽', 0x7aff5a, 'kelp', 0xd8ff9a), c('Saturn Squash', '🪐', 0xf0b070, 'bulb', 0xc08aff), c('Plasma Pod', '⚡', 0x3fe8ff, 'eye', 0x2f6a9a),
      c('Cosmic Lotus', '🌸', 0xff6fe0, 'flower', 0x6fd8ff), c('Void Bloom', '🕳️', 0x4a3f8a, 'bell', 0xc08aff), c('Supernova', '🌟', 0xfff4a0, 'star', 0xff8a3a)],
  },
];
export const regionById = (id: string) => REGIONS.find(r => r.id === id) ?? REGIONS[0];

const nice = (n: number) => Number(n.toPrecision(2));
const tables = REGIONS.map(r => perCrop((id: Crop, i) => {
  const base = FIELDS[id], look = r.crops[i];
  return { ...base, ...look, price: nice(base.price * r.price), gate: nice(base.gate * r.cost), hand: nice(base.hand * r.cost), harvester: nice(base.harvester * r.cost), porter: nice(base.porter * r.cost) };
}));
/** Names, colours and prices of the nine tonics in a region. */
export const fieldsOf = (regionId: string) => tables[Math.max(0, REGIONS.findIndex(r => r.id === regionId))];
