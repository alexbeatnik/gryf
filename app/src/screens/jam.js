// Джем: гурт грає квадрат, людина імпровізує, апка стежить за гамою або влучанням в акорди.

import { renderBacking } from '../backing.js';
import { judgeJam, noteRole } from '../blues.js';
import { PASS_PERCENT } from '../lessons.js';
import { levelAt, tempos } from '../levels.js';
import { bluesScale, boxPositions, chordName, fingerFor, fullName, midiToName, parseChord, parseNote, pitchClass } from '../theory.js';
import { h, icon, plural, segmented } from '../ui.js';
import { createHud, lessonHeader, levelPicker, openLevel, resultPanel, setStage, soundTrouble } from './shared.js';

const ENOUGH_NOTES = 12; // на один квадрат

export function jamScreen({ engine, fretboard, store, warmUp }, lesson, asked) {
  const key = pitchClass(parseNote(`${lesson.jam.key}4`).midi);
  const { chords, beats } = lesson;
  const trouble = soundTrouble(engine);
  let bpm = tempos(lesson)[openLevel(lesson, store, asked).level - 1];
  const levels = h('div');
  let loops = 2;
  let run = null;
  let raf = 0;
  let preparing = false;
  let gone = false;

  const cells = chords.map((c, i) => h('li', {}, h('small', {}, String(i + 1)), h('strong', {}, c)));
  const form = h('ol', { class: 'form', 'aria-label': 'Квадрат: дванадцять тактів' }, cells);
  const hud = createHud(stop);
  const { say } = hud;
  const article = h('article', { class: 'lesson' });
  const main = h('button', { type: 'button', class: 'primary big', onclick: start }, icon('play'), 'Почати');
  const bpmText = h('output', {});
  const slider = h('input', { type: 'range', min: '50', max: '130', step: '2', value: String(bpm), oninput: (e) => showTempo(Number(e.target.value)) });
  const loopChoice = segmented('Скільки квадратів', [[1, '1 квадрат'], [2, '2'], [4, '4']], loops, (n) => (loops = n));

  function showScale(chord) {
    const tones = parseChord(chord).tones;
    const all = [...new Set([...bluesScale(key), ...(lesson.jam.goal === 'changes' ? tones : [])])];
    fretboard.showPattern(boxPositions(all, lesson.position).map((p) => ({ ...p, finger: fingerFor(p.fret, lesson.position), strong: lesson.jam.goal === 'changes' ? tones.includes(pitchClass(p.midi)) : pitchClass(p.midi) === key })));
  }

  function showTempo(value) {
    bpm = value;
    bpmText.textContent = `${bpm} уд/хв`;
    levels.replaceChildren(levelPicker(lesson, store, { level: levelAt(lesson, bpm), missing: [] }));
  }

  function showIntro(result = null) {
    setStage(false);
    showTempo(bpm);
    showScale(chords[0]);
    article.replaceChildren(
      lessonHeader(lesson, store, { level: levelAt(lesson, bpm), levels, facts: [`${plural(chords.length, 'такт', 'такти', 'тактів')} у квадраті`] }),
      trouble.element,
      result ?? '',
      h('section', { class: 'lesson-section' },
        h('h2', {}, 'Налаштування джему'),
        h('div', { class: 'row jam-settings' }, main, loopChoice, h('label', { class: 'tempo' }, h('span', {}, 'Темп'), slider, bpmText)),
        h('p', { class: 'muted' }, 'Грай у навушниках, інакше мікрофон почує гурт замість тебе. На грифі внизу всі ноти, які тут пасують: колір каже палець, а яскраві звучать найпевніше.'),
        form,
      ),
    );
  }

  async function start() {
    if (run) return;
    if (engine.state !== 'on' && !(await engine.enable())) return;
    if (gone || !(await warmUp(lesson))) return;
    await engine.prepare();
    if (gone || run || preparing) return;
    preparing = true;
    setStage(true);
    cells.forEach((c) => (c.className = ''));
    article.replaceChildren(hud.element, h('div', { class: 'canvas padded' }, form), h('div', { class: 'transport' }, h('button', { type: 'button', class: 'primary big', onclick: stop }, icon('stop'), 'Зупинити')));
    hud.progress(0);
    say('Гурт налаштовується…');
    const backing = await renderBacking({ chords, beats, bpm, swing: lesson.swing, groove: lesson.groove, sampleRate: engine.ctx.sampleRate });
    if (gone || !preparing) return;
    preparing = false;
    const beat = 60 / bpm;
    const startAt = engine.now + 0.25 + beats * beat;
    for (let b = -beats; b < 0; b++) engine.click(startAt + b * beat, b === -beats);
    engine.loop(backing, startAt, loops);
    run = { startAt, beat, hits: [], bar: -1, all: Array(loops).fill(chords).flat() };
    say('');
    tick();
  }

  function stop() {
    cancelAnimationFrame(raf);
    engine.silence();
    run = null;
    preparing = false;
    cells.forEach((c) => (c.className = ''));
    showIntro();
  }

  function tick() {
    const beatNow = (engine.heardNow - run.startAt) / run.beat;
    hud.progress(beatNow / (run.all.length * beats));
    if (beatNow < 0) {
      const count = Math.floor(beatNow + beats) + 1;
      if (count > 0) say(String(count), 'count');
    } else {
      const bar = Math.floor(beatNow / beats);
      if (bar !== run.bar && bar < run.all.length) {
        run.bar = bar;
        const here = bar % chords.length;
        cells.forEach((c, i) => c.classList.toggle('now', i === here));
        showScale(chords[here]);
        if (hud.feedback.dataset.status === 'count') say('Твоє соло');
      }
      // Останню ноту розпізнаємо трохи пізніше, ніж вона прозвучала.
      if ((engine.now - engine.latency - run.startAt) / run.beat > run.all.length * beats + 0.5) return finish();
    }
    raf = requestAnimationFrame(tick);
  }

  function finish() {
    cancelAnimationFrame(raf);
    const r = judgeJam(run.hits, { chords: run.all, key, bpm, beats });
    run = null;
    cells.forEach((c) => (c.className = ''));
    if (r.notes < ENOUGH_NOTES * loops * 0.5) {
      showIntro(h('div', { class: 'result' }, h('p', {}, r.notes ? `Почуто лише ${plural(r.notes, 'ноту', 'ноти', 'нот')}. Цього замало, щоб оцінити соло: спробуй ще раз і грай сміливіше.` : 'Я не почула жодної ноти. Перевір індикатор рівня вгорі праворуч.')));
      return;
    }
    const byScale = lesson.jam.goal === 'scale';
    const percent = byScale ? r.insidePercent : r.changesPercent;
    const tried = levelAt(lesson, bpm);
    const level = percent >= PASS_PERCENT ? tried : 0;
    const practice = store.record({ lesson: lesson.id, mode: 'scored', percent, bpm, tried, level, hits: r.inside });
    if (!byScale) {
      for (const c of r.changes) {
        const cell = cells[c.bar % chords.length];
        if (!cell.classList.contains('missed')) cell.className = c.hit ? 'hit' : 'missed';
      }
    }
    const hits = r.changes.filter((c) => c.hit).length;
    showIntro(
      resultPanel(lesson, percent, [
        h('p', {}, byScale ? `У гамі або акорді: ${r.inside} з ${r.notes} нот.` : `Зміна акорду зустріла його ноту: ${hits} з ${r.changes.length} разів. У гамі: ${r.insidePercent} %.`),
        r.longestRest < 2 && h('p', {}, 'Ти граєш без жодної паузи. Спробуй замовкати на дві долі після кожної фрази: у тиші наступна звучить сильніше.'),
        !byScale && percent < 80 && h('p', {}, 'Готуй ноту заздалегідь: за такт до зміни вже знай, куди поставиш палець.'),
      ].filter(Boolean), { store, level, practice }),
    );
  }

  const onState = () => engine.state === 'error' && (run || preparing) && stop();
  engine.addEventListener('state', onState);
  fretboard.setArea({ ...lesson, view: [lesson.position - 2, lesson.position + 4] });
  showIntro();

  return {
    element: article,
    neck: true,
    onNote({ time, midi, legato, soft }) {
      if (!run) return undefined;
      const at = time - engine.latency - run.startAt;
      if (at < -run.beat / 2 || legato) return 'ignore';
      const bar = Math.min(run.all.length - 1, Math.max(0, Math.floor(at / (run.beat * beats) + 0.02)));
      const chord = run.all[bar];
      const role = noteRole(midi, chord, key);
      if (soft && role === 'out') return 'ignore'; // струни, що дзвенять, б'ються між собою
      run.hits.push({ time: at, midi });
      const name = fullName(midiToName(Math.round(midi), true));
      if (role === 'out') say(`${name} — поза гамою`, 'bad');
      else say(role === 'chord' ? `${name} — нота акорду ${chordName(chord)}` : name, 'ok');
      return role === 'out' ? 'bad' : 'ok';
    },
    onSpace: () => (run || preparing ? stop() : start()),
    destroy() {
      gone = true;
      cancelAnimationFrame(raf);
      run = null;
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
