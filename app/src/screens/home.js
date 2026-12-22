import { lessonArt } from '../art.js';
import { KIND_LABEL, PASS_PERCENT, TRACKS } from '../lessons.js';
import { h, icon, plural } from '../ui.js';

const WEEKDAY = new Intl.DateTimeFormat('uk', { weekday: 'short' });
const DATE = new Intl.DateTimeFormat('uk', { weekday: 'long', day: 'numeric', month: 'long' });
const FILTERS = [['all', 'Усі'], ['todo', 'До проходження'], ['done', 'Пройдені']];
const libraryState = new Map();

const normalize = (text) => text.toLocaleLowerCase('uk').replace(/[’'ʼ]/g, '').normalize('NFC');
const exercises = (n) => plural(n, 'вправа', 'вправи', 'вправ');
const lessons = (n) => plural(n, 'урок', 'уроки', 'уроків');
const href = (lesson) => `#/lesson/${lesson.id}`;

function progressPanel(store, week, onGoal) {
  const today = week.at(-1).count;
  const status = h('p', { class: 'goal-status', role: 'status' });
  const progress = h('progress', { 'aria-label': 'Денна ціль' });
  const goal = h('select', { 'aria-label': 'Денна ціль', onchange: () => {
    store.set({ dailyGoal: Number(goal.value) });
    update();
    onGoal();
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
  );
}

export function homeScreen({ store, updateNotice }, track) {
  const passed = (lesson) => (store.best(lesson.id)?.best ?? 0) >= PASS_PERCENT;
  const pending = track.lessons.filter((lesson) => !passed(lesson));
  const done = track.lessons.length - pending.length;
  const week = store.week();
  const today = week.at(-1).count;
  const next = pending[0];
  const attempt = next && store.last(next.id);
  const started = next && (attempt || store.best(next.id) || store.guideStep(next.id) > 0);
  const plan = h('section', { class: 'daily-plan', 'aria-label': 'План заняття' });
  // Повертай знайому мелодію наступного дня, коли вже було що вивчати.
  const day = store.today();
  const lastDay = (lesson) => store.last(lesson.id)?.day ?? '';
  const review = track.lessons.filter((lesson) => lesson.kind === 'melody' && passed(lesson) && lastDay(lesson) < day)
    .sort((a, b) => lastDay(a).localeCompare(lastDay(b)))[0];
  function showPlan() {
    const left = store.settings.dailyGoal - today;
    const title = left <= 0 ? 'На завтра' : 'План на сьогодні';
    plan.replaceChildren(h('h2', {}, title));
    if (left <= 0) {
      plan.append(h('p', {}, 'Почни з улюбленого фрагмента й спробуй зіграти його з пам’яті.'));
      return;
    }
    const picks = pending.slice(0, left);
    if (review && (left > 1 || !next)) picks.unshift(review);
    if (!picks.length) picks.push(track.lessons.at(-1));
    plan.append(h('ol', {}, picks.slice(0, left).map((lesson, i) =>
      h('li', {}, h('a', { href: href(lesson) },
        h('span', { class: 'plan-index' }, i + 1),
        h('span', {}, lesson === review ? `З пам’яті · ${lesson.title}` : lesson.goal ?? lesson.title),
        icon('upRight'),
      )),
    )));
  }
  showPlan();
  let prompt = next?.text ?? 'Повертайся до улюблених вправ і поступово піднімай темп.';
  if (attempt?.mode === 'free' || attempt?.mode === 'learn') {
    prompt = 'Усі ноти вже на місці. Тепер спробуй з метрономом. Почни з комфортного темпу й тримай рівний пульс.';
  } else if (attempt?.mode === 'scored' && attempt.bpm && next.bars) {
    prompt = `Минула спроба — ${attempt.percent} % при ${attempt.bpm} BPM. Спробуй ${Math.max(40, attempt.bpm - 12)} BPM та зіграй рівно від початку до кінця.`;
  }
  const state = libraryState.get(track.id) ?? { query: '', filter: 'all' };
  libraryState.set(track.id, state);

  const search = h('input', { type: 'search', id: 'lesson-search', value: state.query, placeholder: 'Знайти урок', oninput: update });
  const count = h('p', { class: 'library-count muted', role: 'status' });
  const filters = FILTERS.map(([value, label]) => h('button', {
    type: 'button', onclick: () => { state.filter = value; update(); },
  }, label));
  const empty = h('div', { class: 'library-empty' },
    icon('search'), h('h3', {}, 'Уроків не знайдено'),
    h('button', { type: 'button', onclick: () => { search.value = ''; state.filter = 'all'; update(); search.focus(); } }, 'Скинути фільтри'),
  );

  const chapters = track.chapters.map((chapter) => {
    const cards = chapter.lessons.map((lesson) => {
      const best = store.best(lesson.id);
      const complete = passed(lesson);
      const kind = lesson.scale ? 'Гама' : KIND_LABEL[lesson.kind];
      const element = h(
        'li', {},
        h('a', { href: href(lesson), class: `card${complete ? ' done' : ''}${lesson === next ? ' next' : ''}` },
          h('span', { class: 'card-art', 'data-kind': lesson.kind }, lessonArt(lesson),
            complete && h('span', { class: 'badge' }, icon('check'), h('span', { class: 'sr-only' }, 'Пройдено')),
          ),
          h('span', { class: 'card-body' },
            h('span', { class: 'card-meta' }, kind,
              best && lesson.kind !== 'guide' && h('span', { class: 'best' }, `${best.best} %${best.bpm ? ` · ${best.bpm} BPM` : ''}`),
            ),
            h('strong', {}, lesson.title),
          ),
          icon('upRight'),
        ),
      );
      return { element, complete, text: normalize(`${lesson.title} ${lesson.text} ${kind} ${chapter.title}`) };
    });
    const complete = cards.filter((card) => card.complete).length;
    const element = h('section', { class: 'chapter' },
      h('div', { class: 'chapter-heading' }, h('h3', {}, chapter.title),
        h('span', { class: 'chapter-progress', 'aria-label': `Пройдено ${complete} з ${cards.length} уроків` }, `${complete} / ${cards.length}`),
      ),
      h('ul', { class: 'cards' }, cards.map((card) => card.element)),
    );
    return { element, cards };
  });

  function update() {
    state.query = search.value;
    const words = normalize(state.query).trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const { element, cards } of chapters) {
      let visible = 0;
      for (const card of cards) {
        const fits = state.filter === 'all' || card.complete === (state.filter === 'done');
        const shown = fits && words.every((word) => card.text.includes(word));
        card.element.hidden = !shown;
        visible += Number(shown);
      }
      element.hidden = !visible;
      matches += visible;
    }
    filters.forEach((button, i) => button.setAttribute('aria-pressed', String(FILTERS[i][0] === state.filter)));
    empty.hidden = matches > 0;
    count.hidden = !words.length && state.filter === 'all';
    const label = lessons(matches);
    if (count.textContent !== label) count.textContent = label;
  }

  update();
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
            h('p', { class: 'hero-context' }, track.title, next && h('span', {}, started ? 'У процесі' : done ? 'Наступний урок' : 'Перший урок')),
            h('h1', {}, next?.title ?? 'Усі уроки пройдено'),
            h('p', {}, prompt),
            next && h('a', { href: href(next), class: 'button primary big' }, icon('play'), done || started ? 'Продовжити' : 'Почати'),
          ),
        ),
        progressPanel(store, week, showPlan),
      ),
      plan,
      h('section', { class: 'library', 'aria-labelledby': 'library-heading' },
        h('div', { class: 'library-head' },
          h('h2', { id: 'library-heading' }, 'Програма уроків'),
          h('div', { class: 'course-total' }, `Пройдено ${done} з ${track.lessons.length}`),
        ),
        h('nav', { class: 'tracks', 'aria-label': 'Програми' }, TRACKS.map((t) =>
          h('a', { href: t.href, 'aria-current': t === track && 'page' }, t.title),
        )),
        h('div', { class: 'library-tools' },
          h('label', { class: 'lesson-search' }, icon('search'), h('span', { class: 'sr-only' }, 'Знайти урок'), search),
          h('div', { class: 'library-filters', role: 'group', 'aria-label': 'Статус уроку' }, filters),
        ),
        count,
        !done && track.note && h('p', { class: 'track-note' }, track.note),
        empty,
        chapters.map((chapter) => chapter.element),
      ),
    ),
  };
}
