import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AutoSuggestion, CaptureRecord, CategoryRecord, LinkCategoryMap, LinkRecord } from '../shared/types'

type Point = { x: number; y: number }
type CropRect = { left: number; top: number; width: number; height: number }

function toRect(a: Point, b: Point): CropRect {
  const left = Math.min(a.x, b.x)
  const top = Math.min(a.y, b.y)
  const width = Math.abs(a.x - b.x)
  const height = Math.abs(a.y - b.y)
  return { left, top, width, height }
}

function reorderIds(ids: number[], draggedId: number, targetId: number): number[] {
  if (draggedId === targetId) return ids
  const next = ids.filter((id) => id !== draggedId)
  const targetIndex = next.indexOf(targetId)
  if (targetIndex < 0) return ids
  next.splice(targetIndex, 0, draggedId)
  return next
}

function syncOrderWithRows<T extends { id: number }>(prev: number[], rows: T[]): number[] {
  const ids = rows.map((row) => row.id)
  const kept = prev.filter((id) => ids.includes(id))
  const appended = ids.filter((id) => !kept.includes(id))
  return [...kept, ...appended]
}

export default function App() {
  const [captures, setCaptures] = useState<CaptureRecord[]>([])
  const [links, setLinks] = useState<LinkRecord[]>([])
  const [categories, setCategories] = useState<CategoryRecord[]>([])
  const [urlInput, setUrlInput] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [status, setStatus] = useState('Ready')
  const [selectedCaptureId, setSelectedCaptureId] = useState<number | null>(null)
  const [selectedLinkId, setSelectedLinkId] = useState<number | null>(null)
  const [captureTitleEditor, setCaptureTitleEditor] = useState('')
  const [captureNoteEditor, setCaptureNoteEditor] = useState('')
  const [linkTitleEditor, setLinkTitleEditor] = useState('')
  const [linkNoteEditor, setLinkNoteEditor] = useState('')
  const [captureEditor, setCaptureEditor] = useState('')
  const [captureOrder, setCaptureOrder] = useState<number[]>([])
  const [linkOrder, setLinkOrder] = useState<number[]>([])
  const [dragCaptureId, setDragCaptureId] = useState<number | null>(null)
  const [dragLinkId, setDragLinkId] = useState<number | null>(null)
  const [suggestions, setSuggestions] = useState<AutoSuggestion[]>([])
  const [linkCategoryMap, setLinkCategoryMap] = useState<LinkCategoryMap[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null)
  const [newLinkCategoryId, setNewLinkCategoryId] = useState<number | 'none'>('none')
  const [linkPanelStatus, setLinkPanelStatus] = useState('')
  const [isLinkBusy, setIsLinkBusy] = useState(false)
  const [selectionImage, setSelectionImage] = useState<{
    imageDataUrl: string
    imageWidth: number
    imageHeight: number
  } | null>(null)
  const [dragStart, setDragStart] = useState<Point | null>(null)
  const [dragCurrent, setDragCurrent] = useState<Point | null>(null)
  const [isDraggingSelection, setIsDraggingSelection] = useState(false)

  const selectionImageRef = useRef<HTMLImageElement | null>(null)

  const selectedCapture = useMemo(
    () => captures.find((capture) => capture.id === selectedCaptureId) ?? null,
    [captures, selectedCaptureId]
  )
  const selectedLink = useMemo(() => links.find((link) => link.id === selectedLinkId) ?? null, [links, selectedLinkId])

  const filteredLinks = useMemo(() => {
    if (selectedCategoryId === null) return links
    const allowedLinkIds = new Set(
      linkCategoryMap.filter((edge) => edge.categoryId === selectedCategoryId).map((edge) => edge.linkId)
    )
    return links.filter((link) => allowedLinkIds.has(link.id))
  }, [linkCategoryMap, links, selectedCategoryId])

  const orderedCaptures = useMemo(() => {
    const byId = new Map(captures.map((capture) => [capture.id, capture]))
    const ordered = captureOrder.map((id) => byId.get(id)).filter((capture): capture is CaptureRecord => Boolean(capture))
    const missing = captures.filter((capture) => !captureOrder.includes(capture.id))
    return [...ordered, ...missing]
  }, [captureOrder, captures])

  const orderedFilteredLinks = useMemo(() => {
    const byId = new Map(filteredLinks.map((link) => [link.id, link]))
    const ordered = linkOrder.map((id) => byId.get(id)).filter((link): link is LinkRecord => Boolean(link))
    const missing = filteredLinks.filter((link) => !linkOrder.includes(link.id))
    return [...ordered, ...missing]
  }, [filteredLinks, linkOrder])

  const selectionRect = useMemo(() => {
    if (!dragStart || !dragCurrent) return null
    return toRect(dragStart, dragCurrent)
  }, [dragStart, dragCurrent])
  const canRunSelectedOcr = useMemo(() => {
    return Boolean(selectionRect && selectionRect.width >= 12 && selectionRect.height >= 12)
  }, [selectionRect])

  useEffect(() => {
    void refreshAll()
  }, [])

  useEffect(() => {
    if (selectedCapture) {
      setCaptureTitleEditor(selectedCapture.title)
      setCaptureNoteEditor(selectedCapture.note)
      setCaptureEditor(selectedCapture.editedText)
    }
  }, [selectedCapture])

  useEffect(() => {
    setLinkTitleEditor(selectedLink?.title ?? '')
    setLinkNoteEditor(selectedLink?.note ?? '')
  }, [selectedLink])

  useEffect(() => {
    if (categories.length === 0) {
      setNewLinkCategoryId('none')
      return
    }

    const raw = localStorage.getItem('insightclip:lastLinkCategoryId')
    if (!raw) return
    const parsed = Number(raw)
    if (Number.isNaN(parsed)) return
    if (categories.some((c) => c.id === parsed)) {
      setNewLinkCategoryId(parsed)
    }
  }, [categories])

  async function refreshAll(): Promise<void> {
    const [capRows, linkRows, categoryRows, linkMapRows] = await Promise.all([
      window.insightApi.capture.list(),
      window.insightApi.links.list(),
      window.insightApi.categories.list(),
      window.insightApi.categories.linkMap()
    ])
    setCaptures(capRows)
    setLinks(linkRows)
    setCategories(categoryRows)
    setLinkCategoryMap(linkMapRows)
    setCaptureOrder((prev) => syncOrderWithRows(prev, capRows))
    setLinkOrder((prev) => syncOrderWithRows(prev, linkRows))
  }

  async function persistCaptureOrder(nextOrder: number[]): Promise<void> {
    try {
      await window.insightApi.capture.updateOrder(nextOrder)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save capture order'
      setStatus(`Failed to save capture order: ${message}`)
    }
  }

  async function persistLinkOrder(nextOrder: number[]): Promise<void> {
    try {
      await window.insightApi.links.updateOrder(nextOrder)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save link order'
      setLinkPanelStatus(`Failed to save link order: ${message}`)
      setStatus(`Failed to save link order: ${message}`)
    }
  }

  async function onCaptureAndOcr(): Promise<void> {
    try {
      setStatus('Capturing screen...')
      const desktopImage = await window.insightApi.capture.captureDesktop()
      setSelectionImage(desktopImage)
      setDragStart(null)
      setDragCurrent(null)
      setStatus('Drag to select area, then run OCR')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Capture failed'
      setStatus(`Capture failed: ${message}`)
    }
  }

  const closeSelection = useCallback((): void => {
    setSelectionImage(null)
    setDragStart(null)
    setDragCurrent(null)
    setIsDraggingSelection(false)
  }, [])

  function getMousePoint(event: React.MouseEvent<HTMLDivElement>): Point | null {
    const img = selectionImageRef.current
    if (!img) return null

    const rect = img.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      return null
    }

    return { x, y }
  }

  const runOcrFromSelection = useCallback(async (): Promise<void> => {
    if (!selectionImage || !selectionImageRef.current) return
    if (!selectionRect) {
      setStatus('Please drag an area first, then run OCR.')
      return
    }

    if (selectionRect.width < 12 || selectionRect.height < 12) {
      setStatus('Selection is too small. Drag a bigger area.')
      return
    }

    const imgElement = selectionImageRef.current
    const displayRect = imgElement.getBoundingClientRect()
    const scaleX = selectionImage.imageWidth / displayRect.width
    const scaleY = selectionImage.imageHeight / displayRect.height

    const sourceLeft = Math.round(selectionRect.left * scaleX)
    const sourceTop = Math.round(selectionRect.top * scaleY)
    const sourceWidth = Math.max(1, Math.round(selectionRect.width * scaleX))
    const sourceHeight = Math.max(1, Math.round(selectionRect.height * scaleY))

    const img = new Image()
    img.src = selectionImage.imageDataUrl
    await img.decode()

    const canvas = document.createElement('canvas')
    canvas.width = sourceWidth
    canvas.height = sourceHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setStatus('Canvas context unavailable')
      return
    }

    ctx.drawImage(img, sourceLeft, sourceTop, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight)

    try {
      setStatus('Running OCR...')
      const row = await window.insightApi.capture.runOcr({
        imageDataUrl: canvas.toDataURL('image/png'),
        imageWidth: sourceWidth,
        imageHeight: sourceHeight
      })
      setCaptures((prev) => [row, ...prev])
      setCaptureOrder((prev) => [row.id, ...prev.filter((id) => id !== row.id)])
      setSelectedCaptureId(row.id)
      setStatus(`OCR complete (capture #${row.id})`)
      closeSelection()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OCR failed'
      setStatus(`OCR failed: ${message}`)
    }
  }, [closeSelection, selectionImage, selectionRect])

  useEffect(() => {
    if (!selectionImage) return

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeSelection()
        return
      }

      if (event.key === 'Enter') {
        event.preventDefault()
        void runOcrFromSelection()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeSelection, runOcrFromSelection, selectionImage])

  async function onSaveCaptureEdit(): Promise<void> {
    if (!selectedCapture) return
    const row = await window.insightApi.capture.updateText(selectedCapture.id, captureEditor)
    setCaptures((prev) => prev.map((capture) => (capture.id === row.id ? row : capture)))
    setStatus(`Saved edited text as new version for capture #${row.id}`)
  }

  async function onUpdateCaptureMeta(): Promise<void> {
    if (!selectedCaptureId) return
    const title = captureTitleEditor.trim()
    if (!title) {
      setStatus('Capture title cannot be empty')
      return
    }

    const updated = await window.insightApi.capture.updateMeta(selectedCaptureId, title, captureNoteEditor)
    setCaptures((prev) => prev.map((capture) => (capture.id === updated.id ? updated : capture)))
    setStatus(`Updated capture meta for #${selectedCaptureId}`)
  }

  async function onRemoveCapture(): Promise<void> {
    if (!selectedCaptureId) return
    const removingId = selectedCaptureId
    await window.insightApi.capture.remove(removingId)
    setCaptures((prev) => prev.filter((capture) => capture.id !== removingId))
    setCaptureOrder((prev) => prev.filter((id) => id !== removingId))
    setSuggestions((prev) => prev.filter((suggestion) => !(suggestion.targetType === 'capture' && suggestion.targetId === removingId)))
    setSelectedCaptureId((prev) => {
      if (prev !== removingId) return prev
      return null
    })
    setStatus(`Removed capture #${removingId}`)
  }

  async function onCreateLink(): Promise<void> {
    if (!urlInput.trim()) return
    if (isLinkBusy) return
    try {
      setIsLinkBusy(true)
      setStatus('Fetching link metadata...')
      const row = await window.insightApi.links.create({ url: urlInput.trim() })
      setLinks((prev) => {
        const deduped = prev.filter((link) => link.id !== row.id)
        return [row, ...deduped]
      })
      setLinkOrder((prev) => [row.id, ...prev.filter((id) => id !== row.id)])
      setSelectedLinkId(row.id)
      setUrlInput('')

      if (newLinkCategoryId !== 'none') {
        await window.insightApi.categories.attachToLink(row.id, newLinkCategoryId)
        setLinkCategoryMap(await window.insightApi.categories.linkMap())
        localStorage.setItem('insightclip:lastLinkCategoryId', String(newLinkCategoryId))
        const categoryName = categories.find((c) => c.id === newLinkCategoryId)?.name ?? String(newLinkCategoryId)
        setLinkPanelStatus(`Saved link and tagged with "${categoryName}"`)
      } else {
        setLinkPanelStatus('Saved link (no category selected)')
      }

      setStatus(`Saved link #${row.id}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Save link failed'
      setLinkPanelStatus(`Save link failed: ${message}`)
      setStatus(`Save link failed: ${message}`)
    } finally {
      setIsLinkBusy(false)
    }
  }

  async function onCreateCategory(): Promise<void> {
    if (!newCategory.trim()) return
    try {
      const row = await window.insightApi.categories.create(newCategory.trim())
      setCategories((prev) => {
        const exists = prev.some((category) => category.id === row.id)
        return exists ? prev : [...prev, row]
      })
      setNewCategory('')
      setStatus(`Created category: ${row.name}`)
      if (newLinkCategoryId === 'none') {
        setNewLinkCategoryId(row.id)
        localStorage.setItem('insightclip:lastLinkCategoryId', String(row.id))
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Create category failed'
      setStatus(`Create category failed: ${message}`)
    }
  }

  async function onAttachCategory(categoryId: number): Promise<void> {
    if (!selectedLinkId) return
    try {
      await window.insightApi.categories.attachToLink(selectedLinkId, categoryId)
      setLinkCategoryMap(await window.insightApi.categories.linkMap())
      const categoryName = categories.find((c) => c.id === categoryId)?.name ?? String(categoryId)
      setStatus(`Attached category "${categoryName}" to link #${selectedLinkId}`)
      setLinkPanelStatus(`Attached category "${categoryName}"`)
      setNewLinkCategoryId(categoryId)
      localStorage.setItem('insightclip:lastLinkCategoryId', String(categoryId))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Attach failed'
      setStatus(`Attach failed: ${message}`)
      setLinkPanelStatus(`Attach failed: ${message}`)
    }
  }

  async function onDetachCategory(linkId: number, categoryId: number): Promise<void> {
    try {
      await window.insightApi.categories.detachFromLink(linkId, categoryId)
      setLinkCategoryMap(await window.insightApi.categories.linkMap())
      const categoryName = categories.find((c) => c.id === categoryId)?.name ?? String(categoryId)
      setLinkPanelStatus(`Removed category "${categoryName}"`)
      setStatus(`Removed category "${categoryName}" from link #${linkId}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Remove category failed'
      setLinkPanelStatus(`Remove category failed: ${message}`)
      setStatus(`Remove category failed: ${message}`)
    }
  }

  async function onSuggestForLink(linkId: number): Promise<void> {
    try {
      const result = await window.insightApi.classify.suggest({ targetType: 'link', targetId: linkId })
      setSuggestions(result.suggestions)
      setStatus(`Received ${result.suggestions.length} suggestions for link #${linkId}`)
      setLinkPanelStatus(`Suggest done: ${result.suggestions.length} item(s)`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Suggest failed'
      setStatus(`Suggest failed: ${message}`)
      setLinkPanelStatus(`Suggest failed: ${message}`)
    }
  }

  async function onUpdateLinkMeta(): Promise<void> {
    if (!selectedLinkId) return
    const next = linkTitleEditor.trim()
    if (!next) {
      setLinkPanelStatus('Title cannot be empty')
      return
    }
    try {
      const updated = await window.insightApi.links.updateMeta(selectedLinkId, next, linkNoteEditor)
      setLinks((prev) => prev.map((link) => (link.id === updated.id ? updated : link)))
      setLinkPanelStatus('Title and memo updated')
      setStatus(`Updated link meta for #${selectedLinkId}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Update link failed'
      setLinkPanelStatus(`Update link failed: ${message}`)
      setStatus(`Update link failed: ${message}`)
    }
  }

  async function onRemoveLink(): Promise<void> {
    if (!selectedLinkId) return
    const removingId = selectedLinkId
    await window.insightApi.links.remove(removingId)
    setLinks((prev) => prev.filter((link) => link.id !== removingId))
    setLinkOrder((prev) => prev.filter((id) => id !== removingId))
    setLinkCategoryMap((prev) => prev.filter((edge) => edge.linkId !== removingId))
    setSuggestions((prev) => prev.filter((suggestion) => !(suggestion.targetType === 'link' && suggestion.targetId === removingId)))
    setSelectedLinkId((prev) => {
      if (prev !== removingId) return prev
      return null
    })
    setLinkPanelStatus(`Removed link #${removingId}`)
    setStatus(`Removed link #${removingId}`)
  }

  async function onSuggestForCapture(captureId: number): Promise<void> {
    try {
      const result = await window.insightApi.classify.suggest({ targetType: 'capture', targetId: captureId })
      setSuggestions(result.suggestions)
      setStatus(`Received ${result.suggestions.length} suggestions for capture #${captureId}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Suggest failed'
      setStatus(`Suggest failed: ${message}`)
    }
  }

  async function onApplySuggestion(suggestionId: number, approved: boolean): Promise<void> {
    const row = await window.insightApi.classify.apply(suggestionId, approved)
    setSuggestions((prev) => prev.map((suggestion) => (suggestion.id === row.id ? row : suggestion)))
    if (approved) {
      await refreshAll()
    }
  }

  return (
    <main className="layout">
      {selectionImage ? (
        <div className="capture-modal">
          <div className="capture-modal-card">
            <h3>Select area for OCR</h3>
            <div
              className="capture-stage"
              onMouseDown={(event) => {
                const point = getMousePoint(event)
                if (!point) return
                setDragStart(point)
                setDragCurrent(point)
                setIsDraggingSelection(true)
              }}
              onMouseMove={(event) => {
                if (!isDraggingSelection) return
                const point = getMousePoint(event)
                if (!point) return
                setDragCurrent(point)
              }}
              onMouseUp={() => setIsDraggingSelection(false)}
              onMouseLeave={() => setIsDraggingSelection(false)}
            >
              <img ref={selectionImageRef} src={selectionImage.imageDataUrl} alt="Capture source" draggable={false} />
              {selectionRect ? (
                <div
                  className="capture-selection"
                  style={{
                    left: `${selectionRect.left}px`,
                    top: `${selectionRect.top}px`,
                    width: `${selectionRect.width}px`,
                    height: `${selectionRect.height}px`
                  }}
                />
              ) : null}
            </div>
            <div className="row">
              <button onClick={() => closeSelection()}>Cancel</button>
              <button disabled={!canRunSelectedOcr} onClick={() => void runOcrFromSelection()}>
                Run OCR on Selected Area
              </button>
            </div>
            {!canRunSelectedOcr ? <small>마우스로 영역을 먼저 드래그해 선택하세요.</small> : null}
          </div>
        </div>
      ) : null}

      <header className="hero">
        <h1>InsightClip</h1>
        <p>OCR capture, editable text canvas, link archive, and AI-assisted categorization.</p>
        <span className="status">{status}</span>
      </header>

      <section className="panel">
        <h2>1) OCR Capture + Interactive Text Canvas</h2>
        <button onClick={() => void onCaptureAndOcr()}>Capture Desktop and OCR</button>
        <div className="grid two">
          <div className="list">
            {orderedCaptures.map((capture) => (
              <button
                key={capture.id}
                className={selectedCaptureId === capture.id ? 'item active' : 'item'}
                onClick={() => setSelectedCaptureId(capture.id)}
                draggable
                onDragStart={() => setDragCaptureId(capture.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (!dragCaptureId) return
                  setCaptureOrder((prev) => {
                    const baseOrder = syncOrderWithRows(prev, orderedCaptures)
                    const nextOrder = reorderIds(baseOrder, dragCaptureId, capture.id)
                    void persistCaptureOrder(nextOrder)
                    return nextOrder
                  })
                  setDragCaptureId(null)
                }}
                onDragEnd={() => setDragCaptureId(null)}
              >
                <strong>Capture #{capture.id}</strong>
                <small>{capture.title}</small>
                <small>{capture.createdAt}</small>
                <small>{capture.originalText.slice(0, 90) || 'No text detected'}</small>
              </button>
            ))}
          </div>
          <div className="editor">
            {selectedCapture ? (
              <>
                <img src={selectedCapture.imageDataUrl} alt={`Capture ${selectedCapture.id}`} />
                <div className="row">
                  <input
                    value={captureTitleEditor}
                    onChange={(event) => setCaptureTitleEditor(event.target.value)}
                    placeholder="Capture title"
                  />
                  <button onClick={() => void onUpdateCaptureMeta()}>Save Title + Memo</button>
                </div>
                <textarea
                  value={captureNoteEditor}
                  onChange={(event) => setCaptureNoteEditor(event.target.value)}
                  rows={4}
                  placeholder="Add memo"
                />
                <textarea value={captureEditor} onChange={(event) => setCaptureEditor(event.target.value)} rows={12} />
                <div className="row">
                  <button onClick={() => void onSaveCaptureEdit()}>Save Edited Version</button>
                  <button onClick={() => void onSuggestForCapture(selectedCapture.id)}>Suggest Categories</button>
                  <button className="danger" onClick={() => void onRemoveCapture()}>
                    Delete Capture
                  </button>
                </div>
              </>
            ) : (
              <p>Select a capture to edit.</p>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>2) Links + Thumbnail + Manual Categories</h2>
        <div className="row">
          <input
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
            placeholder="Paste article or YouTube URL"
          />
          <select
            value={newLinkCategoryId}
            onChange={(event) => {
              const value = event.target.value === 'none' ? 'none' : Number(event.target.value)
              setNewLinkCategoryId(value)
              if (value !== 'none') {
                localStorage.setItem('insightclip:lastLinkCategoryId', String(value))
              }
            }}
          >
            <option value="none">No category</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <button disabled={isLinkBusy} onClick={() => void onCreateLink()}>
            Save Link
          </button>
        </div>
        <div className="row">
          <input
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value)}
            placeholder="New category name"
          />
          <button onClick={() => void onCreateCategory()}>Create Category</button>
        </div>
        <div className="row wrap">
          <small>
            Viewing: {selectedCategoryId === null ? 'All' : categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Unknown'} (
            {filteredLinks.length})
          </small>
        </div>
        <div className="row wrap">
          <button
            className={selectedCategoryId === null ? 'chip active' : 'chip'}
            onClick={() => setSelectedCategoryId(null)}
          >
            All
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              className={selectedCategoryId === category.id ? 'chip active' : 'chip'}
              onClick={() => setSelectedCategoryId(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>
        <div className="grid two">
          <div className="list">
            {orderedFilteredLinks.map((link) => (
              <button
                key={link.id}
                className={selectedLinkId === link.id ? 'item active' : 'item'}
                onClick={() => setSelectedLinkId(link.id)}
                draggable
                onDragStart={() => setDragLinkId(link.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (!dragLinkId) return
                  setLinkOrder((prev) => {
                    const baseOrder = syncOrderWithRows(prev, links)
                    const nextOrder = reorderIds(baseOrder, dragLinkId, link.id)
                    void persistLinkOrder(nextOrder)
                    return nextOrder
                  })
                  setDragLinkId(null)
                }}
                onDragEnd={() => setDragLinkId(null)}
              >
                <strong>{link.title}</strong>
                <small>{link.description}</small>
                <small>{link.url}</small>
                <small>{link.sourceType}</small>
              </button>
            ))}
          </div>
          <div className="editor">
            {linkPanelStatus ? <p>{linkPanelStatus}</p> : null}
            {selectedLink ? (
              <>
                <div key={selectedLink.id}>
                  <img src={selectedLink.thumbnailUrl} alt={selectedLink.title} />
                  <div className="row">
                    <input
                      value={linkTitleEditor}
                      onChange={(event) => setLinkTitleEditor(event.target.value)}
                      placeholder="Edit title"
                    />
                    <button onClick={() => void onUpdateLinkMeta()}>Save Title + Memo</button>
                  </div>
                  <textarea
                    value={linkNoteEditor}
                    onChange={(event) => setLinkNoteEditor(event.target.value)}
                    rows={4}
                    placeholder="Add memo"
                  />
                  <p>{selectedLink.description}</p>
                  <div className="row wrap">
                    <strong>Assigned Categories:</strong>
                    {linkCategoryMap
                      .filter((edge) => edge.linkId === selectedLink.id)
                      .map((edge) => ({
                        categoryId: edge.categoryId,
                        name: categories.find((c) => c.id === edge.categoryId)?.name
                      }))
                      .filter(Boolean)
                      .filter((item, index, arr) => arr.findIndex((x) => x?.categoryId === item?.categoryId) === index)
                      .map((item) => (
                        <button
                          key={item?.categoryId}
                          className="tag"
                          onClick={() => {
                            if (!item?.categoryId) return
                            void onDetachCategory(selectedLink.id, item.categoryId)
                          }}
                        >
                          {item?.name}
                        </button>
                      ))}
                  </div>
                  <div className="row wrap">
                    {categories.map((category) => (
                      <button key={category.id} onClick={() => void onAttachCategory(category.id)}>
                        {category.name}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => void onSuggestForLink(selectedLink.id)}>Suggest Categories</button>
                  <button className="danger" onClick={() => void onRemoveLink()}>
                    Delete Link
                  </button>
                </div>
              </>
            ) : (
              <p>Select a link to tag.</p>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>3) OpenAI Auto-Categorization Review</h2>
        <p>Suggestions below threshold should be manually approved before linking.</p>
        <div className="list">
          {suggestions.map((suggestion) => (
            <article key={suggestion.id} className="suggestion">
              <strong>{suggestion.suggestedCategory}</strong>
              <small>
                confidence: {Math.round(suggestion.confidence * 100)}% / target: {suggestion.targetType} #{suggestion.targetId}
              </small>
              <small>{suggestion.rationale}</small>
              <div className="row">
                <button onClick={() => void onApplySuggestion(suggestion.id, true)}>Approve</button>
                <button onClick={() => void onApplySuggestion(suggestion.id, false)}>Reject</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

