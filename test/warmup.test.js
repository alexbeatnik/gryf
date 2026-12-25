import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBars } from '../app/src/score.js';
import { WARMUP, warmupDue, weakFinger } from '../app/src/warmup.js';

const items = parseBars(WARMUP.bars, WARMUP.beats);

test('розминка: лади 1-2-3-4 на кожній струні, туди й назад, свій палець на кожен лад', () => {
  const up = [6, 5, 4, 3, 2, 1].flatMap((string) => [1, 2, 3, 4].map((fret) => ({ string, fret })));
  assert.deepEqual(items.map((i) => i.position), [...up, ...up.toReversed()]);
  assert.ok(items.every((i) => i.finger === i.position.fret && i.beats === 1));
});
test('розминку пропонують за вибором людини', () => {
  const now = 10 * 3600e3;
  const ask = (extra) => warmupDue({ when: 'lesson', playedAt: now - 60e3, now, levelOf: () => 1, passed: 3, ...extra });
  assert.equal(ask(), true);
  assert.equal(ask({ when: 'off' }), false);
  assert.equal(ask({ when: 'session' }), false, 'щойно грали');
  assert.equal(ask({ when: 'session', playedAt: now - 2 * 3600e3 }), true, 'після перерви');
  assert.equal(ask({ when: 'session', playedAt: 0 }), true, 'ще не грали');
});
test('розминки немає, доки людина не знає про чотири пальці', () => {
  const ask = (levels, passed) => warmupDue({ when: 'lesson', playedAt: 0, now: 1, levelOf: (id) => levels[id] ?? 0, passed });
  assert.equal(ask({}, 0), false);
  assert.equal(ask({ 'zero-left': 1 }, 1), true);
  assert.equal(ask({}, 6), true, 'грає давно, просто оминає урок про ліву руку');
});
test('слабкий палець називаємо, лише коли він справді один', () => {
  const notes = (...slips) => items.map((item, i) => ({ item, status: slips.includes(i) ? 'missed' : 'good' }));
  assert.equal(weakFinger(notes()), null);
  assert.equal(weakFinger(notes(3)), null, 'одна помилка ще нічого не каже');
  assert.equal(weakFinger(notes(3, 7, 0)), 4);
  assert.equal(weakFinger(notes(3, 7, 0, 4)), null, 'порівну');
});
