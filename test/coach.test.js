import test from 'node:test';
import assert from 'node:assert/strict';
import { explain } from '../app/src/coach.js';
import { parseBars } from '../app/src/score.js';
import { describePlace, parseNote, placeNote } from '../app/src/theory.js';

const m = (n) => parseNote(n).midi;

test('пальці: по одному на лад, у позиції теж', () => {
  assert.deepEqual(['E4', 'F4', 'F#4', 'G4', 'G#4'].map((n) => placeNote(n).finger), [0, 1, 2, 3, 4]);
  assert.deepEqual(['A4', 'D4', 'Eb4', 'C5'].map((n) => placeNote(n, 5).finger), [1, 3, 4, 4]);
  assert.equal(describePlace(placeNote('G4')), 'безіменний палець, 1 струна, 3 лад');
  assert.equal(describePlace(placeNote('E4')), '1 струна, відкрита');
});
test('палець, указаний вручну', () => {
  const [a, b] = parseBars(['A3@4-4q G3@4-2q rh'], 4);
  assert.deepEqual([a.finger, b.finger, b.position], [4, 2, { string: 4, fret: 5 }]);
});
test('підказки кажуть, що зробити рукою', () => {
  assert.equal(explain(m('E4'), placeNote('G4')), 'Звучить відкрита 1 струна. Притисни сильніше, ближче до поріжка');
  assert.equal(explain(m('F#4'), placeNote('G4')), 'Це 2 лад, а треба 3. Пересунь палець на 1 лад до корпусу');
  assert.equal(explain(m('G4'), placeNote('F4')), 'Це 3 лад, а треба 1. Пересунь палець на 2 лади до голівки');
  assert.equal(explain(m('B3'), placeNote('E4')), 'Схоже на 2 струну, а треба 1');
  assert.equal(explain(m('F4'), placeNote('C4')), 'Схоже на 1 струну, а треба 2');
  assert.equal(explain(m('E2'), placeNote('C4')), 'Звучить відкрита 6 струна, а треба 2');
  assert.equal(explain(m('E4'), placeNote('D4')), 'Звучить відкрита 1 струна, а треба 2');
  assert.equal(explain(m('G4'), placeNote('E4')), 'Струну притиснуто на 3 ладу, а вона має бути відкрита. Забери палець');
  assert.equal(explain(m('C3'), placeNote('C4')), 'Це До (C), але октавою нижче, ніж треба');
  assert.equal(explain(m('A4'), placeNote('C3')), 'Прозвучало Ля (A), треба До (C)');
});
