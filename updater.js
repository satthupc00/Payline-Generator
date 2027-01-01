// ---------------------------------------------------------------------------
// Auto update — installed copies check GitHub Releases of this repo (see "publish" in
// package.json) only when the user clicks the update button. A newer version is then downloaded and
// the user is asked to restart; if they choose "later" it installs on the next quit.
// Only works for copies installed with the Setup .exe (NSIS), not the portable .exe.
// ---------------------------------------------------------------------------
const { app, ipcMain, dialog } = require('electron');

// "Cập nhật" button: check now. Progress comes back through 'update-status' events;
// an install-ready update is installed by the same button (update-install).
let checkNow = null;
ipcMain.handle('update-check', async () => {
  if (!checkNow) return { result: { state: 'dev' } }; // not an installed copy (npm start)
  checkNow();
  return { result: { state: 'checking' } };
});

function initUpdater(getWindow) {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  const send = status => {
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('update-status', status);
  };
  const install = () => autoUpdater.quitAndInstall(true, true);

  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => send({ state: 'latest' }));
  autoUpdater.on('update-available', info => send({ state: 'downloading', version: info.version, percent: 0 }));
  autoUpdater.on('download-progress', p => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', async info => {
    send({ state: 'ready', version: info.version });
    const win = getWindow();
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Có bản cập nhật',
      message: `M Payline Generator v${info.version} đã tải xong`,
      detail: 'Khởi động lại app để cập nhật ngay?',
      buttons: ['Cập nhật ngay', 'Để sau'],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    });
    if (response === 0) install();
  });
  autoUpdater.on('error', err => {
    console.warn('[updater]', err && err.message);
    send({ state: 'error' });
  });

  ipcMain.on('update-install', install);

  const check = () => autoUpdater.checkForUpdates().catch(() => send({ state: 'error' }));
  checkNow = check;
}

module.exports = { initUpdater };
