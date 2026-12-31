import './style.css';
import { step, deserialize, serialize, carried, carryLimit, activePads, cropOpen, travel, buyRegion, incomeRate, awayIncome, collectOffline, type State } from './sim';
import { CONFIG } from './config';
import { CROPS } from './config';
import { REGIONS, fieldsOf, regionById } from './regions';
import { makeView, makeRenderer, short, PORTAL } from './view';
import { play, unlockAudio, muted, setMuted } from './audio';

const SAVE = 'moonwell-save';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let saved: string | null = null;
try { saved = localStorage.getItem(SAVE); } catch { /* storage unavailable */ }
let state: State = deserialize(saved);
// Keep a copy of the save from before regions, just in case.
try { if (saved && JSON.parse(saved).v < 3) localStorage.setItem(SAVE + '-backup', saved); } catch { /* ignore */ }
const renderer = makeRenderer($<HTMLCanvasElement>('game'));
let view = makeView(renderer, $('world-ui'), state);

let resetting = false;
const save = (leaving = false) => {
  if (resetting || (document.hidden && !leaving)) return;
  try { localStorage.setItem(SAVE, JSON.stringify({ ...JSON.parse(serialize(state)), seen: Date.now() })); } catch { /* ignore */ }
};
setInterval(() => save(), 3000);
addEventListener('pagehide', () => save());

// --- floating joystick
const joy = $('joy'), knob = $('knob'), input = { x: 0, y: 0 }, R = 50;
let pointer: number | null = null, ox = 0, oy = 0;
const release = () => { pointer = null; input.x = input.y = 0; joy.hidden = true; knob.style.transform = ''; };
const canvas = $('game');
canvas.addEventListener('pointerdown', e => {
  unlockAudio();
  if (pointer !== null) return;
  pointer = e.pointerId; ox = e.clientX; oy = e.clientY;
  joy.style.left = ox + 'px'; joy.style.top = oy + 'px'; joy.hidden = false;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== pointer) return;
  let dx = e.clientX - ox, dy = e.clientY - oy;
  const d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  input.x = dx / R; input.y = dy / R;
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, e => { if (e.pointerId === pointer) release(); });
addEventListener('pointerup', () => unlockAudio());
// keyboard for desktop testing
const keys = new Set<string>();
addEventListener('keydown', e => keys.add(e.key));
addEventListener('keyup', e => keys.delete(e.key));
for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (!(e.target as Element).closest?.('#map')) e.preventDefault(); }, { passive: false });

// --- menu
const menu = $('menu'), soundBtn = $('soundBtn'), resetBtn = $('resetBtn');
const label = () => (soundBtn.textContent = 'Sound: ' + (muted ? 'off' : 'on'));
label();
let armed = false;
$('menuBtn').onclick = () => { release(); menu.hidden = false; armed = false; resetBtn.textContent = 'Start over'; };
$('closeBtn').onclick = () => (menu.hidden = true);
soundBtn.onclick = () => { unlockAudio(); setMuted(!muted); label(); };
resetBtn.onclick = () => {
  if (!armed) { armed = true; resetBtn.textContent = 'Tap again to erase progress'; return; }
  resetting = true; try { localStorage.removeItem(SAVE); } catch { /* ignore */ } location.reload();
};

const toast = $('toast');
let toastTimer = 0;
function say(text: string) { toast.textContent = text; toast.hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toast.hidden = true), 4500); }
function news(id: string) {
  const [kind, crop] = id.split(':');
  const name = crop ? fieldsOf(state.region)[crop as keyof ReturnType<typeof fieldsOf>]?.name : '';
  if (kind === 'field') return `${name} field open! Customers now buy bigger orders.`;
  if (kind === 'hand') return `${name} field hand hired.`;
  if (kind === 'harv') return `${name} harvester is running.`;
  if (kind === 'porter') return `${name} porter hired. They restock that crate.`;
  if (kind === 'up' && crop === 'grow') return 'Every field grows faster, and your helpers keep up.';
  if (id === 'up:pspeed') return 'All porters walk faster.';
  if (id === 'up:pload') return 'All porters carry more.';
  if (kind === 'up') return crop === 'buyers' ? 'Customers now shop faster.' : 'Upgraded!';
  if (id === 'cashier') return 'The cashier sends coins straight to you.';
  return '';
}
if (!saved) say('Drag anywhere to walk. Follow the yellow arrow.');
else if (JSON.parse(saved).v < 3) say('New: seven more regions! Use the map button or the portal left of your counter.');

// Points the way to the next field, since some are a long walk away.
const goalEl = $('goal'), goalArrow = goalEl.querySelector('i')!, goalText = goalEl.querySelector('span')!;
function updateGoal() {
  const next = CROPS.find(c => !cropOpen(state, c));
  const pad = next && activePads(state).find(p => p.key === 'field:' + next);
  goalEl.hidden = !pad || !state.unlocked.length;
  if (!pad || goalEl.hidden) return;
  const dx = pad.x - state.player.x, dz = pad.z - state.player.z;
  goalArrow.style.transform = `rotate(${Math.atan2(dx, -dz)}rad)`;
  goalText.textContent = `${pad.icon} ${pad.name} · 🪙${short(pad.cost - pad.paid)}`;
  goalEl.classList.toggle('ready', state.coins >= pad.cost - pad.paid);
}

// --- world map and travel
const map = $('map'), trail = $('trail'), loading = $('loading');
let travelling = false, inPortal = false;
const perMin = (id: string) => short(incomeRate(state, id) * 60);
function drawMap() {
  trail.replaceChildren(...REGIONS.map((r, i) => {
    const owned = state.owned.includes(r.id), here = state.region === r.id;
    const next = !owned && i > 0 && state.owned.includes(REGIONS[i - 1].id);
    const unlocked = here ? state.unlocked : state.away[r.id]?.unlocked ?? [];
    const fields = 1 + unlocked.filter(u => u.startsWith('field:')).length;
    const el = document.createElement('button');
    el.className = 'place' + (here ? ' here' : '') + (!owned && !next ? ' locked' : '') + (next && state.coins >= r.fee ? ' ready' : '');
    el.style.background = r.card;
    const status = here ? 'You are here' : owned ? 'Travel ➜' : next ? `Buy 🪙${short(r.fee)}` : '🔒 Locked';
    const detail = owned ? `${fields}/9 fields · ${here ? 'open now' : incomeRate(state, r.id) > 0 ? `earning 🪙${perMin(r.id)}/min` : 'no porters yet'}` : next ? r.blurb : `Open ${REGIONS[i - 1].name} first`;
    el.innerHTML = `<i>${owned || next ? r.icon : '❔'}</i><span><b>${r.name}</b><small>${detail}</small></span><em>${status}</em>`;
    el.onclick = () => {
      if (owned && !here) go(r.id);
      else if (next && buyRegion(state, r.id)) { play('unlock'); save(); go(r.id); }
      else if (next) el.querySelector('em')!.textContent = `Need 🪙${short(r.fee - state.coins)} more`;
    };
    return el;
  }));
  const away = awayIncome(state);
  $('mapNote').textContent = away > 0 ? `Your other regions are earning 🪙${short(away * 60)}/min.` : 'Regions you leave keep earning from fields that have a porter and a helper.';
}
function openMap() { if (travelling) return; unlockAudio(); release(); keys.clear(); drawMap(); map.hidden = false; (trail.querySelector('.here') as HTMLElement | null)?.scrollIntoView({ block: 'center' }); }
$('mapBtn').onclick = openMap;
$('mapClose').onclick = () => (map.hidden = true);

const TIPS = ['Porters only carry their own tonic.', 'Regions you leave keep earning while you play.', 'Stand still on a pad to pay for it.', 'Upgrades work in every region.', 'Growth also speeds up your helpers.'];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function go(id: string) {
  if (travelling) return;
  travelling = true; release(); keys.clear();
  const r = regionById(id);
  loading.style.background = r.card;
  $('loadIcon').textContent = r.icon; $('loadName').textContent = r.name;
  $('loadTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const bar = $('loadFill');
  bar.style.transition = 'none'; bar.style.width = '0%';
  loading.hidden = false; loading.classList.remove('fade'); map.hidden = true; toast.hidden = true;
  void bar.offsetWidth;
  bar.style.transition = ''; bar.style.width = '35%';
  await wait(350);
  view.dispose();
  state = travel(state, id);
  state.player.x = PORTAL.x + 2.4; state.player.z = PORTAL.z - 0.4;
  inPortal = false;
  view = makeView(renderer, $('world-ui'), state);
  view.render(0.016);
  save();
  if (import.meta.env.DEV) Object.assign(window, { game: state, view });
  bar.style.width = '80%';
  await wait(1100);
  bar.style.width = '100%';
  await wait(700);
  loading.classList.add('fade');
  await wait(350);
  loading.hidden = true; travelling = false; last = performance.now();
  say(`Welcome to ${r.name}!`);
}
// Walking into the portal opens the map once; step out to use it again.
function checkPortal() {
  const near = Math.hypot(state.player.x - PORTAL.x, state.player.z - PORTAL.z) < 1.2;
  if (near && !inPortal) openMap();
  inPortal = near;
}

// --- idle money
const welcome = $('welcome');
function welcomeBack(since: number) {
  const got = collectOffline(state, (Date.now() - since) / 1000);
  if (!got.coins) return;
  // Add to anything already on screen that hasn't been dismissed.
  const coins = got.coins + (welcome.hidden ? 0 : Number(welcome.dataset.coins));
  welcome.dataset.coins = String(coins);
  const h = Math.floor(got.seconds / 3600), m = Math.floor((got.seconds % 3600) / 60);
  $('awayTime').textContent = h ? `${h}h ${m}m` : `${m}m`;
  $('awayCoins').textContent = '🪙 ' + short(coins);
  $('awayCap').hidden = got.seconds < CONFIG.offline.maxHours * 3600;
  release(); welcome.hidden = false; save();
}
$('collectBtn').onclick = () => { unlockAudio(); play('unlock'); welcome.hidden = true; };
if (saved) { try { const seen = JSON.parse(saved).seen; if (seen) welcomeBack(seen); } catch { /* ignore */ } }

const coinsEl = $('coins').querySelector('b')!, tonicsEl = $('tonics').querySelector('b')!;
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (menu.hidden && map.hidden && welcome.hidden && !travelling) {
    let x = input.x, y = input.y;
    if (keys.size) { x += +keys.has('ArrowRight') - +keys.has('ArrowLeft'); y += +keys.has('ArrowDown') - +keys.has('ArrowUp'); }
    step(state, { x, y }, dt);
    for (const ev of state.events) {
      view.handle(ev);
      if (ev.type === 'sound') play(ev.name);
      if (ev.type === 'unlock') { save(); say(news(ev.id)); if (!ev.id.startsWith('up:')) navigator.vibrate?.(60); }
    }
    state.events.length = 0;
    checkPortal();
  } else if (menu.hidden && !travelling) {
    // the map is open: other regions keep earning while you decide
    state.awayBank += awayIncome(state) * dt;
  }
  if (!travelling) view.render(dt);
  coinsEl.textContent = short(state.coins);
  updateGoal();
  tonicsEl.textContent = `${carried(state)}/${carryLimit(state)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save(true); release(); keys.clear(); }
  else if (hiddenAt) { welcomeBack(hiddenAt); hiddenAt = 0; }
  last = performance.now();
});
if (import.meta.env.DEV) Object.assign(window, { game: state, view });
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
