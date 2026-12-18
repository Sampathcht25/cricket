"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('cricket', { notify: (title, body) => electron_1.ipcRenderer.send('notify', { title, body }) });
