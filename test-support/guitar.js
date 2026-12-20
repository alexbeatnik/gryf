import { NoteTracker } from '../app/src/dsp.js';
import { pluck } from '../app/src/pluck.js';
import { midiToFreq, parseNote } from '../app/src/theory.js';

/** Відтворюваний «випадок», щоб тести не блимали. */
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** notes: [{ name, at, dur, gain?, ...опції pluck }] -> звук цілком. */
export function perform(notes, { rate = 48000, seconds, hum = 0, hiss = 0.0003, clicks = [], clickGain = 0, random = seeded() } = {}) {
  const end = seconds ?? Math.max(...notes.map((n) => n.at + n.dur), 0.5) + 0.4;
  const out = new Float32Array(Math.round(end * rate));
  for (const n of notes) {
    const s = pluck(midiToFreq(parseNote(n.name).midi + (n.cents ?? 0) / 100), rate, n.dur, { random, gain: 0.3, ...n });
    const at = Math.round(n.at * rate);
    for (let i = 0; i < s.length && at + i < out.length; i++) out[at + i] += s[i];
  }
  for (const c of clicks) {
    const at = Math.round(c * rate);
    for (let i = 0; i < 0.03 * rate && at + i < out.length; i++) {
      const t = i / rate;
      out[at + i] += clickGain * Math.min(1, t / 0.0015) * Math.exp(-t / 0.006) * Math.sin(2 * Math.PI * 4200 * t);
    }
  }
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    out[i] += hiss * (random() * 2 - 1) + hum * (Math.sin(2 * Math.PI * 50 * t) + 0.4 * Math.sin(2 * Math.PI * 150 * t));
  }
  return out;
}

export function listen(audio, rate = 48000, chunk = 512) {
  const notes = [];
  const tracker = new NoteTracker(rate, { onNote: (n) => notes.push(n) });
  for (let i = 0; i < audio.length; i += chunk) tracker.push(audio.subarray(i, i + chunk), i / rate);
  return notes;
}

export const midi = (name) => parseNote(name).midi;

/**
 * Одна струна, на якій міняють лад, не глушачи її: хвиля та сама, лише петля довшає чи коротшає.
 * events: [{ t, midi, pick }] — з моменту t струна звучить на midi; pick — сила щипка
 * (1 — медіатор, 0.3 — палець, що знявся з ладу й зачепив струну, 0 — лише зміна ладу).
 */
export function fretted(events, seconds, { rate = 48000, sustain = 3, random = seeded(5) } = {}) {
  const pad = 4000;
  const line = new Float64Array(Math.round(seconds * rate) + pad);
  const out = new Float32Array(line.length - pad);
  let next = 0;
  let period = 100;
  let loss = 1;
  for (let i = 0; i < out.length; i++) {
    const at = pad + i;
    while (next < events.length && i >= Math.round(events[next].t * rate)) {
      const { midi, pick } = events[next];
      const freq = midiToFreq(midi);
      period = rate / freq;
      loss = 10 ** (-3 / (freq * sustain));
      // Знімаючись, палець трохи глушить струну; медіатор глушить сильніше й відтягує її трикутником.
      const keep = pick >= 1 ? 0.3 : 0.7;
      for (let k = at - 600; k < at; k++) line[k] *= keep;
      const n = Math.round(period);
      for (let k = 0; k < n && pick; k++) {
        const x = k / n;
        line[at - n + k] += pick * ((x < 0.15 ? x / 0.15 : (1 - x) / 0.85) - 0.5 + 0.2 * (random() * 2 - 1));
      }
      next++;
    }
    const j = at - period;
    const a = Math.floor(j);
    const f = j - a;
    const now = line[a] * (1 - f) + line[a + 1] * f;
    const prev = line[a - 1] * (1 - f) + line[a] * f;
    line[at] = loss * 0.5 * (now + prev);
  }
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(line[pad + i]));
  for (let i = 0; i < out.length; i++) out[i] = (line[pad + i] / peak) * 0.3 + 0.0003 * (random() * 2 - 1);
  return out;
}
