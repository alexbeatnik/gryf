import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLatency, Judge, learningSteps, parseBars, pickNote, splitPhrases, swingBeat } from '../app/src/score.js';
import { LESSONS } from '../app/src/lessons.js';
import { homePosition, parseNote, positionsOf, solfege } from '../app/src/theory.js';

const items = parseBars(['E4q F4q rq G4q', 'G4e F4e E4q C4h'], 4);
const m = (n) => parseNote(n).midi;

test('розбір тактів', () => {
  assert.equal(items.length, 8);
  assert.deepEqual(items.map((i) => i.start), [0, 1, 2, 3, 4, 4.5, 5, 6]);
  assert.throws(() => parseBars(['E4q E4q'], 4), /2 долей замість 4/);
  assert.throws(() => parseBars(['H4q'], 4), /незрозуміло/);
});
test('ідеальна гра — 100 %', () => {
  const j = new Judge(items, 60);
  for (const n of j.notes) j.hit({ time: n.t + 0.01, midi: n.item.midi });
  assert.equal(j.summary().percent, 100);
});
test('рано, пізно, не та нота, пропуск, зайва', () => {
  const j = new Judge(items, 60);
  assert.equal(j.hit({ time: -0.12, midi: m('E4') }).status, 'early');
  assert.equal(j.hit({ time: 1.15, midi: m('F4') }).status, 'late');
  assert.equal(j.hit({ time: 2.1, midi: m('F4') }), null);
  assert.equal(j.hit({ time: 3, midi: m('A4') }).status, 'wrong');
  assert.equal(j.sweep(20).length, 4);
  const s = j.summary();
  assert.deepEqual([s.early, s.late, s.wrong, s.missed, s.extra, s.percent], [1, 1, 1, 4, 1, 13]);
});
test('виправлення в межах вікна зараховується, дзвін відпущеної струни не карається', () => {
  const j = new Judge(items, 60);
  assert.equal(j.hit({ time: 0, midi: m('A4') }).status, 'wrong');
  assert.equal(j.hit({ time: 0.1, midi: m('E4') }).status, 'late');
  assert.equal(j.hit({ time: 1, midi: m('A4'), legato: true }), null);
  assert.equal(j.notes[1].status, null);
});
test('непевний удар поверх струн, що дзвенять: правильний рахується, хибний — ні', () => {
  const j = new Judge(items, 60);
  assert.equal(j.hit({ time: 0, midi: m('A4'), soft: true }), null);
  assert.equal(j.notes[0].status, null);
  assert.equal(j.hit({ time: 0.02, midi: m('E4'), soft: true }).status, 'ok');
  assert.equal(j.hit({ time: 5, midi: m('C5'), soft: true }), null);
  assert.equal(j.summary().extra, 0);
});
test('бити по струні на паузах невигідно', () => {
  const j = new Judge(parseBars(['xq rq xq rq', 'xq rq xq rq'], 4), 60);
  for (let t = 0; t < 8; t++) j.hit({ time: t, midi: 60 });
  assert.equal(j.summary().extra, 4);
  assert.ok(j.summary().percent < 80);
});
test('один удар не закриває дві сусідні вісімки', () => {
  const j = new Judge(parseBars(['xe xe xe xe xh'], 4), 120);
  j.hit({ time: 0.125, midi: 60 });
  assert.equal(j.notes.filter((n) => n.status).length, 1);
});
test('постійний зсув розпізнається як затримка', () => {
  const j = new Judge(items, 60);
  for (const n of j.notes) j.hit({ time: n.t + 0.09, midi: n.item.midi });
  assert.equal(j.summary().looksLikeLatency, true);
});
test('калібрування', () => {
  assert.equal(estimateLatency([0.1, 0.1]), null);
  const r = estimateLatency([0.11, 0.12, 0.1, 0.12, 0.35, 0.115]);
  assert.ok(Math.abs(r.latency - 0.12) < 0.006 && r.steady);
  assert.equal(estimateLatency([0, 0.1, 0.2, 0.3, 0.4, 0.05]).steady, false);
});
test('слабкі ноти випадають частіше й ніколи двічі поспіль', () => {
  const stats = { E4: { seen: 20, right: 20 }, F4: { seen: 20, right: 2 }, G4: { seen: 20, right: 20 } };
  const seen = { E4: 0, F4: 0, G4: 0 };
  let prev = null;
  for (let i = 0; i < 3000; i++) {
    const n = pickNote(['E4', 'F4', 'G4'], stats, prev);
    assert.notEqual(n, prev);
    seen[n]++;
    prev = n;
  }
  assert.ok(seen.F4 > seen.E4 && seen.F4 > seen.G4);
});
test('теорія: назви й місця на грифі', () => {
  assert.equal(solfege('F#4'), 'Фа♯');
  assert.deepEqual(homePosition(m('B3')), { string: 2, fret: 0 });
  assert.deepEqual(homePosition(m('F#4')), { string: 1, fret: 2 });
  assert.equal(positionsOf(m('E4')).length, 3);
});
test('шістнадцяті ноти й паузи в галопі', () => {
  const items = parseBars(['xe xs xs rs xs xe xh'], 4);
  assert.deepEqual(items.map((i) => i.start), [0, 0.5, 0.75, 1, 1.25, 1.5, 2]);
  assert.equal(items[3].kind, 'rest');
  assert.equal(items[3].beats, 0.25);
  const judge = new Judge(items, 80);
  for (const { t } of judge.notes) judge.hit({ time: t, midi: 57 });
  assert.equal(judge.summary().percent, 100);
});


test('мелодія ділиться на фрази по два такти', () => {
  const ode = parseBars(['E4q E4q F4q G4q', 'G4q F4q E4q D4q', 'C4q C4q D4q E4q', 'E4q. D4e D4h', 'E4q E4q F4q G4q', 'G4q F4q E4q D4q', 'C4q C4q D4q E4q', 'D4q. C4e C4h'], 4);
  assert.deepEqual(splitPhrases(ode), [{ from: 0, to: 8 }, { from: 8, to: 15 }, { from: 15, to: 23 }, { from: 23, to: 30 }]);
  // Фраза з однієї-двох нот приєднується до сусідньої, паузи нот не займають.
  const short = parseBars(['C4q D4q E4q F4q', 'G4q E4q C4h', 'G4w', 'rw'], 4);
  assert.deepEqual(splitPhrases(short), [{ from: 0, to: 8 }]);
  assert.deepEqual(splitPhrases(ode, [4, 4]), [{ from: 0, to: 15 }, { from: 15, to: 30 }]);
});
test('кожна мелодія з уроків ділиться на фрази без пропусків', () => {
  for (const l of LESSONS.filter((x) => x.kind === 'melody')) {
    const items = parseBars(l.bars, l.beats, l.position);
    const count = items.filter((i) => i.kind !== 'rest').length;
    const parts = splitPhrases(items, l.phrases);
    assert.equal(parts[0].from, 0, l.id);
    assert.equal(parts.at(-1).to, count, l.id);
    parts.forEach((p, i) => i && assert.equal(p.from, parts[i - 1].to, l.id));
  }
});
test('вивчення фразами: послухати, з підказкою, з пам\'яті, склеїти, усе разом', () => {
  const steps = learningSteps([{ from: 0, to: 5 }, { from: 5, to: 9 }, { from: 9, to: 14 }]);
  assert.deepEqual(steps.map((s) => `${s.kind}:${s.from}-${s.to}`), [
    'listen:0-5', 'hints:0-5', 'memory:0-5',
    'listen:5-9', 'hints:5-9', 'memory:5-9', 'memory:0-9',
    'listen:9-14', 'hints:9-14', 'memory:9-14', 'memory:5-14',
    'memory:0-14',
  ]);
});
test('тріолі: три ноти рівно на долю, такт сходиться, шафл їх не зсуває', () => {
  const bar = parseBars(['E4t F4t G4t E4t F4t G4t E4q rt F4t G4t'], 4);
  assert.equal(bar.length, 10);
  assert.deepEqual([0, 3, 6, 7].map((i) => bar[i].start), [0, 1, 2, 3]);
  assert.ok(Math.abs(bar[1].start - 1 / 3) < 0.02 && Math.abs(bar[2].start - 2 / 3) < 0.02);
  for (const beat of [1 / 3, 2 / 3, 5 + 1 / 3]) assert.equal(swingBeat(beat, true), beat);
  assert.ok(Math.abs(swingBeat(0.5, true) - 2 / 3) < 1e-9, 'звичайна вісімка в шафлі пізніше');
  assert.throws(() => parseBars(['E4t F4t E4q E4q E4q'], 4), /долей замість 4/);
});
test('тріолі в уроках стоять трійками від початку долі', () => {
  for (const l of LESSONS.filter((x) => x.bars)) {
    const triplets = parseBars(l.bars, l.beats, l.position).filter((i) => i.value === 't');
    assert.equal(triplets.length % 3, 0, l.id);
    triplets.forEach((n, i) => i % 3 === 0 && assert.ok(Math.abs(n.start - Math.round(n.start)) < 1e-9, `${l.id}: такт ${n.bar + 1}`));
  }
});
