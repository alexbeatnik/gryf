// Гітарна струна для прикладів. Хвиля бігає від порожка до підставки й щоразу трохи втрачає верхи,
// тож звук згасає так, як у справжньої струни: спершу дзвінкий, потім м'якший (модель Карплуса — Стронга).
// Акустичній гітарі звук дає корпус: набір його резонансів. Електрогітара — стратокастер: одинарний датчик біля грифа.

const TAU = 2 * Math.PI;

/** Повторюваний випадковий ряд: та сама нота щоразу звучить однаково, а варіанти різняться. */
function noise(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
}

/** Фільтр втрат g·(1−a)/(1−a·z⁻¹): основний тон гасне за t0 секунд, частота f2 — за t2. */
function lossFilter(f0, t0, f2, t2, rate) {
  const w0 = (TAU * f0) / rate;
  const w2 = (TAU * Math.min(f2, rate * 0.45)) / rate;
  const trip = (t) => 10 ** (-3 / (f0 * t)); // що лишається після одного пробігу струною
  const mag = (a, w) => (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a);
  const want = trip(t2) / trip(t0);
  let lo = 0;
  let hi = 0.999;
  for (let i = 0; i < 50; i++) {
    const a = (lo + hi) / 2;
    if (mag(a, w2) / mag(a, w0) > want) lo = a;
    else hi = a;
  }
  const a = (lo + hi) / 2;
  return { a, g: trip(t0) / mag(a, w0), delay: Math.atan2(a * Math.sin(w0), 1 - a * Math.cos(w0)) / w0 };
}

/** Фазове запізнення фільтра (C + z⁻¹)/(1 + C·z⁻¹) на частоті w, у семплах. */
function allpassDelay(c, w) {
  const phase = Math.atan2(-Math.sin(w), c + Math.cos(w)) - Math.atan2(-c * Math.sin(w), 1 + c * Math.cos(w));
  return -phase / w;
}

/** Одна струна в одній площині коливань. excite додається на вході петлі. */
function vibrate(out, excite, freq, rate, t0, t2, level) {
  const period = rate / freq;
  const w0 = (TAU * freq) / rate;
  const loss = lossFilter(freq, t0, 3000, t2, rate);
  const length = Math.floor(period - loss.delay - 0.5);
  const want = period - loss.delay - length; // дробова частина: від неї залежить точність строю
  let lo = -0.99;
  let hi = 0.99;
  for (let i = 0; i < 50; i++) {
    const c = (lo + hi) / 2;
    if (allpassDelay(c, w0) > want) lo = c;
    else hi = c;
  }
  const c = (lo + hi) / 2;
  const line = new Float64Array(length);
  const k = loss.g * (1 - loss.a);
  let lp = 0;
  let apIn = 0;
  let apOut = 0;
  let at = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[at];
    out[i] += x * level;
    lp = k * x + loss.a * lp;
    apOut = c * lp + apIn - c * apOut;
    apIn = lp;
    line[at] = apOut + (i < excite.length ? excite[i] : 0);
    if (++at === length) at = 0;
  }
}

/** Смуговий резонатор (RBJ, 0 дБ на вершині). */
function resonator(freq, q, rate) {
  const w = (TAU * freq) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  return { b0: alpha / a0, b2: -alpha / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - alpha) / a0 };
}

function lowpass(freq, q, rate) {
  const w = (TAU * freq) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b = (1 - Math.cos(w)) / 2 / a0;
  return { b0: b, b1: 2 * b, b2: b, a1: (-2 * Math.cos(w)) / a0, a2: (1 - alpha) / a0 };
}

function filter(x, { b0, b1 = 0, b2, a1, a2 }) {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    x[i] = v;
  }
  return x;
}

/** Корпус: прямий звук плюс усі резонанси разом, за один прохід. */
function ringBody(x, rate) {
  const modes = BODY.map(([f, q, gain]) => ({ ...resonator(f, q, rate), gain, y1: 0, y2: 0 }));
  let x1 = 0;
  let x2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    let sum = 0.45 * v;
    for (const m of modes) {
      const y = m.b0 * v + m.b2 * x2 - m.a1 * m.y1 - m.a2 * m.y2;
      m.y2 = m.y1;
      m.y1 = y;
      sum += y * m.gain;
    }
    x2 = x1;
    x1 = v;
    x[i] = sum;
  }
  return x;
}

// Резонанси корпусу акустичної гітари: повітря в корпусі, деки й дрібніші (частота, добротність, сила).
const BODY = [
  [98, 14, 0.9],
  [196, 16, 1.1],
  [245, 18, 0.5],
  [390, 10, 0.5],
  [560, 9, 0.35],
  [1050, 5, 0.3],
  [2600, 2.5, 0.25],
];

/**
 * Звук однієї ноти завдовжки seconds, однакової гучності для всіх нот.
 * body: 'acoustic' — сталеві струни й дерев'яний корпус, 'electric' — датчик електрогітари.
 * variant — трохи інший удар медіатором, щоб повтори не звучали як кулемет.
 */
export function renderNote(midi, rate, body = 'acoustic', variant = 0, seconds = 4) {
  const freq = 440 * 2 ** ((midi - 69) / 12);
  const electric = body === 'electric';
  const period = rate / freq;
  const random = noise(midi * 7919 + variant * 104729 + 1);

  // Удар медіатором: струну відтягнуто трикутником у місці удару, плюс трохи шуму від самого медіатора.
  const where = [0.13, 0.16, 0.11][variant % 3];
  const size = Math.round(period);
  let excite = Float64Array.from({ length: size }, (_, i) => {
    const t = i / size;
    return (t < where ? t / where : (1 - t) / (1 - where)) - 0.5 + 0.35 * random();
  });
  // Медіатор м'якший за дріт: зрізаємо найвищі верхи, вища нота — яскравіша.
  const soft = Math.exp((-TAU * Math.min(rate * 0.4, (electric ? 5200 : 4200) + freq * 2)) / rate);
  let state = 0;
  excite = excite.map((v) => (state = (1 - soft) * v + soft * state));

  const sustain = (electric ? 1.5 : 1) * 6 * (110 / freq) ** 0.4;
  const highs = electric ? 0.6 : 0.35;
  const out = new Float64Array(Math.round(Math.max(seconds, 0.45) * rate));
  vibrate(out, excite, freq, rate, sustain, Math.min(highs, sustain * 0.5), 1);
  // Струна коливається і в другій площині: трохи вище й довше. Звідти живе «подвійне» згасання.
  vibrate(out, excite, freq * 2 ** (0.7 / 1200), rate, sustain * 1.5, Math.min(highs * 1.4, sustain * 0.7), 0.35);

  let sound;
  if (electric) {
    // Датчик біля грифа стоїть на чверті струни від підставки: четвертий, восьмий обертони там майже не чутні,
    // тому звук теплий і круглий. Одинарна котушка разом із кабелем дзвенить близько 4,8 кГц.
    const gap = Math.max(1, Math.round(period * 0.25));
    for (let i = out.length - 1; i >= gap; i--) out[i] -= out[i - gap];
    sound = filter(out, lowpass(4800, 2.2, rate));
  } else {
    sound = filter(ringBody(out, rate), lowpass(8000, 0.7, rate));
  }

  // Однакова гучність перших 0,4 с, щоб жодна нота не вистрибувала. Високі ноти страта згасають швидко,
  // і їхній удар медіатором стирчить над рештою, тож пік теж тримаємо нижче 0,88.
  const head = Math.round(0.4 * rate);
  let sum = 0;
  let top = 0;
  for (let i = 0; i < head; i++) sum += sound[i] * sound[i];
  for (const v of sound) top = Math.max(top, Math.abs(v));
  const scale = Math.min(0.18 / Math.sqrt(sum / head), 0.88 / top);
  const fade = Math.round(0.02 * rate);
  return Float32Array.from(sound, (v, i) => v * scale * Math.min(1, (sound.length - i) / fade));
}

/** Звук прикладів: акустична гітара або електрогітара через підсилювач. */
export const VOICES = {
  acoustic: { body: 'acoustic' },
  strat: { body: 'electric', amp: { preset: 'clean', drive: 0, space: 22, volume: 50, speaker: true } },
  blues: { body: 'electric', amp: { preset: 'blues', drive: 40, space: 18, volume: 50, speaker: true } },
  rock: { body: 'electric', amp: { preset: 'rock', drive: 58, space: 15, volume: 46, speaker: true } },
  metal: { body: 'electric', amp: { preset: 'rock', drive: 82, space: 0, volume: 43, speaker: true } },
};

/** Яким голосом грати приклад уроку. */
export const voiceFor = (lesson, guitar) => lesson.voice ?? (lesson.blues ? 'blues' : guitar === 'electric' ? 'strat' : 'acoustic');
