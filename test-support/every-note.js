import test from 'node:test';
import assert from 'node:assert/strict';
import { listen, midi, perform } from './guitar.js';
import { midiToName } from '../app/src/theory.js';

const range = [];
for (let m = midi('E2'); m <= midi('E5'); m++) range.push(midiToName(m));

export function checkEveryNote(label, rate, noteOpts = {}, sceneOpts = {}) {
  test(label, () => {
    const bad = [];
    for (const name of range) {
      const heard = listen(perform([{ name, at: 0.3, dur: 0.9, ...noteOpts }], { rate, ...sceneOpts }), rate);
      const good = heard.length === 1 && Math.abs(heard[0].midi - midi(name)) < 0.12 && Math.abs(heard[0].time - 0.3) < 0.015;
      if (!good) bad.push(`${name}: ${heard.map((h) => `${h.midi.toFixed(2)}@${h.time.toFixed(3)}${h.legato ? 'L' : ''}`).join(' ') || 'тиша'}`);
    }
    assert.deepEqual(bad, []);
  });
}
