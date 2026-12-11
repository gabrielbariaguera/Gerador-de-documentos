const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    isElectron: true,
    printHtml: (html) => ipcRenderer.invoke('app:print-html', html),
    relaunchApp: () => ipcRenderer.invoke('app:relaunch')
});
