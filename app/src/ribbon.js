// Стрічка: ноти й струни течуть до лінії удару. Угорі нотний стан, під ним шість доріжок-струн.
// Довжина плашки — скільки нота звучить, колір — палець, цифра — лад.

import { clef, engrave, GAP, meter, staffLines, staffRoom } from './notation.js';
import { swingBeat } from './score.js';
import { label, line, svg } from './svg.js';
import { letterName, solfege, STRINGS } from './theory.js';

const BEAT = 112; // ширина долі
const STAFF = 1.3; // наскільки стан більший, ніж на аркуші
const LANE = 30;
const GUTTER = 128; // нерухома ліва частина з ключем і назвами струн
const HIT = GUTTER + 70; // лінія удару
const EDGE = 12; // від лівого краю плашки до цифри. Вдаряти треба, коли лінії торкається край, а не цифра
const RIGHT_FINGER = ['a', 'm', 'i', 'p', 'p', 'p'];

export function createRibbon({ items, beats, chords = null, swing = false, swingLabel = 'Шафл', names = false, picking }) {
  const bars = items.at(-1).bar + 1;
  const pitched = items.some((i) => i.position);
  const lanes = pitched ? 6 : 1;
  const laneHeight = pitched ? LANE : 64;
  const room = staffRoom(items);

  const captions = 30;
  const staffTop = captions + room.above * STAFF;
  const strokesY = staffTop + (4 * GAP + room.below) * STAFF + (names && pitched ? 22 : 6);
  const lanesTop = strokesY + 18;
  const height = lanesTop + lanes * laneHeight + 12;
  const total = bars * beats;
  const grid = items.some((item) => item.value === 's') ? 4 : 2;

  const at = (beat) => swingBeat(beat, swing) * BEAT;
  const laneY = (item) => lanesTop + (item.position ? item.position.string - 0.5 : 0.5) * laneHeight;

  const strip = svg('g', { class: 'strip' });
  const root = svg('svg', { class: 'score ribbon', role: 'img', 'aria-label': 'Стрічка нот, що рухається до лінії удару' }, strip);

  // ---- Те, що рухається ----
  for (let i = 0; i < lanes; i++) {
    const y = lanesTop + (i + 0.5) * laneHeight;
    strip.append(svg('line', { x1: -2000, x2: total * BEAT + 2000, y1: y, y2: y, class: 'lane', 'stroke-width': pitched ? 0.8 + (i + 1) * 0.35 : 2 }));
  }
  strip.append(svg('g', { transform: `scale(${STAFF})` }, staffLines(-1600, (total * BEAT + 2000) / STAFF, staffTop / STAFF)));
  for (let bar = 0; bar <= bars; bar++) {
    const x = bar * beats * BEAT - 22;
    strip.append(line(x, staffTop, x, staffTop + 4 * GAP * STAFF, 'bar-line'));
    // На струнах риска такту стоїть точно там, де починається його перша нота.
    const first = bar * beats * BEAT - EDGE;
    strip.append(line(first, lanesTop, first, lanesTop + lanes * laneHeight, 'lane-bar'));
    if (bar === bars) break;
    strip.append(label(x + 8, 20, chords ? chords[bar] : `Такт ${bar + 1}`, chords ? 'chord' : 'bar-number', 'start'));
  }

  const staff = svg('g', { transform: `scale(${STAFF})` });
  strip.append(staff);
  const heads = engrave(staff, items, { xOf: (i) => at(i.start) / STAFF, topOf: () => staffTop / STAFF });

  const marks = new Map();
  for (const item of items) {
    if (item.kind === 'rest') continue;
    const x = at(item.start);
    const width = Math.max(26, at(item.start + item.beats) - x - 8);
    const y = laneY(item);
    const size = pitched ? 24 : 40;
    const block = svg(
      'g',
      { class: 'block' },
      svg('rect', { x: x - EDGE, y: y - size / 2, width, height: size, rx: size / 2, class: `fill-f${item.finger ?? 0}` }),
      item.position && label(x, y + 5.5, String(item.position.fret), 'block-fret'),
    );
    const text = label(x, strokesY - (names && pitched ? 0 : 1) + 12, '', 'mark-text');
    // У тріолі рука йде вниз, угору, вниз, а наступна доля знову починається вниз.
    const place = item.value === 't' ? Math.round((item.beat % 1) * 3) : Math.round(item.beat * grid);
    const up = picking !== 'down' && place % 2 === 1;
    const stroke = picking === 'fingers' && item.position
      ? label(x, strokesY + 9, RIGHT_FINGER[item.position.string - 1], 'stroke-finger')
      : svg('path', { d: strokePath(x, strokesY + 5, up), class: 'stroke' });
    if (names && item.name) heads.get(item.index).append(label(x / STAFF, (staffTop + (4 * GAP + room.below) * STAFF + 8) / STAFF, solfege(item.name), 'note-name'));
    strip.append(stroke, block, text);
    marks.set(item.index, { head: heads.get(item.index), block, text, stroke });
  }

  // ---- Те, що стоїть: лінія удару й ліва частина ----
  const hitLine = line(HIT, staffTop - 14, HIT, lanesTop + lanes * laneHeight + 4, 'hit-line');
  // Спалах їде разом із нотою: поки удар розпізнано, вона вже трохи проминула лінію.
  const pulse = svg('circle', { r: 20, cx: 0, cy: -100, class: 'pulse' });
  strip.append(pulse);
  const gutter = svg(
    'g',
    { class: 'gutter' },
    svg('rect', { x: 0, y: 0, width: GUTTER, height, class: 'gutter-back' }),
    svg('g', { transform: `scale(${STAFF})` }, staffLines(0, GUTTER / STAFF, staffTop / STAFF), clef(14, staffTop / STAFF), meter(70, staffTop / STAFF, beats)),
    swing && label(16, 20, swingLabel, 'swing-mark', 'start'),
    pitched
      ? STRINGS.map((s) => [
          label(22, lanesTop + (s.number - 0.5) * laneHeight + 5, String(s.number), 'lane-number'),
          label(46, lanesTop + (s.number - 0.5) * laneHeight + 5, `${solfege(s.name)} ${letterName(s.name)}`, 'lane-name', 'start'),
        ])
      : label(18, lanesTop + laneHeight / 2 + 5, 'Будь-яка струна', 'lane-name', 'start'),
  );
  root.insertBefore(hitLine, strip);
  root.append(gutter);

  // Висоту задає вікно, а ширина показує стільки нот, скільки вміщається.
  const fit = () => {
    const box = root.getBoundingClientRect();
    if (box.height) root.setAttribute('viewBox', `0 0 ${(box.width / box.height) * height} ${height}`);
  };
  const observer = new ResizeObserver(fit);
  observer.observe(root);

  let shown = 0;
  let glide = 0;
  const place = (x) => {
    shown = x;
    strip.setAttribute('transform', `translate(${(HIT + EDGE - x).toFixed(2)} 0)`);
  };
  place(0);

  return {
    element: root,
    mark(index, status, text = '') {
      const m = marks.get(index);
      m.head.setAttribute('class', `note is-${status}`);
      m.block.setAttribute('class', `block is-${status}`);
      m.text.setAttribute('class', `mark-text is-${status}`);
      m.text.textContent = text;
      m.stroke.style.visibility = text ? 'hidden' : '';
      if (status === 'missed') return;
      pulse.setAttribute('cx', at(items[index].start));
      pulse.setAttribute('cy', laneY(items[index]));
      pulse.setAttribute('class', `pulse is-${status}`);
      pulse.getAnimations().forEach((a) => a.cancel());
      pulse.animate([{ r: 12, opacity: 0.9 }, { r: 38, opacity: 0 }], { duration: 420, easing: 'ease-out' });
    },
    /** beat — доля, що звучить просто зараз. */
    moveTo(beat) {
      cancelAnimationFrame(glide);
      place(Math.max(-beats, Math.min(total, beat)) * BEAT);
    },
    /** Плавно під'їхати до ноти: для гри у своєму темпі. */
    glideTo(beat) {
      cancelAnimationFrame(glide);
      const goal = beat * BEAT;
      const step = () => {
        const left = goal - shown;
        if (Math.abs(left) < 0.5) return place(goal);
        place(shown + left * 0.2);
        glide = requestAnimationFrame(step);
      };
      step();
    },
    reset() {
      cancelAnimationFrame(glide);
      for (const { head, block, text, stroke } of marks.values()) {
        head.setAttribute('class', 'note');
        block.setAttribute('class', 'block');
        text.textContent = '';
        stroke.style.visibility = '';
      }
      place(0);
    },
    destroy() {
      cancelAnimationFrame(glide);
      observer.disconnect();
    },
  };
}

/** ⊓ — удар униз, V — угору. */
export function strokePath(x, y, up) {
  return up ? `M${x - 4} ${y - 5} L${x} ${y + 5} L${x + 4} ${y - 5}` : `M${x - 5} ${y + 5} V${y - 4} H${x + 5} V${y + 5}`;
}
