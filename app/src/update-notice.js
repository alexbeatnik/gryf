// Повідомлення на головній, що вийшла новіша версія. Під час вправ не з'являється.

import { store } from './store.js';
import { h, icon } from './ui.js';

const DAY = 24 * 60 * 60 * 1000;

export function createUpdateNotice() {
  let version = null;
  const text = h('p', {});
  const element = h(
    'aside', { class: 'update', role: 'status', 'aria-label': 'Оновлення', hidden: true },
    text,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onclick: () => window.desktop.openReleases() }, 'Завантажити', icon('upRight')),
      h('button', { type: 'button', class: 'quiet', onclick: hide }, 'Сховати'),
    ),
  );

  /** Про цю версію більше не нагадуємо, про наступну скажемо. */
  function hide() {
    store.set({ hiddenVersion: version });
    element.hidden = true;
  }

  async function check() {
    const found = await window.desktop?.checkUpdate();
    if (!found || found === store.settings.hiddenVersion) return;
    version = found;
    text.replaceChildren(h('strong', {}, `Вийшла нова версія ${version}`), ' Завантаж її на GitHub і встанови поверх старої. Прогрес збережеться.');
    element.hidden = false;
  }

  check();
  setInterval(check, DAY); // апку можуть не закривати тижнями
  return element;
}
