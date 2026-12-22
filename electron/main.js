import { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, protocol, session, shell, systemPreferences } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { findUpdate, RELEASES_PAGE } from './update.js';

const ROOT = path.join(import.meta.dirname, '..', 'app');
const ORIGIN = 'gryf://app';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

// Власна схема замість file://: модулі, ворклети й збережений прогрес працюють як на звичайному сайті.
protocol.registerSchemesAsPrivileged([
  { scheme: 'gryf', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

async function serve(request) {
  const url = new URL(request.url);
  const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname);
  const file = path.join(ROOT, name);
  const type = TYPES[path.extname(file)];
  if (url.host !== 'app' || !type || !file.startsWith(ROOT + path.sep)) {
    return new Response('Not found', { status: 404 });
  }
  try {
    return new Response(await readFile(file), { headers: { 'content-type': type } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

function allowOnlySound() {
  const ours = (origin) => (origin ?? '').startsWith(ORIGIN);
  session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) => {
    const audioOnly = (details.mediaTypes ?? []).every((t) => t === 'audio');
    done(permission === 'media' && audioOnly && ours(contents.getURL()));
  });
  // Мікрофон і вибір навушників, більше нічого.
  session.defaultSession.setPermissionCheckHandler(
    (_contents, permission, origin, details) =>
      ours(origin) && (permission === 'speaker-selection' || (permission === 'media' && details.mediaType !== 'video')),
  );
}

ipcMain.handle('microphone:ask', async () => {
  if (process.platform !== 'darwin') return true;
  return systemPreferences.askForMediaAccess('microphone');
});

ipcMain.handle('microphone:settings', () => {
  const page = {
    darwin: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
    win32: 'ms-settings:privacy-microphone',
  }[process.platform];
  if (page) return shell.openExternal(page);
});

// Мережа — лише тут: сторінка апки нічого, крім власних файлів, відкрити не може.
ipcMain.handle('update:check', () => findUpdate(app.getVersion(), (...args) => net.fetch(...args)));
ipcMain.handle('update:open', () => shell.openExternal(RELEASES_PAGE));

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac
        ? [{ label: app.name, submenu: [{ role: 'about', label: 'Про «Гриф»' }, { type: 'separator' }, { role: 'hide', label: 'Сховати' }, { role: 'quit', label: 'Завершити' }] }]
        : []),
      // Без цього меню на Mac не працюють ⌘C, ⌘V і ⌘A у полі пошуку.
      {
        label: 'Редагування',
        submenu: [
          { role: 'undo', label: 'Скасувати' },
          { role: 'redo', label: 'Повторити' },
          { type: 'separator' },
          { role: 'cut', label: 'Вирізати' },
          { role: 'copy', label: 'Копіювати' },
          { role: 'paste', label: 'Вставити' },
          { role: 'selectAll', label: 'Вибрати все' },
        ],
      },
      {
        label: 'Вигляд',
        submenu: [
          { role: 'resetZoom', label: 'Звичайний розмір' },
          { role: 'zoomIn', label: 'Більше' },
          { role: 'zoomOut', label: 'Менше' },
          { role: 'togglefullscreen', label: 'На весь екран' },
          ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'reload', label: 'Перезавантажити' }, { role: 'toggleDevTools', label: 'Інструменти розробника' }]),
        ],
      },
      ...(mac ? [{ label: 'Вікно', submenu: [{ role: 'minimize', label: 'Згорнути' }, { role: 'close', label: 'Закрити' }] }] : []),
    ]),
  );
}

function openWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 880,
    minHeight: 660,
    title: 'Гриф',
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141311' : '#f6f4ef',
    // На Mac шапка апки й є шапкою вікна; у Windows і Linux лишаємо звичну рамку.
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 24 } } : {}),
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      backgroundThrottling: false, // метроном не має збиватися, коли вікно не зверху
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadURL(`${ORIGIN}/`);
  return win;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('gryf', serve);
    allowOnlySound();
    buildMenu();
    openWindow();
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) openWindow();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
