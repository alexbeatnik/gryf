// Перевірки інтерфейсу manul'ом. Запускає справжню апку з підставною гітарою і тестовою панеллю,
// під'єднує до неї manul через DevTools і проганяє .hunt-файли з tests/.
//   npm run ui                      усі перевірки
//   npm run ui -- tests/first.hunt  одна
//   npm run ui -- --open            лише відкрити апку для manul map / run-step, Ctrl+C — закрити
import { spawn } from 'node:child_process';
import { launch } from '../e2e/app.mjs';

const here = import.meta.dirname;
const args = process.argv.slice(2);
const open = args.includes('--open');
const targets = args.filter((a) => !a.startsWith('--'));
const page = await launch(null, { panel: true, port: Number(process.env.GRYF_CDP_PORT ?? 9333) });

if (open) {
  console.log(`Апка відкрита для manul: --cdp ${page.base}`);
  process.on('SIGINT', async () => (await page.close(), process.exit(0)));
  process.on('SIGTERM', async () => (await page.close(), process.exit(0)));
} else {
  // Усі перевірки ділять одне вікно: кожна сама скидає прогрес і відкриває потрібний екран.
  const manul = spawn('manul', ['run', ...(targets.length ? targets : ['tests/']), '--cdp', page.base, '--isolate=false', ...args.filter((a) => a.startsWith('--'))], { cwd: here, stdio: 'inherit' });
  const code = await new Promise((resolve) => manul.on('exit', resolve));
  if (page.problems.length) console.log('Помилки в консолі апки:\n' + page.problems.join('\n'));
  await page.close();
  process.exit(code || (page.problems.length ? 1 : 0));
}
