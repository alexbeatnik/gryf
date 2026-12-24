// Що проходити далі. Програму йдемо колами: спершу всі уроки на базовому рівні, потім усі на середньому, потім на майстрі.
// levelOf(lesson) — найвищий пройдений рівень уроку. Чистий код.

import { TRACKS, trackOf } from './lessons.js';
import { TOP } from './levels.js';

/** Коло, на якому зараз програма: 1–3; TOP + 1 — усе пройдено. */
export const trackLevel = (track, levelOf) => Math.min(...track.lessons.map(levelOf)) + 1;

/** Наступний крок програми: { lesson, level } або null, коли все пройдено на рівні майстра. */
export function nextStep(track, levelOf) {
  const level = trackLevel(track, levelOf);
  return level > TOP ? null : { lesson: track.lessons.find((l) => levelOf(l) < level), level };
}

/** Куди після цього уроку: далі по колу, потім до пропущених, потім на наступне коло. */
export function stepAfter(lesson, level, levelOf) {
  const track = trackOf(lesson);
  const at = track.lessons.indexOf(lesson);
  const circle = [...track.lessons.slice(at + 1), ...track.lessons.slice(0, at)];
  const next = circle.find((l) => levelOf(l) < level);
  return next ? { lesson: next, level } : nextStep(track, levelOf);
}

/** Адреса уроку. Рівень пишемо, лише якщо урок сам відкрився б на іншому. */
export function lessonHref(lesson, level, levelOf) {
  const usual = lesson.kind === 'guide' ? 1 : Math.min(TOP, levelOf(lesson) + 1);
  return `#/lesson/${lesson.id}${level === usual ? '' : `/${level}`}`;
}

/** Через скільки днів без гри урок варто згадати. */
const FORGET_DAYS = 3;

/**
 * Інші варіанти, крім наступного кроку: піднятися рівнем вище там, де виходить чисто,
 * продовжити чи почати іншу програму, повернутися до давнього.
 * last(lesson) — остання спроба { mode, percent, day } або null. Повертає [{ lesson, level, why }].
 */
export function suggestions(track, { levelOf, last, day }) {
  const main = nextStep(track, levelOf);
  const options = [];
  const add = (lesson, level, why) => {
    if (lesson && lesson !== main?.lesson && !options.some((o) => o.lesson === lesson)) options.push({ lesson, level, why });
  };
  const recent = (a, b) => (last(b)?.day ?? '').localeCompare(last(a)?.day ?? '');

  const ready = TRACKS.flatMap((t) => t.lessons).filter((l) => levelOf(l) > 0 && levelOf(l) < TOP && last(l)?.mode === 'scored' && last(l).percent >= 95).sort(recent)[0];
  if (ready) add(ready, levelOf(ready) + 1, `Минулого разу ${last(ready).percent} %. Час піднятися`);

  const others = TRACKS.filter((t) => t !== track);
  const started = others.find((t) => t.lessons.some((l) => levelOf(l) > 0) && nextStep(t, levelOf));
  if (started) add(nextStep(started, levelOf).lesson, nextStep(started, levelOf).level, `Продовж програму «${started.title}»`);

  const away = (l) => Math.round((Date.parse(day) - Date.parse(last(l).day)) / 86400000);
  const old = track.lessons.filter((l) => levelOf(l) > 0 && last(l) && away(l) >= FORGET_DAYS).sort((a, b) => -recent(a, b))[0];
  if (old) add(old, levelOf(old), 'Давно не звучало. Згадай');

  const fresh = others.find((t) => t.lessons.every((l) => levelOf(l) === 0));
  if (fresh) add(fresh.lessons[0], 1, `Нова програма: ${fresh.title}`);
  return options.slice(0, 3);
}
