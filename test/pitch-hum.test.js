import { checkEveryNote } from '../test-support/every-note.js';

checkEveryNote('гул 50 Гц і шипіння', 48000, {}, { hum: 0.006, hiss: 0.003 });
