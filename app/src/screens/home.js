import { lessonArt } from '../art.js';
import { KIND_LABEL, TRACKS } from '../lessons.js';
import { levelInfo, LEVELS, tempos, TOP } from '../levels.js';
import { lessonHref, nextStep, suggestions, trackLevel } from '../path.js';
import { describeTask, isLocked, TASK_KINDS, taskHref } from '../tasks.js';
import { h, icon, plural, toggle } from '../ui.js';
import { WARMUP_BPM } from '../warmup.js';

const WEEKDAY = new Intl.DateTimeFormat('uk', { weekday: 'short' });
const DATE = new Intl.DateTimeFormat('uk', { weekday: 'long', day: 'numeric', month: 'long' });
const FILTERS = [['all', 'Усі'], ['todo', 'До проходження'], ['done', 'Пройдені']];
const libraryState = new Map();

// Прибираємо наголоси в латинських назвах, зберігаючи українські «ї» та «й».
const normalize = (text) => text.toLocaleLowerCase('uk').normalize('NFD')
  .replace(/([a-z])\p{M}+/gu, '$1').normalize('NFC').replace(/[’'ʼ]/g, '').replace(/[.,!?«»]/g, ' ');
const exercises = (n) => plural(n, 'вправа', 'вправи', 'вправ');
const lessons = (n) => plural(n, 'урок', 'уроки', 'уроків');

/** Рівень гравця й скільки лишилося до наступного. */
function playerPanel(store) {
  const { level, need } = store.player();
  const left = need && [need.lessons && lessons(need.lessons), need.notes && plural(need.notes, 'нота', 'ноти', 'нот')].filter(Boolean).join(' і ');
  return h('div', { class: 'player-level' }, h('h3', {}, 'Твій рівень'), h('strong', {}, levelInfo(level).name),
    h('p', {}, need ? `До ${level === 1 ? 'середнього' : 'майстра'} ще ${left}` : 'Найвищий. Тепер бейджі й нові програми'),
  );
}

/** Задачі на сьогодні. Поки не здано ноти, решту закрито. */
function dailyTasks(store) {
  const tasks = store.tasks();
  const done = tasks.filter((t) => t.done).length;
  return h('section', { class: 'daily-tasks', 'aria-labelledby': 'tasks-heading' },
    h('div', { class: 'section-head' },
      h('h2', { id: 'tasks-heading' }, 'Задачі на сьогодні'),
      h('p', {}, done === tasks.length ? 'Усе виконано! Нові — завтра' : `${done} з ${tasks.length}`),
      h('a', { href: '#/badges' }, icon('medal'), 'Мої бейджі'),
    ),
    h('ol', {}, tasks.map((task) => {
      const { title, icon: symbol } = TASK_KINDS[task.kind];
      const { what, where } = describeTask(task);
      const locked = !task.done && isLocked(tasks, task);
      const body = [
        h('span', { class: 'task-icon' }, icon(task.done ? 'check' : locked ? 'lock' : symbol)),
        h('span', { class: 'task-body' }, h('small', {}, title), h('strong', {}, where), h('span', {}, locked ? 'Відкриється після нот дня' : what)),
        task.done && h('span', { class: 'sr-only' }, 'Виконано'),
      ];
      return h('li', { class: task.done ? 'done' : locked ? 'locked' : '' }, locked ? h('div', { class: 'task' }, body) : h('a', { class: 'task', href: taskHref(task) }, body));
    })),
  );
}

/** Те, з чого зручно починати заняття, і те, що можна робити без гітари. */
function quickStart(store) {
  const silent = nextStep(TRACKS.find((t) => t.id === 'silent'), store.level);
  const card = (href, symbol, small, title, text) => h('li', {}, h('a', { class: 'task', href },
    h('span', { class: 'task-icon' }, icon(symbol)), h('span', { class: 'task-body' }, h('small', {}, small), h('strong', {}, title), h('span', {}, text))));
  return h('section', { class: 'quick-start', 'aria-labelledby': 'quick-heading' },
    h('div', { class: 'section-head' }, h('h2', { id: 'quick-heading' }, 'Швидкий старт')),
    h('ul', {},
      card('#/tuner', 'tuner', 'Спершу', 'Настроїти гітару', 'Шість струн, пів хвилини'),
      card('#/warmup', 'hand', 'Перед грою', 'Розминка 1–2–3–4', `Кожна струна туди й назад, ${store.settings.warmupBpm ?? WARMUP_BPM} уд/хв`),
      card(silent ? lessonHref(silent.lesson, silent.level, store.level) : '#/silent', 'quiz', 'Без гітари', silent?.lesson.title ?? 'Ноти без гітари', 'Дванадцять запитань про ноти'),
    ),
  );
}

function progressPanel(store, week) {
  const today = week.at(-1).count;
  const status = h('p', { class: 'goal-status', role: 'status' });
  const progress = h('progress', { 'aria-label': 'Денна ціль' });
  const goal = h('select', { 'aria-label': 'Денна ціль', onchange: () => {
    store.set({ dailyGoal: Number(goal.value) });
    update();
  } }, [1, 2, 3, 5].map((n) => h('option', { value: String(n), selected: store.settings.dailyGoal === n }, exercises(n))));
  function update() {
    const target = store.settings.dailyGoal;
    progress.max = target;
    progress.value = Math.min(target, today);
    const total = target === 1 ? 'з 1 вправи' : `з ${target} вправ`;
    status.replaceChildren(h('strong', {}, today), h('span', {}, today >= target ? 'Ціль виконано!' : total));
  }
  update();
  const weeklyCount = week.reduce((sum, { count }) => sum + count, 0);
  const max = Math.max(1, ...week.map(({ count }) => count));

  return h(
    'section', { class: 'practice-overview', 'aria-labelledby': 'practice-heading' },
    h('div', { class: 'goal-heading' }, h('h2', { id: 'practice-heading' }, 'Ціль на день'), goal),
    status, progress,
    h('div', { class: 'week-heading' }, h('h3', {}, 'Останні 7 днів'), h('span', {}, exercises(weeklyCount))),
    h('ol', { class: 'week', 'aria-label': 'Заняття за останні сім днів' }, week.map(({ date, count }, i) => {
      const day = h('li', { class: count ? 'on' : '', title: `${DATE.format(date)} · ${exercises(count)}`, 'aria-current': i === 6 && 'date' },
        h('span', { class: 'day-bar', 'aria-hidden': 'true' }),
        h('span', { 'aria-hidden': 'true' }, WEEKDAY.format(date)),
        h('span', { class: 'sr-only' }, `${DATE.format(date)}, ${exercises(count)}`),
      );
      day.style.setProperty('--height', `${count / max * 100}%`);
      return day;
    })),
    playerPanel(store),
  );
}

export function homeScreen({ store, updateNotice }, track) {
  const levelOf = store.level;
  const step = nextStep(track, levelOf);
  const next = step?.lesson;
  const begun = track.lessons.some((lesson) => levelOf(lesson) > 0);
  const attempt = next && store.last(next.id);
  const started = next && (attempt || store.guideStep(next.id) > 0) && step.level === 1;
  const week = store.week();
  const ideas = begun ? suggestions(track, { levelOf, last: (lesson) => store.last(lesson.id), day: store.today() }) : [];
  let prompt = next?.text ?? 'Програму пройдено на всіх рівнях. Повертайся до улюблених вправ або починай нову.';
  if (attempt?.mode === 'scored' && !attempt.level && attempt.bpm && next.bars) {
    prompt = `Минула спроба — ${attempt.percent} % при ${attempt.bpm} BPM. Спробуй ${Math.max(40, attempt.bpm - 12)} BPM та зіграй рівно від початку до кінця.`;
  } else if (step?.level > 1) {
    prompt = `Цей урок уже знайомий. Тепер зіграй його ${levelInfo(step.level).on}${next.bpm ? `: ${tempos(next)[step.level - 1]} BPM` : ''}.`;
  } else if (attempt?.mode === 'free' || attempt?.mode === 'learn') {
    prompt = 'Усі ноти вже на місці. Тепер спробуй з метрономом. Почни з комфортного темпу й тримай рівний пульс.';
  }
  const songs = ['songs', 'classic'].includes(track.id);
  const state = libraryState.get(track.id) ?? { query: '', filter: 'all', level: null, chapter: '', short: false };
  libraryState.set(track.id, state);
  // Бібліотека відкривається на рівні, яким людина йде; інший можна вибрати.
  const shownLevel = () => state.level ?? Math.min(TOP, trackLevel(track, levelOf));

  const search = h('input', { type: 'search', id: 'lesson-search', value: state.query, placeholder: songs ? 'Назва або автор' : 'Знайти урок', oninput: update });
  const chapterSelect = songs && h('select', { 'aria-label': 'Розділ мелодій', onchange: update },
    h('option', { value: '' }, 'Усі розділи'),
    track.chapters.map(({ title }) => h('option', { value: title, selected: state.chapter === title }, title)),
  );
  const shortSongs = songs && toggle('До 8 тактів включно', state.short, update);
  const shortInput = songs && shortSongs.querySelector('input');
  function resetFilters() {
    search.value = '';
    state.filter = 'all';
    if (songs) {
      chapterSelect.value = '';
      shortInput.checked = false;
    }
    update();
    search.focus();
  }
  const count = h('p', { class: 'library-count muted', role: 'status' });
  const clearSongs = songs && h('button', { type: 'button', class: 'quiet', onclick: resetFilters }, icon('close'), 'Скинути');
  const filters = FILTERS.map(([value, label]) => h('button', {
    type: 'button', onclick: () => { state.filter = value; update(); },
  }, label));
  const empty = h('div', { class: 'library-empty' },
    icon('search'), h('h3', {}, 'Уроків не знайдено'),
    h('button', { type: 'button', onclick: resetFilters }, 'Скинути фільтри'),
  );

  // Уроків багато, і легко шукати не в тій програмі: показуємо збіги з решти.
  const others = TRACKS.filter((t) => t !== track).flatMap((t) => t.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({
    lesson, track: t, text: normalize([lesson.title, lesson.aliases, chapter.title].join(' ')),
  }))));
  const elsewhere = h('section', { class: 'elsewhere', hidden: true });

  const levelTabs = LEVELS.map(({ name }, i) => h('button', { type: 'button', onclick: () => { state.level = i + 1; drawChapters(); } }, name));
  const total = h('div', { class: 'course-total' });
  const list = h('div');
  let chapters = [];

  function drawChapters() {
    const level = shownLevel();
    const passed = (lesson) => levelOf(lesson) >= level;
    chapters = track.chapters.map((chapter) => {
      const cards = chapter.lessons.map((lesson) => {
        const best = store.best(lesson.id, level);
        const complete = passed(lesson);
        const kind = lesson.scale ? 'Гама' : KIND_LABEL[lesson.kind];
        const meta = songs ? `${plural(lesson.bars.length, 'такт', 'такти', 'тактів')} · ${tempos(lesson)[level - 1]} BPM` : kind;
        const element = h(
          'li', {},
          h('a', { href: lessonHref(lesson, level, levelOf), class: `card${complete ? ' done' : ''}${lesson === next && level === step.level ? ' next' : ''}` },
            h('span', { class: 'card-art', 'data-kind': lesson.kind }, lessonArt(lesson),
              complete && h('span', { class: 'badge' }, icon('check'), h('span', { class: 'sr-only' }, 'Пройдено')),
            ),
            h('span', { class: 'card-body' },
              h('span', { class: 'card-meta' }, meta,
                best && lesson.kind !== 'guide' && h('span', { class: 'best' }, `${best.percent} %${best.bpm ? ` · ${best.bpm} BPM` : ''}`),
              ),
              h('strong', {}, lesson.title),
              h('span', { class: 'card-levels', title: `Пройдено рівнів: ${levelOf(lesson)} з ${TOP}` }, LEVELS.map((_, i) => h('i', { class: i < levelOf(lesson) ? 'on' : '' }))),
            ),
            icon('upRight'),
          ),
        );
        return { element, complete, lesson, text: normalize([lesson.title, lesson.aliases, lesson.text, kind, chapter.title].join(' ')) };
      });
      const complete = cards.filter((card) => card.complete).length;
      const element = h('section', { class: 'chapter' },
        h('div', { class: 'chapter-heading' }, h('h3', {}, chapter.title),
          h('span', { class: 'chapter-progress', 'aria-label': `Пройдено ${complete} з ${cards.length} уроків` }, `${complete} / ${cards.length}`),
        ),
        h('ul', { class: 'cards' }, cards.map((card) => card.element)),
      );
      return { element, cards, title: chapter.title };
    });
    levelTabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i + 1 === level)));
    total.textContent = `Пройдено ${track.lessons.filter(passed).length} з ${track.lessons.length}`;
    list.replaceChildren(...chapters.map((chapter) => chapter.element));
    update();
  }

  function update() {
    state.query = search.value;
    if (songs) {
      state.chapter = chapterSelect.value;
      state.short = shortInput.checked;
    }
    const words = normalize(state.query).trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const { element, cards, title } of chapters) {
      let visible = 0;
      for (const card of cards) {
        const fits = state.filter === 'all' || card.complete === (state.filter === 'done');
        const shown = fits && (!state.chapter || state.chapter === title) && (!state.short || card.lesson.bars.length <= 8)
          && words.every((word) => card.text.includes(word));
        card.element.hidden = !shown;
        visible += Number(shown);
      }
      element.hidden = !visible;
      matches += visible;
    }
    filters.forEach((button, i) => button.setAttribute('aria-pressed', String(FILTERS[i][0] === state.filter)));
    empty.hidden = matches > 0;
    const found = state.query.trim().length > 1 ? others.filter(({ text }) => words.every((word) => text.includes(word))).slice(0, 8) : [];
    elsewhere.hidden = !found.length;
    elsewhere.replaceChildren(h('h3', {}, 'В інших програмах'), h('ul', {}, found.map(({ lesson, track: { title } }) => h('li', {},
      h('a', { href: lessonHref(lesson, 1, levelOf) }, h('span', {}, h('strong', {}, lesson.title), h('small', {}, title)), icon('upRight'))))));
    count.hidden = !words.length && state.filter === 'all' && !state.chapter && !state.short;
    if (songs) clearSongs.hidden = count.hidden || !matches;
    const label = lessons(matches);
    if (count.textContent !== label) count.textContent = label;
  }

  drawChapters();
  // Якщо застосунок залишився відкритим на ніч, онови план без перезапуску.
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  const refresh = setTimeout(() => window.dispatchEvent(new Event('hashchange')), midnight - Date.now());
  return {
    destroy: () => clearTimeout(refresh),
    element: h(
      'div', { class: 'home' },
      updateNotice,
      h('div', { class: 'home-overview' },
        h('section', { class: 'hero' },
          h('div', { class: 'hero-text' },
            h('p', { class: 'hero-context' }, track.title, next && h('span', {}, step.level > 1 ? levelInfo(step.level).title : started ? 'У процесі' : begun ? 'Наступний урок' : 'Перший урок')),
            h('h1', {}, next?.title ?? 'Усі рівні пройдено'),
            h('p', {}, prompt),
            next && h('a', { href: lessonHref(next, step.level, levelOf), class: 'button primary big' }, icon('play'), begun || started ? 'Продовжити' : 'Почати'),
          ),
        ),
        progressPanel(store, week),
      ),
      dailyTasks(store),
      quickStart(store),
      ideas.length > 0 && h('section', { class: 'next-ideas', 'aria-labelledby': 'ideas-heading' },
        h('div', { class: 'section-head' }, h('h2', { id: 'ideas-heading' }, 'Що ще пройти')),
        h('ul', {}, ideas.map(({ lesson, level, why }) => h('li', {}, h('a', { href: `#/lesson/${lesson.id}/${level}` },
          h('span', {}, h('strong', {}, lesson.title), h('small', {}, `${levelInfo(level).title}. ${why}`)), icon('upRight'),
        )))),
      ),
      h('section', { class: 'library', 'aria-labelledby': 'library-heading' },
        h('div', { class: 'library-head' },
          h('h2', { id: 'library-heading' }, 'Програма уроків'),
          total,
        ),
        h('nav', { class: 'tracks', 'aria-label': 'Програми' }, TRACKS.map((t) =>
          h('a', { href: t.href, 'aria-current': t === track && 'page' }, t.title),
        )),
        h('div', { class: 'library-tools' },
          h('label', { class: 'lesson-search' }, icon('search'), h('span', { class: 'sr-only' }, 'Знайти урок'), search),
          h('div', { class: 'library-filters library-levels', role: 'group', 'aria-label': 'Рівень уроків' }, levelTabs),
          h('div', { class: 'library-filters', role: 'group', 'aria-label': 'Статус уроку' }, filters),
        ),
        songs ? h('div', { class: 'library-tools song-tools' }, chapterSelect, shortSongs, count, clearSongs) : count,
        !begun && track.note && h('p', { class: 'track-note' }, track.note),
        empty,
        list,
        elsewhere,
      ),
    ),
  };
}
