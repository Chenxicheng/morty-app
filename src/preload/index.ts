import { contextBridge, ipcRenderer } from 'electron'
import { channels, type UsageApi } from '../features/usage/shared/api'
const usage: UsageApi = {
  refresh: () => ipcRenderer.invoke(channels.refresh),
  overview: (filters) => ipcRenderer.invoke(channels.overview, filters),
  sessions: (filters, query) => ipcRenderer.invoke(channels.sessions, filters, query)
}
contextBridge.exposeInMainWorld('usage', usage)
