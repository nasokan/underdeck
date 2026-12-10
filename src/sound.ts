// Small synthesized sound effects: paper, ink and coin. No audio files.
// Sound is off until the player turns it on, and every call is safe when audio is unavailable.
import { loadSound, saveSound } from './save';

type Cue = 'tick' | 'deal' | 'blade' | 'fist' | 'hurt' | 'coin' | 'heal' | 'ward' | 'stamp' | 'target' | 'fall' | 'win' | 'flee';

let on = loadSound();
let ctx: AudioContext | null = null;

export const soundOn = () => on;
export function setSound(value: boolean) {
  on = value;
  saveSound(value);
  if (value) play('stamp');
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* needs a user gesture; the next click retries */ });
    return ctx;
  } catch { return null; }
}

/** A pitched note with a quick attack and an exponential fall. */
function tone(a: AudioContext, freq: number, at: number, dur: number, type: OscillatorType = 'triangle', gain = 0.12, slideTo?: number) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at); o.stop(at + dur + 0.02);
}

/** Filtered noise: paper slides, cuts and thumps. */
function noise(a: AudioContext, at: number, dur: number, freq: number, gain = 0.14, q = 0.8) {
  const n = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, n, a.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

export function play(cue: Cue) {
  const a = audio();
  if (!a) return;
  try {
    const t = a.currentTime + 0.01;
    switch (cue) {
      case 'tick': noise(a, t, 0.04, 2600, 0.05, 2); break;
      case 'deal': noise(a, t, 0.09, 1800, 0.08); break;
      case 'flee': noise(a, t, 0.22, 900, 0.1); noise(a, t + 0.08, 0.2, 1400, 0.07); break;
      case 'blade': noise(a, t, 0.12, 4200, 0.13, 1.4); tone(a, 180, t + 0.05, 0.14, 'sine', 0.14, 70); break;
      case 'fist': tone(a, 130, t, 0.16, 'sine', 0.2, 55); noise(a, t, 0.06, 500, 0.1); break;
      case 'hurt': tone(a, 220, t, 0.22, 'sawtooth', 0.06, 90); break;
      case 'coin': tone(a, 1320, t, 0.09, 'triangle', 0.09); tone(a, 1760, t + 0.07, 0.16, 'triangle', 0.09); break;
      case 'heal': tone(a, 392, t, 0.16, 'sine', 0.1); tone(a, 523, t + 0.09, 0.22, 'sine', 0.1); break;
      case 'ward': tone(a, 330, t, 0.3, 'sine', 0.09); tone(a, 495, t, 0.3, 'sine', 0.06); break;
      case 'stamp': tone(a, 90, t, 0.12, 'sine', 0.22, 50); noise(a, t, 0.05, 700, 0.12); break;
      case 'target': [523, 659, 784].forEach((f, i) => tone(a, f, t + i * 0.09, 0.3, 'triangle', 0.09)); break;
      case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.12, 0.45, 'triangle', 0.09)); break;
      case 'fall': tone(a, 196, t, 0.7, 'sawtooth', 0.07, 49); tone(a, 98, t + 0.15, 0.8, 'sine', 0.16, 40); break;
    }
  } catch { /* a failed sound must never interrupt play */ }
}
