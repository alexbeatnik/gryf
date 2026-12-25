// Прогрес: рівні, лічильники, задачі дня й бейджі. Чистий код без сховища й годинника, щоб перевіряти тестами.

import { countBadges } from './badges.js';
import { LESSONS, TRACKS, trackOf } from './lessons.js';
import { answerNote } from './note-knowledge.js';
import { IN_A_ROW, isLocked, makeTasks, solves } from './tasks.js';

export const emptyProgress = () => ({
  progress: {}, // id уроку -> { level, best: [рекорд кожного рівня { percent, bpm }], passes: [скільки разів пройдено на рівні, не нижчому за цей] }
  attempts: {}, // id уроку -> остання спроба { mode, percent, bpm, level, tried, day }
  guideSteps: {}, // id уроку -> поточний крок знайомства
  notes: {}, // ключ ноти -> { seen, right, run, learned, day }
  quiz: {}, // запитання без гітари -> { seen, right }
  practice: {}, // «2026-12-17» -> скільки вправ закінчено
  counters: { row: [0, 0, 0], clean: [0, 0, 0] }, // решта лічильників — числа, з'являються самі
  tasksDone: {}, // вид задачі -> скільки виконано на кожному рівні
  daily: null, // { day, tasks }
  awards: {}, // «родина:ступінь» -> { count, day }
  playedAt: null, // коли грали востаннє, мс
});

export const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const DAY_MS = 86400000;

export const levelOf = (data) => (lesson) => data.progress[lesson.id]?.level ?? 0;
export const learnedNotes = (data) => Object.values(data.notes).filter((s) => s.learned).length;

/** Що треба для рівня гравця: уроки на попередньому рівні й вивчені ноти. */
const PLAYER_NEEDS = [{ lessons: 0, notes: 0 }, { lessons: 20, notes: 10 }, { lessons: 40, notes: 20 }];

/** Рівень гравця: { level, need: { lessons, notes } — скільки ще до наступного, або null }. */
export function playerLevel(data) {
  const at = (level) => LESSONS.filter((l) => levelOf(data)(l) >= level).length;
  const notes = learnedNotes(data);
  const left = (level) => ({ lessons: Math.max(0, PLAYER_NEEDS[level].lessons - at(level)), notes: Math.max(0, PLAYER_NEEDS[level].notes - notes) });
  for (const level of [1, 2]) {
    const need = left(level);
    if (need.lessons || need.notes) return { level, need };
  }
  return { level: 3, need: null };
}

/** Програма, якою людина йде: та, де грали останнього разу. */
export function currentTrack(data) {
  const last = data.lastLesson && LESSONS.find((l) => l.id === data.lastLesson);
  return last ? trackOf(last) : TRACKS[0];
}

/** Задачі на цей день. Створюємо раз і тримаємо до ночі. */
export function dailyTasks(data, day) {
  if (data.daily?.day !== day) {
    data.daily = { day, tasks: makeTasks({ day, levelOf: levelOf(data), player: playerLevel(data).level, current: currentTrack(data), stats: data.notes }) };
  }
  return data.daily.tasks;
}

const add = (counters, key, n = 1) => (counters[key] = (counters[key] ?? 0) + n);

export function recordNote(data, key, clean, now) {
  const before = data.notes[key]?.run ?? 0;
  const after = (data.notes[key] = answerNote(data.notes[key], clean, dayKey(now)));
  // Забув і вивчив знову — теж рахується: бейдж за ноти можна отримувати кілька разів.
  if (before < 2 && after.run === 2) add(data.counters, 'known');
}

function countDay(data, day, now) {
  const { counters, practice } = data;
  const first = !practice[day];
  if (first) {
    const last = Object.keys(practice).sort().at(-1);
    if (last && Date.parse(day) - Date.parse(last) > 3 * DAY_MS) add(counters, 'back');
    if ([0, 6].includes(now.getDay())) add(counters, 'weekend');
  }
  const once = (key) => {
    if (counters[`${key}Day`] === day) return;
    counters[`${key}Day`] = day;
    add(counters, key);
  };
  if (now.getHours() >= 5 && now.getHours() < 9) once('early');
  if (now.getHours() >= 21) once('late');
  practice[day] = (practice[day] ?? 0) + 1;
  return practice[day];
}

function countResult(data, event) {
  const entry = (data.progress[event.lesson] ??= { level: 0, best: [null, null, null], passes: [0, 0, 0] });
  const old = entry.best[event.tried - 1];
  const better = !old || event.percent > old.percent || (event.percent === old.percent && (event.bpm ?? 0) > (old.bpm ?? 0));
  if (better) entry.best[event.tried - 1] = { percent: event.percent, bpm: event.bpm };
  if (old && better) add(data.counters, 'record');
  if (event.level && event.level <= entry.level) add(data.counters, 'laps');
  for (let i = 0; i < event.level; i++) entry.passes[i]++;
  if (event.level && event.percent === 100) data.counters.clean[event.level - 1]++;
  const raised = event.level > entry.level;
  entry.level = Math.max(entry.level, event.level);
  return { record: Boolean(old && better), raised };
}

/**
 * Записує зігране й каже, що з того вийшло. event:
 *   lesson — id уроку; null для нот дня
 *   mode — scored (залік) | free | learn | recall (без метронома) | notes (вивчення нот) | bar (один такт) | warmup (розминка)
 *   percent, bpm — результат; streak — найдовша серія без помилок; hits — правильних нот
 *   tried — рівень, на якому грали; level — рівень, який зараховано, 0 — жодного
 *   bar — номер такту від нуля
 * Повертає { count, goal, record, raised, badges: [{ id, count }], tasks: [виконані щойно], allTasks }.
 */
export function applyEvent(data, event, { now, goal }) {
  const day = dayKey(now);
  const e = { lesson: null, percent: null, bpm: null, streak: 0, hits: 0, tried: 1, level: 0, ...event };
  const tasks = dailyTasks(data, day);
  const { counters } = data;
  let count = data.practice[day] ?? 0;
  let outcome = { record: false, raised: false };

  // Один такт і розминка — ще не вправа, тож у денну ціль не йдуть.
  if (e.mode === 'bar') add(counters, 'drill');
  else if (e.mode === 'warmup') add(counters, 'warmup');
  else {
    count = countDay(data, day, now);
    if (count === goal) add(counters, 'goal');
  }
  if (e.lesson && !['bar', 'notes'].includes(e.mode)) {
    data.lastLesson = e.lesson;
    data.attempts[e.lesson] = { mode: e.mode, percent: e.percent, bpm: e.bpm, level: e.level, tried: e.tried, day };
    delete data.guideSteps[e.lesson];
    if (e.mode === 'scored') outcome = countResult(data, e);
  }
  IN_A_ROW.forEach((need, i) => e.streak >= need && counters.row[i]++);
  if (e.hits) add(counters, 'hits', e.hits);
  if (e.mode === 'recall' && e.percent === 100) add(counters, 'recall');

  const solved = [];
  for (const task of tasks) {
    if (task.done || isLocked(tasks, task) || !solves(task, e, data.notes, day)) continue;
    task.done = true;
    solved.push(task);
    (data.tasksDone[task.kind] ??= [0, 0, 0])[task.level - 1]++;
  }
  const allTasks = solved.length > 0 && tasks.every((t) => t.done);
  if (allTasks) add(counters, 'day');

  // Отримане лишається назавжди, навіть якщо в нових версіях у розділі з'являться уроки.
  const badges = [];
  for (const [id, n] of Object.entries(countBadges(data))) {
    if (n <= (data.awards[id]?.count ?? 0)) continue;
    data.awards[id] = { count: n, day };
    badges.push({ id, count: n });
  }
  return { count, goal, ...outcome, badges, tasks: solved, allTasks };
}
