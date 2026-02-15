import { URL } from 'node:url'
import { BrowserWindow } from 'electron'
import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'

type OEmbedData = {
  title: string | null
  description: string | null
  thumbnailUrl: string | null
}

type XOEmbedData = {
  title: string
  description: string
  thumbnailUrl: string
} | null

type UnifiedMeta = {
  title: string | null
  description: string | null
  thumbnailUrl: string | null
}

export function normalizeLinkUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim())
    u.hash = ''

    const host = u.hostname.toLowerCase()
    if (host === 'twitter.com' || host.endsWith('.twitter.com')) {
      u.hostname = 'x.com'
    }

    const statusMatch = u.pathname.match(/^\/([^/]+)\/status\/(\d+)/i)
    if (statusMatch) {
      const user = statusMatch[1]
      const id = statusMatch[2]
      u.pathname = `/${user}/status/${id}`
      u.search = ''
      return u.toString()
    }

    const dropParams = ['fbclid', 'gclid', 'igshid', 'mc_cid', 'mc_eid', 'si', 'feature']
    const keys = Array.from(u.searchParams.keys())
    for (const key of keys) {
      const lower = key.toLowerCase()
      if (lower.startsWith('utm_') || dropParams.includes(lower)) {
        u.searchParams.delete(key)
      }
    }

    return u.toString()
  } catch {
    return rawUrl.trim()
  }
}

function tryYouTubeId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    if (url.hostname.includes('youtu.be')) {
      return url.pathname.replace('/', '') || null
    }
    if (url.hostname.includes('youtube.com')) {
      return url.searchParams.get('v')
    }
    return null
  } catch {
    return null
  }
}

export async function extractLinkMetadata(rawUrl: string): Promise<{
  title: string
  description: string
  thumbnailUrl: string
  sourceType: 'article' | 'youtube' | 'unknown'
}> {
  const ytId = tryYouTubeId(rawUrl)
  if (ytId) {
    const ytTitle = await fetchYouTubeTitle(rawUrl)
    return {
      title: oneLine((ytTitle ?? `YouTube video ${ytId}`).trim(), 180),
      description: 'YouTube link saved from InsightClip',
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      sourceType: 'youtube'
    }
  }

  const xMeta = await fetchXMetadata(rawUrl)
  if (xMeta) {
    const captured = await captureUrlThumbnail(rawUrl)
    return {
      title: oneLine(xMeta.title, 180),
      description: oneLine(xMeta.description, 140),
      thumbnailUrl: captured ?? xMeta.thumbnailUrl,
      sourceType: 'article'
    }
  }

  const instagramMeta = await fetchInstagramRenderedMetadata(rawUrl)
  if (instagramMeta) {
    const captured = await captureUrlThumbnail(rawUrl)
    return {
      title: oneLine(instagramMeta.title ?? 'Instagram', 180),
      description: oneLine(instagramMeta.description ?? 'Instagram post saved from InsightClip', 140),
      thumbnailUrl: captured ?? instagramMeta.thumbnailUrl ?? 'https://placehold.co/640x360?text=Instagram',
      sourceType: 'article'
    }
  }

  try {
    const extractionUrl = normalizeUrlForExtraction(rawUrl)
    const res = await fetch(extractionUrl, { headers: defaultHeaders() })
    const html = await res.text()

    const dom = new JSDOM(html, { url: extractionUrl })
    const doc = dom.window.document
    const article = new Readability(doc).parse()
    const jsonLd = extractJsonLd(doc)
    const oEmbed = await fetchOEmbedFromDocument(doc, extractionUrl)

    const titleRaw = pickBestTitle({
      rawUrl,
      html,
      doc,
      oEmbed,
      unifiedTitle: null,
      jsonLd,
      readabilityTitle: article?.title?.trim() ?? null
    })
    const title = cleanTitle(titleRaw ?? 'Untitled')

    const ogDescription = findMetaContent(doc, ['og:description'])
    const metaDescription = findMetaContent(doc, ['description'])
    const twitterDescription = findMetaContent(doc, ['twitter:description'])
    const articleExcerpt = article?.excerpt?.trim() ?? null
    const articleText = article?.textContent ?? ''
    const bodyText = extractMainBodyText(doc, extractionUrl)
    const jsonLdDescription = pickJsonLdDescription(jsonLd)

    const rawSummary =
      pickMetaSummary(
        null,
        ogDescription,
        metaDescription,
        twitterDescription,
        oEmbed.description,
        jsonLdDescription
      ) ??
      articleExcerpt ??
      extractBodySummary(bodyText) ??
      extractBodySummary(articleText) ??
      firstSentence(articleText) ??
      'No summary'

    const description = oneLine(rawSummary, 140)

    const thumbnailUrl = findMetaContent(doc, ['og:image', 'twitter:image']) ??
      oEmbed.thumbnailUrl ??
      pickJsonLdImage(jsonLd) ??
      'https://placehold.co/640x360?text=No+Thumbnail'

    dom.window.close()

    return {
      title,
      description,
      thumbnailUrl: (await ensureThumbnail(rawUrl, thumbnailUrl)) ?? thumbnailUrl,
      sourceType: 'article'
    }
  } catch {
    return {
      title: rawUrl,
      description: 'Metadata fetch failed',
      thumbnailUrl: 'https://placehold.co/640x360?text=No+Thumbnail',
      sourceType: 'unknown'
    }
  }
}

function matchMeta(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern)
  return match?.[1]?.trim() ?? null
}

function oneLine(input: string, maxLen: number): string {
  const text = input.replace(/\s+/g, ' ').trim()
  return text.length <= maxLen ? text : `${text.slice(0, maxLen - 1)}…`
}

function firstSentence(input: string): string | null {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return null
  const first = text.match(/^(.{1,180}?[.!?。]|.{1,180})/)
  return first?.[1]?.trim() ?? text.slice(0, 180)
}

function cleanTitle(input: string): string {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return 'Untitled'

  // Remove common site suffixes: "Title - Site", "Title | Site", "Title :: Site"
  const candidates = text.split(/\s[-|:]{1,2}\s/g).map((x) => x.trim()).filter(Boolean)
  const best = candidates[0] ?? text
  return oneLine(best, 100)
}

function pickMetaSummary(
  unifiedDescription: string | null,
  ogDescription: string | null,
  metaDescription: string | null,
  twitterDescription: string | null,
  oEmbedDescription: string | null,
  jsonLdDescription: string | null
): string | null {
  if (unifiedDescription && !isLowQualityMetaSummary(unifiedDescription)) return unifiedDescription
  if (ogDescription && !isLowQualityMetaSummary(ogDescription)) return ogDescription
  if (metaDescription && !isLowQualityMetaSummary(metaDescription)) return metaDescription
  if (twitterDescription && !isLowQualityMetaSummary(twitterDescription)) return twitterDescription
  if (oEmbedDescription && !isLowQualityMetaSummary(oEmbedDescription)) return oEmbedDescription
  if (jsonLdDescription && !isLowQualityMetaSummary(jsonLdDescription)) return jsonLdDescription
  return null
}

function isLowQualityMetaSummary(input: string): boolean {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return true

  // Board/listing UI strings often appear in meta description.
  const noiseKeywords = /(번호|카테고리|제목|날짜|조회|이벤트|공지|스크랩|댓글|추천|비추천|목록|best|hot)/i
  if (noiseKeywords.test(text)) return true

  // Repeated separators usually indicate tag/menu style metadata.
  const separatorCount = (text.match(/[|/·•]/g) ?? []).length
  if (separatorCount >= 4) return true

  return false
}

function extractBodySummary(input: string): string | null {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return null

  const marker = text.match(/요약[:\s]*/i)
  if (marker && marker.index !== undefined) {
    const start = marker.index + marker[0].length
    const fromSummary = text.slice(start).trim()
    if (fromSummary) return fromSummary.slice(0, 220).trim()
  }

  return text.slice(0, 220).trim()
}

function defaultHeaders(): Record<string, string> {
  return {
    // Some sites return low-quality HTML without a browser UA.
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  }
}

function normalizeUrlForExtraction(rawUrl: string): string {
  const naverMobile = toNaverMobilePostUrl(rawUrl)
  if (naverMobile) return naverMobile
  return rawUrl
}

function toNaverMobilePostUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl)
    const host = u.hostname.toLowerCase()

    if (host.includes('m.blog.naver.com')) {
      return rawUrl
    }

    if (host.includes('blog.naver.com')) {
      if (u.pathname.toLowerCase().includes('/postview.naver')) {
        const blogId = u.searchParams.get('blogId')
        const logNo = u.searchParams.get('logNo')
        if (blogId && logNo) {
          return `https://m.blog.naver.com/PostView.naver?blogId=${blogId}&logNo=${logNo}`
        }
      }

      const pathMatch = u.pathname.match(/^\/([^/]+)\/(\d+)\/?$/)
      if (pathMatch) {
        const blogId = pathMatch[1]
        const logNo = pathMatch[2]
        return `https://m.blog.naver.com/PostView.naver?blogId=${blogId}&logNo=${logNo}`
      }
    }
  } catch {
    return null
  }

  return null
}

function findMetaContent(doc: Document, keys: string[]): string | null {
  const targets = keys.map((key) => key.toLowerCase())
  const metas = Array.from(doc.querySelectorAll('meta'))
  for (const meta of metas) {
    const property = meta.getAttribute('property')?.toLowerCase()
    const name = meta.getAttribute('name')?.toLowerCase()
    const key = property ?? name ?? ''
    if (!targets.includes(key)) continue
    const content = meta.getAttribute('content')?.trim()
    if (content) return content
  }
  return null
}

type JsonLdNode = Record<string, unknown>

function extractJsonLd(doc: Document): JsonLdNode[] {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
  const nodes: JsonLdNode[] = []
  for (const script of scripts) {
    const text = script.textContent?.trim()
    if (!text) continue
    try {
      const parsed = JSON.parse(text) as unknown
      collectJsonLdNodes(parsed, nodes)
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return nodes
}

function collectJsonLdNodes(value: unknown, out: JsonLdNode[]): void {
  if (!value) return
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLdNodes(item, out)
    return
  }
  if (typeof value !== 'object') return

  const node = value as Record<string, unknown>
  out.push(node)

  const graph = node['@graph']
  if (graph) collectJsonLdNodes(graph, out)
}

function pickJsonLdTitle(nodes: JsonLdNode[]): string | null {
  for (const node of nodes) {
    const value = toText(node.headline) ?? toText(node.name) ?? toText(node.title)
    if (value) return value
  }
  return null
}

function pickJsonLdDescription(nodes: JsonLdNode[]): string | null {
  for (const node of nodes) {
    const value = toText(node.description)
    if (value) return value
  }
  return null
}

function pickJsonLdImage(nodes: JsonLdNode[]): string | null {
  for (const node of nodes) {
    const image = node.image
    if (!image) continue
    if (typeof image === 'string' && image.trim()) return image.trim()
    if (Array.isArray(image)) {
      const first = image.find((x) => typeof x === 'string' && x.trim()) as string | undefined
      if (first) return first.trim()
    }
    if (typeof image === 'object') {
      const candidate = toText((image as Record<string, unknown>).url)
      if (candidate) return candidate
    }
  }
  return null
}

function pickBestTitle(input: {
  rawUrl: string
  html: string
  doc: Document
  oEmbed: OEmbedData
  unifiedTitle: string | null
  jsonLd: JsonLdNode[]
  readabilityTitle: string | null
}): string | null {
  const naverTitle = pickNaverTitle(input.doc, input.rawUrl)
  const unifiedTitle = input.unifiedTitle
  const ogTitle = findMetaContent(input.doc, ['og:title'])
  const twitterTitle = findMetaContent(input.doc, ['twitter:title'])
  const oEmbedTitle = input.oEmbed.title
  const jsonLdTitle = pickJsonLdTitle(input.jsonLd)
  const titleTag = matchMeta(input.html, /<title>([^<]+)<\/title>/i)

  const candidates = [
    naverTitle,
    unifiedTitle,
    ogTitle,
    twitterTitle,
    oEmbedTitle,
    jsonLdTitle,
    input.readabilityTitle,
    titleTag
  ].filter(Boolean) as string[]

  for (const candidate of candidates) {
    if (!isLowQualityTitle(candidate, input.rawUrl)) return candidate
  }
  return candidates[0] ?? null
}

function pickNaverTitle(doc: Document, rawUrl: string): string | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase()
    if (!host.includes('naver.com')) return null
  } catch {
    return null
  }

  const selectors = ['.se-title-text span', '.pcol1 .title', 'meta[property="og:title"]']
  for (const selector of selectors) {
    const node = doc.querySelector(selector)
    if (!node) continue
    const text =
      selector.startsWith('meta') ? node.getAttribute('content')?.trim() ?? null : node.textContent?.trim() ?? null
    if (text) return text
  }
  return null
}

function isLowQualityTitle(input: string, rawUrl: string): boolean {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return true

  try {
    const host = new URL(rawUrl).hostname.toLowerCase()
    if (host.includes('naver.com') && /\bblog\b$/i.test(text)) return true
  } catch {
    // ignore
  }

  return false
}

function extractMainBodyText(doc: Document, rawUrl: string): string {
  const naverPreferred = pickBySelectors(doc, ['.se-main-container', '#postViewArea', '.post_ct'])
  if (naverPreferred) return naverPreferred

  const generic = pickBySelectors(doc, ['article', 'main', '[role="main"]', '.entry-content', '.post-content', '.content'])
  if (generic) return generic

  try {
    if (new URL(rawUrl).hostname.toLowerCase().includes('theqoo.net')) {
      const theqoo = pickBySelectors(doc, ['.xe_content', '.rd_body', '.document_1374973_0', '.document-content'])
      if (theqoo) return theqoo
    }
  } catch {
    // ignore
  }

  return ''
}

function pickBySelectors(doc: Document, selectors: string[]): string | null {
  let best = ''
  for (const selector of selectors) {
    const nodes = Array.from(doc.querySelectorAll(selector))
    for (const node of nodes) {
      const text = normalizeText(node.textContent ?? '')
      if (text.length > best.length) best = text
    }
  }
  return best.length > 0 ? best : null
}

function toText(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim()
    return text.length > 0 ? text : null
  }
  return null
}

function normalizeText(input: string): string {
  return input.replace(/\s+/g, ' ').trim()
}

function isInstagramPostUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    const host = u.hostname.toLowerCase()
    if (!host.includes('instagram.com')) return false
    return /^\/(p|reel|reels|tv)\//i.test(u.pathname)
  } catch {
    return false
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function shouldCaptureThumbnail(thumbnailUrl: string | null): boolean {
  if (!thumbnailUrl) return true
  const t = thumbnailUrl.trim().toLowerCase()
  if (!t) return true
  if (t.includes('placehold.co')) return true
  if (t.endsWith('/no+thumbnail')) return true
  return false
}

async function ensureThumbnail(rawUrl: string, thumbnailUrl: string | null): Promise<string | null> {
  if (!shouldCaptureThumbnail(thumbnailUrl)) return thumbnailUrl
  const captured = await captureUrlThumbnail(rawUrl)
  return captured ?? thumbnailUrl
}

async function captureUrlThumbnail(rawUrl: string): Promise<string | null> {
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 720,
    webPreferences: {
      sandbox: true,
      contextIsolation: true
    }
  })

  try {
    await win.loadURL(rawUrl, { userAgent: defaultHeaders()['User-Agent'] })
    await wait(1500)
    const image = await win.webContents.capturePage()
    return image.toDataURL()
  } catch {
    return null
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

async function fetchInstagramRenderedMetadata(rawUrl: string): Promise<UnifiedMeta | null> {
  if (!isInstagramPostUrl(rawUrl)) return null

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true
    }
  })

  try {
    await win.loadURL(rawUrl, { userAgent: defaultHeaders()['User-Agent'] })
    await wait(1800)

    const meta = (await win.webContents.executeJavaScript(
      `(() => {
        const byMeta = (key, attr) => {
          const el = document.querySelector(\`meta[\${attr}="\${key}"]\`)
          const value = el?.getAttribute('content')?.trim()
          return value && value.length > 0 ? value : null
        }
        const ogTitle = byMeta('og:title', 'property')
        const ogDesc = byMeta('og:description', 'property')
        const ogImage = byMeta('og:image', 'property')
        const twTitle = byMeta('twitter:title', 'name')
        const twDesc = byMeta('twitter:description', 'name')
        const twImage = byMeta('twitter:image', 'name')
        return {
          title: ogTitle || twTitle || null,
          description: ogDesc || twDesc || null,
          thumbnailUrl: ogImage || twImage || null
        }
      })()`,
      true
    )) as UnifiedMeta

    const title = normalizeText(meta.title ?? '')
    const description = normalizeText(meta.description ?? '')
    const thumbnailUrl = normalizeText(meta.thumbnailUrl ?? '')

    const hasMeaningfulText = description.length > 0 && !/something went wrong/i.test(description)
    if (!hasMeaningfulText && title.length === 0) return null

    return {
      title: title || 'Instagram',
      description: description || 'Instagram post saved from InsightClip',
      thumbnailUrl: thumbnailUrl || null
    }
  } catch {
    return null
  } finally {
    if (!win.isDestroyed()) {
      win.destroy()
    }
  }
}

function tryXStatusId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl)
    const host = u.hostname.toLowerCase()
    if (!host.includes('x.com') && !host.includes('twitter.com')) return null
    const m = u.pathname.match(/\/status\/(\d+)/i)
    return m?.[1] ?? null
  } catch {
    return null
  }
}

async function fetchXMetadata(rawUrl: string): Promise<XOEmbedData> {
  const statusId = tryXStatusId(rawUrl)
  if (!statusId) return null

  try {
    const endpoint = `https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${encodeURIComponent(rawUrl)}`
    const res = await fetch(endpoint, { headers: defaultHeaders() })
    if (!res.ok) return null
    const payload = (await res.json()) as Record<string, unknown>

    const authorName = toText(payload.author_name) ?? 'X'
    const html = toText(payload.html) ?? ''
    const textFromHtml = extractTweetTextFromOEmbedHtml(html)
    if (!textFromHtml) return null

    const title = `${authorName} on X`
    return {
      title,
      description: textFromHtml,
      thumbnailUrl: 'https://placehold.co/640x360?text=X'
    }
  } catch {
    return null
  }
}

function extractTweetTextFromOEmbedHtml(input: string): string | null {
  if (!input) return null
  try {
    const dom = new JSDOM(`<div>${input}</div>`)
    const p = dom.window.document.querySelector('blockquote p')
    const text = normalizeText(p?.textContent ?? '')
    dom.window.close()
    return text || null
  } catch {
    return null
  }
}

async function fetchOEmbedFromDocument(doc: Document, pageUrl: string): Promise<OEmbedData> {
  const endpoint = findOEmbedEndpoint(doc, pageUrl)
  if (!endpoint) return { title: null, description: null, thumbnailUrl: null }

  try {
    const res = await fetch(endpoint, { headers: defaultHeaders() })
    if (!res.ok) return { title: null, description: null, thumbnailUrl: null }

    const payload = (await res.json()) as Record<string, unknown>
    const title = toText(payload.title)
    const description = toText(payload.description)
    const thumbnailUrl = toText(payload.thumbnail_url) ?? toText(payload.thumbnailUrl)

    return { title, description, thumbnailUrl }
  } catch {
    return { title: null, description: null, thumbnailUrl: null }
  }
}

function findOEmbedEndpoint(doc: Document, pageUrl: string): string | null {
  const links = Array.from(doc.querySelectorAll('link[rel="alternate"]'))
  for (const link of links) {
    const type = link.getAttribute('type')?.toLowerCase() ?? ''
    if (type !== 'application/json+oembed') continue
    const href = link.getAttribute('href')?.trim()
    if (!href) continue
    const abs = toAbsoluteUrl(href, pageUrl)
    if (abs) return abs
  }
  return null
}

function toAbsoluteUrl(input: string, baseUrl: string): string | null {
  try {
    return new URL(input, baseUrl).toString()
  } catch {
    return null
  }
}

async function fetchYouTubeTitle(rawUrl: string): Promise<string | null> {
  const headers = {
    // Some endpoints reject requests with missing/unknown UA.
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  }

  try {
    // 1) Official YouTube oEmbed
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`
    const res = await fetch(oembedUrl, { headers })
    if (res.ok) {
      const json = (await res.json()) as { title?: string }
      const title = json.title?.trim()
      if (title && title.length > 0) return title
    }
  } catch {
    // continue
  }

  try {
    // 2) noembed fallback
    const noembedUrl = `https://noembed.com/embed?url=${encodeURIComponent(rawUrl)}`
    const res = await fetch(noembedUrl, { headers })
    if (res.ok) {
      const json = (await res.json()) as { title?: string }
      const title = json.title?.trim()
      if (title && title.length > 0) return title
    }
  } catch {
    // continue
  }

  try {
    // 3) Parse watch page meta/title
    const watchUrl = normalizeYouTubeWatchUrl(rawUrl)
    const res = await fetch(watchUrl, { headers })
    if (!res.ok) return null
    const html = await res.text()

    const og = matchMeta(html, /<meta property="og:title" content="([^"]+)"/i)
    if (og) return og

    const titleTag = matchMeta(html, /<title>([^<]+)<\/title>/i)
    if (!titleTag) return null
    return titleTag.replace(/\s*-\s*YouTube\s*$/i, '').trim()
  } catch {
    return null
  }
}

function normalizeYouTubeWatchUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl)
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '')
      if (id) return `https://www.youtube.com/watch?v=${id}`
    }
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`
    }
    return rawUrl
  } catch {
    return rawUrl
  }
}






