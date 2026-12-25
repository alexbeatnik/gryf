// Малюнки: пояснення для новачків і обкладинки уроків, які малюються з самих нот.

import { parseBars, swingBeat } from './score.js';
import { engrave, staffLines } from './notation.js';
import { strokePath } from './ribbon.js';
import { label, line, svg } from './svg.js';
import { OPEN_CHORDS, placeNote, solfege, STRINGS } from './theory.js';

const picture = (w, h, title, ...children) => svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'art', role: 'img', 'aria-label': title }, children);
const pill = (x, y, w, h, cls) => svg('rect', { x, y, width: w, height: h, rx: Math.min(w, h) / 2, class: cls });

/** Тильний бік лівої долоні. active — які пальці показати яскраво. */
export function handArt(active = [1, 2, 3, 4]) {
  const finger = (n, x, top, tilt) =>
    svg(
      'g',
      { transform: `rotate(${tilt} ${x} 250)`, class: active.includes(n) ? '' : 'dim' },
      pill(x - 23, top, 46, 250 - top + 40, 'skin'),
      svg('circle', { cx: x, cy: top + 25, r: 19, class: `fill-f${n}` }),
      label(x, top + 32, String(n), 'art-digit'),
    );
  return picture(
    420,
    400,
    'Ліва рука: вказівний 1, середній 2, безіменний 3, мізинець 4',
    svg('g', { transform: 'rotate(38 300 310)' }, pill(282, 185, 50, 150, 'skin')),
    finger(4, 118, 110, -9),
    finger(3, 168, 58, -3),
    finger(2, 219, 40, 2),
    finger(1, 270, 66, 8),
    svg('rect', { x: 92, y: 220, width: 206, height: 168, rx: 58, class: 'skin' }),
  );
}

// Стратокастер, гриф ліворуч. Спільний для загального вигляду й для збільшеного корпусу.
const STRAT = 'M436 152 C420 122 396 92 410 72 C424 56 456 74 486 92 C520 112 552 72 606 72 C672 72 704 124 700 172 C696 226 664 274 600 274 C556 274 530 244 498 244 C470 244 450 266 428 262 C406 258 418 216 436 190Z';
const GUARD = 'M446 156 C440 130 452 112 480 110 C512 108 528 122 560 118 C590 114 606 124 620 140 L620 206 C640 214 668 228 672 250 C676 268 650 274 628 266 C600 256 586 236 556 230 C520 224 480 236 458 222 C444 212 448 190 450 184Z';
const PICKUPS = [520, 556, 594];
const KNOBS = [
  [626, 222],
  [648, 240],
  [664, 258],
];

function stratBody() {
  return [
    svg('path', { d: STRAT, class: 'body-wood' }),
    svg('path', { d: GUARD, class: 'guard' }),
    PICKUPS.map((x, i) => svg('rect', { x: x - 8, y: 141, width: 16, height: 58, rx: 7, class: 'pickup', transform: i === 2 ? `rotate(-10 ${x} 170)` : null })),
    svg('rect', { x: 624, y: 140, width: 16, height: 60, rx: 3, class: 'fret' }),
    svg('path', { d: 'M640 196 C664 206 684 226 696 254', class: 'tremolo' }),
    svg('rect', { x: 604, y: 206, width: 5, height: 22, rx: 2.5, class: 'switch-art', transform: 'rotate(-35 606 217)' }),
    KNOBS.map(([cx, cy]) => svg('circle', { cx, cy, r: 9, class: 'knob-art' })),
    svg('ellipse', { cx: 684, cy: 222, rx: 7, ry: 10, class: 'knob-art', transform: 'rotate(-20 684 222)' }),
  ];
}

/** kind — яка гітара в людини: electric малює стратокастер, інакше акустичну. */
export function guitarArt(kind) {
  const note = (x, y, tx, ty, text) => [line(x, y, tx, ty, 'callout'), svg('circle', { cx: x, cy: y, r: 4, class: 'callout-dot' }), label(tx, ty + (ty < y ? -8 : 20), text, 'art-label')];
  const frets = Array.from({ length: 12 }, (_, i) => 118 + 300 * ((1 - 2 ** (-(i + 1) / 12)) / (1 - 2 ** -1)));
  return picture(
    720,
    340,
    'Гітара: голівка, гриф, лади, поріжки, струни, корпус',
    kind === 'electric'
      ? stratBody()
      : [
          svg('path', { d: 'M392 170 C388 92 446 82 486 96 C516 106 526 106 552 88 C606 50 676 84 676 170 C676 256 606 290 552 252 C526 234 516 234 486 244 C446 258 388 248 392 170Z', class: 'body-wood' }),
          svg('circle', { cx: 474, cy: 170, r: 33, class: 'hole' }),
          svg('rect', { x: 588, y: 136, width: 14, height: 68, rx: 4, class: 'wood' }),
        ],
    svg('path', { d: 'M118 150 L104 138 H40 Q30 138 32 150 V190 Q30 202 40 202 H104 L118 190Z', class: 'wood' }),
    svg('rect', { x: 118, y: 150, width: 326, height: 40, class: 'wood' }),
    frets.map((x) => svg('rect', { x: x - 1.2, y: 150, width: 2.4, height: 40, class: 'fret' })),
    svg('rect', { x: 114, y: 148, width: 6, height: 44, class: 'nut' }),
    STRINGS.map((s, i) => svg('line', { x1: 60, x2: kind === 'electric' ? 632 : 594, y1: 154 + i * 6.4, y2: 154 + i * 6.4, class: 'string', 'stroke-width': 0.7 + i * 0.28 })),
    [50, 70, 90].flatMap((x) => [svg('circle', { cx: x, cy: 130, r: 6, class: 'fret' }), svg('circle', { cx: x, cy: 210, r: 6, class: 'fret' })]),
    note(62, 146, 62, 70, 'Голівка'),
    note(176, 162, 176, 70, '2 лад'),
    note(frets[4], 186, frets[4], 272, 'Поріжок'),
    note(330, 170, 330, 70, 'Гриф'),
    note(540, 166, 540, 40, 'Струни'),
    kind === 'electric' ? note(680, 160, 680, 70, 'Корпус') : note(632, 206, 632, 306, 'Корпус'),
  );
}

/** Корпус стратокастера зблизька: датчики, перемикач, ручки, гніздо, важіль. */
export function controlsArt() {
  const zoom = 1.9;
  const at = ([x, y]) => [(x - 420) * zoom + 10, (y - 60) * zoom - 40];
  const note = (point, tx, ty, text) => {
    const [x, y] = at(point);
    return [line(x, y, tx, ty, 'callout'), svg('circle', { cx: x, cy: y, r: 4, class: 'callout-dot' }), label(tx, ty + (ty < y ? -8 : 20), text, 'art-label')];
  };
  return picture(
    720,
    400,
    'Корпус електрогітари: три датчики, перемикач, ручка гучності, дві ручки тону, гніздо для кабелю, важіль',
    svg('g', { transform: `translate(${10 - 420 * zoom} ${-40 - 60 * zoom}) scale(${zoom})` }, stratBody(), STRINGS.map((s, i) => svg('line', { x1: 400, x2: 632, y1: 154 + i * 6.4, y2: 154 + i * 6.4, class: 'string', 'stroke-width': (0.7 + i * 0.28) / zoom }))),
    note([520, 145], 196, 26, 'Датчики'),
    note([556, 145], 196, 26, ''),
    note([594, 145], 196, 26, ''),
    note([606, 216], 300, 380, 'Перемикач'),
    note(KNOBS[0], 470, 380, 'Гучність'),
    note(KNOBS[1], 610, 380, 'Тон'),
    note(KNOBS[2], 610, 380, ''),
    note([684, 222], 690, 30, 'Гніздо'),
    note([692, 246], 560, 26, 'Важіль'),
  );
}

/** active — струна, яку треба вдарити зараз. */
export function stringsArt(active = null) {
  return picture(
    620,
    320,
    'Шість струн, перша найтонша',
    svg('rect', { x: 150, y: 30, width: 450, height: 250, rx: 10, class: 'wood' }),
    STRINGS.map((s) => {
      const y = 56 + (s.number - 1) * 40;
      return [
        svg('line', { x1: 150, x2: 600, y1: y, y2: y, class: `string${s.number === active ? ' target' : ''}`, 'stroke-width': 1.4 + s.number * 0.9 }),
        svg('g', { class: active && s.number !== active ? 'dim' : null }, label(40, y + 8, String(s.number), 'art-number'), label(66, y + 7, solfege(s.name), 'art-label', 'start')),
      ];
    }),
    label(374, 22, 'ближче до підлоги', 'art-note'),
    label(374, 306, 'ближче до обличчя', 'art-note'),
  );
}

/** Три способи поставити палець у лад: посередині, біля поріжка, на поріжку. */
export function pressArt() {
  const panel = (x, shift, good, text) => [
    svg('rect', { x, y: 60, width: 190, height: 130, rx: 8, class: 'wood' }),
    svg('rect', { x: x + 20, y: 60, width: 6, height: 130, class: 'fret' }),
    svg('rect', { x: x + 164, y: 60, width: 6, height: 130, class: 'fret' }),
    svg('line', { x1: x, x2: x + 190, y1: 125, y2: 125, class: 'string', 'stroke-width': 3 }),
    pill(x + shift - 21, -30, 42, 178, good ? 'skin' : 'skin dim'),
    svg('circle', { cx: x + shift, cy: 125, r: 17, class: good ? 'fill-f1' : 'fill-f0' }),
    label(x + shift, 131, '1', 'art-digit small'),
    label(x + 95, 226, text, `art-label ${good ? 'is-ok' : 'is-bad'}`),
  ];
  return picture(660, 250, 'Палець одразу перед поріжком — правильно', panel(10, 92, false, 'Деренчить'), panel(235, 142, true, 'Чисто'), panel(460, 167, false, 'Глухо'));
}

export function pickArt() {
  return picture(
    420,
    360,
    'Медіатор між великим і вказівним пальцями',
    // Вказівний зігнутий гачком: дві фаланги, медіатор лежить на його боці.
    svg('g', { transform: 'rotate(8 60 250)' }, pill(-60, 214, 290, 74, 'skin under')),
    svg('g', { transform: 'rotate(-64 206 262)' }, pill(172, 226, 122, 68, 'skin under')),
    svg('path', { d: 'M-46 -40 Q0 -58 46 -40 Q48 18 0 66 Q-48 18 -46 -40Z', transform: 'translate(262 176) rotate(-34)', class: 'pick' }),
    svg('g', { transform: 'rotate(12 270 150)' }, pill(-50, 110, 318, 78, 'skin'), svg('rect', { x: 222, y: 128, width: 36, height: 42, rx: 15, class: 'nail' })),
    label(120, 64, 'великий', 'art-label'),
    label(120, 326, 'вказівний', 'art-label'),
    line(304, 222, 334, 252, 'callout'),
    label(348, 274, 'кінчик', 'art-label'),
  );
}

export function strokesArt() {
  const side = (x, up, title, note) => [
    svg('rect', { x, y: 60, width: 240, height: 170, rx: 10, class: 'body-wood' }),
    STRINGS.map((s, i) => svg('line', { x1: x, x2: x + 240, y1: 82 + i * 25, y2: 82 + i * 25, class: 'string', 'stroke-width': 5 - i * 0.7 })),
    svg('path', { d: up ? `M${x + 120} 214 V92 M${x + 98} 114 L${x + 120} 88 L${x + 142} 114` : `M${x + 120} 76 V198 M${x + 98} 176 L${x + 120} 202 L${x + 142} 176`, class: `arrow ${up ? 'f2' : 'f1'}` }),
    svg('path', { d: strokePath(0, 0, up), transform: `translate(${x + 20} 38) scale(1.8)`, class: 'stroke' }),
    label(x + 44, 45, title, 'art-label', 'start'),
    label(x + 120, 256, note, 'art-note'),
  ];
  return picture(560, 270, 'Удар униз до підлоги, удар угору до стелі', side(10, false, 'Вниз', 'до підлоги'), side(300, true, 'Вгору', 'до стелі'));
}

export function tuneArt() {
  return picture(
    520,
    260,
    'Стрілка тюнера посередині',
    Array.from({ length: 21 }, (_, i) => {
      const a = ((i - 10) * 7 * Math.PI) / 180;
      const r = i % 5 ? 182 : 168;
      return line(260 + Math.sin(a) * 200, 232 - Math.cos(a) * 200, 260 + Math.sin(a) * r, 232 - Math.cos(a) * r, i === 10 ? 'dial good' : 'dial');
    }),
    line(260, 232, 260, 60, 'dial-needle'),
    svg('circle', { cx: 260, cy: 232, r: 14, class: 'callout-dot' }),
  );
}

export const GUIDE_ART = { guitar: guitarArt, controls: controlsArt, strings: stringsArt, hand: handArt, press: pressArt, pick: pickArt, strokes: strokesArt, tune: tuneArt };

// Той самий напрямок, що на живому грифі. Цифри в кольорових колах — пальці.
export function chordArt(name, active) {
  const places = OPEN_CHORDS[name];
  const rows = STRINGS.map(({ number }) => {
    const y = 48 + (number - 1) * 38;
    const place = places.find((p) => p.position.string === number);
    const x = place?.finger ? 64 + (place.position.fret - 0.36) * 103 : 40;
    return [
      number === active && svg('rect', { x: 5, y: y - 18, width: 390, height: 36, rx: 8, class: 'chord-active' }),
      label(15, y + 5, String(number), 'string-name'),
      svg('line', { x1: 64, x2: 386, y1: y, y2: y, class: 'cover-string', 'stroke-width': 0.8 + number * 0.45 }),
      place && svg('circle', { cx: x, cy: y, r: 14, class: `fill-f${place.finger}` }),
      label(x, y + 5, place ? String(place.finger) : '×', place ? 'mini-finger' : 'string-name'),
    ];
  });
  return picture(400, 270, `${name}. Цифри в колах позначають пальці, нуль — відкрита струна, хрестик — пропусти.`,
    [0, 1, 2, 3].map((i) => line(64 + 103 * i, 30, 64 + 103 * i, 255, 'cover-fret')),
    [1, 2, 3].map((i) => label(64 + 103 * (i - 0.5), 20, `${i} лад`, 'fret-number')),
    rows,
  );
}

/** Обкладинка запитань: ноти на стані, літери або рух звуку. */
function quizArt(lesson) {
  if (lesson.gaps) return [[36, 74], [94, 74 - lesson.gaps.at(-1) * 3.5], [152, 74]].map(([x, y], i) => pill(x, y, 50, 18, `fill-f${i + 1}`));
  const names = lesson.pool?.slice(0, 5) ?? null;
  if (!names && !lesson.values) return ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((l, i) => label(24 + i * 32, 100 - i * 11, lesson.ask.includes('letter') ? l : solfege(`${l}4`), 'cover-name'));
  const items = names ? names.map((name) => ({ name, value: 'q' })) : ['w', 'h', 'q', 'e'].map((value) => ({ name: 'B3', value }));
  const low = names && Math.min(...names.map((n) => placeNote(n).midi)) < 50;
  const group = svg('g', { transform: low ? 'translate(0 -6) scale(.8)' : null, class: 'cover-staff' }, staffLines(0, 320, 36));
  engrave(group, items.map((item, index) => ({ index, bar: index, beat: 0, kind: 'note', ...item })), { xOf: (i) => (low ? 40 : 30) + i.index * ((low ? 250 : 190) / items.length + 8), topOf: () => 36 });
  return group;
}

/** Обкладинка уроку: справжні ноти, місця або ритм цього уроку в кольорах пальців. */
export function lessonArt(lesson) {
  const W = 240;
  const H = 112;
  const frame = (...children) => svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cover', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid slice' }, children);

  if (lesson.kind === 'guide' && !lesson.steps[0].chord) {
    if (lesson.cover === 'strings') return frame(STRINGS.map((s) => svg('line', { x1: 0, x2: W, y1: s.number * 16, y2: s.number * 16, class: 'cover-line', 'stroke-width': 1 + s.number * 1.1 })));
    if (lesson.cover === 'strokes') {
      return frame([0, 1, 2, 3].map((i) => svg('path', { d: i % 2 ? 'M0 24 V-24 M-13 -11 L0 -25 L13 -11' : 'M0 -24 V24 M-13 11 L0 25 L13 11', transform: `translate(${45 + i * 50} 56)`, class: 'cover-line arrowed' })));
    }
    return frame([1, 2, 3, 4].map((n) => pill(46 + (n - 1) * 40, [34, 20, 26, 42][n - 1], 28, 140, `fill-f${n}`)));
  }

  if (lesson.kind === 'quiz' && !lesson.ask.includes('where')) return frame(quizArt(lesson));

  if (lesson.pool || lesson.steps?.[0].chord) {
    const places = OPEN_CHORDS[lesson.steps?.[0].chord] ?? lesson.pool.map((n) => placeNote(n, lesson.position));
    const lo = (lesson.position ?? 1) - 1;
    const x = (f) => (f === 0 ? 18 : 34 + (f - lo - 0.4) * 50);
    const y = (s) => 16 + (s - 1) * 16;
    return frame(
      STRINGS.map((s) => line(0, y(s.number), W, y(s.number), 'cover-string')),
      [0, 1, 2, 3, 4].map((i) => line(34 + i * 50, 8, 34 + i * 50, 104, 'cover-fret')),
      places.map((p) => svg('circle', { cx: x(p.position.fret), cy: y(p.position.string), r: 9, class: `fill-f${p.finger}` })),
    );
  }

  if (lesson.kind === 'bend') {
    const top = lesson.bend.semitones === 1 ? 50 : 30;
    return frame(
      svg('rect', { x: 0, y: top - 11, width: W, height: 22, class: 'cover-goal' }),
      svg('path', { d: `M14 88 H58 C96 88 92 ${top} 130 ${top} H${W - 14}`, class: 'cover-bend' }),
    );
  }

  if (lesson.kind === 'jam') {
    return frame(lesson.chords.map((c, i) => svg('rect', { x: 14 + (i % 4) * 54, y: 12 + Math.floor(i / 4) * 31, width: 48, height: 25, rx: 7, class: `cover-chord ${c}` })));
  }

  // Ритм і мелодія: перші такти як плашки; висота плашки — висота ноти.
  const bars = lesson.bars.slice(0, lesson.kind === 'rhythm' ? 2 : 4);
  const items = parseBars(bars, lesson.beats, lesson.position);
  const scale = (W - 20) / (bars.length * lesson.beats);
  const pitches = items.filter((i) => i.midi).map((i) => i.midi);
  const low = Math.min(...pitches);
  const span = Math.max(4, Math.max(...pitches) - low);
  return frame(
    items
      .filter((i) => i.kind !== 'rest')
      .map((i) => {
        const from = swingBeat(i.start, lesson.swing);
        const width = Math.max(5, (swingBeat(i.start + i.beats, lesson.swing) - from) * scale - 3);
        if (i.midi === null) return pill(10 + from * scale, 34, width, 44, i.beat === 0 ? 'cover-beat strong' : 'cover-beat');
        return pill(10 + from * scale, 88 - ((i.midi - low) / span) * 70, width, 13, `fill-f${i.finger}`);
      }),
  );
}
