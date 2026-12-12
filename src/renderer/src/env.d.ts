/// <reference types="vite/client" />
import type { UsageApi } from '../../features/usage/shared/api'
declare global {
  interface Window {
    usage: UsageApi
  }
}
