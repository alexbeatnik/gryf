/** Маленький конструктор DOM: h('button', { class: 'x', onclick }, 'Текст'). */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  pick: 'M12 21c-2.1 0-8-7.9-8-12.3C4 5.2 7.4 3 12 3s8 2.2 8 5.7C20 13.1 14.1 21 12 21zM9 8.5h6M10 12h4',
  lessons: 'M4 5h5a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H4zM20 5h-5a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h5z',
  tuner: 'M4 16a8 8 0 1 1 16 0M4 16v3h16v-3M12 15l3-5M7 13h.01M12 8h.01M17 13h.01',
  sound: 'M4 9v6M8 6v12M12 3v18M16 6v12M20 9v6',
  plug: 'M9 3v5m6-5v5M7 8h10v4a5 5 0 0 1-5 5v4m0-4a5 5 0 0 1-5-5z',
  search: 'M15.5 15.5 21 21M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  upRight: 'M6 18 18 6M8 6h10v10',
  play: 'M7 4.5v15l12.5-7.5z',
  stop: 'M6 6h12v12H6z',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  listen: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14v4h3v-6H4zM20 14v4h-3v-6h3z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  phrases: 'M4 7h6M4 12h11M4 17h16',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  medal: 'M12 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.5 13 7 21l5-2.6 5 2.6-1.5-8',
  note: 'M10 17.5V5l8-2v12M10 17.5a3 2.4 0 1 1-6 0 3 2.4 0 0 1 6 0zM18 15a3 2.4 0 1 1-6 0 3 2.4 0 0 1 6 0z',
  steps: 'M3 20h5v-5h5v-5h5V5h3',
  bar: 'M5 5v14M19 5v14M5 9h14M5 15h14',
  melody: 'M3 15c2.5 0 2.5-7 5-7s2.5 9 5 9 2.5-11 5-11 2 3 3 3',
  scale: 'M4 19h3v-3h3v-3h3v-3h3V7h4',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
  memory: 'M12 4a6 6 0 0 0-3.5 10.9V17h7v-2.1A6 6 0 0 0 12 4zM9.5 20.5h5',
  chain: 'M10 14 14 10M8 11l-2.5 2.5a3.5 3.5 0 0 0 5 5L13 16M16 13l2.5-2.5a3.5 3.5 0 0 0-5-5L11 8',
  spark: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8 3v5M16 3v5',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  flame: 'M12 3c1 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 11 8 9.5 9 8c.5 1.5 1.5 2 2 2 1-2 1.5-4.5 1-7z',
  key: 'M12.5 11.5 20 4M17 7l2.5 2.5M13 14.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z',
  record: 'M5 20h14M7 16V9m5 7V4m5 12v-5',
  repeat: 'M4 11a7 7 0 0 1 12.5-3.5L19 10M19 5v5h-5M20 13a7 7 0 0 1-12.5 3.5L5 14M5 19v-5h5',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5V5m0 14v2.5M2.5 12H5m14 0h2.5M5.3 5.3 7 7m10 10 1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v8a6.5 6.5 0 0 1-6.5 6.5c-3 0-4.5-2-6-5L3.5 13c1-1.5 3-1 4.5 1.5',
  bend: 'M4 18c7 0 8-3 8-12M8.5 9.5 12 6l3.5 3.5M4 21h16',
  jam: 'M4 13a8 8 0 0 1 16 0M4 13v5h3v-6M20 13v5h-3v-6M12 9v6M9.5 11v2M14.5 11v2',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z',
  nut: 'M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  glasses: 'M3 9h18M4 9v3a3.5 3.5 0 0 0 7 0V9m2 0v3a3.5 3.5 0 0 0 7 0V9',
  quiz: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 1.9M12 17h.01',
  lyre: 'M6 4c0 6 2 7 3 10M18 4c0 6-2 7-3 10M4.5 4H8M16 4h3.5M8 14h8M12 14v6M8.5 20h7M10.5 7v7M13.5 7v7',
  hat: 'M3 17h18M6.5 17V8c3 2 8 2 11 0v9M6.5 13.5h11',
};
const SOLID = ['play', 'stop'];
export const iconPath = (name) => ICONS[name];

export function icon(name) {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  root.setAttribute('viewBox', '0 0 24 24');
  root.setAttribute('class', `icon${SOLID.includes(name) ? ' solid' : ''}`);
  root.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  root.append(path);
  return root;
}

/** Перемикач з кількох варіантів. */
export function segmented(label, options, value, onchange) {
  const name = `seg-${Math.random().toString(36).slice(2)}`;
  return h(
    'fieldset',
    { class: 'segmented' },
    h('legend', {}, label),
    options.map(([key, text]) =>
      h('label', {}, h('input', { type: 'radio', name, value: key, checked: key === value, onchange: () => onchange(key) }), h('span', {}, text)),
    ),
  );
}

export function toggle(text, checked, onchange) {
  return h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span', {}, text));
}

/** «3 ноти», «5 нот» */
export function plural(n, one, few, many) {
  const d = n % 10;
  const h2 = n % 100;
  if (d === 1 && h2 !== 11) return `${n} ${one}`;
  if (d >= 2 && d <= 4 && (h2 < 12 || h2 > 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}
