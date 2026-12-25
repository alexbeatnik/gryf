// Гурт для джему: бас, барабани й короткі акорди. Один квадрат рахується наперед і крутиться по колу.

import { swingBeat } from './score.js';
import { midiToFreq, parseChord } from './theory.js';

const WALK = [0, 4, 7, 9]; // основний тон, терція, квінта, секста

// Позиції в долях від початку такту. Бас: [позиція, індекс ноти акорду, тривалість].
const GROOVES = {
  rock: {
    kicks: [0, 2, 2.5], snares: [1, 3], chordHits: [0, 2], chordLength: 0.9,
    bass: [[0, 0, 0.9], [1, 0, 0.4], [1.5, 1, 0.4], [2, 0, 0.9], [3, 1, 0.9]],
  },
  metal: {
    kicks: [0, 0.5, 0.75, 1.5, 2, 2.5, 2.75, 3.5], snares: [1, 3], chordHits: [0, 1.5, 2, 3.5], chordLength: 0.38,
    bass: [[0, 0, 0.4], [0.5, 0, 0.2], [0.75, 0, 0.2], [1, 1, 0.7], [2, 0, 0.4], [2.5, 0, 0.2], [2.75, 0, 0.2], [3, 1, 0.7]],
  },
  funk: {
    kicks: [0, 0.75, 2, 3.5], snares: [1, 3], chordHits: [0.25, 1.5, 2.75, 3.5], chordLength: 0.16,
    bass: [[0, 0, 0.55], [1.25, 2, 0.22], [2, 0, 0.4], [2.75, 3, 0.2], [3.5, 0, 0.38]],
  },
  reggae: {
    kicks: [2], snares: [2], chordHits: [0.5, 1.5, 2.5, 3.5], chordLength: 0.18,
    bass: [[0, 0, 1.25], [1.5, 2, 0.45], [2, 0, 0.9], [3.5, 1, 0.4]],
  },
  fingerstyle: {
    kicks: [0], snares: [], chordHits: [1, 2], chordLength: 0.5,
    bass: [[0, 0, 0.85], [2, 2, 0.75]],
  },
  // Повільний блюз: тарілка ділить кожну долю на три, малий барабан на «два» і «чотири».
  slow: {
    kicks: [0, 2, 2 + 2 / 3], snares: [1, 3], chordHits: [1, 3], chordLength: 0.8,
    hats: Array.from({ length: 12 }, (_, i) => i / 3),
    bass: [[0, 0, 0.9], [1, 0, 0.6], [1 + 2 / 3, 1, 0.3], [2, 2, 0.9], [3, 1, 0.6], [3 + 2 / 3, 0, 0.3]],
  },
  jazz: {
    kicks: [0, 2], snares: [1, 3], chordHits: [1, 2.5], chordLength: 0.35,
    bass: [[0, 0, 0.9], [1, 1, 0.9], [2, 2, 0.86], [3, 3, 0.86]],
  },
};

export async function renderBacking({ chords, beats, bpm, swing, sampleRate, groove }) {
  const beat = 60 / bpm;
  const length = chords.length * beats * beat;
  const ctx = new OfflineAudioContext(1, Math.round(length * sampleRate), sampleRate);
  const out = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 4 });
  out.connect(new GainNode(ctx, { gain: 0.6 })).connect(ctx.destination); // запас, щоб удари не хрипіли

  const hiss = ctx.createBuffer(1, sampleRate, sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  /** Гучність: різкий початок, плавне згасання до кінця ноти. */
  const envelope = (t, seconds, level) => {
    const gain = new GainNode(ctx, { gain: 0 });
    const end = Math.min(t + seconds, length - 0.002);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, end);
    gain.gain.setValueAtTime(0, end);
    gain.connect(out);
    return gain;
  };
  const tone = (t, seconds, level, type, midi, cutoff) => {
    const osc = new OscillatorNode(ctx, { type, frequency: midiToFreq(midi) });
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cutoff });
    osc.connect(filter).connect(envelope(t, seconds, level));
    osc.start(t);
    osc.stop(t + seconds);
  };
  const noise = (t, seconds, level, type, frequency) => {
    const source = new AudioBufferSourceNode(ctx, { buffer: hiss });
    const filter = new BiquadFilterNode(ctx, { type, frequency });
    source.connect(filter).connect(envelope(t, seconds, level));
    source.start(t, (t * 7) % 0.5, seconds);
  };
  const kick = (t, level = 0.7) => {
    const osc = new OscillatorNode(ctx, { frequency: 120 });
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
    osc.connect(envelope(t, 0.22, level));
    osc.start(t);
    osc.stop(t + 0.22);
  };

  chords.forEach((name, bar) => {
    const { root, tones } = parseChord(name);
    const low = 28 + ((root - 4 + 12) % 12); // від Мі контроктави, як на бас-гітарі
    const stab = tones.slice(1).map((pc) => 55 + ((pc - 7 + 12) % 12));
    const at = (part) => swingBeat(bar * beats + part, swing) * beat;
    const pattern = GROOVES[groove];
    if (pattern) {
      const soft = groove === 'fingerstyle' || groove === 'jazz' || groove === 'slow';
      for (const part of pattern.kicks) if (part < beats) kick(at(part), soft ? 0.32 : 0.66);
      for (const part of pattern.snares) if (part < beats) noise(at(part), 0.11, soft ? 0.14 : 0.28, 'bandpass', 1800);
      for (const part of pattern.hats ?? Array.from({ length: beats * 2 }, (_, i) => i / 2)) if (part < beats) noise(at(part), 0.038, soft ? 0.055 : 0.095, 'highpass', 6700);
      for (const [part, degree, hold] of pattern.bass) {
        if (part >= beats) continue;
        const midi = low + ((tones[degree] - root + 12) % 12);
        tone(at(part), at(Math.min(beats, part + hold)) - at(part), 0.45, 'triangle', midi, 680);
      }
      for (const part of pattern.chordHits) {
        if (part >= beats) continue;
        const duration = at(Math.min(beats, part + pattern.chordLength)) - at(part);
        for (const midi of stab) tone(at(part), duration, 0.06, soft ? 'triangle' : 'sawtooth', midi, 1550);
      }
      return;
    }
    for (let b = 0; b < beats; b++) {
      tone(at(b), beat * 0.92, 0.6, 'triangle', low + WALK[b % WALK.length], 700);
      noise(at(b), 0.05, 0.12, 'highpass', 7000);
      noise(at(b + 0.5), 0.04, 0.18, 'highpass', 7000);
      if (b % 2 === 0) kick(at(b));
      else {
        noise(at(b), 0.13, 0.3, 'bandpass', 1800);
        for (const midi of stab) tone(at(b), 0.16, 0.07, 'sawtooth', midi, 1500);
      }
    }
  });
  return ctx.startRendering();
}
