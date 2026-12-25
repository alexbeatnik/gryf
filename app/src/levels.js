// Три рівні кожного уроку. Ноти ті самі, але щоразу швидше або точніше. Чистий код.

import { BEND_HOLD, BEND_TOLERANCE } from './blues.js';
import { answersOnNeck } from './quiz.js';

/** Номер рівня — 1, 2 або 3; 0 означає, що урок ще не пройдено. on — «на якому рівні». */
export const LEVELS = [
  { name: 'Базовий', title: 'Базовий рівень', on: 'на базовому рівні' },
  { name: 'Середній', title: 'Середній рівень', on: 'на середньому рівні' },
  { name: 'Майстер', title: 'Рівень майстра', on: 'на рівні майстра' },
];
export const TOP = LEVELS.length;
export const levelInfo = (level) => LEVELS[level - 1];

// У скільки разів темп рівня швидший за базовий. Гами спершу граємо спокійно, а на рівні майстра — удвічі швидше.
const SPEED = [1, 1.2, 1.4];
export const SCALE_SPEED = [1, 1.4, 2];
const FASTEST = 140;

const NOTE_SECONDS = [null, 6, 3]; // скільки думати над нотою
const NECK_SECONDS = [null, 8, 5]; // те саме, коли відповідь треба ще й знайти на грифі мишкою
const STEP_SECONDS = [null, 1.5, 0.8]; // скільки на кожну ноту в знайомстві чи акорді
const BENDS = [
  { tolerance: BEND_TOLERANCE, hold: BEND_HOLD },
  { tolerance: 0.2, hold: 0.5 },
  { tolerance: 0.15, hold: 0.8 },
];

/** Темпи трьох рівнів або null, якщо урок без метронома. */
export function tempos({ bpm, speed = SPEED }) {
  return bpm ? speed.map((k) => Math.min(FASTEST, 2 * Math.round((bpm * k) / 2))) : null;
}

/** Рівень, на якому людина грає в такому темпі. Повільніше за базовий — теж базовий: головне рівно. */
export function levelAt(lesson, bpm) {
  return Math.max(1, tempos(lesson).filter((t) => bpm >= t).length);
}

export const noteSeconds = (level) => NOTE_SECONDS[level - 1];
export const quizSeconds = (lesson, level) => (answersOnNeck(lesson) ? NECK_SECONDS : NOTE_SECONDS)[level - 1];
export const bendRule = (level) => BENDS[level - 1];

/** За скільки секунд зіграти останній крок знайомства; null — без поспіху. */
export function guideSeconds(lesson, level) {
  const step = STEP_SECONDS[level - 1];
  return step && Math.round(lesson.steps.at(-1).targets.length * step);
}

/** Умова рівня одним рядком. */
export function levelRule(lesson, level) {
  if (lesson.bpm) return `${tempos(lesson)[level - 1]} BPM`;
  if (lesson.kind === 'notes') return noteSeconds(level) ? `${noteSeconds(level)} с на ноту` : 'Без таймера';
  if (lesson.kind === 'quiz') return quizSeconds(lesson, level) ? `${quizSeconds(lesson, level)} с на відповідь` : 'Без таймера';
  if (lesson.kind === 'bend') return `±${Math.round(bendRule(level).tolerance * 100)} центів`;
  return guideSeconds(lesson, level) ? `За ${guideSeconds(lesson, level)} с` : 'Без поспіху';
}
