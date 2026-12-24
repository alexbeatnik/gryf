// Які ноти людина вже знає, а які час вчити. Середній рівень і майстер відкриваються лише тоді,
// коли всі ноти уроку знайомі: інакше пальці вчать лади, а не музику. Чистий код.

import { parseBars } from './score.js';
import { placeNote } from './theory.js';

/** Стільки разів поспіль треба зіграти ноту без підказки, щоб вважати її вивченою. Помилка скидає рахунок. */
export const KNOWN = 2;
export const DAILY_NOTES = 3;
const REFRESH_DAYS = 3; // за стільки днів вивчену ноту варто згадати

// Порядок вивчення: відкриті струни, далі від тонких струн до товстих, наприкінці дієзи.
export const NOTE_PATH = [
  'E4', 'B3', 'G3', 'D3', 'A2', 'E2',
  'F4', 'G4', 'C4', 'D4', 'A3', 'E3', 'F3', 'B2', 'C3', 'F2', 'G2',
  'F#4', 'C#4', 'G#3', 'F#3', 'C#3', 'G#4', 'D#4', 'D#3', 'A#2', 'G#2', 'F#2',
];

/** Та сама нота біля голівки й у позиції — різні навички, тож і рахунок окремий. */
export const noteKey = (name, position = null) => (position ? `${name}/${position}` : name);

/** «F4/5» -> { name: 'F4', position: 5 } */
export function parseKey(key) {
  const [name, position] = key.split('/');
  return { name, position: position ? Number(position) : null };
}

/** Місце ноти на грифі разом із ключем, за яким ведемо рахунок. */
export function placeOf(key) {
  const { name, position } = parseKey(key);
  return { key, ...placeNote(name, position) };
}

export const isKnown = (stat) => (stat?.run ?? 0) >= KNOWN;

/** Відповідь у тренуванні: true — без підказки з першого разу, false — помилка, null — була підказка або забракло часу. */
export function answerNote(stat, clean, day) {
  const s = stat ?? { seen: 0, right: 0, run: 0, learned: false, day: null };
  const run = clean === null ? s.run : clean ? s.run + 1 : 0;
  return { seen: s.seen + 1, right: s.right + (clean ? 1 : 0), run, learned: s.learned || run >= KNOWN, day: clean ? day : s.day };
}

/** Ноти мелодії від низьких до високих. У вправах без висоти порожньо. */
export function lessonNotes(lesson) {
  if (lesson.kind !== 'melody') return [];
  const notes = parseBars(lesson.bars, lesson.beats, lesson.position).filter((i) => i.kind === 'note');
  return [...new Map(notes.sort((a, b) => a.midi - b.midi).map((n) => [noteKey(n.name, lesson.position), n])).keys()];
}

/** Ноти уроку, які ще треба вивчити. Порожньо — вищі рівні відкрито. Відкрите не закриваємо, навіть якщо ноту забуто. */
export const unknownNotes = (lesson, stats) => lessonNotes(lesson).filter((key) => !stats[key]?.learned);

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/** Ноти дня: одну давню згадати, решту вивчити. Коли знайомі всі — повторюємо ті, які найдовше не грали. */
export function dailyNotes(stats, day) {
  const fresh = (key) => stats[key]?.day === day && isKnown(stats[key]);
  const byAge = NOTE_PATH.filter((key) => isKnown(stats[key]) && !fresh(key)).sort((a, b) => stats[a].day.localeCompare(stats[b].day));
  const stale = byAge.filter((key) => daysBetween(stats[key].day, day) >= REFRESH_DAYS).slice(0, 1);
  const unknown = NOTE_PATH.filter((key) => !isKnown(stats[key]));
  return [...new Set([...stale, ...unknown, ...byAge])].slice(0, DAILY_NOTES);
}

/** Чи нота сьогодні вже здана: вивчена й зіграна без підказки. */
export const doneToday = (stat, day) => isKnown(stat) && stat.day === day;
