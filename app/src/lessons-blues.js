// Програма блюзу. Усе в тональності Ля: A7, D7, E7.
//   swing    — вісімки звучать шафлом
//   chords   — акорд кожного такту, підписується над станом
//   position — лад, з якого починається позиція руки
//   bend     — підтяжка: звідки (from, string), яким пальцем і на скільки півтонів
//   jam      — імпровізація під супровід: goal 'scale' або 'changes'
// Мелодії та фрази написано для цієї апки.

const TWELVE = ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'];
const blues = { blues: true, beats: 4 };
const box = { ...blues, position: 5 };

export const BLUES_CHAPTERS = [
  {
    title: 'Шафл',
    lessons: [
      {
        ...blues,
        id: 'blues-shuffle',
        kind: 'rhythm',
        title: 'Нерівні вісімки',
        text: 'У блюзі дві вісімки не однакові: перша довга, друга коротка, «та-а-та, та-а-та». Пишуть їх рівними, а над станом ставлять позначку «Шафл». Спершу натисни «Послухати», потім грай на будь-якій струні.',
        bpm: 70,
        swing: true,
        bars: ['xq xq xq xq', 'xe xe xe xe xe xe xe xe', 'xq xe xe xq xe xe', 'xe xe xe xe xe xe xe xe', 'xe xe xq xe xe xq', 'xe xe xe xe xh', 'xe xe xe xe xe xe xe xe', 'xw'],
      },
      {
        ...blues,
        id: 'blues-offbeat',
        kind: 'rhythm',
        title: 'Удар повз долю',
        text: 'Коротка вісімка без пари перед собою — серце блюзової фрази. Тупай ногою кожну долю, а струну вдаряй перед наступним тупотом.',
        bpm: 66,
        swing: true,
        bars: ['xq re xe xq re xe', 'xq re xe xq rq', 're xe xq re xe xq', 'xh rh', 'xq re xe re xe xq', 're xe re xe xq rq', 'xq re xe xq re xe', 'xw'],
      },
    ],
  },
  {
    title: 'Дванадцять тактів',
    lessons: [
      {
        ...blues,
        id: 'blues-form',
        kind: 'melody',
        title: 'Форма на трьох нотах',
        text: 'Майже весь блюз тримається на колі з дванадцяти тактів і трьох акордів. Грай лише їхні основні тони на відкритих струнах: Ля, Ре, Мі. Слухай, як коло просить повернутися на початок.',
        bpm: 84,
        chords: TWELVE,
        bars: ['A2q A2q A2q A2q', 'A2q A2q A2q A2q', 'A2q A2q A2q A2q', 'A2q A2q A2h', 'D3q D3q D3q D3q', 'D3q D3q D3h', 'A2q A2q A2q A2q', 'A2q A2q A2h', 'E2q E2q E2q E2q', 'D3q D3q D3q D3q', 'A2q A2q A2h', 'E2q E2q E2h'],
      },
      {
        ...blues,
        id: 'blues-walk',
        kind: 'melody',
        title: 'Бас, що ходить',
        text: 'Той самий квадрат, але бас крокує тонами кожного акорду. Малюнок пальців майже не змінюється, переїжджає лише струна.',
        bpm: 72,
        chords: TWELVE,
        bars: ['A2q C#3q E3q F#3q', 'G3q F#3q E3q C#3q', 'A2q C#3q E3q F#3q', 'G3q F#3q E3q C#3q', 'D3q F#3q A3q B3q', 'C4q B3q A3q F#3q', 'A2q C#3q E3q F#3q', 'G3q F#3q E3q C#3q', 'E2q G#2q B2q C#3q', 'D3q F#3q A3q B3q', 'A2q C#3q E3q C#3q', 'E2q B2q E2h'],
      },
      {
        ...blues,
        id: 'blues-boogie',
        kind: 'melody',
        title: 'Бугі шафлом',
        text: 'Кожну ноту басу вдаряємо двічі: довго й коротко. Права рука не зупиняється, медіатор іде вниз на долю і вгору перед наступною.',
        bpm: 66,
        swing: true,
        chords: TWELVE,
        bars: ['A2e A2e C#3e C#3e E3e E3e F#3e F#3e', 'G3e G3e F#3e F#3e E3e E3e C#3e C#3e', 'A2e A2e C#3e C#3e E3e E3e F#3e F#3e', 'G3e G3e F#3e F#3e E3e E3e C#3e C#3e', 'D3e D3e F#3e F#3e A3e A3e B3e B3e', 'C4e C4e B3e B3e A3e A3e F#3e F#3e', 'A2e A2e C#3e C#3e E3e E3e F#3e F#3e', 'G3e G3e F#3e F#3e E3e E3e C#3e C#3e', 'E2e E2e G#2e G#2e B2e B2e C#3e C#3e', 'D3e D3e F#3e F#3e A3e A3e B3e B3e', 'A2e A2e C#3e C#3e E3e E3e C#3e C#3e', 'E2e E2e B2e B2e E2h'],
      },
    ],
  },
  {
    title: 'Пентатоніка на 5 ладу',
    lessons: [
      {
        ...box,
        id: 'blues-box-high',
        kind: 'notes',
        title: 'Тонкі струни',
        text: 'Постав вказівний палець на 5 лад, і вся позиція під рукою: 5 лад — вказівний, 7 — безіменний, 8 — мізинець. Тут живе більшість блюзових соло. До, Ре й Мі є і внизу грифа, та апка чує лише висоту, тому за позицією стеж очима.',
        pool: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5'],
      },
      {
        ...box,
        id: 'blues-box-low',
        kind: 'notes',
        title: 'Басові струни',
        text: 'Друга половина тієї самої позиції. Ля на 5 ладу шостої струни — твій орієнтир: від неї починається вся гама.',
        pool: ['A2', 'C3', 'D3', 'E3', 'G3', 'A3'],
      },
      {
        ...box,
        id: 'blues-box-scale',
        kind: 'melody',
        title: 'Позиція вгору і вниз',
        text: 'П’ять нот гами по колу: Ля, До, Ре, Мі, Соль. Кисть стоїть на місці, рухаються лише пальці.',
        bpm: 72,
        bars: ['A2q C3q D3q E3q', 'G3q A3q C4q D4q', 'E4q G4q A4q C5q', 'C5q A4q G4q E4q', 'D4q C4q A3q G3q', 'E3q D3q C3q A2q', 'A2q E3q A3h', 'A2w'],
      },
      {
        ...box,
        id: 'blues-note',
        kind: 'melody',
        title: 'Блюзова нота',
        text: 'Між Ре і Мі ховається Мі♭ — та сама терпка нота, з якої блюз і впізнають. На ній не зупиняються: вона завжди ковзає до сусідньої.',
        bpm: 66,
        swing: true,
        bars: ['D4e Eb4e E4q D4q C4q', 'D4e Eb4e E4q G4h', 'E4e Eb4e D4q C4q A3q', 'A3w', 'D3e Eb3e E3q G3q A3q', 'C4q D4e Eb4e E4h', 'G4e E4e Eb4e D4e C4q A3q', 'A3w'],
      },
    ],
  },
  {
    title: 'Фрази',
    lessons: [
      {
        ...box,
        id: 'blues-call',
        kind: 'melody',
        title: 'Питання й відповідь',
        text: 'Блюзова фраза — це розмова. Перша половина питає й зависає, друга відповідає й приходить у Ля. Пауза між ними не порожня: у ній слухач чекає.',
        bpm: 66,
        swing: true,
        bars: ['D4e Eb4e E4q A4q rq', 'G4e E4e D4q C4e A3e rq', 'D4e Eb4e E4q A4q rq', 'C4e D4e C4q A3h', 'A4e G4e E4q G4q rq', 'E4e D4e C4q D4q rq', 'A4e G4e E4q D4e C4e A3q', 'A3w'],
      },
      {
        ...box,
        id: 'blues-head',
        kind: 'melody',
        title: 'Блюз на дванадцять тактів',
        text: 'Класична будова: рядок, той самий рядок над іншим акордом і висновок. Один і той самий мотив щоразу звучить інакше, бо під ним змінюється акорд.',
        bpm: 72,
        swing: true,
        chords: TWELVE,
        bars: ['A3e C4e D4q E4q D4e C4e', 'A3h rh', 'A3e C4e D4q E4q G4e E4e', 'D4e C4e A3q rh', 'A3e C4e D4q E4q D4e C4e', 'A3h rh', 'A3e C4e D4q E4q G4e E4e', 'D4e C4e A3q rh', 'G4q G4e E4e D4q E4q', 'D4e Eb4e D4e C4e A3h', 'C4e A3e G3q A3h', 'A3q rq E3h'],
      },
      {
        ...blues,
        id: 'blues-turnaround',
        kind: 'melody',
        title: 'Тернераунд',
        text: 'Останні два такти квадрата повертають нас на початок. Класичний хід сповзає четвертою струною вниз: 7, 5, 4, 3, 2 лад. Після 4 ладу рука переїжджає ближче до голівки: стеж за нею на грифі.',
        bpm: 66,
        swing: true,
        chords: ['A7', 'E7', 'A7', 'E7', 'A7', 'E7', 'A7', 'A7'],
        bars: ['A3@4-4q G3@4-2q F#3@4-1q F3@4-2q', 'E3@4-1h E2h', 'A3@4-4q G3@4-2q F#3@4-1q F3@4-2q', 'E3@4-1h E2h', 'A3@4-4e A3@4-4e G3@4-2e G3@4-2e F#3@4-1e F#3@4-1e F3@4-2e F3@4-2e', 'E3@4-1q rq E2h', 'A3@4-4e A3@4-4e G3@4-2e G3@4-2e F#3@4-1e F#3@4-1e F3@4-2e F3@4-2e', 'E3@4-1q G#2@6-3q A2h'],
      },
    ],
  },
  {
    title: 'Підтяжки',
    lessons: [
      {
        ...box,
        id: 'bend-half',
        kind: 'bend',
        title: 'На півтону',
        text: 'Безіменний палець на 7 ладу третьої струни, середній і вказівний допомагають ззаду, великий обіймає гриф зверху. Вдар струну й підіймай її до сусідньої, доки Ре стане Мі♭. Спершу настрой гітару.',
        bend: { from: 'D4', string: 3, finger: 3, semitones: 1 },
      },
      {
        ...box,
        id: 'bend-full',
        kind: 'bend',
        title: 'На тон',
        text: 'Та сама струна, але вже до Мі. Штовхай не пальцями, а поворотом кисті, ніби відкриваєш дверну ручку. Зіграй Мі на другій струні, 5 лад, і порівняй: висота має збігтися.',
        bend: { from: 'D4', string: 3, finger: 3, semitones: 2 },
      },
      {
        ...box,
        id: 'bend-second',
        kind: 'bend',
        title: 'Друга струна, з Соль до Ля',
        text: 'Друга струна, 8 лад, знову безіменним: мізинцю самому заважко. Вона тонша, тому її легко перетягнути. Зупинитися вчасно важче, ніж дотягнути.',
        bend: { from: 'G4', string: 2, finger: 3, semitones: 2 },
      },
    ],
  },
  {
    title: 'Джем',
    lessons: [
      {
        ...box,
        id: 'jam-scale',
        kind: 'jam',
        title: 'Перша імпровізація',
        text: 'Грає бас із барабанами, а соло — твоє. Грай що завгодно з нот, підсвічених на грифі. Почни з двох-трьох нот і залишай паузи: фрази з попередніх уроків тут доречні.',
        bpm: 76,
        swing: true,
        chords: TWELVE,
        jam: { goal: 'scale', key: 'A' },
      },
      {
        ...box,
        id: 'jam-changes',
        kind: 'jam',
        title: 'Влуч в акорд',
        text: 'Щоразу, коли змінюється акорд, почни такт із його ноти. Вони на грифі яскраві. Через це соло звучить так, ніби ти знаєш, куди йдеш.',
        bpm: 70,
        swing: true,
        chords: TWELVE,
        jam: { goal: 'changes', key: 'A' },
      },
    ],
  },
];
