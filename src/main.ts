import './style.css';
import { step, deserialize, serialize, carried, carryLimit, activePads, cropOpen } from './sim';
import { CROPS, FIELDS } from './config';
import { makeView, short } from './view';
import { play, unlockAudio, muted, setMuted } from './audio';

const SAVE = 'moonwell-save';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let saved: string | null = null;
try { saved = localStorage.getItem(SAVE); } catch { /* storage unavailable */ }
const state = deserialize(saved);
const view = makeView($<HTMLCanvasElement>('game'), $('world-ui'), state);

let resetting = false;
const save = () => { if (resetting) return; try { localStorage.setItem(SAVE, serialize(state)); } catch { /* ignore */ } };
setInterval(save, 3000);
addEventListener('pagehide', save);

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
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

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
  const name = crop ? FIELDS[crop as keyof typeof FIELDS]?.name : '';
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
else if (JSON.parse(saved).v === 1) say('Big update: 9 fields, each with its own helpers. Your progress carried over.');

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

const coinsEl = $('coins').querySelector('b')!, tonicsEl = $('tonics').querySelector('b')!;
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (menu.hidden) {
    let x = input.x, y = input.y;
    if (keys.size) { x += +keys.has('ArrowRight') - +keys.has('ArrowLeft'); y += +keys.has('ArrowDown') - +keys.has('ArrowUp'); }
    step(state, { x, y }, dt);
    for (const ev of state.events) {
      view.handle(ev);
      if (ev.type === 'sound') play(ev.name);
      if (ev.type === 'unlock') { save(); say(news(ev.id)); if (!ev.id.startsWith('up:')) navigator.vibrate?.(60); }
    }
    state.events.length = 0;
  }
  view.render(dt);
  coinsEl.textContent = short(state.coins);
  updateGoal();
  tonicsEl.textContent = `${carried(state)}/${carryLimit(state)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); release(); keys.clear(); } last = performance.now(); });
if (import.meta.env.DEV) Object.assign(window, { game: state, view });
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
