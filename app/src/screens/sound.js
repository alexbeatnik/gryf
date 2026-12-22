import { monitorPanel } from '../monitor-panel.js';
import { estimateLatency } from '../score.js';
import { fullName, midiToName } from '../theory.js';
import { h, icon, segmented } from '../ui.js';
import { soundTrouble } from './shared.js';

const CAL_BPM = 80;
const CAL_COUNT_IN = 4;
const CAL_HITS = 10;

export function soundScreen({ engine, store, returnTo }) {
  const trouble = soundTrouble(engine);
  const headphones = monitorPanel(engine);
  const select = h('select', { id: 'device', onchange: pickDevice });
  const channels = h('div');
  const meters = [0, 1].map(() => h('span', { class: 'level-fill' }));
  const meterRows = meters.map((m, i) => h('div', { class: 'meter-row' }, h('span', {}, `Вхід ${i + 1}`), h('span', { class: 'level wide' }, m)));
  const heard = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const clipping = h('p', { class: 'warning', hidden: true }, 'Сигнал перевантажено: прикрути Gain на інтерфейсі або гучність гітари.');
  const power = h('button', { type: 'button', class: 'primary', onclick: () => engine.enable() }, 'Увімкнути гітару');
  const calText = h('p', {});
  const calButton = h('button', { type: 'button', onclick: () => (cal ? endCalibration() : calibrate()) }, 'Калібрувати');
  let cal = null;
  let calTimer = null;
  let clipTimer = null;
  let gone = false;

  async function pickDevice() {
    const option = select.selectedOptions[0];
    store.set({ deviceId: option.value, deviceLabel: option.textContent });
    await engine.enable();
  }

  async function refresh() {
    const on = engine.state === 'on';
    if (cal && !on) endCalibration(); // гітару відключили: чекати на удари нема звідки
    const list = await engine.devices();
    select.replaceChildren(
      ...(list.length ? list : [{ deviceId: '', label: 'Немає пристроїв' }]).map((d) => h('option', { value: d.deviceId }, d.label || 'Мікрофон')),
    );
    const current = list.find((d) => d.label === engine.deviceLabel) ?? list.find((d) => d.deviceId === store.settings.deviceId);
    if (current) select.value = current.deviceId;
    power.hidden = on || engine.state === 'starting';
    const stereo = on && engine.channelCount > 1;
    channels.replaceChildren(
      ...(stereo
        ? [segmented('Гітара у вході', [['auto', 'Авто'], ['0', 'Вхід 1'], ['1', 'Вхід 2']], store.settings.channel, (channel) => store.set({ channel }))]
        : []),
    );
    meterRows[1].hidden = !stereo;
    if (!cal) {
      heard.textContent = on ? 'Зіграй щось: тут з’явиться почута нота' : '';
      heard.dataset.status = '';
      calButton.disabled = !on;
      describeLatency();
    }
  }

  function describeLatency() {
    calText.textContent =
      engine.state !== 'on'
        ? 'Спершу ввімкни гітару.'
        : engine.calibrated
          ? `Враховано затримку ${Math.round(engine.latency * 1000)} мс для «${engine.deviceLabel}».`
          : `Поки що беру приблизну оцінку ${Math.round(engine.latency * 1000)} мс. Відкалібруй перед ритмічними уроками.`;
  }

  async function calibrate() {
    await engine.prepare();
    if (cal || gone) return;
    const beat = 60 / CAL_BPM;
    const startAt = engine.now + 0.3;
    cal = { startAt, beat, diffs: [] };
    for (let i = 0; i < CAL_COUNT_IN + CAL_HITS; i++) engine.click(startAt + i * beat, i < CAL_COUNT_IN);
    calButton.textContent = 'Зупинити';
    calText.textContent = 'Чотири клацання слухай, а далі грай одну струну рівно з кожним із десяти клацань.';
    calTimer = setTimeout(finishCalibration, (0.3 + (CAL_COUNT_IN + CAL_HITS) * beat + 0.4) * 1000);
  }

  function endCalibration() {
    clearTimeout(calTimer);
    engine.silence();
    cal = null;
    calButton.textContent = 'Калібрувати';
    describeLatency();
  }

  function finishCalibration() {
    const found = estimateLatency(cal.diffs);
    endCalibration();
    if (!found) calText.textContent = 'Почула замало нот. Перевір рівень сигналу й спробуй ще раз.';
    else if (!found.steady) calText.textContent = 'Удари вийшли нерівні, тому затримку не визначити. Спробуй ще раз, спокійно й однаково.';
    else {
      engine.setLatency(found.latency);
      describeLatency();
    }
  }

  engine.addEventListener('state', refresh);
  engine.addEventListener('devices', refresh);
  const onMeter = ({ detail }) => {
    detail.peaks.forEach((p, i) => {
      const db = 20 * Math.log10(Math.max(p, 1e-5));
      meters[i].style.transform = `scaleX(${Math.min(1, Math.max(0, (db + 60) / 60))})`;
      meterRows[i].classList.toggle('in-use', i === detail.channel);
    });
    if (detail.peaks[detail.channel] > 0.985) {
      clipping.hidden = false;
      clearTimeout(clipTimer);
      clipTimer = setTimeout(() => (clipping.hidden = true), 3000);
    }
  };
  engine.addEventListener('meter', onMeter);
  refresh();

  return {
    element: h(
      'article',
      { class: 'sound' },
      returnTo && h('a', { class: 'back', href: returnTo }, icon('back'), 'Назад до уроку'),
      h('h1', {}, 'Звук'),
      trouble.element,
      h(
        'section',
        { class: 'sheet panel' },
        h('h2', {}, 'Моя гітара'),
        segmented('Яка в тебе гітара', [['electric', 'Електрогітара'], ['acoustic', 'Акустична']], store.settings.guitar, (guitar) => {
          store.set({ guitar });
          engine.monitor.refreshTone();
        }),
        h('p', { class: 'muted' }, 'Від цього залежать звук прикладів у «Основах», чистий звук у навушниках і поради в уроках.'),
      ),
      h(
        'section',
        { class: 'sheet panel' },
        h('h2', {}, 'Звідки слухати гітару'),
        h('label', { class: 'field', for: 'device' }, 'Пристрій'),
        select,
        channels,
        meterRows,
        clipping,
        heard,
        power,
      ),
      h('section', { class: 'sheet panel' }, h('h2', {}, 'Гітара в навушниках'), headphones.element),
      h(
        'section',
        { class: 'sheet panel' },
        h('h2', {}, 'Точність такту'),
        h('p', {}, 'Звук іде до апки не миттєво. Калібрування вимірює цей час, щоб рівна гра не виглядала як запізнення. Зроби його окремо для кожного пристрою.'),
        calText,
        calButton,
      ),
      h(
        'section',
        { class: 'panel tips' },
        h('h2', {}, 'Як підключити'),
        h('dl', {}, [
          h('dt', {}, 'Мікрофон комп’ютера'),
          h('dd', {}, 'Сядь ближче, грай у тихій кімнаті. Метроном краще слухати в дротових навушниках: Bluetooth додає помітну затримку.'),
          h('dt', {}, 'Електрогітара без кабелю'),
          h('dd', {}, 'Мікрофон почує й електрогітару, якщо тримати її ближче: без підсилювача вона звучить тихо. Ефекти в навушниках тоді звучатимуть не як електрогітара, бо мікрофон чує сам дріт, а не датчики. Справжній звук буде з кабелем через інтерфейс.'),
          h('dt', {}, 'M-Audio M-Track Solo'),
          h('dd', {}, 'Гітарний кабель — у вхід 2, перемикач біля нього в положення Instrument. На гітарі ручку гучності — до кінця. Крути Gain, доки гучні удари заповнюють шкалу майже до кінця, але без попередження про перевантаження. Навушники вмикай в інтерфейс і вибери його вище в полі «Навушники». Перемикач USB/Direct постав на USB: у положенні Direct чути лише гітару напряму, без метронома, гурту й ефектів. На Windows спершу постав драйвер із сайту M-Audio.'),
        ]),
      ),
    ),
    onNote(note) {
      if (cal) {
        const since = note.time - cal.startAt;
        const nearest = Math.round((since - 0.15) / cal.beat);
        const diff = since - nearest * cal.beat;
        if (nearest >= CAL_COUNT_IN && nearest < CAL_COUNT_IN + CAL_HITS && !note.legato) {
          cal.diffs.push(diff);
          heard.textContent = `Почуто ${cal.diffs.length} з ${CAL_HITS}`;
        }
        return undefined;
      }
      heard.textContent = `Чую ${fullName(midiToName(Math.round(note.midi)))}`;
      heard.dataset.status = 'ok';
      return undefined;
    },
    destroy() {
      gone = true;
      clearTimeout(calTimer);
      clearTimeout(clipTimer);
      cal = null;
      engine.removeEventListener('state', refresh);
      engine.removeEventListener('devices', refresh);
      engine.removeEventListener('meter', onMeter);
      trouble.destroy();
      headphones.destroy();
    },
  };
}
