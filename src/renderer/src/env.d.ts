/// <reference types="vite/client" />
import type { RefreshUsage } from '../../features/token-overview/shared/usage'
declare global {
  interface Window {
    tokenOverview: { refresh: RefreshUsage }
  }
}
