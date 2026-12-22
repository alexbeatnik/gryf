// Читання нот: показуємо ноту, чекаємо, поки її зіграють.
// Перші два рази рука на грифі показує відповідь, далі нота лишається сама.

import { explain } from '../coach.js';
import { PASS_PERCENT, ROUND_LENGTH } from '../lessons.js';
import { renderSingle } from '../notation.js';
import { pickNote, PITCH_TOLERANCE } from '../score.js';
import { describePlace, fullName, placeNote } from '../theory.js';
import { h, icon } from '../ui.js';
import { createHud, lessonHeader, noteCard, notePreview, resultPanel, setStage, soundTrouble } from './shared.js';

const GUIDED = 2; // скільки разів показувати нову ноту з підказкою

export function notesScreen({ engine, fretboard, store }, lesson) {
  const trouble = soundTrouble(engine);
  const hud = createHud(stop);
  const article = h('article', { class: 'lesson' });
  const listen = notePreview(engine, store, lesson);
  const places = new Map(lesson.pool.map((n) => [n, placeNote(n, lesson.position)]));
  const sheet = h('div', { class: 'big-note' });
  const roundCount = h('span', { class: 'muted' });
  const hintButton = h('button', { type: 'button', onclick: hint }, 'Підказати');
  const controls = h('div', { class: 'row center' }, hintButton, roundCount);
  // Та сама нота внизу грифа й у позиції — різні навички, тож і статистика окрема.
  const key = (name) => (lesson.position ? `${name}/${lesson.position}` : name);
  let round = null;
  let timer = null;
  let starting = false;

  function leaveStage() {
    clearTimeout(timer);
    round = null;
    setStage(false);
    fretboard.hideHand();
    fretboard.showPattern([...places.values()].map((p) => ({ ...p.position, name: p.name, midi: p.midi, finger: p.finger, strong: true })));
  }

  function showIntro() {
    leaveStage();
    article.replaceChildren(
      lessonHeader(lesson, store, {
        facts: [`${ROUND_LENGTH} нот`, 'Без таймера'],
        actions: [h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), 'Почати')],
      }),
      trouble.element,
      h('section', { class: 'lesson-section' },
        h('h2', {}, 'Ноти на грифі'),
        h('p', { class: 'practice-tip' }, `Для нових нот спочатку побачиш підказки. Останні ${ROUND_LENGTH / 2} спробуй упізнати самостійно. Для заліку зіграй ${Math.ceil(ROUND_LENGTH * PASS_PERCENT / 100)} з ${ROUND_LENGTH} з першої спроби.`),
        h('ul', { class: 'note-cards' }, [...places.values()].map((place) => noteCard(place, listen))),
      ),
    );
  }

  function start() {
    return begin(lesson.pool, false);
  }

  async function begin(pool, review) {
    if (starting || round) return;
    starting = true;
    const ready = engine.state === 'on' || await engine.enable();
    starting = false;
    if (!ready || !article.isConnected) return;
    engine.silence();
    const length = review ? Math.max(4, pool.length) : ROUND_LENGTH;
    round = { pool, length, review, index: 0, right: 0, independent: 0, streak: 0, target: null, tries: 0, hinted: false, waiting: false, misses: new Set() };
    setStage(true);
    fretboard.showPattern([]);
    hud.streak(0);
    article.replaceChildren(hud.element, sheet, controls);
    ask();
  }

  function ask() {
    const stats = Object.fromEntries(round.pool.map((n) => [n, store.noteStats[key(n)]]));
    const name = round.review ? round.pool[round.index % round.pool.length] : pickNote(round.pool, stats, round.target);
    const guided = !round.review && round.index < round.length / 2 && (stats[name]?.seen ?? 0) < GUIDED;
    Object.assign(round, { target: name, guided, tries: 0, hinted: false, waiting: true });
    hintButton.disabled = guided;
    sheet.replaceChildren(renderSingle(name));
    roundCount.textContent = `${round.review ? 'Повторення · ' : ''}${round.index + 1} з ${round.length}`;
    hud.progress(round.index / round.length);
    if (guided) {
      fretboard.showHand(places.get(name));
      say(`${fullName(name)}: ${describePlace(places.get(name))}`);
    } else {
      fretboard.hideHand();
      say('Яка це нота? Зіграй її');
    }
  }

  function say(text, status = '') {
    hud.say(text, status);
    sheet.dataset.status = status;
  }

  function hint() {
    if (!round?.waiting || round.guided) return;
    round.hinted = true;
    fretboard.showHand(places.get(round.target));
    say(`${fullName(round.target)}: ${describePlace(places.get(round.target))}`);
  }

  function stop() {
    showIntro();
  }

  function finish() {
    const { right, independent, misses, review, length } = round;
    if (review) {
      leaveStage();
      article.replaceChildren(h('section', { class: 'result' },
        h('h2', {}, right === length ? 'Усі складні ноти зіграно з першого разу' : 'Повторення завершено'),
        h('p', {}, `З першої спроби — ${right} з ${length}. Тепер знайди ці ноти серед інших.`),
        h('div', { class: 'row center' },
          h('button', { type: 'button', class: 'primary', onclick: start }, 'Уся вправа'),
          h('button', { type: 'button', onclick: showIntro }, 'До уроку'),
        ),
      ));
      return;
    }
    const percent = Math.round((100 * right) / ROUND_LENGTH);
    const practice = store.practiced(lesson.id, percent);
    leaveStage();
    article.replaceChildren(
      resultPanel(lesson, percent, [h('p', {}, `З першого разу — ${right} з ${ROUND_LENGTH}. Самостійно в другій половині — ${independent} з ${ROUND_LENGTH / 2}.`)], {
        practice,
        actions: [
          misses.size > 0 && h('button', { type: 'button', onclick: () => begin([...misses], true) }, 'Повторити складні ноти'),
          h('button', { type: 'button', onclick: start }, 'Ще раз'),
          h('button', { type: 'button', class: 'quiet', onclick: showIntro }, 'До уроку'),
        ],
      }),
      misses.size > 0 && h('section', { class: 'lesson-section' }, h('h2', {}, 'Ці ноти варто повторити'), h('ul', { class: 'note-cards' }, [...misses].map((n) => noteCard(places.get(n), listen)))),
    );
  }

  const onState = () => {
    if (round && engine.state === 'error') showIntro();
  };
  engine.addEventListener('state', onState);
  fretboard.setArea({ ...lesson, view: lesson.position ? [lesson.position - 2, lesson.position + 4] : undefined });
  showIntro();

  return {
    element: article,
    neck: true,
    onNote({ midi, legato, soft }) {
      if (!round) return undefined;
      if (!round.waiting) return 'ignore';
      const place = places.get(round.target);

      if (Math.abs(midi - place.midi) <= PITCH_TOLERANCE) {
        const clean = round.tries === 0 && !round.hinted;
        if (!round.review) store.countNote(key(round.target), clean);
        if (clean && round.index >= round.length / 2) round.independent++;
        if (clean) round.right++;
        else round.misses.add(round.target);
        round.streak = clean ? round.streak + 1 : 0;
        round.waiting = false;
        round.index++;
        hud.progress(round.index / round.length);
        hud.streak(round.streak);
        say(`Так, ${fullName(round.target)}`, 'ok');
        timer = setTimeout(round.index < round.length ? ask : finish, 800);
        return 'ok';
      }
      if (legato || soft) return 'ignore'; // відпущена струна дзенькнула сама або струни б'ються між собою

      round.tries++;
      fretboard.showHand(place);
      say(explain(midi, place, lesson.blues), 'bad');
      return 'bad';
    },
    onSpace: () => !round && start(),
    destroy() {
      clearTimeout(timer);
      round = null;
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
