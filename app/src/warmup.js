// Розминка «1–2–3–4»: чотири пальці по черзі на кожній струні, від товстої до тонкої й назад. Чистий код.

/** Дванадцять тактів чвертками: угору пальці йдуть 1-2-3-4, назад 4-3-2-1. Сі на третій струні бере мізинець. */
export const WARMUP = {
  beats: 4,
  bars: [
    'F2q F#2q G2q G#2q', 'A#2q B2q C3q C#3q', 'D#3q E3q F3q F#3q', 'G#3q A3q A#3q B3@3-4q', 'C4q C#4q D4q D#4q', 'F4q F#4q G4q G#4q',
    'G#4q G4q F#4q F4q', 'D#4q D4q C#4q C4q', 'B3@3-4q A#3q A3q G#3q', 'F#3q F3q E3q D#3q', 'C#3q C3q B2q A#2q', 'G#2q G2q F#2q F2q',
  ],
};
export const WARMUP_BPM = 60;
export const WARMUP_STEP = 4; // на скільки пришвидшити, коли виходить рівно

/** Коли пропонувати розминку. */
export const WARMUP_WHEN = [['lesson', 'Перед кожним уроком'], ['session', 'Раз на заняття'], ['off', 'Не пропонувати']];
const BREAK_MS = 60 * 60 * 1000; // після такої перерви це вже нове заняття
const ENOUGH_LESSONS = 6;

/**
 * Чи пропонувати розминку перед вправою. when — вибір людини, playedAt — коли грали востаннє (мс),
 * levelOf(id) — рівень уроку за його id, passed — скільки уроків пройдено.
 * Доки людина не знайома з чотирма пальцями лівої руки, розминка лише збентежила б.
 */
export function warmupDue({ when, playedAt, now, levelOf, passed }) {
  if (when === 'off') return false;
  if (!levelOf('zero-left') && passed < ENOUGH_LESSONS) return false;
  return when === 'lesson' || !playedAt || now - playedAt > BREAK_MS;
}

/** Палець, що збивається найчастіше, або null. notes — оцінені ноти з Judge. */
export function weakFinger(notes) {
  const slips = [1, 2, 3, 4].map((finger) => ({
    finger,
    count: notes.filter((n) => n.item.finger === finger && ['wrong', 'missed'].includes(n.status)).length,
  }));
  const [worst, second] = slips.sort((a, b) => b.count - a.count);
  return worst.count >= 2 && worst.count > second.count ? worst.finger : null;
}
