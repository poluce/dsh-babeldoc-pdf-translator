/**
 * Document store: one directory per PDF under the plugin data directory.
 *
 * Layout:
 *   docs/<id>/original.pdf
 *   docs/<id>/meta.json
 *   docs/<id>/pages/p<n>.<lang>.pdf     translated single pages (the cache)
 *   docs/<id>/merged/<lang>.pdf         export assembled from the cache
 *
 * A document id is the SHA-1 prefix of its bytes, so opening the same file
 * twice reuses the same cache instead of duplicating work.
 */

import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'

export class DocStore {
  constructor({ dataDir, runtime, logger }) {
    this.dataDir = dataDir
    this.runtime = runtime
    this.logger = logger
    this.docsDir = path.join(dataDir, 'docs')
    this.tmpDir = path.join(dataDir, 'tmp')
    this.metas = new Map()
    this.toc = new Map()
  }

  async init() {
    await mkdir(this.docsDir, { recursive: true })
    await mkdir(this.tmpDir, { recursive: true })
  }

  docDir(id) {
    return path.join(this.docsDir, id)
  }

  pageDir(id) {
    return path.join(this.docDir(id), 'pages')
  }

  cacheDir(id) {
    return path.join(this.docDir(id), 'cache')
  }

  pagePdf(id, page, lang) {
    return path.join(this.pageDir(id), `p${page}.${lang}.pdf`)
  }

  pageBackupPdf(id, page, lang) {
    return path.join(this.pageDir(id), `p${page}.${lang}.bak.pdf`)
  }

  async addDocument({ name, buffer }) {
    const id = createHash('sha1').update(buffer).digest('hex').slice(0, 16)
    const existing = await this.getDocument(id)
    if (existing) {
      existing.name = name || existing.name
      existing.updatedAt = Date.now()
      await this.saveMeta(existing)
      return existing
    }
    const dir = this.docDir(id)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'original.pdf'), buffer)
    const inspected = await this.inspect(id)
    const meta = {
      id,
      name: name || 'document.pdf',
      pages: inspected.pages,
      dims: inspected.dims,
      size: buffer.length,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      langs: [],
      toc: null,
    }
    await this.saveMeta(meta)
    return meta
  }

  async inspect(id) {
    const run = await this.runtime.run('inspect_pdf.py', [path.join(this.docDir(id), 'original.pdf')])
    return JSON.parse(extractJson(run.stdout))
  }

  async getDocument(id) {
    if (this.metas.has(id)) return this.metas.get(id)
    try {
      const raw = await readFile(path.join(this.docDir(id), 'meta.json'), 'utf8')
      const meta = JSON.parse(raw)
      this.metas.set(id, meta)
      return meta
    } catch {
      return null
    }
  }

  async saveMeta(meta) {
    this.metas.set(meta.id, meta)
    await writeFile(path.join(this.docDir(meta.id), 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  }

  async listDocuments() {
    const entries = await readdir(this.docsDir, { withFileTypes: true }).catch(() => [])
    const docs = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const meta = await this.getDocument(entry.name)
      if (meta) docs.push(publicDoc(meta))
    }
    docs.sort((a, b) => b.updatedAt - a.updatedAt)
    return docs
  }

  async removeDocument(id) {
    this.metas.delete(id)
    this.toc.delete(id)
    await rm(this.docDir(id), { recursive: true, force: true })
  }

  /** Pages already translated for a language, derived from the cache files. */
  async translatedPages(id, lang) {
    const entries = await readdir(this.pageDir(id)).catch(() => [])
    const suffix = `.${lang}.pdf`
    const pages = []
    for (const name of entries) {
      if (!name.startsWith('p') || !name.endsWith(suffix)) continue
      const number = Number.parseInt(name.slice(1, -suffix.length), 10)
      if (Number.isFinite(number)) pages.push(number)
    }
    pages.sort((a, b) => a - b)
    return pages
  }

  async documentView(id, lang) {
    const meta = await this.getDocument(id)
    if (!meta) return null
    const translated = lang ? await this.translatedEntries(id, lang) : []
    return { ...publicDoc(meta), translated, lang: lang || '' }
  }

  /** Translated pages with the cache revision used for browser cache busting. */
  async translatedEntries(id, lang) {
    const pages = await this.translatedPages(id, lang)
    return Promise.all(
      pages.map(async (page) => ({ page, v: await this.pageTimestamp(id, page, lang) })),
    )
  }

  async originalPdfFile(id) {
    const meta = await this.getDocument(id)
    if (!meta) return null
    const file = this.originalPath(id)
    const info = await stat(file)
    return { file, size: info.size }
  }

  async translatedPagePdfFile(id, page, lang) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    if (page < 1 || page > meta.pages) throw new Error('页码超出范围')
    const file = this.pagePdf(id, page, lang)
    try {
      const info = await stat(file)
      if (info.size > 0) return { file, size: info.size }
    } catch {
      /* missing */
    }
    throw new Error('该页尚未翻译')
  }

  /** Split one BabelDOC mono PDF into the per-page cache files. */
  async savePagesFromMono(id, monoPath, pages, lang) {
    await mkdir(this.pageDir(id), { recursive: true })
    const run = await this.runtime.run('split_pages.py', [
      monoPath,
      this.pageDir(id),
      lang,
      pages.join(','),
    ])
    const parsed = JSON.parse(extractJson(run.stdout))
    const written = Array.isArray(parsed.written) ? parsed.written : []
    return written
  }

  async pageTimestamp(id, page, lang) {
    try {
      const info = await stat(this.pagePdf(id, page, lang))
      return Math.round(info.mtimeMs)
    } catch {
      return 0
    }
  }

  /** Assemble the export PDF, reusing the page cache. */
  async mergeDocument(id, lang, force = false) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    const outDir = path.join(this.docDir(id), 'merged')
    await mkdir(outDir, { recursive: true })
    const out = path.join(outDir, `${lang}.pdf`)
    if (!force) {
      try {
        const info = await stat(out)
        const newest = await newestPageMtime(this.pageDir(id), lang)
        if (info.size > 0 && info.mtimeMs >= newest) return out
      } catch {
        /* rebuild below */
      }
    }
    await this.runtime.run('merge_pages.py', [
      path.join(this.docDir(id), 'original.pdf'),
      this.pageDir(id),
      lang,
      out,
    ])
    return out
  }

  async exportStream(id, lang) {
    const file = await this.mergeDocument(id, lang)
    const info = await stat(file)
    return { file, size: info.size }
  }

  async clearCache(id) {
    if (id) {
      await rm(this.pageDir(id), { recursive: true, force: true })
      await rm(this.cacheDir(id), { recursive: true, force: true })
      await rm(path.join(this.docDir(id), 'merged'), { recursive: true, force: true })
    } else {
      const entries = await readdir(this.docsDir, { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        await rm(path.join(this.docDir(entry.name), 'pages'), { recursive: true, force: true })
        await rm(path.join(this.docDir(entry.name), 'cache'), { recursive: true, force: true })
        await rm(path.join(this.docDir(entry.name), 'merged'), { recursive: true, force: true })
      }
    }
  }

  async outline(id) {
    const meta = await this.getDocument(id)
    if (!meta) return null
    if (Array.isArray(meta.outline)) return meta.outline
    const run = await this.runtime.run('outline.py', [this.originalPath(id)])
    const parsed = JSON.parse(extractJson(run.stdout))
    const outline = Array.isArray(parsed.outline) ? parsed.outline : []
    meta.outline = outline
    await this.saveMeta(meta)
    return outline
  }

  async tocPages(id) {
    if (this.toc.has(id)) return this.toc.get(id)
    const run = await this.runtime.run('toc_pages.py', [path.join(this.docDir(id), 'original.pdf')])
    const parsed = JSON.parse(extractJson(run.stdout))
    const pages = new Set(Array.isArray(parsed.toc) ? parsed.toc : [])
    this.toc.set(id, pages)
    const meta = await this.getDocument(id)
    if (meta) {
      meta.toc = [...pages]
      await this.saveMeta(meta)
    }
    return pages
  }

  async extractText(id, pages) {
    const spec = pages && pages.length ? pages.join(',') : 'all'
    const run = await this.runtime.run('extract_text.py', [
      path.join(this.docDir(id), 'original.pdf'),
      spec,
      '6000',
    ])
    return JSON.parse(extractJson(run.stdout)).texts || {}
  }

  async extractRegionText(id, page, rect) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    const coords = normalizeRectCoords(rect)
    const run = await this.runtime.run('patch_page.py', [
      'extract',
      this.originalPath(id),
      String(page - 1),
      ...coords.map(String),
    ])
    const parsed = JSON.parse(extractJson(run.stdout))
    return {
      text: String(parsed.text || '').trim(),
      spatial: Array.isArray(parsed.spatial) ? parsed.spatial : [],
    }
  }

  async renderCompareImages({ id, page, lang, width = 1200, grid = true }) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    if (page < 1 || page > meta.pages) throw new Error('页码超出范围')
    const dir = path.join(this.tmpDir, 'compare', id)
    await mkdir(dir, { recursive: true })
    const tag = `p${page}.${lang || 'zh'}.${grid ? 'g' : 'p'}`
    const outOrig = path.join(dir, `${tag}.orig.png`)
    const outTrans = path.join(dir, `${tag}.trans.png`)
    const pagePdfPath = this.pagePdf(id, page, lang || 'zh')
    let transSource = ''
    try {
      const info = await stat(pagePdfPath)
      if (info.size > 0) transSource = pagePdfPath
    } catch {
      /* untranslated page */
    }
    const run = await this.runtime.run('patch_page.py', [
      'render_compare',
      this.originalPath(id),
      transSource,
      String(page - 1),
      outOrig,
      outTrans,
      String(Math.max(480, Math.min(2000, Number(width) || 1200))),
      grid ? '1' : '0',
    ])
    return JSON.parse(extractJson(run.stdout))
  }

  async revisions(id, lang) {
    const meta = await this.getDocument(id)
    if (!meta) return null
    const translated = lang ? await this.translatedEntries(id, lang) : []
    const signature = translated.map((entry) => `${entry.page}:${entry.v}`).join(',')
    return { translated, signature }
  }

  async patchTranslatedPage({ id, page, lang, mode, rect, text }) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    if (page < 1 || page > meta.pages) throw new Error('页码超出范围')
    const target = this.pagePdf(id, page, lang)
    try {
      const info = await stat(target)
      if (!(info.size > 0)) throw new Error('empty')
    } catch {
      throw new Error('该页尚未翻译')
    }
    const coords = normalizeRectCoords(rect)
    const backup = this.pageBackupPdf(id, page, lang)
    await copyFile(target, backup)
    if (mode === 'restore') {
      await this.runtime.run('patch_page.py', [
        'restore',
        this.originalPath(id),
        target,
        String(page - 1),
        ...coords.map(String),
      ])
    } else if (mode === 'text') {
      const replacement = String(text || '').trim()
      if (!replacement) throw new Error('替换文字不能为空')
      await this.runtime.run(
        'patch_page.py',
        [
          'text',
          this.originalPath(id),
          target,
          String(page - 1),
          ...coords.map(String),
        ],
        { stdin: replacement },
      )
    } else {
      throw new Error('不支持的修补模式：' + mode)
    }
    const now = new Date()
    await utimes(target, now, now).catch(() => {})
    const v = await this.pageTimestamp(id, page, lang)
    return { page, v, hasBackup: true }
  }

  async undoTranslatedPage(id, page, lang) {
    const meta = await this.getDocument(id)
    if (!meta) throw new Error('文档不存在')
    const target = this.pagePdf(id, page, lang)
    const backup = this.pageBackupPdf(id, page, lang)
    try {
      const info = await stat(backup)
      if (!(info.size > 0)) throw new Error('empty')
    } catch {
      throw new Error('该页没有可撤销的修补记录')
    }
    await copyFile(backup, target)
    await rm(backup, { force: true }).catch(() => {})
    const now = new Date()
    await utimes(target, now, now).catch(() => {})
    const v = await this.pageTimestamp(id, page, lang)
    return { page, v, hasBackup: false }
  }

  originalPath(id) {
    return path.join(this.docDir(id), 'original.pdf')
  }
}

function normalizeRectCoords(rect) {
  if (!Array.isArray(rect) || rect.length !== 4) throw new Error('无效的选框坐标')
  const nums = rect.map((v) => Number(v))
  if (nums.some((v) => !Number.isFinite(v))) throw new Error('无效的选框坐标')
  const x0 = Math.max(0, Math.min(1, Math.min(nums[0], nums[2])))
  const y0 = Math.max(0, Math.min(1, Math.min(nums[1], nums[3])))
  const x1 = Math.max(0, Math.min(1, Math.max(nums[0], nums[2])))
  const y1 = Math.max(0, Math.min(1, Math.max(nums[1], nums[3])))
  if (x1 - x0 < 0.005 || y1 - y0 < 0.005) throw new Error('选框过小，请重新框选')
  return [x0, y0, x1, y1]
}

export function publicDoc(meta) {
  return {
    id: meta.id,
    name: meta.name,
    pages: meta.pages,
    dims: meta.dims,
    size: meta.size,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    toc: meta.toc || [],
  }
}

async function newestPageMtime(dir, lang) {
  const entries = await readdir(dir).catch(() => [])
  const suffix = `.${lang}.pdf`
  let newest = 0
  for (const name of entries) {
    if (!name.endsWith(suffix)) continue
    try {
      const info = await stat(path.join(dir, name))
      newest = Math.max(newest, info.mtimeMs)
    } catch {
      /* ignore */
    }
  }
  return newest
}

function extractJson(text) {
  const value = String(text || '')
  const start = value.indexOf('{')
  const end = value.lastIndexOf('}')
  return start >= 0 && end > start ? value.slice(start, end + 1) : value
}
