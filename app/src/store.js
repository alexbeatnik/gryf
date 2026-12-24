// Прогрес і налаштування, зберігаються на цьому комп'ютері. Правила прогресу — у progress.js.

import { applyEvent, currentTrack, dailyTasks, dayKey, emptyProgress, levelOf, playerLevel, recordNote } from './progress.js';

const KEY = 'gryf.v2';
const SETTINGS = {
  dailyGoal: 3, deviceId: null, deviceLabel: null, channel: 'auto', latency: {}, autoStart: false, sheet: false, names: true, hints: true,
  guitar: 'electric', // electric | acoustic: від цього залежать звук прикладів і поради
  hiddenVersion: null, // про цю нову версію вже просили не нагадувати
  outputId: null, outputLabel: null, // null — куди вирішить система
  monitor: { preset: 'clean', volume: 50, drive: 0, space: 0, pair: null }, // pair — для яких входу й виходу ввімкнено
};

function load() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    // Збережене зіпсоване: починаємо спочатку.
  }
  return { ...emptyProgress(), ...saved, settings: { ...SETTINGS, ...saved.settings } };
}

const data = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(data));

export const store = {
  get settings() {
    return data.settings;
  },
  set(patch) {
    Object.assign(data.settings, patch);
    save();
  },
  get noteStats() {
    return data.notes;
  },
  /** Відповідь на ноту: true — без підказки з першого разу, false — помилка, null — була підказка чи забракло часу. */
  countNote(key, clean) {
    recordNote(data, key, clean, new Date());
    save();
  },
  /** Пройдений рівень уроку, 0–3. */
  level: levelOf(data),
  /** Рекорд уроку на рівні або, якщо його там немає, на вищому: { percent, bpm } або null. */
  best(id, level) {
    return data.progress[id]?.best.slice(level - 1).find(Boolean) ?? null;
  },
  guideStep(id) {
    return data.guideSteps[id] ?? 0;
  },
  setGuideStep(id, step) {
    if (step > 0) data.guideSteps[id] = step;
    else if (id in data.guideSteps) delete data.guideSteps[id];
    else return;
    save();
  },
  /** Сім днів до сьогодні: [{ date, count }]. */
  week(today = new Date()) {
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
      return { date, count: data.practice[dayKey(date)] ?? 0 };
    });
  },
  today() {
    return dayKey(new Date());
  },
  last(id) {
    return data.attempts[id] ?? null;
  },
  tasks() {
    const fresh = data.daily?.day !== dayKey(new Date());
    const tasks = dailyTasks(data, dayKey(new Date()));
    if (fresh) save();
    return tasks;
  },
  player: () => playerLevel(data),
  currentTrack: () => currentTrack(data),
  /** Отримані бейджі: «родина:ступінь» -> { count, day }. */
  get awards() {
    return data.awards;
  },
  /** Скільки вже є до наступного разу: для сторінки бейджів. */
  badgeState: (family, tier) => family.state(data, tier - 1),
  /** Закінчена вправа. Що передавати й що повертається, описано в progress.js. */
  record(event) {
    const result = applyEvent(data, event, { now: new Date(), goal: data.settings.dailyGoal });
    save();
    return result;
  },
};
