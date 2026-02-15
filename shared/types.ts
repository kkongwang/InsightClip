export type SourceType = 'article' | 'youtube' | 'unknown'

export interface CaptureRecord {
  id: number
  title: string
  note: string
  imageDataUrl: string
  imageWidth: number
  imageHeight: number
  originalText: string
  editedText: string
  createdAt: string
  updatedAt: string
}

export interface LinkRecord {
  id: number
  url: string
  title: string
  note: string
  description: string
  thumbnailUrl: string
  sourceType: SourceType
  createdAt: string
}

export interface CategoryRecord {
  id: number
  name: string
  createdAt: string
}

export interface AutoSuggestion {
  id: number
  targetType: 'capture' | 'link'
  targetId: number
  suggestedCategory: string
  confidence: number
  rationale: string
  approved: number
  createdAt: string
}

export interface LinkCategoryMap {
  linkId: number
  categoryId: number
}

export interface OcrInput {
  imageDataUrl: string
  imageWidth: number
  imageHeight: number
}

export interface CreateLinkInput {
  url: string
}

export interface AutoClassifyInput {
  targetType: 'capture' | 'link'
  targetId: number
}

export interface InsightApi {
  capture: {
    captureDesktop: () => Promise<OcrInput>
    runOcr: (input: OcrInput) => Promise<CaptureRecord>
    list: () => Promise<CaptureRecord[]>
    updateText: (captureId: number, text: string) => Promise<CaptureRecord>
    updateMeta: (captureId: number, title: string, note: string) => Promise<CaptureRecord>
    updateOrder: (captureIds: number[]) => Promise<{ ok: true }>
    remove: (captureId: number) => Promise<{ ok: true }>
  }
  links: {
    create: (input: CreateLinkInput) => Promise<LinkRecord>
    list: () => Promise<LinkRecord[]>
    updateTitle: (linkId: number, title: string) => Promise<LinkRecord>
    updateMeta: (linkId: number, title: string, note: string) => Promise<LinkRecord>
    updateOrder: (linkIds: number[]) => Promise<{ ok: true }>
    remove: (linkId: number) => Promise<{ ok: true }>
  }
  categories: {
    list: () => Promise<CategoryRecord[]>
    create: (name: string) => Promise<CategoryRecord>
    attachToLink: (linkId: number, categoryId: number) => Promise<{ ok: true }>
    detachFromLink: (linkId: number, categoryId: number) => Promise<{ ok: true }>
    linkMap: () => Promise<LinkCategoryMap[]>
  }
  classify: {
    suggest: (input: AutoClassifyInput) => Promise<{ threshold: number; suggestions: AutoSuggestion[] }>
    list: (input: AutoClassifyInput) => Promise<AutoSuggestion[]>
    apply: (suggestionId: number, approved: boolean) => Promise<AutoSuggestion>
  }
}
