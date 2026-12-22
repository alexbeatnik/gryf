const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  askMicrophone: () => ipcRenderer.invoke('microphone:ask'),
  openMicrophoneSettings: () => ipcRenderer.invoke('microphone:settings'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openReleases: () => ipcRenderer.invoke('update:open'),
});
