// Нотний стан у SVG. engrave() малює ноти, паузи й ребра, а розкладку вирішує той, хто кличе:
// renderScore — аркуш у кілька рядків, ribbon.js — стрічка, що рухається.

import { accidentalSigns, writtenBeat } from './score.js';
import { label, line, svg } from './svg.js';
import { parseNote, solfege } from './theory.js';

export const GAP = 10; // відстань між лінійками
const MIDDLE = 34; // крок середньої лінійки (Сі)
const BOTTOM = 30; // крок нижньої лінійки (Мі)
const SIGNS = { '#': '♯', b: '♭', n: '♮' };

/** Гітару пишуть на октаву вище, ніж вона звучить. */
const writtenStep = (item) => (item.name ? parseNote(item.name).step + 7 : MIDDLE);

/** Скільки місця потрібно нотам над станом і під ним. */
export function staffRoom(items) {
  const steps = items.filter((i) => i.name).map(writtenStep);
  return {
    above: 26 + Math.max(0, Math.max(MIDDLE, ...steps) - 38) * 5,
    below: Math.max(32, (BOTTOM - Math.min(BOTTOM, ...steps)) * 5 + 16),
  };
}

export function staffLines(x1, x2, top) {
  return Array.from({ length: 5 }, (_, i) => line(x1, top + i * GAP, x2, top + i * GAP, 'staff-line'));
}

/** Скрипковий ключ з вісімкою знизу: лінія Соль — друга знизу. */
export function clef(x, top) {
  return svg(
    'g',
    {},
    label(x, top + 3 * GAP, '\u{1D11E}', 'music clef-glyph', 'start'),
    label(x + 13, top + 4 * GAP + 24, '8', 'clef-eight'),
  );
}

export function meter(x, top, beats) {
  return svg('g', {}, label(x, top + 2 * GAP - 1, String(beats), 'meter'), label(x, top + 4 * GAP - 1, '4', 'meter'));
}

function noteHead(value, x, y) {
  const whole = value === 'w';
  return svg('ellipse', {
    cx: x,
    cy: y,
    rx: whole ? 7.4 : 6.2,
    ry: whole ? 4.6 : 4.5,
    transform: whole ? null : `rotate(-22 ${x} ${y})`,
    class: whole || value === 'h' ? 'head hollow' : 'head',
  });
}

function ledgers(x, step, yOf) {
  const out = [];
  for (let s = BOTTOM - 2; s >= step; s -= 2) out.push(line(x - 11, yOf(s), x + 11, yOf(s), 'staff-line'));
  for (let s = BOTTOM + 10; s <= step; s += 2) out.push(line(x - 11, yOf(s), x + 11, yOf(s), 'staff-line'));
  return out;
}

const FLAG_UP = 'c0.5 7 9 9.5 8.5 19 c-0.2 3 -1.2 5 -2.2 6.5 c1.6 -7.5 -1.6 -12 -6.3 -14.5 z';
const FLAG_DOWN = 'c0.5 -7 9 -9.5 8.5 -19 c-0.2 -3 -1.2 -5 -2.2 -6.5 c1.6 7.5 -1.6 12 -6.3 14.5 z';
const REST = { q: '\u{1D13D}', e: '\u{1D13E}', s: '\u{1D13F}', t: '\u{1D13E}' };
const FLAGGED = ['e', 's', 't'];

function rest(value, x, top) {
  if (value === 'w' || value === 'h') {
    return svg('rect', { x: x - 7, y: value === 'w' ? top + GAP : top + 2 * GAP - 5, width: 14, height: 5, class: 'rest-block' });
  }
  return label(x, top + 4 * GAP, REST[value], 'music rest-glyph');
}

/** Короткі ноти однієї долі з'єднуємо ребром. Пауза розриває групу. */
function beamGroups(items) {
  const groups = [];
  let group = [];
  for (const it of items) {
    const last = group.at(-1);
    const short = it.kind !== 'rest' && FLAGGED.includes(it.value) && !it.dotted;
    if (last && (!short || it.bar !== last.bar || Math.floor(it.beat) !== Math.floor(last.beat))) {
      if (group.length > 1) groups.push(group);
      group = [];
    }
    if (short) group.push(it);
  }
  if (group.length > 1) groups.push(group);
  return groups;
}

/** Трійка над тріоллю: одна на долю, навіть коли в ній є паузи. */
function tupletMarks(items, beamOf, xOf, topOf) {
  const beats = new Map();
  for (const it of items.filter((i) => i.value === 't')) {
    const key = `${it.bar}/${Math.floor(it.beat)}`;
    beats.set(key, [...(beats.get(key) ?? []), it]);
  }
  return [...beats.values()].map((group) => {
    const beam = group.map((i) => beamOf.get(i.index)).find(Boolean);
    const y = !beam ? topOf(group[0]) - 6 : beam.up ? beam.y - 4 : beam.y + 12;
    return label((xOf(group[0]) + xOf(group.at(-1))) / 2, y, '3', 'tuplet');
  });
}

/** Малює ноти в root. xOf та topOf кажуть, де нота й де верхня лінійка. Повертає Map: index -> <g>. */
export function engrave(root, items, { xOf, topOf }) {
  const signs = accidentalSigns(items);
  const groups = new Map();
  const yAt = (item, step) => topOf(item) + 4 * GAP - (step - BOTTOM) * 5;

  const beams = beamGroups(items);
  const beamOf = new Map();
  for (const group of beams) {
    const up = group.reduce((s, i) => s + writtenStep(i), 0) / group.length < MIDDLE;
    const ys = group.map((i) => yAt(i, writtenStep(i)));
    const y = up ? Math.min(...ys) - 32 : Math.max(...ys) + 32;
    for (const i of group) beamOf.set(i.index, { up, y });
  }

  for (const item of items) {
    const x = xOf(item);
    const g = svg('g', { class: 'note' });
    groups.set(item.index, g);
    root.append(g);
    if (item.kind === 'rest') {
      g.append(rest(item.value, x, topOf(item)));
      if (item.dotted) g.append(svg('circle', { cx: x + 12, cy: topOf(item) + 1.5 * GAP, r: 1.9, class: 'dot' }));
      continue;
    }

    const step = writtenStep(item);
    const yOf = (s) => yAt(item, s);
    const y = yOf(step);
    g.append(...ledgers(x, step, yOf), noteHead(item.value, x, y));
    if (item.dotted) g.append(svg('circle', { cx: x + 12, cy: step % 2 ? y : y - 5, r: 1.9, class: 'dot' }));
    const sign = signs.get(item.index);
    if (sign) g.append(label(x - 14, y + 3, SIGNS[sign], 'music accidental'));
    if (item.value === 'w') continue;

    const beam = beamOf.get(item.index);
    const up = beam ? beam.up : step < MIDDLE;
    const sx = up ? x + 5.6 : x - 5.6;
    let end = beam ? beam.y : up ? y - 34 : y + 34;
    if (!beam && up) end = Math.min(end, yOf(MIDDLE)); // далекі ноти тягнуться до середини стану
    g.append(line(sx, y, sx, end, 'stem'));
    if (!beam && FLAGGED.includes(item.value)) {
      const flag = (y) => svg('path', { d: `M${sx} ${y} ${up ? FLAG_UP : FLAG_DOWN}`, class: 'flag' });
      g.append(flag(end));
      if (item.value === 's') g.append(flag(end + (up ? 7 : -7)));
    }
  }

  root.append(...tupletMarks(items, beamOf, xOf, topOf));
  for (const group of beams) {
    const { up, y } = beamOf.get(group[0].index);
    const dx = up ? 5.6 : -5.6;
    const beam = (from, to, top) =>
      svg('rect', { x: Math.min(from, to) - 0.7, y: top, width: Math.abs(to - from) + 1.4, height: 5, class: 'beam' });
    root.append(beam(xOf(group[0]) + dx, xOf(group.at(-1)) + dx, up ? y : y - 5));
    for (const [i, item] of group.entries()) {
      if (item.value !== 's') continue;
      const next = group[i + 1];
      const prev = group[i - 1];
      const x = xOf(item) + dx;
      const secondY = up ? y + 7 : y - 12;
      if (next?.value === 's') root.append(beam(x, xOf(next) + dx, secondY));
      else if (prev?.value !== 's') {
        const hook = next ?? prev;
        root.append(beam(x, x + (xOf(hook) + dx - x) * 0.45, secondY));
      }
    }
  }
  return groups;
}

/**
 * Аркуш: кілька рядків нот, під ними табулатура з кольорами пальців.
 * Повертає { element, mark, moveTo, reset }. moveTo(доля, що звучить) рухає курсор.
 */
export function renderScore({ items, beats, barsPerLine = 4, tab = true, names = false, chords = null, swing = false, swingLabel = 'Шафл' }) {
  const bars = items.at(-1).bar + 1;
  const pitched = items.some((i) => i.name);
  const showTab = tab && pitched;
  const room = staffRoom(items);
  const captions = chords || swing ? 22 : 0;
  const head = room.above + captions + 8;
  const namesRoom = names && pitched ? 20 : 0;
  const marksRoom = 20;
  const lineHeight = head + 4 * GAP + room.below + namesRoom + marksRoom + (showTab ? 80 : 0) + 4;

  const barWidth = items.some((i) => i.value === 's' || i.value === 't') ? 296 : 232;
  const triplets = new Set(items.filter((i) => i.value === 't').map((i) => Math.floor(i.start + 1e-9)));
  const firstPad = 78;
  const lineCount = Math.ceil(bars / barsPerLine);
  const root = svg('svg', {
    viewBox: `0 0 ${20 + firstPad + barWidth * barsPerLine} ${lineCount * lineHeight}`,
    class: 'score',
    role: 'img',
    'aria-label': 'Нотний запис вправи',
  });

  const lineOf = (bar) => Math.floor(bar / barsPerLine);
  const staffTop = (ln) => ln * lineHeight + head;
  const barLeft = (bar) => 10 + firstPad + (bar % barsPerLine) * barWidth;
  const xAt = (bar, beat) => barLeft(bar) + 24 + (beat / beats) * (barWidth - 30);
  const tabTop = (ln) => staffTop(ln) + 4 * GAP + room.below + namesRoom + marksRoom;

  // Лінія йде рівно за звуком і торкається ноти в мить удару, а підсвітка стоїть на ноті, що вже звучить.
  const now = svg('rect', { class: 'cursor', width: 26, rx: 8, height: lineHeight - 12, x: -100, y: 0 });
  const cursor = svg('rect', { class: 'cursor-line', width: 2, rx: 1, height: lineHeight - 12, x: -100, y: 0 });
  root.append(now, cursor);

  for (let ln = 0; ln < lineCount; ln++) {
    const top = staffTop(ln);
    const lastBar = Math.min(bars, (ln + 1) * barsPerLine) - 1;
    const right = barLeft(lastBar) + barWidth;
    root.append(...staffLines(10, right, top), clef(14, top));
    if (ln === 0) {
      if (swing) root.append(label(12, 17, swingLabel, 'swing-mark', 'start'));
      root.append(meter(64, top, beats));
    }
    if (showTab) {
      for (let i = 0; i < 6; i++) root.append(line(10, tabTop(ln) + i * 11, right, tabTop(ln) + i * 11, 'tab-line'));
      ['T', 'A', 'B'].forEach((ch, i) => root.append(label(26, tabTop(ln) + 16 + i * 17, ch, 'tab-clef')));
    }
    for (let bar = ln * barsPerLine; bar <= lastBar; bar++) {
      const x = barLeft(bar) + barWidth;
      const last = bar === bars - 1;
      root.append(line(last ? x - 6 : x, top, last ? x - 6 : x, top + 4 * GAP, 'bar-line'));
      if (last) root.append(svg('rect', { x: x - 3, y: top, width: 3, height: 4 * GAP, class: 'bar-end' }));
      if (showTab) root.append(line(x, tabTop(ln), x, tabTop(ln) + 55, 'bar-line'));
      root.append(label(barLeft(bar) + 4, top - 8, String(bar + 1), 'bar-number', 'start'));
      if (chords) root.append(label(barLeft(bar) + 18, ln * lineHeight + 17, chords[bar], 'chord', 'start'));
    }
  }

  const groups = engrave(root, items, { xOf: (i) => xAt(i.bar, i.beat), topOf: (i) => staffTop(lineOf(i.bar)) });
  const marks = new Map();
  for (const item of items) {
    if (item.kind === 'rest') continue;
    const g = groups.get(item.index);
    const x = xAt(item.bar, item.beat);
    const ln = lineOf(item.bar);
    const under = staffTop(ln) + 4 * GAP + room.below;
    if (namesRoom && item.name) g.append(label(x, under + 4, solfege(item.name), 'note-name'));
    if (showTab && item.position) {
      const y = tabTop(ln) + (item.position.string - 1) * 11;
      g.append(svg('circle', { cx: x, cy: y, r: 8.5, class: `fill-f${item.finger}` }), label(x, y + 4.2, String(item.position.fret), 'tab-fret'));
    }
    const text = label(x, under + namesRoom + 6, '', 'mark-text');
    g.append(text);
    marks.set(item.index, { g, text });
  }

  const hideCursor = () => [now, cursor].forEach((c) => c.setAttribute('x', -100));
  let cursorLine = -1;
  return {
    element: root,
    mark(index, status, text = '') {
      const m = marks.get(index);
      m.g.setAttribute('class', `note is-${status}`);
      m.text.textContent = text;
    },
    moveTo(sounding) {
      const beat = writtenBeat(sounding, swing && !triplets.has(Math.floor(sounding)));
      const bar = Math.floor(beat / beats + 1e-6);
      if (beat < 0 || bar >= bars) return hideCursor();
      const ln = lineOf(bar);
      cursor.setAttribute('x', xAt(bar, beat - bar * beats) - 8.5);
      cursor.setAttribute('y', ln * lineHeight + 4);
      const item = items.findLast((i) => i.start <= beat + 1e-6);
      now.setAttribute('x', item.kind === 'rest' ? -100 : xAt(item.bar, item.beat) - 13);
      now.setAttribute('y', lineOf(item.bar) * lineHeight + 4);
      if (ln !== cursorLine) {
        cursorLine = ln;
        cursor.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    },
    reset() {
      for (const { g, text } of marks.values()) {
        g.setAttribute('class', 'note');
        text.textContent = '';
      }
      hideCursor();
      cursorLine = -1;
    },
  };
}

/** Одна нота на стані: для карток і читання з аркуша. */
export function renderSingle(name) {
  const root = svg('svg', { viewBox: '0 0 200 150', class: 'score single', role: 'img', 'aria-label': 'Нота на нотному стані' }, staffLines(14, 186, 52), clef(20, 52));
  engrave(root, [{ index: 0, bar: 0, beat: 0, kind: 'note', value: 'q', name }], { xOf: () => 128, topOf: () => 52 });
  return root;
}

/** Тривалість без висоти: «чверть», «половинна з крапкою»… */
export function renderValue(value, dotted) {
  const root = svg('svg', { viewBox: '0 0 60 60', class: 'score value', 'aria-hidden': 'true' });
  if (value === 't') {
    const three = [0, 1, 2].map((index) => ({ index, bar: 0, beat: index / 3, kind: 'any', value, name: 'A3' }));
    engrave(root, three, { xOf: (i) => 12 + i.index * 16, topOf: () => 14 });
    return root;
  }
  engrave(root, [{ index: 0, bar: 0, beat: 0, kind: 'any', value, dotted, name: 'A3' }], { xOf: () => 28, topOf: () => 14 });
  return root;
}
