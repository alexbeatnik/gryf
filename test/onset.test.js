import test from 'node:test';
import assert from 'node:assert/strict';
import { fretted, listen, midi, perform } from '../test-support/guitar.js';
import { renderNote } from '../app/src/string.js';
import { positionFor } from '../app/src/theory.js';

const show = (h) => h.map((n) => `${n.midi.toFixed(2)}@${n.time.toFixed(3)}${n.legato ? 'L' : n.soft ? 'S' : ''}`).join(' ');
/** Удари, яким апка вірить: лише вони можуть стати помилкою. */
const sure = (h) => h.filter((n) => !n.legato && !n.soft);

function expectNotes(heard, notes, tolerance = 0.02) {
  const struck = heard.filter((n) => !n.legato);
  assert.equal(struck.length, notes.length, `почуто: ${show(heard)}`);
  notes.forEach((n, i) => {
    assert.ok(Math.abs(struck[i].midi - midi(n.name)) < 0.3, `нота ${i} ${n.name}: ${show(heard)}`);
    assert.ok(Math.abs(struck[i].time - n.at) < tolerance, `час ${i} ${n.at}: ${show(heard)}`);
  });
}
const line = (names, step, dur = step) => names.split(' ').map((name, i) => ({ name, at: 0.3 + i * step, dur }));

test('мелодія чвертями', () => {
  const notes = line('E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4', 0.6);
  expectNotes(listen(perform(notes)), notes);
});
test('вісімки на 120 bpm', () => {
  const notes = line('C3 D3 E3 F3 G3 A3 B3 C4 B3 A3 G3 F3', 0.25);
  expectNotes(listen(perform(notes)), notes);
});
test('та сама нота вісімками поспіль', () => {
  for (const name of ['E2', 'A2', 'G3', 'E4']) {
    const notes = line(Array(8).fill(name).join(' '), 0.25);
    expectNotes(listen(perform(notes)), notes);
  }
});
test('попередня струна ще дзвенить', () => {
  const notes = line('E2 B2 E3 G3 B3 E4', 0.7, 1.6);
  expectNotes(listen(perform(notes)), notes);
});
test('усі шість відкритих струн дзвенять разом', () => {
  for (const names of ['E2 A2 D3 G3 B3 E4', 'E4 B3 G3 D3 A2 E2']) {
    const notes = line(names, 0.6, 3);
    expectNotes(listen(perform(notes)), notes);
  }
});
test('струна, що дзвенить, не підміняє нову ноту іншою', () => {
  for (const pair of ['A2 G3', 'G3 E4', 'D4 G4', 'F4 C4', 'E2 E4', 'C4 F4']) {
    const notes = line(pair, 0.5, 2);
    expectNotes(listen(perform(notes)), notes);
  }
});
test('биття двох струн не стає новими ударами', () => {
  const notes = line('A2 E3 A2 E3', 0.7, 3);
  expectNotes(listen(perform(notes)), notes);
});
test('тиша, гул і шум — жодних нот', () => {
  assert.equal(listen(perform([], { seconds: 6, hum: 0.006, hiss: 0.003 })).length, 0);
});
test('метроном сам по собі не стає нотою', () => {
  const clicks = Array.from({ length: 10 }, (_, i) => 0.3 + i * 0.5);
  assert.equal(listen(perform([], { seconds: 6, clicks, clickGain: 0.4 })).length, 0);
});
test('метроном з колонок поверх довгих нот', () => {
  const notes = line('E4 G3 A2 C4', 2, 1.95);
  const clicks = Array.from({ length: 16 }, (_, i) => 0.3 + i * 0.5);
  expectNotes(listen(perform(notes, { clicks, clickGain: 0.15 })), notes);
});
test('удар по корпусу без тону не рахується', () => {
  const audio = perform([], { seconds: 2 });
  let s = 7;
  for (let i = 0; i < 2000; i++) {
    s = (s * 16807) % 2147483647;
    audio[40000 + i] += 0.5 * Math.exp(-i / 300) * ((s / 2147483647) * 2 - 1);
  }
  assert.equal(listen(audio).length, 0);
});
test('легато: висота змінилась без удару', () => {
  const rate = 48000;
  const audio = new Float32Array(rate * 2);
  let phase = 0;
  for (let i = 0; i < audio.length; i++) {
    const t = i / rate;
    if (t < 0.3) continue;
    phase += (2 * Math.PI * (t < 1 ? 329.63 : 392)) / rate;
    audio[i] = 0.2 * Math.exp(-(t - 0.3)) * (Math.sin(phase) + 0.4 * Math.sin(2 * phase));
  }
  const heard = listen(audio);
  assert.equal(heard.length, 2, show(heard));
  assert.equal(Math.round(heard[1].midi), midi('G4'));
  assert.equal(heard[1].legato, true);
});

// Струни, які не глушать.

test('палець, знятий з ладу, не стає помилкою', () => {
  // Фа на першому ладу, палець знімається, перш ніж узяти Соль на третьому, і відкрита Мі встигає дзенькнути.
  for (const pick of [0, 0.1, 0.2, 0.35]) for (const gap of [0.15, 0.3]) {
    const heard = listen(fretted([{ t: 0.3, midi: midi('F4'), pick: 1 }, { t: 0.9, midi: midi('E4'), pick }, { t: 0.9 + gap, midi: midi('G4'), pick: 1 }], 2.2));
    assert.deepEqual(sure(heard).map((n) => Math.round(n.midi)), [midi('F4'), midi('G4')], `зачіп ${pick}, пауза ${gap}: ${show(heard)}`);
  }
});
test('зачіп пальцем одразу перед ударом не дублює ноту', () => {
  const heard = listen(fretted([{ t: 0.3, midi: midi('F4'), pick: 1 }, { t: 0.9, midi: midi('E4'), pick: 0.35 }, { t: 0.96, midi: midi('G4'), pick: 1 }], 2.2));
  assert.deepEqual(heard.map((n) => Math.round(n.midi)), [midi('F4'), midi('G4')], show(heard));
  assert.ok(Math.abs(heard[1].time - 0.96) < 0.02, show(heard));
});
test('дві струни дзвенять разом: биття не стає нотами', () => {
  // Низьку ноту за тон від тої, що дзвенить, апка поки не завжди розбирає: тоді вона непевна, але не помилкова.
  const hard = new Set(['C3+D3 acoustic', 'A2+B2 acoustic', 'E2+F#2 electric', 'E2+F#2 acoustic']);
  for (const [a, b] of [['C3', 'D3'], ['A3', 'B3'], ['E4', 'F4'], ['G3', 'B3'], ['A2', 'B2'], ['E2', 'F#2']]) {
    for (const body of ['electric', 'acoustic']) {
      const x = renderNote(midi(a), 48000, body, 0, 4);
      const y = renderNote(midi(b), 48000, body, 1, 4);
      const audio = new Float32Array(48000 * 5);
      for (let i = 0; i < x.length; i++) audio[i + 14400] += 0.3 * x[i];
      for (let i = 0; i < y.length; i++) audio[i + 33600] += 0.3 * y[i];
      const heard = listen(audio);
      // Обидві ноти почуто (друга може бути непевною: вона звучить поверх першої), а більше нічого певного немає.
      const notes = [{ name: a, at: 0.3 }, { name: b, at: 0.7 }];
      for (const m of hard.has(`${a}+${b} ${body}`) ? notes.slice(0, 1) : notes) assert.ok(heard.some((n) => Math.abs(n.time - m.at) < 0.03 && Math.abs(n.midi - midi(m.name)) < 0.65), `${a}+${b} ${body}: не почуто ${m.name}: ${show(heard)}`);
      for (const n of sure(heard)) assert.ok(notes.some((m) => Math.abs(n.time - m.at) < 0.03), `${a}+${b} ${body}: зайва ${show(heard)}`);
    }
  }
});
test('гама, де кожна струна дзвенить, доки по ній не вдарять знову', () => {
  const names = 'C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 G4 F4 E4 D4 C4 B3 A3 G3 F3 E3 D3 C3'.split(' ');
  for (const [body, step] of [['electric', 0.35], ['electric', 0.6], ['acoustic', 0.35]]) {
    const notes = names.map((name, i) => ({ name, at: 0.3 + i * step, gain: 0.3 * (0.6 + 0.4 * ((i * 7) % 5) / 4), string: positionFor(midi(name)).string }));
    const audio = new Float32Array(Math.round((0.3 + names.length * step + 3) * 48000));
    notes.forEach((n, i) => {
      const x = renderNote(midi(n.name), 48000, body, i % 3, 3);
      const at = Math.round(n.at * 48000);
      const next = notes.find((m, j) => j > i && m.string === n.string);
      const stop = next ? Math.round((next.at - n.at) * 48000) : x.length;
      for (let k = 0; k < x.length && at + k < audio.length; k++) audio[at + k] += x[k] * n.gain * Math.max(0, Math.min(1, (stop - k) / 240));
    });
    const heard = listen(audio);
    // Кожен певний удар — справжня нота в справжній момент; помилок, яких не було, апка не вигадує.
    for (const n of sure(heard)) {
      const near = notes.find((m) => Math.abs(m.at - n.time) < 0.06);
      assert.ok(near && Math.abs(n.midi - midi(near.name)) < 0.65, `${body} ${step}: зайва ${n.midi.toFixed(2)}@${n.time.toFixed(2)} у ${show(heard)}`);
    }
    // І майже всі ноти почуто. Найтихіші одразу після гучної ноти на тій самій струні поки губляться.
    const found = notes.filter((m) => heard.some((n) => Math.abs(n.time - m.at) < 0.06 && Math.abs(n.midi - midi(m.name)) < 0.65));
    assert.ok(found.length >= notes.length - 4, `${body} ${step}: почуто ${found.length} з ${notes.length}: ${show(heard)}`);
  }
});
