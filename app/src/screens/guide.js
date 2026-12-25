// Знайомство по кроках: малюнок і пояснення, а де треба — апка слухає й чекає на ноту.

import { chordArt, GUIDE_ART, handArt, stringsArt } from '../art.js';
import { INTERFACE } from '../monitor.js';
import { explain } from '../coach.js';
import { trackOf } from '../lessons.js';
import { guideSeconds } from '../levels.js';
import { PITCH_TOLERANCE } from '../score.js';
import { voiceFor } from '../string.js';
import { describePlace, OPEN_CHORDS, placeNote } from '../theory.js';
import { h, icon, segmented } from '../ui.js';
import { badgeNotice, climbLink, createHud, levelPicker, nextLesson, onwardLink, openLevel, practiceFeedback, setStage, soundTrouble } from './shared.js';

const capital = (s) => s[0].toUpperCase() + s.slice(1);

export function guideScreen({ engine, fretboard, store, showNeck }, lesson, asked) {
  const chosen = openLevel(lesson, store, asked);
  const { level } = chosen;
  const limit = guideSeconds(lesson, level); // вищі рівні: ті самі ноти, але за час
  const trouble = soundTrouble(engine);
  const track = trackOf(lesson);
  const hud = createHud(() => (location.hash = track.href));
  const body = h('div', { class: 'guide' });
  const article = h('article', { class: 'lesson' }, hud.element, trouble.element, body);
  // Кроки лише для електро- чи лише для акустичної гітари показуємо тому, в кого саме така.
  // На вищих рівнях лишається тільки останній крок: пояснення вже знайомі.
  const visible = () => (level > 1 ? lesson.steps.slice(-1) : lesson.steps.filter((s) => !s.only || s.only === store.settings.guitar));
  let steps = visible();
  const saved = level > 1 ? 0 : store.guideStep(lesson.id);
  const resume = steps.findIndex((step) => lesson.steps.indexOf(step) >= saved);
  let at = resume < 0 ? steps.length - 1 : resume;
  let heard = 0;
  let practice = null; // що записано, коли крок закінчено
  let took = 0; // за скільки секунд зіграно останній крок
  let firstAt = 0;
  let slips = 0;
  let demoUntil = 0;
  let exampleTimer;

  function positions(step) {
    return OPEN_CHORDS[step.chord] ?? step.targets?.map((n) => placeNote(n));
  }

  async function playExample(event) {
    if (engine.now < demoUntil) {
      stopExample();
      hud.say('');
      show();
      return;
    }
    const button = event.currentTarget;
    const step = steps[at];
    const sequence = positions(step);
    try {
      await engine.prepare();
    } catch {
      if (button.isConnected) hud.say('Не вдалося відтворити приклад. Перевір вихід звуку.', 'bad');
      return;
    }
    if (!button.isConnected) return;
    engine.silence();
    const voice = voiceFor(lesson, store.settings.guitar);
    const start = engine.now + 0.1;
    const spacing = step.chord ? 0.52 : 0.8;
    sequence.forEach((p, i) => engine.pluckAt(start + i * spacing, p.midi, spacing * 0.9, 0, voice));
    let end = start + sequence.length * spacing;
    if (step.chord) {
      end += 0.3;
      sequence.forEach((p, i) => engine.pluckAt(end + i * 0.036, p.midi, 1.5, 0, voice, 0.34));
      end += 1.8;
    }
    demoUntil = end + 0.3;
    button.replaceChildren(icon('stop'), 'Зупинити приклад');
    hud.say('Послухай приклад. Потім твоя черга');
    clearTimeout(exampleTimer);
    function follow() {
      const elapsed = engine.heardNow - start;
      const note = sequence[Math.floor(elapsed / spacing)];
      if (note) fretboard.showHand(note, OPEN_CHORDS[step.chord]);
      if (engine.now < demoUntil) {
        exampleTimer = setTimeout(follow, 70);
      } else {
        hud.say('');
        show();
      }
    }
    follow();
  }

  function stopExample() {
    clearTimeout(exampleTimer);
    demoUntil = 0;
    engine.silence();
  }

  function show() {
    steps = visible();
    const step = steps[at];
    const last = at === steps.length - 1;
    const next = nextLesson(lesson);
    const slow = practice && limit && took > limit;
    const seconds = took.toFixed(1).replace('.', ',');
    const targets = positions(step);
    const target = targets?.[heard];
    showNeck(Boolean(targets)); // поки лише читаємо, гриф не потрібен
    const ready = !targets || heard === targets.length;
    hud.progress((at + (targets ? heard / targets.length : 1)) / steps.length);
    hud.label(targets ? `${heard} з ${targets.length} зіграно${limit && !practice ? ` · за ${limit} с` : ''}` : '');

    if (target) {
      fretboard.showHand(target, OPEN_CHORDS[step.chord]);
      if (!hud.feedback.dataset.status) hud.say(engine.state === 'on' ? `${capital(describePlace(target))}` : 'Увімкни гітару, і апка почне слухати');
    } else {
      fretboard.hideHand();
      if (slow) hud.say(`${seconds} с. Треба встигнути за ${limit} с`, 'time');
      else hud.say(ready && targets ? (limit ? `Зіграно за ${seconds} с` : 'Чудово, все почуто') : '', targets ? 'ok' : '');
    }

    const electric = store.settings.guitar === 'electric';
    let art;
    if (step.chord) art = chordArt(step.chord, target?.position.string);
    else if (step.art) art = GUIDE_ART[step.art](store.settings.guitar);
    else if ((target ?? targets.at(-1)).finger) art = handArt(target && [target.finger]);
    else art = stringsArt(target?.position.string);
    const title = h('h1', { tabindex: -1 }, step.title);
    const restoreGuitar = document.activeElement?.matches('.guide input[type="radio"]');
    body.replaceChildren(
      h('div', { class: 'guide-art' }, art),
      h(
        'div',
        { class: 'guide-text' },
        h('div', { class: 'guide-heading' },
          h('p', { class: 'guide-context' }, h('span', {}, step.chord ? lesson.goal : lesson.title), steps.length > 1 && h('span', {}, `Крок ${at + 1} з ${steps.length}`)),
          title,
        ),
        h('p', { class: 'lesson-text' }, slow ? 'Усі ноти на місці, лишилося зібрати їх швидше. Переставляй пальці заздалегідь: поки звучить одна нота, готуй наступну.' : practice && step.success ? step.success : limit ? `Ті самі ноти, але без зупинок: від першої до останньої — за ${limit} с. Час піде з першої ноти.` : step.text),
        last && targets && levelPicker(lesson, store, chosen),
        practiceFeedback(practice),
        step.choose === 'guitar' &&
          segmented('Яка в тебе гітара', [['electric', 'Електрогітара'], ['acoustic', 'Акустична']], store.settings.guitar, (guitar) => {
            store.set({ guitar });
            engine.monitor.refreshTone();
            show();
          }),
        target && step.unplugged && electric && !INTERFACE.test(engine.deviceLabel ?? '') && h('p', { class: 'muted' }, step.unplugged),
        targets &&
          h(
            'ol',
            { class: 'targets', 'aria-label': 'Послідовність нот' },
            targets.map((t, i) => h('li', { class: `${i < heard ? 'done' : ''}${i === heard ? ' now' : ''}`, 'aria-current': i === heard && 'step' },
              h('span', { class: `dot f${t.finger}`, 'aria-hidden': 'true' }, i < heard ? icon('check') : String(step.chord ? t.position.string : t.finger || t.position.string)),
              h('span', { class: 'sr-only' }, `${capital(describePlace(t))}${i < heard ? '. Зіграно' : ''}`),
            )),
          ),
        // Урок зараховано — далі важливіші кнопки, приклад повернеться з «Ще раз».
        targets && !(last && practice && !slow) && h('div', { class: 'guide-example' },
          target && h('p', { class: 'place' }, capital(describePlace(target))),
          h('button', { type: 'button', onclick: playExample }, icon('listen'), 'Послухати приклад'),
        ),
        step.link && h('a', { class: 'button', href: step.link[0] }, step.link[1]),
        h(
          'div',
          { class: 'row' },
          practice && h('button', { type: 'button', class: slow ? 'primary' : '', onclick: () => go(at) }, 'Ще раз'),
          practice && !slow && climbLink(lesson, store, level),
          at > 0 && !practice && h('button', { type: 'button', class: 'quiet', onclick: () => go(at - 1) }, 'Назад'),
          target && engine.state !== 'on' && h('button', { type: 'button', class: 'primary', disabled: engine.state === 'starting', onclick: () => engine.enable() }, engine.state === 'starting' ? 'Вмикаю…' : 'Увімкнути гітару'),
          last
            ? practice && !slow ? onwardLink(lesson, store, level) : h('a', { class: 'button', href: next ? `#/lesson/${next.id}` : track.href }, 'Пропустити без заліку')
            : h('button', { type: 'button', class: ready ? 'primary' : 'quiet', onclick: () => go(at + 1) }, ready ? 'Далі' : 'Пропустити'),
        ),
      ),
    );
    if (restoreGuitar) body.querySelector('input:checked')?.focus({ preventScroll: true });
    return title;
  }

  function go(step) {
    stopExample();
    badgeNotice.hide();
    practice = null;
    at = step;
    if (level === 1) store.setGuideStep(lesson.id, lesson.steps.indexOf(steps[at]));
    heard = 0;
    slips = 0;
    hud.say('');
    show().focus({ preventScroll: true });
    body.scrollTop = 0;
  }

  const onState = () => {
    stopExample();
    hud.say('');
    show();
  };
  engine.addEventListener('state', onState);
  setStage(true);
  show();

  return {
    element: article,
    neck: Boolean(steps[at].targets),
    onNote({ time, midi, legato, soft }) {
      if (engine.now < demoUntil) return 'ignore';
      const targets = positions(steps[at]);
      const place = targets?.[heard];
      if (!place) return undefined;
      if (Math.abs(midi - place.midi) <= PITCH_TOLERANCE) {
        if (!heard) firstAt = time;
        heard++;
        if (heard === targets.length && at === steps.length - 1) {
          took = time - firstAt;
          const fast = !limit || took <= limit;
          practice = store.record({ lesson: lesson.id, mode: 'scored', percent: fast ? 100 : Math.round((100 * limit) / took), tried: level, level: fast ? level : 0, streak: slips ? 0 : heard, hits: heard });
        }
        hud.say('Так!', 'ok');
        show();
        return 'ok';
      }
      if (legato || soft) return 'ignore';
      slips++;
      hud.say(explain(midi, place), 'bad');
      return 'bad';
    },
    onSpace: () => at < steps.length - 1 && go(at + 1),
    destroy() {
      stopExample();
      engine.removeEventListener('state', onState);
      trouble.destroy();
    },
  };
}
