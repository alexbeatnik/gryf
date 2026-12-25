import test from 'node:test';
import assert from 'node:assert/strict';
import { BADGES_TOTAL, badgeOf, FAMILIES } from '../app/src/badges.js';
import { LESSONS, TRACKS } from '../app/src/lessons.js';
import { iconPath } from '../app/src/ui.js';
import { applyEvent, dailyTasks, dayKey, emptyProgress, levelOf, playerLevel, recordNote } from '../app/src/progress.js';
import { describeTask, isLocked, solves, TASK_KINDS, taskHref } from '../app/src/tasks.js';

const at = (text) => new Date(`${text}T14:00:00`);
const thursday = at('2026-12-24');
const pass = (data, lesson, now = thursday, extra = {}) => applyEvent(data, { lesson, mode: 'scored', percent: 90, tried: 1, level: 1, ...extra }, { now, goal: 3 });
const learn = (data, keys, now = thursday) => keys.forEach((key) => [true, true].forEach((ok) => recordNote(data, key, ok, now)));
const ids = (result) => result.badges.map((b) => b.id);
const today = (data, now = thursday) => dailyTasks(data, dayKey(now));

test('бейджів багато, назви й умови є в кожного ступеня', () => {
  assert.ok(BADGES_TOTAL > 200, String(BADGES_TOTAL));
  assert.equal(new Set(FAMILIES.map((f) => f.id)).size, FAMILIES.length);
  for (const f of FAMILIES) {
    assert.ok(f.title && iconPath(f.icon), f.id);
    assert.ok(f.how.length === 3 && f.how.every(Boolean) && new Set(f.how).size === 3, f.id);
    for (const tier of [1, 2, 3]) assert.equal(f.state(emptyProgress(), tier - 1).count, 0, `${f.id}:${tier}`);
  }
  for (const { icon } of Object.values(TASK_KINDS)) assert.ok(iconPath(icon), icon);
  assert.equal(badgeOf('row:2').tier, 2);
});
test('вищий рівень зараховує й нижчі, а рекорд у кожного рівня свій', () => {
  const data = emptyProgress();
  pass(data, 'scale-c', thursday, { bpm: 78, tried: 2, level: 2 });
  assert.equal(levelOf(data)({ id: 'scale-c' }), 2);
  assert.deepEqual(data.progress['scale-c'].passes, [1, 1, 0]);
  assert.deepEqual(data.progress['scale-c'].best, [null, { percent: 90, bpm: 78 }, null]);
  const worse = pass(data, 'scale-c', thursday, { bpm: 56, percent: 60, level: 0 });
  assert.ok(!worse.raised && !worse.record);
  assert.equal(levelOf(data)({ id: 'scale-c' }), 2, 'невдала спроба рівень не забирає');
});
test('один бейдж можна отримати кілька разів', () => {
  const data = emptyProgress();
  const notes = [];
  for (let i = 0; i < 3; i++) notes.push(...pass(data, 'scale-c', thursday, { percent: 100 }).badges.filter((b) => b.id === 'clean:1'));
  assert.deepEqual(notes, [{ id: 'clean:1', count: 1 }, { id: 'clean:1', count: 2 }, { id: 'clean:1', count: 3 }]);
  assert.equal(data.awards['clean:1'].count, 3);
});
test('розділ дає бейдж, коли пройдено всі його уроки, і ще раз — після другого кола', () => {
  const chapter = TRACKS.find((t) => t.id === 'scales').chapters[0];
  const data = emptyProgress();
  const id = 'chapter-scales-1:1';
  const circle = () => chapter.lessons.flatMap((l) => pass(data, l.id).badges).filter((b) => b.id === id);
  assert.deepEqual(circle(), [{ id, count: 1 }]);
  assert.deepEqual(circle(), [{ id, count: 2 }]);
});
test('серія, влучні ноти й дні поспіль', () => {
  const data = emptyProgress();
  assert.ok(ids(pass(data, 'scale-c', thursday, { streak: 20, hits: 100 })).includes('row:2'));
  assert.ok(data.awards['hits:1'] && data.awards['row:1'] && !data.awards['row:3']);
  pass(data, 'scale-c', at('2026-12-25'));
  assert.ok(ids(pass(data, 'scale-c', at('2026-12-26'))).includes('days:1'));
  assert.ok(ids(pass(data, 'scale-c', at('2026-12-31'))).includes('back:1'), 'повернення після перерви');
});
test('ранок і вечір рахуються раз на день, такт не додається до денної цілі', () => {
  const data = emptyProgress();
  const early = new Date('2026-12-24T07:30:00');
  assert.ok(ids(pass(data, 'scale-c', early)).includes('early:1'));
  assert.ok(!ids(pass(data, 'scale-c', early)).includes('early:1'));
  const bar = applyEvent(data, { lesson: 'first-riff', mode: 'bar', bar: 0, level: 1 }, { now: early, goal: 3 });
  assert.equal(bar.count, 2);
});

test('новачок починає з першої зустрічі, решта днів — з нот', () => {
  const data = emptyProgress();
  assert.deepEqual(today(data).map((t) => t.kind), ['step', 'notes', 'bar', 'row']);
  assert.ok(!today(data).some((t) => isLocked(today(data), t)));
  pass(data, 'zero-guitar');
  assert.equal(today(data)[0].done, true);
  const next = today(data, at('2026-12-25'));
  assert.equal(next[0].kind, 'notes');
  assert.ok(next.length >= 3 && next.slice(1).every((t) => isLocked(next, t)));
});
test('поки ноти дня не здано, інші задачі не рахуються', () => {
  const data = emptyProgress();
  pass(data, 'zero-guitar');
  const now = at('2026-12-25');
  const [notes, step] = today(data, now);
  assert.equal(pass(data, step.lesson, now).tasks.length, 0);
  assert.equal(step.done, false);
  learn(data, notes.keys, now);
  const solved = applyEvent(data, { mode: 'notes' }, { now, goal: 3 });
  assert.deepEqual(solved.tasks, [notes]);
  assert.ok(ids(solved).includes('task-notes:1'));
  assert.deepEqual(pass(data, step.lesson, now).tasks.map((t) => t.kind), ['step']);
});
test('набір задач сталий протягом дня й різний у різні дні', () => {
  const data = emptyProgress();
  TRACKS[0].lessons.slice(0, 25).forEach((l) => pass(data, l.id));
  assert.equal(today(data), today(data));
  const kinds = new Set();
  for (let d = 1; d <= 28; d++) today(data, at(`2027-01-${String(d).padStart(2, '0')}`)).forEach((t) => kinds.add(t.kind));
  for (const kind of Object.keys(TASK_KINDS)) assert.ok(kinds.has(kind), kind);
});
test('кожну задачу можна описати, відкрити й виконати на кожному рівні', () => {
  for (const share of [0.2, 1]) {
    for (const reached of [1, 2, 3]) {
      const data = emptyProgress();
      learn(data, ['E4', 'B3', 'G3', 'D3', 'A2', 'E2', 'F4', 'G4', 'C4', 'D4', 'A3', 'E3', 'F3', 'B2', 'C3', 'F2', 'G2', 'F#4', 'C#4', 'G#3', 'F#3']);
      LESSONS.slice(0, LESSONS.length * share).forEach((l) => pass(data, l.id, thursday, { level: reached, tried: reached }));
      for (let d = 1; d <= 20; d++) {
        const tasks = today(data, at(`2027-02-${String(d).padStart(2, '0')}`));
        assert.equal(new Set(tasks.filter((t) => t.lesson).map((t) => t.lesson)).size, tasks.filter((t) => t.lesson).length, 'уроки не повторюються');
        for (const t of tasks) {
          const { what, where } = describeTask(t);
          assert.ok(what && where && !/undefined|NaN|null/.test(what + where), JSON.stringify(t));
          assert.match(taskHref(t), /^#\/(notes|lesson\/[\w-]+(\/[123])?)$/);
          assert.ok(t.level >= 1 && t.level <= 3);
          if (t.kind === 'notes') continue;
          const best = { lesson: t.lesson, mode: { bar: 'bar', memory: 'recall' }[t.kind] ?? 'scored', bar: t.bar, percent: 100, streak: 40, tried: t.level, level: t.level };
          assert.ok(solves(t, best, {}, 'x'), JSON.stringify(t));
          assert.ok(!solves(t, { ...best, lesson: 'інший' }, {}, 'x'));
        }
      }
    }
  }
});
test('рівень гравця росте від уроків і вивчених нот', () => {
  const data = emptyProgress();
  assert.deepEqual(playerLevel(data), { level: 1, need: { lessons: 20, notes: 10 } });
  LESSONS.slice(0, 20).forEach((l) => pass(data, l.id));
  assert.deepEqual(playerLevel(data).need, { lessons: 0, notes: 10 });
  learn(data, ['E4', 'B3', 'G3', 'D3', 'A2', 'E2', 'F4', 'G4', 'C4', 'D4']);
  assert.equal(playerLevel(data).level, 2);
});
test('нові розділи не зсувають номери старих: здобуті бейджі лишаються на місці', () => {
  const id = (title) => FAMILIES.filter((f) => f.id.startsWith('chapter-') && f.title === title).map((f) => f.id);
  assert.deepEqual(id('Шафл'), ['chapter-blues-1']);
  assert.deepEqual(id('Відомі мелодії'), ['chapter-blues-3']);
  assert.deepEqual(id('Джем'), ['chapter-blues-7']);
  assert.deepEqual(id('Повільний блюз'), ['chapter-blues-slow']);
  assert.deepEqual(id('Спритні пальці'), ['chapter-basics-hands']);
});
test('розминка рахується окремо й не проходить уроків', () => {
  const data = emptyProgress();
  const first = applyEvent(data, { mode: 'warmup', percent: 90, bpm: 60, streak: 5, hits: 46 }, { now: thursday, goal: 3 });
  assert.equal(data.counters.warmup, 1);
  assert.ok(first.badges.length >= 1);
  assert.deepEqual(data.progress, {});
});
