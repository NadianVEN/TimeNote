const { contextBridge, ipcRenderer } = require('electron');
const call = name => (...a) => ipcRenderer.invoke(name, ...a);
contextBridge.exposeInMainWorld('agenda', {
  load: call('load'), save: call('save'), importFile: call('importFile'), exportFile: call('exportFile'), openFolder: call('openFolder'), theme: call('theme'),
  autostart: call('autostart'), canAutostart: call('canAutostart'), ready: call('ready'), reminderAct: call('reminderAct'), reminderSize: call('reminderSize'),
  on(channel, fn) { if (['changed', 'add', 'open', 'reminders'].includes(channel)) ipcRenderer.on(channel, (_e, d) => fn(d)); }
});
