// Запускає справжню апку для перевірки: окремий профіль, без звуку й без запиту до мікрофона.
import { app, systemPreferences } from 'electron';

app.setPath('userData', process.env.GRYF_E2E_PROFILE);
app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'darwin') systemPreferences.askForMediaAccess = async () => true;

await import('../../electron/main.js');
