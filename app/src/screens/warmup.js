// Розминка під метроном. Той самий екран відкривається сам по собі (#/warmup) і перед початком вправи.

import { explain } from '../coach.js';
import { createRibbon } from '../ribbon.js';
import { Judge, parseBars } from '../score.js';
import { h, icon, segmented } from '../ui.js';
import { WARMUP, WARMUP_STEP, WARMUP_WHEN, weakFinger } from '../warmup.js';
import { createHud, rewards, setStage, soundTrouble } from './shared.js';

const FASTEST = 140;
const EVEN = 80; // з якого відсотка пропонувати швидше
const FINGER_TO = ['', 'вказівному', 'середньому', 'безіменному', 'мізинцю'];

/** lesson — урок, перед яким розминаємось, або null. onDone(true) — далі до вправи, onDone(false) — назад. */
export function warmupScreen({ engine, fretboard, store }, { lesson = null, onDone }) {
  const items = parseBars(WARMUP.bars, WARMUP.beats);
  const totalBeats = WARMUP.bars.length * WARMUP.beats;
  const trouble = soundTrouble(engine);
  const article = h('article', { class: 'lesson warmup' });
  const hud = createHud(() => intro());
  const canvas = h('div', { class: 'canvas' });
  const overlay = h('div', { class: 'overlay', hidden: true });
  let bpm = store.settings.warmupBpm;
  let run = null;
  let ribbon = null;
  let raf = 0;
  let starting = false;
  let gone = false;

  const bpmText = h('output', {});
  const slider = h('input', { type: 'range', min: '40', max: String(FASTEST), step: '2', value: String(bpm), oninput: (e) => setTempo(Number(e.target.value)) });
  function setTempo(value) {
    bpm = Math.min(FASTEST, value);
    slider.value = String(bpm);
    bpmText.textContent = `${bpm} уд/хв`;
    store.set({ warmupBpm: bpm });
  }

  function halt() {
    cancelAnimationFrame(raf);
    engine.silence();
    run = null;
    fretboard.hideHand();
  }

  function intro() {
    halt();
    ribbon?.destroy();
    ribbon = null;
    setStage(false);
    fretboard.setArea({});
    fretboard.showPattern(items.slice(0, items.length / 2).map((i) => ({ ...i.position, midi: i.midi, finger: i.finger, text: String(i.finger), strong: true })));
    article.replaceChildren(
      h('header', { class: 'page-head warmup-head' },
        h('p', { class: 'warmup-context' }, icon('flame'), lesson ? `Перед уроком «${lesson.title}»` : 'Хвилина для пальців'),
        h('h1', {}, 'Розминка 1–2–3–4'),
        h('p', { class: 'lesson-text' }, 'На кожній струні по черзі притисни лади 1, 2, 3 і 4: на кожен лад свій палець. Іди від товстої шостої струни до тонкої першої, а потім назад: 4, 3, 2, 1. Один удар на кожне клацання метронома.'),
        h('div', { class: 'row lesson-actions' },
          h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), 'Почати розминку'),
          lesson && h('button', { type: 'button', class: 'big', onclick: () => onDone(true) }, 'Одразу до уроку'),
          h('label', { class: 'tempo' }, h('span', {}, 'Темп'), slider, bpmText),
        ),
      ),
      trouble.element,
      h('section', { class: 'lesson-section' },
        h('ul', { class: 'warmup-tips' },
          h('li', {}, h('strong', {}, 'Тисни легко'), 'Кінчиком пальця, одразу перед поріжком. Якщо струна дзвенить чисто, сильніше не треба.'),
          h('li', {}, h('strong', {}, 'Тримай пальці близько'), 'Вільні пальці чекають над своїми ладами, а не відлітають від грифа.'),
          h('li', {}, h('strong', {}, 'Болить — зупинись'), 'Струсни кисть і відпочинь. Повільно й рівно краще, ніж швидко.'),
        ),
        segmented('Коли пропонувати розминку', WARMUP_WHEN, store.settings.warmup, (warmup) => store.set({ warmup })),
      ),
    );
  }

  async function start() {
    if (starting || run) return;
    starting = true;
    const ready = engine.state === 'on' || await engine.enable();
    if (ready) await engine.prepare();
    starting = false;
    if (!ready || gone) return;
    engine.silence();
    setStage(true);
    fretboard.showPattern([]);
    overlay.hidden = true;
    ribbon?.destroy();
    ribbon = createRibbon({ items, beats: WARMUP.beats, names: store.settings.names });
    canvas.replaceChildren(ribbon.element);
    article.replaceChildren(hud.element, canvas, h('div', { class: 'transport' }, h('button', { type: 'button', class: 'primary big', onclick: intro }, icon('stop'), 'Зупинити'), h('span', { class: 'muted' }, `${bpm} уд/хв`)), overlay);
    const beat = 60 / bpm;
    const startAt = engine.now + 0.25 + WARMUP.beats * beat;
    run = { startAt, beat, judge: new Judge(items, bpm), guide: 0, streak: 0, best: 0 };
    for (let b = -WARMUP.beats; b < totalBeats; b++) engine.click(startAt + b * beat, b % WARMUP.beats === 0);
    hud.streak(0);
    hud.progress(0);
    hud.say('');
    fretboard.showHand(items[0]);
    tick();
  }

  function tick() {
    const beatNow = (engine.heardNow - run.startAt) / run.beat;
    if (beatNow < 0) {
      const count = Math.floor(beatNow + WARMUP.beats) + 1;
      if (count > 0) hud.say(String(count), 'count');
    } else if (hud.feedback.dataset.status === 'count') hud.say('');
    ribbon.moveTo(beatNow);
    hud.progress(beatNow / totalBeats);
    // Щойно нота прозвучала, рука показує наступну.
    const guide = Math.min(items.length - 1, Math.max(0, Math.floor(beatNow + 0.5)));
    if (guide !== run.guide) {
      run.guide = guide;
      fretboard.showHand(items[guide]);
    }
    const judged = engine.now - engine.latency - run.startAt - 0.25;
    for (const n of run.judge.sweep(judged)) {
      ribbon.mark(n.item.index, 'missed', 'пропуск');
      keepStreak(false);
    }
    if (judged > totalBeats * run.beat) return finish();
    raf = requestAnimationFrame(tick);
  }

  function keepStreak(good) {
    run.streak = good ? run.streak + 1 : 0;
    run.best = Math.max(run.best, run.streak);
    hud.streak(run.streak);
  }

  function hit({ time, midi, legato, soft }) {
    const at = time - engine.latency - run.startAt;
    if (at < -run.beat / 2) return 'heard';
    const n = run.judge.hit({ time: at, midi, legato, soft });
    if (!n) return legato || soft ? 'ignore' : 'heard';
    const [text, short, tone] = {
      ok: ['Точно', '', 'ok'],
      early: ['Зарано: дочекайся клацання', 'рано', 'time'],
      late: ['Запізно: веди палець заздалегідь', 'пізно', 'time'],
      wrong: [explain(midi, n.item), 'інша', 'bad'],
    }[n.status];
    ribbon.mark(n.item.index, n.status, short);
    keepStreak(n.status === 'ok');
    hud.say(text, tone);
    return tone;
  }

  function finish() {
    const { judge, best } = run;
    const s = judge.summary();
    const inPitch = s.ok + s.early + s.late;
    halt();
    hud.say('');
    const played = inPitch + s.wrong > 0;
    const practice = played && store.record({ mode: 'warmup', percent: s.percent, bpm, streak: best, hits: inPitch });
    const weak = weakFinger(judge.notes);
    const faster = Math.min(FASTEST, bpm + WARMUP_STEP);
    const canClimb = played && s.percent >= EVEN && faster > bpm;
    const words = !played
      ? 'Жодної ноти не чути. Перевір, чи рухається індикатор рівня вгорі праворуч, коли граєш.'
      : weak
        ? `Правильних нот — ${inPitch} з ${s.total}. Найважче дається ${FINGER_TO[weak]} (${weak}): зіграй ним кілька разів повільно, а тоді повтори.`
        : `Правильних нот — ${inPitch} з ${s.total}.${canClimb ? ' Звучить рівно, можна трохи швидше.' : ' Головне — рівно й без напруги.'}`;
    overlay.replaceChildren(h('section', { class: 'result' },
      h('h2', {}, played ? 'Пальці розігріто' : 'Розминку не почуто'),
      practice && rewards(practice),
      h('p', {}, words),
      h('div', { class: 'row center' },
        h('button', { type: 'button', class: 'primary', onclick: () => onDone(true) }, lesson ? `До уроку: ${lesson.title}` : 'До уроків'),
        canClimb && h('button', { type: 'button', onclick: () => { setTempo(faster); start(); } }, `Швидше · ${faster} уд/хв`),
        h('button', { type: 'button', onclick: start }, 'Ще раз'),
      ),
    ));
    overlay.hidden = false;
  }

  const onState = () => {
    if (engine.state === 'error' && run) intro();
  };
  engine.addEventListener('state', onState);
  setTempo(bpm);
  intro();

  return {
    element: article,
    neck: true,
    onNote: (note) => (run ? hit(note) : undefined),
    onSpace: () => (run ? intro() : start()),
    destroy() {
      gone = true;
      halt();
      ribbon?.destroy();
      setStage(false);
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
