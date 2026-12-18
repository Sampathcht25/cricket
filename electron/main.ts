import { app, BrowserWindow, Notification, ipcMain, nativeTheme } from 'electron'
import path from 'path'
const isDev = !app.isPackaged
app.setName('Cricket')

function create() {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icons/cricket.png')
    : path.join(app.getAppPath(), 'build/icons/cricket.png')
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600,
    title: 'Cricket',
    ...(process.platform !== 'darwin' ? { icon: iconPath } : {}),
    titleBarStyle: 'hiddenInset', vibrancy: 'sidebar', trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  })
  isDev ? win.loadURL('http://localhost:5173') : win.loadFile(path.join(__dirname, '../dist/index.html'))
}
ipcMain.on('notify', (_e, p: { title: string; body: string }) => new Notification(p).show())
ipcMain.handle('is-dark', () => nativeTheme.shouldUseDarkColors)
app.whenReady().then(() => {
  create()
})
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
