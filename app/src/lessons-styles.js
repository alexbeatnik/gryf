// Авторські вправи, крім тем «Щедрика» (Леонтович, народний мотив) і середньовічного Dies irae. Кожна програма має свій звук прикладу та ритм супроводу.
function style(id, title, note, defaults, chapters) {
  return {
    id, title, note, href: `#/${id}`,
    chapters: chapters.map((chapter) => ({
      ...chapter,
      lessons: chapter.lessons.map((lesson) => ({ beats: 4, groove: id, ...defaults, ...lesson, id: `${id}-${lesson.id}` })),
    })),
  };
}

export const STYLE_TRACKS = [
  style('rock', 'Рок', 'Для старту досить відкритих струн і рівних вісімок.', { voice: 'rock' }, [
    {
      title: 'Пульс і рифи',
      lessons: [
        {
          id: 'eighths', kind: 'rhythm', title: 'Рівні рок-вісімки', bpm: 78,
          text: 'Грай вісімки на відкритій шостій струні. Рахуй «раз-і, два-і». На число бий медіатором униз, на «і» — вгору.',
          bars: ['xe xe xe xe xe xe xe xe', 'xe xe xq xe xe xq', 'xe xe xe xe xe xe xe xe', 'xq xq xh'],
        },
        {
          id: 'low-riff', kind: 'melody', title: 'Риф на шостій струні', bpm: 80,
          text: 'Починай із відкритої Мі. Зігравай Соль на третьому ладу й Ля на п’ятому. Між фразами залишай паузу.',
          bars: ['E2e E2e G2q E2e E2e A2q', 'E2e G2e A2q G2q rq', 'E2e E2e G2q E2e E2e A2q', 'G2q F#2q E2h'],
        },
        {
          id: 'power-shape', kind: 'melody', title: 'Тоніка і квінта', bpm: 72,
          text: 'Квінта над Мі — Сі: відкрита шоста струна й другий лад п’ятої. Супровід грає їх разом, а ти зіграй по черзі. Далі перенеси малюнок на Ля й Ре.',
          chords: ['E5', 'A5', 'D5', 'E5'],
          bars: ['E2q B2q E2q B2q', 'A2q E3q A2q E3q', 'D3q A3q D3q A3q', 'E2q B2q E2h'],
        },
      ],
    },
    {
      title: 'Від куплету до приспіву',
      lessons: [
        {
          id: 'backbeat', kind: 'rhythm', title: 'Акценти на два й чотири', bpm: 86,
          text: 'Тримай рівні вісімки й виразніше вдаряй на «два» і «чотири», разом із малим барабаном. Оцінка враховує час удару. Силу акцентів перевіряй на слух.',
          chords: ['E5', 'G5', 'A5', 'E5'],
          bars: ['xe xe xe xe xe xe xe xe', 'xe xe xe xe xe xe xe xe', 'xe xe xq xe xe xq', 'xq xq xq xq'],
        },
        {
          id: 'octaves', kind: 'melody', title: 'Риф октавами', bpm: 76,
          text: 'Знайди Мі на відкритій шостій і на другому ладу четвертої. Дві ноти мають одну назву, але звучать на різній висоті. Грай їх по черзі.',
          bars: ['E2q E3q G2q G3q', 'A2q A3q G2q G3q', 'E2e E2e E3q G2e G2e G3q', 'A2q G2q E2h'],
        },
        {
          id: 'chorus', kind: 'melody', title: 'Рок-приспів', bpm: 88,
          text: 'Короткий мотив повертається тричі, але щоразу має іншу останню ноту. У четвертому такті залиш місце перед фінальною Мі.',
          chords: ['E5', 'G5', 'A5', 'E5'],
          bars: ['E3e E3e G3q E3q B3q', 'E3e E3e G3q E3q D4q', 'E3e E3e G3q E3q A3q', 'G3q F#3q re E3e rq'],
        },
        {
          id: 'offbeat-riff',
          kind: 'melody',
          title: 'Риф із пропущеною долею',
          bpm: 80,
          text: 'Дві вісімки, пауза на «два» й одразу удар на «і». Саме ця дірка штовхає риф уперед. Тупай ногою, щоб не загубити долю.',
          chords: ['E5', 'G5', 'A5', 'E5'],
          bars: ['E2e E2e re E2e G2q A2q', 'G2e G2e re G2e A2q B2q', 'A2e A2e re A2e B2q A2q', 'G2q F#2q E2h'],
        },
      ],
    },
    {
      key: 'riffs',
      title: 'Рок-н-рол, балада й соло',
      lessons: [
        {
          id: 'rocknroll', kind: 'melody', title: 'Рок-н-рол на дванадцять тактів', bpm: 84,
          text: 'Рок-н-рол — це блюзовий квадрат рівними вісімками. Основний тон, квінта, секста, септима й назад. На Ре малюнок той самий, тільки на струну вище.',
          tip: 'Коли рука втомлюється, послаб великий палець за грифом. Рівність важливіша за гучність.',
          chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
          bars: ['A2e A2e E3e E3e F#3e F#3e G3e F#3e', 'A2e A2e E3e E3e F#3e F#3e G3e F#3e', 'A2e A2e E3e E3e F#3e F#3e G3e F#3e', 'A2e A2e E3e E3e F#3e F#3e E3q', 'D3e D3e A3e A3e B3@3-4e B3@3-4e A3e A3e', 'D3e D3e A3e A3e B3@3-4e B3@3-4e A3e A3e', 'A2e A2e E3e E3e F#3e F#3e G3e F#3e', 'A2e A2e E3e E3e F#3e F#3e E3q', 'E2e E2e B2e B2e C#3e C#3e B2e B2e', 'D3e D3e A3e A3e B3@3-4e B3@3-4e A3e A3e', 'A2e A2e E3e E3e F#3e F#3e E3e E3e', 'E2e E2e B2e B2e E2h'],
        },
        {
          id: 'minor-riff', kind: 'melody', title: 'Риф у Ля мінорі', bpm: 80,
          text: 'Відкрита Ля повторюється, а над нею рухається коротка мелодія: До, Ре, До. У другому такті вона дістається до Мі. Два такти й увесь риф.',
          chords: ['A5', 'A5', 'A5', 'A5', 'G5', 'A5'],
          bars: ['A2e A2e C3e A2e D3e C3e A2q', 'A2e A2e C3e A2e E3e D3e C3q', 'A2e A2e C3e A2e D3e C3e A2q', 'A2e A2e C3e A2e E3e D3e C3q', 'G2e G2e B2e G2e D3e B2e G2q', 'A2e G2e A2e C3e A2h'],
        },
        {
          id: 'heavy-pause', kind: 'melody', title: 'Риф із тишею', bpm: 76,
          text: 'Важкий риф тримається не на нотах, а на дірках між ними. Після першого удару ціла доля тиші, і кожен чекає, що буде далі.',
          tip: 'Приглуши шосту струну одразу, щойно почалася пауза.',
          chords: ['E5', 'E5', 'E5', 'A5', 'E5', 'E5'],
          bars: ['E2e rq E2e D3q B2q', 'E2e rq E2e D3e B2e A2q', 'E2e rq E2e D3q B2q', 'A2e G2e A2e B2e E2h', 'E2e rq E2e D3e B2e A2q', 'G2q F#2q E2h'],
        },
        {
          id: 'ballad', kind: 'melody', title: 'Рок-балада перебором', bpm: 56, holdChords: true, picking: 'fingers',
          text: 'Чотири акорди, кожен розкладено по струнах: від баса до тонкої й назад. Акорд тримай увесь такт, нехай ноти зливаються.',
          tip: 'Постав усі пальці акорду одразу, ще до першої ноти такту.',
          chords: ['Em', 'C', 'G', 'D', 'Em', 'C', 'D', 'Em'],
          bars: ['E2e B2e E3@4-3e G3e B3e G3e E3@4-3e B2e', 'C3e E3e G3e C4e E4e C4e G3e E3e', 'G2@6-2e D3e G3e B3e G4e B3e G3e D3e', 'D3e A3@3-1e D4e F#4e D4e A3@3-1e D3q', 'E2e B2e E3@4-3e G3e B3e G3e E3@4-3e B2e', 'C3e E3e G3e C4e E4e C4e G3e E3e', 'D3e A3@3-1e D4e F#4e D4e A3@3-1e D3q', 'E2e B2e E3@4-3e G3e E4h'],
        },
        {
          id: 'solo', kind: 'melody', title: 'Перше рок-соло', bpm: 80, position: 5,
          text: 'Та сама позиція на п’ятому ладу, що й у блюзі, але рівними вісімками. Соло піднімається, стоїть на верхній ноті й спускається додому.',
          tip: 'Вказівний стоїть на п’ятому ладу, безіменний на сьомому, мізинець на восьмому. Кисть не рухається.',
          chords: ['A5', 'A5', 'F5', 'G5', 'A5', 'A5', 'F5', 'A5'],
          bars: ['A3e C4e D4q D4e C4e A3q', 'C4e D4e E4q G4e E4e D4q', 'E4e G4e A4q A4e G4e E4q', 'D4e E4e D4e C4e A3h', 'A4e C5e A4e G4e E4q D4q', 'E4e D4e C4e A3e G3q A3q', 'C4e D4e E4e G4e A4q C5q', 'A4h A4q rq'],
        },
        {
          id: 'shchedryk', kind: 'melody', title: 'Щедрик як рок-риф', bpm: 92, beats: 3,
          text: 'Чотири ноти Леонтовича на шостій струні стають справжнім рифом. Розмір три чверті, а барабани б’ють по-рокових. Далі мелодія переходить на п’яту струну й повертається.',
          tip: 'Соль — мізинцем або безіменним на третьому ладу, Фа♯ — середнім на другому. Не піднімай пальці високо.',
          chords: ['E5', 'E5', 'E5', 'E5', 'G5', 'G5', 'G5', 'G5', 'C5', 'G5', 'A5', 'E5', 'E5', 'E5', 'E5', 'E5'],
          phrases: [4, 4, 4, 4],
          bars: ['G2q F#2e G2e E2q', 'G2q F#2e G2e E2q', 'G2q F#2e G2e E2q', 'G2q F#2e G2e E2q', 'B2q A2e B2e G2q', 'B2q A2e B2e G2q', 'B2q A2e B2e G2q', 'B2q A2e B2e G2q', 'E3q E3e E3e D3e C3e', 'B2q B2e B2e A2e G2e', 'A2q A2e A2e B2e A2e', 'E2q E2e E2e E2q', 'G2q F#2e G2e E2q', 'G2q F#2e G2e E2q', 'G2q F#2e G2e E2q', 'E2h.'],
        },
      ],
    },
  ]),
  style('metal', 'Метал', 'Спершу зіграй «Рівні рок-вісімки». Для швидких рифів починай із повільного темпу.', { voice: 'metal' }, [
    {
      title: 'Удари й глушіння',
      lessons: [
        {
          id: 'downstroke', kind: 'rhythm', title: 'Медіатором тільки вниз', bpm: 76, picking: 'down',
          text: 'Грай на відкритій шостій, кожен удар униз. Повертай медіатор над струною, не торкаючись її. Починай повільно, щоб кисть не затискалася.',
          bars: ['xe xe xe xe xe xe xe xe', 'xe xe xq xe xe xq', 'xe xe xe xe xe xe xe xe', 'xe xe rq xe xe rq'],
        },
        {
          id: 'muted-pedal', kind: 'melody', title: 'Приглушена Мі', bpm: 78, picking: 'down',
          text: 'Легко поклади ребро долоні біля підставки. Мі має лишитися чутною, але звучати коротше. На Соль і Ля забери долоню й порівняй звук.',
          chords: ['E5', 'G5', 'A5', 'E5'],
          bars: ['E2e E2e E2e E2e G2q E2q', 'E2e E2e E2e E2e G2q G2q', 'E2e E2e E2e E2e A2q G2q', 'E2e E2e F2q E2h'],
        },
        {
          id: 'half-step', kind: 'melody', title: 'Напруга на півтону', bpm: 76,
          text: 'Зіграй Фа на першому ладу шостої й повернись до відкритої Мі. Послухай, як сусідні ноти створюють напругу навіть у повільному темпі.',
          bars: ['E2q F2q E2q G2q', 'E2e F2e E2e F2e G2q rq', 'E2q F2q E2q A2q', 'G2q F2q E2h'],
        },
      ],
    },
    {
      title: 'Шістнадцяті й галоп',
      lessons: [
        {
          id: 'sixteenths', kind: 'rhythm', title: 'Чотири удари на долю', bpm: 62,
          text: 'В одну долю вміщаються чотири шістнадцяті. Рахуй «раз-е-і-а». На «раз» і «і» бий униз, на «е» й «а» — вгору.',
          bars: ['xs xs xs xs xq xs xs xs xs xq', 'xs xs xs xs xs xs xs xs xq xq', 'xq xs xs xs xs xq xs xs xs xs', 'xs xs xs xs xq xh'],
        },
        {
          id: 'gallop', kind: 'rhythm', title: 'Галоп', bpm: 68,
          text: 'У кожній долі зіграй вісімку і дві шістнадцяті. Рахуй «раз… і-а». Другий удар припадає на «і», а третій іде одразу за ним.',
          chords: ['E5', 'E5', 'G5', 'E5'],
          bars: ['xe xs xs xe xs xs xe xs xs xe xs xs', 'xe xs xs xq xe xs xs xq', 'xe xs xs xe xs xs xe xs xs xe xs xs', 'xe xs xs xe xs xs xh'],
        },
        {
          id: 'gallop-riff', kind: 'melody', title: 'Галоп із басовим рифом', bpm: 72,
          text: 'Залиш відкриту Мі опорою, а наприкінці такту змінюй ноту. Спершу зіграй з метрономом і лише потім підвищуй темп.',
          chords: ['E5', 'G5', 'A5', 'E5'],
          bars: ['E2e E2s E2s E2e E2s E2s G2q E2q', 'E2e E2s E2s E2e E2s E2s G2q G2q', 'E2e E2s E2s E2e E2s E2s A2q G2q', 'E2e E2s E2s F2q E2h'],
        },
        {
          id: 'dark-riff',
          kind: 'melody',
          title: 'Темний риф на двох струнах',
          bpm: 66,
          text: 'Галоп на шостій струні, а відповідь на п’ятій. Перехід на сусідній лад і є той похмурий звук, на якому тримається метал.',
          chords: ['E5', 'F5', 'G5', 'E5'],
          bars: ['E2e E2s E2s F2e E2e B2q A#2q', 'F2e F2s F2s G2e F2e C3q B2q', 'G2e G2s G2s F2e E2e A#2q B2q', 'E2e E2s E2s F2q E2h'],
        },
        {
          id: 'dies-irae',
          kind: 'melody',
          title: 'Dies irae галопом',
          bpm: 66,
          text: 'Середньовічний хорал про Судний день цитують композитори вже кілька століть, а метал — і поготів. Спершу зіграй його рівними нотами, а далі та сама мелодія піде галопом.',
          tip: 'До — на третьому ладу п’ятої струни, Сі — на другому. Перші чотири ноти варто вивчити напам’ять.',
          chords: ['A5', 'A5', 'A5', 'A5', 'A5', 'A5'],
          bars: ['C3q B2q C3q A2q', 'B2q G2q A2h', 'C3q C3e D3e C3q B2e A2e', 'G2e B2e C3e B2e A2h', 'C3e C3s C3s B2e B2s B2s C3e C3s C3s A2e A2s A2s', 'B2e B2s B2s G2e G2s G2s A2h'],
        },
      ],
    },
  ]),
  style('funk', 'Фанк', 'Починай із коротких нот і пауз. Для перших вправ вистачить однієї струни.', { voice: 'strat' }, [
    {
      title: 'Пауза як частина груву',
      lessons: [
        {
          id: 'short-notes', kind: 'rhythm', title: 'Удар і тиша', bpm: 76,
          text: 'Зіграй коротку вісімку й приглуши струну на паузі. На початку кожної долі медіатор знову готовий до удару.',
          bars: ['xe re xe re xe re xe re', 'xe re re xe xe re re xe', 'xe re xe re rq re xe', 'xe re xe re xe re xq'],
        },
        {
          id: 'sixteenth-grid', kind: 'rhythm', title: 'Сітка шістнадцятих', bpm: 68,
          text: 'Кисть рухається рівними шістнадцятими, навіть у паузах. Почуй різницю між ударом на початку долі і на останнє «а».',
          bars: ['xs re xs xs re xs xs re xs xs re xs', 'xs rs xs rs rs xs rs xs xs rs xs rs rs xs rs xs', 'xs re xs xs re xs rs xs rs xs rs xs rs xs', 'xs re xs xe re xh'],
        },
        {
          id: 'e-pocket', kind: 'melody', title: 'Фанк-риф у Мі', bpm: 82,
          text: 'Повертайся до низької Мі. Соль і Ля вставляй між опорними долями, а після Сі залиш тишу.',
          chords: ['Em7', 'Em7', 'Em7', 'Em7'],
          bars: ['E2e re re G2e A2e re B2e re', 'E2e re G2e A2e rq B2e re', 'E2e re re G2e A2e re B2e re', 'A2e G2e E2q E2e re rq'],
        },
      ],
    },
    {
      title: 'Синкопи й відповіді',
      lessons: [
        {
          id: 'syncopation', kind: 'rhythm', title: 'Початок між долями', bpm: 82,
          text: 'Першу долю лише порахуй. Грай на «і», а коли нота триває через наступну долю, не вдаряй її повторно.',
          chords: ['Dm7', 'Dm7', 'G7', 'G7'],
          bars: ['re xq xe re xq xe', 're xe re xq xe rq', 're xq xe re xq xe', 're xe xe re xh'],
        },
        {
          id: 'octave-groove', kind: 'melody', title: 'Фанк-октави', bpm: 78,
          text: 'Чергування низької та високої Мі робить риф стрибучим. Зіграй кожну ноту окремо й залиш паузи там, де вони записані.',
          chords: ['Em7', 'Em7', 'Am7', 'Em7'],
          bars: ['E2e E3e re E3e E2e E3e rq', 'E2e re E3e re E2e E3e rq', 'A2e A3e re A3e A2e A3e rq', 'E2e E3e E2e E3e E2h'],
        },
        {
          id: 'call', kind: 'melody', title: 'Фраза у двох регістрах', bpm: 72,
          text: 'Перший такт зіграй на басових струнах, другий відповідає вище. Пауза після фрази дає почути бас і барабани.',
          chords: ['Am7', 'Am7', 'Dm7', 'Am7'],
          bars: ['A2s rs C3s D3s E3e re A2q rq', 'A3s rs C4s D4s E4e re A3q rq', 'D3e re F3e re A3s rs C4s A3s F3q', 'E3e D3e C3e re A2h'],
        },
        {
          id: 'sixteenth-riff',
          kind: 'melody',
          title: 'Риф із шістнадцятими',
          bpm: 70,
          text: 'Вісімка й дві шістнадцяті запускають такт, далі пауза на «два» й відповідь. Кисть рухається рівно навіть там, де струна мовчить.',
          chords: ['Am7', 'Am7', 'Dm7', 'Am7'],
          bars: ['A2e A2s A2s re C3e D3e re E3q', 'A2e A2s A2s re G3e E3e D3e C3q', 'D3e D3s D3s re F3e A3e re C4q', 'A2e G2e A2q C3e D3e A2q'],
        },
      ],
    },
  ]),
  style('reggae', 'Регі', 'Розпочни з рахунку «раз-і, два-і». У цих вправах важливо витримувати паузи.', { voice: 'strat' }, [
    {
      title: 'Удари між долями',
      lessons: [
        {
          id: 'offbeats', kind: 'rhythm', title: 'Грай тільки на «і»', bpm: 74,
          text: 'На число витримай паузу, на «і» коротко вдар струну вгору. Тупай ногою на кожне число, щоб чути місце удару.',
          chords: ['C', 'F', 'G', 'C'],
          bars: ['re xe re xe re xe re xe', 're xe re xe re xe re xe', 're xe re xe re xe re xe', 're xe re xe re xe re xe'],
        },
        {
          id: 'space', kind: 'rhythm', title: 'Залиш місце для баса', bpm: 76,
          text: 'Частину ударів на «і» пропускай, але продовжуй рахувати. Після цілої паузи повернись точно між долями.',
          chords: ['Am', 'G', 'F', 'G'],
          bars: ['re xe rq re xe re xe', 'rq re xe rq re xe', 'rw', 're xe re xe rq re xe'],
        },
        {
          id: 'skank', kind: 'melody', title: 'Коротка регі-партія', bpm: 78,
          text: 'Зігравай одну ноту з акорду на кожне «і». Одразу після удару притиши струну, щоб наступний удар мав виразний початок.',
          chords: ['C', 'Am', 'F', 'G'],
          bars: ['re E4e re G4e re E4e re C4e', 're E4e re A3e re C4e re E4e', 're F4e re C4e re A3e re C4e', 're G4e re D4e re B3e re D4e'],
        },
      ],
    },
    {
      title: 'Бас і мелодія',
      lessons: [
        {
          id: 'bass', kind: 'melody', title: 'Мелодійний бас', bpm: 74,
          text: 'Дай першій ноті прозвучати півтори долі, а далі зіграй короткий хід до наступного акорду. Послухай, де в супроводі відповідає гітара.',
          chords: ['Am', 'G', 'F', 'E7'],
          bars: ['A2q. C3e E3q G3q', 'G2q. B2e D3q F3q', 'F2q. A2e C3q E3q', 'E2q. G#2e B2q rq'],
        },
        {
          id: 'answer', kind: 'melody', title: 'Відповідь після паузи', bpm: 78,
          text: 'Починай із другої половини такту й закінчуй до наступного басового входу. Короткі фрази мають звучати як відповіді до супроводу.',
          chords: ['C', 'G', 'Am', 'F'],
          bars: ['rh E4e G4e E4q', 'rh D4e G4e D4q', 'rq re E4e C4q A3q', 'rh A3e C4e F4q'],
        },
        {
          id: 'turn', kind: 'melody', title: 'Регі по колу', bpm: 80,
          text: 'Перші два такти грай короткими ударами між долями. Далі зіграй довші ноти й повернися до До на останній долі.',
          chords: ['C', 'G', 'F', 'C'],
          bars: ['re E4e re G4e re E4e re C4e', 're D4e re G4e re D4e re B3e', 'F4q. E4e C4q A3q', 'G3q E4q D4q C4q'],
        },
        {
          id: 'one-drop',
          kind: 'melody',
          title: 'Бас мовчить на «три»',
          bpm: 72,
          text: 'У регі бас часто пропускає сильне місце. Довга нота, коротка, тиша на «три» і дві вісімки, що ведуть до наступного акорду.',
          chords: ['Am', 'Dm', 'G', 'Am'],
          bars: ['A2q. E3e rq A3e G3e', 'D3q. A3e rq D4e C4e', 'G2q. D3e rq G3e F3e', 'A2q. E3e A2h'],
        },
      ],
    },
  ]),
  style('fingerstyle', 'Фінгерстайл', 'Можна грати на акустичній або електрогітарі. Відклади медіатор і почни з відкритих струн.', { voice: 'acoustic', picking: 'fingers' }, [
    {
      title: 'Бас і тонкі струни',
      lessons: [
        {
          id: 'pima', kind: 'melody', title: 'Перебір p–i–m–a', bpm: 60,
          text: 'На стрічці маленькі літери підказують праву руку: p — великий, i — вказівний, m — середній, a — безіменний. Великий грає бас, решта — третю, другу й першу струни.',
          bars: ['E2q G3q B3q E4q', 'A2q G3q B3q E4q', 'D3q G3q B3q E4q', 'E2q G3q B3q E4q'],
        },
        {
          id: 'alternating-bass', kind: 'melody', title: 'Почерговий бас', bpm: 64,
          text: 'Великий палець чергує п’яту й четверту струни. У проміжках вказівний грає третю, а середній — другу. Басові ноти мають звучати рівномірно.',
          bars: ['A2q G3q E3@4q B3q', 'A2q B3q E3@4q G3q', 'A2e G3e B3q E3@4e G3e B3q', 'A2q G3q E3@4q B3q'],
        },
        {
          id: 'let-ring', kind: 'melody', title: 'Перебір зі зміною акорду', bpm: 66,
          text: 'Тримай пальці на грифі після удару, щоб ноти одного акорду могли дзвеніти разом. Перед новим тактом перенеси пальці й почни з баса.',
          chords: ['C', 'Am', 'Em', 'C'],
          bars: ['C3e G3e C4e E4e C4e G3e C4e E4e', 'A2e A3e C4e E4e C4e A3e C4e E4e', 'E2e G3e B3e E4e B3e G3e B3e E4e', 'C3e G3e C4e E4e C4e G3e E4q'],
        },
      ],
    },
    {
      title: 'Фолковий вальс і мелодія',
      lessons: [
        {
          id: 'waltz', kind: 'melody', title: 'Перебір у три чверті', bpm: 72, beats: 3,
          text: 'Рахуй «раз, два, три». Великий палець грає бас на «раз», а на другу й третю долі відповідають тонкі струни.',
          chords: ['C', 'Am', 'Em', 'C'],
          bars: ['C3q G3q E4q', 'A2q C4q E4q', 'E2q B3q G4q', 'C3q C4q E4q'],
        },
        {
          id: 'top-voice', kind: 'melody', title: 'Мелодія на першій струні', bpm: 68,
          text: 'Злегка виділи ноти на першій струні, щоб мелодія була чутнішою за бас. Для порівняння зіграй один раз лише верхні ноти.',
          bars: ['C3e G3e E4q C4e G3e G4q', 'A2e A3e A4@1-3q C4e A3e G4q', 'E2e G3e E4q B3e G3e D4q', 'C3e G3e C4q G3e C4e E4q'],
        },
        {
          id: 'folk-study', kind: 'melody', title: 'Фолковий етюд', bpm: 72,
          text: 'У перших двох тактах чергуй бас із тонкими струнами. Наприкінці зіграй коротку відповідь і залиш останню Мі звучати.',
          chords: ['Am', 'C', 'G', 'Am'],
          bars: ['A2e A3e C4e E4e A2e A3e C4e E4e', 'C3e G3e C4e G4e C3e G3e C4e E4e', 'G2e G3e B3e D4e G2e G3e B3e G4e', 'A2e A3e C4e E4e E4h'],
        },
        {
          id: 'pimami',
          kind: 'melody',
          title: 'Перебір p–i–m–a–m–i',
          bpm: 60,
          beats: 3,
          text: 'Шість рівних вісімок: великий, вказівний, середній, безіменний і назад. Найпоширеніший перебір для балад. Бас виділяй, решту грай тихіше.',
          chords: ['C', 'G', 'Am', 'C'],
          bars: ['C3e G3e C4e E4e C4e G3e', 'G2@6-2e G3e B3e G4e B3e G3e', 'A2e A3e C4e E4e C4e A3e', 'C3e G3e C4e E4q.'],
        },
      ],
    },
  ]),
  style('jazz', 'Джаз', 'Якщо свінгові вісімки поки незвичні, почни з «Нерівних вісімок» у програмі «Блюз».', { voice: 'strat', swing: true, swingLabel: 'Свінг' }, [
    {
      title: 'Свінг і септакорди',
      lessons: [
        {
          id: 'swing-eighths', kind: 'rhythm', title: 'Свінгові вісімки', bpm: 76,
          text: 'На повільному темпі зіграй першу вісімку довше за другу. Метроном відмічає чверті, а між ними слухай нерівні пари з прикладу.',
          chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
          bars: ['xe xe xe xe xe xe xe xe', 'xq xe xe xq xe xe', 'xe xe xq re xe xq', 'xe xe xe xe xh'],
        },
        {
          id: 'chord-tones', kind: 'notes', title: 'Ноти До мажор 7',
          text: 'До, Мі, Соль і Сі утворюють Cmaj7. Після вправи зіграй їх по черзі від До до Сі й послухай, як Сі тяжіє до До.',
          pool: ['C4', 'E4', 'G4', 'B3'],
        },
        {
          id: 'two-five-one', kind: 'melody', title: 'II–V–I в До мажорі', bpm: 70,
          text: 'Зігравай по одній ноті з Dm7, G7 і Cmaj7. Прислухайся, як Сі в G7 переходить у До на початку наступного такту.',
          chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
          bars: ['D4q F4q A3q C4q', 'G3q D4q F4q B3q', 'C4q E4q G4q B3q', 'C4h E4h'],
        },
      ],
    },
    {
      title: 'Ходовий бас і джазова фраза',
      lessons: [
        {
          id: 'walking', kind: 'melody', title: 'Ходовий бас', bpm: 72,
          text: 'Грай по одній ноті на кожну долю. В останній долі Сі веде до До, а До-дієз — до Ре, коли вправа піде по колу.',
          chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
          bars: ['D3q F3q A3q G#3q', 'G3q F3q D3q B2q', 'C3q E3q G3q B3q', 'C4q B3q G3q C#3q'],
        },
        {
          id: 'chromatic', kind: 'melody', title: 'Хроматичний підхід', bpm: 72,
          text: 'Перед цільовою нотою зіграй сусідню на півтону нижче. У другому такті Ре-дієз веде до Мі, а в останньому Сі підводить до До.',
          chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
          bars: ['D4e F4e A3q C4q C#4e D4e', 'D4e D#4e E4q D4q B3q', 'C4e E4e G4q E4q D4q', 'C4q re B3e C4h'],
        },
        {
          id: 'turnaround', kind: 'melody', title: 'Свінгова фраза з поверненням', bpm: 80,
          text: 'Зіграй чотири такти як одну фразу. Під Am7 почни з короткої паузи, під G7 підведи Сі до До на останній долі.',
          chords: ['Cmaj7', 'Am7', 'Dm7', 'G7'],
          bars: ['E4e G4e E4q D4e C4e B3q', 're C4e E4q G4e E4e A3q', 'F4e E4e D4q C4e A3e F3q', 'G3e B3e D4q F4e B3e C4q'],
        },
        {
          id: 'arpeggios',
          kind: 'melody',
          title: 'Арпеджіо септакордів',
          bpm: 66,
          text: 'Кожен акорд II–V–I зіграй знизу вгору по чотирьох нотах. Септима, четверта нота, дає акорду джазовий колір.',
          chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
          bars: ['D3e F3e A3e C4e D4q A3q', 'G2e B2e D3e F3e G3q D3q', 'C3e E3e G3e B3e C4q G3q', 'E4q D4q C4h'],
        },
      ],
    },
  ]),
];
