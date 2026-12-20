// Відомі мелодії, щоб вчити їх фразами. Усі давно в суспільному надбанні.
// Ноти записано в першій позиції, без ладів далі четвертого; формат тактів описано в score.js.
// phrases — скільки тактів у кожній фразі, якщо природні рядки довші за два такти.

export const SONG_CHAPTERS = [
  {
    title: 'Прості пісні',
    lessons: [
      {
        id: 'song-twinkle',
        kind: 'melody',
        title: 'Twinkle, Twinkle, Little Star',
        text: 'Старовинна французька мелодія, яку знає весь світ. Три струни й жодного складного місця: найкраща пісня, щоб навчитися вчити фразами.',
        bpm: 80,
        beats: 4,
        bars: ['G3q G3q D4q D4q', 'E4q E4q D4h', 'C4q C4q B3q B3q', 'A3q A3q G3h', 'D4q D4q C4q C4q', 'B3q B3q A3h', 'D4q D4q C4q C4q', 'B3q B3q A3h', 'G3q G3q D4q D4q', 'E4q E4q D4h', 'C4q C4q B3q B3q', 'A3q A3q G3h'],
      },
      {
        id: 'song-jacques',
        kind: 'melody',
        title: 'Frère Jacques',
        text: 'Старовинний канон. Кожен такт звучить двічі, тож фрази запам’ятовуються швидко. У п’ятому такті — вісімки, а наприкінці — відкрита четверта струна.',
        bpm: 80,
        beats: 4,
        bars: ['G3q A3q B3q G3q', 'G3q A3q B3q G3q', 'B3q C4q D4h', 'B3q C4q D4h', 'D4e E4e D4e C4e B3q G3q', 'D4e E4e D4e C4e B3q G3q', 'G3q D3q G3h', 'G3q D3q G3h'],
      },
      {
        id: 'song-macdonald',
        kind: 'melody',
        title: 'Old MacDonald',
        text: 'Американська народна пісня. Рядок починається внизу, на четвертій струні, а відповідає йому друга струна.',
        bpm: 92,
        beats: 4,
        bars: ['G3q G3q G3q D3q', 'E3q E3q D3h', 'B3q B3q A3q A3q', 'G3h. D3q', 'G3q G3q G3q D3q', 'E3q E3q D3h', 'B3q B3q A3q A3q', 'G3w'],
      },
    ],
  },
  {
    title: 'Далі по грифу',
    lessons: [
      {
        id: 'song-lune',
        kind: 'melody',
        title: 'Au clair de la lune',
        text: 'Французька пісня з чотирьох рядків. Третій спускається на четверту струну: Фа-дієз бери мізинцем на четвертому ладу.',
        bpm: 84,
        beats: 4,
        phrases: [4, 4, 4, 4],
        bars: ['G3q G3q G3q A3q', 'B3h A3h', 'G3q B3q A3q A3q', 'G3w', 'G3q G3q G3q A3q', 'B3h A3h', 'G3q B3q A3q A3q', 'G3w', 'A3q A3q A3q A3q', 'E3h E3h', 'A3q G3q F#3q E3q', 'D3w', 'G3q G3q G3q A3q', 'B3h A3h', 'G3q B3q A3q A3q', 'G3w'],
      },
      {
        id: 'song-birthday',
        kind: 'melody',
        title: 'Happy Birthday',
        text: 'Мелодія сестер Гілл. Розмір на три, і пісня починається затактом: перші дві ноти звучать перед сильною долею. Найвища нота — Соль на третьому ладу першої струни.',
        bpm: 84,
        beats: 3,
        bars: ['rh G3e. G3s', 'A3q G3q C4q', 'B3h G3e. G3s', 'A3q G3q D4q', 'C4h G3e. G3s', 'G4q E4q C4q', 'B3q A3q F4e. F4s', 'E4q C4q D4q', 'C4h.'],
      },
      {
        id: 'song-elise',
        kind: 'melody',
        title: 'До Елізи',
        text: 'Бетховен, початок. Мелодія хитається між Мі й Ре-дієзом: Ре-дієз — мізинцем на четвертому ладу другої струни. Тут октавою нижче, ніж на фортепіано, тож вистачає першої позиції.',
        bpm: 60,
        beats: 3,
        bars: ['rh E4e D#4e', 'E4e D#4e E4e B3e D4e C4e', 'A3q re C3e E3e A3e', 'B3q re E3e G#3e B3e', 'C4q re E3e E4e D#4e', 'E4e D#4e E4e B3e D4e C4e', 'A3q re C3e E3e A3e', 'B3q re E3e C4e B3e', 'A3h.'],
      },
    ],
  },
];
