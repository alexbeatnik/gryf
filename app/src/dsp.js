// Розпізнавання: сирий звук гітари -> «о такій-то секунді вдарили таку-то ноту».
// Чистий код без браузерних API, тому його можна ганяти тестами в Node.

import { freqToMidi } from './theory.js';

export class Biquad {
  constructor(type, freq, sampleRate, q = Math.SQRT1_2) {
    const w = (2 * Math.PI * freq) / sampleRate;
    const alpha = Math.sin(w) / (2 * q);
    const cos = Math.cos(w);
    const a0 = 1 + alpha;
    const edge = type === 'lowpass' ? (1 - cos) / 2 : (1 + cos) / 2;
    this.b0 = edge / a0;
    this.b1 = (type === 'lowpass' ? 1 - cos : -(1 + cos)) / a0;
    this.b2 = edge / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
    this.z1 = 0;
    this.z2 = 0;
  }

  next(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/**
 * Висота звуку методом YIN.
 * Повертає { freq, clarity } або null, якщо чіткого тону немає. clarity 0..1.
 */
export function detectPitch(x, sampleRate, { window, minLag, maxLag, scratch }) {
  const d = scratch ?? new Float32Array(maxLag + 2);
  let running = 0;
  d[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const diff = x[i] - x[i + lag];
      sum += diff * diff;
    }
    running += sum;
    d[lag] = running > 0 ? (sum * lag) / running : 1;
  }

  return pickPeriod(d, sampleRate, minLag, maxLag);
}

/** Період з нормованої різницевої функції d: спільний крок для обох способів. */
function pickPeriod(d, sampleRate, minLag, maxLag) {
  let best = minLag;
  for (let lag = minLag + 1; lag < maxLag; lag++) if (d[lag] < d[best]) best = lag;
  if (d[best] > 0.4) return null;

  // Перша достатньо глибока яма, а не найглибша: інакше ловимо октаву нижче.
  const threshold = Math.max(0.1, d[best] + 0.06);
  let lag = minLag;
  while (lag < maxLag && d[lag] > threshold) lag++;
  while (lag + 1 < maxLag && d[lag + 1] < d[lag]) lag++;

  const vertex = (k) => {
    const a = d[k - 1];
    const b = d[k];
    const c = d[k + 1];
    const curve = a - 2 * b + c;
    return curve > 0 ? k + (a - c) / (2 * curve) : k;
  };

  // Уточнюємо період за кількома коливаннями поспіль: для високих нот це дає точність у центи.
  let period = vertex(lag);
  for (let n = 2; n <= 8; n++) {
    const around = Math.round(period * n);
    if (around + 2 >= maxLag) break;
    let k = around;
    for (let j = around - 1; j <= around + 1; j++) if (d[j] < d[k]) k = j;
    if (d[k] > d[lag] + 0.1) break;
    period = vertex(k) / n;
  }

  return { freq: sampleRate / period, clarity: 1 - d[lag] };
}

/** Швидке перетворення Фур'є на місці, довжина — степінь двійки. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len);
      const s = Math.sin((-2 * Math.PI * k) / len);
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const x = re[j] * c - im[j] * s;
        const y = re[j] * s + im[j] * c;
        re[j] = re[i] - x;
        im[j] = im[i] - y;
        re[i] += x;
        im[i] += y;
      }
    }
  }
}

/**
 * Висота нової ноти, коли інші струни ще дзвенять.
 * Порівнює спектр перед ударом і після нього, віднімає те, що вже звучало,
 * і шукає період у тому, що додалося.
 */
export class NewNoteFinder {
  constructor(sampleRate, minLag, maxLag) {
    Object.assign(this, { sampleRate, minLag, maxLag });
    this.length = 2 ** Math.round(Math.log2(sampleRate * 0.085));
    this.hann = Float64Array.from({ length: this.length }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / this.length));
    this.windowShape = this.#correlation(this.#power(new Float64Array(this.length).fill(1)));
    this.d = new Float32Array(maxLag + 2);
  }

  #power(x) {
    const re = new Float64Array(this.length * 2);
    const im = new Float64Array(this.length * 2);
    for (let i = 0; i < this.length; i++) re[i] = x[i] * this.hann[i];
    fft(re, im);
    return re.map((v, k) => v * v + im[k] * im[k]);
  }

  #correlation(power) {
    const re = Float64Array.from(power);
    fft(re, new Float64Array(re.length)); // спектр симетричний, тому пряме й зворотне збігаються
    return re;
  }

  /** before, after — по length семплів. Повертає { freq, clarity, share } або null; share — частка нового у звуці. */
  find(before, after) {
    const old = this.#power(before);
    const now = this.#power(after);
    const last = now.length - 1;
    let total = 0;
    let fresh = 0;
    const added = now.map((p, k) => {
      const ringing = Math.max(old[k], old[Math.max(0, k - 1)], old[Math.min(last, k + 1)]);
      const rest = Math.max(0, p - 1.3 * ringing);
      total += p;
      fresh += rest;
      return rest;
    });
    if (fresh <= 0) return null;

    const r = this.#correlation(added);
    const { d, maxLag, windowShape: w } = this;
    let running = 0;
    d[0] = 1;
    for (let lag = 1; lag <= maxLag; lag++) {
      const diff = Math.max(0, 1 - (r[lag] * w[0]) / (w[lag] * r[0]));
      running += diff;
      d[lag] = running > 0 ? (diff * lag) / running : 1;
    }
    const pitch = pickPeriod(d, this.sampleRate, this.minLag, maxLag);
    return pitch && { ...pitch, share: fresh / total };
  }
}

const RINGING = 0.08; // гучність перед ударом відносно удару, від якої зважаємо на інші струни

// Непевний удар поверх струн, що дзвенять, коли їх не глушать:
//   — биття двох струн: звук хвилями то гучнішає, то тихішає, і на гребені чується «удар» з проміжною висотою;
//   — палець, знятий з ладу: струна зачіпається ним і звучить відкритою.
// Від тихого справжнього удару їх не завжди відрізнити, тому таку ноту позначаємо soft:
// правильною вона зарахується, а помилкою не стане.
const WEAK_BODY = 2; // нота погучнішала менше ніж удвічі
const WEAK_ATTACK = 2.6; // і яскравих обертонів щипка майже не додалося
const WEAK_LEVEL = 0.6; // тихіша за попередній певний удар
const FAINT = 0.35; // утричі тихіша за нього: так звучить хвіст струн, що б'ються, а не новий удар
const FRESH = 1.1; // не гучніша за те, що вже звучало перед ударом: нової енергії струни не отримали
const PAST = 56; // скільки кроків аналізу пам'ятати для цього, близько 0,3 с

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * Слухає потік семплів і повідомляє:
 *   onNote({ time, midi, level, legato }) — нова нота; time = момент удару по струні;
 *     legato — удару не було: висота змінилась сама (легато, слайд, відпущена струна);
 *     soft — удар непевний: биття струн, що дзвенять, або палець, знятий з ладу. Помилкою такі ноти не рахують
 *   onFrame({ time, level, pitch })       — поточний стан, для тюнера та індикаторів
 * midi дробове: 64.1 — це Мі, трохи завищене.
 */
export class NoteTracker {
  constructor(sampleRate, { onNote, onFrame } = {}) {
    this.onNote = onNote ?? (() => {});
    this.onFrame = onFrame ?? (() => {});

    this.factor = Math.max(1, Math.round(sampleRate / 24000));
    this.sampleRate = sampleRate / this.factor;

    // Знизу ріжемо гул, зверху — клацання метронома та шурхіт, лишаємо тіло ноти.
    this.filters = [
      new Biquad('highpass', 62, sampleRate),
      new Biquad('lowpass', 1700, sampleRate, 0.5412),
      new Biquad('lowpass', 1700, sampleRate, 1.3066),
    ];
    this.bright = new Biquad('highpass', 700, this.sampleRate);

    this.window = Math.round(this.sampleRate * 0.042);
    this.minLag = Math.floor(this.sampleRate / 1450);
    this.maxLag = Math.ceil(this.sampleRate / 70);
    this.size = this.window + this.maxLag;
    this.buf = new Float32Array(this.size);
    this.brightBuf = new Float32Array(this.size);
    this.scratch = new Float32Array(this.maxLag + 2);

    // Довша пам'ять, щоб порівняти звук до удару й після нього.
    this.finder = new NewNoteFinder(this.sampleRate, this.minLag, this.maxLag);
    this.skip = Math.round(this.sampleRate * 0.008); // сам щипок — це шум, а не нота
    this.memory = new Float32Array(this.finder.length * 2 + this.skip * 4);

    this.hop = 128;
    this.filled = 0;
    this.phase = 0;
    this.hopCount = 0;
    this.reset();
  }

  reset() {
    this.levels = [];
    this.brightLevels = [];
    this.history = [];
    this.floor = 0.0006;
    this.lastOnset = -Infinity;
    this.pending = null;
    this.current = null;
    this.peak = 0; // гучність останнього певного удару
    this.drift = { midi: null, count: 0, since: 0 };
    this.quiet = 0;
  }

  /** samples — шматок моно-звуку, startTime — час його першого семпла в секундах. */
  push(samples, startTime) {
    const rate = this.sampleRate * this.factor;
    for (let i = 0; i < samples.length; i++) {
      let y = samples[i];
      for (const f of this.filters) y = f.next(y);
      if (++this.phase < this.factor) continue;
      this.phase = 0;
      if (this.filled === 0) {
        this.buf.copyWithin(0, this.hop);
        this.brightBuf.copyWithin(0, this.hop);
        this.memory.copyWithin(0, this.hop);
      }
      const at = this.size - this.hop + this.filled;
      this.buf[at] = y;
      this.brightBuf[at] = this.bright.next(y);
      this.memory[this.memory.length - this.hop + this.filled] = y;
      if (++this.filled === this.hop) {
        this.filled = 0;
        this.#analyse(startTime + (i + 1) / rate);
      }
    }
  }

  #rms(buf, n) {
    let sum = 0;
    for (let i = this.size - n; i < this.size; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / n);
  }

  #analyse(now) {
    const level = this.#rms(this.buf, 512);
    const bright = this.#rms(this.brightBuf, 256);

    // Шум тиші: падає одразу, росте повільно, щоб не сплутати його з довгою нотою.
    this.floor = Math.min(0.01, Math.max(0.00005, level < this.floor ? level : this.floor * 1.0004));
    const gate = Math.max(0.0012, this.floor * 4);

    this.#detectOnset(now, level, bright, gate);
    this.history.push(level);
    if (this.history.length > PAST) this.history.shift();

    this.levels.push(level);
    this.brightLevels.push(bright);
    if (this.levels.length > 9) {
      this.levels.shift();
      this.brightLevels.shift();
    }

    if (level < gate * 0.7) {
      if (++this.quiet > 12) this.current = null;
    } else {
      this.quiet = 0;
    }

    if (++this.hopCount % 2) return;
    const pitch = level > gate * 0.7 ? this.#pitch() : null;
    this.#follow(now, level, pitch);
    this.onFrame({ time: now, level, pitch });
  }

  #pitch() {
    return detectPitch(this.buf, this.sampleRate, this);
  }

  #detectOnset(now, level, bright, gate) {
    if (this.levels.length < 4 || level < gate) return;
    const body = level / Math.max(Math.min(...this.levels), 1e-6);
    const attack = bright / Math.max(Math.min(...this.brightLevels), 1e-6);
    // Або нота стала помітно гучнішою, або повернулися яскраві обертони щипка.
    const pick = attack > 2.2 && bright > level * 0.1;
    const hit = body > 1.45 || (pick && body > 1.08);
    if (!hit) return;
    const weak = body < WEAK_BODY && attack < WEAK_ATTACK;
    const dull = attack < 1.7;

    // Одразу після удару нового не чекаємо. Хіба що той був лише биттям струн чи слабким сплеском,
    // а справжній щипок прийшов щойно: тоді нота — його, інакше її почують двічі.
    const p = this.pending;
    const soon = now - this.lastOnset < 0.085;
    if (soon && !(p && ((p.dull && pick) || (p.weak && !weak)))) return;

    const time = this.#locateAttack(now);
    this.lastOnset = now;
    if (soon && !p.dull && time - p.time < 0.045) {
      // Той самий удар, просто розгорівся: момент удару — перший, він точніший.
      p.weak = false;
      p.dull &&= dull;
      return;
    }
    // Чи дзвеніло щось іще до удару? Тоді простій оцінці висоти вірити не можна.
    const ringing = Math.min(...this.levels) > level * RINGING;
    // Найгучніше перед ударом, без останніх миттєвостей, де він уже почався.
    const before = Math.max(1e-6, ...this.history.slice(0, -2));
    this.pending = { time, estimates: [], deadline: now + 0.26, level, ringing, over: ringing, weak, dull, before };
    this.drift.count = 0;
  }

  /** Точний момент удару: де хвиля вперше вирвалась за попередню гучність. */
  #locateAttack(now) {
    const span = Math.min(this.size, Math.round(this.sampleRate * 0.055));
    const start = this.size - span;
    const before = Math.round(span * 0.3);
    let prePeak = 0;
    let peak = 0;
    for (let i = start; i < this.size; i++) {
      const v = Math.abs(this.buf[i]);
      if (i < start + before && v > prePeak) prePeak = v;
      if (v > peak) peak = v;
    }
    const threshold = prePeak + (peak - prePeak) * 0.2;
    let i = start;
    while (i < this.size && Math.abs(this.buf[i]) <= threshold) i++;
    return now - (this.size - i) / this.sampleRate;
  }

  /** Висота ноти, що додалася при ударі; null — нічого певного, undefined — зарано. */
  #freshNote(now, time) {
    const { length } = this.finder;
    const attack = this.memory.length - Math.round((now - time) * this.sampleRate);
    const from = attack + this.skip;
    if (from + length > this.memory.length) return undefined;
    const until = attack - (this.skip >> 1);
    if (until < length) return null;
    const found = this.finder.find(this.memory.subarray(until - length, until), this.memory.subarray(from, from + length));
    return found && found.share > 0.12 && found.clarity > 0.6 ? freqToMidi(found.freq) : null;
  }

  #follow(now, level, pitch) {
    const midi = pitch ? freqToMidi(pitch.freq) : null;
    const p = this.pending;

    if (p) {
      p.level = Math.max(p.level, level);
      if (p.ringing) {
        const fresh = this.#freshNote(now, p.time);
        if (fresh === undefined) return; // ще не назбиралося звуку
        p.ringing = false;
        if (fresh) {
          this.#settle(p, fresh);
          return;
        }
      }
      const windowStart = now - this.size / this.sampleRate;
      if (midi !== null && pitch.clarity > 0.7 && windowStart >= p.time - 0.004) {
        p.estimates.push(midi);
        const last = p.estimates.slice(-3);
        if (last.length === 3 && Math.max(...last) - Math.min(...last) < 0.5) {
          this.#settle(p, median(last));
          return;
        }
      }
      if (now > p.deadline) this.pending = null; // стук або клац без висоти
      return;
    }

    // Висота змінилась без удару: легато, слайд або струна, відпущена з ладу.
    if (this.current === null || midi === null || pitch.clarity < 0.88) {
      this.drift.count = 0;
      return;
    }
    if (Math.abs(midi - this.current) < 0.7) {
      this.drift.count = 0;
      return;
    }
    if (this.drift.count && Math.abs(midi - this.drift.midi) < 0.4) {
      if (++this.drift.count >= 6) {
        this.#emit({ time: this.drift.since, midi, level, legato: true, soft: false });
      }
    } else {
      this.drift = { midi, count: 1, since: now - this.size / this.sampleRate / 2 };
    }
  }

  /** Удар розпізнано. Та сама нота без яскравого щипка — це биття струн, що дзвенять разом, а не новий удар. */
  #settle(p, midi) {
    this.pending = null;
    if (p.dull && this.current !== null && Math.abs(midi - this.current) < 0.5) return;
    const soft =
      p.over &&
      (p.dull || p.level < this.peak * FAINT || (p.weak && (p.level < p.before * FRESH || p.level < this.peak * WEAK_LEVEL)));
    if (!soft) this.peak = p.level;
    this.#emit({ time: p.time, midi, level: p.level, legato: false, soft });
  }

  #emit(note) {
    this.current = note.midi;
    this.drift.count = 0;
    this.onNote(note);
  }
}
