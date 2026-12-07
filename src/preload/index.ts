import { contextBridge, ipcRenderer } from 'electron'
import { usageChannel, type RefreshUsage } from '../features/token-overview/shared/usage'
const refresh: RefreshUsage = (revision) => ipcRenderer.invoke(usageChannel, revision)
contextBridge.exposeInMainWorld('tokenOverview', { refresh })
