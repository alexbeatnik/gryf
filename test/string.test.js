import test from 'node:test';
import assert from 'node:assert/strict';
import { renderNote } from '../app/src/string.js';
import { listen } from '../test-support/guitar.js';
import { detectPitch } from '../app/src/dsp.js';

const rms = (x, a, b) => Math.sqrt(x.subarray(a, b).reduce((s, v) => s + v * v, 0) / (b - a));
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const cents = (x, rate, midi) => {
  const p = detectPitch(x.subarray(Math.round(0.4 * rate)), rate, { window: 2048, minLag: Math.floor(rate / 1500), maxLag: Math.ceil(rate / 60) });
  return 1200 * Math.log2(p.freq / (440 * 2 ** ((midi - 69) / 12)));
};

for (const rate of [44100, 48000, 96000]) {
  test(`приклади строять точно й однаково гучні, ${rate / 1000} кГц`, () => {
    for (const body of ['acoustic', 'electric']) {
      for (let midi = 40; midi <= 84; midi += 4) {
        const x = renderNote(midi, rate, body, midi % 3, 1);
        assert.ok(Math.abs(cents(x, rate, midi)) < 1.5, `${body} ${midi}: ${cents(x, rate, midi).toFixed(2)} ц`);
        assert.ok(x.every(Number.isFinite));
        assert.ok(peak(x) < 0.9, `${body} ${midi}: пік ${peak(x)}`);
        assert.ok(Math.abs(20 * Math.log10(rms(x, 0, 0.4 * rate) / 0.18)) < 0.5);
      }
    }
  });
}

test('апка впізнає кожну ноту прикладу', () => {
  for (const body of ['acoustic', 'electric']) {
    for (let midi = 40; midi <= 81; midi++) {
      const x = new Float32Array(48000 * 1.5);
      x.set(renderNote(midi, 48000, body, midi % 3, 1).map((v) => v * 0.5), 0.2 * 48000);
      const heard = listen(x).map((n) => Math.round(n.midi));
      assert.deepEqual(heard, [midi], `${body} ${midi}`);
    }
  }
});

test('струна згасає як справжня: низькі довше, високі швидше, і ніколи не розгойдується', () => {
  const rate = 48000;
  const fall = (midi, body) => {
    const x = renderNote(midi, rate, body, 0, 4);
    return [20 * Math.log10(rms(x, 2 * rate, 2.2 * rate) / rms(x, 0, 0.2 * rate)), rms(x, 3.5 * rate, 3.9 * rate) < rms(x, 1, 0.4 * rate)];
  };
  for (const body of ['acoustic', 'electric']) {
    const [low, lowCalm] = fall(40, body);
    const [high, highCalm] = fall(76, body);
    assert.ok(low > high + 6, `${body}: низька ${low.toFixed(0)} дБ, висока ${high.toFixed(0)} дБ`);
    assert.ok(low < -6 && low > -30, `${body}: низька за 2 с ${low.toFixed(0)} дБ`);
    assert.ok(lowCalm && highCalm);
  }
  assert.ok(fall(45, 'electric')[0] > fall(45, 'acoustic')[0], 'електрогітара тягне довше');
});

test('повтори тієї самої ноти трохи різні', () => {
  const [a, b] = [0, 1].map((v) => renderNote(57, 48000, 'acoustic', v, 1));
  const diff = rms(a.map((v, i) => v - b[i]), 0, 4800);
  assert.ok(diff > 0.02, `різниця ${diff}`);
});
