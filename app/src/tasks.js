// Задачі дня. Перша — ноти: решта рахується лише після неї. Складність залежить від рівня гравця.
// Набір залежить тільки від дати й прогресу, тож протягом дня не змінюється. Чистий код.

import { LESSONS, trackOf, TRACKS } from './lessons.js';
import { levelInfo, tempos, TOP } from './levels.js';
import { dailyNotes, doneToday, parseKey, unknownNotes } from './note-knowledge.js';
import { nextStep } from './path.js';
import { parseBars } from './score.js';
import { solfege } from './theory.js';

export const IN_A_ROW = [10, 20, 40];
const RECALL = [0, 90, 100]; // скільки відсотків нот із першого разу треба з пам'яті
const CLEAN = [90, 95, 100];

export const TASK_KINDS = {
  notes: { title: 'Ноти дня', icon: 'note' },
  step: { title: 'Крок уперед', icon: 'steps' },
  bar: { title: 'Такт дня', icon: 'bar' },
  melody: { title: 'Мелодія дня', icon: 'melody' },
  scale: { title: 'Гама дня', icon: 'scale' },
  rhythm: { title: 'Ритм дня', icon: 'pulse' },
  memory: { title: 'З пам’яті', icon: 'memory' },
  row: { title: 'Без збою', icon: 'chain' },
  clean: { title: 'Чиста гра', icon: 'spark' },
};

const lessonOf = (id) => LESSONS.find((l) => l.id === id);
const noteCount = (lesson) => (lesson.bars ? parseBars(lesson.bars, lesson.beats, lesson.position).filter((i) => i.kind !== 'rest').length : 0);

/** Випадковість, однакова для того самого дня. */
function seeded(text) {
  let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Такт, який варто відпрацювати окремо: у ньому хоча б три ноти, якщо такі є. */
function barsToPlay(lesson) {
  const counts = lesson.bars.map((bar) => bar.split(' ').filter((t) => !t.startsWith('r')).length);
  const enough = Math.min(3, Math.max(...counts));
  return counts.flatMap((n, i) => (n >= enough ? [i] : []));
}

/** levelOf(lesson) — пройдений рівень, player — рівень гравця, current — програма, якою людина йде, stats — рахунок нот. */
export function makeTasks({ day, levelOf, player, current, stats }) {
  const random = seeded(day);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const used = new Set();
  const free = (list) => list.filter((l) => !used.has(l.id));
  const take = (kind, lesson, level, extra) => {
    if (!lesson) return null;
    used.add(lesson.id);
    return { kind, level, lesson: lesson.id, ...extra, done: false };
  };
  const passed = LESSONS.filter((l) => levelOf(l) > 0);
  // Знайоме граємо на рівень вище, ніж уже вміємо, але не вище за рівень гравця й лише коли ноти вивчено.
  const raise = (lesson) => (unknownNotes(lesson, stats).length ? 1 : Math.min(TOP, player, levelOf(lesson) + 1));
  const scales = TRACKS.find((t) => t.id === 'scales');

  const makers = {
    step() {
      const step = nextStep(current, levelOf) ?? TRACKS.map((t) => nextStep(t, levelOf)).find(Boolean);
      return step && take('step', step.lesson, step.level);
    },
    tune() {
      const known = free(passed.filter((l) => l.kind === 'melody' && !l.scale));
      const lesson = known.length ? pick(known) : free(LESSONS).find((l) => l.kind === 'melody');
      const level = raise(lesson);
      return random() < 0.5 ? take('bar', lesson, level, { bar: pick(barsToPlay(lesson)) }) : take('melody', lesson, level);
    },
    scale() {
      if (passed.length < 3) return null;
      const next = nextStep(scales, levelOf);
      if (next && !used.has(next.lesson.id)) return take('scale', next.lesson, next.level);
      const lesson = pick(free(passed.filter((l) => l.scale)));
      return take('scale', lesson, lesson && raise(lesson));
    },
    rhythm() {
      const lesson = pick(free(passed.filter((l) => l.kind === 'rhythm')));
      return take('rhythm', lesson, lesson && raise(lesson));
    },
    memory: () => take('memory', pick(free(passed.filter((l) => l.kind === 'melody'))), player),
    row() {
      const long = free(passed.filter((l) => noteCount(l) >= IN_A_ROW[player - 1]));
      return long.length ? take('row', pick(long), player) : take('row', lessonOf('open-strings'), 1);
    },
    clean() {
      const lesson = pick(free(passed.filter((l) => l.bars)));
      return take('clean', lesson, lesson && Math.min(player, levelOf(lesson)));
    },
  };

  const keys = dailyNotes(stats, day);
  const notes = { kind: 'notes', level: player, keys, done: false };
  // Найперша зустріч із гітарою важливіша за ноти: спершу її треба взяти в руки.
  if (!passed.length) return [makers.step(), notes, take('bar', lessonOf('first-riff'), 1, { bar: 0 }), makers.row()];
  const tasks = [notes, makers.step(), makers.tune()];
  const extra = ['scale', 'rhythm', 'memory', 'row', 'clean'].map((kind) => [random(), kind]).sort(([a], [b]) => a - b);
  for (const [, kind] of extra) {
    const task = makers[kind]();
    if (task) return [...tasks, task].filter(Boolean);
  }
  return tasks.filter(Boolean);
}

/** Поки ноти дня не здано, інші задачі закрито. */
export const isLocked = (tasks, task) => tasks[0].kind === 'notes' && !tasks[0].done && task !== tasks[0];

/** Що зробити і в якому уроці: { what, where }. */
export function describeTask({ kind, level, lesson: id, bar, keys }) {
  const lesson = id && lessonOf(id);
  const tempo = lesson?.bpm && level > 1 ? `${tempos(lesson)[level - 1]} BPM` : null;
  const what = {
    notes: 'Знайди без підказки',
    step: level > 1 ? `Пройди ${levelInfo(level).on}` : 'Пройди урок',
    bar: [`Такт ${bar + 1} без помилок`, `Такт ${bar + 1} з пам’яті`, `Такт ${bar + 1} двічі з пам’яті`][level - 1],
    melody: tempo ? `Зіграй на ${tempo}` : 'Зіграй від початку до кінця',
    scale: tempo ? `Зіграй на ${tempo}` : 'Зіграй спокійно в такт',
    rhythm: tempo ? `Зіграй на ${tempo}` : 'Зіграй спокійно в такт',
    memory: ['Зіграй без нот', 'Без нот і майже без помилок', 'Без нот і без жодної помилки'][level - 1],
    row: `${IN_A_ROW[level - 1]} нот поспіль без помилки`,
    clean: `Зіграй у такт на ${CLEAN[level - 1]} %`,
  }[kind];
  const where = kind === 'notes' ? keys.map((key) => solfege(parseKey(key).name)).join(', ') : lesson.title;
  return { what, where };
}

/** Куди веде задача. */
export function taskHref({ kind, level, lesson }) {
  if (kind === 'notes') return '#/notes';
  return `#/lesson/${lesson}${lessonOf(lesson).kind === 'guide' && level === 1 ? '' : `/${level}`}`;
}

/** Чи щойно зігране закриває задачу. event описано в progress.js. */
export function solves(task, event, stats, day) {
  if (task.kind === 'notes') return task.keys.every((key) => doneToday(stats[key], day));
  if (event.lesson !== task.lesson) return false;
  const at = task.level - 1;
  switch (task.kind) {
    case 'bar':
      return event.mode === 'bar' && event.bar === task.bar && event.level >= task.level;
    case 'melody':
      return event.level >= task.level || (task.level === 1 && ['free', 'learn', 'recall'].includes(event.mode));
    case 'memory':
      return event.mode === 'recall' && event.percent >= RECALL[at];
    case 'row':
      return event.streak >= IN_A_ROW[at];
    case 'clean':
      return event.mode === 'scored' && event.tried >= task.level && event.percent >= CLEAN[at];
    default:
      return event.level >= task.level;
  }
}

export const taskTrack = (task) => (task.lesson ? trackOf(lessonOf(task.lesson)) : null);
