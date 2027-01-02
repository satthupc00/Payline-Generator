const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { initLicense, isLocked } = require('./license.js');
const { initUpdater } = require('./updater.js');

ipcMain.on('get-app-version', (e) => { e.returnValue = app.getVersion(); });

// Must match build.appId so Windows groups the installed app under its own name, not "Electron".
if (process.platform === 'win32') app.setAppUserModelId('com.mondiro.paylinegenerator');
// Giữ thư mục dữ liệu từ trước khi đổi tên app, để không mất key kích hoạt và cài đặt cũ (KEEP-OLD)
app.setPath('userData', path.join(app.getPath('appData'), 'Mondiro Payline Generator')); // KEEP-OLD
app.setName('M Payline Generator');

const STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
  } catch {
    return { width: 1280, height: 820, x: undefined, y: undefined };
  }
}

function saveWindowState(win) {
  const bounds = win.getBounds();
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(bounds));
  } catch {}
}

let mainWindow;
let projectDirty = false; // renderer reports unsaved changes in the open project file
ipcMain.on('project:dirty', (evt, dirty) => { projectDirty = !!dirty; });

function createWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#150c28',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', (e) => {
    saveWindowState(mainWindow);
    if (!projectDirty) return;
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      title: 'Chưa lưu',
      message: 'File đang làm có thay đổi chưa lưu.',
      detail: 'Thoát luôn thì các thay đổi đó sẽ mất. Bấm "Huỷ" rồi dùng nút Xuất file (Ctrl+S) để lưu.',
      buttons: ['Thoát không lưu', 'Huỷ'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    });
    if (choice === 1) e.preventDefault();
  });
}

app.whenReady().then(() => {
  // No default menu: its shortcuts (reload, DevTools) could get past the lock screen.
  Menu.setApplicationMenu(null);
  createWindow();
  initLicense(() => mainWindow);
  initUpdater(() => mainWindow);
});

// F12 / Ctrl+Shift+I open DevTools only while the app is unlocked.
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const devtools = input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i');
    if (devtools && !isLocked()) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ---- IPC: file dialogs ----

ipcMain.handle('dialog:openImages', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }]
  });
  if (res.canceled) return [];
  return res.filePaths.map((p) => {
    const data = fs.readFileSync(p);
    return { path: p, name: path.basename(p), dataUrl: `data:image/${path.extname(p).slice(1)};base64,${data.toString('base64')}` };
  });
});

ipcMain.handle('dialog:openFlipbookFolder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
  if (res.canceled || res.filePaths.length === 0) return [];
  return readFlipbookFolder(res.filePaths[0]);
});

// Re-reads the flipbook folder / background image saved in a project file.
ipcMain.handle('fs:readFlipbookFolder', async (evt, dir) => readFlipbookFolder(dir));
ipcMain.handle('fs:readImageFile', async (evt, p) => {
  try {
    const data = fs.readFileSync(p);
    return { path: p, name: path.basename(p), dataUrl: `data:image/${path.extname(p).slice(1)};base64,${data.toString('base64')}` };
  } catch {
    return null;
  }
});

function readFlipbookFolder(dir) {
  const IMG_EXT = new Set(['.png', '.jpg', '.jpeg']);
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => IMG_EXT.has(path.extname(f).toLowerCase()));
  } catch {
    return [];
  }
  files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return files.map((f) => {
    const p = path.join(dir, f);
    const data = fs.readFileSync(p);
    return { path: p, name: f, dataUrl: `data:image/${path.extname(f).slice(1)};base64,${data.toString('base64')}` };
  });
}

ipcMain.handle('dialog:openSingleImage', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }]
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const p = res.filePaths[0];
  const data = fs.readFileSync(p);
  return { path: p, name: path.basename(p), dataUrl: `data:image/${path.extname(p).slice(1)};base64,${data.toString('base64')}` };
});

ipcMain.handle('dialog:chooseOutputFolder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled) return null;
  return res.filePaths[0];
});

// Writes json + atlas + atlas pages, plus every region as its own PNG in
// <outputDir>/Images (what a Spine project imports the json against).
ipcMain.handle('fs:exportBundle', async (evt, { outputDir, baseName, jsonText, atlasText, pngPages, images = [] }) => {
  if (isLocked()) return { ok: false, error: 'App chưa được kích hoạt.' };
  const safe = (n) => path.basename(String(n)); // never write outside the chosen folder
  try {
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, `${safe(baseName)}.json`), jsonText, 'utf-8');
    fs.writeFileSync(path.join(outputDir, `${safe(baseName)}.atlas`), atlasText, 'utf-8');
    for (const page of pngPages) {
      const base64 = page.dataUrl.split(',')[1];
      fs.writeFileSync(path.join(outputDir, safe(page.fileName)), Buffer.from(base64, 'base64'));
    }
    if (images.length) {
      const imgDir = path.join(outputDir, 'Images');
      fs.mkdirSync(imgDir, { recursive: true });
      for (const img of images) {
        fs.writeFileSync(path.join(imgDir, safe(img.fileName)), Buffer.from(img.dataUrl.split(',')[1], 'base64'));
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// A plain text file next to the export (the .bat that builds the Spine projects).
ipcMain.handle('fs:writeText', async (evt, { outputDir, fileName, text }) => {
  if (isLocked()) return { ok: false, error: 'App chưa được kích hoạt.' };
  try {
    fs.writeFileSync(path.join(outputDir, path.basename(String(fileName))), text, 'utf-8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// Folder of the sample project's images (inside the app; readable from app.asar too).
ipcMain.handle('app:samplePath', () => path.join(__dirname, 'renderer', 'sample'));

// ---- IPC: project file (.payline) — the whole working session ----

const PROJECT_FILTERS = [{ name: 'Payline project', extensions: ['payline'] }];

// filePath = the file currently open; null (never saved) or saveAs → ask where to save.
ipcMain.handle('project:save', async (evt, { filePath, data, suggestedName, saveAs }) => {
  if (isLocked()) return { ok: false, error: 'App chưa được kích hoạt.' };
  let target = saveAs ? null : filePath;
  if (!target) {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Lưu file Payline',
      defaultPath: filePath || `${suggestedName || 'Untitled'}.payline`,
      filters: PROJECT_FILTERS
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    target = res.filePath;
  }
  try {
    fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf-8');
    return { ok: true, filePath: target };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('project:open', async () => {
  if (isLocked()) return { ok: false, error: 'App chưa được kích hoạt.' };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Mở file Payline',
    properties: ['openFile'],
    filters: PROJECT_FILTERS
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
  try {
    const data = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf-8'));
    return { ok: true, filePath: res.filePaths[0], data };
  } catch (err) {
    return { ok: false, error: 'File không đọc được: ' + (err.message || String(err)) };
  }
});

// Mất shortcut trong Start Menu thì tạo lại khi mở app, để gõ tên trong Start là tìm ra.
// (Bộ cài không tạo lại shortcut khi cập nhật.) Chỉ chạy với bản đã cài, bỏ qua bản DEV / portable.
require('electron').app.whenReady().then(() => {
  const { app, shell } = require('electron'), fs = require('fs'), path = require('path');
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    const dir = path.dirname(process.execPath), name = 'M Payline Generator.lnk';
    if (!fs.readdirSync(dir).some(f => /^uninstall .*\.exe$/i.test(f))) return;
    const menus = [app.getPath('appData'), process.env.ProgramData || 'C:\\ProgramData']
      .map(d => path.join(d, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
    const has = (d, deep) => {
      try { return fs.readdirSync(d, { withFileTypes: true }).some(e => e.isDirectory() ? deep && has(path.join(d, e.name), false) : e.name.toLowerCase() === name.toLowerCase()); } catch { return false; }
    };
    if (menus.some(d => has(d, true))) return;
    fs.mkdirSync(menus[0], { recursive: true });
    shell.writeShortcutLink(path.join(menus[0], name), 'create', { target: process.execPath, cwd: dir, appUserModelId: 'com.mondiro.paylinegenerator' });
  } catch (e) { console.error('start menu shortcut:', e); }
});
