// Гітара в навушниках: коли вмикати підсилювач, куди вести звук і коли мовчки вимкнутися.

import { createRig, loadRig, presetOf } from './rig.js';
import { store } from './store.js';

const SPEAKERS = /speaker|динам|колон|display|monitor|hdmi|tv\b/i;
export const INTERFACE = /\b(m-?track|m-?audio|scarlett|focusrite|usb audio|audio interface|guitar)/i;

/**
 * Подія change. Стан: on, notice — чому вимкнулося, risky — чи питаємо про колонки.
 * Вмикається лише там, де це вже дозволили: для тієї самої пари «вхід → вихід».
 */
export class Monitor extends EventTarget {
  constructor() {
    super();
    this.on = false;
    this.notice = '';
    this.risky = false;
    this.outputs = [];
    this.outputLabel = '';
    this.source = null;
    this.rig = null;
  }

  #changed() {
    this.dispatchEvent(new CustomEvent('change'));
  }

  load(ctx) {
    this.ctx = ctx;
    return loadRig(ctx);
  }

  get #cable() {
    return INTERFACE.test(this.inputLabel);
  }

  get #speakers() {
    return !this.#cable && !INTERFACE.test(this.outputLabel) && SPEAKERS.test(this.outputLabel);
  }

  /** Вихід того самого інтерфейсу, куди ввімкнено гітару: найімовірніше, навушники там. */
  get nearbyOutput() {
    return this.#cable ? this.outputs.find((d) => d.label === this.inputLabel && d.label !== this.outputLabel) : undefined;
  }

  get #pair() {
    return `${this.inputLabel} → ${this.outputLabel}`;
  }

  /** Перечитати пристрої виводу й повернути звук на вибраний, якщо він підключений. */
  async refreshOutputs() {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
    const clean = (label) => label.replace(/^(default|communications)\s*-\s*/i, '');
    this.outputs = all.filter((d) => d.deviceId && !['default', 'communications'].includes(d.deviceId)).map((d) => ({ id: d.deviceId, label: clean(d.label) }));
    const { outputId, outputLabel } = store.settings;
    const chosen = this.outputs.find((d) => d.id === outputId) ?? this.outputs.find((d) => outputLabel && d.label === outputLabel);
    this.outputId = chosen?.id ?? '';
    this.outputLabel = chosen?.label ?? clean(all.find((d) => d.deviceId === 'default')?.label ?? all[0]?.label ?? '');
    if (this.ctx && (this.ctx.sinkId ?? '') !== this.outputId) {
      try {
        await this.ctx.setSinkId(this.outputId);
      } catch {
        this.outputId = '';
      }
    }
    this.#changed();
  }

  /** id порожній — куди вирішить система. */
  async chooseOutput(id) {
    const picked = this.outputs.find((d) => d.id === id);
    store.set({ outputId: picked?.id ?? null, outputLabel: picked?.label ?? null });
    this.risky = false;
    const wasOn = this.on;
    const before = this.outputLabel;
    await this.refreshOutputs();
    // Людина сама вибрала інший вихід: лишаємо ввімкненим, хіба що то колонки.
    if (wasOn && this.outputLabel !== before) {
      this.stop();
      this.start();
    }
  }

  /** Гітару ввімкнено: source — вузол із нею. */
  attach(source, inputLabel, track) {
    this.inputLabel = inputLabel;
    this.inputLatency = track.getSettings().latency ?? 0.01;
    this.source = new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 });
    this.picks = [new GainNode(this.ctx, { gain: 1 }), new GainNode(this.ctx, { gain: 0 })];
    source.connect(this.source);
    this.picks.forEach((pick, i) => this.source.connect(pick, i));
    this.#resume();
  }

  /** Де це вже дозволяли, там вмикаємося самі. */
  #resume() {
    if (store.settings.monitor.pair === this.#pair) this.start(true);
    else this.#changed();
  }

  detach() {
    this.stop();
    this.source?.disconnect();
    this.source = null;
  }

  /** Слухаємо той самий вхід, що й розпізнавання. */
  useChannel(channel) {
    this.picks?.forEach((pick, i) => pick.gain.setTargetAtTime(i === channel ? 1 : 0, this.ctx.currentTime, 0.01));
  }

  /** Мікрофон і колонки разом засвистять, тому спершу питаємо. */
  start(sure = false) {
    if (!this.source || this.on) return;
    this.notice = '';
    if (!sure && this.#speakers) {
      this.risky = true;
      this.#changed();
      return;
    }
    if (!this.rig) {
      this.rig = createRig(this.ctx);
      this.rig.onHowl = () => this.turnOff('Почувся свист: мікрофон чує сам себе. Гітару в навушниках вимкнено. Вдягни навушники або відсунь їх від мікрофона.');
    }
    this.risky = false;
    this.on = true;
    this.rig.set(this.#tone, true);
    this.rig.patience(this.#cable ? 4 : 1.3);
    this.picks.forEach((pick) => pick.connect(this.rig.input));
    this.rig.output.connect(this.ctx.destination);
    // Через колонки питаємо щоразу: сьогодні навушники є, а завтра їх забули вдягнути.
    this.#remember(this.#speakers ? null : this.#pair);
    this.#changed();
  }

  /** Людина вимкнула сама: більше не вмикаємо без неї. */
  turnOff(notice = '') {
    this.risky = false;
    this.#remember(null);
    this.stop(notice);
  }

  stop(notice = '') {
    this.notice = notice;
    if (this.on) {
      this.on = false;
      this.picks.forEach((pick) => pick.disconnect());
      this.rig.output.disconnect();
    }
    this.#changed();
  }

  #remember(pair) {
    store.set({ monitor: { ...store.settings.monitor, pair } });
  }

  set(patch) {
    store.set({ monitor: { ...store.settings.monitor, ...patch } });
    this.rig?.set(this.#tone);
    this.#changed();
  }

  /** Ручки плюс те, яка гітара: електрогітарі чистий звук дає динамік підсилювача. */
  get #tone() {
    return { ...store.settings.monitor, speaker: store.settings.guitar === 'electric' };
  }

  /** Людина змінила гітару: перебудувати звук. */
  refreshTone() {
    this.rig?.set(this.#tone);
  }

  choosePreset(id) {
    const { drive, space } = presetOf(id);
    this.set({ preset: id, drive, space });
  }

  /** Висмикнули навушники — звук пішов би в колонки, тож вимикаємося. Повернули — вмикаємося знову. */
  async devicesChanged() {
    const before = this.outputLabel;
    await this.refreshOutputs();
    if (this.outputLabel === before) return;
    if (this.risky) {
      this.risky = false;
      this.start(); // саме навушників і бракувало
    } else if (!this.on) this.#resume();
    else this.stop(`Звук тепер іде в «${this.outputLabel}», тому гітару в навушниках вимкнено. Увімкни ще раз, якщо це навушники.`);
  }

  /** Скільки минає від удару по струні до навушників, у секундах. Приблизно: точно знає лише сам пристрій. */
  get delay() {
    return this.inputLatency + this.ctx.baseLatency + this.ctx.outputLatency;
  }
}
