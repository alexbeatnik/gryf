// Оцінка того, чого немає в нотах: підтяжки та імпровізація. Чистий код.

import { bluesScale, parseChord, pitchClass } from './theory.js';

/** Підтяжка влучила, якщо висота в межах ±30 центів від цілі протрималась стільки секунд. */
export const BEND_TOLERANCE = 0.3;
export const BEND_HOLD = 0.3;
const GAP = 0.07; // коротке «зникнення» висоти не перериває утримання

/**
 * trace — [{ t, midi }] від удару до кінця звуку, goal — цільова висота.
 * tolerance і hold на вищих рівнях суворіші.
 * status: ok | flat (недотягнуто) | sharp (перетягнуто) | short (дотягнуто, але не втримано)
 * cents — де зупинилась найвища точка відносно цілі.
 */
export function judgeBend(trace, goal, { tolerance = BEND_TOLERANCE, hold = BEND_HOLD } = {}) {
  // Середнє з трьох сусідніх точок прибирає поодинокі хибні стрибки.
  const smooth = trace.map((p, i) => {
    const around = [trace[i - 1] ?? p, p, trace[i + 1] ?? p].map((q) => q.midi).sort((a, b) => a - b);
    return { t: p.t, midi: around[1] };
  });

  let held = 0;
  let above = 0;
  let start = null;
  let last = null;
  let peak = -Infinity;
  for (const [i, p] of smooth.entries()) {
    peak = Math.max(peak, p.midi);
    if (p.midi > goal + tolerance && i) above += p.t - smooth[i - 1].t;
    if (Math.abs(p.midi - goal) > tolerance) {
      if (last !== null && p.t - last > GAP) start = null;
      continue;
    }
    if (start === null || p.t - last > GAP) start = p.t;
    last = p.t;
    held = Math.max(held, p.t - start);
  }

  let status = 'short';
  if (held >= hold) status = 'ok';
  else if (peak < goal - tolerance) status = 'flat';
  else if (above > held) status = 'sharp';
  return { status, held, cents: Math.round((peak - goal) * 100) };
}

/** Чим є нота над акордом: chord — його тон, scale — блюзова гама, out — поза гамою. */
export function noteRole(midi, chord, key) {
  const pc = pitchClass(midi);
  if (parseChord(chord).tones.includes(pc)) return 'chord';
  return bluesScale(key).includes(pc) ? 'scale' : 'out';
}

/**
 * hits — [{ time, midi }] від першої долі; chords — акорд кожного такту.
 * changes — для кожної зміни акорду, чи перша нота після неї влучила в новий акорд.
 */
export function judgeJam(hits, { chords, key, bpm, beats = 4 }) {
  const beat = 60 / bpm;
  const bar = beat * beats;
  const barAt = (time) => Math.min(chords.length - 1, Math.max(0, Math.floor(time / bar + 0.02)));
  const inside = hits.filter((h) => noteRole(h.midi, chords[barAt(h.time)], key) !== 'out').length;

  const changes = [];
  chords.forEach((chord, i) => {
    if (i && chords[i - 1] === chord) return;
    const from = i * bar - Math.min(0.15, beat / 4);
    const first = hits.find((h) => h.time >= from && h.time <= i * bar + beat * 1.5);
    changes.push({ bar: i, chord, hit: Boolean(first) && noteRole(first.midi, chord, key) === 'chord' });
  });

  const times = [0, ...hits.map((h) => h.time), chords.length * bar];
  const longestRest = Math.max(...times.slice(1).map((t, i) => t - times[i])) / beat;
  return {
    notes: hits.length,
    inside,
    insidePercent: hits.length ? Math.round((100 * inside) / hits.length) : 0,
    changes,
    changesPercent: Math.round((100 * changes.filter((c) => c.hit).length) / changes.length),
    longestRest, // у долях
  };
}
