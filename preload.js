const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('paylineAPI', {
  openImages: () => ipcRenderer.invoke('dialog:openImages'),
  openFlipbookFolder: () => ipcRenderer.invoke('dialog:openFlipbookFolder'),
  openSingleImage: () => ipcRenderer.invoke('dialog:openSingleImage'),
  chooseOutputFolder: () => ipcRenderer.invoke('dialog:chooseOutputFolder'),
  exportBundle: (payload) => ipcRenderer.invoke('fs:exportBundle', payload),
  writeText: (payload) => ipcRenderer.invoke('fs:writeText', payload),
  readFlipbookFolder: (dir) => ipcRenderer.invoke('fs:readFlipbookFolder', dir),
  readImageFile: (p) => ipcRenderer.invoke('fs:readImageFile', p),
  saveProject: (payload) => ipcRenderer.invoke('project:save', payload),
  openProject: () => ipcRenderer.invoke('project:open'),
  setDirty: (dirty) => ipcRenderer.send('project:dirty', !!dirty),
  samplePath: () => ipcRenderer.invoke('app:samplePath'),
  // full path of a file/folder dropped onto the window
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } }
});

// Lock screen, Admin panel and update pill (renderer/license-ui.js). Handlers live in license.js / updater.js.
contextBridge.exposeInMainWorld('licenseAPI', {
  appVersion: ipcRenderer.sendSync('get-app-version'),
  invoke: (channel, ...args) => {
    const allowed = ['license-check', 'license-activate', 'admin-status', 'admin-login', 'admin-logout',
      'admin-list', 'admin-add', 'admin-set-active', 'admin-remove', 'admin-regenerate', 'clipboard-write', 'check-latest', 'update-check',
      'admin-set-max', 'admin-remove-device', 'admin-seats-on'];
    if (!allowed.includes(channel)) return Promise.reject(new Error('Kênh không hợp lệ: ' + channel));
    return ipcRenderer.invoke(channel, ...args);
  },
  onLicenseStatus: (cb) => ipcRenderer.on('license-status', (_e, status) => cb(status)),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_e, status) => cb(status)),
  installUpdate: () => ipcRenderer.send('update-install')
});
