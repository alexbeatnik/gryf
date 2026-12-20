const NS = 'http://www.w3.org/2000/svg';

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const line = (x1, y1, x2, y2, cls) => svg('line', { x1, y1, x2, y2, class: cls });
export const label = (x, y, text, cls, anchor = 'middle') => svg('text', { x, y, class: cls, 'text-anchor': anchor }, text);
