// Бейджі: що отримано й скільки разів, що найближче. Кожен можна здобувати знову.

import { BADGE_GROUPS, badgeOf, BADGES_TOTAL } from '../badges.js';
import { levelInfo } from '../levels.js';
import { h, plural } from '../ui.js';
import { medal } from './shared.js';

const RECENT = 6;
const times = (n) => plural(n, 'раз', 'рази', 'разів');

export function badgesScreen({ store }) {
  const { awards } = store;
  const got = (family, tier) => awards[`${family.id}:${tier}`]?.count ?? 0;
  const total = Object.values(awards).reduce((sum, { count }) => sum + count, 0);
  const kinds = Object.keys(awards).filter(badgeOf);
  const recent = [...kinds].sort((a, b) => awards[b].day.localeCompare(awards[a].day)).slice(0, RECENT);

  function card(family) {
    // Показуємо умову найнижчого ступеня, якого ще немає; коли є всі — найвищого.
    const tier = [1, 2, 3].find((n) => !got(family, n)) ?? 3;
    const { done, need } = store.badgeState(family, tier);
    return h('li', { class: `badge-card${got(family, 1) ? '' : ' locked'}` },
      h('h3', {}, family.title),
      h('ul', { class: 'badge-tiers' }, [1, 2, 3].map((n) => {
        const count = got(family, n);
        const label = `${levelInfo(n).name}: ${count ? `отримано ${times(count)}` : 'ще немає'}. ${family.how[n - 1]}`;
        return h('li', { title: label }, medal(family, n, count), h('span', { 'aria-hidden': 'true' }, count ? `×${count}` : '—'), h('span', { class: 'sr-only' }, label));
      })),
      h('p', { class: 'badge-how' }, family.how[tier - 1]),
      need > 1 && h('div', { class: 'badge-progress' }, h('progress', { max: need, value: done, 'aria-label': `До бейджа «${family.title}»` }), h('span', {}, `${done} / ${need}`)),
    );
  }

  return {
    element: h('article', { class: 'lesson badges' },
      h('header', { class: 'page-head' },
        h('h1', {}, 'Бейджі'),
        h('p', { class: 'lesson-text' }, 'Кожен бейдж має три ступені: базовий, середній і майстер. Будь-який можна отримувати знову й знову, число поруч каже, скільки разів.'),
        h('p', { class: 'badge-total' }, h('strong', {}, total), ` отримано · ${kinds.length} різних з ${BADGES_TOTAL}`),
        !total && h('div', { class: 'row' }, h('a', { class: 'button primary', href: '#/' }, 'До задач дня')),
      ),
      recent.length ? h('section', { class: 'lesson-section' }, h('h2', {}, 'Нещодавно'), h('ul', { class: 'reward-medals wide' }, recent.map((id) => {
        const { family, tier } = badgeOf(id);
        const { count } = awards[id];
        return h('li', {}, medal(family, tier), h('strong', {}, family.title), h('span', {}, `${levelInfo(tier).name}${count > 1 ? ` ×${count}` : ''}`));
      }))) : '',
      BADGE_GROUPS.map((group) => h('section', { class: 'lesson-section' }, h('h2', {}, group.title), h('ul', { class: 'badge-grid' }, group.families.map(card)))),
    ),
  };
}
