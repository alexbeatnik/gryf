// Живий гриф: рука показує, яким пальцем яку струну й де притиснути, а почута нота світиться.
// Перша струна вгорі, як видно гравцеві, коли гітара лежить струнами до нього; тому й пальці згори.

import { label, svg } from './svg.js';
import { describePosition, letterName, midiToName, positionFor, positionsOf, solfege, STRINGS } from './theory.js';

const LEFT = 118;
const RIGHT = 1190;
const TOP = 54; // над грифом місце для руки
const STEP = 27;
const BOTTOM = TOP + 5 * STEP;
const EDGE = 14;
const INLAYS = [3, 5, 7, 9, 12, 15];

const stringY = (string) => TOP + (string - 1) * STEP;
const distance = (fret) => 1 - 2 ** (-fret / 12); // справжні пропорції ладів

export function createFretboard() {
  const neck = svg('g');
  const pattern = svg('g');
  const hand = svg('g', { class: 'hand' });
  const heard = svg('g');
  const hits = svg('g', { class: 'hits' });
  const root = svg('svg', { viewBox: `0 0 1200 ${BOTTOM + 44}`, class: 'fretboard', role: 'img', 'aria-label': 'Гриф гітари, перша струна зверху' }, neck, pattern, hand, heard, hits);

  const fingers = [1, 2, 3, 4].map((n) =>
    svg('g', { class: `finger f${n}` }, svg('rect', { x: -17, y: -330, width: 34, height: 347, rx: 17 }), svg('circle', { r: 13 }), label(0, 5.5, String(n), 'finger-number')),
  );
  hand.append(...fingers);

  let view = [0, 5];
  let area = { position: null, blues: false };
  let strings = [];
  let timer = null;
  let guide = null; // { position, finger } — куди зараз показує рука
  let shape = null; // акорд, який рука тримає

  const fretX = (n) => LEFT + ((distance(n) - distance(view[0])) / (distance(view[1]) - distance(view[0]))) * (RIGHT - LEFT);
  // Палець стоїть ближче до правого поріжка: там, де й треба притискати.
  const spotX = (fret) => (fret === 0 ? LEFT - 26 : fretX(fret - 1) + (fretX(fret) - fretX(fret - 1)) * 0.66);
  const visible = (p) => (p.fret === 0 ? view[0] === 0 : p.fret > view[0] && p.fret <= view[1]);
  const nameOf = (midi) => letterName(midiToName(midi, area.blues));

  function drawNeck() {
    const [lo, hi] = view;
    strings = STRINGS.map((s) =>
      svg('line', { x1: lo === 0 ? LEFT - 6 : LEFT - 26, x2: RIGHT, y1: stringY(s.number), y2: stringY(s.number), class: 'string', 'stroke-width': 1.2 + s.number * 0.55 }),
    );
    const middle = (TOP + BOTTOM) / 2;
    neck.replaceChildren(
      svg('rect', { x: lo === 0 ? LEFT : LEFT - 26, y: TOP - EDGE, width: RIGHT - LEFT + (lo === 0 ? 0 : 26), height: BOTTOM - TOP + 2 * EDGE, rx: 4, class: 'wood' }),
      ...INLAYS.filter((f) => f > lo && f <= hi).flatMap((f) => {
        const x = (fretX(f - 1) + fretX(f)) / 2;
        return (f === 12 ? [middle - STEP, middle + STEP] : [middle]).map((cy) => svg('circle', { cx: x, cy, r: 8, class: 'inlay' }));
      }),
      ...Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).flatMap((f) => [
        f === 0
          ? svg('rect', { x: LEFT - 9, y: TOP - EDGE, width: 11, height: BOTTOM - TOP + 2 * EDGE, rx: 2, class: 'nut' })
          : svg('rect', { x: fretX(f) - 2.5, y: TOP - EDGE, width: 5, height: BOTTOM - TOP + 2 * EDGE, rx: 2, class: 'fret' }),
        f > lo ? label((fretX(f - 1) + fretX(f)) / 2, BOTTOM + 38, `${f} лад`, 'fret-number') : null,
      ]).filter(Boolean),
      ...strings,
      ...STRINGS.map((s) => label(10, stringY(s.number) + 5.5, area.bare ? String(s.number) : `${s.number}  ${solfege(s.name)}`, 'string-name', 'start')),
    );
  }

  const spot = (pos, cls, text) =>
    svg(
      'g',
      { class: `spot ${cls}`, transform: `translate(${spotX(pos.fret)} ${stringY(pos.string)})` },
      svg('circle', { r: 13 }),
      label(0, 5, text, text.length > 1 ? 'tight' : null),
    );

  function moveFingers(pressed, base) {
    fingers.forEach((f, i) => {
      const n = i + 1;
      const down = pressed.find((p) => p.finger === n);
      const fret = down ? down.fret : base + i;
      const x = spotX(Math.max(1, fret));
      f.style.transform = `translate(${x}px, ${down ? stringY(down.string) : TOP - EDGE - 16}px)`;
      f.classList.toggle('down', Boolean(down));
      f.classList.toggle('off', !visible({ fret: Math.max(1, fret) }));
    });
  }

  const api = {
    element: root,
    /** Яку частину грифа показати й де стоїть рука, поки нічого не грають. bare — без назв струн, коли про них питають. */
    setArea({ position = null, blues = false, view: next = [0, 5], bare = false }) {
      area = { position, blues, bare };
      view = next;
      drawNeck();
    },
    /** Показати рукою: { position: { string, fret }, finger, helpers? }. helpers — пальці, що підпирають при підтяжці. */
    showHand(place, chord) {
      guide = place;
      shape = chord;
      const { position, finger, helpers = [] } = place;
      const base = finger ? position.fret - finger + 1 : (area.position ?? 1);
      const pressed = finger ? [{ ...position, finger }, ...helpers.map((n) => ({ string: position.string, fret: base + n - 1, finger: n }))] : [];
      if (chord) moveFingers(chord.filter((p) => p.finger).map((p) => ({ ...p.position, finger: p.finger })), 1);
      else moveFingers(pressed, base);
      hand.setAttribute('class', chord ? 'hand shown holding' : 'hand shown');
      strings.forEach((s, i) => s.classList.toggle('target', i === position.string - 1));
    },
    hideHand() {
      guide = null;
      hand.setAttribute('class', 'hand');
      strings.forEach((s) => s.classList.remove('target'));
    },
    /** Запам'ятати, що показано. Повертає функцію, яка це відновить. */
    snapshot() {
      const saved = { area, view, places: [...pattern.childNodes], guide, shape };
      return () => {
        api.setArea({ ...saved.area, view: saved.view });
        pattern.replaceChildren(...saved.places);
        if (saved.guide) api.showHand(saved.guide, saved.shape);
        else api.hideHand();
      };
    },
    /** Постійна підказка: [{ string, fret, midi, name?, text?, finger?, strong? }]. text — що написати замість назви ноти. */
    showPattern(places) {
      pattern.replaceChildren(...places.filter(visible).map((p) => spot(p, `pattern${p.strong ? ' strong' : ''}${p.finger ? ` fill-f${p.finger}` : ''}`, p.text ?? (p.name ? letterName(p.name) : nameOf(p.midi)))));
    },
    /** Почута нота: струна здригається, місце світиться. */
    showHeard(midi, status = 'heard', name = null) {
      clearTimeout(timer);
      const rounded = Math.round(midi);
      const all = positionsOf(rounded, 24);
      const same = (p) => guide && p.string === guide.position.string && p.fret === guide.position.fret;
      // Сі♭ в уроці має лишитися Сі♭, а не стати Ля♯.
      const asked = name ?? (guide?.midi === rounded ? guide.name : null);
      const text = asked ? letterName(asked) : nameOf(rounded);
      const home = all.find(same) ?? positionFor(rounded, area.position);
      heard.replaceChildren(...all.filter(visible).map((p) => spot(p, home && p.string === home.string ? `main is-${status}` : 'echo', text)));
      if (home) {
        strings[home.string - 1].animate([{ transform: 'translateY(0)' }, { transform: 'translateY(2.4px)' }, { transform: 'translateY(-2.4px)' }, { transform: 'translateY(0)' }], { duration: 70, iterations: 8 });
      }
      timer = setTimeout(() => heard.replaceChildren(), 900);
    },
    /** Дати вибирати місця мишкою або стрілками й Enter: pick({ string, fret, midi }). null — більше не питаємо. */
    ask(pick) {
      root.setAttribute('role', pick ? 'group' : 'img');
      if (!pick) return hits.replaceChildren();
      const [lo, hi] = view;
      const frets = Array.from({ length: hi - lo + (lo === 0 ? 1 : 0) }, (_, i) => i + (lo === 0 ? 0 : lo + 1));
      const cells = STRINGS.map((s, row) => frets.map((fret, column) => {
        const x = fret === 0 ? LEFT - 84 : fretX(fret - 1);
        const width = fret === 0 ? 72 : fretX(fret) - x;
        const cell = svg('g', { class: 'hit', role: 'button', tabindex: row + column ? -1 : 0, 'aria-label': describePosition({ string: s.number, fret }) },
          svg('rect', { x, y: stringY(s.number) - STEP / 2, width, height: STEP }),
          svg('circle', { cx: spotX(fret), cy: stringY(s.number), r: 12 }));
        const choose = () => pick({ string: s.number, fret, midi: s.midi + fret });
        cell.addEventListener('click', choose);
        cell.addEventListener('keydown', (e) => {
          const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
          const next = move && cells[row + move[0]]?.[column + move[1]];
          if (next) {
            cell.setAttribute('tabindex', -1);
            next.setAttribute('tabindex', 0);
            next.focus();
          } else if (e.key === 'Enter' || e.key === ' ') choose();
          else if (!move) return;
          e.preventDefault();
        });
        return cell;
      }));
      hits.replaceChildren(...cells.flat());
    },
    clear() {
      clearTimeout(timer);
      api.ask(null);
      heard.replaceChildren();
      pattern.replaceChildren();
      api.hideHand();
      api.setArea({});
    },
  };
  moveFingers([], 1);
  api.setArea({});
  return api;
}

/** Маленький гриф для картки: одна нота, струна й лад видно без підписів. */
export function miniNeck({ position, finger }, from = 0) {
  const x = (f) => 22 + (f - from) * 34;
  const y = (s) => 12 + (s - 1) * 11;
  const frets = [0, 1, 2, 3, 4];
  const cx = position.fret === 0 ? 10 : x(position.fret) - 12;
  return svg(
    'svg',
    { viewBox: '0 0 168 92', class: 'mini-neck', 'aria-hidden': 'true' },
    svg('rect', { x: 22, y: 6, width: 136, height: 67, rx: 3, class: 'wood' }),
    frets.map((i) => svg('rect', { x: x(from + i) - 1.2, y: 6, width: i === 0 && from === 0 ? 4 : 2.4, height: 67, class: i === 0 && from === 0 ? 'nut' : 'fret' })),
    STRINGS.map((s) => svg('line', { x1: 22, x2: 158, y1: y(s.number), y2: y(s.number), class: `string${s.number === position.string ? ' target' : ''}`, 'stroke-width': 0.6 + s.number * 0.25 })),
    frets.slice(1).map((i) => label(x(from + i) - 17, 88, String(from + i), 'mini-number')),
    svg('circle', { cx, cy: y(position.string), r: 8.5, class: `fill-f${finger}` }),
    label(cx, y(position.string) + 4, finger ? String(finger) : '0', 'mini-finger'),
  );
}
