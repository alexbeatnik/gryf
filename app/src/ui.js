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
};
const SOLID = ['play', 'stop'];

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
