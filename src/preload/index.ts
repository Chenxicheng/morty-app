import { contextBridge, ipcRenderer } from 'electron'
import { channels, type UsageApi } from '../features/usage/shared/api'
const usage: UsageApi = {
  detail: (query) => ipcRenderer.invoke(channels.detail, query),
  output: (query) => ipcRenderer.invoke(channels.output, query),
  refresh: () => ipcRenderer.invoke(channels.refresh),
  overview: (filters) => ipcRenderer.invoke(channels.overview, filters),
  sessions: (filters, query) => ipcRenderer.invoke(channels.sessions, filters, query)
}
contextBridge.exposeInMainWorld('usage', usage)
