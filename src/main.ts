import './style.css';
import { step, deserialize, serialize, carried, carryLimit, has } from './sim';
import { makeView } from './view';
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
const NEWS: Record<string, string> = {
  hand: 'Your field hand harvests on their own.', harvester: 'The harvester sweeps the herb field.',
  pepper: 'Pepper field open! Red tonics pay more.', garlic: 'Garlic field open! Gold tonics pay the most.',
  porter: 'The porter carries tonics to the counter.', cashier: 'The cashier sends coins straight to you. Upgrades are next.',
};
if (!saved) say('Drag anywhere to walk. Follow the yellow arrow.');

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
      if (ev.type === 'unlock') { save(); say(NEWS[ev.id] ?? 'Upgraded!'); if (has(state, ev.id)) navigator.vibrate?.(60); }
    }
    state.events.length = 0;
  }
  view.render(dt);
  coinsEl.textContent = String(state.coins);
  tonicsEl.textContent = `${carried(state)}/${carryLimit(state)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); release(); keys.clear(); } last = performance.now(); });
if (import.meta.env.DEV) (window as any).game = state;
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
