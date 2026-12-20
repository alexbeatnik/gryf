// Чи запускається вже зібрана апка: відкриває її з окремим профілем і дивиться, що головна намалювалася без помилок.
// node tools/release/smoke.mjs <шлях до виконуваного файлу>
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 9555;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Рядок ::error:: GitHub показує просто на сторінці збірки.
const fail = (text) => {
  console.log(`${process.env.CI ? '::error::' : ''}${text}`);
  process.exit(1);
};

const exe = process.argv[2];
if (!exe) fail('Вкажи шлях до апки');
const profile = await mkdtemp(path.join(tmpdir(), 'gryf-smoke-'));
const child = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--mute-audio'], { stdio: 'ignore' });
child.once('error', (e) => fail(`Апка не запустилась: ${e.message}`));
child.once('exit', (code) => fail(`Апка закрилась сама, код ${code}`));
process.once('exit', () => child.kill());

let target;
for (let i = 0; i < 120 && !target; i++) {
  await sleep(500);
  const pages = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => []);
  target = pages.find((p) => p.url.startsWith('gryf://'));
}
if (!target) fail('Вікно апки не відкрилося за хвилину');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
const waiting = new Map();
const problems = [];
let id = 0;
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) waiting.get(m.id)(m.result);
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
};
const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

await send('Runtime.enable');
await send('Log.enable');
await send('Page.reload'); // щоб побачити й помилки самого завантаження
await sleep(3000);
const seen = await run(`({
  title: document.querySelector('h1')?.innerText,
  lessons: document.querySelectorAll('.card').length,
  fonts: [...document.fonts].filter((f) => f.status === 'loaded').length,
  platform: window.desktop?.platform,
})`);
if (!seen?.title || !seen.lessons || seen.platform !== process.platform) fail(`Головна не намалювалась: ${JSON.stringify(seen)}`);
if (problems.length) fail(`Помилки на сторінці: ${problems.join(' | ')}`);
console.log(`${process.env.CI ? '::notice::' : ''}Апка запустилась на ${seen.platform}: «${seen.title}», уроків ${seen.lessons}, шрифтів ${seen.fonts}`);
child.removeAllListeners('exit');
process.exit(0);
