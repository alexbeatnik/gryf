// Проста синтетична струна: замінює живу гітару в тестах. Приклади в апці грає string.js.

/**
 * @param {number} freq
 * @param {number} sampleRate
 * @param {number} seconds
 * @param {{gain?: number, fundamental?: number, noise?: number, random?: () => number}} [o]
 *   fundamental < 1 послаблює основний тон, як бриджевий датчик на басових струнах
 */
export function pluck(freq, sampleRate, seconds, o = {}) {
  const { gain = 0.5, fundamental = 1, noise = 0.25, random = Math.random } = o;
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const harmonics = Math.min(14, Math.floor((sampleRate * 0.45) / freq));
  const stiffness = 0.00006;

  for (let k = 1; k <= harmonics; k++) {
    const amp = (Math.abs(Math.sin(k * Math.PI * 0.19)) / k) * (k === 1 ? fundamental : 1);
    const f = freq * k * Math.sqrt((1 + stiffness * k * k) / (1 + stiffness));
    const step = (2 * Math.PI * f) / sampleRate;
    const decay = Math.exp(-(0.9 + k * 0.75 * Math.sqrt(freq / 200)) / sampleRate);
    let env = amp;
    for (let i = 0; i < out.length; i++) {
      out[i] += env * Math.sin(step * i);
      env *= decay;
    }
  }

  const pick = Math.min(out.length, Math.round(0.006 * sampleRate));
  for (let i = 0; i < pick; i++) out[i] += noise * (random() * 2 - 1) * (1 - i / pick);

  const attack = Math.round(0.0015 * sampleRate);
  const release = Math.min(out.length, Math.round(0.02 * sampleRate));
  for (let i = 0; i < out.length; i++) {
    let g = gain;
    if (i < attack) g *= i / attack;
    const left = out.length - i;
    if (left < release) g *= left / release;
    out[i] *= g;
  }
  return out;
}
