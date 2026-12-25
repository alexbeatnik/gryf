// Запитання про ноти, на які відповідають без гітари. Чистий код: що спитати, що правильно і як пояснити помилку.
//
// Запитання має ключ «вид:про що»: за ним ведемо рахунок і частіше питаємо те, що не вдається.
//   next, prev  — яка нота далі чи перед цією           next:C
//   name, letter — літера -> назва, назва -> літера       name:G
//   read        — нота на стані -> назва                 read:E3
//   where       — місце на грифі -> назва                where:F4
//   find        — назва й струна -> місце на грифі        find:F4
//   locate      — нота на стані -> місце на грифі         locate:F4
//   length      — вигляд ноти -> скільки долей триває      length:q.
//   ear         — дві ноти поспіль: друга вища, нижча чи така сама  ear:up

import { pickNote } from './score.js';
import { describePlace, describePosition, fullName, midiToName, parseNote, placeNote, solfege, STRINGS } from './theory.js';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LENGTHS = { w: ['ціла', '4 долі'], 'h.': ['половинна з крапкою', '3 долі'], h: ['половинна', '2 долі'], 'q.': ['чверть із крапкою', '1½ долі'], q: ['чверть', '1 доля'], e: ['вісімка', '½ долі'], s: ['шістнадцята', '¼ долі'] };
const EARS = { up: 'Вища', same: 'Така сама', down: 'Нижча' };
/** Види, де відповідь — місце на грифі. */
const ON_NECK = ['find', 'locate'];
/** Види, де питаємо кожну ноту з набору уроку. */
const FROM_POOL = ['read', 'where', 'find', 'locate'];

export const usesNeck = (lesson) => lesson.ask.some((kind) => FROM_POOL.includes(kind));
export const answersOnNeck = (lesson) => lesson.ask.some((kind) => ON_NECK.includes(kind));

const word = (letter) => solfege(`${letter}4`);
const pitchName = (name) => name.replace(/\d/, ''); // «F#4» -> «F#»
const choose = (list, random) => list[Math.floor(random() * list.length)];

/** Усі запитання уроку. */
export function questionKeys(lesson) {
  return lesson.ask.flatMap((kind) => {
    if (FROM_POOL.includes(kind)) return lesson.pool.map((name) => `${kind}:${name}`);
    if (kind === 'length') return lesson.values.map((value) => `${kind}:${value}`);
    if (kind === 'ear') return Object.keys(EARS).map((way) => `${kind}:${way}`);
    return LETTERS.map((letter) => `${kind}:${letter}`);
  });
}

/** Наступне запитання: частіше те, де були помилки, і не двічі поспіль. На слух повтор можливий, інакше відповідь вгадувалась би. */
export function nextQuestion(lesson, stats, previous = null, random = Math.random, keys = questionKeys(lesson)) {
  const key = pickNote(keys, stats, lesson.ask.includes('ear') ? null : previous, random);
  return makeQuestion(key, lesson, random);
}

const noteOptions = (pool) =>
  (pool.every((name) => name.includes('#')) ? [...new Set(pool.map(pitchName))].sort((a, b) => LETTERS.indexOf(a[0]) - LETTERS.indexOf(b[0])) : LETTERS)
    .map((id) => ({ id, label: word(id) }));

/**
 * { key, kind, title, options | null, answer, place?, value?, sounds }.
 * options немає, коли відповідають на грифі; place — нота з місцем; sounds — висоти, які варто почути.
 */
export function makeQuestion(key, lesson, random = Math.random) {
  const [kind, about] = key.split(':');
  if (FROM_POOL.includes(kind)) {
    const place = placeNote(about, lesson.position);
    const { string } = place.position;
    const base = { key, kind, place, answer: pitchName(about), sounds: [place.midi] };
    if (kind === 'read') return { ...base, title: 'Яка це нота?', options: noteOptions(lesson.pool) };
    if (kind === 'where') return { ...base, title: 'Яка нота в цьому місці?', options: noteOptions(lesson.pool) };
    if (kind === 'find') return { ...base, title: `Де ${solfege(about)} на ${string} струні?`, options: null };
    return { ...base, title: 'Де ця нота на грифі?', options: null };
  }
  if (kind === 'length') {
    const options = lesson.values.map((id) => ({ id, label: LENGTHS[id][1] }));
    return { key, kind, title: 'Скільки триває ця нота?', options, answer: about, value: about, sounds: [] };
  }
  if (kind === 'ear') {
    const first = 50 + Math.floor(random() * 10);
    const gap = about === 'same' ? 0 : choose(lesson.gaps, random) * (about === 'up' ? 1 : -1);
    return { key, kind, title: 'Друга нота вища чи нижча за першу?', options: Object.entries(EARS).map(([id, label]) => ({ id, label })), answer: about, sounds: [first, first + gap] };
  }
  const at = LETTERS.indexOf(about);
  if (kind === 'next' || kind === 'prev') {
    const answer = LETTERS[(at + (kind === 'next' ? 1 : 6)) % 7];
    return { key, kind, title: `Яка нота ${kind === 'next' ? 'йде після' : 'стоїть перед'} ${kind === 'next' ? '' : 'нотою '}${word(about)}?`.replace('  ', ' '), options: LETTERS.map((id) => ({ id, label: word(id) })), answer, sounds: scaleSounds(about, answer, kind) };
  }
  const byLetter = kind === 'name';
  return {
    key, kind, answer: about, sounds: [parseNote(`${about}4`).midi],
    title: byLetter ? `Як звати ноту ${about}?` : `Якою літерою пишуть ${word(about)}?`,
    options: LETTERS.map((id) => ({ id, label: byLetter ? word(id) : id })),
  };
}

/** Дві сусідні ноти в тому порядку, в якому про них питали. */
function scaleSounds(from, to, kind) {
  const a = parseNote(`${from}3`).midi;
  const b = parseNote(`${to}3`).midi;
  if (kind === 'next') return [a, b < a ? b + 12 : b];
  return [b > a ? a + 12 : a, b];
}

/** answer — id варіанта або місце на грифі { string, fret, midi }. */
export function isRight(question, answer) {
  if (question.kind === 'find') return answer.string === question.place.position.string && answer.midi === question.place.midi;
  if (question.kind === 'locate') return answer.midi === question.place.midi; // та сама висота буває на кількох струнах
  return answer === question.answer;
}

/** Де нота стоїть на стані: «на 2 лінійці знизу». */
export function staffPlace(name) {
  const at = parseNote(name).step + 7 - 30; // від нижньої лінійки, гітару пишуть октавою вище
  if (at === -1) return 'одразу під нижньою лінійкою';
  if (at === 9) return 'одразу над верхньою лінійкою';
  if (at > 9) return `на ${Math.floor((at - 8) / 2)} додатковій лінійці над станом${at % 2 ? ', над нею' : ''}`;
  if (at < -1) return at % 2 ? `під ${(-at - 1) / 2} додатковою лінійкою` : `на ${-at / 2} додатковій лінійці під станом`;
  return at % 2 ? `між ${(at + 1) / 2} і ${(at + 3) / 2} лінійками` : `на ${at / 2 + 1} лінійці знизу`;
}

/** Як дійти до місця від відкритої струни: «Відкрита — Мі, 1 лад — Фа». */
function pathTo({ string, fret }) {
  const { name, midi } = STRINGS[string - 1];
  if (!fret) return `Відкрита ${string} струна — ${solfege(name)}`;
  if (fret > 5) return null;
  const steps = Array.from({ length: fret }, (_, i) => `${i + 1} лад — ${solfege(midiToName(midi + i + 1))}`);
  return `Відкрита ${string} струна — ${solfege(name)}, далі ${steps.join(', ')}`;
}

/** Чому відповідь не та і як запам'ятати. picked — те, що вибрали, або null, коли вийшов час. */
export function explainAnswer(question, picked = null) {
  const { kind, answer, place } = question;
  const [, about] = question.key.split(':');
  const row = LETTERS.map(word).join(', ');
  switch (kind) {
    case 'next':
      return `Після ${word(about)} йде ${word(answer)}. Порядок завжди той самий: ${row} — і знову До.`;
    case 'prev':
      return `Перед ${word(about)} стоїть ${word(answer)}. Порядок завжди той самий: ${row} — і знову До.`;
    case 'name':
    case 'letter':
      return `${answer} — це ${word(answer)}. Абетка починається з Ля: A — Ля, B — Сі, C — До, D — Ре, E — Мі, F — Фа, G — Соль.`;
    case 'read':
      return `Це ${fullName(place.name)}: ${staffPlace(place.name)}. На грифі — ${describePosition(place.position)}.`;
    case 'where':
      return [`Це ${fullName(place.name)}.`, pathTo(place.position) && `${pathTo(place.position)}.`].filter(Boolean).join(' ');
    case 'length':
      return `Це ${LENGTHS[answer][0]}: ${LENGTHS[answer][1]}.${answer.endsWith('.') ? ' Крапка додає половину тривалості.' : ''}`;
    case 'ear':
      return answer === 'same' ? 'Обидві ноти однакові.' : `Друга нота ${EARS[answer].toLowerCase()}. Проспівай обидві: голос ${answer === 'up' ? 'піднімається' : 'опускається'}.`;
    default:
      return explainPlace(place, picked);
  }
}

function explainPlace(place, picked) {
  const goal = `${solfege(place.name)} — ${describePlace(place)}`;
  if (!picked) return `${goal}.`;
  const here = solfege(midiToName(picked.midi));
  if (picked.string !== place.position.string) {
    const apart = picked.midi - place.midi;
    if (apart && apart % 12 === 0) return `Це теж ${here}, але октавою ${apart > 0 ? 'вище' : 'нижче'}. Треба ${describePlace(place)}.`;
    return `Тут ${here}, ${picked.string} струна. ${goal}.`;
  }
  const off = place.position.fret - picked.fret;
  const count = Math.abs(off);
  return `Тут ${here}. ${solfege(place.name)} — на ${count} ${count === 1 ? 'лад' : count < 5 ? 'лади' : 'ладів'} ${off > 0 ? 'ближче до корпусу' : 'ближче до голівки'}: ${describePosition(place.position)}.`;
}

/** Що показати на картках перед вправою: пари «ліворуч — праворуч». Порожньо, коли є картки нот. */
export function memoCards(lesson) {
  if (lesson.ask.includes('name') || lesson.ask.includes('letter')) return ['A', 'B', ...LETTERS.slice(0, 5)].map((l) => [l, word(l)]);
  if (lesson.ask.includes('next') || lesson.ask.includes('prev')) return LETTERS.map((l, i) => [String(i + 1), word(l)]);
  if (lesson.values) return lesson.values.map((value) => [value, LENGTHS[value][1], LENGTHS[value][0]]);
  return [];
}
