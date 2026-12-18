"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
const isDev = !electron_1.app.isPackaged;
electron_1.app.setName('Cricket');
function create() {
    const iconPath = electron_1.app.isPackaged
        ? path_1.default.join(process.resourcesPath, 'icons/cricket.png')
        : path_1.default.join(electron_1.app.getAppPath(), 'build/icons/cricket.png');
    const win = new electron_1.BrowserWindow({
        width: 1280, height: 820, minWidth: 900, minHeight: 600,
        title: 'Cricket',
        ...(process.platform !== 'darwin' ? { icon: iconPath } : {}),
        titleBarStyle: 'hiddenInset', vibrancy: 'sidebar', trafficLightPosition: { x: 16, y: 18 },
        backgroundColor: '#00000000',
        webPreferences: { preload: path_1.default.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
    });
    isDev ? win.loadURL('http://localhost:5173') : win.loadFile(path_1.default.join(__dirname, '../dist/index.html'));
}
electron_1.ipcMain.on('notify', (_e, p) => new electron_1.Notification(p).show());
electron_1.ipcMain.handle('is-dark', () => electron_1.nativeTheme.shouldUseDarkColors);
electron_1.app.whenReady().then(() => {
    create();
});
electron_1.app.on('window-all-closed', () => process.platform !== 'darwin' && electron_1.app.quit());
