'use strict';
// The only bridge between the pages and the main process: a short allow-list.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('yugure', {
  // wallpaper page
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onSettings: cb => ipcRenderer.on('settings', (_e, s) => cb(s)),
  onCursor: cb => ipcRenderer.on('cursor', (_e, p) => cb(p)),
  onGolden: cb => ipcRenderer.on('golden', () => cb()),
  musicStatus: s => ipcRenderer.send('music:status', String(s)),
  // settings window
  getAll: () => ipcRenderer.invoke('settings:all'),
  onAll: cb => ipcRenderer.on('settings:all', (_e, s) => cb(s)),
  set: (key, value) => ipcRenderer.send('settings:set', String(key), value),
  setDemo: on => ipcRenderer.send('settings:demo', !!on),
  openPrivacy: () => ipcRenderer.send('settings:privacy'),
  quit: () => ipcRenderer.send('app:quit'),
});
