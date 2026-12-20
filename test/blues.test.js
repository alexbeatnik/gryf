import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeBend, judgeJam, noteRole } from '../app/src/blues.js';
import { accidentalSigns, Judge, parseBars, swingBeat, writtenBeat } from '../app/src/score.js';
import { boxPositions, bluesScale, chordName, midiToName, parseChord, parseNote, positionFor } from '../app/src/theory.js';

const m = (n) => parseNote(n).midi;

test('шафл: друга вісімка на останній третині долі, і назад', () => {
  assert.equal(swingBeat(3.5, false), 3.5);
  assert.ok(Math.abs(swingBeat(3.5, true) - (3 + 2 / 3)) < 1e-9);
  for (let b = 0; b < 4; b += 0.125) assert.ok(Math.abs(writtenBeat(swingBeat(b, true), true) - b) < 1e-9);
});
test('шафл зіграно шафлом — 100 %, рівними вісімками — апка це помічає', () => {
  const items = parseBars(['xe xe xe xe xe xe xe xe', 'xe xe xe xe xe xe xe xe'], 4);
  const good = new Judge(items, 70, true);
  for (const n of good.notes) good.hit({ time: n.t, midi: 57 });
  assert.equal(good.summary().percent, 100);
  assert.equal(good.summary().playsStraight, false);
  const straight = new Judge(items, 70, true);
  for (const i of items) straight.hit({ time: (i.start * 60) / 70, midi: 57 });
  const s = straight.summary();
  assert.deepEqual([s.playsStraight, s.ok, s.early, s.missed], [true, 8, 8, 0]);
});
test('позиція на 5 ладу', () => {
  const places = { A2: [6, 5], C3: [6, 8], E3: [5, 7], A3: [4, 7], C4: [3, 5], D4: [3, 7], Eb4: [3, 8], E4: [2, 5], G4: [2, 8], A4: [1, 5], C5: [1, 8] };
  for (const [name, [string, fret]] of Object.entries(places)) assert.deepEqual(positionFor(m(name), 5), { string, fret }, name);
  const box = boxPositions(bluesScale(9).filter((pc) => pc !== 3), 5);
  assert.equal(box.length, 12);
  assert.deepEqual([...new Set(box.map((p) => p.fret))].sort(), [5, 7, 8]);
});
test('струна, вказана вручну', () => {
  const [g] = parseBars(['G3@4q rq rh'], 4);
  assert.deepEqual(g.position, { string: 4, fret: 5 });
});
test('знаки: діють до кінця такту, бекар повертає ноту', () => {
  const items = parseBars(['F#3q F#3q F3q F3q', 'F3q D4e Eb4e E4h'], 4);
  assert.deepEqual([...accidentalSigns(items)], [[0, '#'], [2, 'n'], [6, 'b'], [7, 'n']]);
});
test('акорди та назви', () => {
  assert.deepEqual(parseChord('A7').tones, [9, 1, 4, 7]);
  assert.deepEqual(parseChord('E5').tones, [4, 11]);
  assert.deepEqual(parseChord('C').tones, [0, 4, 7]);
  assert.deepEqual(parseChord('Am').tones, [9, 0, 4]);
  assert.deepEqual(parseChord('Dm7').tones, [2, 5, 9, 0]);
  assert.deepEqual(parseChord('Cmaj7').tones, [0, 4, 7, 11]);
  assert.equal(chordName('Bbm7'), 'Сі♭m7');
  assert.equal(midiToName(m('D#4'), true), 'Eb4');
  assert.equal(noteRole(m('C#4'), 'A7', 9), 'chord');
  assert.equal(noteRole(m('C4'), 'A7', 9), 'scale');
  assert.equal(noteRole(m('Bb3'), 'A7', 9), 'out');
});

const glide = (from, to, { rise = 0.3, hold = 0.6 } = {}) => {
  const out = [];
  for (let t = 0; t < 0.1 + rise + hold; t += 0.0107) out.push({ t, midi: from + (to - from) * Math.min(1, Math.max(0, (t - 0.1) / rise)) });
  return out;
};
test('підтяжка: влучно, недотягнуто, перетягнуто, не втримано', () => {
  assert.equal(judgeBend(glide(62, 64), 64).status, 'ok');
  const flat = judgeBend(glide(62, 63.4), 64);
  assert.deepEqual([flat.status, flat.cents], ['flat', -60]);
  const sharp = judgeBend(glide(62, 64.6), 64);
  assert.deepEqual([sharp.status, sharp.cents], ['sharp', 60]);
  assert.equal(judgeBend(glide(62, 64, { hold: 0.1 }), 64).status, 'short');
  assert.equal(judgeBend(glide(62, 62), 64).status, 'flat');
});
test('підтяжка: одинокі збої висоти не псують і не прикрашають', () => {
  const clean = glide(62, 64).map((p, i) => (i % 15 === 7 ? { ...p, midi: p.midi - 12 } : p));
  assert.equal(judgeBend(clean, 64).status, 'ok');
  const spike = glide(62, 62).map((p, i) => (i === 20 ? { ...p, midi: 64 } : p));
  assert.equal(judgeBend(spike, 64).status, 'flat');
});
test('джем: гама, влучання в акорди, паузи', () => {
  const chords = ['A7', 'A7', 'D7', 'E7'];
  const at = (bar, beat, name) => ({ time: bar * 4 + beat, midi: m(name) });
  const r = judgeJam([at(0, 0, 'A3'), at(0, 1, 'C4'), at(1, 0, 'Bb3'), at(2, 0.05, 'F#4'), at(3, 0, 'C4')], { chords, key: 9, bpm: 60 });
  assert.deepEqual([r.notes, r.inside], [5, 4]);
  assert.deepEqual(r.changes.map((c) => [c.bar, c.hit]), [[0, true], [2, true], [3, false]]);
  assert.equal(Math.round(r.longestRest), 4);
  assert.equal(judgeJam([], { chords, key: 9, bpm: 60 }).changesPercent, 0);
});
