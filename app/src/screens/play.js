// Ритм і мелодії. Спершу знайомство з нотами уроку, потім сцена: стрічка, вирок і рука на грифі.

import { renderBacking } from '../backing.js';
import { PASS_PERCENT } from '../lessons.js';
import { levelAt, tempos, TOP } from '../levels.js';
import { voiceFor } from '../string.js';
import { explain } from '../coach.js';
import { renderScore, renderValue } from '../notation.js';
import { createRibbon } from '../ribbon.js';
import { Judge, learningSteps, parseBars, PITCH_TOLERANCE, splitPhrases, swingBeat } from '../score.js';
import { describePlace, fullName, letterName, midiToName, OPEN_CHORDS, parseNote, solfege } from '../theory.js';
import { h, icon, plural, segmented, toggle } from '../ui.js';
import { badgeNotice, createHud, lessonHeader, levelPicker, noteCard, notePreview, notesGate, openLevel, practiceFeedback, resultPanel, rewards, setStage, soundTrouble, taskBanner } from './shared.js';

const ms = (s) => Math.round(Math.abs(s) * 1000);
const RHYTHM_SAMPLE = parseNote('A3').midi;
const VALUE_NAMES = { w: 'Ціла', h: 'Половинна', q: 'Чверть', e: 'Вісімка', s: 'Шістнадцята', t: 'Тріоль' };
const VALUE_BEATS = { w: '4 долі', h: '2 долі', q: '1 доля', e: 'пів долі', s: 'чверть долі', t: 'три ноти на долю' };
const DOTTED_BEATS = { w: '6 долей', h: '3 долі', q: 'півтори долі', e: '¾ долі', s: '⅜ долі' };

export function playScreen({ engine, fretboard, store, warmUp }, lesson, asked) {
  const items = parseBars(lesson.bars, lesson.beats, lesson.position);
  const notes = items.filter((i) => i.kind !== 'rest');
  const sounds = notes.map((n) => swingBeat(n.start, lesson.swing)); // коли кожна нота звучить, у долях
  const totalBeats = lesson.bars.length * lesson.beats;
  const melody = lesson.kind === 'melody';
  // Кожне місце на грифі, яке трапляється в уроці, від низьких нот до високих.
  const places = melody ? [...new Map(notes.map((n) => [`${n.position.string}/${n.position.fret}`, n])).values()].sort((a, b) => a.midi - b.midi) : [];
  const nameOf = (midi) => midiToName(Math.round(midi), lesson.blues);
  // Шматки для вивчення фразами. Коротку вправу ділити нема на що.
  const phrases = melody ? splitPhrases(items, lesson.phrases) : [];
  const learnable = phrases.length > 1;
  const trouble = soundTrouble(engine);
  const listen = notePreview(engine, store, lesson);

  // Темп і є рівень: що швидше, то вищий. Без вивчених нот зараховується лише базовий.
  const { level: opened, missing } = openLevel(lesson, store, asked);
  const mastered = () => store.level(lesson) > 0;
  const levelNow = () => (missing.length ? 1 : levelAt(lesson, bpm));
  const previous = store.last(lesson.id);
  // Доки спробу не зараховано, лишаємо вибраний темп, інакше беремо темп рівня.
  let bpm = !asked && previous?.bpm && !previous.level ? previous.bpm : tempos(lesson)[opened - 1];
  let mode = melody ? 'free' : 'tempo';
  let band = false;
  let run = null; // { type: 'tempo' | 'free' | 'learn' | 'demo', ... }
  let pause = 0; // перерва між кроками вивчення
  let raf = 0;
  let gone = false;
  let score = null;
  let sheetShown = false;
  const marks = new Map(); // позначки переживають перемикання між стрічкою й аркушем

  const article = h('article', { class: 'lesson' });
  const hud = createHud(showIntro);
  const levels = h('div');
  const canvas = h('div', { class: 'canvas' });
  const overlay = h('div', { class: 'overlay', hidden: true });

  // ---- Керування внизу сцени ----

  const main = h('button', { type: 'button', class: 'primary big', onclick: () => (run ? stop() : start()) });
  const demo = h('button', { type: 'button', onclick: () => (run?.type === 'learn' ? replayPhrase() : playDemo()) }, icon('listen'), 'Послухати');
  const bpmText = h('output', {});
  const slider = h('input', {
    type: 'range',
    min: '40',
    max: '140',
    step: '2',
    value: String(bpm),
    oninput: (e) => {
      bpm = Number(e.target.value);
      controls();
    },
  });
  const choices = [['free', 'У своєму темпі'], ['tempo', 'З метрономом']];
  if (learnable) choices.unshift(['learn', 'Фразами']);
  choices.push(['recall', 'З пам’яті']);
  const modes = melody
    ? segmented('Режим', choices, mode, (m) => {
        mode = m;
        controls();
      })
    : null;
  const bandToggle = lesson.chords && toggle('Гурт', band, (on) => {
    band = on;
    hud.say(on ? 'Грай у навушниках, інакше мікрофон почує гурт замість тебе' : '');
    controls();
  });
  const option = (text, name) =>
    toggle(text, store.settings[name], (on) => {
      store.set({ [name]: on });
      draw();
    });
  const options = h(
    'details',
    { class: 'menu' },
    h('summary', { class: 'button' }, 'Вигляд'),
    h('div', { class: 'menu-body' }, option('Аркуш замість стрічки', 'sheet'), melody && option('Назви нот', 'names'), melody && option('Показувати руку й лади', 'hints')),
  );
  const tempo = h('label', { class: 'tempo' }, h('span', {}, 'Темп'), slider, bpmText);
  const transport = h('div', { class: 'transport' }, main, demo, modes, bandToggle, options);

  function controls() {
    const busy = Boolean(run);
    main.replaceChildren(icon(busy ? 'stop' : 'play'), busy ? 'Зупинити' : 'Почати');
    bpmText.textContent = `${bpm} уд/хв`;
    levels.replaceChildren(levelPicker(lesson, store, { level: levelNow(), missing }));
    // Під час вивчення фразу можна переслухати.
    demo.disabled = busy && !(run.type === 'learn' && !run.listening && !run.waiting);
    slider.disabled = busy;
    modes?.querySelectorAll('input').forEach((input) => {
      input.disabled = busy;
      if (input.value === 'recall') input.parentElement.hidden = !mastered();
    });
    if (bandToggle) bandToggle.querySelector('input').disabled = busy;
    const idle = { recall: 'Зіграй мелодію з пам’яті, без метронома', free: 'Стрічка чекатиме на кожну ноту', learn: 'Апка зіграє фразу, а ти повториш' }[mode] ?? `Спершу ${plural(lesson.beats, 'клацання', 'клацання', 'клацань')} відліку, потім грай`;
    if (!busy && !hud.feedback.dataset.status) hud.say(idle);
  }

  // ---- Знайомство ----

  function needs() {
    if (melody) {
      return [h('h2', {}, 'Ноти на грифі'), h('ul', { class: 'note-cards' }, places.map((place) => noteCard(place, listen)))];
    }
    const kinds = [...new Map(notes.map((n) => [n.value + n.dotted, n])).values()].sort((a, b) => b.beats - a.beats);
    return [
      h('h2', {}, 'Тривалість нот'),
      h(
        'ul',
        { class: 'note-cards' },
        kinds.map((n) => {
          const length = h('i', { class: 'length' });
          length.style.width = `${(n.beats / 4) * 100}%`;
          return h('li', { class: 'note-card' }, renderValue(n.value, n.dotted), h('strong', {}, `${VALUE_NAMES[n.value]}${n.dotted ? ' з крапкою' : ''}`), h('span', { class: 'muted' }, n.dotted ? DOTTED_BEATS[n.value] : VALUE_BEATS[n.value]), h('span', { class: 'length-track' }, length));
        }),
      ),
    ];
  }

  function scaleMap() {
    const status = h('span', { role: 'status' });
    const caption = h('span', {}, 'Натисни ноту, щоб почути її й побачити на грифі. Зафарбовані кружечки — тоніки.');
    return h('div', { class: 'scale-map' },
      h('div', { class: 'scale-keys', role: 'group', 'aria-label': 'Ноти й відстані між ними' },
        places.map((note, i) => {
          const step = i && note.midi - places[i - 1].midi;
          const label = `${fullName(note.name)} · ${describePlace(note)}`;
          return [
            i > 0 && h('span', { class: 'scale-step' }, ['', '½ тону', 'тон', '1½ тону'][step]),
            h('button', { type: 'button', title: label, 'aria-label': `Послухати ${label}`,
              onclick: (event) => {
                listen(note.midi, event.currentTarget, status);
                caption.textContent = label;
                fretboard.showHeard(note.midi, 'heard', note.name);
              },
            }, solfege(note.name)),
          ];
        }),
      ),
      h('p', {}, icon('listen'), caption, status),
    );
  }

  function showIntro() {
    halt();
    score?.destroy?.();
    score = null;
    setStage(false);
    if (melody) {
      fretboard.showPattern(places.map((n) => ({
        ...n.position, name: n.name, midi: n.midi, finger: n.finger,
        strong: !lesson.scale || (n.midi - places[0].midi) % 12 === 0,
      })));
    }
    controls();
    const last = store.last(lesson.id);
    const ready = mastered() || last?.mode === 'learn' || last?.mode === 'free';
    const preferPhrases = learnable && !ready && lesson.bars.length > 2;
    // Пройшли базовий, а ноти ще не вивчено — головна кнопка веде до нот.
    const gate = notesGate(lesson, missing, mastered());
    const next = mastered() ? (missing.length ? null : store.level(lesson) < TOP ? 'tempo' : 'recall') : null;
    const suggestedMode = mastered() ? next : ready ? 'tempo' : preferPhrases ? 'learn' : 'free';
    const enter = (text, m, { primary = false, symbol = 'play', description } = {}) =>
      h('button', { type: 'button', class: primary ? 'primary big' : 'big', 'aria-describedby': description, onclick: () => openStage(m) }, icon(symbol), text);
    const modeCard = (text, mode, desc, symbol) => {
      const primary = mode === suggestedMode;
      const description = `practice-${mode}`;
      return h('li', { class: `practice-mode${primary ? ' suggested' : ''}` },
        enter(text, mode, { symbol, description }), h('p', { id: description }, desc),
      );
    };
    article.replaceChildren(
      lessonHeader(lesson, store, {
        level: levelNow(),
        levels,
        extra: lesson.scale && scaleMap(),
        facts: [plural(lesson.bars.length, 'такт', 'такти', 'тактів')],
        actions: [
          tempo,
          enter('Почати', melody ? suggestedMode : 'tempo', { primary: true }),
          enter('Послухати', 'demo', { symbol: 'listen' }),
          bandToggle && enter('Послухати з гуртом', 'band-demo', { symbol: 'listen' }),
        ],
      }),
      trouble.element,
      gate ?? '',
      taskBanner(lesson, store, playBar) ?? '',
      melody ? h('section', { class: 'lesson-section' },
        h('h2', {}, 'Як практикувати'),
        lesson.tip && h('p', { class: 'practice-tip' }, lesson.tip),
        h('ul', { class: 'practice-modes' },
          learnable && modeCard('Вчити фразами', 'learn', 'Послухай фразу, повтори з підказкою, а тоді зіграй з пам’яті.', 'phrases'),
          modeCard('Вчити у своєму темпі', 'free', 'Стрічка дочекається кожної правильної ноти.'),
          modeCard('Грати з метрономом', 'tempo', `Зіграй у такт. Для зарахування потрібно ${PASS_PERCENT} %.`),
          mastered() && modeCard('Зіграти з пам’яті', 'recall', 'Згадай послідовність без нот і підказок. Після помилки з’явиться потрібний лад.'),
        ),
      ) : '',
      h('section', { class: 'lesson-section' }, needs()),
    );
  }

  // ---- Сцена ----

  /** Такт із задачі дня: що вищий рівень, то більше треба зіграти з пам'яті. */
  function playBar({ bar, level }) {
    const kinds = [['listen', 'hints'], ['listen', 'hints', 'memory'], ['listen', 'memory', 'memory']][level - 1];
    openStage('tempo', async () => {
      await engine.prepare();
      if (!gone && !run && score) startLearn(barSteps(bar, kinds), bar);
    });
  }

  async function openStage(how, launch = start) {
    const listening = how === 'demo' || how === 'band-demo';
    if (listening && bandToggle) {
      band = how === 'band-demo';
      bandToggle.querySelector('input').checked = band;
    }
    if (!listening) {
      mode = how;
      modes?.querySelectorAll('input').forEach((i) => (i.checked = i.value === how));
      if (engine.state !== 'on' && !(await engine.enable())) return;
      if (gone || !(await warmUp(lesson))) return;
    }
    if (gone) return;
    engine.silence();
    transport.insertBefore(tempo, bandToggle || options);
    setStage(true);
    fretboard.showPattern([]);
    overlay.hidden = true;
    marks.clear();
    hud.say('');
    article.replaceChildren(hud.element, canvas, transport, overlay);
    draw();
    controls();
    if (listening) playDemo();
    else launch();
  }

  function draw(sheet = store.settings.sheet) {
    score?.destroy?.();
    sheetShown = sheet;
    const { names, hints } = store.settings;
    const common = { items, beats: lesson.beats, chords: lesson.chords, swing: lesson.swing, swingLabel: lesson.swingLabel, names: melody && names };
    score = sheet ? renderScore({ ...common, tab: hints, barsPerLine: window.innerWidth < 1000 ? 3 : 4 }) : createRibbon({ ...common, picking: lesson.picking });
    const learning = run?.type === 'learn' && !run.listening && !run.waiting ? stepOf().kind : null;
    const memory = learning === 'memory' || run?.recall;
    canvas.className = `canvas${sheet ? ' scrolls' : ''}${hints ? '' : ' no-hints'}${memory ? ' from-memory' : ''}${run?.recall ? ' recall' : ''}`;
    canvas.replaceChildren(score.element);
    for (const [index, [status, text]] of marks) score.mark(index, status, text);
    if (run?.type === 'free' || learning) score.moveTo(sounds[run.at]);
    if (!hints || memory || run?.waiting) fretboard.hideHand();
    else if (run) showHand(run.type === 'free' || learning ? run.at : run.guide);
  }

  function mark(index, status, text = '') {
    marks.set(index, [status, text]);
    score.mark(index, status, text);
  }

  function showHand(i, correction = false) {
    if (!melody || !notes[i]) return;
    if (!correction && (!store.settings.hints || run?.recall)) return;
    const note = notes[i];
    const chord = lesson.holdChords && OPEN_CHORDS[lesson.chords[note.bar]];
    fretboard.showHand(note, chord);
  }

  /** Рука випереджає музику: щойно нота взята, вона вже показує наступну. */
  function guideAt(beat, end = notes.length) {
    let i = run.guide;
    while (i < end - 1 && beat > sounds[i] + Math.min(0.5, (sounds[i + 1] - sounds[i]) / 2)) i++;
    if (i === run.guide) return;
    run.guide = i;
    showHand(i);
  }

  function halt() {
    cancelAnimationFrame(raf);
    clearTimeout(pause);
    canvas.classList.remove('from-memory', 'recall');
    engine.silence();
    run = null;
    fretboard.hideHand();
  }

  function stop() {
    halt();
    score.reset();
    marks.clear();
    hud.progress(0);
    hud.streak(0);
    hud.say('');
    controls();
  }

  function begin(next) {
    badgeNotice.hide();
    overlay.hidden = true;
    marks.clear();
    if (sheetShown !== store.settings.sheet) draw(); // після розбору помилок на аркуші
    score.reset();
    run = { streak: 0, best: 0, guide: 0, ...next };
    hud.say('');
    hud.streak(0);
    hud.progress(0);
    controls();
    showHand(0);
  }

  async function start() {
    if (engine.state !== 'on' && !(await engine.enable())) return showIntro();
    await engine.prepare();
    if (gone || run || !score) return;
    if (mode === 'free' || mode === 'recall') startFree();
    else if (mode === 'learn') startLearn();
    else await startTempo();
  }

  // ---- З метрономом ----

  /** Супровід рахується до старту, щоб відлік почався вчасно. null — якщо гурт вимкнено. */
  async function prepareBand() {
    if (!band) return null;
    hud.say('Гурт налаштовується…');
    return renderBacking({ chords: lesson.chords, beats: lesson.beats, bpm, swing: lesson.swing, groove: lesson.groove, sampleRate: engine.ctx.sampleRate });
  }

  async function startTempo() {
    const beat = 60 / bpm;
    const backing = await prepareBand();
    if (gone || run || !score) return;
    const startAt = engine.now + 0.25 + lesson.beats * beat;
    begin({ type: 'tempo', startAt, beat, judge: new Judge(items, bpm, lesson.swing) });
    if (backing) engine.loop(backing, startAt, 1);
    for (let b = -lesson.beats; b < (backing ? 0 : totalBeats); b++) {
      engine.click(startAt + b * beat, ((b % lesson.beats) + lesson.beats) % lesson.beats === 0);
    }
    tick();
  }

  function tick() {
    const beatNow = (engine.heardNow - run.startAt) / run.beat;
    if (beatNow < 0) {
      // У прикладі відліку немає: клацання починаються разом із нотами.
      const count = Math.floor(beatNow + lesson.beats) + 1;
      if (count > 0 && run.type === 'tempo') hud.say(String(count), 'count');
    } else if (hud.feedback.dataset.status === 'count') {
      hud.say('');
    }
    score.moveTo(beatNow);
    hud.progress(beatNow / totalBeats);
    guideAt(beatNow);

    if (run.type === 'demo') {
      if (beatNow > totalBeats) return stop();
    } else {
      // Ноту розпізнано трохи пізніше, ніж зіграно, тому з вироком «пропущено» не поспішаємо.
      const judged = engine.now - engine.latency - run.startAt - 0.25;
      for (const n of run.judge.sweep(judged)) {
        mark(n.item.index, 'missed', 'пропуск');
        keepStreak(false);
      }
      if (judged > totalBeats * run.beat) return finishTempo();
    }
    raf = requestAnimationFrame(tick);
  }

  function keepStreak(good) {
    run.streak = good ? run.streak + 1 : 0;
    run.best = Math.max(run.best, run.streak);
    hud.streak(run.streak);
  }

  function hitTempo({ time, midi, legato, soft }) {
    const at = time - engine.latency - run.startAt;
    if (at < -run.beat / 2) return 'heard'; // ще йде відлік
    const n = run.judge.hit({ time: at, midi, legato, soft });
    if (!n) return legato || soft ? 'ignore' : 'heard';
    const texts = {
      ok: ['Точно', ''],
      early: [`Рано на ${ms(n.dt)} мс`, 'рано'],
      late: [`Пізно на ${ms(n.dt)} мс`, 'пізно'],
      wrong: [n.item.position ? explain(midi, n.item, lesson.blues) : '', letterName(nameOf(midi))],
    };
    const [text, short] = texts[n.status];
    mark(n.item.index, n.status, short);
    keepStreak(n.status === 'ok');
    const tone = { ok: 'ok', early: 'time', late: 'time', wrong: 'bad' }[n.status];
    hud.say(text, tone);
    return tone;
  }

  function finishTempo() {
    const s = run.judge.summary();
    const streak = run.best;
    halt();
    hud.say('');
    const played = s.total > s.missed || s.extra > 0;
    const tried = levelNow();
    const level = s.percent >= PASS_PERCENT ? tried : 0;
    const practice = played && store.record({ lesson: lesson.id, mode: 'scored', percent: s.percent, bpm, tried, level, streak, hits: s.ok + s.early + s.late });
    const misses = notes.filter((n) => marks.get(n.index)?.[0] !== 'ok');
    controls();

    const counts = [
      ['Точно', s.ok, 'ok'],
      ['Рано', s.early, 'time'],
      ['Пізно', s.late, 'time'],
      ['Інша нота', s.wrong, 'bad'],
      ['Пропущено', s.missed, 'bad'],
      ['Зайві удари', s.extra, 'bad'],
    ].filter(([, n], i) => n > 0 || i === 0);
    showResult(s.percent, [
      h('ul', { class: 'counts' }, counts.map(([name, n, tone]) => h('li', { 'data-status': tone }, h('strong', {}, String(n)), ` ${name.toLowerCase()}`))),
      advice(s),
    ], { practice, level, misses: played ? misses : [] });
  }

  function advice(s) {
    if (s.missed === s.total && !s.extra) {
      return h('p', {}, 'Я не почула жодної ноти. Перевір, чи рухається індикатор рівня вгорі праворуч, коли граєш.');
    }
    if (s.playsStraight) {
      return h('p', {}, 'Долі на місці, але вісімки виходять рівними. У шафлі друга вісімка запізнюється: тягни першу довше, а другу вдаряй аж перед наступною долею.');
    }
    if (s.looksLikeLatency) {
      return h(
        'div',
        {},
        h('p', {}, `Ноти рівні, але всі ${s.bias > 0 ? 'пізніше' : 'раніше'} приблизно на ${ms(s.bias)} мс. Якщо на слух ти граєш точно з метрономом, це затримка звуку, а не твоя помилка.`),
        h('button', {
          type: 'button',
          onclick: (e) => {
            engine.setLatency(engine.latency + s.bias);
            e.target.disabled = true;
            e.target.textContent = 'Враховано';
          },
        }, 'Врахувати затримку'),
      );
    }
    if (s.missed + s.wrong > s.total * 0.3) return h('p', {}, melody
      ? 'Повтори найскладніший такт окремо. Зверни увагу, на якій струні починається кожна нота.'
      : 'Спершу простукай ритм долонею, потім повтори на одній відкритій струні.');
    if (s.early > s.late && s.early > s.total * 0.2) return h('p', {}, 'Ти поспішаєш. Рахуй уголос і чекай на клацання.');
    if (s.late > s.early && s.late > s.total * 0.2) return h('p', {}, 'Удари трохи запізнюються. Рахуй уголос і починай рух до клацання, щоб струна прозвучала разом з ним.');
    if (s.percent >= 95 && !lesson.challenge) return h('p', {}, 'Удари лягають у ритм. Спробуй повторити з таким самим результатом.');
    return null;
  }

  // ---- У своєму темпі ----

  function startFree() {
    const recall = mode === 'recall';
    begin({ type: 'free', at: 0, tries: 0, clean: 0, misses: [], recall });
    if (recall) canvas.classList.add('from-memory', 'recall');
    pointFree();
  }

  function pointFree() {
    const note = notes[run.at];
    if (score.glideTo) score.glideTo(sounds[run.at]);
    else score.moveTo(sounds[run.at]);
    hud.progress(run.at / notes.length);
    if (run.recall) {
      fretboard.hideHand();
      hud.say(`З пам’яті · нота ${run.at + 1} з ${notes.length}`);
      return;
    }
    showHand(run.at);
    hud.say(store.settings.hints ? `${fullName(note.name)}: ${describePlace(note)}` : 'Яка це нота? Зіграй її');
  }

  function hitFree({ midi, legato, soft }) {
    const note = notes[run.at];
    if (Math.abs(midi - note.midi) <= PITCH_TOLERANCE) {
      mark(note.index, 'ok');
      if (run.tries === 0) run.clean++;
      keepStreak(run.tries === 0);
      run.at++;
      run.tries = 0;
      if (run.at === notes.length) finishFree();
      else pointFree();
      return 'ok';
    }
    if (legato || soft) return 'ignore';
    if (!run.tries) run.misses.push(note);
    run.tries++;
    keepStreak(false);
    mark(note.index, 'wrong', letterName(nameOf(midi)));
    hud.say(explain(midi, note, lesson.blues), 'bad');
    showHand(run.at, true);
    return 'bad';
  }

  function finishFree() {
    const { clean, misses, recall, best } = run;
    halt();
    hud.progress(1);
    hud.say('');
    const percent = Math.round((100 * clean) / notes.length);
    const practice = store.record({ lesson: lesson.id, mode, percent, bpm, tried: levelNow(), streak: best, hits: notes.length });
    controls();
    let hint = mastered() ? 'Спробуй повторити з рівним пульсом.' : 'Тепер зіграй з метрономом, щоб зарахувати урок.';
    if (recall) hint = lesson.scale ? 'Уся гама з пам’яті! Спробуй проспівати її.' : 'Уся мелодія з пам’яті! Спробуй ще раз без екрана.';
    if (misses.length) hint = 'Повтори складне місце, а потім спробуй з метрономом.';
    showResult(percent, [
      h('p', {}, `З першого разу — ${plural(clean, 'нота', 'ноти', 'нот')} з ${notes.length}. ${hint}`),
    ], { free: true, practice, misses });
  }

  // Після спроби програємо один такт і чекаємо на кожну ноту без таймера.
  function repeatBar(misses) {
    const errors = lesson.bars.map(() => 0);
    for (const note of misses) errors[note.bar]++;
    const bar = errors.indexOf(Math.max(...errors));
    return h('button', {
      type: 'button', class: 'practice-bar',
      onclick: () => startLearn(barSteps(bar), bar),
    }, `Розібрати такт ${bar + 1}`);
  }

  function barSteps(bar, kinds = ['listen', 'hints']) {
    const from = notes.findIndex((n) => n.bar === bar);
    const to = from + notes.filter((n) => n.bar === bar).length;
    return kinds.map((kind) => ({ kind, from, to }));
  }

  // ---- Фразами ----
  // Апка грає фразу, ти повторюєш її з підказкою, потім з пам'яті; нову фразу склеюєш із попередньою.

  const stepOf = () => run.steps[run.step];
  const STEP_NAMES = { listen: 'Слухай', hints: 'З підказкою', memory: 'З пам’яті' };
  const phraseName = (s) =>
    s.first === s.last ? `фраза ${s.first + 1} з ${phrases.length}` : s.first === 0 && s.last === phrases.length - 1 ? (lesson.scale ? 'уся гама' : 'уся мелодія') : `фрази ${s.first + 1}–${s.last + 1}`;

  function startLearn(steps = learningSteps(phrases), bar = null) {
    begin({ type: 'learn', steps, bar, hits: 0, step: 0, at: 0, slip: false, listening: false, waiting: false });
    enterStep();
  }

  function enterStep() {
    const s = stepOf();
    marks.clear();
    score.reset();
    run.at = s.from;
    run.slip = false;
    hud.progress(run.step / run.steps.length);
    const part = run.bar === null ? phraseName(s) : `такт ${run.bar + 1}`;
    hud.label(`${STEP_NAMES[s.kind]}: ${part}`);
    canvas.classList.toggle('from-memory', s.kind === 'memory');
    fretboard.hideHand();
    if (s.kind === 'listen') {
      listenTo(s, () => {
        run.step++;
        enterStep();
      });
      return;
    }
    pointLearn();
    controls();
  }

  function pointLearn() {
    const s = stepOf();
    const note = notes[run.at];
    if (score.glideTo) score.glideTo(sounds[run.at]);
    else score.moveTo(sounds[run.at]);
    if (s.kind === 'hints') {
      showHand(run.at);
      hud.say(store.settings.hints ? `${fullName(note.name)}: ${describePlace(note)}` : 'Твоя черга');
    } else if (run.at === s.from) {
      hud.say(s.first === s.last ? 'Тепер з пам’яті: ноти сховано' : `З пам’яті: ${phraseName(s)}`);
    }
  }

  /** Ноти прикладу: коли від початку мелодії, яка висота й скільки звучить, у секундах. */
  function soundsOf(from, to, beat) {
    return notes.slice(from, to).map((n, i) => {
      const start = sounds[from + i];
      return { at: start * beat, midi: n.midi ?? RHYTHM_SAMPLE, seconds: (swingBeat(n.start + n.beats, lesson.swing) - start) * beat };
    });
  }

  /** Апка грає ноти кроку, стрічка й рука йдуть разом зі звуком. */
  function listenTo(s, then) {
    run.listening = true;
    controls();
    const beat = 60 / bpm;
    const voice = voiceFor(lesson, store.settings.guitar);
    const from = sounds[s.from];
    const last = notes[s.to - 1];
    const end = swingBeat(last.start + last.beats, lesson.swing);
    const plucks = soundsOf(s.from, s.to, beat);
    engine.warm(plucks, voice);
    const startAt = engine.now + 0.4;
    for (const p of plucks) engine.pluckAt(startAt + p.at - from * beat, p.midi, p.seconds, 0, voice);
    hud.say(`Слухай і стеж за рукою`);
    run.guide = s.from;
    showHand(s.from);
    const current = run;
    const step = () => {
      if (run !== current) return;
      const beatNow = from + (engine.heardNow - startAt) / beat;
      score.moveTo(Math.max(from, beatNow));
      guideAt(beatNow, s.to);
      if (beatNow > end + 0.25) {
        run.listening = false;
        controls();
        then();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    step();
  }

  /** Переслухати фразу посеред кроку: потім крок починається спочатку. */
  function replayPhrase() {
    if (!run || run.listening) return;
    clearTimeout(pause);
    run.waiting = false;
    const s = stepOf();
    marks.clear();
    score.reset();
    canvas.classList.remove('from-memory', 'recall');
    fretboard.hideHand();
    listenTo(s, enterStep);
  }

  function hitLearn({ midi, legato, soft }) {
    const s = stepOf();
    const note = notes[run.at];
    if (Math.abs(midi - note.midi) <= PITCH_TOLERANCE) {
      mark(note.index, 'ok');
      run.streak++;
      run.best = Math.max(run.best, run.streak);
      run.hits++;
      run.at++;
      if (run.at < s.to) pointLearn();
      else passed();
      return 'ok';
    }
    if (legato || soft) return 'ignore';
    run.slip = true;
    run.streak = 0;
    mark(note.index, 'wrong', letterName(nameOf(midi)));
    hud.say(explain(midi, note, lesson.blues), 'bad');
    showHand(run.at, true); // підказка навіть з пам'яті
    return 'bad';
  }

  /** Крок пройдено: без помилок — далі, з помилками — ще раз. */
  function passed() {
    const s = stepOf();
    fretboard.hideHand();
    if (run.slip) {
      hud.say(s.kind === 'memory' ? 'Майже. Ще раз з пам’яті' : 'Ще раз, тепер без помилок', 'time');
    } else {
      run.step++;
      const next = run.steps[run.step];
      const praise = !next
        ? (run.bar === null ? (lesson.scale ? 'Гаму вивчено!' : 'Мелодію вивчено!') : 'Усі ноти такту на місці!')
        : next.kind === 'listen'
          ? 'Чудово. Наступна фраза'
          : next.first !== next.last
            ? next.first === 0 && next.last === phrases.length - 1
              ? 'А тепер усе з пам’яті'
              : 'Так! Тепер разом із попередньою'
            : 'Так! Тепер з пам’яті';
      hud.say(praise, 'ok');
    }
    run.waiting = true;
    controls();
    const current = run;
    pause = setTimeout(() => {
      if (run !== current) return;
      run.waiting = false;
      if (run.step === run.steps.length) finishLearn();
      else enterStep();
    }, 1200);
  }

  function finishLearn() {
    const { bar, steps, best: streak, hits } = run;
    halt();
    hud.progress(1);
    hud.label('');
    controls();
    if (bar !== null) {
      const level = 1 + steps.filter((s) => s.kind === 'memory').length;
      const practice = store.record({ lesson: lesson.id, mode: 'bar', bar, level, streak, hits });
      overlay.replaceChildren(h('div', { class: 'result' },
        h('h2', {}, `Такт ${bar + 1} зіграно без помилок`),
        rewards(practice),
        h('p', {}, 'Тепер зіграй усю вправу. Підготуй пальці до цього місця заздалегідь.'),
        h('div', { class: 'row center' },
          h('button', { type: 'button', class: 'primary', onclick: start }, 'Уся вправа'),
          h('button', { type: 'button', onclick: () => startLearn(steps, bar) }, 'Повторити такт'),
        ),
      ));
      overlay.hidden = false;
      return;
    }
    const practice = store.record({ lesson: lesson.id, mode: 'learn', bpm, tried: levelNow(), streak, hits });
    overlay.replaceChildren(
      h(
        'div',
        { class: 'result' },
        h('h2', {}, lesson.scale ? 'Гаму вивчено' : 'Мелодію вивчено'),
        practiceFeedback(practice),
        h('p', {}, `Усі ${plural(phrases.length, 'фраза', 'фрази', 'фраз')} звучать з пам’яті. Тепер додай метроном: тоді урок зарахується.`),
        h(
          'div',
          { class: 'row center' },
          h('button', { type: 'button', class: 'primary', onclick: () => openStage('tempo') }, 'Грати з метрономом'),
          h('button', { type: 'button', onclick: start }, 'Ще раз'),
        ),
      ),
    );
    overlay.hidden = false;
  }

  // ---- Приклад і підсумок ----

  async function playDemo() {
    await engine.prepare();
    const beat = 60 / bpm;
    const voice = voiceFor(lesson, store.settings.guitar);
    const backing = await prepareBand();
    if (gone || run || !score) return;
    const plucks = soundsOf(0, notes.length, beat);
    engine.warm(plucks, voice);
    const startAt = engine.now + 0.6;
    begin({ type: 'demo', startAt, beat });
    hud.say(melody ? 'Слухай і стеж за рукою' : 'Слухай');
    if (backing) engine.loop(backing, startAt, 1);
    else for (let b = 0; b < totalBeats; b++) engine.click(startAt + b * beat, b % lesson.beats === 0);
    for (const p of plucks) engine.pluckAt(startAt + p.at, p.midi, p.seconds, 0, voice);
    tick();
  }

  function showResult(percent, details, { free = false, level = 0, practice, misses }) {
    hud.say('');
    hud.streak(0);
    const again = h('button', { type: 'button', onclick: start }, 'Ще раз');
    const withClick = free && h('button', { type: 'button', class: misses.length ? '' : 'primary', onclick: () => openStage('tempo') }, 'Грати з метрономом');
    const drill = melody && misses.length > 0 && repeatBar(misses);
    if (drill && (free || !level)) drill.classList.add('primary');
    const mistakes = !free && misses.length > 0;
    const suggested = Math.max(40, bpm - 12);
    const slower = !free && practice && !level && suggested !== bpm &&
      h('button', { type: 'button', onclick: () => {
        bpm = suggested;
        slider.value = String(bpm);
        controls();
        start();
      } }, `Повільніше · ${suggested} BPM`);
    const review =
      mistakes &&
      h('button', {
        type: 'button',
        class: 'quiet',
        onclick: () => {
          overlay.hidden = true;
          draw(true);
        },
      }, 'Показати помилки');
    overlay.replaceChildren(resultPanel(lesson, percent, details, { store, level, counts: !free, practice, actions: [drill, withClick, slower, again, review].filter(Boolean) }));
    overlay.hidden = false;
  }

  const onState = () => {
    if (engine.state === 'error' && run && run.type !== 'demo') showIntro();
  };
  engine.addEventListener('state', onState);

  const highest = Math.max(0, ...notes.map((n) => n.position?.fret ?? 0));
  fretboard.setArea({ ...lesson, view: lesson.position ? [lesson.position - 2, lesson.position + 4] : [0, Math.max(5, highest + 1)] });
  showIntro();

  return {
    element: article,
    neck: melody,
    onNote(note) {
      if (run?.type === 'tempo') return hitTempo(note);
      if (run?.type === 'free') return hitFree(note);
      if (run?.type === 'learn') return run.listening || run.waiting ? 'ignore' : hitLearn(note);
      if (run?.type === 'demo') return 'ignore'; // мікрофон чує колонки
      return undefined;
    },
    onSpace: () => {
      if (run) stop();
      else if (score) start();
      else article.querySelector('.practice-mode.suggested button, .lesson-actions .primary, .notes-gate .primary')?.click();
    },
    destroy() {
      gone = true;
      halt();
      score?.destroy?.();
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
