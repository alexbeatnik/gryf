// Запис мелодій, розкладка їх у часі та оцінка гри. Чистий код.

import { fingerFor, parseNote, positionFor, STRINGS } from './theory.js';

const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 1 / 3 };

/**
 * Такт записується рядком: «E4q. D4e D4h».
 *   нота + тривалість (w ціла, h половинна, q чверть, e вісімка, s шістнадцята,
 *   t — вісімка тріолі, три на одну долю) + крапка
 *   r — пауза, x — будь-яка нота (для ритмічних вправ)
 *   G3@4q — та сама нота саме на 4-й струні, G3@4-2q — ще й другим пальцем
 * position — лад, з якого починається позиція руки; без нього граємо біля голівки.
 */
export function parseBars(bars, beatsPerBar, position = null) {
  const items = [];
  bars.forEach((text, bar) => {
    let beat = 0;
    for (const token of text.trim().split(/\s+/)) {
      const m = /^(r|x|[A-G][#b]?\d)(?:@([1-6])(?:-([1-4]))?)?([whqest])(\.?)$/.exec(token);
      if (!m) throw new Error(`Такт ${bar + 1}: незрозуміло «${token}»`);
      const [, head, string, finger, value, dot] = m;
      const beats = BEATS[value] * (dot ? 1.5 : 1);
      const midi = head === 'r' || head === 'x' ? null : parseNote(head).midi;
      const place =
        midi === null
          ? null
          : string
            ? { string: Number(string), fret: midi - STRINGS[string - 1].midi }
            : positionFor(midi, position);
      items.push({
        index: items.length,
        bar,
        beat,
        start: bar * beatsPerBar + beat,
        beats,
        value,
        dotted: Boolean(dot),
        kind: head === 'r' ? 'rest' : head === 'x' ? 'any' : 'note',
        name: head === 'r' || head === 'x' ? null : head,
        midi,
        position: place,
        finger: place && (finger ? Number(finger) : fingerFor(place.fret, position)),
      });
      beat = Math.round((beat + beats) * 48) / 48; // третини інакше назбирують похибку
    }
    if (Math.abs(beat - beatsPerBar) > 1e-6) {
      throw new Error(`Такт ${bar + 1}: ${beat} долей замість ${beatsPerBar}`);
    }
  });
  return items;
}

/**
 * Які знаки показати: знак діє до кінця такту, тож повторювати його не треба,
 * а повернення до звичайної ноти позначає бекар. Повертає Map: index -> '#' | 'b' | 'n'.
 */
export function accidentalSigns(items) {
  const signs = new Map();
  let bar = -1;
  let active = new Map();
  for (const item of items) {
    if (item.bar !== bar) {
      bar = item.bar;
      active = new Map();
    }
    if (!item.name) continue;
    const { step, accidental } = parseNote(item.name);
    if ((active.get(step) ?? '') !== accidental) signs.set(item.index, accidental || 'n');
    active.set(step, accidental);
  }
  return signs;
}

// У шафлі доля ділиться не навпіл, а як тріоль: перша вісімка займає дві третини.
const LONG = 2 / 3;

/** Записана доля -> коли вона справді звучить. */
export function swingBeat(beat, swing) {
  if (!swing) return beat;
  const whole = Math.floor(beat + 1e-9);
  const part = beat - whole;
  if (Math.abs(part - 1 / 3) < 1e-6 || Math.abs(part - LONG) < 1e-6) return beat; // тріоль і так рівна
  return whole + (part <= 0.5 ? part * 2 * LONG : LONG + (part - 0.5) * 2 * (1 - LONG));
}

/** Навпаки: де в нотах те, що звучить зараз. Потрібно курсору. */
export function writtenBeat(beat, swing) {
  if (!swing) return beat;
  const whole = Math.floor(beat);
  const part = beat - whole;
  return whole + (part <= LONG ? part / LONG / 2 : 0.5 + (part - LONG) / (1 - LONG) / 2);
}

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0);

/** Наскільки фальшиву висоту ще зараховуємо як цю ноту, у півтонах. */
export const PITCH_TOLERANCE = 0.65;
/** У такт, якщо похибка не більша за це, секунди. */
export const ON_TIME = 0.07;

export class Judge {
  /** items — з parseBars; час рахується від першої долі першого такту. */
  constructor(items, bpm, swing = false) {
    const beat = 60 / bpm;
    this.swing = swing;
    const at = (item) => swingBeat(item.start, swing) * beat;
    const notes = items.filter((i) => i.kind !== 'rest');
    this.notes = notes.map((item, i) => {
      const t = at(item);
      const gapBefore = i ? t - at(notes[i - 1]) : Infinity;
      const gapAfter = i + 1 < notes.length ? at(notes[i + 1]) - t : Infinity;
      return {
        item,
        t,
        before: Math.min(0.22, gapBefore / 2), // наскільки раніше й пізніше ще зараховуємо
        after: Math.min(0.22, gapAfter / 2),
        status: null, // ok | early | late | wrong | missed
        dt: null,
        played: null,
      };
    });
    this.extra = 0;
  }

  /** Зіграна нота. time уже без затримки звуку. Повертає оцінену ноту або null. */
  hit({ time, midi, legato = false, soft = false }) {
    const near = this.notes.filter(
      (n) => (n.status === null || n.status === 'wrong') && time >= n.t - n.before && time <= n.t + n.after,
    );
    const closest = (list) =>
      list.reduce((a, b) => (Math.abs(time - b.t) < Math.abs(time - a.t) ? b : a));
    const right = near.filter(
      (n) => n.item.midi === null || Math.abs(midi - n.item.midi) <= PITCH_TOLERANCE,
    );

    if (right.length) {
      const n = closest(right);
      n.dt = time - n.t;
      n.played = midi;
      n.status = Math.abs(n.dt) <= ON_TIME ? 'ok' : n.dt < 0 ? 'early' : 'late';
      return n;
    }
    // Відпущена струна сама щось дзвенить або струни, що дзвенять, б'ються між собою — це не помилка гравця.
    if (legato || soft) return null;
    const fresh = near.filter((n) => n.status === null);
    if (fresh.length) {
      const n = closest(fresh);
      n.dt = time - n.t;
      n.played = midi;
      n.status = 'wrong';
      return n;
    }
    this.extra++;
    return null;
  }

  /** Позначає пропущеними ноти, час яких минув. */
  sweep(time) {
    const missed = this.notes.filter((n) => n.status === null && time > n.t + n.after);
    for (const n of missed) n.status = 'missed';
    return missed;
  }

  summary() {
    const count = (s) => this.notes.filter((n) => n.status === s).length;
    const ok = count('ok');
    const offBeat = count('early') + count('late');
    const inPitch = this.notes.filter((n) => ['ok', 'early', 'late'].includes(n.status));
    const dts = inPitch.map((n) => n.dt);
    const bias = median(dts);
    const spread = median(dts.map((d) => Math.abs(d - bias)));
    const offBeats = inPitch.filter((n) => n.item.beat % 1 === 0.5).map((n) => n.dt);
    const onBeats = inPitch.filter((n) => n.item.beat % 1 === 0).map((n) => n.dt);
    return {
      total: this.notes.length,
      ok,
      early: count('early'),
      late: count('late'),
      wrong: count('wrong'),
      missed: count('missed'),
      extra: this.extra,
      // Зайві удари теж знижують результат, інакше вправу з паузами можна «пройти», б'ючи без упину.
      percent: Math.round((100 * (ok + offBeat * 0.5)) / (this.notes.length + this.extra * 0.5)),
      bias,
      spread,
      // Долі на місці, а всі «і» зарано: вісімки грають рівно замість шафлу.
      playsStraight: this.swing && offBeats.length >= 4 && median(offBeats) - median(onBeats) < -0.06,
      // Рівно, але з постійним зсувом: схоже на затримку звуку, а не на помилку гравця.
      looksLikeLatency: dts.length >= 6 && Math.abs(bias) > 0.045 && spread < 0.03,
    };
  }
}

/**
 * Мелодія шматками для вивчення: по два такти, якщо в уроці не сказано інакше (phrases — тактів у кожній фразі).
 * Повертає [{ from, to }] — межі серед нот без пауз; to не входить. Фраза менша за три ноти приєднується до сусідньої.
 */
export function splitPhrases(items, phrases = null) {
  const notes = items.filter((i) => i.kind !== 'rest');
  const bars = items.at(-1).bar + 1;
  const sizes = phrases ?? Array.from({ length: Math.ceil(bars / (bars <= 2 ? 1 : 2)) }, () => (bars <= 2 ? 1 : 2));
  const parts = [];
  let bar = 0;
  for (const size of sizes) {
    const from = notes.findIndex((n) => n.bar >= bar);
    bar += size;
    const end = notes.findIndex((n) => n.bar >= bar);
    const to = end < 0 ? notes.length : end;
    if (from >= 0 && to > from) parts.push({ from, to });
  }
  for (let i = parts.length - 1; i >= 0 && parts.length > 1; i--) {
    if (parts[i].to - parts[i].from >= 3) continue;
    const into = i > 0 ? i - 1 : 1;
    parts[into] = { from: Math.min(parts[into].from, parts[i].from), to: Math.max(parts[into].to, parts[i].to) };
    parts.splice(i, 1);
  }
  return parts;
}

/**
 * Кроки вивчення фразами: послухати, зіграти з підказкою, зіграти з пам'яті;
 * кожну нову фразу ще й склеїти з попередньою, а наприкінці — всю мелодію з пам'яті.
 */
export function learningSteps(phrases) {
  const steps = [];
  phrases.forEach((p, k) => {
    steps.push({ kind: 'listen', ...p, first: k, last: k });
    steps.push({ kind: 'hints', ...p, first: k, last: k });
    steps.push({ kind: 'memory', ...p, first: k, last: k });
    if (k > 0) steps.push({ kind: 'memory', from: phrases[k - 1].from, to: p.to, first: k - 1, last: k });
  });
  if (phrases.length > 2) steps.push({ kind: 'memory', from: 0, to: phrases.at(-1).to, first: 0, last: phrases.length - 1 });
  return steps;
}

/** Наступна нота для читання: частіше ті, де більше помилок, і не двічі поспіль. */
export function pickNote(pool, stats, previous, random = Math.random) {
  const options = pool.length > 1 ? pool.filter((n) => n !== previous) : pool;
  const weights = options.map((name) => {
    const s = stats[name];
    if (!s || s.seen < 3) return 2;
    return 1 + 4 * (1 - s.right / s.seen);
  });
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r < 0) return options[i];
  }
  return options[options.length - 1];
}

/** Затримка з калібрування: різниці «нота мінус клац», секунди. */
export function estimateLatency(diffs) {
  if (diffs.length < 5) return null;
  const s = [...diffs].sort((a, b) => a - b);
  const mid = s[s.length >> 1];
  const spread = s.map((d) => Math.abs(d - mid)).sort((a, b) => a - b)[s.length >> 1];
  return { latency: mid, spread, steady: spread < 0.04 };
}
