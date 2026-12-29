// Tiny synthesised sounds; no audio files needed.
let ctx: AudioContext | null = null;
export let muted = false;
try { muted = localStorage.getItem('moonwell-muted') === '1'; } catch { /* storage unavailable */ }
export function setMuted(m: boolean) { muted = m; try { localStorage.setItem('moonwell-muted', m ? '1' : '0'); } catch { /* ignore */ } }
export function unlockAudio() {
  ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state !== 'running') void ctx.resume();
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, delay = 0, slide = 1) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
const streak: Record<string, { n: number; at: number }> = {};
// Repeated pickups climb in pitch.
function pitch(name: string) {
  const now = performance.now(), s = (streak[name] ??= { n: 0, at: 0 });
  s.n = now - s.at < 350 ? Math.min(s.n + 1, 18) : 0; s.at = now;
  return 2 ** (s.n / 18);
}
export function play(name: 'cut' | 'pick' | 'drop' | 'coin' | 'pay' | 'unlock' | 'serve') {
  if (name === 'cut') tone(220 * pitch(name), 0.07, 'triangle', 0.09, 0, 0.6);
  else if (name === 'pick') tone(420 * pitch(name), 0.08, 'sine', 0.1);
  else if (name === 'drop') tone(300 * pitch(name), 0.08, 'square', 0.04);
  else if (name === 'coin') tone(880 * pitch(name), 0.09, 'triangle', 0.09);
  else if (name === 'pay') tone(520 * pitch(name), 0.06, 'square', 0.04);
  else if (name === 'serve') { tone(660, 0.1, 'sine', 0.08); tone(990, 0.14, 'sine', 0.08, 0.08); }
  else [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, i * 0.09));
}
