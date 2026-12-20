import { lessonArt } from '../art.js';
import { miniNeck } from '../fretboard.js';
import { KIND_LABEL, PASS_PERCENT, trackOf } from '../lessons.js';
import { renderSingle } from '../notation.js';
import { voiceFor } from '../string.js';
import { describePosition, FINGERS, fullName } from '../theory.js';
import { h, icon } from '../ui.js';

/** Під час гри лишаються тільки ноти, вирок і гриф. */
export const setStage = (on) => document.body.classList.toggle('stage', on);

export function lessonHeader(lesson, store, { facts = [], actions = [], extra = null } = {}) {
  const track = trackOf(lesson);
  const chapter = track.chapters.find((group) => group.lessons.includes(lesson));
  const best = store.best(lesson.id);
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
          best && h('li', { class: best.best >= PASS_PERCENT ? 'lesson-best passed' : 'lesson-best' },
            best.best >= PASS_PERCENT && icon('check'), `Рекорд ${best.best} %${best.bpm ? ` · ${best.bpm} BPM` : ''}`,
          ),
        ),
        h('h1', {}, lesson.title),
        h('p', { class: 'lesson-text' }, lesson.text),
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
  return h('p', { class: 'practice-feedback', role: 'status' },
    icon('check'), record ? `Новий рекорд! ${progress}` : progress,
  );
}

/** Підсумок уроку: відсоток, пояснення і, якщо зараховано, перехід далі. */
export function resultPanel(lesson, percent, details = [], { counts = true, actions = [], practice } = {}) {
  const next = nextLesson(lesson);
  const passed = counts && percent >= PASS_PERCENT;
  const ring = h('div', { class: `ring${passed ? ' passed' : ''}` }, h('p', { class: 'score-number' }, `${percent} %`));
  ring.style.setProperty('--part', `${percent}%`);
  return h(
    'section',
    { class: 'result' },
    h('h2', {}, counts ? (passed ? 'Урок зараховано' : 'Ще трохи практики') : 'Підсумок тренування'),
    ring,
    practiceFeedback(practice),
    passed && lesson.challenge && h('p', {}, lesson.challenge),
    counts && !passed && h('p', { class: 'result-threshold' }, `Для зарахування потрібно ${PASS_PERCENT} %.`),
    details,
    h('div', { class: 'row center' },
      passed && h('a', { class: 'button primary', href: next ? `#/lesson/${next.id}` : trackOf(lesson).href }, next ? `Далі: ${next.title}` : 'До програми'),
      actions,
    ),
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
