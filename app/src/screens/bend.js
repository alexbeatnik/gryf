// Тренажер підтяжок: малює висоту струни в реальному часі й каже, чи дотягнуто.

import { judgeBend } from '../blues.js';
import { PASS_PERCENT } from '../lessons.js';
import { bendRule } from '../levels.js';
import { svg } from '../svg.js';
import { describePlace, FINGERS, freqToMidi, fullName, midiToName, parseNote, STRINGS } from '../theory.js';
import { h, icon } from '../ui.js';
import { createHud, lessonHeader, levelPicker, openLevel, resultPanel, setStage, soundTrouble } from './shared.js';

const ROUNDS = 8;
const SPAN = 2.4; // скільки секунд підтяжки вміщає графік
const W = 900;
const H = 300;
const LEFT = 120;

export function bendScreen({ engine, fretboard, store, warmUp }, lesson, asked) {
  const chosen = openLevel(lesson, store, asked);
  const { level } = chosen;
  const rule = bendRule(level); // що вищий рівень, то вужча смуга й довше тримати
  const { semitones, string, finger } = lesson.bend;
  const from = parseNote(lesson.bend.from).midi;
  const goal = from + semitones;
  // Тягне один палець, а ті, що перед ним, стають на ту саму струну й допомагають.
  const place = { position: { string, fret: from - STRINGS[string - 1].midi }, finger, helpers: [1, 2, 3].filter((n) => n < finger) };
  const names = { from: fullName(midiToName(from, true)), goal: fullName(midiToName(goal, true)) };
  const trouble = soundTrouble(engine);

  // ---- Графік: знизу початкова нота, зелена смуга — ціль ----
  const top = goal + 0.9;
  const bottom = from - 0.5;
  const y = (midi) => H - 24 - ((Math.min(top, Math.max(bottom, midi)) - bottom) / (top - bottom)) * (H - 48);
  const x = (t) => LEFT + (Math.min(t, SPAN) / SPAN) * (W - LEFT - 10);
  const trace = svg('polyline', { class: 'bend-trace', points: '' });
  const graph = svg(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, class: 'score bend-graph', role: 'img', 'aria-label': 'Висота струни під час підтяжки' },
    svg('rect', { x: LEFT, y: y(goal + rule.tolerance), width: W - LEFT - 10, height: y(goal - rule.tolerance) - y(goal + rule.tolerance), rx: 8, class: 'bend-goal' }),
    svg('line', { x1: LEFT, x2: W - 10, y1: y(from), y2: y(from), class: 'staff-line' }),
    svg('text', { x: LEFT - 14, y: y(goal) + 6, 'text-anchor': 'end', class: 'bend-name' }, names.goal),
    svg('text', { x: LEFT - 14, y: y(from) + 6, 'text-anchor': 'end', class: 'bend-name' }, names.from),
    trace,
  );
  const canvas = h('div', { class: 'canvas padded' }, graph);

  const hud = createHud(showIntro);
  const dots = h('ol', { class: 'rounds', 'aria-label': 'Спроби' });
  const article = h('article', { class: 'lesson' });
  let round = null; // { results, take: { t0, points, last } | null }
  let demoUntil = 0;
  let starting = false;

  function showIntro() {
    round = null;
    setStage(false);
    fretboard.showHand(place);
    trace.setAttribute('points', '');
    article.replaceChildren(
      lessonHeader(lesson, store, {
        level,
        levels: levelPicker(lesson, store, chosen),
        facts: [`${ROUNDS} спроб`, lesson.bend.semitones === 1 ? 'Півтон' : 'Цілий тон'],
        actions: [
          h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), 'Почати'),
          h('button', { type: 'button', class: 'big', onclick: playDemo }, icon('listen'), 'Послухати'),
        ],
      }),
      trouble.element,
      h(
        'section', { class: 'lesson-section' }, h('h2', {}, 'Як зробити підтяжку'),
        h('ol', { class: 'how' },
          h('li', {}, h('strong', {}, 'Постав'), ` ${FINGERS[finger]} палець на ${string} струну, ${place.position.fret} лад. Вказівний і середній стають на ту саму струну позаду нього.`),
          h('li', {}, h('strong', {}, 'Вдар'), ` струну й послухай ${names.from}.`),
          h('li', {}, h('strong', {}, 'Тягни'), ` струну трьома пальцями, повертаючи кисть, доки не почуєш ${names.goal}. Затримайся там${level > 1 ? ` на ${String(rule.hold).replace('.', ',')} секунди` : ''}.`),
        ),
      ),
      canvas,
    );
  }

  function update() {
    hud.progress(round.results.length / ROUNDS);
    dots.replaceChildren(
      ...Array.from({ length: ROUNDS }, (_, i) => {
        const r = round.results[i];
        return h('li', { 'data-status': r ? (r === 'ok' ? 'ok' : 'bad') : '' }, String(i + 1));
      }),
    );
  }

  async function playDemo() {
    await engine.prepare();
    if (round || !article.isConnected) return;
    engine.silence();
    const at = engine.now + 0.1;
    engine.pluckAt(at, from, 2.2, semitones, 'blues');
    demoUntil = at + 2.6;
  }

  async function start() {
    if (starting || round) return;
    starting = true;
    const ready = (engine.state === 'on' || await engine.enable()) && article.isConnected && await warmUp(lesson);
    starting = false;
    if (!ready || !article.isConnected) return;
    engine.silence();
    demoUntil = 0;
    trace.setAttribute('points', '');
    round = { results: [], take: null };
    setStage(true);
    fretboard.showHand(place);
    article.replaceChildren(hud.element, canvas, h('div', { class: 'transport' }, h('button', { type: 'button', class: 'primary big', onclick: showIntro }, icon('stop'), 'Зупинити'), dots));
    update();
    hud.say(`Вдар ${names.from} і тягни до зеленої смуги`);
  }

  function finishTake() {
    const { points } = round.take;
    round.take = null;
    const r = judgeBend(points, goal, rule);
    round.results.push(r.status);
    const cents = Math.abs(r.cents);
    const texts = {
      ok: 'Влучно',
      flat: `Недотягнуто на ${cents} центів`,
      sharp: `Перетягнуто на ${cents} центів`,
      short: 'Дотягнуто, але не втримано: затримайся нагорі',
    };
    if (round.results.length === ROUNDS) return finish();
    update();
    hud.say(`${texts[r.status]}. Ще раз`, r.status === 'ok' ? 'ok' : 'bad');
  }

  function finish() {
    const { results } = round;
    round = null;
    const count = (status) => results.filter((s) => s === status).length;
    const percent = Math.round((100 * count('ok')) / ROUNDS);
    const passed = percent >= PASS_PERCENT ? level : 0;
    let run = 0;
    const streak = Math.max(...results.map((s) => (run = s === 'ok' ? run + 1 : 0)));
    const practice = store.record({ lesson: lesson.id, mode: 'scored', percent, tried: level, level: passed, streak, hits: count('ok') });
    setStage(false);
    const tip =
      count('flat') > count('sharp')
        ? 'Частіше не вистачає висоти. Тягни трьома пальцями разом і повертай кисть, а не згинай пальці.'
        : count('sharp') > count('flat')
          ? 'Частіше виходить зависоко. Тягни повільніше й зупиняйся на слух.'
          : null;
    article.replaceChildren(
      resultPanel(lesson, percent, [h('p', {}, `Влучних підтяжок: ${count('ok')} з ${ROUNDS}.`), tip && h('p', {}, tip)].filter(Boolean), {
        store,
        level: passed,
        practice,
        actions: [h('button', { type: 'button', onclick: start }, 'Ще раз'), h('button', { type: 'button', class: 'quiet', onclick: showIntro }, 'До уроку')],
      }),
    );
  }

  // Гітару відключили посеред вправи: пояснення й кнопка, що це лагодить, — на сторінці уроку.
  const onState = () => engine.state === 'error' && round && showIntro();
  engine.addEventListener('state', onState);
  fretboard.setArea({ ...lesson, view: [lesson.position - 2, lesson.position + 4] });
  showIntro();

  return {
    element: article,
    neck: true,
    onNote({ time, midi, legato, soft }) {
      if (engine.now < demoUntil) return 'ignore';
      if (!round) return undefined;
      if (legato) return 'ignore'; // це вона й тягнеться
      if (round.take) finishTake();
      if (!round) return 'ignore';
      // Під час удару струну вже могли трохи підтягнути, тому дивимось, чи нота між початком і ціллю.
      if (midi < from - 0.7 || midi > goal + 0.5) {
        if (soft) return 'ignore';
        hud.say(`Прозвучало ${fullName(midiToName(Math.round(midi), true))}. Почни з ${names.from}: ${describePlace(place)}`, 'bad');
        return 'bad';
      }
      round.take = { t0: time, points: [], last: time };
      trace.setAttribute('points', '');
      hud.say('Тягни…');
      return 'heard';
    },
    onFrame({ time, pitch }) {
      const take = round?.take;
      if (!take) return;
      const t = time - take.t0;
      if (pitch && pitch.clarity > 0.8) {
        const midi = freqToMidi(pitch.freq);
        // Октавні збої та чужі струни на графік не пускаємо.
        if (midi > from - 1 && midi < goal + 2) {
          take.points.push({ t, midi });
          take.last = time;
          trace.setAttribute('points', take.points.map((p) => `${x(p.t).toFixed(1)},${y(p.midi).toFixed(1)}`).join(' '));
          trace.dataset.status = Math.abs(midi - goal) <= rule.tolerance ? 'ok' : '';
        }
      }
      if (t > SPAN || time - take.last > 0.35) finishTake();
    },
    onSpace: () => (round ? showIntro() : start()),
    destroy() {
      round = null;
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
