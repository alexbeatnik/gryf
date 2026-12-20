// Обробка гітари по семплах: шумодав, обмежувач і сторож свисту. Чистий код: працює і у ворклеті, і в тестах.

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

/** Тихо прикриває вхід, коли струни мовчать, щоб ефекти не підсилювали шипіння. */
export class Gate {
  constructor(sampleRate) {
    this.fall = Math.exp(-1 / (0.02 * sampleRate));
    this.open = 1 - Math.exp(-1 / (0.001 * sampleRate));
    this.close = 1 - Math.exp(-1 / (0.09 * sampleRate));
    this.hold = Math.round(0.12 * sampleRate);
    this.floorRise = Math.exp(1 / (4 * sampleRate)); // шум тиші росте повільно, падає одразу
    this.level = 0;
    this.floor = 0.004;
    this.warm = Math.round(0.1 * sampleRate); // поки вхід оживає, тишу не міряємо
    this.gain = 0;
    this.left = 0;
  }

  /** depth — до якої гучності прикривати тишу: 1 — не чіпати, 0 — зовсім. */
  process(input, output, depth) {
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      this.level = Math.max(Math.abs(x), this.level * this.fall);
      // Рівень нижче за 0,00001 — це не тиша, а пристрій, який ще нічого не передає.
      // Поки нота звучить, її згасання не вважаємо шумом, інакше тихий хвіст обрізало б.
      const open = this.left > 0;
      if (this.level > 0.00001) {
        if (this.warm > 0) this.warm--;
        else if (!open && this.level < this.floor) this.floor = Math.max(0.00005, this.level);
        else this.floor = Math.min(0.004, this.floor * this.floorRise);
      }
      const threshold = open ? Math.max(0.0005, this.floor * 2) : Math.max(0.0008, this.floor * 4);
      if (this.level > threshold) this.left = this.hold;
      else if (this.left > 0) this.left--;
      const goal = this.left > 0 ? 1 : depth;
      this.gain += (goal - this.gain) * (goal > this.gain ? this.open : this.close);
      output[i] = x * this.gain;
    }
  }
}

/** Жоден семпл не виходить за стелю, і без жодної затримки. */
export class Limiter {
  constructor(sampleRate, ceiling = 0.85) {
    this.ceiling = ceiling;
    this.fall = Math.exp(-1 / (0.12 * sampleRate));
    this.peak = 0;
  }

  process(inputs, outputs) {
    const length = outputs[0].length;
    for (let i = 0; i < length; i++) {
      let top = 0;
      for (const c of inputs) top = Math.max(top, Math.abs(c[i]));
      this.peak = Math.max(top, this.peak * this.fall);
      const gain = this.peak > this.ceiling ? this.ceiling / this.peak : 1;
      for (let c = 0; c < outputs.length; c++) outputs[c][i] = (inputs[c] ?? inputs[0])[i] * gain;
    }
  }
}

/**
 * Свист буває, коли мікрофон чує сам себе з колонок. Струна завжди згасає, а свист стоїть рівно й гучно:
 * саме за цим його й упізнаємо.
 */
export class HowlDetector {
  constructor(sampleRate) {
    this.block = Math.round(sampleRate * 0.05);
    this.needed = 26; // 1,3 секунди
    this.reset();
  }

  /** Скільки рівного звуку ще не свист. Педаль перевантаження теж тримає ноту рівно, тому для кабелю чекаємо довше. */
  set patience(seconds) {
    this.needed = Math.round(seconds * 20);
    this.reset();
  }

  reset() {
    this.sum = 0;
    this.count = 0;
    this.levels = [];
  }

  /** true, щойно впізнано свист. */
  process(input) {
    let howl = false;
    for (let i = 0; i < input.length; i++) {
      this.sum += input[i] * input[i];
      if (++this.count < this.block) continue;
      this.levels.push(db(Math.sqrt(this.sum / this.count)));
      this.sum = 0;
      this.count = 0;
      if (this.levels.length > this.needed) this.levels.shift();
      if (this.levels.length === this.needed && Math.min(...this.levels) > -26 && Math.max(...this.levels) - Math.min(...this.levels) < 1) {
        howl = true;
        this.reset();
      }
    }
    return howl;
  }
}
