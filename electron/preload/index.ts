import { contextBridge, ipcRenderer } from 'electron'
import type { AutoClassifyInput, CreateLinkInput, OcrInput } from '../../shared/types'

const api = {
  capture: {
    captureDesktop: () => ipcRenderer.invoke('capture:desktop-image'),
    runOcr: (input: OcrInput) => ipcRenderer.invoke('capture:run-ocr', input),
    list: () => ipcRenderer.invoke('capture:list'),
    updateText: (captureId: number, text: string) => ipcRenderer.invoke('capture:update-text', { captureId, text }),
    updateMeta: (captureId: number, title: string, note: string) =>
      ipcRenderer.invoke('capture:update-meta', { captureId, title, note }),
    updateOrder: (captureIds: number[]) => ipcRenderer.invoke('capture:update-order', { captureIds }),
    remove: (captureId: number) => ipcRenderer.invoke('capture:remove', { captureId })
  },
  links: {
    create: (input: CreateLinkInput) => ipcRenderer.invoke('links:create', input),
    list: () => ipcRenderer.invoke('links:list'),
    updateTitle: (linkId: number, title: string) => ipcRenderer.invoke('links:update-title', { linkId, title }),
    updateMeta: (linkId: number, title: string, note: string) => ipcRenderer.invoke('links:update-meta', { linkId, title, note }),
    updateOrder: (linkIds: number[]) => ipcRenderer.invoke('links:update-order', { linkIds }),
    remove: (linkId: number) => ipcRenderer.invoke('links:remove', { linkId })
  },
  categories: {
    list: () => ipcRenderer.invoke('categories:list'),
    create: (name: string) => ipcRenderer.invoke('categories:create', { name }),
    attachToLink: (linkId: number, categoryId: number) => ipcRenderer.invoke('categories:attach-link', { linkId, categoryId }),
    detachFromLink: (linkId: number, categoryId: number) =>
      ipcRenderer.invoke('categories:detach-link', { linkId, categoryId }),
    linkMap: () => ipcRenderer.invoke('categories:link-map')
  },
  classify: {
    suggest: (input: AutoClassifyInput) => ipcRenderer.invoke('classify:suggest', input),
    list: (input: AutoClassifyInput) => ipcRenderer.invoke('classify:list', input),
    apply: (suggestionId: number, approved: boolean) => ipcRenderer.invoke('classify:apply', { suggestionId, approved })
  }
}

contextBridge.exposeInMainWorld('insightApi', api)
