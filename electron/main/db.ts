import { createRequire } from 'node:module'
import { app } from 'electron'
import { join } from 'node:path'
import type { AutoSuggestion, CaptureRecord, CategoryRecord, LinkRecord } from '../../shared/types'

const dbPath = join(app.getPath('userData'), 'insightclip.db')
const require = createRequire(import.meta.url)
const BetterSqlite3 = require('better-sqlite3') as typeof import('better-sqlite3')
const db = new BetterSqlite3(dbPath)

db.pragma('journal_mode = WAL')

db.exec(`
CREATE TABLE IF NOT EXISTS captures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  image_data_url TEXT NOT NULL,
  image_width INTEGER NOT NULL,
  image_height INTEGER NOT NULL,
  original_text TEXT NOT NULL,
  edited_text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS capture_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  capture_id INTEGER NOT NULL,
  version_no INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(capture_id) REFERENCES captures(id)
);

CREATE TABLE IF NOT EXISTS links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL,
  source_type TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS link_categories (
  link_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (link_id, category_id),
  FOREIGN KEY(link_id) REFERENCES links(id),
  FOREIGN KEY(category_id) REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS auto_suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  suggested_category TEXT NOT NULL,
  confidence REAL NOT NULL,
  rationale TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`)

ensureColumn('captures', 'title', "TEXT NOT NULL DEFAULT ''")
ensureColumn('captures', 'note', "TEXT NOT NULL DEFAULT ''")
ensureColumn('captures', 'sort_order', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('links', 'note', "TEXT NOT NULL DEFAULT ''")
ensureColumn('links', 'sort_order', 'INTEGER NOT NULL DEFAULT 0')
normalizeInitialSortOrder('captures')
normalizeInitialSortOrder('links')

function ensureColumn(table: string, column: string, definition: string): void {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (rows.some((row) => row.name === column)) return
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

function normalizeInitialSortOrder(table: 'captures' | 'links'): void {
  const stats = db
    .prepare(
      `
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN sort_order <> 0 THEN 1 ELSE 0 END) AS non_zero_count
        FROM ${table}
      `
    )
    .get() as { total: number; non_zero_count: number | null }

  const total = stats.total ?? 0
  const nonZeroCount = stats.non_zero_count ?? 0
  if (total <= 1 || nonZeroCount > 0) return

  const rows = db.prepare(`SELECT id FROM ${table} ORDER BY id DESC`).all() as Array<{ id: number }>
  const updateStmt = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`)
  const tx = db.transaction((orderedRows: Array<{ id: number }>) => {
    orderedRows.forEach((row, index) => updateStmt.run(index, row.id))
  })
  tx(rows)
}

function nextTopSortOrder(table: 'captures' | 'links'): number {
  const row = db.prepare(`SELECT MIN(sort_order) AS min_sort_order FROM ${table}`).get() as { min_sort_order: number | null }
  return row.min_sort_order === null ? 0 : row.min_sort_order - 1
}

export function createCapture(payload: {
  imageDataUrl: string
  imageWidth: number
  imageHeight: number
  text: string
}): CaptureRecord {
  const sortOrder = nextTopSortOrder('captures')
  const insert = db.prepare(`
    INSERT INTO captures (title, note, sort_order, image_data_url, image_width, image_height, original_text, edited_text)
    VALUES ('', '', @sortOrder, @imageDataUrl, @imageWidth, @imageHeight, @text, @text)
  `)
  const result = insert.run({ ...payload, sortOrder })
  const captureId = Number(result.lastInsertRowid)
  db.prepare('UPDATE captures SET title = ? WHERE id = ?').run(`Capture #${captureId}`, captureId)

  db.prepare(`
    INSERT INTO capture_versions (capture_id, version_no, text)
    VALUES (?, 1, ?)
  `).run(captureId, payload.text)

  return getCapture(captureId)
}

export function getCapture(id: number): CaptureRecord {
  const row = db
    .prepare('SELECT * FROM captures WHERE id = ?')
    .get(id) as
    | {
        id: number
        title: string
        note: string
        image_data_url: string
        image_width: number
        image_height: number
        original_text: string
        edited_text: string
        created_at: string
        updated_at: string
      }
    | undefined

  if (!row) {
    throw new Error(`Capture ${id} not found`)
  }

  return {
    id: row.id,
    title: row.title,
    note: row.note,
    imageDataUrl: row.image_data_url,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    originalText: row.original_text,
    editedText: row.edited_text,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function listCaptures(): CaptureRecord[] {
  const rows = db
    .prepare('SELECT * FROM captures ORDER BY sort_order ASC, id DESC')
    .all() as Array<{
    id: number
    title: string
    note: string
    image_data_url: string
    image_width: number
    image_height: number
    original_text: string
    edited_text: string
    created_at: string
    updated_at: string
  }>

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    note: row.note,
    imageDataUrl: row.image_data_url,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    originalText: row.original_text,
    editedText: row.edited_text,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }))
}

export function updateCaptureText(captureId: number, text: string): CaptureRecord {
  const latest = db
    .prepare('SELECT MAX(version_no) as versionNo FROM capture_versions WHERE capture_id = ?')
    .get(captureId) as { versionNo: number | null }

  const nextVersion = (latest.versionNo ?? 0) + 1

  db.prepare(`
    UPDATE captures
    SET edited_text = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(text, captureId)

  db.prepare(`
    INSERT INTO capture_versions (capture_id, version_no, text)
    VALUES (?, ?, ?)
  `).run(captureId, nextVersion, text)

  return getCapture(captureId)
}

export function updateCaptureMeta(captureId: number, title: string, note: string): CaptureRecord {
  db.prepare(
    `
      UPDATE captures
      SET title = ?, note = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `
  ).run(title, note, captureId)
  return getCapture(captureId)
}

export function removeCapture(captureId: number): void {
  db.prepare('DELETE FROM capture_versions WHERE capture_id = ?').run(captureId)
  db.prepare("DELETE FROM auto_suggestions WHERE target_type = 'capture' AND target_id = ?").run(captureId)
  db.prepare('DELETE FROM captures WHERE id = ?').run(captureId)
}

export function updateCaptureOrder(captureIds: number[]): void {
  const updateStmt = db.prepare('UPDATE captures SET sort_order = ? WHERE id = ?')
  const tx = db.transaction((ids: number[]) => {
    ids.forEach((id, index) => updateStmt.run(index, id))
  })
  tx(captureIds)
}

export function createLink(payload: {
  url: string
  title: string
  description: string
  thumbnailUrl: string
  sourceType: string
}): LinkRecord {
  const sortOrder = nextTopSortOrder('links')
  db.prepare(`
    INSERT INTO links (url, title, note, sort_order, description, thumbnail_url, source_type)
    VALUES (@url, @title, '', @sortOrder, @description, @thumbnailUrl, @sourceType)
    ON CONFLICT(url) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      thumbnail_url = excluded.thumbnail_url,
      source_type = excluded.source_type,
      note = links.note,
      sort_order = links.sort_order
  `).run({ ...payload, sortOrder })

  return getLinkByUrl(payload.url)
}

export function getLink(id: number): LinkRecord {
  const row = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as
    | {
        id: number
        url: string
        title: string
        note: string
        description: string
        thumbnail_url: string
        source_type: 'article' | 'youtube' | 'unknown'
        created_at: string
      }
    | undefined

  if (!row) {
    throw new Error(`Link ${id} not found`)
  }

  return {
    id: row.id,
    url: row.url,
    title: row.title,
    note: row.note,
    description: row.description,
    thumbnailUrl: row.thumbnail_url,
    sourceType: row.source_type,
    createdAt: row.created_at
  }
}

export function getLinkByUrl(url: string): LinkRecord {
  const row = db.prepare('SELECT * FROM links WHERE url = ?').get(url) as
    | {
        id: number
        url: string
        title: string
        note: string
        description: string
        thumbnail_url: string
        source_type: 'article' | 'youtube' | 'unknown'
        created_at: string
      }
    | undefined

  if (!row) {
    throw new Error(`Link not found for url: ${url}`)
  }

  return {
    id: row.id,
    url: row.url,
    title: row.title,
    note: row.note,
    description: row.description,
    thumbnailUrl: row.thumbnail_url,
    sourceType: row.source_type,
    createdAt: row.created_at
  }
}

export function listLinks(): LinkRecord[] {
  const rows = db.prepare('SELECT * FROM links ORDER BY sort_order ASC, id DESC').all() as Array<{
    id: number
    url: string
    title: string
    note: string
    description: string
    thumbnail_url: string
    source_type: 'article' | 'youtube' | 'unknown'
    created_at: string
  }>

  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    title: row.title,
    note: row.note,
    description: row.description,
    thumbnailUrl: row.thumbnail_url,
    sourceType: row.source_type,
    createdAt: row.created_at
  }))
}

export function updateLinkTitle(linkId: number, title: string): LinkRecord {
  db.prepare('UPDATE links SET title = ? WHERE id = ?').run(title, linkId)
  return getLink(linkId)
}

export function updateLinkMeta(linkId: number, title: string, note: string): LinkRecord {
  db.prepare('UPDATE links SET title = ?, note = ? WHERE id = ?').run(title, note, linkId)
  return getLink(linkId)
}

export function removeLink(linkId: number): void {
  db.prepare('DELETE FROM link_categories WHERE link_id = ?').run(linkId)
  db.prepare("DELETE FROM auto_suggestions WHERE target_type = 'link' AND target_id = ?").run(linkId)
  db.prepare('DELETE FROM links WHERE id = ?').run(linkId)
}

export function updateLinkOrder(linkIds: number[]): void {
  const updateStmt = db.prepare('UPDATE links SET sort_order = ? WHERE id = ?')
  const tx = db.transaction((ids: number[]) => {
    ids.forEach((id, index) => updateStmt.run(index, id))
  })
  tx(linkIds)
}

export function listCategories(): CategoryRecord[] {
  const rows = db.prepare('SELECT * FROM categories ORDER BY name ASC').all() as Array<{
    id: number
    name: string
    created_at: string
  }>

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.created_at
  }))
}

export function createCategory(name: string): CategoryRecord {
  const result = db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)').run(name)
  if (result.lastInsertRowid) {
    const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid) as {
      id: number
      name: string
      created_at: string
    }
    return { id: row.id, name: row.name, createdAt: row.created_at }
  }

  const existing = db.prepare('SELECT * FROM categories WHERE name = ?').get(name) as {
    id: number
    name: string
    created_at: string
  }
  return { id: existing.id, name: existing.name, createdAt: existing.created_at }
}

export function attachCategoryToLink(linkId: number, categoryId: number): void {
  db.prepare('INSERT OR IGNORE INTO link_categories (link_id, category_id) VALUES (?, ?)').run(linkId, categoryId)
}

export function detachCategoryFromLink(linkId: number, categoryId: number): void {
  db.prepare('DELETE FROM link_categories WHERE link_id = ? AND category_id = ?').run(linkId, categoryId)
}

export function listLinkCategoryMap(): Array<{ linkId: number; categoryId: number }> {
  const rows = db.prepare('SELECT link_id, category_id FROM link_categories').all() as Array<{
    link_id: number
    category_id: number
  }>

  return rows.map((row) => ({
    linkId: row.link_id,
    categoryId: row.category_id
  }))
}

export function addAutoSuggestion(payload: {
  targetType: 'capture' | 'link'
  targetId: number
  suggestedCategory: string
  confidence: number
  rationale: string
}): AutoSuggestion {
  const result = db
    .prepare(`
      INSERT INTO auto_suggestions (target_type, target_id, suggested_category, confidence, rationale)
      VALUES (@targetType, @targetId, @suggestedCategory, @confidence, @rationale)
    `)
    .run(payload)

  return getSuggestion(Number(result.lastInsertRowid))
}

export function listAutoSuggestions(targetType: 'capture' | 'link', targetId: number): AutoSuggestion[] {
  const rows = db
    .prepare('SELECT * FROM auto_suggestions WHERE target_type = ? AND target_id = ? ORDER BY id DESC')
    .all(targetType, targetId) as Array<{
    id: number
    target_type: 'capture' | 'link'
    target_id: number
    suggested_category: string
    confidence: number
    rationale: string
    approved: number
    created_at: string
  }>

  return rows.map(mapSuggestion)
}

export function markSuggestionApproval(suggestionId: number, approved: boolean): AutoSuggestion {
  db.prepare('UPDATE auto_suggestions SET approved = ? WHERE id = ?').run(approved ? 1 : 0, suggestionId)
  return getSuggestion(suggestionId)
}

function getSuggestion(suggestionId: number): AutoSuggestion {
  const row = db.prepare('SELECT * FROM auto_suggestions WHERE id = ?').get(suggestionId) as
    | {
        id: number
        target_type: 'capture' | 'link'
        target_id: number
        suggested_category: string
        confidence: number
        rationale: string
        approved: number
        created_at: string
      }
    | undefined

  if (!row) {
    throw new Error(`Suggestion ${suggestionId} not found`)
  }

  return mapSuggestion(row)
}

function mapSuggestion(row: {
  id: number
  target_type: 'capture' | 'link'
  target_id: number
  suggested_category: string
  confidence: number
  rationale: string
  approved: number
  created_at: string
}): AutoSuggestion {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    suggestedCategory: row.suggested_category,
    confidence: row.confidence,
    rationale: row.rationale,
    approved: row.approved,
    createdAt: row.created_at
  }
}

