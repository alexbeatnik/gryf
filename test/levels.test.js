import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, TRACKS } from '../app/src/lessons.js';
import { bendRule, guideSeconds, levelAt, levelRule, noteSeconds, tempos } from '../app/src/levels.js';
import { answerNote, dailyNotes, doneToday, isKnown, lessonNotes, NOTE_PATH, placeOf, unknownNotes } from '../app/src/note-knowledge.js';
import { lessonHref, nextStep, stepAfter, suggestions, trackLevel } from '../app/src/path.js';

const lesson = (id) => LESSONS.find((l) => l.id === id);

test('кожен наступний рівень швидший, а гами на рівні майстра — удвічі', () => {
  for (const l of LESSONS.filter((l) => l.bpm)) {
    const [base, middle, master] = tempos(l);
    assert.equal(base, l.bpm, l.id);
    assert.ok(base < middle && middle < master && master <= 140, `${l.id}: ${tempos(l)}`);
  }
  const scales = LESSONS.filter((l) => l.scale);
  assert.ok(scales.length > 10);
  for (const l of scales) assert.ok(tempos(l)[2] >= 1.9 * l.bpm || tempos(l)[2] === 140, l.id);
});
test('рівень визначає темп: повільніше за базовий — теж базовий', () => {
  const l = lesson('scale-c');
  const [base, middle, master] = tempos(l);
  assert.deepEqual([40, base, middle - 2, middle, master, 140].map((bpm) => levelAt(l, bpm)), [1, 1, 1, 2, 3, 3]);
});
test('кожен вид уроку має умову для трьох рівнів, і всі вони різні', () => {
  for (const l of LESSONS) assert.equal(new Set([1, 2, 3].map((n) => levelRule(l, n))).size, 3, l.id);
  assert.deepEqual([1, 2, 3].map(noteSeconds), [null, 6, 3]);
  assert.ok(bendRule(3).tolerance < bendRule(1).tolerance && bendRule(3).hold > bendRule(1).hold);
  assert.equal(guideSeconds(lesson('open-am'), 1), null);
  assert.ok(guideSeconds(lesson('open-am'), 3) < guideSeconds(lesson('open-am'), 2));
});

test('ноту вивчено після двох чистих відповідей поспіль', () => {
  const day = '2026-12-24';
  let s = answerNote(undefined, null, day); // показали з підказкою
  assert.equal(isKnown(s), false);
  s = answerNote(s, true, day);
  s = answerNote(s, false, day); // помилка скидає
  s = answerNote(s, true, day);
  assert.equal(isKnown(s), false);
  s = answerNote(s, null, day); // підказка не скидає
  s = answerNote(s, true, day);
  assert.ok(isKnown(s) && s.learned && doneToday(s, day));
  s = answerNote(s, false, day);
  assert.ok(!isKnown(s) && s.learned, 'забута нота лишається вивченою, але її знову питатимуть');
});
test('вищі рівні мелодії чекають, поки вивчено всі її ноти', () => {
  const l = lesson('song-buns');
  assert.deepEqual(lessonNotes(l), ['G3', 'A3', 'B3']);
  const known = { run: 2, learned: true, day: '2026-12-24' };
  assert.deepEqual(unknownNotes(l, { G3: known, A3: { run: 1 } }), ['A3', 'B3']);
  assert.deepEqual(unknownNotes(l, { G3: known, A3: known, B3: { ...known, run: 0 } }), []);
  assert.deepEqual(unknownNotes(lesson('blues-shuffle'), {}), [], 'у ритмі нот немає');
});
test('ноти дня: спершу нові за порядком, вивчене повертається через кілька днів', () => {
  assert.equal(new Set(NOTE_PATH).size, NOTE_PATH.length);
  for (const key of NOTE_PATH) assert.ok(placeOf(key).position.fret <= 4, key);
  assert.deepEqual(dailyNotes({}, '2026-12-24'), ['E4', 'B3', 'G3']);
  const known = (day) => ({ run: 2, learned: true, day });
  assert.deepEqual(dailyNotes({ E4: known('2026-12-23') }, '2026-12-24'), ['B3', 'G3', 'D3']);
  assert.deepEqual(dailyNotes({ E4: known('2026-12-20') }, '2026-12-24'), ['E4', 'B3', 'G3']);
  const all = Object.fromEntries(NOTE_PATH.map((key, i) => [key, known(`2026-12-${String(1 + (i % 20)).padStart(2, '0')}`)]));
  assert.equal(dailyNotes(all, '2026-12-24').length, 3);
});

test('програму йдемо колами: усе на базовому, потім усе на середньому', () => {
  const scales = TRACKS.find((t) => t.id === 'scales');
  const levels = {};
  const levelOf = (l) => levels[l.id] ?? 0;
  assert.deepEqual(nextStep(scales, levelOf), { lesson: scales.lessons[0], level: 1 });
  for (const l of scales.lessons) levels[l.id] = 1;
  assert.equal(trackLevel(scales, levelOf), 2);
  assert.deepEqual(nextStep(scales, levelOf), { lesson: scales.lessons[0], level: 2 });
  assert.deepEqual(stepAfter(scales.lessons.at(-1), 1, levelOf), { lesson: scales.lessons[0], level: 2 });
  assert.deepEqual(stepAfter(scales.lessons[0], 2, levelOf), { lesson: scales.lessons[1], level: 2 });
  levels[scales.lessons[1].id] = 0;
  assert.equal(stepAfter(scales.lessons[2], 1, levelOf).lesson, scales.lessons[1], 'пропущений урок повертається');
  for (const l of scales.lessons) levels[l.id] = 3;
  assert.equal(nextStep(scales, levelOf), null);
});
test('адреса уроку містить рівень, лише якщо він не типовий', () => {
  const l = lesson('scale-c');
  assert.equal(lessonHref(l, 1, () => 0), '#/lesson/scale-c');
  assert.equal(lessonHref(l, 1, () => 1), '#/lesson/scale-c/1');
  assert.equal(lessonHref(l, 2, () => 1), '#/lesson/scale-c');
});
test('поради: піднятися там, де виходить чисто, і не повторювати головний крок', () => {
  const basics = TRACKS[0];
  const done = basics.lessons.slice(0, 5);
  const levelOf = (l) => (done.includes(l) ? 1 : 0);
  const last = (l) => (done.includes(l) ? { mode: 'scored', percent: l === done[3] ? 100 : 82, day: '2026-12-20' } : null);
  const ideas = suggestions(basics, { levelOf, last, day: '2026-12-24' });
  assert.deepEqual([ideas[0].lesson, ideas[0].level], [done[3], 2]);
  assert.ok(ideas.length <= 3 && ideas.every((i) => i.why && i.lesson !== nextStep(basics, levelOf).lesson));
});
