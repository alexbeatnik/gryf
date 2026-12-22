// Запускає справжню апку для перевірки: окремий профіль, без звуку й без запиту до мікрофона.
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { app, net, shell, systemPreferences } from 'electron';

app.setPath('userData', process.env.GRYF_E2E_PROFILE);
app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'darwin') systemPreferences.askForMediaAccess = async () => true;

// Перевірки не ходять в інтернет: «GitHub» відповідає тим, що сказав сценарій, а посилання лише записуються.
const release = process.env.GRYF_E2E_RELEASE;
net.fetch = async () => ({ ok: Boolean(release), json: async () => ({ tag_name: release }) });
shell.openExternal = async (url) => appendFileSync(path.join(process.env.GRYF_E2E_PROFILE, 'opened.txt'), `${url}\n`);

await import('../../electron/main.js');
