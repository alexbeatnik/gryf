import { lessonArt } from '../art.js';
import { badgeOf } from '../badges.js';
import { miniNeck } from '../fretboard.js';
import { KIND_LABEL, PASS_PERCENT, trackOf } from '../lessons.js';
import { levelInfo, levelRule, LEVELS, TOP } from '../levels.js';
import { renderSingle } from '../notation.js';
import { parseKey, unknownNotes } from '../note-knowledge.js';
import { lessonHref, stepAfter } from '../path.js';
import { voiceFor } from '../string.js';
import { svg } from '../svg.js';
import { describeTask, isLocked, TASK_KINDS } from '../tasks.js';
import { describePosition, FINGERS, fullName, solfege } from '../theory.js';
import { h, icon, iconPath, plural } from '../ui.js';

/** Під час гри лишаються тільки ноти, вирок і гриф. */
export function setStage(on) {
  document.body.classList.toggle('stage', on);
  if (on) badgeNotice.hide();
}

// ---- Рівні ----

/** Рівень, на якому відкрито урок, і ноти, без яких вищі рівні закриті. asked — рівень з адреси або null. */
export function openLevel(lesson, store, asked = null) {
  const missing = unknownNotes(lesson, store.noteStats);
  const usual = lesson.kind === 'guide' ? 1 : Math.min(TOP, store.level(lesson) + 1);
  return { level: missing.length ? 1 : asked ?? usual, missing };
}

/** Вибір рівня: що вже пройдено, що відкрито і яка умова кожного. */
export function levelPicker(lesson, store, { level, missing }) {
  const passed = store.level(lesson);
  return h('nav', { class: 'levels', 'aria-label': 'Рівень' }, LEVELS.map(({ name }, i) => {
    const n = i + 1;
    const locked = n > 1 && missing.length > 0;
    const done = n <= passed;
    const body = [
      h('span', { class: 'level-mark', 'aria-hidden': 'true' }, done ? icon('check') : locked ? icon('lock') : String(n)),
      h('strong', {}, name), h('span', { class: 'level-rule' }, levelRule(lesson, n)),
      (done || locked) && h('span', { class: 'sr-only' }, done ? 'Пройдено' : 'Спершу вивчи ноти уроку'),
    ];
    const attrs = { class: `level-option${done ? ' done' : ''}${locked ? ' locked' : ''}`, 'aria-current': n === level && 'step' };
    return locked ? h('span', { ...attrs, title: 'Спершу вивчи ноти уроку' }, body) : h('a', { ...attrs, href: `#/lesson/${lesson.id}/${n}` }, body);
  }));
}

export const noteNames = (keys) => [...new Set(keys.map((key) => solfege(parseKey(key).name)))].join(', ');

/** Чому вищі рівні закрито і де це виправити. */
export function notesGate(lesson, missing, urgent = false) {
  if (!missing.length) return null;
  return h('aside', { class: 'notes-gate' }, icon('lock'),
    h('div', {}, h('strong', {}, 'Вищі рівні відкриються, коли вивчиш ноти'), h('p', {}, noteNames(missing))),
    h('a', { class: `button${urgent ? ' primary' : ''}`, href: `#/lesson/${lesson.id}/notes` }, 'Вчити ноти'),
  );
}

/** Задача дня, яку можна закрити в цьому уроці. onBar запускає потрібний такт. */
export function taskBanner(lesson, store, onBar = null) {
  const tasks = store.tasks();
  const task = tasks.find((t) => t.lesson === lesson.id && !t.done);
  if (!task) return null;
  const locked = isLocked(tasks, task);
  return h('aside', { class: 'task-banner' }, icon(TASK_KINDS[task.kind].icon),
    h('div', {}, h('strong', {}, 'Задача на сьогодні'), h('p', {}, `${describeTask(task).what}${locked ? '. Рахуватиметься після нот дня' : ''}`)),
    locked ? h('a', { class: 'button', href: '#/notes' }, 'До нот дня') : task.kind === 'bar' && onBar && h('button', { type: 'button', onclick: () => onBar(task) }, icon('play'), `Грати такт ${task.bar + 1}`),
  );
}

// ---- Нагороди ----

/** Бейдж-медіатор: колір каже ступінь, значок — за що. */
export function medal(family, tier, count = 1) {
  return svg('svg', { viewBox: '0 0 48 52', class: `medal tier-${tier}${count ? '' : ' empty'}`, 'aria-hidden': 'true' },
    svg('path', { class: 'medal-pick', d: 'M24 50C18 50 3 28 3 15 3 6 12 2 24 2s21 4 21 13c0 13-15 35-21 35z' }),
    svg('path', { class: 'medal-icon', d: iconPath(family.icon), transform: 'translate(12.5 8.5) scale(.96)' }),
  );
}

const MEDALS_SHOWN = 4;

/** Що щойно отримано: виконані задачі й нові бейджі. */
export function rewards({ tasks, badges, allTasks }) {
  if (!tasks.length && !badges.length) return null;
  const shown = badges.slice(0, MEDALS_SHOWN);
  const more = badges.length - shown.length;
  return h('div', { class: 'rewards' },
    tasks.map((task) => h('p', { class: 'reward-task' }, icon('check'), `Задачу виконано: ${TASK_KINDS[task.kind].title.toLowerCase()}`)),
    allTasks && h('p', { class: 'reward-task' }, icon('check'), 'Усі задачі дня виконано!'),
    shown.length > 0 && h('div', { class: 'reward-row' }, h('ul', { class: 'reward-medals', 'aria-label': 'Нові бейджі' }, shown.map(({ id, count }) => {
      const { family, tier } = badgeOf(id);
      return h('li', {}, medal(family, tier), h('strong', {}, family.title), h('span', {}, `${levelInfo(tier).name}${count > 1 ? ` ×${count}` : ''}`));
    })),
    h('a', { class: 'reward-more', href: '#/badges' }, more > 0 ? `Ще ${plural(more, 'бейдж', 'бейджі', 'бейджів')}` : 'Усі бейджі')),
  );
}

const NOTICE_MS = 9000;
const NOTICE_BADGES = 3;

/** Сповіщення про отримані бейджі поверх будь-якого екрана. Зникає саме, а коли знову починають грати — одразу. */
export const badgeNotice = (() => {
  // Порожня рамка стоїть на сторінці завжди: інакше програма читання з екрана не озвучить появу.
  const element = h('div', { class: 'badge-notice', role: 'status', onpointerenter: stay, onpointerleave: leave, onfocusin: stay, onfocusout: leave });
  let timer = null;

  function stay() {
    clearTimeout(timer);
  }
  function leave() {
    stay();
    timer = setTimeout(hide, NOTICE_MS);
  }
  function hide() {
    stay();
    element.replaceChildren();
  }

  function show(badges) {
    // Найцінніше ліворуч: спершу вперше отримані, далі вищий ступінь.
    const sorted = badges.map(({ id, count }) => ({ ...badgeOf(id), count })).sort((a, b) => (b.count === 1) - (a.count === 1) || b.tier - a.tier);
    const more = sorted.length - NOTICE_BADGES;
    const title = badges.length > 1 ? `Отримано ${plural(badges.length, 'бейдж', 'бейджі', 'бейджів')}!` : badges[0].count > 1 ? 'Бейдж отримано знову!' : 'Новий бейдж!';
    element.replaceChildren(h('div', { class: 'badge-notice-card' },
      h('h2', {}, title),
      h('button', { type: 'button', class: 'round quiet', 'aria-label': 'Закрити сповіщення', onclick: hide }, icon('close')),
      h('ul', {}, sorted.slice(0, NOTICE_BADGES).map(({ family, tier, count }) => h('li', {}, medal(family, tier),
        h('strong', {}, family.title),
        h('span', {}, `${levelInfo(tier).name}${count > 1 ? ` · уже ${plural(count, 'раз', 'рази', 'разів')}` : ''}`),
        h('p', {}, `Умова: ${family.how[tier - 1][0].toLowerCase()}${family.how[tier - 1].slice(1)}`),
      )), more > 0 && h('li', { class: 'more' }, `і ще ${more}`)),
    ));
    leave();
  }
  return { element, show, hide };
})();

export function lessonHeader(lesson, store, { level = 1, levels = null, facts = [], actions = [], extra = null } = {}) {
  const track = trackOf(lesson);
  const chapter = track.chapters.find((group) => group.lessons.includes(lesson));
  const best = store.best(lesson.id, level);
  return h(
    'header',
    { class: 'lesson-head' },
    h('nav', { class: 'lesson-path', 'aria-label': 'Шлях до уроку' },
      h('a', { href: track.href, class: 'back' }, icon('back'), track.title),
      h('span', { 'aria-hidden': 'true' }, '/'), h('span', {}, chapter.title),
    ),
    h('div', { class: 'lesson-cover' },
      h('div', { class: 'lesson-copy' },
        h('ul', { class: 'lesson-facts' }, [lesson.scale ? 'Гама' : KIND_LABEL[lesson.kind], ...facts].map((fact) => h('li', {}, fact)),
          best && h('li', { class: best.percent >= PASS_PERCENT ? 'lesson-best passed' : 'lesson-best' },
            best.percent >= PASS_PERCENT && icon('check'), `Рекорд ${best.percent} %${best.bpm ? ` · ${best.bpm} BPM` : ''}`,
          ),
        ),
        h('h1', {}, lesson.title),
        h('p', { class: 'lesson-text' }, lesson.text),
        levels,
        actions.length > 0 && h('div', { class: 'row lesson-actions' }, actions),
      ),
      h('div', { class: 'lesson-art', 'data-kind': lesson.kind }, lessonArt(lesson)),
      extra,
    ),
  );
}

/** На картках можна почути ноту без увімкнення входу. */
export function notePreview(engine, store, lesson) {
  let latest = 0;
  return async (midi, button, status) => {
    const attempt = ++latest;
    status.textContent = '';
    try {
      await engine.prepare();
      if (attempt !== latest || !button.isConnected) return;
      engine.silence();
      engine.pluckAt(engine.now + 0.02, midi, 0.8, 0, voiceFor(lesson, store.settings.guitar));
    } catch {
      if (attempt === latest && button.isConnected) status.textContent = 'Звук не відтворився. Спробуй ще раз.';
    }
  };
}

/** Картка: як нота записана, де вона на грифі та яким пальцем її брати. place — { name, position, finger } з уроку. */
export function noteCard(place, listen) {
  const { name, position, finger, midi } = place;
  const title = fullName(name);
  const status = h('span', { class: 'note-preview-status', role: 'status' });
  return h(
    'li',
    { class: 'note-card' },
    h('div', { class: 'note-card-art' }, renderSingle(name), miniNeck(place, position.fret > 4 ? position.fret - finger : 0)),
    h('div', { class: 'note-card-name' }, h('strong', {}, title),
      h('button', { type: 'button', class: 'note-preview round', title: `Послухати ${title}`, 'aria-label': `Послухати ${title}`,
        onclick: (e) => listen(midi, e.currentTarget, status) }, icon('listen')),
    ),
    h('span', { class: `finger-tag f${finger}` }, finger ? `${finger} · ${FINGERS[finger]}` : 'без пальців'),
    h('span', { class: 'muted' }, describePosition(position)),
    status,
  );
}

/** Верхній рядок сцени: вихід, вирок, серія, поступ. */
export function createHud(onExit) {
  const feedback = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const streak = h('p', { class: 'streak' });
  const bar = h('i');
  return {
    element: h('div', { class: 'hud' }, h('button', { type: 'button', class: 'round', 'aria-label': 'Вийти з вправи', onclick: onExit }, icon('close')), feedback, streak, h('div', { class: 'progress', 'aria-hidden': 'true' }, bar)),
    feedback,
    say(text, status = '') {
      feedback.textContent = text;
      feedback.dataset.status = status;
    },
    progress(part) {
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, part))})`;
    },
    streak(n) {
      streak.textContent = n >= 3 ? `${n} поспіль` : '';
      delete streak.dataset.kind;
    },
    /** На місці серії: де ти зараз, коли серії немає (вивчення фразами). Без кольору: це не вирок. */
    label(text) {
      streak.textContent = text;
      streak.dataset.kind = 'label';
    },
  };
}

export function nextLesson(lesson) {
  const { lessons } = trackOf(lesson);
  return lessons[lessons.indexOf(lesson) + 1] ?? null;
}

export function practiceFeedback(practice) {
  if (!practice) return null;
  const { count, goal, record } = practice;
  const progress = count >= goal ? 'Ціль на сьогодні виконано' : `Сьогодні виконано ${count} з ${goal} вправ`;
  return [
    h('p', { class: 'practice-feedback', role: 'status' }, icon('check'), record ? `Новий рекорд! ${progress}` : progress),
    rewards(practice),
  ];
}

/** Кнопка на рівень вище або null, коли це вже майстер чи ноти ще не вивчено. */
export function climbLink(lesson, store, level) {
  if (!level || level >= TOP || unknownNotes(lesson, store.noteStats).length) return null;
  return h('a', { class: 'button', href: `#/lesson/${lesson.id}/${level + 1}` }, `${levelInfo(level + 1).title} · ${levelRule(lesson, level + 1)}`);
}

/** Кнопка до наступного кроку програми. */
export function onwardLink(lesson, store, level) {
  const next = stepAfter(lesson, level, store.level);
  if (!next) return h('a', { class: 'button primary', href: trackOf(lesson).href }, 'До програми');
  const up = next.level === level ? '' : ` · ${levelInfo(next.level).name}`;
  return h('a', { class: 'button primary', href: lessonHref(next.lesson, next.level, store.level) }, `Далі: ${next.lesson.title}${up}`);
}

/** Підсумок уроку: відсоток, пояснення і, якщо рівень зараховано, куди далі. level — зарахований рівень, 0 — жодного. */
export function resultPanel(lesson, percent, details = [], { store, level = 0, counts = true, actions = [], practice } = {}) {
  const passed = counts && level > 0;
  const ring = h('div', { class: `ring${passed ? ' passed' : ''}` }, h('p', { class: 'score-number' }, `${percent} %`));
  ring.style.setProperty('--part', `${percent}%`);
  return h(
    'section',
    { class: 'result' },
    h('h2', {}, counts ? (passed ? `${levelInfo(level).title} пройдено` : 'Ще трохи практики') : 'Підсумок тренування'),
    ring,
    practiceFeedback(practice),
    counts && !passed && h('p', { class: 'result-threshold' }, `Для зарахування потрібно ${PASS_PERCENT} %.`),
    details,
    // Кнопки перед замком і порадою: у малому вікні вони мають бути на екрані.
    h('div', { class: 'row center' },
      passed && [onwardLink(lesson, store, level), climbLink(lesson, store, level)],
      actions,
    ),
    passed && notesGate(lesson, unknownNotes(lesson, store.noteStats)),
    passed && lesson.challenge && h('p', {}, lesson.challenge),
  );
}

/** Повідомлення про проблему зі звуком і кнопка, яка її лагодить. */
export function soundTrouble(engine) {
  const box = h('div', { class: 'trouble', role: 'alert', hidden: true });
  const update = () => {
    box.hidden = engine.state !== 'error';
    if (box.hidden) return;
    box.replaceChildren(
      h('p', {}, engine.error),
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', onclick: () => engine.enable() }, 'Спробувати ще раз'),
        engine.denied && h('button', { type: 'button', onclick: () => window.desktop.openMicrophoneSettings() }, 'Відкрити налаштування'),
      ),
    );
  };
  engine.addEventListener('state', update);
  update();
  return { element: box, destroy: () => engine.removeEventListener('state', update) };
}
