// Сторінка «Ноти»: що вже вивчено, що сьогодні вчити й де все це на грифі.

import { doneToday, isKnown, KNOWN, NOTE_PATH, placeOf } from '../note-knowledge.js';
import { fullName, STRINGS } from '../theory.js';
import { h, icon, plural } from '../ui.js';
import { createTrainer } from './notes.js';
import { noteCard, notePreview, practiceFeedback, soundTrouble } from './shared.js';

export function notebookScreen({ engine, fretboard, store, warmUp }) {
  const trouble = soundTrouble(engine);
  const article = h('article', { class: 'lesson notebook' });
  const listen = notePreview(engine, store, {});
  const trainer = createTrainer({ engine, fretboard, store, warmUp, article, onExit: () => show() });
  const all = NOTE_PATH.map(placeOf);
  const known = (key) => isKnown(store.noteStats[key]);
  const task = () => store.tasks().find((t) => t.kind === 'notes');

  /** Після нот дня можна вчити наступні. */
  const more = () => NOTE_PATH.filter((key) => !known(key)).slice(0, 3);
  const keysNow = () => (task().done ? more() : task().keys);
  const start = () => trainer.begin({ keys: keysNow(), mix: NOTE_PATH.filter(known), kind: 'learn', onDone: ({ right, best }) => show(store.record({ mode: 'notes', streak: best, hits: right })) });

  function show(practice = null) {
    trainer.stop();
    const { done } = task();
    const keys = keysNow();
    const count = NOTE_PATH.filter(known).length;
    fretboard.showPattern(all.map((p) => ({ ...p.position, name: p.name, midi: p.midi, finger: p.finger, strong: known(p.key) })));
    const today = store.today();
    article.replaceChildren(
      h('header', { class: 'page-head' },
        h('h1', {}, 'Ноти'),
        h('p', { class: 'lesson-text' }, done
          ? 'Ноти дня здано, решта задач відкрита. Хочеш — вчи наступні.'
          : 'Спершу ноти дня, потім решта задач. Апка покаже ноту на стані, а ти знайди її на грифі. Двічі поспіль без підказки — і нота твоя.'),
        practice && h('div', { class: 'page-rewards' }, practiceFeedback(practice)),
        h('div', { class: 'row' },
          keys.length > 0 && h('button', { type: 'button', class: `big${practice && done ? '' : ' primary'}`, onclick: start }, icon('play'), done ? 'Вчити наступні' : 'Почати ноти дня'),
          done && h('a', { class: `button big${practice || !keys.length ? ' primary' : ''}`, href: '#/' }, 'До задач дня'),
        ),
      ),
      trouble.element,
      keys.length
        ? h('section', { class: 'lesson-section' }, h('h2', {}, done ? 'Наступні ноти' : 'Ноти дня'), h('ul', { class: 'note-cards' }, keys.map((key) => noteCard(placeOf(key), listen))))
        : '',
      h('section', { class: 'lesson-section' },
        h('div', { class: 'section-head' }, h('h2', {}, 'Гриф біля голівки'), h('p', { class: 'known-count' }, `Вивчено ${count} з ${NOTE_PATH.length}`)),
        h('ul', { class: 'note-strings' }, STRINGS.map((string) => h('li', {},
          h('strong', {}, `${string.number} струна`),
          h('ul', {}, all.filter((p) => p.position.string === string.number).sort((a, b) => a.position.fret - b.position.fret).map((p) => {
            const stat = store.noteStats[p.key];
            const state = known(p.key) ? (doneToday(stat, today) ? 'вивчено, сьогодні згадано' : 'вивчено') : stat?.seen ? `${plural(Math.min(stat.run, KNOWN), 'раз', 'рази', 'разів')} поспіль з ${KNOWN}` : 'ще не вчили';
            return h('li', { class: `note-chip${known(p.key) ? ' known' : stat?.seen ? ' started' : ''}`, title: state },
              known(p.key) && icon('check'), fullName(p.name), h('small', {}, p.position.fret ? `${p.position.fret} лад` : 'відкрита'), h('span', { class: 'sr-only' }, state));
          })),
        ))),
      ),
    );
  }

  const onState = () => {
    if (trainer.playing && engine.state === 'error') show();
  };
  engine.addEventListener('state', onState);
  show();

  return {
    element: article,
    neck: true,
    onNote: trainer.onNote,
    onSpace: () => !trainer.playing && keysNow().length && start(),
    destroy() {
      trainer.stop();
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
