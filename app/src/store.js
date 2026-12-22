// Прогрес і налаштування, зберігаються на цьому комп'ютері.

const KEY = 'gryf.v1';
const EMPTY = {
  attempts: {},
  progress: {}, // id уроку -> { best, bpm }
  guideSteps: {}, // id уроку -> поточний крок знайомства
  notes: {}, // назва ноти -> { seen, right }
  practice: {}, // «2026-12-17» -> скільки вправ закінчено
  settings: { dailyGoal: 3, deviceId: null, deviceLabel: null, channel: 'auto', latency: {}, autoStart: false, sheet: false, names: true, hints: true,
    guitar: 'electric', // electric | acoustic: від цього залежать звук прикладів і поради
    hiddenVersion: null, // про цю нову версію вже просили не нагадувати
    outputId: null, outputLabel: null, // null — куди вирішить система
    monitor: { preset: 'clean', volume: 50, drive: 0, space: 0, pair: null }, // pair — для яких входу й виходу ввімкнено
  },
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    return {
      attempts: saved.attempts ?? {},
      progress: saved.progress ?? {},
      guideSteps: saved.guideSteps ?? {},
      notes: saved.notes ?? {},
      practice: saved.practice ?? {},
      settings: { ...EMPTY.settings, ...saved.settings },
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
  countNote(name, right) {
    const s = (data.notes[name] ??= { seen: 0, right: 0 });
    s.seen++;
    if (right) s.right++;
    save();
  },
  best(id) {
    return data.progress[id] ?? null;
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
  /** Повна спроба рахується для цілі. Тренування без оцінки зберігаємо окремо від рекорду. */
  practiced(id, percent = null, bpm = null, mode = 'scored') {
    const key = dayKey(new Date());
    const count = (data.practice[key] ?? 0) + 1;
    const old = data.progress[id];
    const improved = percent !== null && (!old || percent > old.best ||
      (percent === old.best && (bpm ?? 0) > (old.bpm ?? 0)));
    if (improved) data.progress[id] = { best: percent, bpm };
    data.practice[key] = count;
    data.attempts[id] = { mode, percent, bpm, day: key };
    delete data.guideSteps[id];
    save();
    return { count, goal: data.settings.dailyGoal, record: Boolean(old && improved) };
  },
};
