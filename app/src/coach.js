// Пояснює помилку так, щоб було ясно, що зробити рукою. Чистий код.

import { fullName, midiToName, STRINGS } from './theory.js';
import { PITCH_TOLERANCE } from './score.js';

const frets = (n) => `${n} ${n === 1 ? 'лад' : 'лади'}`;

/** played — почута висота, target — { name, midi, position: { string, fret } } */
export function explain(played, target, blues = false) {
  const midi = Math.round(played);
  const near = (m) => Math.abs(played - m) <= PITCH_TOLERANCE;
  const { string, fret } = target.position;
  const open = STRINGS[string - 1].midi;

  if (fret > 0 && near(open)) {
    return `Звучить відкрита ${string} струна. Притисни сильніше, ближче до поріжка`;
  }
  const off = midi - target.midi;
  const openOther = STRINGS.find((s) => s.number !== string && near(s.midi));
  // На сусідній лад палець з'їжджає часто, а далі вже ймовірніше, що вдарено чужу відкриту струну.
  if (fret > 0 && midi > open && Math.abs(off) <= (openOther ? 1 : 3)) {
    return `Це ${fret + off} лад, а треба ${fret}. Пересунь палець на ${frets(Math.abs(off))} ${off > 0 ? 'до голівки' : 'до корпусу'}`;
  }
  const neighbour = STRINGS.find((s) => s.number !== string && near(s.midi + (fret === 0 ? 0 : fret)));
  if (neighbour) return `Схоже на ${neighbour.number} струну, а треба ${string}`;
  if (openOther) return `Звучить відкрита ${openOther.number} струна, а треба ${string}`;

  if (fret === 0 && off > 0 && off <= 4) return `Струну притиснуто на ${off} ладу, а вона має бути відкрита. Забери палець`;

  const heard = fullName(midiToName(midi, blues));
  if (off % 12 === 0) return `Це ${heard}, але октавою ${off > 0 ? 'вище' : 'нижче'}, ніж треба`;
  return `Прозвучало ${heard}, треба ${fullName(target.name)}`;
}
