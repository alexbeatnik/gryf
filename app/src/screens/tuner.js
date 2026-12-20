import { describePosition, freqToMidi, fullName, midiToFreq, midiToName, STRINGS } from '../theory.js';
import { label, line, svg } from '../svg.js';
import { h, icon } from '../ui.js';
import { soundTrouble } from './shared.js';

const IN_TUNE = 4; // центи
const REACH = 62; // на стільки градусів стрілка відхиляється за 50 центів
const HOLD = 0.3; // с: короткий стрибок висоти ще не означає, що струна настроєна
const HZ = new Intl.NumberFormat('uk', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Дуга з поділками по 5 центів і стрілка, що обертається навколо низу. */
function createDial() {
  const at = (cents, r) => {
    const a = ((cents / 50) * REACH * Math.PI) / 180;
    return [300 + Math.sin(a) * r, 290 - Math.cos(a) * r];
  };
  const ticks = Array.from({ length: 21 }, (_, i) => (i - 10) * 5);
  const needle = svg('g', { class: 'needle' }, line(300, 290, 300, 62));
  const element = svg(
    'svg',
    { viewBox: '0 15 600 295', class: 'dial-face', 'aria-hidden': 'true' },
    svg('path', { d: `M${at(-IN_TUNE, 238)} A238 238 0 0 1 ${at(IN_TUNE, 238)} L300 290Z`, class: 'zone' }),
    ticks.map((c) => line(...at(c, 250), ...at(c, c % 25 ? 234 : 222), c === 0 ? 'dial good' : 'dial')),
    label(...at(-58, 226), 'нижче', 'dial-word'),
    label(...at(58, 226), 'вище', 'dial-word'),
    needle,
    svg('circle', { cx: 300, cy: 290, r: 12, class: 'callout-dot' }),
  );
  return {
    element,
    show(cents, status) {
      needle.style.transform = `rotate(${(Math.max(-50, Math.min(50, cents)) / 50) * REACH}deg)`;
      needle.dataset.status = status;
    },
  };
}

export function tunerScreen({ engine, returnTo }) {
  const trouble = soundTrouble(engine);
  let locked = null;
  let recent = [];
  let lastHeard = 0;
  let near = null;
  const tuned = new Set();

  const dial = createDial();
  const noteText = h('p', { class: 'tuner-note' }, '—');
  const advice = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const frequency = h('p', { class: 'tuner-frequency' }, '— Гц');
  const summary = h('p', { class: 'tuner-count muted', role: 'status' }, 'Підтверджено 0 з 6 струн');
  const auto = h('button', { type: 'button', 'aria-pressed': 'true', onclick: () => lock(null) }, 'Автовибір');
  const buttons = STRINGS.map((s) =>
    h(
      'button',
      { type: 'button', 'aria-pressed': 'false', onclick: () => lock(locked === s ? null : s) },
      h('strong', {}, fullName(s.name)),
      h('span', {}, `${s.number} струна`),
      h('span', { class: 'string-check', hidden: true }, icon('check'), h('span', { class: 'sr-only' }, 'Підтверджено')),
    ),
  );
  const start = h('button', { type: 'button', class: 'primary', onclick: () => engine.enable() }, icon('plug'), 'Увімкнути гітару');

  function lock(s) {
    locked = s;
    auto.setAttribute('aria-pressed', String(!locked));
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(STRINGS[i] === locked)));
    idle();
  }

  function idle() {
    recent = [];
    near = null;
    lastHeard = 0;
    noteText.textContent = locked ? fullName(locked.name) : '—';
    frequency.textContent = '— Гц';
    dial.show(0, '');
    buttons.forEach((b) => b.classList.remove('active'));
    advice.dataset.status = '';
    start.hidden = engine.state === 'on' || engine.state === 'starting';
    if (engine.state !== 'on') advice.textContent = engine.state === 'starting' ? 'Підключаю вхід…' : 'Підключи вхід, щоб почати';
    else advice.textContent = locked ? `Грай: ${describePosition({ string: locked.number, fret: 0 })}` : 'Зіграй одну відкриту струну';
  }

  engine.addEventListener('state', idle);
  idle();

  return {
    element: h(
      'article',
      { class: 'tuner' },
      returnTo && h('a', { class: 'back', href: returnTo }, icon('back'), 'Назад до уроку'),
      h('h1', {}, 'Тюнер'),
      h('p', { class: 'lesson-text' }, 'Зіграй одну відкриту струну й повільно крути кілочок, доки стрілка не стане посередині.'),
      trouble.element,
      h('div', { class: 'tuner-layout' },
        h('section', { class: 'sheet tuner-sheet', 'aria-label': 'Висота звуку' }, noteText, frequency, dial.element, advice, start),
        h('section', { class: 'sheet tuner-strings', 'aria-labelledby': 'strings-title' },
          h('h2', { id: 'strings-title' }, 'Стандартний стрій'),
          h('p', { class: 'muted' }, 'Якщо гітара сильно розстроєна, вибери струну вручну.'),
          h('div', { class: 'string-buttons', role: 'group', 'aria-label': 'Вибір струни' }, auto, [...buttons].reverse()),
          summary,
        ),
      ),
    ),
    onFrame({ time, pitch }) {
      if (!pitch || pitch.clarity < 0.85) {
        if (lastHeard && time - lastHeard > 0.15) {
          recent = [];
          near = null;
        }
        if (lastHeard && time - lastHeard > 2) idle();
        return;
      }
      lastHeard = time;
      const midi = freqToMidi(pitch.freq);
      if (recent.length && Math.abs(midi - recent.at(-1)) > 0.6) {
        recent = [];
        near = null;
      }
      recent.push(midi);
      if (recent.length > 9) recent.shift();
      if (recent.length < 4) return;

      const steady = [...recent].sort((a, b) => a - b)[recent.length >> 1];
      const target = locked ?? STRINGS.reduce((a, b) => (Math.abs(b.midi - steady) < Math.abs(a.midi - steady) ? b : a));
      const cents = (steady - target.midi) * 100;
      const status = Math.abs(cents) <= IN_TUNE ? 'ok' : 'time';
      const index = STRINGS.indexOf(target);
      if (status !== 'ok') near = null;
      else if (near?.target !== target) near = { target, time };
      else if (time - near.time >= HOLD && !tuned.has(target)) {
        tuned.add(target);
        buttons[index].querySelector('.string-check').hidden = false;
        summary.textContent = `Підтверджено ${tuned.size} з 6 струн`;
      }
      dial.show(cents, status);
      const name = fullName(target.name);
      if (noteText.textContent !== name) noteText.textContent = name;
      const hz = `${HZ.format(midiToFreq(steady))} Гц`;
      if (frequency.textContent !== hz) frequency.textContent = hz;
      buttons.forEach((b, i) => b.classList.toggle('active', i === index));
      advice.dataset.status = status;
      const far = Math.abs(cents) > 50 ? ` Зараз звучить ${fullName(midiToName(Math.round(steady)))}.` : '';
      const message = status === 'ok' ? 'Настроєно' : `${cents < 0 ? 'Нижче' : 'Вище'} на ${Math.round(Math.abs(cents))} центів — ${cents < 0 ? 'підтягни' : 'послаб'} струну.${far}`;
      if (advice.textContent !== message) advice.textContent = message;
    },
    destroy() {
      engine.removeEventListener('state', idle);
      trouble.destroy();
    },
  };
}
