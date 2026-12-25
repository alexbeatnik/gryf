// Бейджі. Кожна родина має три ступені, як і рівні: базовий, середній, майстер.
// Будь-який бейдж можна отримувати знову й знову: рахуємо, скільки разів виконано його умову. Чистий код.

import { TRACKS } from './lessons.js';
import { TASK_KINDS } from './tasks.js';

const LEVEL_WORDS = ['на базовому рівні', 'на середньому рівні', 'на рівні майстра'];

/** Лічильник -> { count — скільки разів отримано, done з need — скільки вже є до наступного разу }. */
const every = (total = 0, need = 1) => ({ count: Math.floor(total / need), done: total % need, need });

/** Набір уроків: бейдж дають, коли кожен із них знову пройдено на цьому рівні. */
function circle(lessons, data, tier) {
  const passes = lessons.map((l) => data.progress[l.id]?.passes[tier] ?? 0);
  const count = Math.min(...passes);
  return { count, done: passes.filter((n) => n > count).length, need: lessons.length };
}

/** Дні поспіль: кожна серія дає по бейджу за кожні need днів. */
function daysInRow(data, need) {
  let count = 0;
  let run = 0;
  let previous = null;
  for (const day of Object.keys(data.practice).sort()) {
    run = previous && Date.parse(day) - Date.parse(previous) === 86400000 ? run + 1 : 1;
    if (run % need === 0) count++;
    previous = day;
  }
  return { count, done: run % need, need };
}

const counter = (id, title, icon, needs, how, key = id) => ({
  id, title, icon, how: needs.map(how), state: (data, tier) => every(data.counters[key], needs[tier]),
});
const tiered = (id, title, icon, how, counts) => ({ id, title, icon, how, state: (data, tier) => every(counts(data)?.[tier]) });

const KINDS = [
  { id: 'scale', title: 'Знавець гам', icon: 'scale', what: 'гам', fits: (l) => l.scale },
  { id: 'melody', title: 'Мелодист', icon: 'melody', what: 'мелодій', fits: (l) => l.kind === 'melody' && !l.scale },
  { id: 'rhythm', title: 'Живий метроном', icon: 'pulse', what: 'ритмів', fits: (l) => l.kind === 'rhythm' },
  { id: 'notes', title: 'Читач нот', icon: 'note', what: 'уроків із нотами', fits: (l) => l.kind === 'notes' },
  { id: 'guide', title: 'Чіпкі пальці', icon: 'hand', what: 'акордів і знайомств', fits: (l) => l.kind === 'guide' },
  { id: 'bend', title: 'Підтяжка', icon: 'bend', what: 'підтяжок', fits: (l) => l.kind === 'bend' },
  { id: 'jam', title: 'Імпровізатор', icon: 'jam', what: 'джемів', fits: (l) => l.kind === 'jam' },
  { id: 'quiz', title: 'Знавець нот', icon: 'quiz', what: 'уроків без гітари', fits: (l) => l.kind === 'quiz' },
];
const PER_KIND = 5;
const TRACK_ICONS = { basics: 'lessons', silent: 'quiz', classic: 'lyre', scales: 'scale', songs: 'melody', blues: 'moon', rock: 'bolt', metal: 'nut', funk: 'glasses', reggae: 'sun', fingerstyle: 'hand', jazz: 'hat' };

export const BADGE_GROUPS = [
  {
    title: 'Щоденні задачі',
    families: [
      ...Object.entries(TASK_KINDS).map(([kind, { title, icon }]) =>
        tiered(`task-${kind}`, title, icon, LEVEL_WORDS.map((on) => `Виконай таку задачу ${on}`), (data) => data.tasksDone[kind])),
      counter('day', 'Повний день', 'calendar', [1, 7, 30], (n) => (n === 1 ? 'Виконай усі задачі дня' : `Виконай усі задачі ${n} днів`)),
      counter('goal', 'Ціль дня', 'flag', [1, 7, 30], (n) => (n === 1 ? 'Досягни денної цілі' : `Досягни денної цілі ${n} разів`)),
      { id: 'days', title: 'Щодня з гітарою', icon: 'flame', how: [3, 7, 30].map((n) => `Грай ${n === 3 ? '3 дні' : `${n} днів`} поспіль`), state: (data, tier) => daysInRow(data, [3, 7, 30][tier]) },
    ],
  },
  {
    title: 'Майстерність',
    families: [
      counter('known', 'Знаю ноти', 'key', [3, 10, 25], (n) => `Вивчи ${n} нот`.replace('3 нот', '3 ноти')),
      tiered('row', 'Серія', 'chain', [10, 20, 40].map((n) => `${n} нот поспіль без помилки`), (data) => data.counters.row),
      tiered('clean', 'Сто відсотків', 'spark', LEVEL_WORDS.map((on) => `Зіграй на 100 % ${on}`), (data) => data.counters.clean),
      counter('recall', 'Без нот', 'memory', [1, 5, 20], (n) => (n === 1 ? 'Зіграй мелодію з пам’яті без помилок' : `${n} разів зіграй з пам’яті без помилок`)),
      counter('hits', 'Ноти за плечима', 'note', [100, 1000, 5000], (n) => `Зіграй ${n} правильних нот`),
      counter('record', 'Вище за себе', 'record', [3, 10, 30], (n) => `Побий ${n} власних рекордів`.replace('3 власних рекордів', '3 власні рекорди')),
      counter('drill', 'Робота над тактом', 'bar', [3, 10, 30], (n) => `Відпрацюй ${n} тактів окремо`.replace('3 тактів', '3 такти')),
      counter('warmup', 'Розігріті пальці', 'hand', [1, 10, 50], (n) => (n === 1 ? 'Зіграй розминку до кінця' : `Зіграй розминку ${n} разів`)),
      counter('laps', 'Повторення', 'repeat', [5, 25, 100], (n) => `${n} разів пройди знайомий урок знову`),
      counter('early', 'Рання струна', 'sun', [1, 5, 20], (n) => (n === 1 ? 'Пограй до дев’ятої ранку' : `${n} разів пограй до дев’ятої ранку`)),
      counter('late', 'Вечірній концерт', 'moon', [1, 5, 20], (n) => (n === 1 ? 'Пограй після дев’ятої вечора' : `${n} разів пограй після дев’ятої вечора`)),
      counter('weekend', 'Вихідні з гітарою', 'calendar', [1, 5, 20], (n) => (n === 1 ? 'Пограй у вихідний' : `Пограй ${n} вихідних днів`)),
      counter('back', 'З поверненням', 'repeat', [1, 3, 10], (n) => (n === 1 ? 'Повернися до гри після перерви' : `${n === 3 ? '3 рази' : `${n} разів`} повернися до гри після перерви`)),
    ],
  },
  {
    title: 'Види вправ',
    families: KINDS.map(({ id, title, icon, what, fits }) => {
      const ids = TRACKS.flatMap((t) => t.lessons).filter(fits).map((l) => l.id);
      return {
        id: `kind-${id}`, title, icon, how: LEVEL_WORDS.map((on) => `Пройди ${PER_KIND} ${what} ${on}`),
        state: (data, tier) => every(ids.reduce((sum, key) => sum + (data.progress[key]?.passes[tier] ?? 0), 0), PER_KIND),
      };
    }),
  },
  {
    title: 'Програми',
    families: TRACKS.map((track) => ({
      id: `track-${track.id}`, title: track.title, icon: TRACK_ICONS[track.id],
      how: LEVEL_WORDS.map((on) => `Пройди всю програму ${on}`),
      state: (data, tier) => circle(track.lessons, data, tier),
    })),
  },
  ...TRACKS.map((track) => ({
    title: `Розділи: ${track.title}`,
    families: track.chapters.map((chapter, i) => ({
      // Розділи з key додано пізніше: без них номери решти, а з ними й здобуті бейджі, не зсуваються.
      id: `chapter-${track.id}-${chapter.key ?? track.chapters.slice(0, i + 1).filter((c) => !c.key).length}`, title: chapter.title, icon: TRACK_ICONS[track.id], number: i + 1,
      how: LEVEL_WORDS.map((on) => `Пройди весь розділ ${on}`),
      state: (data, tier) => circle(chapter.lessons, data, tier),
    })),
  })),
];

export const FAMILIES = BADGE_GROUPS.flatMap((g) => g.families);
export const BADGES_TOTAL = FAMILIES.length * 3;

/** «row:2» -> { family, tier } */
export function badgeOf(id) {
  const [family, tier] = id.split(':');
  const found = FAMILIES.find((f) => f.id === family);
  return found && { family: found, tier: Number(tier) };
}

/** Скільки разів виконано умову кожного бейджа. Ключ — «родина:ступінь». */
export function countBadges(data) {
  const counts = {};
  for (const family of FAMILIES) {
    for (const tier of [1, 2, 3]) {
      const { count } = family.state(data, tier - 1);
      if (count) counts[`${family.id}:${tier}`] = count;
    }
  }
  return counts;
}
