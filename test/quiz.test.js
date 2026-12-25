import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../app/src/lessons.js';
import { explainAnswer, isRight, makeQuestion, memoCards, nextQuestion, questionKeys, staffPlace } from '../app/src/quiz.js';

const lessons = TRACKS.find((track) => track.id === 'silent').lessons;
const lesson = (id) => lessons.find((l) => l.id === id);
const ask = (key, id) => makeQuestion(key, lesson(id), () => 0.5);

for (const l of lessons) {
  test(`запитання «${l.title}» мають одну правильну відповідь і пояснення`, () => {
    const keys = questionKeys(l);
    assert.equal(new Set(keys).size, keys.length);
    for (const key of keys) {
      const q = makeQuestion(key, l);
      if (q.options) {
        assert.equal(q.options.filter((o) => isRight(q, o.id)).length, 1, key);
        assert.equal(new Set(q.options.map((o) => o.label)).size, q.options.length, key);
      } else {
        assert.ok(isRight(q, { ...q.place.position, midi: q.place.midi }), key);
        assert.ok(!isRight(q, { ...q.place.position, midi: q.place.midi + 1 }), key);
      }
      const texts = [q.title, explainAnswer(q), ...(q.options ?? []).map((o) => o.label)];
      if (!q.options) texts.push(explainAnswer(q, { string: q.place.position.string, fret: q.place.position.fret + 1, midi: q.place.midi + 1 }));
      for (const text of texts) assert.doesNotMatch(text, /undefined|null|NaN| {2}/, key);
    }
    for (const card of memoCards(l)) assert.ok(card.every(Boolean));
  });
}
test('ряд нот замикається в обидва боки', () => {
  assert.equal(ask('next:B', 'silent-order').answer, 'C');
  assert.equal(ask('prev:C', 'silent-back').answer, 'B');
  const [a, b] = ask('next:B', 'silent-order').sounds;
  assert.equal(b - a, 1, 'До після Сі звучить вище, а не октавою нижче');
});
test('місце на стані рахуємо знизу', () => {
  const places = { E3: 'на 1 лінійці знизу', F3: 'між 1 і 2 лінійками', F4: 'на 5 лінійці знизу', D3: 'одразу під нижньою лінійкою', G4: 'одразу над верхньою лінійкою', C3: 'на 1 додатковій лінійці під станом', E2: 'під 3 додатковою лінійкою' };
  for (const [name, place] of Object.entries(places)) assert.equal(staffPlace(name), place, name);
});
test('ту саму ноту зі стану можна показати на будь-якій струні, а з назвою струни — лише на ній', () => {
  const other = { string: 3, fret: 4, midi: 59 }; // Сі: 2 струна відкрита або 3 струна, 4 лад
  assert.equal(isRight(ask('locate:B3', 'silent-staff-neck'), other), true);
  assert.equal(isRight(ask('find:B3', 'silent-open'), other), false);
});
test('пояснення каже, куди рушити пальцем', () => {
  const q = ask('find:F4', 'silent-thin');
  assert.match(explainAnswer(q, { string: 1, fret: 3, midi: 67 }), /^Тут Соль\. Фа — на 2 лади ближче до голівки/);
  assert.match(explainAnswer(q, { string: 4, fret: 3, midi: 53 }), /октавою нижче/);
});
test('те, що не вдається, питають частіше, і не двічі поспіль', () => {
  const l = lesson('silent-order');
  const stats = Object.fromEntries(questionKeys(l).map((key) => [key, { seen: 10, right: key === 'next:F' ? 1 : 10 }]));
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const asked = [];
  for (let i = 0; i < 400; i++) asked.push(nextQuestion(l, stats, asked.at(-1), random).key);
  assert.ok(asked.every((key, i) => key !== asked[i - 1]));
  const share = asked.filter((key) => key === 'next:F').length / asked.length;
  assert.ok(share > 1.5 / 7, String(share));
});
