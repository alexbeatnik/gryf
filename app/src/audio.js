// Звук: вхід з мікрофона чи аудіоінтерфейсу, метроном і програвання прикладів.

import { NoteTracker } from './dsp.js';
import { INTERFACE, Monitor } from './monitor.js';
import { createVoice } from './rig.js';
import { renderNote, VOICES } from './string.js';
import { store } from './store.js';

const MESSAGES = {
  NotAllowedError: 'Система не дала доступ до мікрофона. Дозволь його для апки в налаштуваннях приватності й спробуй ще раз.',
  NotFoundError: 'Не бачу жодного мікрофона чи аудіоінтерфейсу. Підключи пристрій і спробуй ще раз.',
  NotReadableError: 'Пристрій зайнятий іншою програмою. Закрий її й спробуй ще раз.',
};

// Вхід сам по собі рідко запізнюється більше. Решта відкаліброваної затримки — це вихід, про який система змовчала:
// так буває з Bluetooth.
const INPUT_DELAY = 0.05;

/**
 * Події: state, devices, note {time, midi, level, legato, soft}, frame {time, level, pitch},
 * meter {peaks: [к1, к2], channel}
 * Час у подіях — за годинником AudioContext, ще з затримкою; віднімай engine.latency.
 */
export class AudioEngine extends EventTarget {
  constructor() {
    super();
    this.state = 'off'; // off | starting | on | error
    this.error = null;
    this.denied = false;
    this.deviceLabel = null;
    this.channelCount = 1;
    this.ctx = null;
    this.stream = null;
    this.nodes = [];
    this.playing = new Set();
    this.samples = new Map();
    this.voices = new Map();
    this.round = 0;
    this.energy = [0, 0];
    this.channel = 0;
    this.attempt = 0;
    this.monitor = new Monitor();
    this.monitor.refreshOutputs();
    navigator.mediaDevices.addEventListener('devicechange', () => {
      this.monitor.devicesChanged();
      this.#emit('devices');
    });
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #setState(state, error = null) {
    this.state = state;
    this.error = error;
    this.#emit('state');
  }

  async #context() {
    const first = !this.ctx;
    if (first) {
      this.ctx = new AudioContext({ latencyHint: 0 }); // найменший буфер: свою гітару треба чути одразу
      this.worklet = Promise.all([this.ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url)), this.monitor.load(this.ctx)]);
    }
    await this.worklet;
    if (first) await this.monitor.refreshOutputs();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    return this.ctx;
  }

  async devices() {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId));
  }

  /** Збережений вибір, а якщо його немає — аудіоінтерфейс, якщо він підключений. */
  async #chooseDevice() {
    const list = await this.devices();
    const { deviceId, deviceLabel } = store.settings;
    return (
      list.find((d) => d.deviceId === deviceId) ??
      (deviceLabel && list.find((d) => d.label === deviceLabel)) ??
      (!deviceId && list.find((d) => INTERFACE.test(d.label))) ??
      null
    );
  }

  async enable() {
    const attempt = ++this.attempt;
    this.#release();
    this.#setState('starting');
    try {
      const ctx = await this.#context();
      const allowed = await window.desktop.askMicrophone();
      if (!allowed) throw new DOMException('denied', 'NotAllowedError');
      const device = await this.#chooseDevice();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(device?.deviceId ? { deviceId: { exact: device.deviceId } } : {}),
          channelCount: { ideal: 2 },
          echoCancellation: false, // ці три «покращення» для дзвінків псують звук гітари
          noiseSuppression: false,
          autoGainControl: false,
          latency: { ideal: 0 },
        },
      });
      if (attempt !== this.attempt) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      await this.monitor.refreshOutputs();
      if (attempt !== this.attempt) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.#connect(ctx, stream);
      store.set({ autoStart: true });
      this.#setState('on');
      return true;
    } catch (err) {
      if (attempt !== this.attempt) return false;
      this.denied = err.name === 'NotAllowedError';
      this.#setState('error', MESSAGES[err.name] ?? `Не вдалося ввімкнути звук: ${err.message}`);
      return false;
    }
  }

  #connect(ctx, stream) {
    this.stream = stream;
    const [track] = stream.getAudioTracks();
    this.deviceLabel = track.label || 'Мікрофон';
    track.addEventListener('ended', () => {
      if (this.stream !== stream) return;
      this.#release();
      this.#setState('error', `«${this.deviceLabel}» відключився. Перевір кабель і ввімкни звук ще раз.`);
    });

    this.tracker = new NoteTracker(ctx.sampleRate, {
      onNote: (n) => this.#emit('note', n),
      onFrame: (f) => this.#emit('frame', f),
    });
    const source = ctx.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(ctx, 'capture', { channelCountMode: 'max' });
    const silent = new GainNode(ctx, { gain: 0 });
    capture.port.onmessage = ({ data }) => this.#receive(data);
    source.connect(capture).connect(silent).connect(ctx.destination);
    this.nodes = [source, capture, silent];
    this.energy = [0, 0];
    this.channel = 0;
    this.monitor.attach(source, this.deviceLabel, track);
  }

  #receive({ time, channels }) {
    if (channels.length !== this.channelCount) {
      this.channelCount = channels.length;
      this.#emit('devices');
    }
    const peaks = channels.map((c, i) => {
      let peak = 0;
      let sum = 0;
      for (const v of c) {
        sum += v * v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      this.energy[i] = Math.max(this.energy[i] * 0.97, sum / c.length);
      return peak;
    });

    const before = this.channel;
    const choice = store.settings.channel;
    if (channels.length === 1) this.channel = 0;
    else if (choice !== 'auto') this.channel = Number(choice);
    // Гітара може бути в будь-якому з двох входів: слухаємо той, де справді є звук.
    else if (this.energy[1 - this.channel] > this.energy[this.channel] * 6) this.channel = 1 - this.channel;

    if (this.channel !== before) this.monitor.useChannel(this.channel);

    this.#emit('meter', { peaks, channel: this.channel });
    this.tracker.push(channels[this.channel], time);
  }

  #release() {
    this.monitor.detach();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.nodes.forEach((n) => n.disconnect());
    this.nodes = [];
  }

  /** Затримка залежить і від входу, і від виходу, тому калібрування своє для кожної пари. */
  get #route() {
    return `${this.deviceLabel} → ${this.monitor.outputLabel}`;
  }

  /** Скільки минає від запланованого клацання до почутого удару, якщо грати ідеально рівно. */
  get latency() {
    const saved = store.settings.latency[this.#route];
    if (saved !== undefined) return saved;
    return (this.ctx?.outputLatency || 0.02) + (this.ctx?.baseLatency || 0.01) + 0.02;
  }

  get calibrated() {
    return store.settings.latency[this.#route] !== undefined;
  }

  setLatency(seconds) {
    const latency = Math.min(0.6, Math.max(0, seconds));
    store.set({ latency: { ...store.settings.latency, [this.#route]: latency } });
  }

  async prepare() {
    return this.#context();
  }

  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** Час, який людина чує саме зараз: курсор має йти за звуком, а не попереду. */
  get heardNow() {
    return this.now - Math.max(this.ctx?.outputLatency || 0, this.calibrated ? this.latency - INPUT_DELAY : 0);
  }

  #track(node) {
    this.playing.add(node);
    node.addEventListener('ended', () => this.playing.delete(node));
  }

  /** Дзвінке клацання значно вище за гітару, щоб мікрофон не сплутав його з нотою. */
  click(time, accent = false) {
    const osc = new OscillatorNode(this.ctx, { frequency: accent ? 5400 : 4200 });
    const gain = new GainNode(this.ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, time + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.05);
    this.#track(osc);
  }

  /** Грає готовий звук по колу стільки разів, скільки треба. */
  loop(buffer, time, times) {
    const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
    source.connect(this.ctx.destination);
    source.start(time);
    source.stop(time + buffer.duration * times);
    this.#track(source);
  }

  /** Куди йдуть приклади цим голосом: ланцюжок створюється раз і лишається ввімкненим. */
  #voice(name) {
    if (!this.voices.has(name)) {
      const chain = createVoice(this.ctx, VOICES[name]);
      chain.output.connect(this.ctx.destination);
      this.voices.set(name, chain);
    }
    return this.voices.get(name).input;
  }

  /**
   * Нота прикладу. bend — на скільки півтонів підтягнути струну, поки вона звучить.
   * voice: 'acoustic' — акустична гітара, 'blues' — електрогітара через підсилювач.
   */
  pluckAt(time, midi, seconds, bend = 0, voice = 'acoustic', volume = 1) {
    // Три трохи різні удари по черзі й легкі відмінності в силі: так грає людина, а не машина.
    const variant = (this.round = (this.round + 1) % 3);
    const buffer = this.#sample(midi, seconds, bend, voice, variant);
    const source = new AudioBufferSourceNode(this.ctx, { buffer });
    if (bend) {
      source.detune.setValueAtTime(0, time + 0.25);
      source.detune.linearRampToValueAtTime(bend * 100, time + 0.6);
    }
    const level = volume * (0.85 + 0.15 * Math.random());
    const gain = new GainNode(this.ctx, { gain: level });
    gain.gain.setValueAtTime(level, time + Math.max(0.05, seconds - 0.04));
    gain.gain.linearRampToValueAtTime(0, time + seconds);
    source.connect(gain).connect(this.#voice(voice));
    source.start(time);
    source.stop(time + seconds + 0.01);
    this.#track(source);
  }

  /**
   * Порахувати звук нот до того, як призначати їм час: інакше на повільному комп'ютері
   * початок прикладу минув би, поки ноти ще рахуються. notes — [{ midi, seconds }] у порядку гри.
   */
  warm(notes, voice) {
    notes.forEach((n, i) => this.#sample(n.midi, n.seconds, 0, voice, (this.round + i + 1) % 3));
  }

  #sample(midi, seconds, bend, voice, variant) {
    const length = Math.min(4, Math.ceil(seconds + (bend ? 0.6 : 0.1)));
    const key = `${voice}:${midi}:${variant}:${length}`;
    if (!this.samples.has(key)) {
      const wave = renderNote(midi, this.ctx.sampleRate, VOICES[voice].body, variant, length);
      const buffer = this.ctx.createBuffer(1, wave.length, this.ctx.sampleRate);
      buffer.copyToChannel(wave, 0);
      this.samples.set(key, buffer);
    }
    return this.samples.get(key);
  }

  silence() {
    for (const node of this.playing) node.stop();
    this.playing.clear();
  }
}
