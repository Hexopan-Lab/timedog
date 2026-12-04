import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '@shared/types'

const api: Api = {
  platform: process.platform,
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  saveSync: (data) => {
    ipcRenderer.sendSync('data:saveSync', data)
  }
}

contextBridge.exposeInMainWorld('timedog', api)
