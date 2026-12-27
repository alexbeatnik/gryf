// npm run e2e [-- --shots папка] [--only слово]: сценарії йдуть паралельно, кожен у своїй копії апки.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { LESSONS, TRACKS } from '../../app/src/lessons.js';
import { lessonNotes, NOTE_PATH } from '../../app/src/note-knowledge.js';
import { applyEvent, emptyProgress, recordNote } from '../../app/src/progress.js';
import { parseBars, swingBeat } from '../../app/src/score.js';
import { isRight, makeQuestion, questionKeys } from '../../app/src/quiz.js';
import { describePosition, parseNote } from '../../app/src/theory.js';
import { WARMUP } from '../../app/src/warmup.js';
import { launch, sleep } from './app.mjs';

const flag = process.argv.indexOf('--shots');
const shots = flag > 0 ? process.argv[flag + 1] : null;
const onlyFlag = process.argv.indexOf('--only');
const only = onlyFlag > 0 ? process.argv[onlyFlag + 1] : '';
if (shots) await mkdir(shots, { recursive: true });

const lesson = (id) => LESSONS.find((l) => l.id === id);
const midi = (n) => parseNote(n).midi;

/** Читає ноту з картинки, як це робить людина: за висотою на стані та знаком. */
const READ_NOTE = `(() => {
  const head = document.querySelector('.big-note .head');
  if (!head || document.querySelector('.big-note').dataset.status === 'ok') return null;
  const step = 30 + (52 + 40 - Number(head.getAttribute('cy'))) / 5 - 7;
  const sharp = document.querySelector('.big-note .accidental') ? '#' : '';
  return 'CDEFGAB'[step % 7] + sharp + Math.floor(step / 7);
})()`;

/** Грає вправу за розкладом клацань. change(item, i) -> { skip, midi, late }. */
async function perform(page, l, bpm, latencyFix = 0, change = () => ({})) {
  await page.until('__clicks.length > 0');
  const first = await page.run('__clicks[0]');
  const beat = 60 / bpm;
  const zero = first + l.beats * beat;
  const notes = parseBars(l.bars, l.beats, l.position).filter((i) => i.kind !== 'rest');
  for (const [i, n] of notes.entries()) {
    const c = change(n, i);
    if (c.skip) continue;
    const at = swingBeat(n.start, l.swing);
    const seconds = (swingBeat(n.start + n.beats, l.swing) - at) * beat * 0.95;
    await page.run(`void __play(${c.midi ?? n.midi ?? midi('A2')}, ${zero + at * beat + latencyFix + (c.late ?? 0)}, ${Math.max(0.12, seconds)})`);
  }
  return (l.bars.length * l.beats + l.beats) * beat * 1000;
}

/** Прогрес, ніби людина займалася вчора: пройдені уроки { id: рівень } і вивчені ноти. Розминка заважала б решті сценаріїв. */
async function seed(page, { lessons = {}, notes = [], warmup = 'off' }) {
  const data = { ...emptyProgress(), settings: { warmup } };
  const now = new Date(Date.now() - 86400000);
  for (const [id, level] of Object.entries(lessons)) applyEvent(data, { lesson: id, mode: 'scored', percent: 91, bpm: lesson(id).bpm ?? null, tried: level, level }, { now, goal: 3 });
  for (const key of notes) for (const clean of [true, true]) recordNote(data, key, clean, now);
  await page.run(`localStorage.setItem('gryf.v2', ${JSON.stringify(JSON.stringify(data))})`);
  await page.send('Page.reload');
  await page.until(`document.querySelector('.daily-tasks')`);
}

/** Читає ноти зі стану й грає їх, доки тренажер не закінчить. Повертає, що питали. */
async function readNotes(page) {
  const asked = [];
  await page.until(`document.querySelector('.big-note')`);
  for (let i = 0; i < 40; i++) {
    const name = await page.until(`!document.querySelector('.big-note') ? 'кінець' : ${READ_NOTE}`);
    if (name === 'кінець') return asked;
    asked.push(name);
    await page.run(`void __play(${midi(name)}, undefined, 0.3)`);
    await page.until(`document.querySelector('.big-note')?.dataset.status !== ''`);
    await page.until(`document.querySelector('.big-note')?.dataset.status !== 'ok'`);
  }
  throw new Error(`Тренажер не закінчується: ${asked}`);
}

/**
 * На скільки мілісекунд картинка відстає від клацання, яке людина чує. Дивиться на неї, як людина: де лінія, а де перша нота.
 * edge — що має торкнутися лінії, line — сама лінія. Нуль — торкаються точно разом зі звуком.
 */
const lag = (page, zero, beat, edge, line) =>
  page.run(`(async () => {
    const seen = [];
    while (__ctx.currentTime < ${zero + 3 * beat}) {
      await new Promise(requestAnimationFrame);
      const heard = __ctx.currentTime - __ctx.outputLatency - ${zero};
      if (heard < ${beat / 4}) continue;
      const [first, second] = [...document.querySelectorAll('${edge}')].map((el) => el.getBoundingClientRect().left);
      const at = document.querySelector('${line}').getBoundingClientRect();
      seen.push(((first - (at.left + at.right) / 2) / (second - first) + heard / ${beat}) * ${beat * 1000});
    }
    return seen.sort((a, b) => a - b)[seen.length >> 1];
  })()`);

const NOTICE = '.badge-notice-card';

/** Перебирає Мі мінор у знайомстві й чекає на сповіщення про бейдж. */
async function playChord(page) {
  await page.until(`document.querySelector('.input').dataset.state === 'on' && document.querySelector('.targets .now')`);
  for (const [i, name] of ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'].entries()) {
    await page.run(`void __play(${midi(name)}, undefined, 0.3)`);
    await page.until(`document.querySelectorAll('.targets .done').length === ${i + 1}`);
  }
  await page.until(`document.querySelector('${NOTICE}')`);
  await sleep(350); // анімація появи
}

/** Сповіщення лежить на грифі й не заходить на підсумок із кнопками — у звичайному вікні й у найменшому. */
async function noticeClear(page, shot = null) {
  const places = `(() => {
    const n = document.querySelector('${NOTICE}').getBoundingClientRect();
    const neck = document.querySelector('#neck').getBoundingClientRect();
    const covers = [...document.querySelectorAll('.result, .guide, .page-head')].some((el) => n.top < neck.top && el.getBoundingClientRect().bottom > n.top);
    return { covers, inside: n.left >= 0 && n.right <= innerWidth && n.bottom <= innerHeight };
  })()`;
  assert.deepEqual(await page.run(places), { covers: false, inside: true });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 880, height: 632, deviceScaleFactor: 1, mobile: false });
  await sleep(100);
  if (shot) await page.shot(shot);
  assert.deepEqual(await page.run(places), { covers: false, inside: true }, 'у малому вікні');
  await page.send('Emulation.clearDeviceMetricsOverride');
}

function library(page) {
  const visible = () => page.run(`[...document.querySelectorAll('.chapter:not([hidden]) li:not([hidden]) .card strong')].map((card) => card.textContent)`);
  const search = (value) => page.run(`(() => { const input = document.querySelector('#lesson-search'); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input')); })()`);
  return { visible, search };
}

const scenarios = {
  async 'екрани малюються'(page) {
    const theme = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
    await theme('light');
    await page.shot('home');
    assert.match(await page.text('#screen'), /Відкриті струни/);
    await page.open('#/blues');
    assert.match(await page.text('#screen'), /Нерівні вісімки/);
    await page.shot('home-blues');
    await theme('dark');
    await page.shot('dark-home');
    await page.open('#/lesson/ode');
    await page.shot('dark-ode');
    await theme('light');
    for (const l of LESSONS) {
      await page.open(`#/lesson/${l.id}`);
      assert.equal(await page.text('h1'), l.steps?.[0].title ?? l.title);
      assert.equal(await page.run(`[...document.querySelectorAll('svg text')].some((t) => /NaN|undefined|object/.test(t.textContent))`), false, l.id);
      if (['first-riff', 'open-em', 'change-em-am', 'pulse', 'open-strings', 'ode', 'spider', 'shchedryk', 'rests', 'f-sharp', 'blues-offbeat', 'blues-boogie', 'blues-box-high', 'blues-note', 'blues-head', 'blues-turnaround', 'bend-full', 'jam-changes'].includes(l.id)) await page.shot(`lesson-${l.id}`);
    }
  },

  async 'картки, гриф і уроки радять ті самі пальці'(page) {
    for (const l of LESSONS.filter((x) => x.kind === 'melody' || x.kind === 'notes' || (x.kind === 'quiz' && x.pool))) {
      await page.open(`#/lesson/${l.id}`);
      const fingers = (q) => page.run(`[...document.querySelectorAll('${q}')].map((e) => /\\bf(?:ill-f)?([0-4])\\b/.exec(e.getAttribute('class'))?.[1] ?? '0').sort().join('')`);
      assert.equal(await fingers('.note-card .finger-tag'), await fingers('.fretboard .spot.pattern'), `картки й гриф радять різні пальці: ${l.id}`);
      const inside = await page.run(`[...document.querySelectorAll('.mini-neck circle')].every((c) => Number(c.getAttribute('cx')) <= 158)`);
      assert.equal(inside, true, `нота за межами маленького грифа: ${l.id}`);
    }
  },

  async 'пошук уроків і фільтр прогресу'(page) {
    const { visible, search } = library(page);
    await page.press('Пройдені');
    assert.deepEqual(await visible(), []);
    assert.equal(await page.run('document.querySelector(".library-empty").hidden'), false);
    await page.press('Скинути фільтри');
    await page.open('#/lesson/zero-guitar');
    await page.press('Далі');
    await page.press('Далі');
    await page.press('Далі');
    await page.press('Далі');
    await page.press('Пропустити без заліку');
    await page.until(`location.hash === '#/lesson/zero-right'`);
    await page.open('#/');
    assert.match(await page.text('.course-total'), /Пройдено 0 з/);
    assert.equal(await page.text('.goal-status strong'), '0');
    await page.open('#/lesson/zero-guitar');
    await page.press('Увімкнути гітару');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    for (const [i, name] of ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].entries()) {
      await page.run(`void __play(${midi(name)}, undefined, 0.3)`);
      await page.until(`document.querySelectorAll('.targets .done').length === ${i + 1}`);
      await sleep(250);
    }
    await page.open('#/');
    await page.press('Пройдені');
    assert.deepEqual(await visible(), ['Перша зустріч']);
    await page.press('До проходження');
    assert.ok(!(await visible()).includes('Перша зустріч'));
    await search('  ГОЛОВНИЙ щедрик  ');
    assert.deepEqual(await visible(), ['Щедрик: головний мотив']);
    await page.run('document.querySelector(".chapter:not([hidden]) li:not([hidden]) .card").click()');
    await page.until('document.querySelector(".lesson-head h1")?.textContent.includes("Щедрик")');
    await page.run(`document.querySelector('#top nav a[href="#/sound"]').click()`);
    await page.until('document.querySelector(".sound .back")');
    await page.run('document.querySelector(".sound .back").click()');
    await page.until('document.querySelector(".lesson-head h1")?.textContent.includes("Щедрик")');
    await page.open('#/');
    assert.deepEqual(await visible(), ['Щедрик: головний мотив']);
    await page.open('#/blues');
    assert.equal((await visible()).length, TRACKS.find((t) => t.id === 'blues').lessons.length);
  },

  async 'добір мелодій за розділом, довжиною й іншою назвою'(page) {
    await page.open('#/songs');
    const { visible, search } = library(page);
    await page.run(`(() => { const select = document.querySelector('.song-tools select'); select.value = 'Українські пісні'; select.dispatchEvent(new Event('change')); })()`);
    assert.equal((await visible()).length, 5);
    await page.run(`document.querySelector('.library').scrollIntoView()`);
    await page.shot('songs');
    await page.press('До 8 тактів включно');
    assert.deepEqual(await visible(), ['Ой на горі та й женці жнуть', 'Засвистали козаченьки', 'Ой Морозе, Морозенку']);
    await search('ГЕЙ на горі');
    assert.deepEqual(await visible(), ['Ой на горі та й женці жнуть']);
    const meta = '.chapter:not([hidden]) li:not([hidden]) .card-meta';
    assert.equal(await page.text(meta), '8 тактів · 80 BPM');
    await page.press('Середній');
    assert.equal(await page.text(meta), '8 тактів · 96 BPM');
    await page.press('Базовий');
    await page.run(`document.querySelector('.chapter:not([hidden]) li:not([hidden]) a').click()`);
    await page.until(`document.querySelector('.lesson-head h1')?.textContent.includes('женці')`);
    await page.open('#/songs');
    assert.deepEqual(await visible(), ['Ой на горі та й женці жнуть']);
    await search('місячна');
    assert.deepEqual(await visible(), []);
    await page.press('Скинути фільтри');
    assert.equal((await visible()).length, TRACKS.find((t) => t.id === 'songs').lessons.length);
    await search('Fur Elise');
    assert.deepEqual(await visible(), ['До Елізи']);
    await search('Frere Jacques');
    assert.deepEqual(await visible(), ['Frère Jacques']);
    await page.press('Скинути');
    assert.equal(await page.run(`document.querySelector('#lesson-search').value`), '');
    await page.open('#/');
    assert.equal(await page.run(`document.querySelector('.song-tools') === null`), true);
  },

  async 'збереження кроку й прослуховування ноти без мікрофона'(page) {
    await page.open('#/lesson/zero-guitar');
    await page.press('Далі');
    assert.match(await page.text('.guide-context'), /Крок 2 з 5/);
    await page.open('#/');
    assert.equal(await page.text('.hero .button'), 'Продовжити');
    await page.send('Page.reload');
    await page.until(`document.querySelector('.hero .button')?.textContent === 'Продовжити'`);
    await page.press('Продовжити');
    await page.until(`document.querySelector('.guide-context')?.textContent.includes('Крок 2 з 5')`);
    await page.shot('guide-resume');

    const escape = `new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })`;
    await page.run(`(() => { const menu = document.querySelector('.monitor-menu'); menu.open = true; menu.querySelector('summary').dispatchEvent(${escape}); })()`);
    assert.equal(await page.run(`document.querySelector('.monitor-menu').open`), false);
    assert.equal(await page.run(`location.hash`), '#/lesson/zero-guitar');
    await page.run(`document.querySelector('main').dispatchEvent(${escape})`);
    await page.until(`location.hash === '#/' && document.querySelector('.hero')`);

    await page.open('#/lesson/open-strings');
    await page.run(`document.querySelector('.note-preview').click()`);
    await page.until(`__loudness() > 0.01`);
    assert.equal(await page.run(`document.querySelector('.input').dataset.state`), 'off');
    assert.equal(await page.run(`typeof window.__constraints`), 'undefined');
  },

  async 'акорди, зразок, перевірка струн і денна ціль'(page) {
    await page.until(`document.querySelector('.goal-heading select')`);
    await page.run(`(() => { const goal = document.querySelector('.goal-heading select'); goal.value = '2'; goal.dispatchEvent(new Event('change')); })()`);
    await page.open('#/lesson/open-em');
    await page.press('Увімкнути гітару');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    await page.press('Послухати приклад');
    await page.until('__loudness() > 0.01');
    await page.run(`void __play(${midi('E2')}, undefined, 0.3)`);
    await sleep(500);
    assert.equal(await page.run(`document.querySelectorAll('.targets .done').length`), 0);
    await page.until(`document.querySelector('.feedback').textContent.includes('6 струна')`);
    for (const [name, strings, fingers] of [['Em', ['E2','B2','E3','G3','B3','E4'], 2], ['Am', ['A2','E3','A3','C4','E4'], 3]]) {
      await page.until(`document.querySelector('h1')?.textContent.endsWith('${name}')`);
      assert.equal(await page.run(`document.querySelectorAll('.finger.down').length`), fingers);
      await page.shot('chord-' + name);
      for (const [i, note] of strings.entries()) {
        await page.run(`void __play(${midi(note)}, undefined, 0.3)`);
        await page.until(`document.querySelectorAll('.targets .done').length === ${i + 1}`);
        await sleep(260);
      }
      if (name === 'Em') await page.press('Далі: Ля мінор · Am');
    }
    assert.match(await page.text('.practice-feedback'), /Ціль на сьогодні виконано/);
    await page.open('#/');
    assert.equal(await page.text('.goal-status strong'), '2');
    assert.equal(await page.run(`document.querySelector('.goal-heading select').value`), '2');
    await page.shot('goal-done');
  },

  async 'перший риф, робота над тактом і повернення до вправи'(page) {
    await page.open('#/lesson/first-riff');
    await page.setTempo(100);
    await page.press('Вчити у своєму темпі');
    const play = async (name) => {
      await page.run(`void __play(${midi(name)}, undefined, 0.26)`);
      await sleep(330);
    };
    await page.until(`document.querySelector('.ribbon')`);
    for (const name of ['E4','E4','G4','E4','F4','E4','G4','E4']) await play(name);
    await page.until(`document.querySelector('.score-number')`);
    assert.equal(await page.text('.score-number'), '86 %');
    await page.shot('riff-feedback');
    await page.press('Розібрати такт 2');
    await page.until(`document.querySelector('.streak').textContent === 'З підказкою: такт 2'`);
    for (const name of ['E4','G4','E4']) await play(name);
    await page.until(`document.querySelector('.overlay:not([hidden]) h2')?.textContent.includes('Такт 2')`);
    await page.press('Уся вправа');
    await page.until(`document.querySelector('.feedback').textContent.includes('Мі')`);
    await page.open('#/');
    assert.equal(await page.text('.goal-status strong'), '1');
    assert.match(await page.text('.course-total'), /Пройдено 0 з/);
    await page.open('#/lesson/first-riff');
    assert.equal(await page.run(`document.querySelector('.tempo input').value`), '100');
    await page.press('Грати з метрономом');
    await page.until(`document.querySelector('.score-number')`, 11000);
    await page.open('#/');
    assert.equal(await page.text('.goal-status strong'), '1');
  },

  async 'гра з пам’яті наступного дня'(page) {
    await seed(page, { lessons: { 'first-riff': 1 } });
    await page.open('#/lesson/first-riff');
    await page.press('Зіграти з пам’яті');
    await page.until(`document.querySelector('.canvas.recall')`);
    assert.equal(await page.run(`getComputedStyle(document.querySelector('.block')).visibility`), 'hidden');
    assert.equal(await page.run(`document.querySelector('.hand').classList.contains('shown')`), false);
    for (const name of ['E4', 'E4', 'G4', 'E4', 'E4', 'G4', 'E4']) {
      await page.run(`void __play(${midi(name)}, undefined, 0.26)`);
      await sleep(330);
    }
    await page.until(`document.querySelector('.score-number')`);
    assert.match(await page.text('.result'), /Уся мелодія з пам’яті/);
    await page.open('#/');
    assert.match(await page.text('.card[href="#/lesson/first-riff/1"]'), /91 % · 56 BPM/);
  },

  async 'малий екран'(page) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 880, height: 632, deviceScaleFactor: 1, mobile: false });
    for (const hash of [...TRACKS.map((t) => t.href), '#/tuner', '#/sound', '#/notes', '#/badges', '#/warmup', '#/lesson/ode/notes', ...LESSONS.map((l) => `#/lesson/${l.id}`)]) {
      await page.open(hash);
      assert.equal(await page.run('document.documentElement.scrollWidth <= innerWidth'), true, `горизонтальна прокрутка: ${hash}`);
    }
    await page.open('#/lesson/ode');
    await page.shot('small-ode');
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.ribbon')`);
    await sleep(300);
    await page.shot('small-stage');
    const fits = await page.run(`['.hud', '.ribbon', '.transport', '.fretboard'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [s, b.top >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1 && b.height > 40]; }).filter(([, ok]) => !ok)`);
    assert.deepEqual(fits, [], 'не вміщається на малому екрані');
  },

  async 'гами, інтервали й соло під гурт'(page) {
    await page.open('#/scales');
    await page.shot('scales');
    assert.equal(await page.run('document.querySelectorAll(".card").length'), 18);
    await page.open('#/lesson/scale-am-harmonic');
    await page.shot('scale-harmonic');
    assert.deepEqual(await page.run('[...document.querySelectorAll(".scale-step")].map(s => s.textContent)'), ['тон', '½ тону', 'тон', 'тон', '½ тону', '1½ тону', '½ тону']);
    assert.equal(await page.run('document.querySelectorAll(".spot.pattern.strong").length'), 2);
    await page.press('Соль♯');
    await page.until('__loudness() > 0.01');
    assert.match(await page.text('.scale-map p'), /Соль♯.*вказівний/);
    assert.equal(await page.run('document.querySelector(".input").dataset.state'), 'off');
    await page.open('#/lesson/scale-a-blues');
    await page.shot('scale-blues');
    await page.press('Мі♭');
    assert.match(await page.text('.scale-map p'), /Мі♭.*середній/);
    await page.open('#/lesson/scale-solo');
    await page.press('Послухати з гуртом');
    await page.until('document.querySelector(".ribbon") && __loudness() > 0.01');
    await page.open('#/lesson/scale-em-pent');
    await page.playAt(90, 'Грати з метрономом');
    const length = await perform(page, lesson('scale-em-pent'), 90, 0.04);
    await page.until('document.querySelector(".score-number")', length + 5000);
    assert.equal(await page.text('.score-number'), '100 %', await page.text('.counts'));
    assert.match(await page.text('.result'), /Склади риф/);
    assert.match(await page.text('.result h2'), /Базовий рівень пройдено/);
    assert.equal(await page.run('document.querySelector(".result .row .primary").hash'), '#/lesson/scale-c');
    assert.equal(await page.run('document.querySelector(".result .notes-gate a").hash'), '#/lesson/scale-em-pent/notes');
    await page.shot('scale-result');
  },

  async 'нові стилі: програми, гурт і підказки'(page) {
    const demos = ['rock-power-shape', 'metal-gallop', 'funk-call', 'reggae-space', 'fingerstyle-waltz', 'jazz-two-five-one'];
    for (const [i, track] of TRACKS.filter((t) => !['basics', 'silent', 'scales', 'songs', 'classic', 'blues'].includes(t.id)).entries()) {
      await page.run(`document.querySelector('.tracks a[href="${track.href}"]').click()`);
      await page.until(`document.querySelector('.tracks a[aria-current="page"]').hash === ${JSON.stringify(track.href)}`);
      assert.equal(await page.run('document.querySelectorAll(".card").length'), track.lessons.length, track.title);
      await page.run(`document.querySelector('.card[href="#/lesson/${demos[i]}"]').click()`);
      await page.until(`document.querySelector('.lesson-head .back')?.hash === ${JSON.stringify(track.href)}`);
      await page.press('Послухати з гуртом');
      await page.until('document.querySelector(".ribbon") && __loudness() > 0.01');
      if (track.id === 'fingerstyle') {
        assert.ok(await page.run(`[...document.querySelectorAll('.stroke-finger')].some((mark) => mark.textContent === 'p')`));
      } else if (track.id === 'metal') {
        assert.ok(await page.run('document.querySelector(".ribbon").querySelectorAll(".beam").length >= 16'));
      } else if (track.id === 'jazz') {
        assert.equal(await page.run('document.querySelector(".swing-mark").textContent'), 'Свінг');
      }
      await page.open(track.href);
    }
    const l = lesson('metal-sixteenths');
    await page.open(`#/lesson/${l.id}`);
    await page.playAt(60);
    const length = await perform(page, l, 60, 0.04);
    await page.until('document.querySelector(".score-number")', length + 2000);
    assert.equal(await page.text('.score-number'), '100 %');
    await page.open('#/metal');
    assert.match(await page.text('.course-total'), new RegExp(`1\\s*з ${TRACKS.find((t) => t.id === 'metal').lessons.length}`));
  },

  async 'тюнер і вибір входу'(page) {
    await page.open('#/tuner');
    await page.press('Увімкнути гітару');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    const asked = await page.run('__constraints.audio');
    assert.deepEqual([asked.deviceId?.exact, asked.echoCancellation, asked.noiseSuppression, asked.autoGainControl], ['mtrack', false, false, false]);
    await page.run(`void __play(${midi('A2') - 0.2}, undefined, 1.5)`);
    await sleep(900);
    assert.match(await page.text('.tuner-note'), /Ля \(A\)/);
    assert.match(await page.text('.tuner .feedback'), /Нижче на (19|20|21) центів — підтягни/);
    await page.shot('tuner');
    await sleep(900);
    await page.run(`void __play(${midi('E4')}, undefined, 1.5)`);
    await page.until(`document.querySelector('.tuner .feedback').innerText === 'Настроєно'`);
    await page.until(`document.querySelector('.tuner-count').textContent === 'Підтверджено 1 з 6 струн'`);
    await page.run(`document.querySelectorAll('.string-buttons button')[2].click()`);
    assert.equal(await page.text('.tuner-note'), 'Ля (A)');
    assert.equal(await page.run(`document.querySelector('.string-buttons button').getAttribute('aria-pressed')`), 'false');
    await page.press('Автовибір');
    assert.equal(await page.run(`document.querySelector('.string-buttons button').getAttribute('aria-pressed')`), 'true');
    await page.open('#/sound');
    await page.run(`void __play(${midi('G3')}, undefined, 1.5)`);
    await page.until(`/Чую Соль \\(G\\)/.test(document.querySelector('.sound .feedback').innerText)`);
    assert.equal(await page.run(`document.querySelectorAll('.meter-row')[1].classList.contains('in-use')`), true, 'має слухати вхід 2');
    await page.shot('sound');
    await page.run(`__stream.getTracks()[0].dispatchEvent(new Event('ended'))`);
    assert.match(await page.text('.trouble'), /відключився/);
    assert.match(await page.text('.input'), /Немає звуку/);
    await page.press('Спробувати ще раз');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
  },

  async 'читання нот з однією помилкою'(page) {
    await page.open('#/lesson/f-sharp');
    let missed;
    await page.press('Почати');
    for (let i = 0; i < 12; i++) {
      const name = await page.until(READ_NOTE);
      if (i === 3) {
        missed = name;
        await page.run(`void __play(${midi(name) + 2}, undefined, 0.4)`);
        await page.until(`document.querySelector('.big-note')?.dataset.status === 'bad'`);
        assert.match(await page.text('.feedback'), /лад|струн|Прозвучало/);
        assert.equal(await page.run(`document.querySelector('.hand').classList.contains('shown')`), true, 'рука має підказати');
        await page.shot('notes-wrong');
        await sleep(400);
      }
      await page.run(`void __play(${midi(name)}, undefined, 0.4)`);
      await page.until(`document.querySelector('.big-note')?.dataset.status === 'ok'`);
      if (i === 5) await page.shot('notes-right');
      await page.until(`document.querySelector('.big-note')?.dataset.status !== 'ok'`);
    }
    await page.until(`document.querySelector('.score-number')`);
    assert.equal(await page.text('.score-number'), '92 %');
    await page.shot('notes-result');
    await page.press('Повторити складні ноти');
    for (let i = 0; i < 4; i++) {
      assert.equal(await page.until(READ_NOTE), missed);
      await page.run(`void __play(${midi(missed)}, undefined, 0.4)`);
      await page.until(`document.querySelector('.big-note')?.dataset.status === 'ok'`);
      await page.until(`document.querySelector('.big-note')?.dataset.status !== 'ok'`);
    }
    assert.match(await page.text('.result'), /4 з 4/);
    await page.open('#/');
    assert.equal(await page.text('.goal-status strong'), '1');
    assert.match(await page.text('.card[href="#/lesson/f-sharp/1"]'), /92 %/);
  },

  async 'з нуля: струни, пальці, пояснення помилок'(page) {
    const play = (name) => page.run(`void __play(${midi(name)}, undefined, 0.4)`);
    const done = (n) => page.until(`document.querySelectorAll('.targets .done').length === ${n}`);
    const down = () => page.run(`[...document.querySelectorAll('.finger.down .finger-number')].map((t) => t.textContent).join()`);
    const answer = (text) => page.until(`document.querySelector('.feedback').innerText.includes(${JSON.stringify(text)})`);

    await page.open('#/lesson/zero-guitar');
    await page.press('Далі'); // електрогітара: є ще крок про датчики й ручки
    await page.press('Далі');
    await page.press('Далі');
    await page.press('Відкрити тюнер');
    await page.until(`document.querySelector('.tuner')`);
    await page.press('Увімкнути гітару');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    await page.run(`document.querySelector('.back').click()`);
    await page.until(`document.querySelector('h1').innerText === 'Спершу настрой'`);
    await page.press('Далі');
    for (const [i, name] of ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].entries()) {
      if (i === 2) {
        await play('G3');
        await answer('Схоже на 3 струну, а треба 4');
      }
      await sleep(350);
      await play(name);
      await done(i + 1);
    }
    await page.press('Далі: Права рука');
    await page.until(`document.querySelector('h1').innerText === 'Медіатор'`);

    await page.open('#/lesson/zero-left');
    await page.press('Далі');
    await page.press('Далі');
    for (const [i, name] of ['F4', 'F#4', 'G4', 'G#4'].entries()) {
      assert.equal(await down(), String(i + 1));
      if (i === 2) {
        await sleep(350);
        await play('F#4');
        await answer('Пересунь палець на 1 лад до корпусу');
        await page.shot('zero-wrong');
        await sleep(350);
        await play('E4');
        await answer('Притисни сильніше');
      }
      await sleep(350);
      await play(name);
      await done(i + 1);
    }
    await page.shot('zero-done');
    await page.press('Далі: Мі, Фа, Соль');
    await page.open('#/');
    assert.match(await page.text('.course-total'), new RegExp(`2\\s*з ${TRACKS[0].lessons.length}`));
    assert.equal(await page.run(`document.querySelectorAll('.week .on').length`), 1);
    await page.shot('home-progress');
  },

  async 'гітара в навушниках: вмикання, колонки, висмикнуті навушники'(page) {
    const on = () => page.run(`document.querySelector('.monitor-menu').classList.contains('is-on')`);
    const loud = async () => {
      await page.run(`void __play(${midi('A3')}, undefined, 0.8)`);
      await sleep(450);
      return page.run('__loudness()');
    };
    const flip = () => page.run(`document.querySelector('.monitor-menu input[role=switch]').click()`);

    await page.run('__noInterface = true');
    await page.run(`document.querySelector('.monitor-menu summary').click()`);
    await page.shot('monitor-off');
    await flip();
    await page.until(`/засвистить/.test(document.querySelector('.monitor-message').innerText)`);
    assert.equal(await on(), false, 'у колонки без дозволу не граємо');
    assert.equal(await page.run(`document.querySelector('.monitor-menu input[role=switch]').checked`), false);
    await page.shot('monitor-risky');
    assert.ok((await loud()) < 1e-4, 'поки не дозволено — тиша');

    await page.run(`__plug('External Headphones (Built-in)')`);
    await page.until(`document.querySelector('.monitor-menu .monitor-message').innerText === ''`);
    await page.until(`document.querySelector('.monitor-menu').classList.contains('is-on')`);
    const clean = await loud();
    assert.ok(clean > 0.01, `гітари не чути: ${clean}`);
    await sleep(900);
    await page.press('Рок');
    await page.shot('monitor-rock');
    assert.ok((await loud()) > 0.01);
    assert.match(await page.text('.monitor-menu .monitor > .muted'), /Затримка близько \d+ мс/);

    await page.run(`__plug('MacBook Air Speakers (Built-in)')`);
    await page.until(`!document.querySelector('.monitor-menu').classList.contains('is-on')`);
    assert.match(await page.text('.monitor-menu .monitor-message'), /Speakers/);
    await sleep(700);
    assert.ok((await loud()) < 1e-4, 'навушники висмикнуто — тиша');
    await page.run(`__plug('External Headphones (Built-in)')`);
    await page.until(`document.querySelector('.monitor-menu').classList.contains('is-on')`);

    // Рок у навушниках не заважає розпізнаванню.
    await page.open('#/lesson/three-notes');
    await page.press('Вчити у своєму темпі');
    for (const [i, n] of parseBars(lesson('three-notes').bars, 4).slice(0, 8).entries()) {
      await page.until(`document.querySelectorAll('.note.is-ok').length === ${i}`);
      await page.run(`void __play(${n.midi}, undefined, 0.3)`);
      await sleep(220);
    }
    await page.until(`document.querySelectorAll('.note.is-ok').length === 8`);
    await page.run(`document.querySelector('.monitor-menu').open = true`);
    await page.shot('monitor-stage');
    await page.send('Page.reload');
    await page.until(`document.querySelector('.input')?.dataset.state === 'on'`);
    await page.open('#/sound');
    assert.equal(await page.run(`document.querySelector('.panel .presets [aria-pressed=true]').innerText`), 'Рок', 'звук має запам’ятатися');
    // Гітара в інтерфейсі, а звук іде в комп'ютер: підказуємо вихід інтерфейсу.
    await page.run(`document.querySelector('.panel .nearby').click()`);
    await page.until(`document.querySelector('.panel .monitor select').value === 'mtrack-out' && __ctx.sinkId === 'mtrack-out'`);
    await page.run(`document.querySelector('.panel .monitor input[role=switch]').click()`);
    await page.until(`document.querySelector('.monitor-menu').classList.contains('is-on')`);
    assert.ok((await loud()) > 0.01, 'M-Track Solo: без питань про колонки');
    await page.shot('monitor-sound');
  },

  async 'підсилювач: затримка, гучність, запас до перевантаження'(page) {
    const rows = await page.run(`(async () => {
      const { createRig, loadRig, PRESETS, presetOf } = await import('/src/rig.js');
      const { pluck } = await import('/src/pluck.js');
      const rate = 48000;
      const render = async (wave, set) => {
        const ctx = new OfflineAudioContext(2, wave.length, rate);
        await loadRig(ctx);
        const rig = createRig(ctx);
        rig.set(set, true);
        const buffer = ctx.createBuffer(1, wave.length, rate);
        buffer.copyToChannel(wave, 0);
        const source = new AudioBufferSourceNode(ctx, { buffer });
        source.connect(rig.input);
        rig.output.connect(ctx.destination);
        source.start();
        const out = await ctx.startRendering();
        return [out.getChannelData(0), out.getChannelData(1)];
      };
      const phrase = (gain) => {
        const x = new Float32Array(rate * 4);
        [45, 52, 57, 60, 64, 67].forEach((m, i) => pluck(440 * 2 ** ((m - 69) / 12), rate, 0.6, { gain }).forEach((v, k) => { x[Math.round((0.2 + i * 0.6) * rate) + k] += v; }));
        return x;
      };
      const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
      const rows = [];
      for (const p of PRESETS) {
        const base = { preset: p.id, drive: p.drive, space: p.space, volume: 50 };
        const usual = await render(phrase(0.35), base);
        const hot = await render(phrase(0.95), { ...base, volume: 100 });
        // Затримка: коли з'являється звук після різкого початку. Порівнюємо зі входом.
        const burst = new Float32Array(rate);
        for (let i = 24000; i < 26000; i++) burst[i] = 0.4 * Math.sin((2 * Math.PI * 440 * (i - 24000)) / rate);
        const dry = await render(burst, { ...base, space: 0 });
        const first = (x, part) => { const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); return x.findIndex((v) => Math.abs(v) > top * part); };
        const silence = await render(new Float32Array(rate), base);
        rows.push({ id: p.id, loud: 20 * Math.log10(rms(usual[0]) / rms(phrase(0.35))), peak: Math.max(...usual.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), hot: Math.max(...hot.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), ms: ((first(dry[0], 0.25) - first(burst, 0.25)) / rate) * 1000, silence: rms(silence[0]), bad: usual[0].some(Number.isNaN) });
      }
      return rows;
    })()`);
    const table = rows.map((r) => `${r.id}: ${r.loud.toFixed(1)} дБ, ${r.ms.toFixed(1)} мс, пік ${r.peak.toFixed(2)}/${r.hot.toFixed(2)}`).join('; ');
    for (const r of rows) {
      assert.equal(r.bad, false);
      assert.ok(Math.abs(r.loud) < 4, `гучність стрибає: ${table}`);
      assert.ok(r.ms < 4, `затримка: ${table}`);
      assert.ok(r.hot <= 0.851, `вище стелі: ${table}`);
      assert.ok(r.silence < 1e-4, `шум у тиші: ${table}`);
    }
    return table;
  },

  async 'приклади: акустика, чистий страт і блюз'(page) {
    const rows = await page.run(`(async () => {
      const { createVoice, loadRig } = await import('/src/rig.js');
      const { renderNote, VOICES } = await import('/src/string.js');
      const { pluck } = await import('/src/pluck.js');
      const rate = 48000;
      const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
      const top = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const phrase = (make) => {
        const x = new Float32Array(rate * 3);
        [45, 52, 57, 60, 64, 69].forEach((m, i) => make(m, i).forEach((v, k) => { if (k < 0.5 * rate) x[Math.round((0.1 + i * 0.45) * rate) + k] += v * Math.min(1, (0.5 * rate - k) / 960); }));
        return x;
      };
      const old = phrase((m) => pluck(440 * 2 ** ((m - 69) / 12), rate, 1, { gain: 0.45, noise: 0.12 }));
      const rows = { old: { loud: 20 * Math.log10(rms(old)), peak: top(old) } };
      for (const name of Object.keys(VOICES)) {
        const ctx = new OfflineAudioContext(2, old.length, rate);
        await loadRig(ctx);
        const chain = createVoice(ctx, VOICES[name]);
        chain.output.connect(ctx.destination);
        const wave = phrase((m, i) => renderNote(m, rate, VOICES[name].body, i % 3, 1));
        const buffer = ctx.createBuffer(1, wave.length, rate);
        buffer.copyToChannel(wave, 0);
        const source = new AudioBufferSourceNode(ctx, { buffer });
        source.connect(chain.input);
        source.start();
        const out = (await ctx.startRendering()).getChannelData(0);
        rows[name] = { loud: 20 * Math.log10(rms(out)), peak: top(out), bad: out.some(Number.isNaN) };
      }
      return rows;
    })()`);
    const table = Object.entries(rows).map(([k, r]) => `${k}: ${r.loud.toFixed(1)} дБ, пік ${r.peak.toFixed(2)}`).join('; ');
    for (const name of ['acoustic', 'blues']) {
      assert.equal(rows[name].bad, false);
      assert.ok(Math.abs(rows[name].loud - rows.old.loud) < 3, `гучність не як раніше: ${table}`);
      assert.ok(rows[name].peak <= 0.851, `вище стелі: ${table}`);
    }

    // Блюзовий приклад у справжній апці теж звучить.
    await page.open('#/lesson/blues-head');
    await page.press('Послухати');
    await page.until('__loudness() > 0.01'); // блюзовий приклад звучить
    await page.press('Зупинити');
    await page.open('#/lesson/bend-half');
    await page.press('Послухати');
    await page.until('__loudness() > 0.01'); // приклад підтяжки звучить
    return table;
  },

  async 'удар за картинкою: торкнулася лінії — отже вчасно'(page) {
    const beat = 1;
    const begin = async () => {
      await page.open('#/lesson/pulse');
      await page.playAt(60 / beat);
      await page.until('__clicks.length > 0');
      return (await page.run('__clicks[0]')) + 4 * beat;
    };
    let zero = await begin();
    const ribbon = lag(page, zero, beat, '.strip .block rect', '.hit-line');
    // Б'ємо тієї миті, коли плашка торкається лінії, і більше ні на що не зважаємо.
    await page.run(`void (async () => {
      const blocks = [...document.querySelectorAll('.strip .block rect')].slice(0, 4);
      while (blocks.length) {
        await new Promise(requestAnimationFrame);
        const line = document.querySelector('.hit-line')?.getBoundingClientRect();
        if (!line) return;
        if (blocks[0].getBoundingClientRect().left > (line.left + line.right) / 2) continue;
        blocks.shift();
        void __play(${midi('A2')}, undefined, 0.5);
      }
    })()`);
    await page.until(`document.querySelectorAll('.block[class*="is-"]').length >= 1`, 9000);
    // Спалах — на самій ноті, хоч вона вже й проминула лінію.
    const off = await page.run(`(() => { const mid = (r) => (r.left + r.right) / 2; const note = document.querySelector('.strip .block').getBoundingClientRect(); return Math.abs(mid(document.querySelector('.pulse').getBoundingClientRect()) - note.left) / note.height; })()`);
    assert.ok(off < 0.6, `спалах не на ноті: ${off}`);
    await page.until(`document.querySelectorAll('.block[class*="is-"]').length >= 4`, 9000);
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.strip .block')].slice(0, 4).map((b) => b.getAttribute('class'))`), Array(4).fill('block is-ok'));
    const shown = { стрічка: await ribbon };
    await page.press('Зупинити');

    // На аркуші рухається лінія, а ноти стоять.
    await page.run(`(() => { const box = [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'Аркуш замість стрічки').querySelector('input'); box.click(); })()`);
    zero = await begin();
    shown.аркуш = await lag(page, zero, beat, '.score .note .head', '.cursor-line');
    await page.press('Зупинити');
    for (const [where, ms] of Object.entries(shown)) assert.ok(Math.abs(ms) < 15, `${where} розходиться зі звуком на ${ms.toFixed(0)} мс`);
    return Object.entries(shown).map(([where, ms]) => `${where} ${ms.toFixed(0)} мс`).join(', ');
  },

  async 'картинка йде за виміряною затримкою, і вона своя для кожних навушників'(page) {
    const route = 'M-Track Solo → MacBook Air Speakers (Built-in)';
    await page.run(`localStorage.setItem('gryf.v2', ${JSON.stringify(JSON.stringify({ settings: { warmup: 'off', latency: { [route]: 0.35 } } }))})`);
    await page.send('Page.reload');
    await page.until(`document.querySelector('.daily-tasks')`);
    await page.open('#/lesson/pulse');
    await page.playAt(60);
    await page.until('__clicks.length > 0');
    const late = await lag(page, (await page.run('__clicks[0]')) + 4, 1, '.strip .block rect', '.hit-line');
    const known = (await page.run('__ctx.outputLatency')) * 1000;
    assert.ok(Math.abs(late + known - 300) < 15, `стрічка відстає на ${late.toFixed(0)} мс, а навушники на 300`);
    await page.press('Зупинити');
    await page.open('#/sound');
    await page.until(`/Враховано затримку 350 мс/.test(document.querySelector('#screen').innerText)`);
    await page.run(`__plug('Навушники')`);
    await page.until(`/приблизну оцінку/.test(document.querySelector('#screen').innerText)`);
  },

  async 'калібрування, потім рівна гра на 100 %'(page) {
    await page.open('#/sound');
    await page.press('Увімкнути гітару');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    await page.press('Калібрувати');
    await page.until('__clicks.length >= 14');
    const clicks = await page.run('__clicks');
    for (const t of clicks.slice(4)) await page.run(`void __play(${midi('E2')}, ${t + 0.03}, 0.6)`);
    await page.until(`/Враховано затримку/.test(document.querySelector('#screen').innerText)`, 14000);
    const said = /Враховано затримку \d+ мс/.exec(await page.text('#screen'))[0];
    await page.run('__clicks.length = 0');
    await page.open('#/lesson/pulse');
    await page.playAt(120);
    const length = await perform(page, lesson('pulse'), 120, 0.03);
    await page.until(`document.querySelector('.score-number')`, length + 5000);
    const counts = await page.text('.counts');
    assert.equal(await page.text('.score-number'), '100 %', counts);
    return said;
  },

  async 'Щедрик з метрономом: інша нота, запізнення, пропуск'(page) {
    const l = lesson('shchedryk');
    await page.open('#/lesson/shchedryk');
    await page.playAt(110, 'Грати з метрономом');
    const length = await perform(page, l, 110, 0.04, (_n, i) => (i === 4 ? { midi: midi('A4') } : i === 8 ? { late: 0.13 } : i === 12 ? { skip: true } : {}));
    await sleep(length * 0.62);
    await page.shot('play-middle');
    await page.until(`document.querySelector('.score-number')`, length + 5000);
    await sleep(700);
    await page.shot('play-result');
    const counts = (await page.text('.counts')).replace(/\s+/g, ' ');
    assert.match(counts, /29 точно 1 пізно 1 інша нота 1 пропущено/);
    assert.equal(await page.text('.score-number'), '92 %');
    await page.press('Показати помилки');
    await page.until(`document.querySelectorAll('.canvas.scrolls .note.is-ok').length === 29`);
    await page.shot('play-review');
    await page.open('#/');
    assert.match(await page.text('#screen'), /92 % · 110 BPM/);
  },

  async 'мелодія у своєму темпі та приклад'(page) {
    await page.open('#/lesson/three-notes');
    await page.press('Послухати');
    await page.until('__loudness() > 0.01'); // приклад звучить
    await page.until(`__clicks.length === 32`);
    await sleep(500);
    await page.press('Зупинити');
    await page.press('Почати');
    const notes = parseBars(lesson('three-notes').bars, 4);
    for (const [i, n] of notes.entries()) {
      await page.until(`document.querySelectorAll('.note.is-ok').length === ${i}`);
      await page.run(`void __play(${n.midi}, undefined, 0.3)`);
      await sleep(220);
    }
    await page.until(`document.querySelector('.score-number')`);
    assert.equal(await page.text('.score-number'), '100 %');
    await page.shot('free-result');
  },
};

Object.assign(scenarios, {
  async 'блюз: мелодія шафлом під гурт'(page) {
    const l = lesson('blues-head');
    await page.open('#/lesson/blues-head');
    await page.playAt(110, 'Грати з метрономом', 'Гурт');
    const length = await perform(page, l, 110, 0.04);
    await sleep(length * 0.4);
    await page.shot('blues-play');
    await page.until(`document.querySelector('.score-number')`, length + 5000);
    assert.equal(await page.text('.score-number'), '100 %', await page.text('.counts'));
  },

  async 'блюз: підтяжки, одна недотягнута'(page) {
    await page.open('#/lesson/bend-full');
    await page.press('Почати');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    for (let i = 0; i < 8; i++) {
      await page.run(`void __play(${midi('D4')}, undefined, 1.2, ${i === 2 ? 1.4 : 2})`);
      if (i === 3) (await sleep(1000), await page.shot('bend-take'));
      await page.until(i < 7 ? `document.querySelectorAll('.rounds [data-status="ok"], .rounds [data-status="bad"]').length === ${i + 1}` : `document.querySelector('.score-number')`);
      if (i === 2) assert.match(await page.text('.feedback'), /Недотягнуто на (5|6|7)\d центів/);
    }
    assert.equal(await page.text('.score-number'), '88 %');
    await page.shot('bend-result');
  },

  async 'блюз: джем, одна зміна акорду повз'(page) {
    await page.open('#/lesson/jam-changes');
    await page.press('1 квадрат');
    await page.setTempo(130);
    await page.press('Почати');
    await page.until('__clicks.length === 4');
    const beat = 60 / 130;
    const zero = (await page.run('__clicks[0]')) + 4 * beat + 0.04;
    const roots = ['A3', null, 'C4', null, 'D4', null, 'A3', null, 'E4', 'Eb4', 'A3', 'E4'];
    for (const [bar, name] of roots.entries()) {
      if (name) await page.run(`void __play(${midi(name)}, ${zero + bar * 4 * beat}, 0.4)`);
      await page.run(`void __play(${midi('G4')}, ${zero + (bar * 4 + 2) * beat}, 0.4)`);
    }
    await sleep(52 * beat * 450);
    await page.shot('jam-middle');
    await page.until(`document.querySelector('.score-number')`, 52 * beat * 1000);
    assert.equal(await page.text('.score-number'), '86 %', await page.text('.result'));
    assert.match(await page.text('.result'), /6 з 7 разів/);
    await sleep(600);
    await page.shot('jam-result');
    await page.open('#/blues');
    assert.match(await page.text('#screen'), /86 % · 130 BPM/);
  },
});

Object.assign(scenarios, {
  async 'вивчення фразами: слухати, з підказкою, з пам’яті, склеїти'(page) {
    const notes = parseBars(lesson('c-major').bars, 4);
    const label = () => page.text('.streak');
    const play = async (from, to, { wrongAt = -1 } = {}) => {
      for (let i = from; i < to; i++) {
        await page.until(`document.querySelectorAll('.note.is-ok').length === ${i - from}`);
        if (i === wrongAt) {
          await page.run(`void __play(${notes[i].midi + 2}, undefined, 0.3)`);
          await page.until(`document.querySelector('.feedback').dataset.status === 'bad'`);
          await sleep(300);
        }
        await page.run(`void __play(${notes[i].midi}, undefined, 0.3)`);
        await sleep(220);
      }
    };
    await page.open('#/lesson/c-major');
    await page.press('Вчити фразами');
    await page.until(`document.querySelector('.streak')?.textContent === 'Слухай: фраза 1 з 2'`);
    await page.until('__loudness() > 0.01'); // апка грає фразу
    await page.run(`void __play(${notes[0].midi}, undefined, 0.3)`); // поки звучить приклад, гра не рахується
    await sleep(400);
    assert.equal(await page.run(`document.querySelectorAll('.note.is-ok').length`), 0);
    await page.until(`document.querySelector('.streak')?.textContent === 'З підказкою: фраза 1 з 2'`, 15000);

    // З підказкою, з однією помилкою: крок повторюється.
    await play(0, 8, { wrongAt: 2 });
    await page.until(`document.querySelector('.feedback').textContent === 'Ще раз, тепер без помилок'`);
    await page.until(`document.querySelectorAll('.note.is-ok').length === 0`);
    await play(0, 8);
    await page.until(`document.querySelector('.streak')?.textContent === 'З пам’яті: фраза 1 з 2'`);
    // З пам'яті ноти сховано, рука не підказує.
    assert.ok(await page.run(`document.querySelector('.canvas').classList.contains('from-memory')`));
    assert.equal(await page.run(`getComputedStyle(document.querySelector('.block .block-fret')).visibility`), 'hidden');
    await page.shot('learn-memory');
    await play(0, 8);

    await page.until(`document.querySelector('.streak')?.textContent === 'Слухай: фраза 2 з 2'`);
    await page.until(`document.querySelector('.streak')?.textContent === 'З підказкою: фраза 2 з 2'`, 15000);
    await play(8, 16);
    await page.until(`document.querySelector('.streak')?.textContent === 'З пам’яті: фраза 2 з 2'`);
    await play(8, 16);
    await page.until(`document.querySelector('.streak')?.textContent === 'З пам’яті: уся мелодія'`);
    await play(0, 16);
    await page.until(`document.querySelector('.overlay:not([hidden]) h2')`);
    assert.equal(await page.text('.overlay h2'), 'Мелодію вивчено');
    await page.shot('learn-done');
    assert.equal(await label(), '');
  },
});

/** Знаходить запитання вправи без гітари так, як людина: за заголовком і нотою на картинці. */
async function readQuestion(page, l, number) {
  await page.until(`document.querySelector('.quiz-body') && document.querySelector('.transport > .muted').textContent === '${number} з 12'`);
  const title = await page.text('.quiz-body h1');
  const shown = await page.run(READ_NOTE.replaceAll('.big-note', '.quiz-picture'));
  const question = questionKeys(l).map((key) => makeQuestion(key, l)).find((q) => q.title === title && (!shown || q.place.name === shown));
  assert.ok(question, `незрозуміле запитання: ${title} ${shown}`);
  return question;
}

Object.assign(scenarios, {
  async 'ноти без гітари: цифри, нотний стан, гриф мишкою'(page) {
    await page.open('#/silent');
    await page.shot('silent');
    const order = lesson('silent-order');
    await page.open('#/lesson/silent-order');
    await page.shot('quiz-intro');
    await page.press('Почати');
    for (let i = 1; i <= 12; i++) {
      const q = await readQuestion(page, order, i);
      const digit = (id) => page.run(`dispatchEvent(new KeyboardEvent('keydown', { key: '${q.options.findIndex((o) => o.id === id) + 1}', bubbles: true, cancelable: true }))`);
      if (i === 3) {
        await digit(q.options.find((o) => o.id !== q.answer).id);
        assert.match(await page.text('.quiz-note'), /Порядок завжди той самий/);
        assert.equal(await page.run(`document.querySelectorAll('.quiz-options .wrong').length`), 1);
        await page.shot('quiz-wrong');
      }
      await digit(q.answer);
      assert.equal(await page.run(`document.querySelectorAll('.quiz-options .right').length`), 1);
    }
    await page.until(`document.querySelector('.score-number')`);
    assert.equal(await page.text('.score-number'), '92 %');
    assert.match(await page.text('.result h2'), /Базовий рівень пройдено/);
    assert.equal(await page.run(`document.querySelectorAll('.quiz-review li').length`), 1);
    await page.shot('quiz-result');
    assert.equal(await page.run(`document.querySelector('.input').dataset.state`), 'off', 'мікрофон не потрібен');

    const staff = lesson('silent-staff-neck');
    await page.open('#/lesson/silent-staff-neck');
    await page.press('Почати');
    for (let i = 1; i <= 12; i++) {
      const q = await readQuestion(page, staff, i);
      const spot = (place) => page.run(`document.querySelector('.hit[aria-label="${describePosition(place)}"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
      if (i === 2) {
        const { string, fret } = q.place.position;
        await spot({ string, fret: fret + 1 });
        assert.match(await page.text('.quiz-note'), /на 1 лад ближче до голівки/);
        assert.equal(await page.run(`document.querySelector('.hand').classList.contains('shown')`), true);
        await page.shot('quiz-neck');
      }
      assert.ok(isRight(q, { ...q.place.position, midi: q.place.midi }));
      await spot(q.place.position);
    }
    await page.until(`document.querySelector('.score-number')`);
    assert.equal(await page.text('.score-number'), '92 %');

    // Не знаєш — покажи: відповідь видно, але її ще треба вибрати.
    await page.open('#/lesson/silent-ear');
    await page.press('Почати');
    await page.until('__loudness() > 0.01');
    await page.press('Показати відповідь');
    await page.shot('quiz-ear');
    await page.run(`document.querySelector('.quiz-options .hint').click()`);
    await page.until(`document.querySelector('.transport > .muted').textContent === '2 з 12'`);
    await page.run(`document.querySelector('.hud button').click()`);
    await page.open('#/');
    assert.match(await page.text('.quick-start'), /Розминка 1–2–3–4/);
    assert.match(await page.text('.quick-start'), /Той самий ряд назад/);
  },

  async 'ноти без гітари: час вийшов'(page) {
    const l = lesson('silent-order');
    await seed(page, { lessons: { 'silent-order': 2 } });
    await page.open('#/lesson/silent-order');
    assert.match(await page.text('.level-option[aria-current]'), /3 с на відповідь/);
    await page.press('Почати');
    const q = await readQuestion(page, l, 1);
    await page.until(`document.querySelector('.quiz-note').dataset.status === 'time'`, 5000);
    assert.equal(await page.run(`document.querySelector('.quiz-options .hint').dataset.id`), q.answer);
    await page.shot('quiz-time');
  },

  async 'розминка перед уроком: пропустити, зіграти, повернутися'(page) {
    await seed(page, { lessons: { 'zero-guitar': 1, 'zero-left': 1 }, warmup: 'lesson' });
    await page.open('#/lesson/first-riff');
    await page.press('Послухати');
    await page.until(`document.querySelector('.ribbon')`);
    assert.equal(await page.run(`Boolean(document.querySelector('.warmup'))`), false, 'приклад слухають без розминки');
    await page.run(`document.querySelector('.hud button').click()`);
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.warmup')`);
    assert.match(await page.text('.warmup-context'), /Перший риф|Перед уроком/);
    await page.shot('warmup-intro');
    await page.press('Одразу до уроку');
    await page.until(`document.querySelector('.ribbon') && !document.querySelector('.warmup')`);
    await page.run(`document.querySelector('.hud button').click()`);
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.ribbon')`);
    assert.equal(await page.run(`Boolean(document.querySelector('.warmup'))`), false, 'удруге в тому самому уроці не питаємо');

    await page.open('#/lesson/three-notes');
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.warmup')`);
    await page.setTempo(136);
    await page.run('__clicks.length = 0');
    await page.press('Почати розминку');
    const length = await perform(page, WARMUP, 136, 0.04, (_n, i) => (i === 5 ? { skip: true } : {}));
    await sleep(length * 0.4);
    await page.shot('warmup-play');
    await page.until(`document.querySelector('.overlay:not([hidden]) .result')`, length + 5000);
    assert.equal(await page.text('.overlay h2'), 'Пальці розігріто');
    assert.match(await page.text('.overlay .result'), /Правильних нот — 47 з 48/);
    await page.shot('warmup-result');
    await page.run(`document.querySelector('.overlay .primary').click()`);
    await page.until(`document.querySelector('.ribbon') && !document.querySelector('.warmup')`);

    // Пішли на інший екран посеред розминки: вона не повертається й нічого не псує.
    await page.open('#/lesson/ode');
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.warmup')`);
    await page.open('#/');
    await page.until(`document.querySelector('.hero')`);
    await sleep(300);
    assert.equal(await page.run(`document.body.classList.contains('stage')`), false);

    // Окремо з головної; вимкнена розминка більше не з'являється.
    await page.open('#/warmup');
    assert.equal(await page.text('.tempo output'), '136 уд/хв');
    await page.press('Не пропонувати');
    await page.open('#/lesson/ode');
    await page.press('Вчити у своєму темпі');
    await page.until(`document.querySelector('.ribbon')`);
    assert.equal(await page.run(`Boolean(document.querySelector('.warmup'))`), false);
  },

  async 'повільний блюз: тріолі в нотах, на стрічці й під гурт'(page) {
    const l = lesson('blues-slow-open');
    await page.open('#/lesson/blues-slow-open');
    await page.playAt(120, 'Грати з метрономом', 'Гурт');
    const triplets = parseBars(l.bars, l.beats).filter((i) => i.value === 't').length;
    assert.equal(await page.run(`[...document.querySelectorAll('.ribbon .tuplet')].length`), triplets / 3);
    const length = await perform(page, l, 120, 0.04);
    await sleep(length * 0.3);
    await page.shot('slow-blues');
    await page.until(`document.querySelector('.score-number')`, length + 5000);
    assert.equal(await page.text('.score-number'), '100 %', await page.text('.counts'));
    await page.open('#/lesson/classic-caprice');
    await page.shot('caprice');
    await page.press('Послухати з гуртом');
    await page.until('document.querySelector(".ribbon") && __loudness() > 0.01');
    await page.open('#/classic');
    await page.shot('classic');
    const { visible, search } = library(page);
    await search('Paganini');
    assert.equal((await visible()).length, 3);
    await page.open('#/');
    await search('паганіні');
    assert.deepEqual(await visible(), []);
    assert.match(await page.text('.elsewhere'), /В інших програмах[\s\S]*Каприс № 24: тема[\s\S]*Класика/);
  },
});

Object.assign(scenarios, {
  async 'нова версія: сповіщення, посилання, більше не нагадувати'(page) {
    const shown = `document.querySelector('.home .update:not([hidden])')`;
    await page.until(shown);
    assert.match(await page.text('.update'), /Вийшла нова версія 99\.0\.0/);
    await page.shot('update');
    await page.press('Завантажити');
    await sleep(200);
    assert.equal(await page.opened(), 'https://github.com/alexbeatnik/gryf/releases/latest\n');
    await page.open('#/lesson/ode');
    assert.equal(await page.run(`Boolean(document.querySelector('.update'))`), false, 'в уроці не заважає');
    await page.open('#/');
    await page.press('Сховати');
    assert.equal(await page.run(`Boolean(${shown})`), false);
    await page.send('Page.reload');
    await page.until(`document.querySelector('.hero')`);
    await sleep(500);
    assert.equal(await page.run(`Boolean(${shown})`), false, 'про сховану версію не нагадуємо');
  },

  async 'приклад без відліку, бемолі на грифі, відключення посеред вправи'(page) {
    await page.open('#/lesson/scale-f');
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.spot.pattern')].map((s) => s.textContent).filter((t) => /[♯♭]/.test(t))`), ['B♭']);
    await page.press('Сі♭');
    await page.until(`document.querySelector('.spot.main')?.textContent === 'B♭'`);

    await page.open('#/lesson/pulse');
    await page.run(`window.__said = new Set(); new MutationObserver(() => { const f = document.querySelector('.feedback'); if (f) __said.add(f.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true })`);
    await page.press('Послухати');
    await page.until('__loudness() > 0.01');
    await sleep(1200);
    assert.deepEqual(await page.run(`[...__said].filter((t) => /^\\d$|рукою/.test(t))`), []);
    await page.press('Зупинити');

    const unplug = `__stream.getTracks()[0].dispatchEvent(new Event('ended'))`;
    await page.open('#/lesson/bend-half');
    await page.press('Почати');
    await page.until(`document.querySelector('.rounds')`);
    await page.run(unplug);
    await page.until(`document.querySelector('.trouble:not([hidden])')?.offsetHeight > 0`);
    await page.press('Спробувати ще раз');
    await page.until(`document.querySelector('.input').dataset.state === 'on'`);
    await page.open('#/sound');
    await page.press('Калібрувати');
    await page.until(`document.querySelector('#screen').innerText.includes('Чотири клацання')`);
    await page.run(unplug);
    await page.until(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Калібрувати')?.disabled`);
  },
});
Object.assign(scenarios, {
  async 'ноти дня відкривають решту задач і дають бейдж'(page) {
    await seed(page, { lessons: { 'zero-guitar': 1 } });
    assert.equal(await page.text('.daily-tasks li:first-child small'), 'Ноти дня');
    assert.ok(await page.run(`document.querySelectorAll('.daily-tasks .locked').length`) >= 2);
    assert.equal(await page.run(`document.querySelectorAll('.daily-tasks .locked a').length`), 0);
    await page.run(`document.querySelector('.daily-tasks a.task').click()`);
    await page.until(`location.hash === '#/notes'`);
    await page.press('Почати ноти дня');
    const asked = await readNotes(page);
    assert.equal(new Set(asked).size, 3);
    assert.ok(asked.length >= 9, `кожну ноту показують раз і питають двічі: ${asked}`);
    assert.ok(asked.every((name, i) => name !== asked[i - 1]), `та сама нота двічі поспіль: ${asked}`);
    await page.until(`/Задачу виконано: ноти дня/.test(document.querySelector('.rewards')?.innerText)`);
    assert.match(await page.text('.reward-medals'), /Ноти дня/);
    assert.match(await page.text('.known-count'), /Вивчено 3 з 28/);
    await page.shot('notes-done');
    assert.match(await page.text(NOTICE), /Ноти дня/);
    await noticeClear(page, 'notes-done-small');
    await page.press('До задач дня');
    await page.until(`document.querySelector('.daily-tasks .done')`);
    assert.equal(await page.run(`document.querySelectorAll('.daily-tasks .locked').length`), 0);
    await page.shot('tasks-open');
    await page.open('#/badges');
    assert.ok(Number(await page.text('.badge-total strong')) >= 2);
    assert.match(await page.text('.badge-card:not(.locked)'), /Ноти дня/);
    await page.shot('badges-first');
  },

  async 'сповіщення про бейдж: новий, той самий ще раз, зникає під час гри'(page) {
    await seed(page, { lessons: { 'zero-guitar': 1 } });
    assert.equal(await page.text(NOTICE), '', 'давні бейджі не сповіщають');
    await page.open('#/lesson/open-em');
    await page.press('Увімкнути гітару');
    await playChord(page);
    assert.match(await page.text(NOTICE), /Сто відсотків\s+Базовий\s+Умова: зіграй на 100 % на базовому рівні/);
    await page.shot('badge-notice');
    await noticeClear(page);
    await page.press('Ще раз');
    assert.equal(await page.text(NOTICE), '', 'під час гри нічого не відволікає');
    await playChord(page);
    assert.match(await page.text(NOTICE), /Сто відсотків\s+Базовий · уже 2 рази/);
    await page.open('#/');
    assert.notEqual(await page.text(NOTICE), '', 'перехід на інший екран не ховає сповіщення');
    await page.shot('badge-notice-home');
    await page.run(`document.querySelector('.badge-notice button').click()`);
    assert.equal(await page.text(NOTICE), '');
  },

  async 'багато бейджів одразу; сповіщення зникає саме, але не з-під курсора'(page) {
    await seed(page, { lessons: { 'zero-guitar': 1 } });
    await page.run(`(() => { const data = JSON.parse(localStorage.getItem('gryf.v2')); data.counters.hits = 98; data.settings = { dailyGoal: 1, warmup: 'off' }; data.progress['zero-guitar'].passes = [4, 0, 0]; localStorage.setItem('gryf.v2', JSON.stringify(data)); })()`);
    await page.send('Page.reload');
    await page.until(`document.querySelector('.daily-tasks')`);
    await page.open('#/lesson/open-em');
    await page.press('Увімкнути гітару');
    await playChord(page);
    const text = await page.text(NOTICE);
    assert.match(text, /Отримано [4-7] бейдж/); // увечері й у вихідні їх більше
    assert.match(text, /і ще [1-4]$/);
    assert.equal(await page.run(`document.querySelectorAll('${NOTICE} .medal').length`), 3);
    await page.shot('badge-notice-many');
    await noticeClear(page, 'badge-notice-many-small');
    const pointer = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    const [x, y] = await page.run(`(() => { const r = document.querySelector('${NOTICE}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await pointer(x, y);
    await sleep(9500);
    assert.equal(await page.text(NOTICE), text);
    await pointer(x, 20);
    await page.until(`!document.querySelector('${NOTICE}')`, 11000);
  },

  async 'без нот вищий рівень закрито, після нот відкрито'(page) {
    await seed(page, { lessons: { 'song-buns': 1 } });
    await page.open('#/lesson/song-buns/2');
    assert.equal(await page.run(`document.querySelectorAll('.level-option.locked').length`), 2);
    assert.equal(await page.run(`document.querySelector('.level-option[aria-current]').textContent.includes('Базовий')`), true);
    assert.match(await page.text('.notes-gate'), /Соль, Ля, Сі/);
    await page.shot('level-locked');
    await page.press('Вчити ноти');
    await page.until(`location.hash === '#/lesson/song-buns/notes'`);
    await page.press('Почати');
    await readNotes(page);
    await page.until(`document.querySelector('h1')?.textContent === 'Усі ноти мелодії вивчено'`);
    await page.press('На середній рівень');
    await page.until(`document.querySelector('.tempo output')?.textContent === '86 уд/хв'`);
    assert.equal(await page.run(`document.querySelectorAll('.level-option.locked').length`), 0);
    assert.equal(await page.run(`Boolean(document.querySelector('.notes-gate'))`), false);
  },

  async 'гама: з базового одразу на середній, потім майстер'(page) {
    const l = lesson('scale-c');
    await seed(page, { lessons: { 'scale-c': 1 }, notes: lessonNotes(l) });
    await page.open('#/lesson/scale-c');
    assert.equal(await page.text('.tempo output'), '78 уд/хв');
    for (const [bpm, done, next] of [[78, 'Середній рівень пройдено', 'Рівень майстра · 112 BPM'], [112, 'Рівень майстра пройдено', null]]) {
      await page.playAt(bpm, 'Грати з метрономом');
      const length = await perform(page, l, bpm, 0.04);
      await page.until(`document.querySelector('.score-number')`, length + 5000);
      assert.equal(await page.text('.result h2'), done, await page.text('.counts'));
      if (!next) break;
      await page.shot('level-up');
      await noticeClear(page, 'level-up-small');
      await page.press(next);
      await page.until(`document.querySelector('.level-option[aria-current]')?.textContent.includes('Майстер')`);
      assert.equal(await page.text('.tempo output'), '112 уд/хв');
      await page.run('__clicks.length = 0');
    }
    await page.open('#/scales');
    await page.press('Майстер');
    assert.match(await page.text('.course-total'), /Пройдено 1 з 18/);
  },

  async 'такт дня, акорд за час і нота за три секунди'(page) {
    await page.open('#/lesson/first-riff');
    await page.press('Грати такт 1');
    await page.until(`document.querySelector('.streak')?.textContent === 'З підказкою: такт 1'`, 15000);
    for (const name of ['E4', 'E4', 'G4', 'E4']) {
      await page.run(`void __play(${midi(name)}, undefined, 0.26)`);
      await sleep(330);
    }
    await page.until(`/Задачу виконано: такт дня/.test(document.querySelector('.overlay:not([hidden]) .rewards')?.innerText)`);
    await page.shot('bar-task');
    assert.match(await page.text(NOTICE), /Такт дня/);
    await noticeClear(page, 'bar-task-small');

    // Середній рівень акорду: п'ять нот за вісім секунд. Спершу запізно, потім вчасно.
    await page.open('#/lesson/open-am/2');
    const am = ['A2', 'E3', 'A3', 'C4', 'E4'];
    for (const [round, pause] of [[0, 2200], [1, 260]]) {
      for (const [i, name] of am.entries()) {
        await page.run(`void __play(${midi(name)}, undefined, 0.3)`);
        await page.until(`document.querySelectorAll('.targets .done').length === ${i + 1}`);
        await sleep(i < am.length - 1 ? pause : 0);
      }
      assert.match(await page.text('.guide .feedback, .hud .feedback'), round ? /Зіграно за/ : /Треба встигнути за 8 с/);
      if (!round) await page.press('Ще раз');
    }
    assert.equal(await page.run(`document.querySelectorAll('.level-option.done').length`), 2, 'середній зараховує й базовий');
    await page.shot('guide-timed');

    await page.open('#/lesson/open-strings/3');
    await page.press('Почати');
    await page.until(`/Яка це нота/.test(document.querySelector('.feedback').textContent)`);
    assert.equal(await page.run(`document.querySelector('.note-clock').hidden`), false);
    await page.shot('note-clock');
    await page.until(`/струна/.test(document.querySelector('.feedback').textContent)`, 4500);
    assert.equal(await page.run(`document.querySelector('.hand').classList.contains('shown')`), true);
  },
});
scenarios['нова версія: сповіщення, посилання, більше не нагадувати'].release = 'v99.0.0';

const started = Date.now();
const AT_ONCE = 5; // більше копій апки заважали б одна одній і збивали б такт
const queue = Object.entries(scenarios).filter(([name]) => name.includes(only));
const results = [];
const runNext = async () => {
  // Спершу довгі сценарії з усіма уроками, вони на початку списку: тоді ніхто не чекає на останній.
  for (let next = queue.shift(); next; next = queue.shift()) results.push(await attempt(next));
};

async function attempt([name, scenario]) {
  const begun = Date.now();
  let page;
  try {
    page = await launch(shots, { release: scenario.release });
    const note = await scenario(page);
    assert.deepEqual(page.problems, [], 'помилки в консолі');
    return [true, `${name}, ${((Date.now() - begun) / 1000).toFixed(0)} с${note ? ` (${note})` : ''}`];
  } catch (err) {
    return [false, `${name}\n    ${err.message.replaceAll('\n', '\n    ')}\n    консоль: ${page?.problems.join('; ') || 'чисто'}`];
  } finally {
    await page?.close();
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, runNext));
for (const [ok, text] of results) console.log(ok ? '✔' : '✖', text);
console.log(`${((Date.now() - started) / 1000).toFixed(0)} с`);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
