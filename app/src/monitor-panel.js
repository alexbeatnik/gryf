// Керування гітарою в навушниках. Той самий блок живе в шапці (на кожному екрані) і на сторінці «Звук».

import { PRESETS } from './rig.js';
import { store } from './store.js';
import { h, icon } from './ui.js';

const WIRELESS = 0.09; // більше буває лише в Bluetooth

export function monitorPanel(engine) {
  const { monitor } = engine;
  const power = h('input', { type: 'checkbox', role: 'switch', onchange: toggle });
  const message = h('div', { class: 'monitor-message', 'aria-live': 'polite' });
  const presets = PRESETS.map((p) =>
    h('button', { type: 'button', title: p.note, onclick: () => monitor.choosePreset(p.id) }, p.title),
  );
  const knob = (title, name) => {
    const input = h('input', { type: 'range', min: '0', max: '100', value: '0', oninput: (e) => monitor.set({ [name]: Number(e.target.value) }) });
    return { name, input, element: h('label', { class: 'knob' }, h('span', {}, title), input) };
  };
  const knobs = [knob('Гучність', 'volume'), knob('Перевантаження', 'drive'), knob('Відлуння', 'space')];
  const output = h('select', { onchange: (e) => monitor.chooseOutput(e.target.value) });
  const delay = h('p', { class: 'muted' });
  const nearby = h('button', { type: 'button', class: 'nearby', onclick: () => monitor.chooseOutput(monitor.nearbyOutput.id) });

  async function toggle() {
    if (!power.checked) return monitor.turnOff();
    if (engine.state !== 'on' && !(await engine.enable())) return update();
    if (!monitor.on) monitor.start();
  }

  function delayText() {
    if (!monitor.on) return 'Уроки слухають чисту гітару, тому ефекти на оцінку не впливають.';
    const ms = Math.round(monitor.delay * 1000);
    if (monitor.ctx.outputLatency > WIRELESS) return `Затримка близько ${ms} мс, схоже на бездротові навушники. Візьми дротові, інакше гітара відставатиме від пальців.`;
    return `Затримка близько ${ms} мс.`;
  }

  function update() {
    const { settings } = store;
    power.checked = monitor.on;
    message.replaceChildren(
      ...(monitor.risky
        ? [
            h('p', {}, `Звук зараз іде в «${monitor.outputLabel}». Якщо це колонки, мікрофон почує сам себе й засвистить.`),
            h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => monitor.start(true) }, 'Навушники вже на мені'), h('button', { type: 'button', onclick: () => monitor.turnOff() }, 'Не вмикати')),
          ]
        : monitor.notice
          ? [h('p', {}, monitor.notice)]
          : []),
    );
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].id === settings.monitor.preset)));
    for (const k of knobs) k.input.value = String(settings.monitor[k.name]);
    output.replaceChildren(h('option', { value: '' }, 'Як у системі'), ...monitor.outputs.map((d) => h('option', { value: d.id }, d.label || 'Вихід')));
    output.value = monitor.outputId ?? '';
    nearby.hidden = !monitor.nearbyOutput;
    nearby.textContent = monitor.nearbyOutput ? `Навушники ввімкнено в ${monitor.nearbyOutput.label || 'інший вихід'}` : '';
    delay.textContent = delayText();
  }

  monitor.addEventListener('change', update);
  update();
  return {
    element: h(
      'div',
      { class: 'monitor' },
      h('label', { class: 'switch' }, h('span', {}, 'Чути свою гітару'), power),
      message,
      h('div', { class: 'presets', role: 'group', 'aria-label': 'Звук гітари' }, presets),
      knobs.map((k) => k.element),
      h('label', { class: 'knob' }, h('span', {}, 'Навушники'), output),
      nearby,
      delay,
    ),
    destroy: () => monitor.removeEventListener('change', update),
  };
}

/** Кнопка з навушниками в шапці; панель відкривається під нею. */
export function monitorButton(engine) {
  const button = h('summary', { class: 'button round', 'aria-label': 'Гітара в навушниках', title: 'Гітара в навушниках' }, icon('listen'));
  const menu = h('details', { class: 'menu monitor-menu' }, button, h('div', { class: 'menu-body' }, monitorPanel(engine).element));
  engine.monitor.addEventListener('change', () => {
    menu.classList.toggle('is-on', engine.monitor.on);
    // Питання й попередження мають бути на очах, навіть якщо панель закрита.
    if (engine.monitor.risky || engine.monitor.notice) menu.open = true;
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target)) menu.open = false;
  });
  // Перейшли на інший екран — меню не має лишатися поверх нього.
  window.addEventListener('hashchange', () => (menu.open = false));
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    e.preventDefault();
    menu.open = false;
    button.focus();
  });
  return menu;
}
