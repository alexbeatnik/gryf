import test from 'node:test';
import assert from 'node:assert/strict';
import { KIND_LABEL, LESSONS, TRACKS } from '../app/src/lessons.js';
import { learningSteps, parseBars, splitPhrases } from '../app/src/score.js';
import { OPEN_CHORDS, parseChord, parseNote, positionFor } from '../app/src/theory.js';

test('id уроків не повторюються', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
});
test('пісні й класика не виходять за п’ятий лад і закінчуються грою всієї мелодії з пам’яті', () => {
  for (const lesson of ['songs', 'classic'].flatMap((id) => TRACKS.find((track) => track.id === id).lessons)) {
    const items = parseBars(lesson.bars, lesson.beats, lesson.position);
    const notes = items.filter((item) => item.kind === 'note');
    assert.ok(notes.every((note) => note.position.fret <= 5), lesson.id);
    const phrases = splitPhrases(items, lesson.phrases);
    assert.ok(phrases.length >= 2, lesson.id);
    const last = learningSteps(phrases).at(-1);
    assert.equal(last.kind, 'memory', lesson.id);
    assert.deepEqual(notes.slice(last.from, last.to), notes, lesson.id);
  }
});
test('гами проходять одну октаву й повертаються на тоніку без повтору вершини', () => {
  const steps = {
    'scale-em-pent': '32232', 'scale-c': '2212221', 'scale-am': '2122122',
    'scale-g': '2212221', 'scale-d': '2212221', 'scale-am-harmonic': '2122131',
    'scale-c-pent': '22323', 'scale-am-low': '32232', 'scale-am-high': '32232',
    'scale-a-blues': '321132', 'scale-dorian': '2122212', 'scale-phrygian': '1222122',
    'scale-f': '2212221', 'scale-a': '2212221',
  };
  const scales = LESSONS.filter((l) => l.scale);
  assert.equal(scales.length, Object.keys(steps).length);
  for (const l of scales) {
    const line = parseBars(l.bars, l.beats, l.position).map((n) => n.midi);
    const peak = (line.length - 1) / 2;
    assert.equal(line[peak] - line[0], 12, l.id);
    assert.equal(line.slice(1, peak + 1).map((n, i) => n - line[i]).join(''), steps[l.id], l.id);
    assert.deepEqual(line, [...line].reverse(), l.id);
    assert.ok(l.goal && l.tip && l.challenge, l.id);
  }
});
for (const l of LESSONS) {
  test(`урок «${l.title}» (${l.id}) зіграти можна`, () => {
    assert.ok(KIND_LABEL[l.kind] && l.text);
    const reachable = (p) => {
      assert.ok(p && p.fret >= 0);
      if (l.position) assert.ok(p.fret >= l.position && p.fret <= l.position + 3, `поза позицією: ${JSON.stringify(p)}`);
      else assert.ok(p.fret <= 7, `задалеко: ${JSON.stringify(p)}`);
    };
    for (const step of l.steps ?? []) {
      assert.ok(step.title && step.text && (step.art || step.targets));
      step.targets?.forEach((n) => reachable(positionFor(parseNote(n).midi)));
    }
    if (l.pool) l.pool.forEach((n) => reachable(positionFor(parseNote(n).midi, l.position)));
    if (l.bars) {
      parseBars(l.bars, l.beats, l.position).filter((i) => i.kind === 'note').forEach((i) => {
        reachable(i.position);
        assert.equal(i.finger === 0, i.position.fret === 0);
        if (l.holdChords) {
          // В акорді два пальці можуть стояти на одному ладу.
          const shape = OPEN_CHORDS[l.chords[i.bar]];
          const expected = shape.find((p) => p.position.string === i.position.string);
          assert.ok(expected);
          assert.equal(i.midi, expected.midi);
          assert.equal(i.finger, expected.finger);
        } else if (i.finger) {
          assert.ok(i.position.fret - i.finger + 1 >= 1, `${i.name}: ${i.finger} палець на ${i.position.fret} ладу`);
        }
      });
      if (l.chords) assert.equal(l.chords.length, l.bars.length);
    }
    l.chords?.forEach(parseChord);
    if (l.phrases) assert.equal(l.phrases.reduce((a, b) => a + b), l.bars.length, 'фрази мають покрити всі такти');
    if (l.kind === 'melody') assert.ok(splitPhrases(parseBars(l.bars, l.beats, l.position), l.phrases).every((p) => p.to > p.from));
    if (l.bend) assert.equal(positionFor(parseNote(l.bend.from).midi, l.position).string, l.bend.string);
  });
}
