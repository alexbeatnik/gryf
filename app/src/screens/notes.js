// Читання нот: показуємо ноту, чекаємо, поки її зіграють. Нову ноту спершу показує рука на грифі.
// Той самий тренажер працює в уроках, у вивченні нот мелодії та в нотах дня.

import { explain } from '../coach.js';
import { PASS_PERCENT, ROUND_LENGTH } from '../lessons.js';
import { noteSeconds } from '../levels.js';
import { renderSingle } from '../notation.js';
import { doneToday, KNOWN, lessonNotes, noteKey, placeOf, unknownNotes } from '../note-knowledge.js';
import { pickNote, PITCH_TOLERANCE } from '../score.js';
import { describePlace, fullName } from '../theory.js';
import { h, icon, plural } from '../ui.js';
import { createHud, lessonHeader, levelPicker, noteCard, notePreview, openLevel, practiceFeedback, resultPanel, setStage, soundTrouble, taskBanner } from './shared.js';

const GUIDED = 2; // скільки разів показувати нову ноту з підказкою
const PORTION = 4; // більше нових нот за раз не втримати в голові

/**
 * Тренажер: питає ноти одну за одною. keys — ключі нот (note-knowledge.js).
 * begin({ keys, kind, mix, length, seconds, onDone }), де kind:
 *   round — урок на оцінку; review — повторення складних; learn — доки кожну не вивчено сьогодні.
 * seconds — скільки думати над нотою, далі рука підкаже. mix — знайомі ноти, з якими чергувати нові.
 */
export function createTrainer({ engine, fretboard, store, warmUp, article, lesson = null, onExit }) {
  const hud = createHud(onExit);
  const sheet = h('div', { class: 'big-note' });
  const roundCount = h('span', { class: 'muted' });
  const hintButton = h('button', { type: 'button', onclick: hint }, 'Підказати');
  const clock = h('div', { class: 'note-clock', 'aria-hidden': 'true' }, h('i'));
  const controls = h('div', { class: 'row center' }, hintButton, roundCount);
  let round = null;
  let timer = null;
  let limit = null;
  let starting = false;

  const learned = () => round.keys.filter((key) => doneToday(store.noteStats[key], store.today()));

  async function begin({ keys, kind, mix = [], length = null, seconds = null, onDone }) {
    if (starting || round) return;
    starting = true;
    const ready = (engine.state === 'on' || await engine.enable()) && article.isConnected && await warmUp(lesson);
    starting = false;
    if (!ready || !article.isConnected) return;
    engine.silence();
    round = { keys, kind, mix, length, seconds, onDone, places: new Map([...keys, ...mix].map((key) => [key, placeOf(key)])), index: 0, right: 0, independent: 0, streak: 0, best: 0, target: null, tries: 0, hinted: false, waiting: false, misses: new Set() };
    setStage(true);
    fretboard.showPattern([]);
    hud.streak(0);
    article.replaceChildren(hud.element, sheet, clock, controls);
    ask();
  }

  function next() {
    const { keys, kind, index, target } = round;
    if (kind === 'review') return keys[index % keys.length];
    if (kind === 'round') return pickNote(keys, store.noteStats, target);
    // Останню невивчену ноту чергуємо з іншими, інакше її просто повторять, не читаючи.
    const done = learned();
    const left = keys.filter((key) => !done.includes(key) && key !== target);
    return pickNote(left.length ? left : [...new Set([...keys, ...round.mix])], store.noteStats, target);
  }

  function ask() {
    const key = next();
    const seen = store.noteStats[key]?.seen ?? 0;
    const guided = round.kind === 'learn' ? seen === 0 : round.kind === 'round' && !round.seconds && round.index < round.length / 2 && seen < GUIDED;
    Object.assign(round, { target: key, guided, tries: 0, hinted: false, waiting: true });
    const place = round.places.get(key);
    hintButton.disabled = guided;
    sheet.replaceChildren(renderSingle(place.name));
    progress();
    if (guided) {
      fretboard.showHand(place);
      say(`${fullName(place.name)}: ${describePlace(place)}`);
    } else {
      fretboard.hideHand();
      say('Яка це нота? Зіграй її');
    }
    clearTimeout(limit);
    clock.hidden = !round.seconds;
    if (round.seconds) {
      clock.style.setProperty('--seconds', `${round.seconds}s`);
      clock.firstChild.replaceWith(h('i')); // анімація часу починається спочатку
      limit = setTimeout(() => {
        hint();
        clock.hidden = true;
      }, round.seconds * 1000);
    }
  }

  function progress() {
    if (round.kind === 'learn') {
      const done = learned().length;
      roundCount.textContent = `Вивчено ${done} з ${round.keys.length}`;
      const steps = round.keys.reduce((sum, key) => sum + (doneToday(store.noteStats[key], store.today()) ? KNOWN : Math.min(KNOWN - 1, store.noteStats[key]?.run ?? 0)), 0);
      hud.progress(steps / (KNOWN * round.keys.length));
    } else {
      roundCount.textContent = `${round.kind === 'review' ? 'Повторення · ' : ''}${Math.min(round.index + 1, round.length)} з ${round.length}`;
      hud.progress(round.index / round.length);
    }
  }

  function say(text, status = '') {
    hud.say(text, status);
    sheet.dataset.status = status;
  }

  function hint() {
    if (!round?.waiting || round.guided || round.hinted) return;
    round.hinted = true;
    const place = round.places.get(round.target);
    fretboard.showHand(place);
    say(`${fullName(place.name)}: ${describePlace(place)}`);
  }

  function stop() {
    clearTimeout(timer);
    clearTimeout(limit);
    round = null;
    setStage(false);
    fretboard.hideHand();
  }

  function finish() {
    const done = round;
    stop();
    done.onDone(done);
  }

  return {
    begin,
    stop,
    get playing() {
      return Boolean(round);
    },
    onNote({ midi, legato, soft }) {
      if (!round) return undefined;
      if (!round.waiting) return 'ignore';
      const place = round.places.get(round.target);

      if (Math.abs(midi - place.midi) <= PITCH_TOLERANCE) {
        clearTimeout(limit);
        const clean = round.tries === 0 && !round.hinted;
        // Зіграно за підказкою — ще не вивчено, але й не помилка.
        if (round.kind !== 'review') store.countNote(round.target, round.tries ? false : round.guided || round.hinted ? null : true);
        if (clean && round.index >= round.length / 2) round.independent++;
        if (clean) round.right++;
        else round.misses.add(round.target);
        round.streak = clean ? round.streak + 1 : 0;
        round.best = Math.max(round.best, round.streak);
        round.waiting = false;
        round.index++;
        progress();
        hud.streak(round.streak);
        say(`Так, ${fullName(place.name)}`, 'ok');
        const over = round.kind === 'learn' ? learned().length === round.keys.length : round.index === round.length;
        timer = setTimeout(over ? finish : ask, 800);
        return 'ok';
      }
      if (legato || soft) return 'ignore'; // відпущена струна дзенькнула сама або струни б'ються між собою

      round.tries++;
      fretboard.showHand(place);
      say(explain(midi, place, lesson?.blues), 'bad');
      return 'bad';
    },
  };
}

const spots = (places) => places.map((p) => ({ ...p.position, name: p.name, midi: p.midi, finger: p.finger, strong: true }));

/** Урок із нотами. */
export function notesScreen({ engine, fretboard, store, warmUp }, lesson, asked) {
  const trouble = soundTrouble(engine);
  const article = h('article', { class: 'lesson' });
  const listen = notePreview(engine, store, lesson);
  const trainer = createTrainer({ engine, fretboard, store, warmUp, article, lesson, onExit: showIntro });
  const places = new Map(lesson.pool.map((n) => noteKey(n, lesson.position)).map((key) => [key, placeOf(key)]));
  const chosen = openLevel(lesson, store, asked);
  const { level } = chosen;
  const seconds = noteSeconds(level);

  function showNotes() {
    trainer.stop();
    fretboard.showPattern(spots([...places.values()]));
  }

  function showIntro() {
    showNotes();
    const half = `Для нових нот спочатку побачиш підказки. Останні ${ROUND_LENGTH / 2} спробуй упізнати самостійно.`;
    const timed = `На кожну ноту — ${plural(seconds, 'секунда', 'секунди', 'секунд')}. Не встигнеш — рука покаже місце, але нота не зарахується.`;
    article.replaceChildren(
      lessonHeader(lesson, store, {
        level,
        levels: levelPicker(lesson, store, chosen),
        facts: [`${ROUND_LENGTH} нот`],
        actions: [h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), 'Почати')],
      }),
      trouble.element,
      taskBanner(lesson, store) ?? '',
      h('section', { class: 'lesson-section' },
        h('h2', {}, 'Ноти на грифі'),
        h('p', { class: 'practice-tip' }, `${seconds ? timed : half} Для заліку зіграй ${Math.ceil(ROUND_LENGTH * PASS_PERCENT / 100)} з ${ROUND_LENGTH} з першої спроби.`),
        h('ul', { class: 'note-cards' }, [...places.values()].map((place) => noteCard(place, listen))),
      ),
    );
  }

  const start = () => trainer.begin({ keys: [...places.keys()], kind: 'round', length: ROUND_LENGTH, seconds, onDone: finish });
  const review = (keys) => trainer.begin({ keys, kind: 'review', length: Math.max(4, keys.length), onDone: finishReview });

  function finishReview({ right, length }) {
    showNotes();
    article.replaceChildren(h('section', { class: 'result' },
      h('h2', {}, right === length ? 'Усі складні ноти зіграно з першого разу' : 'Повторення завершено'),
      h('p', {}, `З першої спроби — ${right} з ${length}. Тепер знайди ці ноти серед інших.`),
      h('div', { class: 'row center' },
        h('button', { type: 'button', class: 'primary', onclick: start }, 'Уся вправа'),
        h('button', { type: 'button', onclick: showIntro }, 'До уроку'),
      ),
    ));
  }

  function finish({ right, independent, misses, best }) {
    const percent = Math.round((100 * right) / ROUND_LENGTH);
    const passed = percent >= PASS_PERCENT ? level : 0;
    const practice = store.record({ lesson: lesson.id, mode: 'scored', percent, tried: level, level: passed, streak: best, hits: right });
    showNotes();
    article.replaceChildren(
      resultPanel(lesson, percent, [h('p', {}, `З першого разу — ${right} з ${ROUND_LENGTH}. Самостійно в другій половині — ${independent} з ${ROUND_LENGTH / 2}.`)], {
        store,
        level: passed,
        practice,
        actions: [
          misses.size > 0 && h('button', { type: 'button', onclick: () => review([...misses]) }, 'Повторити складні ноти'),
          h('button', { type: 'button', onclick: start }, 'Ще раз'),
          h('button', { type: 'button', class: 'quiet', onclick: showIntro }, 'До уроку'),
        ],
      }),
      misses.size > 0 ? h('section', { class: 'lesson-section' }, h('h2', {}, 'Ці ноти варто повторити'), h('ul', { class: 'note-cards' }, [...misses].map((key) => noteCard(places.get(key), listen)))) : '',
    );
  }

  const onState = () => {
    if (trainer.playing && engine.state === 'error') showIntro();
  };
  engine.addEventListener('state', onState);
  fretboard.setArea({ ...lesson, view: lesson.position ? [lesson.position - 2, lesson.position + 4] : undefined });
  showIntro();

  return {
    element: article,
    neck: true,
    onNote: trainer.onNote,
    onSpace: () => !trainer.playing && start(),
    destroy() {
      trainer.stop();
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}

/** Ноти мелодії, без яких не відкриються вищі рівні. Вчимо по кілька, доки не знайомі всі. */
export function learnNotesScreen({ engine, fretboard, store, warmUp }, lesson) {
  const trouble = soundTrouble(engine);
  const article = h('article', { class: 'lesson' });
  const listen = notePreview(engine, store, lesson);
  const trainer = createTrainer({ engine, fretboard, store, warmUp, article, lesson, onExit: showIntro });
  const portion = () => unknownNotes(lesson, store.noteStats).slice(0, PORTION);
  const known = () => lessonNotes(lesson).filter((key) => store.noteStats[key]?.learned);
  const start = () => trainer.begin({ keys: portion(), mix: known(), kind: 'learn', onDone: finish });
  const back = () => h('nav', { class: 'lesson-path', 'aria-label': 'Шлях до уроку' }, h('a', { href: `#/lesson/${lesson.id}`, class: 'back' }, icon('back'), lesson.title));

  function showIntro(practice = null) {
    trainer.stop();
    const left = unknownNotes(lesson, store.noteStats).length;
    const places = portion().map(placeOf);
    fretboard.showPattern(spots(places));
    const learned = Boolean(practice?.count);
    article.replaceChildren(
      back(),
      h('header', { class: 'page-head' },
        h('h1', {}, left ? (learned ? 'Ще кілька нот' : 'Вивчи ноти мелодії') : 'Усі ноти мелодії вивчено'),
        h('p', { class: 'lesson-text' }, left
          ? `${left === 1 ? 'Лишилася' : 'Лишилося'} ${plural(left, 'нота', 'ноти', 'нот')}. Апка покаже ноту на стані, а ти знайди її на грифі. Двічі поспіль без підказки — і нота твоя.`
          : 'Середній рівень і майстер тепер відкрито: ті самі ноти, але швидше.'),
        learned && h('div', { class: 'page-rewards' }, practiceFeedback(practice)),
        h('div', { class: 'row' },
          left > 0 && h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), learned ? 'Вчити далі' : 'Почати'),
          h('a', { class: `button${left ? '' : ' primary'}`, href: left ? `#/lesson/${lesson.id}` : `#/lesson/${lesson.id}/${store.level(lesson) ? 2 : 1}` }, left ? 'До уроку' : store.level(lesson) ? 'На середній рівень' : 'До уроку'),
        ),
      ),
      trouble.element,
      left ? h('section', { class: 'lesson-section' }, h('h2', {}, 'Зараз вчимо'), h('ul', { class: 'note-cards' }, places.map((place) => noteCard(place, listen)))) : '',
    );
  }

  function finish({ right, best }) {
    showIntro(store.record({ mode: 'notes', streak: best, hits: right }));
  }

  const onState = () => {
    if (trainer.playing && engine.state === 'error') showIntro();
  };
  engine.addEventListener('state', onState);
  fretboard.setArea({ ...lesson, view: lesson.position ? [lesson.position - 2, lesson.position + 4] : undefined });
  showIntro();

  return {
    element: article,
    neck: true,
    onNote: trainer.onNote,
    onSpace: () => !trainer.playing && portion().length && start(),
    destroy() {
      trainer.stop();
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
