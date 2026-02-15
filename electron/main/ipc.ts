import { BrowserWindow, desktopCapturer, ipcMain, screen } from 'electron'
import {
  addAutoSuggestion,
  attachCategoryToLink,
  detachCategoryFromLink,
  createCapture,
  createCategory,
  createLink,
  getCapture,
  getLink,
  listAutoSuggestions,
  listCaptures,
  listCategories,
  listLinkCategoryMap,
  listLinks,
  markSuggestionApproval,
  removeCapture,
  removeLink,
  updateCaptureMeta,
  updateCaptureOrder,
  updateLinkMeta,
  updateLinkOrder,
  updateLinkTitle,
  updateCaptureText
} from './db'
import { suggestCategories } from './services/classifier'
import { extractLinkMetadata, normalizeLinkUrl } from './services/links'
import { runOcrFromDataUrl } from './services/ocr'
import {
  applySuggestionSchema,
  attachCategorySchema,
  captureMetaUpdateSchema,
  captureOrderSchema,
  captureRemoveSchema,
  captureUpdateSchema,
  classifyInputSchema,
  createCategorySchema,
  createLinkSchema,
  linkOrderSchema,
  linkRemoveSchema,
  ocrInputSchema,
  updateLinkMetaSchema,
  updateLinkTitleSchema
} from './validation'

const LOW_CONFIDENCE_THRESHOLD = 0.65
const CAPTURE_HIDE_DELAY_MS = 250

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function registerIpcHandlers(): void {
  ipcMain.handle('capture:desktop-image', async () => {
    const appWindow = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null
    const wasVisible = appWindow?.isVisible() ?? false

    try {
      if (appWindow && wasVisible) {
        appWindow.hide()
        await wait(CAPTURE_HIDE_DELAY_MS)
      }

      const primaryDisplay = screen.getPrimaryDisplay()
      const { width, height } = primaryDisplay.size

      const screenSources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width, height }
      })

      const primaryScreen =
        screenSources.find((source) => source.display_id === String(primaryDisplay.id)) ?? screenSources[0] ?? null

      const target = primaryScreen
      if (!target) {
        throw new Error('No capture source available')
      }

      return {
        imageDataUrl: target.thumbnail.toDataURL(),
        imageWidth: target.thumbnail.getSize().width,
        imageHeight: target.thumbnail.getSize().height
      }
    } finally {
      if (appWindow && wasVisible) {
        appWindow.show()
        appWindow.focus()
      }
    }
  })
  ipcMain.handle('capture:run-ocr', async (_, input) => {
    const payload = ocrInputSchema.parse(input)
    const text = await runOcrFromDataUrl(payload.imageDataUrl)
    return createCapture({ ...payload, text })
  })

  ipcMain.handle('capture:list', () => listCaptures())

  ipcMain.handle('capture:update-text', (_, input) => {
    const payload = captureUpdateSchema.parse(input)
    return updateCaptureText(payload.captureId, payload.text)
  })

  ipcMain.handle('capture:update-meta', (_, input) => {
    const payload = captureMetaUpdateSchema.parse(input)
    return updateCaptureMeta(payload.captureId, payload.title, payload.note)
  })

  ipcMain.handle('capture:remove', (_, input) => {
    const payload = captureRemoveSchema.parse(input)
    removeCapture(payload.captureId)
    return { ok: true }
  })

  ipcMain.handle('capture:update-order', (_, input) => {
    const payload = captureOrderSchema.parse(input)
    updateCaptureOrder(payload.captureIds)
    return { ok: true }
  })

  ipcMain.handle('links:create', async (_, input) => {
    const payload = createLinkSchema.parse(input)
    const normalizedUrl = normalizeLinkUrl(payload.url)
    const meta = await extractLinkMetadata(normalizedUrl)
    return createLink({ url: normalizedUrl, ...meta })
  })

  ipcMain.handle('links:list', () => listLinks())

  ipcMain.handle('links:update-title', (_, input) => {
    const payload = updateLinkTitleSchema.parse(input)
    return updateLinkTitle(payload.linkId, payload.title)
  })

  ipcMain.handle('links:update-meta', (_, input) => {
    const payload = updateLinkMetaSchema.parse(input)
    return updateLinkMeta(payload.linkId, payload.title, payload.note)
  })

  ipcMain.handle('links:remove', (_, input) => {
    const payload = linkRemoveSchema.parse(input)
    removeLink(payload.linkId)
    return { ok: true }
  })

  ipcMain.handle('links:update-order', (_, input) => {
    const payload = linkOrderSchema.parse(input)
    updateLinkOrder(payload.linkIds)
    return { ok: true }
  })

  ipcMain.handle('categories:list', () => listCategories())

  ipcMain.handle('categories:create', (_, input) => {
    const payload = createCategorySchema.parse(input)
    return createCategory(payload.name)
  })

  ipcMain.handle('categories:attach-link', (_, input) => {
    const payload = attachCategorySchema.parse(input)
    attachCategoryToLink(payload.linkId, payload.categoryId)
    return { ok: true }
  })

  ipcMain.handle('categories:detach-link', (_, input) => {
    const payload = attachCategorySchema.parse(input)
    detachCategoryFromLink(payload.linkId, payload.categoryId)
    return { ok: true }
  })

  ipcMain.handle('categories:link-map', () => listLinkCategoryMap())

  ipcMain.handle('classify:suggest', async (_, input) => {
    const payload = classifyInputSchema.parse(input)

    const baseText = payload.targetType === 'capture' ? getCapture(payload.targetId).editedText : getLink(payload.targetId).description
    const baseTitle = payload.targetType === 'capture' ? `Capture ${payload.targetId}` : getLink(payload.targetId).title

    const suggestions = await suggestCategories({ title: baseTitle, text: baseText })
    const persisted = suggestions.map((suggestion) =>
      addAutoSuggestion({
        targetType: payload.targetType,
        targetId: payload.targetId,
        suggestedCategory: suggestion.suggestedCategory,
        confidence: suggestion.confidence,
        rationale: suggestion.rationale
      })
    )

    return {
      threshold: LOW_CONFIDENCE_THRESHOLD,
      suggestions: persisted
    }
  })

  ipcMain.handle('classify:list', (_, input) => {
    const payload = classifyInputSchema.parse(input)
    return listAutoSuggestions(payload.targetType, payload.targetId)
  })

  ipcMain.handle('classify:apply', (_, input) => {
    const payload = applySuggestionSchema.parse(input)
    const suggestion = markSuggestionApproval(payload.suggestionId, payload.approved)

    if (payload.approved && suggestion.targetType === 'link') {
      const category = createCategory(suggestion.suggestedCategory)
      attachCategoryToLink(suggestion.targetId, category.id)
    }

    return suggestion
  })
}



