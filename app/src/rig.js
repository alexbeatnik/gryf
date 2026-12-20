// Гітарний підсилювач: те, що людина чує в навушниках, коли грає.
// Розпізнавання нот слухає гітару до підсилювача, тому ефекти на оцінку не впливають.

/** drive і space — положення ручок 0…100, echo й chorus — частка ефекту, tone — верхня межа частот. */
export const PRESETS = [
  { id: 'clean', title: 'Чистий', note: 'Гітара як є', drive: 0, space: 0, echo: 0, chorus: 0, tone: 9000 },
  { id: 'hall', title: 'Зала', note: 'Чистий звук у великій кімнаті', drive: 0, space: 45, echo: 0, chorus: 0, tone: 9000 },
  { id: 'blues', title: 'Блюз', note: 'Тепле хрипке перевантаження', drive: 40, space: 18, echo: 0, chorus: 0, tone: 4300 },
  { id: 'rock', title: 'Рок', note: 'Щільний перевантажений звук', drive: 85, space: 12, echo: 0.12, chorus: 0, tone: 4800 },
  { id: 'dream', title: 'Мрія', note: 'Хорус, луна й довгий хвіст', drive: 0, space: 60, echo: 0.35, chorus: 0.5, tone: 7000 },
];
export const presetOf = (id) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** 0…100 -> підсилення: 50 — як є, 100 — +18 дБ для тихого мікрофона. */
export const volumeGain = (v) => 8 * (v / 100) ** 3;

const STEEP = 8;

function shaperCurve() {
  const lean = 0.25; // легка несиметрія, як у лампи: додає парні обертони
  return Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(((i - 2048) / 2048) * STEEP + lean) - Math.tanh(lean));
}

/** Хвіст зали: шум, що згасає й темнішає, свій для кожного вуха. */
function hallTail(ctx, seconds = 2) {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 12345;
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = i / length;
      smooth += ((seed / 1073741823.5 - 1) - smooth) * (0.55 - 0.45 * t);
      data[i] = smooth * Math.exp(-5.5 * t) * Math.min(1, i / (0.004 * ctx.sampleRate));
    }
  }
  return buffer;
}

/** Ланцюжок для прикладів: { input, output }. Акустика — лише обмежувач, електрогітара — через підсилювач. */
export function createVoice(ctx, voice) {
  if (!voice.amp) {
    const limiter = new AudioWorkletNode(ctx, 'rig-output', { outputChannelCount: [2] });
    return { input: limiter, output: limiter };
  }
  const rig = createRig(ctx, { live: false });
  rig.set(voice.amp, true);
  return rig;
}

export const loadRig = (ctx) => ctx.audioWorklet.addModule(new URL('./rig-worklet.js', import.meta.url));

/**
 * Працює і в живому, і в OfflineAudioContext. Повертає { input, output, set(params), onHowl }.
 * live: false — для прикладів: у записі немає шуму, тож шумодав не потрібен.
 */
export function createRig(ctx, { live = true } = {}) {
  const gain = (value = 1) => new GainNode(ctx, { gain: value });
  const filter = (type, frequency, o = {}) => new BiquadFilterNode(ctx, { type, frequency, ...o });

  const input = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  const gate = new AudioWorkletNode(ctx, 'rig-input', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
  const rumble = filter('highpass', 65);
  input.connect(gate).connect(rumble);

  // Два шляхи: чистий напряму, перевантажений через «лампу» й «динамік».
  const clean = gain();
  const dirty = gain(0);
  const pre = gain();
  const tight = filter('highpass', 130);
  const tube = new WaveShaperNode(ctx, { curve: shaperCurve(), oversample: '2x' });
  const speaker = [filter('highpass', 90), filter('peaking', 2300, { gain: 4, Q: 0.8 }), filter('lowpass', 4300), filter('lowpass', 5200)];
  const makeup = gain();
  const amp = gain();
  // Чистий звук електрогітари теж іде через динамік: без нього гітара з кабелю звучить тонко й колюче.
  const direct = gain();
  const cabinet = gain(0);
  const cleanSpeaker = [
    filter('highpass', 80, { Q: 0.7 }),
    filter('peaking', 120, { gain: 2, Q: 0.9 }),
    filter('peaking', 450, { gain: -3, Q: 0.9 }),
    filter('peaking', 2500, { gain: 2.5, Q: 1.2 }),
    filter('lowpass', 5200, { Q: 0.6 }),
    filter('lowpass', 7000, { Q: 0.7 }),
  ];
  rumble.connect(clean);
  clean.connect(direct).connect(amp);
  [clean, ...cleanSpeaker, cabinet].reduce((a, b) => a.connect(b)).connect(amp);
  rumble.connect(dirty).connect(tight).connect(pre).connect(tube);
  [tube, ...speaker, makeup].reduce((a, b) => a.connect(b)).connect(amp);
  const tone = filter('lowpass', 9000);
  amp.connect(tone);

  const dry = gain();
  const master = gain();
  const output = new AudioWorkletNode(ctx, 'rig-output', { outputChannelCount: [2] });
  tone.connect(dry).connect(master).connect(output);

  const chorusDelay = new DelayNode(ctx, { delayTime: 0.016, maxDelayTime: 0.05 });
  const wobble = new OscillatorNode(ctx, { frequency: 0.7 });
  const depth = gain(0.0025);
  const chorus = gain(0);
  wobble.connect(depth).connect(chorusDelay.delayTime);
  wobble.start();
  tone.connect(chorusDelay).connect(chorus).connect(new StereoPannerNode(ctx, { pan: 0.6 })).connect(master);

  const echoDelay = new DelayNode(ctx, { delayTime: 0.36, maxDelayTime: 1 });
  const echoDark = filter('lowpass', 2600);
  const again = gain(0.38);
  const echo = gain(0);
  tone.connect(echoDelay).connect(echoDark).connect(echo).connect(master);
  echoDark.connect(again).connect(echoDelay);

  const hall = new ConvolverNode(ctx, { buffer: hallTail(ctx) });
  const space = gain(0);
  tone.connect(hall).connect(space).connect(master);

  const rig = {
    input,
    output,
    onHowl: null,
    /** Скільки секунд рівного гучного звуку вважати свистом. */
    patience: (seconds) => gate.port.postMessage(seconds),
    /** { preset, drive, space, volume, speaker }; speaker — чистий звук через динамік. Ручки рухаються плавно, без клацань. */
    set({ preset, drive, space: room, volume, speaker = false }, now = false) {
      const p = presetOf(preset);
      const d = drive / 100;
      const boost = 10 ** (d * 1.9); // до +38 дБ
      const move = (param, value) => (now ? param.cancelScheduledValues(0).setValueAtTime(value, ctx.currentTime) : param.setTargetAtTime(value, ctx.currentTime, 0.015));
      move(clean.gain, d > 0 ? 0 : 1);
      move(dirty.gain, d > 0 ? 1 : 0);
      move(direct.gain, speaker ? 0 : 1);
      move(cabinet.gain, speaker ? 0.9 : 0);
      move(pre.gain, boost / STEEP);
      // Перевантаження робить звук гучнішим і щільнішим, тому вирівнюємо гучність.
      move(makeup.gain, (0.3 / Math.tanh(0.3 * boost)) * (1 - 0.5 * d));
      move(tone.frequency, p.tone);
      move(gate.parameters.get('depth'), !live ? 1 : d > 0 ? 0.25 * (1 - d) ** 2 : 0.35);
      move(chorus.gain, p.chorus);
      move(echo.gain, p.echo && p.echo * Math.min(1.5, room / p.space)); // ручка «Відлуння» на нулі прибирає й луну
      move(space.gain, (room / 100) * 0.9);
      move(dry.gain, 1 - 0.25 * (room / 100));
      move(master.gain, volumeGain(volume));
    },
  };
  gate.port.onmessage = () => rig.onHowl?.();
  return rig;
}
