const { contextBridge, ipcRenderer } = require('electron');
const call = name => (...a) => ipcRenderer.invoke(name, ...a);
contextBridge.exposeInMainWorld('agenda', {
  linux: process.platform === 'linux',
  load: call('load'), save: call('save'), importFile: call('importFile'), exportFile: call('exportFile'), openFolder: call('openFolder'), theme: call('theme'),
  autostart: call('autostart'), canAutostart: call('canAutostart'), ready: call('ready'), reminderAct: call('reminderAct'), reminderSize: call('reminderSize'),
  linkPage: call('linkPage'), copyImage: call('copyImage'), saveImage: call('saveImage'), copyText: call('copyText'), mail: call('mail'),
  fond: call('fond'), pickFond: call('pickFond'), keepFond: call('keepFond'),
  on(channel, fn) { if (['changed', 'add', 'open', 'reminders', 'visible'].includes(channel)) ipcRenderer.on(channel, (_e, d) => fn(d)); }
});
