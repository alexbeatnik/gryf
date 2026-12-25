import { AudioEngine } from './audio.js';
import { createFretboard } from './fretboard.js';
import { monitorButton } from './monitor-panel.js';
import { LESSONS, TRACKS, trackOf } from './lessons.js';
import { badgesScreen } from './screens/badges.js';
import { bendScreen } from './screens/bend.js';
import { guideScreen } from './screens/guide.js';
import { homeScreen } from './screens/home.js';
import { jamScreen } from './screens/jam.js';
import { notebookScreen } from './screens/notebook.js';
import { learnNotesScreen, notesScreen } from './screens/notes.js';
import { playScreen } from './screens/play.js';
import { quizScreen } from './screens/quiz.js';
import { badgeNotice, setStage } from './screens/shared.js';
import { soundScreen } from './screens/sound.js';
import { tunerScreen } from './screens/tuner.js';
import { warmupScreen } from './screens/warmup.js';
import { store } from './store.js';
import { h, icon } from './ui.js';
import { createUpdateNotice } from './update-notice.js';

const engine = new AudioEngine();
const fretboard = createFretboard();
const neck = document.getElementById('neck');
const screen = document.getElementById('screen');
const app = { engine, fretboard, store, updateNotice: createUpdateNotice(), returnTo: null, warmUp, showNeck: (on) => (neck.hidden = !on) };
document.documentElement.dataset.platform = window.desktop?.platform ?? '';

// ---- Шапка: розділи та індикатор входу ----

const links = {
  lessons: h('a', { href: '#/' }, icon('lessons'), 'Уроки'),
  notes: h('a', { href: '#/notes' }, icon('note'), 'Ноти'),
  badges: h('a', { href: '#/badges' }, icon('medal'), 'Бейджі'),
  tuner: h('a', { href: '#/tuner' }, icon('tuner'), 'Тюнер'),
  sound: h('a', { href: '#/sound' }, icon('sound'), 'Звук'),
};
const levelBar = h('span', { class: 'level-fill' });
const inputText = h('span', { class: 'input-text' });
const inputButton = h(
  'button',
  {
    class: 'input',
    type: 'button',
    onclick: () => (engine.state === 'on' ? (location.hash = '#/sound') : engine.enable()),
  },
  icon('plug'),
  h('span', { class: 'level' }, levelBar),
  inputText,
);
document.getElementById('top').append(h('a', { href: '#/', class: 'brand' }, h('span', {}, icon('pick')), 'Гриф'), h('nav', { 'aria-label': 'Розділи' }, Object.values(links)), monitorButton(engine), inputButton);
neck.append(fretboard.element);
document.body.append(badgeNotice.element);
store.onBadges = badgeNotice.show;

function showInput() {
  const text = { off: 'Увімкнути гітару', starting: 'Вмикаю…', on: engine.deviceLabel, error: 'Немає звуку — увімкнути' };
  inputText.textContent = text[engine.state];
  inputButton.title = text[engine.state];
  inputButton.dataset.state = engine.state;
  if (engine.state !== 'on') levelBar.style.transform = 'scaleX(0)';
}
engine.addEventListener('state', showInput);
engine.addEventListener('meter', ({ detail }) => {
  const db = 20 * Math.log10(Math.max(detail.peaks[detail.channel], 1e-5));
  levelBar.style.transform = `scaleX(${Math.min(1, Math.max(0, (db + 60) / 60))})`;
  levelBar.classList.toggle('hot', db > -1);
});
showInput();

// ---- Екрани ----

const LESSON_SCREENS = { guide: guideScreen, notes: notesScreen, rhythm: playScreen, melody: playScreen, bend: bendScreen, jam: jamScreen, quiz: quizScreen };

let current = null;
let guest = null; // розминка замість поточного екрана: { screen, close(чи йдемо далі до вправи) }
let warmedFor = null; // перед цією вправою розминку вже пропонували

/**
 * Розминка перед вправою. Урок лишається під нею таким, як був, і повертається після неї.
 * true — можна починати вправу, false — людина пішла на інший екран.
 */
async function warmUp(lesson = null) {
  const place = lesson?.id ?? location.hash;
  if (guest) return false;
  if (warmedFor === place || !store.warmupDue()) return true;
  warmedFor = place;
  store.touch();
  const restore = fretboard.snapshot();
  const go = await new Promise((resolve) => {
    const close = (answer) => {
      guest.screen.destroy();
      guest = null;
      resolve(answer);
    };
    guest = { screen: warmupScreen(app, { lesson, onDone: close }), close };
    app.showNeck(true);
    show(guest.screen);
  });
  if (!go) return false;
  screen.replaceChildren(current.element);
  restore();
  app.showNeck(Boolean(current.neck));
  return true;
}

function show(next, focus = true) {
  screen.replaceChildren(next.element);
  if (focus) screen.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function openScreen() {
  const changing = current !== null;
  const [, section, id, part] = location.hash.split('/'); // #/lesson/<урок>/<рівень 1–3 або notes>
  guest?.close(false);
  current?.destroy?.();
  engine.silence();
  fretboard.clear();
  setStage(false);

  const lesson = section === 'lesson' && LESSONS.find((l) => l.id === id);
  const track = lesson ? trackOf(lesson) : TRACKS.find((t) => t.id === section);
  if (lesson && part === 'notes') current = learnNotesScreen(app, lesson);
  else if (lesson) current = LESSON_SCREENS[lesson.kind](app, lesson, /^[123]$/.test(part) ? Number(part) : null);
  else if (section === 'notes') current = notebookScreen(app);
  else if (section === 'badges') current = badgesScreen(app);
  else if (section === 'tuner') current = tunerScreen(app);
  else if (section === 'sound') current = soundScreen(app);
  else if (section === 'warmup') current = warmupScreen(app, { onDone: () => (location.hash = links.lessons.getAttribute('href')) });
  else current = homeScreen(app, track ?? TRACKS[0]);
  // З тюнера чи налаштувань можна повернутися до уроку, з якого туди пішли.
  if (lesson) app.returnTo = location.hash;
  else if (!links[section]) app.returnTo = null;
  if (track) links.lessons.href = track.href;

  for (const [name, a] of Object.entries(links)) {
    if (a === (links[section] ?? links.lessons)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  app.showNeck(Boolean(current.neck));
  show(current, changing);
}

engine.addEventListener('note', ({ detail }) => {
  // Екран вирішує, правильна нота чи ні; якщо йому байдуже — просто показуємо почуте.
  const verdict = (guest?.screen ?? current)?.onNote?.(detail);
  if (verdict !== 'ignore') fretboard.showHeard(detail.midi, verdict ?? 'heard');
});
engine.addEventListener('frame', ({ detail }) => !guest && current?.onFrame?.(detail));

window.addEventListener('hashchange', openScreen);
// Посилання на той самий екран (наприклад, інший темп того ж рівня) відкриває його заново.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (link && !e.defaultPrevented && link.getAttribute('href') === location.hash) openScreen();
});
window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.repeat) return;
  if (e.key === 'Escape' && document.body.classList.contains('stage')) {
    const menu = document.querySelector('details[open]');
    if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus();
    } else screen.querySelector('.hud .round')?.click();
    return;
  }
  const shown = guest?.screen ?? current;
  if (shown?.onKey?.(e)) return e.preventDefault();
  if (!shown?.onSpace || e.code !== 'Space' || e.target.closest('input, textarea, select, button, a, summary, [contenteditable]')) return;
  e.preventDefault();
  shown.onSpace();
});

openScreen();
if (store.settings.autoStart) engine.enable();
