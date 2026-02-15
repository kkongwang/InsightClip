/// <reference types="vite/client" />

import type { InsightApi } from '../shared/types'

declare global {
  interface Window {
    insightApi: InsightApi
  }
}

export {}
