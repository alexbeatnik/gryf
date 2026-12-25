// Ноти без гітари: запитання, варіанти або клік по грифу, пояснення після помилки. Мікрофон тут не потрібен.

import { PASS_PERCENT, ROUND_LENGTH } from '../lessons.js';
import { quizSeconds } from '../levels.js';
import { renderSingle, renderValue } from '../notation.js';
import { answersOnNeck, explainAnswer, isRight, memoCards, nextQuestion, usesNeck } from '../quiz.js';
import { voiceFor } from '../string.js';
import { fullName, placeNote } from '../theory.js';
import { h, icon, plural, toggle } from '../ui.js';
import { createHud, lessonHeader, levelPicker, noteCard, notePreview, openLevel, resultPanel, setStage } from './shared.js';

const NEXT_MS = 900;
const APART = 0.75; // секунд між двома нотами

export function quizScreen({ engine, fretboard, store }, lesson, asked) {
  const chosen = openLevel(lesson, store, asked);
  const { level } = chosen;
  const seconds = quizSeconds(lesson, level);
  const listen = notePreview(engine, store, lesson);
  const neck = usesNeck(lesson);
  const view = lesson.position ? [lesson.position - 2, lesson.position + 4] : [0, 5];
  const places = (lesson.pool ?? []).map((name) => placeNote(name, lesson.position)).sort((a, b) => a.midi - b.midi);

  const article = h('article', { class: 'lesson quiz' });
  const hud = createHud(showIntro);
  const title = h('h1', {});
  const picture = h('div', { class: 'quiz-picture' });
  const options = h('div', { class: 'quiz-options', role: 'group', 'aria-label': 'Варіанти відповіді' });
  const note = h('p', { class: 'quiz-note', role: 'status' });
  const count = h('span', { class: 'muted' });
  const clock = h('div', { class: 'note-clock', 'aria-hidden': 'true' }, h('i'));
  const again = h('button', { type: 'button', onclick: () => play(round.question.sounds, true) }, icon('listen'), 'Ще раз');
  const show = h('button', { type: 'button', onclick: () => reveal(`${lesson.ask.includes('ear') ? 'Послухай ще раз' : 'Подивись'} і вибери правильну відповідь.`) }, 'Показати відповідь');
  const sound = toggle('Звук', store.settings.quizSound, (quizSound) => store.set({ quizSound }));
  let round = null; // { keys, length, index, right, misses, question, tries, waiting }
  let timer = null;
  let limit = null;
  let gone = false;

  function halt() {
    clearTimeout(timer);
    clearTimeout(limit);
    engine.silence();
    round = null;
    fretboard.ask(null);
    fretboard.hideHand();
  }

  function showIntro() {
    halt();
    setStage(false);
    fretboard.setArea({ ...lesson, view });
    fretboard.showPattern(places.map((p) => ({ ...p.position, name: p.name, midi: p.midi, finger: p.finger, strong: true })));
    const memo = memoCards(lesson);
    const need = Math.ceil((ROUND_LENGTH * PASS_PERCENT) / 100);
    article.replaceChildren(
      lessonHeader(lesson, store, {
        level,
        levels: levelPicker(lesson, store, chosen),
        facts: [`${ROUND_LENGTH} запитань`],
        actions: [h('button', { type: 'button', class: 'primary big', onclick: () => start() }, icon('play'), 'Почати')],
      }),
      h('section', { class: 'lesson-section' },
        h('h2', {}, 'Що запам’ятати'),
        h('p', { class: 'practice-tip' }, `${seconds ? `На кожне запитання — ${plural(seconds, 'секунда', 'секунди', 'секунд')}.` : 'Думай скільки треба, таймера немає.'} Для заліку дай ${need} з ${ROUND_LENGTH} відповідей з першої спроби.`),
        places.length > 0 && h('ul', { class: 'note-cards' }, places.map((place) => noteCard(place, listen))),
        memo.length > 0 && h('ul', { class: 'memo-cards' }, memo.map(([left, right, about]) => h('li', {}, about ? renderValue(left[0], left.length > 1) : h('span', { class: 'memo-key' }, left), h('strong', {}, right), about && h('span', { class: 'muted' }, about)))),
        lesson.gaps && h('div', { class: 'row' }, [['Вища', 1], ['Нижча', -1]].map(([text, way]) => h('button', { type: 'button', onclick: () => play([55, 55 + way * lesson.gaps.at(-1)], true) }, icon('listen'), text))),
      ),
    );
  }

  /** Зіграти ноти по черзі. always — навіть коли звук вимкнено: на слух інакше не відповісти. */
  async function play(sounds, always = false) {
    if (!sounds.length || !(always || store.settings.quizSound)) return;
    const { question } = round ?? {};
    await engine.prepare();
    if (gone || (round && round.question !== question)) return;
    engine.silence();
    const voice = voiceFor(lesson, store.settings.guitar);
    sounds.forEach((midi, i) => engine.pluckAt(engine.now + 0.03 + i * APART, midi, 0.9, 0, voice));
  }

  function start(keys = undefined, length = ROUND_LENGTH) {
    halt();
    round = { keys, length, index: 0, right: 0, misses: new Map(), question: null, tries: 0, waiting: false };
    setStage(true);
    hud.streak(0);
    show.hidden = false;
    article.replaceChildren(hud.element, h('div', { class: 'quiz-body' }, title, picture, clock, options, note), h('div', { class: 'transport' }, again, show, sound, count));
    ask();
  }

  function ask() {
    const question = nextQuestion(lesson, store.quizStats, round.question?.key, Math.random, round.keys);
    Object.assign(round, { question, tries: 0, waiting: true });
    const { kind, place, value } = question;
    hud.say('');
    hud.progress(round.index / round.length);
    count.textContent = `${round.index + 1} з ${round.length}`;
    title.textContent = question.title;
    note.textContent = question.options ? '' : 'Натисни місце на грифі внизу.';
    note.dataset.status = '';
    show.disabled = false;
    again.hidden = kind !== 'ear';
    sound.hidden = kind === 'ear' || kind === 'length';
    picture.replaceChildren(...[
      (kind === 'read' || kind === 'locate') && renderSingle(place.name),
      kind === 'length' && renderValue(value[0], value.length > 1),
    ].filter(Boolean));
    picture.hidden = !picture.childElementCount;
    options.hidden = !question.options;
    options.replaceChildren(...(question.options ?? []).map(({ id, label }, i) => h('button', { type: 'button', 'data-id': id, 'aria-label': label, onclick: () => answer(id) }, h('small', { 'aria-hidden': 'true' }, String(i + 1)), label)));
    fretboard.hideHand();
    fretboard.setArea({ ...lesson, view, bare: true });
    fretboard.showPattern(kind === 'where' ? [{ ...place.position, midi: place.midi, text: '?', finger: place.finger, strong: true }] : []);
    fretboard.ask(question.options ? null : (spot) => answer(spot));
    clock.hidden = !seconds;
    clearTimeout(limit);
    if (kind === 'ear') play(question.sounds, true);
    if (!seconds) return;
    clock.style.setProperty('--seconds', `${seconds}s`);
    clock.firstChild.replaceWith(h('i'));
    limit = setTimeout(() => reveal('Час вийшов. Вибери правильну відповідь, щоб запам’ятати.'), seconds * 1000);
  }

  /** Показати правильне: відповідь уже не зарахується, але її ще треба вибрати самому. */
  function reveal(text) {
    if (!round?.waiting) return;
    const { question } = round;
    clearTimeout(limit);
    clock.hidden = true;
    round.tries++;
    show.disabled = true;
    say(`${text} ${explainAnswer(question)}`, 'time');
    options.querySelector(`[data-id="${question.answer}"]`)?.classList.add('hint');
    if (!question.options) fretboard.showHand(question.place);
  }

  function say(text, status) {
    note.textContent = text;
    note.dataset.status = status;
  }

  function answer(picked) {
    if (!round?.waiting) return;
    const { question } = round;
    const button = question.options && options.querySelector(`[data-id="${picked}"]`);
    if (!isRight(question, picked)) {
      round.tries++;
      hud.streak(0);
      round.streak = 0;
      hud.say('Ще раз', 'bad');
      say(explainAnswer(question, picked), 'bad');
      if (button) {
        button.classList.add('wrong');
        button.disabled = true;
      } else {
        fretboard.showHeard(picked.midi, 'bad');
        fretboard.showHand(question.place);
      }
      if (question.kind === 'ear') play(question.sounds, true);
      return;
    }
    clearTimeout(limit);
    clock.hidden = true;
    const clean = round.tries === 0;
    store.countQuiz(question.key, clean);
    if (clean) round.right++;
    else round.misses.set(question.key, question);
    round.streak = clean ? (round.streak ?? 0) + 1 : 0;
    round.waiting = false;
    round.index++;
    show.disabled = true;
    hud.progress(round.index / round.length);
    hud.streak(round.streak);
    hud.say('Так!', 'ok');
    button?.classList.add('right');
    if (question.place) {
      fretboard.showHand(question.place);
      fretboard.showHeard(question.place.midi, 'ok', question.place.name);
      if (clean) say(`${fullName(question.place.name)}`, 'ok');
    } else if (clean) say('', '');
    if (question.kind !== 'ear') play(question.sounds);
    timer = setTimeout(round.index === round.length ? finish : ask, clean ? NEXT_MS : NEXT_MS * 2);
  }

  function finish() {
    const { right, misses, keys, length } = round;
    halt();
    hud.progress(1);
    hud.say('');
    hud.streak(0);
    setStage(false);
    fretboard.setArea({ ...lesson, view });
    const weak = [...misses.values()];
    fretboard.showPattern(weak.filter((q) => q.place).map(({ place: p }) => ({ ...p.position, name: p.name, midi: p.midi, finger: p.finger, strong: true })));
    const actions = [
      weak.length > 0 && h('button', { type: 'button', onclick: () => start([...misses.keys()], Math.max(4, misses.size)) }, 'Повторити складне'),
      h('button', { type: 'button', onclick: () => start() }, keys ? 'Уся вправа' : 'Ще раз'),
      h('button', { type: 'button', class: 'quiet', onclick: showIntro }, 'До уроку'),
    ];
    const lines = weak.length > 0 && h('section', { class: 'lesson-section' }, h('h2', {}, 'Варто повторити'), h('ul', { class: 'quiz-review' }, weak.map((q) => h('li', {}, explainAnswer(q)))));
    if (keys) {
      article.replaceChildren(h('section', { class: 'result' },
        h('h2', {}, weak.length ? 'Повторення завершено' : 'Тепер усе з першого разу'),
        h('p', {}, `З першої спроби — ${right} з ${length}.`),
        h('div', { class: 'row center' }, actions.filter(Boolean)),
      ), lines || '');
      return;
    }
    const percent = Math.round((100 * right) / length);
    const passed = percent >= PASS_PERCENT ? level : 0;
    const practice = store.record({ lesson: lesson.id, mode: 'scored', percent, tried: level, level: passed });
    article.replaceChildren(resultPanel(lesson, percent, [h('p', {}, `З першої спроби — ${right} з ${length}.`)], { store, level: passed, practice, actions: actions.filter(Boolean) }), lines || '');
  }

  showIntro();

  return {
    element: article,
    neck,
    onNote: () => (round ? 'ignore' : undefined), // мікрофон чує колонки
    onSpace: () => !round && start(),
    /** Варіанти можна вибирати цифрами. */
    onKey(e) {
      const button = round?.waiting && /^[1-9]$/.test(e.key) && options.children[Number(e.key) - 1];
      if (!button || options.hidden) return false;
      button.click();
      return true;
    },
    destroy() {
      gone = true;
      halt();
    },
  };
}
