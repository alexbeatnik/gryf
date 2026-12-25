// Керує апкою через DevTools-протокол і підставляє синтетичну гітару замість мікрофона.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import electron from 'electron';

const here = import.meta.dirname;

const FAKE_GUITAR = `(() => {
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__ctx = this; } };
  window.__clicks = [];
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (t) { if (this.context === window.__ctx && t !== undefined) window.__clicks.push(t); return start.call(this, t); };
  window.AudioContext.prototype.setSinkId = async function (id) { Object.defineProperty(this, 'sinkId', { value: id, configurable: true }); };
  // Вухо: те саме, що йде в навушники.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (window.__ctx && to === window.__ctx.destination) connect.call(this, (window.__ear ??= new AnalyserNode(window.__ctx, { fftSize: 8192 })));
    return connect.call(this, to, ...rest);
  };
  window.__loudness = () => { if (!window.__ear) return 0; const x = new Float32Array(8192); __ear.getFloatTimeDomainData(x); return Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); };
  window.__plug = (label) => { window.__outputs = ['default', 'built'].map((deviceId, i) => ({ kind: 'audiooutput', deviceId, label: (i ? '' : 'Default - ') + label })); navigator.mediaDevices.dispatchEvent(new Event('devicechange')); };
  window.__outputs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - MacBook Air Speakers (Built-in)' }, { kind: 'audiooutput', deviceId: 'built', label: 'MacBook Air Speakers (Built-in)' }, { kind: 'audiooutput', deviceId: 'mtrack-out', label: 'M-Track Solo' }];
  navigator.mediaDevices.enumerateDevices = async () => [
    { kind: 'audioinput', deviceId: 'builtin', label: 'Вбудований мікрофон' },
    ...(window.__noInterface ? [] : [{ kind: 'audioinput', deviceId: 'mtrack', label: 'M-Track Solo' }]),
    ...window.__outputs,
  ];
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    window.__constraints = constraints;
    const out = new MediaStreamAudioDestinationNode(__ctx, { channelCount: 2 });
    window.__input2 = new ChannelMergerNode(__ctx, { numberOfInputs: 2 });
    window.__input2.connect(out);
    window.__stream = out.stream;
    const wanted = constraints.audio.deviceId?.exact ?? 'builtin';
    Object.defineProperty(out.stream.getAudioTracks()[0], 'label', { value: { builtin: 'Вбудований мікрофон', mtrack: 'M-Track Solo' }[wanted] });
    return out.stream;
  };
  // Грає ноту у вхід 2 (правий канал), як гітара в M-Track Solo.
  window.__play = async (midi, at, seconds = 0.5, bend = 0) => {
    const { pluck } = await import('/src/pluck.js');
    const wave = pluck(440 * 2 ** ((midi - 69) / 12), __ctx.sampleRate, seconds, { gain: 0.35 });
    const buffer = __ctx.createBuffer(1, wave.length, __ctx.sampleRate);
    buffer.copyToChannel(wave, 0);
    const node = new AudioBufferSourceNode(__ctx, { buffer });
    const volume = new GainNode(__ctx);
    node.connect(volume).connect(__input2, 0, 1);
    const t = at ?? __ctx.currentTime + 0.02;
    // Повторний удар по струні глушить її попередній звук, як на справжній гітарі.
    // Ноти можуть прийти не по черзі (перша чекає на завантаження модуля), тож шукаємо сусідів за часом:
    // нова глушить ту, що почалася перед нею, а сама замовкає, коли починається наступна.
    const voices = (window.__strings ??= new Map()).get(midi) ?? [];
    const before = voices.filter((v) => v.t < t).at(-1);
    const after = voices.find((v) => v.t > t);
    if (before) before.volume.gain.setTargetAtTime(0, t - 0.004, 0.002);
    if (after) volume.gain.setTargetAtTime(0, after.t - 0.004, 0.002);
    window.__strings.set(midi, [...voices, { t, volume }].sort((x, y) => x.t - y.t).slice(-8));
    if (bend) {
      node.detune.setValueAtTime(0, t + 0.15);
      node.detune.linearRampToValueAtTime(bend * 100, t + 0.4);
    }
    node.start(t);
  };
})()`;

// Панель для manul: він водить апку лише тим, що бачить людина, тож гітару, навушники й «вухо» дає кнопками й текстом.
const TEST_PANEL = `// Скидання — до того, як апка прочитає збережене: інакше вона запише старе назад зі своєї пам'яті.
const wasReset = Boolean(sessionStorage.getItem('gryf-reset'));
if (wasReset) (sessionStorage.removeItem('gryf-reset'), localStorage.clear());
addEventListener('DOMContentLoaded', () => {
  const NAMES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const midiOf = (n) => { const m = /^([A-G]#?)(\\d)$/.exec(n.trim()); return m ? NAMES[m[1]] + 12 * (Number(m[2]) + 1) : null; };
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label', 'Тестова гітара');
  Object.assign(panel.style, { position: 'fixed', left: '8px', bottom: '8px', zIndex: 99, display: 'flex', gap: '6px', alignItems: 'center', padding: '6px', background: 'rgba(0,0,0,.7)', color: '#fff', font: '12px sans-serif', borderRadius: '8px' });
  const add = (el) => (Object.assign(el.style, { font: '12px sans-serif', padding: '3px 6px' }), panel.append(el), el);
  const button = (text, onclick) => Object.assign(add(document.createElement('button')), { type: 'button', textContent: text, onclick });
  const note = Object.assign(add(document.createElement('input')), { value: 'A3' });
  note.setAttribute('aria-label', 'Нота');
  note.style.width = '44px';
  button('Зіграти', () => __play(midiOf(note.value), undefined, 0.6));
  button('Вставити навушники', () => __plug('External Headphones (Built-in)'));
  button('Висмикнути навушники', () => __plug('MacBook Air Speakers (Built-in)'));
  button('Без інтерфейсу', () => { window.__noInterface = true; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); });
  // Сама апка не дає сторінці ні переходити, ні перезавантажуватися, тож перезавантажує запускач тестів.
  button('Скинути все', () => { sessionStorage.setItem('gryf-reset', '1'); history.replaceState(null, '', '/'); window.__gryfReload(''); });
  // Позначка, що сторінку вже перезавантажено після скидання: без неї тест діяв би ще на старій.
  if (wasReset) add(Object.assign(document.createElement('span'), { textContent: 'Скинуто' }));
  // Звичайний span, а не <output>: WAIT FOR у manul не бачить тексту всередині <output>, хоча VERIFY його читає.
  const out = add(document.createElement('span'));
  // Скільки нот на стрічці вже зараховано: так видно поступ і там, де підказок немає (з пам'яті).
  const counted = add(document.createElement('span'));
  // Текст міняємо лише тоді, коли він справді інший.
  setInterval(() => {
    const text = window.__loudness?.() > 0.005 ? 'Вихід: звучить' : 'Вихід: тиша';
    if (out.textContent !== text) out.textContent = text;
    const ok = 'Зараховано: ' + document.querySelectorAll('.note.is-ok').length;
    if (counted.textContent !== ok) counted.textContent = ok;
    // Без грифа внизу стоять кнопки вправи: панель їх накрила б.
    const bottom = document.getElementById('neck')?.hidden && document.body.classList.contains('stage') ? '72px' : '8px';
    if (panel.style.bottom !== bottom) panel.style.bottom = bottom;
  }, 100);
  document.body.append(panel);
});`;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** panel — додати панель для manul; port — сталий порт DevTools, щоб manul знав, куди під'єднатися. */
export async function launch(shotsDir, { panel = false, port = 0, release = '' } = {}) {
  const profile = await mkdtemp(path.join(tmpdir(), 'gryf-e2e-'));
  const child = spawn(electron, [`--remote-debugging-port=${port}`, path.join(here, 'main.js')], {
    env: { ...process.env, GRYF_E2E_PROFILE: profile, GRYF_E2E_RELEASE: release },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  // Якщо запускач упав чи його вбили, апка не має лишатися відкритою без нього.
  const stop = () => child.kill();
  process.once('exit', stop);
  child.once('exit', () => process.off('exit', stop));
  let log = '';
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Апка не запустилась:\n${log}`)), 20000);
    child.stderr.on('data', (d) => {
      log += d;
      const m = /DevTools listening on ws:\/\/([^/]+)/.exec(log);
      if (m) (clearTimeout(timer), resolve(`http://${m[1]}`));
    });
  });

  let target;
  for (let i = 0; i < 100 && !target; i++) {
    target = (await (await fetch(`${base}/json`)).json()).find((t) => t.url.startsWith('gryf://'));
    if (!target) await sleep(100);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  const problems = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) (waiting.get(m.id)(m), waiting.delete(m.id));
    if (m.method === 'Runtime.bindingCalled' && m.params.name === '__gryfReload') send('Page.reload');
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      waiting.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });

  await Promise.all(['Page', 'Runtime', 'Log'].map((d) => send(`${d}.enable`)));
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_GUITAR });
  if (panel) {
    await send('Runtime.addBinding', { name: '__gryfReload' });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: TEST_PANEL });
  }
  await send('Page.reload');
  await sleep(600);

  const page = {
    base,
    problems,
    send,
    async run(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expression, ms = 8000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const value = await page.run(expression);
        if (value) return value;
        await sleep(40);
      }
      throw new Error(`Не дочекався: ${expression}\nНа екрані: ${(await page.text('#screen')).slice(0, 400)}`);
    },
    open: async (hash) => {
      await page.run(`location.hash = ${JSON.stringify(hash)}`);
      await sleep(150);
    },
    setTempo: (bpm) =>
      page.run(`(() => { const i = document.querySelector('.tempo input'); i.value = ${bpm}; i.dispatchEvent(new Event('input')); })()`),
    press: (text) =>
      page.run(`(() => { const b = [...document.querySelectorAll('button, a.button, label')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.hidden); if (!b) throw new Error('Немає кнопки: ' + ${JSON.stringify(text)}); b.click(); })()`),
    /** Зайти на сцену, зупинитися, виставити темп і почати наново: так робить людина. */
    async playAt(bpm, enter = 'Почати', before = null) {
      await page.press(enter);
      await page.until(`document.querySelector('.transport .primary')?.textContent === 'Зупинити'`);
      await page.press('Зупинити');
      await page.setTempo(bpm);
      if (before) await page.press(before);
      await page.run('__clicks.length = 0');
      await page.press('Почати');
    },
    text: (selector) => page.run(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`),
    async shot(name) {
      if (!shotsDir) return;
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(path.join(shotsDir, `${name}.png`), Buffer.from(data, 'base64'));
    },
    /** Які посилання апка відкрила б у браузері. */
    opened: () => readFile(path.join(profile, 'opened.txt'), 'utf8').catch(() => ''),
    async close() {
      ws.close();
      const gone = new Promise((r) => child.once('exit', r));
      child.kill();
      await gone;
      await rm(profile, { recursive: true, force: true });
    },
  };
  return page;
}
