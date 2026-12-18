import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('cricket', { notify: (title: string, body: string) => ipcRenderer.send('notify', { title, body }) })
