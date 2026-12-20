import test from 'node:test';
import assert from 'node:assert/strict';
import { Gate, HowlDetector, Limiter } from '../app/src/rig-dsp.js';
import { pluck } from '../app/src/pluck.js';
import { perform, seeded } from '../test-support/guitar.js';
import { renderNote } from '../app/src/string.js';

const RATE = 48000;
const rms = (x, from = 0, to = x.length) => Math.sqrt(x.subarray(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
const blocks = (x, work, size = 128) => {
  for (let i = 0; i + size <= x.length; i += size) work(x.subarray(i, i + size), i);
};

test('шумодав: тиша стихає, нота й початок удару лишаються', () => {
  const audio = perform([{ name: 'A3', at: 1.5, dur: 1.4 }], { seconds: 4, hiss: 0.0006 });
  const out = new Float32Array(audio.length);
  const gate = new Gate(RATE);
  blocks(audio, (b, i) => gate.process(b, out.subarray(i, i + b.length), 0));
  assert.ok(rms(out, RATE, 1.4 * RATE) < rms(audio, RATE, 1.4 * RATE) * 0.1, 'шипіння до ноти');
  const note = [1.5 * RATE, 2.6 * RATE];
  assert.ok(Math.abs(rms(out, ...note) / rms(audio, ...note) - 1) < 0.03, 'нота має звучати на повну');
  const start = [1.5 * RATE, 1.51 * RATE];
  assert.ok(rms(out, ...start) > rms(audio, ...start) * 0.8, 'атаку з’їдено');
});

test('шумодав: гудіння 50 Гц у тиші теж стихає', () => {
  const audio = perform([{ name: 'E2', at: 1.5, dur: 1.4, gain: 0.5 }], { seconds: 3.5, hum: 0.002 });
  const out = new Float32Array(audio.length);
  const gate = new Gate(RATE);
  blocks(audio, (b, i) => gate.process(b, out.subarray(i, i + b.length), 0));
  assert.ok(rms(out, RATE, 1.4 * RATE) < rms(audio, RATE, 1.4 * RATE) * 0.1, 'гудіння до ноти');
  assert.ok(Math.abs(rms(out, 1.5 * RATE, 2.6 * RATE) / rms(audio, 1.5 * RATE, 2.6 * RATE) - 1) < 0.03);
});

test('шумодав: довга нота не обривається, навіть із тихого мікрофона', () => {
  for (const gain of [0.3, 0.06]) {
    const audio = perform([{ name: 'A2', at: 0.5, dur: 4 }], { seconds: 4.6 }).map((v) => v * (gain / 0.3));
    const out = new Float32Array(audio.length);
    const gate = new Gate(RATE);
    blocks(audio, (b, i) => gate.process(b, out.subarray(i, i + b.length), 0));
    const part = [2.5 * RATE, 3 * RATE]; // дві секунди після удару
    assert.ok(rms(out, ...part) > rms(audio, ...part) * 0.9, `гучність ${gain}: ${(rms(out, ...part) / rms(audio, ...part)).toFixed(2)}`);
  }
});

test('шумодав: тихий мікрофон, нота дзвенить до самого кінця', () => {
  // Пік 0,02: так звучить акустична гітара далеко від вбудованого мікрофона.
  const audio = perform([], { seconds: 5, hiss: 0.0002 });
  const note = renderNote(45, RATE, 'acoustic', 0, 4);
  const scale = 0.02 / note.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  note.forEach((v, i) => (audio[RATE + i] += v * scale));
  const out = new Float32Array(audio.length);
  const gate = new Gate(RATE);
  blocks(audio, (b, i) => gate.process(b, out.subarray(i, i + b.length), 0));
  for (const at of [1.5, 2.5, 3.2]) {
    const part = [at * RATE, (at + 0.3) * RATE];
    assert.ok(rms(out, ...part) > rms(audio, ...part) * 0.9, `${at} с: ${(rms(out, ...part) / rms(audio, ...part)).toFixed(2)}`);
  }
});

test('шумодав: гудіння, що з’явилося посеред гри, теж стихає', () => {
  const audio = perform([{ name: 'A2', at: 0.5, dur: 1 }], { seconds: 14, hiss: 0.0003 });
  for (let i = 2 * RATE; i < audio.length; i++) audio[i] += 0.003 * Math.sin((2 * Math.PI * 50 * i) / RATE);
  const out = new Float32Array(audio.length);
  const gate = new Gate(RATE);
  blocks(audio, (b, i) => gate.process(b, out.subarray(i, i + b.length), 0));
  const tail = [11 * RATE, 14 * RATE];
  assert.ok(rms(out, ...tail) < rms(audio, ...tail) * 0.1, `${(rms(out, ...tail) / rms(audio, ...tail)).toFixed(2)}`);
});

test('обмежувач: нічого вище стелі, тихе не чіпає', () => {
  const loud = pluck(110, RATE, 1, { gain: 6, random: seeded(3) });
  const quiet = pluck(110, RATE, 1, { gain: 0.3, random: seeded(3) });
  for (const [audio, check] of [
    [loud, (o) => assert.ok(Math.max(...o.map(Math.abs)) <= 0.8501)],
    [quiet, (o) => assert.deepEqual(o.slice(0, 40000), quiet.slice(0, 40000))],
  ]) {
    const out = new Float32Array(audio.length);
    const limiter = new Limiter(RATE);
    blocks(audio, (b, i) => limiter.process([b], [out.subarray(i, i + b.length)]));
    check(out);
  }
});

/** Мікрофон чує колонки: вихід повертається на вхід через кімнату. loop — підсилення кола. */
function room(loop, seconds = 8) {
  const guitar = perform([{ name: 'A2', at: 0.3, dur: 2 }, { name: 'E3', at: 1.5, dur: 2 }], { seconds });
  const delay = Math.round(0.045 * RATE);
  const air = new Float32Array(guitar.length + delay + 128);
  const howl = new HowlDetector(RATE);
  const limiter = new Limiter(RATE);
  const mic = new Float32Array(128);
  const out = new Float32Array(128);
  let low = 0;
  for (let i = 0; i + 128 <= guitar.length; i += 128) {
    for (let k = 0; k < 128; k++) mic[k] = Math.max(-1, Math.min(1, guitar[i + k] + air[i + k]));
    if (howl.process(mic)) return (i / RATE).toFixed(1);
    limiter.process([mic.map((v) => v * loop)], [out]);
    for (let k = 0; k < 128; k++) {
      low += (out[k] - low) * 0.2;
      air[i + k + delay] = low;
    }
  }
  return null;
}
test('сторож свисту: коло, що заводиться, ловить за кілька секунд', () => {
  for (const loop of [1.5, 3, 8]) assert.ok(Number(room(loop)) < 5, `підсилення ${loop}: ${room(loop)}`);
  assert.equal(room(0.3), null, 'тихе коло не свистить');
});
test('сторож свисту не чіпає звичайної гри', () => {
  const names = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
  const songs = [
    names.map((name, i) => ({ name, at: 0.2 + i * 1.8, dur: 1.8, gain: 0.8 })), // довгі ноти
    Array.from({ length: 80 }, (_, i) => ({ name: 'E2', at: 0.2 + i * 0.125, dur: 0.125, gain: 0.7 })), // шістнадцяті поспіль
    names.map((name) => ({ name, at: 0.2, dur: 5, gain: 0.3 })), // акорд, що дзвенить
  ];
  for (const song of songs) {
    const howl = new HowlDetector(RATE);
    let caught = false;
    blocks(perform(song), (b) => (caught ||= howl.process(b)));
    assert.equal(caught, false);
  }
});
test('сторож свисту терпить педаль перевантаження в кабелі', () => {
  // Педаль обрізає хвилю, і нота стоїть рівно кілька секунд.
  const note = perform([{ name: 'A2', at: 0.2, dur: 3.2 }], { seconds: 3.6 }).map((v) => 0.3 * Math.tanh(v * 400));
  const alarm = (patience) => {
    const howl = new HowlDetector(RATE);
    howl.patience = patience;
    let caught = false;
    blocks(note, (b) => (caught ||= howl.process(b)));
    return caught;
  };
  assert.equal(alarm(1.3), true, 'приклад має бути справді рівним');
  assert.equal(alarm(4), false);
});
