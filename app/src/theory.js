// Ноти, висоти та гриф. Усі назви тут — як звучить (E2 = відкрита шоста струна).
// На нотному стані гітару пишуть на октаву вище; це робить notation.js.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SOLFEGE = { C: 'До', D: 'Ре', E: 'Мі', F: 'Фа', G: 'Соль', A: 'Ля', B: 'Сі' };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// У блюзі в Ля знижені ступені звуть бемолями (Мі♭, а не Ре♯), а терції акордів — дієзами.
const BLUES_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const mod12 = (n) => ((n % 12) + 12) % 12;

/** Струни від першої (тонкої) до шостої. */
export const STRINGS = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'].map((name, i) => ({
  number: i + 1,
  name,
  midi: parseNote(name).midi,
}));

export function parseNote(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Незрозуміла нота: ${name}`);
  const [, letter, accidental, octaveText] = m;
  const octave = Number(octaveText);
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return {
    letter,
    accidental,
    octave,
    midi: 12 * (octave + 1) + SEMITONE[letter] + shift,
    step: octave * 7 + LETTERS.indexOf(letter), // діатонічний номер для нотного стану
  };
}

export function midiToName(midi, blues = false) {
  return (blues ? BLUES_NAMES : SHARP_NAMES)[mod12(midi)] + (Math.floor(midi / 12) - 1);
}

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

const pretty = (letter, accidental) =>
  letter + (accidental === '#' ? '♯' : accidental === 'b' ? '♭' : '');

/** «Соль♯» */
export function solfege(name) {
  const { letter, accidental } = parseNote(name);
  return SOLFEGE[letter] + (accidental === '#' ? '♯' : accidental === 'b' ? '♭' : '');
}

/** «G♯» */
export function letterName(name) {
  const { letter, accidental } = parseNote(name);
  return pretty(letter, accidental);
}

/** «Соль (G)» */
export function fullName(name) {
  return `${solfege(name)} (${letterName(name)})`;
}

/** Усі місця на грифі, де живе ця висота. */
export function positionsOf(midi, maxFret = 12) {
  return STRINGS.map((s) => ({ string: s.number, fret: midi - s.midi })).filter(
    (p) => p.fret >= 0 && p.fret <= maxFret,
  );
}

/** Найзручніше місце біля голівки грифа: найменший лад. */
export function homePosition(midi) {
  const all = positionsOf(midi, 24);
  if (!all.length) return null;
  return all.reduce((best, p) => (p.fret < best.fret ? p : best));
}

const BOX_SPAN = 3; // чотири лади поспіль, по пальцю на лад

/** Місце в позиції, що починається з ладу base. Без base — біля голівки грифа. */
export function positionFor(midi, base = null) {
  if (base === null) return homePosition(midi);
  const outside = (p) => Math.max(base - p.fret, p.fret - base - BOX_SPAN, 0);
  const all = positionsOf(midi, 24);
  return all.length ? all.reduce((best, p) => (outside(p) < outside(best) ? p : best)) : null;
}

/** Пальці лівої руки: номер, назва. Великий не рахується, 0 — відкрита струна. */
export const FINGERS = ['', 'вказівний', 'середній', 'безіменний', 'мізинець'];

/** По пальцю на лад, починаючи з ладу base. */
export function fingerFor(fret, base = null) {
  return fret === 0 ? 0 : Math.min(4, Math.max(1, fret - (base ?? 1) + 1));
}

/** Нота разом із місцем на грифі та пальцем. */
export function placeNote(name, base = null) {
  const { midi } = parseNote(name);
  const position = positionFor(midi, base);
  return { name, midi, position, finger: fingerFor(position.fret, base) };
}

// Від баса до першої струни. У формі акорду пальці залишаються на місці.
function openChord(names, fingers) {
  return names.map((name, i) => ({ ...placeNote(name), finger: fingers[i] }));
}

export const OPEN_CHORDS = {
  Em: openChord(['E2', 'B2', 'E3', 'G3', 'B3', 'E4'], [0, 2, 3, 0, 0, 0]),
  Am: openChord(['A2', 'E3', 'A3', 'C4', 'E4'], [0, 2, 3, 1, 0]),
  C: openChord(['C3', 'E3', 'G3', 'C4', 'E4'], [3, 2, 0, 1, 0]),
  G: openChord(['G2', 'B2', 'D3', 'G3', 'B3', 'G4'], [2, 1, 0, 0, 0, 3]),
  E: openChord(['E2', 'B2', 'E3', 'G#3', 'B3', 'E4'], [0, 2, 3, 1, 0, 0]),
  A: openChord(['A2', 'E3', 'A3', 'C#4', 'E4'], [0, 1, 2, 3, 0]),
  D: openChord(['D3', 'A3', 'D4', 'F#4'], [0, 1, 3, 2]),
  Dm: openChord(['D3', 'A3', 'D4', 'F4'], [0, 2, 3, 1]),
};

/** «вказівний палець, 1 струна, 1 лад» */
export function describePlace({ position, finger }) {
  return finger ? `${FINGERS[finger]} палець, ${describePosition(position)}` : describePosition(position);
}

/** Усі місця позиції, де живуть ноти з набору pitchClasses (0 = До … 11 = Сі). */
export function boxPositions(pitchClasses, base) {
  return STRINGS.flatMap((s) =>
    Array.from({ length: BOX_SPAN + 1 }, (_, i) => ({ string: s.number, fret: base + i, midi: s.midi + base + i })),
  ).filter((p) => pitchClasses.includes(mod12(p.midi)));
}

const CHORDS = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
};

function chordParts(name) {
  const m = /^([A-G][#b]?)(maj7|m7|m|5|7)?$/.exec(name);
  if (!m) throw new Error(`Незрозумілий акорд: ${name}`);
  return [`${m[1]}4`, m[2] ?? ''];
}

/** «A7» -> { root: 9, tones: [9, 1, 4, 7] } */
export function parseChord(name) {
  const [note, quality] = chordParts(name);
  const root = mod12(parseNote(note).midi);
  return { root, tones: CHORDS[quality].map((i) => mod12(root + i)) };
}

/** «A7» -> «Ля7». */
export function chordName(name) {
  const [note, quality] = chordParts(name);
  return `${solfege(note)}${quality}`;
}

/** Блюзова гама від тоніки: мінорна пентатоніка плюс блюзова нота. */
export const bluesScale = (root) => [0, 3, 5, 6, 7, 10].map((i) => mod12(root + i));
export const pitchClass = (midi) => mod12(Math.round(midi));

/** Те саме словами: «1 струна, 3 лад». */
export function describePosition({ string, fret }) {
  return fret === 0 ? `${string} струна, відкрита` : `${string} струна, ${fret} лад`;
}
